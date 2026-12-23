// ============================================================================
// POST /api/auth/otp/verify — Verify 6-Digit Email Verification Code
// - Constant-time cryptographic verification
// - Enforces max attempts (brute-force protection)
// - Enforces server-side 10-minute expiry
// - Marks OTP consumed upon successful verification or attempt exhaustion
// - Synchronizes verified user profile in D1 `users` ledger
// ============================================================================

import {
  PagesContext,
  type CloudflareEnv,
  checkRateLimit,
  errorJson,
  getClientIp,
  handleOptions,
  json,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
} from '../../_shared';
import { ensureBoRegistrationSessionTable, ensureOtpTable, hashOtp, timingSafeEqual } from '../_otpShared';
import { provisionVerifiedCustomer } from '../_supabaseAdmin';
import { withResolvedSupabaseEnv } from '../../_previewSupabase';
import { buildRegistrationConfirmationEmailHtml, sendTransactionalEmail } from '../../_email';

// One customer-facing message for every invalid/expired/exhausted code state.
// Machine-readable `code` values remain for client logic and regressions, but
// wording must not disclose which OTP state was observed.
const OTP_INVALID_MESSAGE = 'Invalid or expired verification code. Please request a new code.';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

interface D1RegistrationRow {
  id: string;
  auth_provider: string;
  auth_subject: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
}

type D1IdentityInspection =
  | { ok: true; existing: D1RegistrationRow | null }
  | { ok: false; code: string; status: number };

function d1IdentityConflict(): Extract<D1IdentityInspection, { ok: false }> {
  return { ok: false, code: 'IDENTITY_CONFLICT', status: 409 };
}

/**
 * Registration must not relink D1 identity onto a privileged, suspended, or
 * ambiguous row. The subject/id match is authoritative; an email-only match
 * is accepted only when it is unique and safe. Exported for local regressions.
 */
export async function inspectD1RegistrationIdentity(
  env: CloudflareEnv,
  email: string,
  supabaseUserId = ''
): Promise<D1IdentityInspection> {
  if (!env.DB) {
    return { ok: false, code: 'IDENTITY_VERIFICATION_UNAVAILABLE', status: 503 };
  }

  try {
    try {
      const ownerRow = await env.DB.prepare(
        `SELECT user_id, email FROM platform_owner WHERE singleton_id = 1 LIMIT 1`
      ).first<{ user_id?: string; email?: string }>();
      const ownerEmail = String(ownerRow?.email || '').trim().toLowerCase();
      if (
        (ownerEmail && email.trim().toLowerCase() === ownerEmail) ||
        (supabaseUserId && ownerRow?.user_id && supabaseUserId === ownerRow.user_id)
      ) {
        return d1IdentityConflict();
      }
    } catch {
      // Optional table on partial local test schemas; continue to vv_users check.
    }

    const result = await env.DB.prepare(
      `SELECT id, auth_provider, auth_subject, email, full_name, role, status
       FROM vv_users
       WHERE (? <> '' AND (auth_subject = ? OR id = ?)) OR LOWER(email) = LOWER(?)
       LIMIT 20`
    )
      .bind(supabaseUserId, supabaseUserId, supabaseUserId, email)
      .all<D1RegistrationRow>();
    const rows = Array.isArray(result?.results) ? result.results : [];
    const unique = new Map<string, D1RegistrationRow>();
    for (const row of rows) {
      if (row?.id) unique.set(String(row.id), row);
    }

    const subjectMatches = [...unique.values()].filter(
      (row) => row.auth_subject === supabaseUserId || row.id === supabaseUserId
    );
    const emailMatches = [...unique.values()].filter(
      (row) => String(row.email || '').trim().toLowerCase() === email
    );
    if (subjectMatches.length > 1 || emailMatches.length > 1) return d1IdentityConflict();

    const subjectMatch = subjectMatches[0] || null;
    const emailMatch = emailMatches[0] || null;
    if (subjectMatch && emailMatch && subjectMatch.id !== emailMatch.id) {
      return d1IdentityConflict();
    }

    const existing = subjectMatch || emailMatch;
    if (!existing) return { ok: true, existing: null };
    if (
      String(existing.role || '').trim().toLowerCase() !== 'customer' ||
      String(existing.status || '').trim().toLowerCase() !== 'active' ||
      (subjectMatch && String(subjectMatch.email || '').trim().toLowerCase() !== email)
    ) {
      return d1IdentityConflict();
    }
    return { ok: true, existing };
  } catch {
    return { ok: false, code: 'IDENTITY_VERIFICATION_UNAVAILABLE', status: 503 };
  }
}

function identityInspectionFailure(inspection: Extract<D1IdentityInspection, { ok: false }>): Response {
  const safeMessages: Record<string, string> = {
    IDENTITY_CONFLICT: 'An account already exists for this email. Please sign in instead.',
    IDENTITY_VERIFICATION_UNAVAILABLE: 'Account verification is temporarily unavailable. Please try again.',
  };
  return json(
    {
      ok: false,
      error: safeMessages[inspection.code] || 'Account verification failed. Please try again.',
      code: inspection.code,
    },
    inspection.status
  );
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env: rawEnv } = context;
  const env = withResolvedSupabaseEnv(rawEnv, request);
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    await ensureOtpTable(env.DB);
    await ensureBoRegistrationSessionTable(env.DB);
  } catch (err: any) {
    console.error('Failed to verify OTP persistence in verify.ts:', err);
    return errorJson('Database persistence for OTP is currently unavailable.', 503);
  }

  const body = await parseJsonBody<{
    email?: string;
    otp?: string;
    password?: string;
  }>(request);

  if (!body || !body.email || !body.otp) {
    return errorJson('Email address and 6-digit verification code are required.', 400);
  }

  // Send/resend accept up to 254 characters; verification must use the same
  // limit or valid long addresses can never be verified.
  const cleanEmail = sanitizeText(body.email, 254).trim().toLowerCase();
  const rawOtp = sanitizeText(body.otp, 10).trim();
  // This endpoint exists only for customer registration. A client-supplied
  // purpose must never select another flow or skip registration provisioning.
  const purpose = 'registration' as const;
  const password = String(body.password || '');
  if (password.length < 6 || password.length > 128) {
    return errorJson('Password must be between 6 and 128 characters.', 400);
  }

  if (!/^\d{6}$/.test(rawOtp)) {
    return errorJson('Verification code must be exactly 6 digits.', 400);
  }

  // Fail-closed throttles: per-IP and per-email, in addition to the atomic
  // per-code attempt counter below.
  const clientIp = getClientIp(request);
  const ipLimit = await checkRateLimit(env, `otp_verify_ip:${clientIp}`, 30, 600);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit, 'Too many verification attempts. Please try again later.');
  }
  const emailLimit = await checkRateLimit(env, `otp_verify_email:${cleanEmail}`, 15, 600);
  if (!emailLimit.allowed) {
    return rateLimitResponse(emailLimit, 'Too many verification attempts. Please try again later.');
  }

  // 1. Retrieve the latest active unconsumed OTP record
  const record = await env.DB.prepare(
    `SELECT id, otp_hash, salt, attempts, max_attempts, expires_at, metadata_json,
            strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at AS is_expired
     FROM auth_email_otps
     WHERE email = ? AND purpose = ? AND consumed_at IS NULL
     ORDER BY id DESC LIMIT 1`
  )
    .bind(cleanEmail, purpose)
    .first<{
      id: number;
      otp_hash: string;
      salt: string;
      attempts: number;
      max_attempts: number;
      expires_at: string;
      metadata_json: string;
      is_expired: number;
    }>();

  if (!record) {
    return errorJson(OTP_INVALID_MESSAGE, 404);
  }

  // 2. Check if already exceeded maximum attempts. The conditional update also
  // invalidates stale rows left by older concurrent requests.
  if (record.attempts >= record.max_attempts) {
    await env.DB.prepare(
      `UPDATE auth_email_otps SET consumed_at = datetime('now')
       WHERE id = ? AND consumed_at IS NULL`
    )
      .bind(record.id)
      .run();
    return json(
      {
        ok: false,
        error: OTP_INVALID_MESSAGE,
        code: 'MAX_ATTEMPTS_EXCEEDED',
      },
      429
    );
  }

  // 3. Check if expired
  if (record.is_expired === 1) {
    await env.DB.prepare('UPDATE auth_email_otps SET consumed_at = datetime(\'now\') WHERE id = ?')
      .bind(record.id)
      .run();
    return json(
      {
        ok: false,
        error: OTP_INVALID_MESSAGE,
        code: 'OTP_EXPIRED',
      },
      400
    );
  }

  // 4. Constant-Time Verification
  const computedHash = await hashOtp(rawOtp, record.salt);
  const isMatch = timingSafeEqual(computedHash, record.otp_hash);

  if (!isMatch) {
    // Atomic conditional increment: concurrent incorrect submissions cannot
    // both read the same old count and exceed the configured attempt limit.
    const claim = await env.DB.prepare(
      `UPDATE auth_email_otps
       SET attempts = attempts + 1,
           consumed_at = CASE
             WHEN attempts + 1 >= max_attempts THEN datetime('now')
             ELSE consumed_at
           END
       WHERE id = ? AND consumed_at IS NULL AND attempts < max_attempts`
    )
      .bind(record.id)
      .run();

    if (!claim.meta?.changes) {
      return json(
        {
          ok: false,
          error: OTP_INVALID_MESSAGE,
          code: 'MAX_ATTEMPTS_EXCEEDED',
          remainingAttempts: 0,
        },
        429
      );
    }

    // Read the durable post-claim value so the response cannot report a stale
    // allowance when multiple requests raced.
    const updated = await env.DB.prepare(
      'SELECT attempts, max_attempts, consumed_at FROM auth_email_otps WHERE id = ? LIMIT 1'
    )
      .bind(record.id)
      .first<{ attempts: number; max_attempts: number; consumed_at: string | null }>();

    const nextAttempts = Number(updated?.attempts ?? record.attempts + 1);
    const maxAttempts = Number(updated?.max_attempts ?? record.max_attempts);
    const remaining = Math.max(0, maxAttempts - nextAttempts);

    if (updated?.consumed_at || remaining === 0) {
      return json(
        {
          ok: false,
          error: OTP_INVALID_MESSAGE,
          code: 'MAX_ATTEMPTS_EXCEEDED',
          remainingAttempts: 0,
        },
        429
      );
    }

    return json(
      {
        ok: false,
        error: OTP_INVALID_MESSAGE,
        code: 'INVALID_OTP',
        remainingAttempts: remaining,
      },
      400
    );
  }

  // 5. Claim the OTP atomically BEFORE provisioning. This closes the race where
  // a concurrent send/resend consumed or expired the record while an external
  // identity was being created. A provisioning failure after this point leaves
  // no redeemable code, so the customer must request a fresh OTP.
  const consume = await env.DB.prepare(
    `UPDATE auth_email_otps SET consumed_at = datetime('now')
     WHERE id = ? AND consumed_at IS NULL AND attempts < max_attempts
       AND strftime('%Y-%m-%dT%H:%M:%SZ', 'now') <= expires_at`
  )
    .bind(record.id)
    .run();

  if (!consume.meta?.changes) {
    return json(
      {
        ok: false,
        error: OTP_INVALID_MESSAGE,
        code: 'OTP_NO_LONGER_VALID',
      },
      409
    );
  }

  // If this email OTP was issued for a BO registration session, mark the
  // session's email_verified flag. The session must exist and bind the same
  // email. bo-register.ts re-checks email_verified server-side before activation.
  try {
    const preMetadata = JSON.parse(record.metadata_json || '{}');
    const sessionIdFromMetadata = String(preMetadata.registrationSessionId || '');
    if (sessionIdFromMetadata) {
      await env.DB.prepare(
        `UPDATE auth_bo_registration_sessions
         SET email_verified = 1
         WHERE id = ? AND email = ?`
      )
        .bind(sessionIdFromMetadata, cleanEmail)
        .run();
    }
  } catch {
    // Session update is non-fatal; email verification still succeeds.
    // bo-register.ts enforces email_verified server-side before activation.
  }

  // 6. Extract metadata needed for phone uniqueness and provisioning.
  let metadata: Record<string, any> = {};
  try {
    metadata = JSON.parse(record.metadata_json || '{}');
  } catch {}

  const fullName = sanitizeText(metadata.fullName || '', 100);
  const phone = sanitizeText(metadata.phone || '', 20);

  // 7. Phone uniqueness: fail closed before provisioning if the SMS-verified
  // phone is already bound to a different email in auth_bo_registration_sessions.
  if (phone) {
    const phoneConflict = await env.DB.prepare(
      `SELECT id, email FROM auth_bo_registration_sessions
       WHERE phone = ? AND sms_verified = 1 AND LOWER(email) != LOWER(?)
       LIMIT 5`
    )
      .bind(phone, cleanEmail)
      .all<{ id: string; email: string }>();
    const conflicts = Array.isArray(phoneConflict?.results) ? phoneConflict.results : [];
    if (conflicts.length > 0) {
      return json(
        {
          ok: false,
          error: 'This phone number is already registered with another account. Please sign in instead.',
          code: 'PHONE_ALREADY_REGISTERED',
        },
        409
      );
    }
  }

  // 8. Fail closed before creating an auth identity if D1 already shows an
  // unsafe or ambiguous registration target for this email.
  const d1Preflight = await inspectD1RegistrationIdentity(env, cleanEmail, '');
  if (!d1Preflight.ok) return identityInspectionFailure(d1Preflight);

  // OTP metadata is client-influenced and must never grant a privileged role.
  // Preserve an already-server-assigned role, otherwise create a customer only.
  const resolvedName = fullName.trim() || cleanEmail.split('@')[0];

  // Registration no longer calls client.auth.signUp(). A confirmed Supabase
  // identity is provisioned server-side after the OTP is proven valid, so no
  // second confirmation email is sent and email rate limits cannot block it.
  let supabaseUserId = '';
  let provisioningCreated = false;
  if (purpose === 'registration') {
    const provision = await provisionVerifiedCustomer(env, {
      email: cleanEmail,
      password,
      fullName: resolvedName,
      phone,
    }, { requestOrHost: request });
    if (!provision.ok) {
      const safeMessages: Record<string, string> = {
        ADMIN_CREDENTIAL_MISSING: 'Account provisioning is not configured. Please try again later.',
        ADMIN_KEY_FORMAT_INVALID: 'Account provisioning credentials are invalid. Please contact support.',
        SUPABASE_RATE_LIMITED: 'Account creation is temporarily busy. Please wait a moment and retry.',
        EMAIL_ADDRESS_INVALID: 'Please enter a valid email address.',
        PASSWORD_REJECTED: 'Password must be between 6 and 128 characters.',
        ADMIN_LOOKUP_FAILED: 'Account service is temporarily unavailable. Please try again.',
        ACCOUNT_ALREADY_EXISTS: 'An account already exists for this email. Please sign in instead.',
        IDENTITY_CONFLICT: 'An account already exists for this email. Please sign in instead.',
        IDENTITY_VERIFICATION_UNAVAILABLE: 'Account verification is temporarily unavailable. Please try again.',
        PROVISIONING_FAILED: 'Account creation failed. Please try again.',
      };
      return json(
        {
          ok: false,
          error: safeMessages[provision.code] || 'Account creation failed. Please try again.',
          code: provision.code,
        },
        provision.status
      );
    }
    supabaseUserId = provision.userId;
    provisioningCreated = provision.created;
  }

  let effectiveUserId: string;
  let effectiveRole: string = 'customer';

  try {
    const inspection = await inspectD1RegistrationIdentity(env, cleanEmail, supabaseUserId || '');
    if (!inspection.ok) return identityInspectionFailure(inspection);
    const existingUser = inspection.existing;

    if (existingUser) {
      // For registration, the canonical D1 identity is the real Supabase UID.
      // An email-only row is relinked only when it is uniquely customer/active.
      effectiveUserId = supabaseUserId || existingUser.id;
      effectiveRole = 'customer';
      const targetName = (existingUser.full_name && existingUser.full_name.trim()) ? existingUser.full_name : resolvedName;
      const linkedSubject = supabaseUserId || existingUser.auth_subject || existingUser.id;

      const update = await env.DB.prepare(
        `UPDATE vv_users
         SET id = ?, auth_provider = ?, auth_subject = ?, full_name = ?,
             role = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND role = 'customer' AND status = 'active'`
      )
        .bind(
          effectiveUserId,
          supabaseUserId ? 'supabase' : existingUser.auth_provider || 'email_otp',
          linkedSubject,
          targetName,
          effectiveRole,
          existingUser.id
        )
        .run();
      if (!update.meta?.changes) return identityInspectionFailure(d1IdentityConflict());
    } else {
      effectiveUserId = supabaseUserId || (crypto.randomUUID ? crypto.randomUUID() : `usr_${Date.now()}`);
      effectiveRole = 'customer';

      const insert = await env.DB.prepare(
        `INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
      )
        .bind(
          effectiveUserId,
          supabaseUserId ? 'supabase' : 'email_otp',
          effectiveUserId,
          cleanEmail,
          resolvedName,
          effectiveRole
        )
        .run();
      if (!insert.meta?.changes) return identityInspectionFailure(d1IdentityConflict());
    }
  } catch {
    console.error('Failed to sync verified user with D1 vv_users table.');
    return identityInspectionFailure(d1IdentityConflict());
  }

  // 8. Success: the OTP was already claimed atomically before provisioning.
  const dashboardUrl = String(env.APP_BASE_URL || 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev') + '/dashboard';

  // Send registration confirmation email (fire-and-forget; never blocks the response).
  if (purpose === 'registration') {
    try {
      await sendTransactionalEmail(env, {
        to: cleanEmail,
        subject: 'Account Created Successfully — VIJAY VISUALS',
        html: buildRegistrationConfirmationEmailHtml({
          customerName: resolvedName,
          email: cleanEmail,
          dashboardUrl,
        }),
        eventType: 'registration_confirmation',
        audience: 'customer',
        idempotencyKey: `reg_confirm_${effectiveUserId}`,
      });
    } catch {
      // Email failure must not reverse a verified registration.
    }
  }

  return json({
    ok: true,
    verified: true,
    message: 'Email address successfully verified.',
    email: cleanEmail,
    purpose,
    profile: {
      id: effectiveUserId,
      email: cleanEmail,
      fullName: resolvedName,
      phone,
      role: effectiveRole,
      emailVerified: true,
      phoneVerified: false,
      authProvider: supabaseUserId ? 'supabase' : 'email_otp',
      provisioningCreated,
    },
  });
}
