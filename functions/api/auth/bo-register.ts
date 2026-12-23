// ============================================================================
// POST /api/auth/business-owner/register — Dual OTP Business Owner Registration
// Requires BOTH email OTP and SMS OTP to be server-verified before activation.
// Never trusts client-supplied verified flags, role, owner_id, or verification status.
// ============================================================================

import {
  PagesContext,
  checkRateLimit,
  errorJson,
  getClientIp,
  handleOptions,
  isValidEmailAddress,
  json,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import {
  ensureBoRegistrationSessionTable,
  ensureSmsOtpTable,
} from './sms/_otpShared';
import { provisionVerifiedCustomer, type ProvisionCustomerInput, updateSupabaseProfileRole } from './_supabaseAdmin';
import { withResolvedSupabaseEnv } from '../_previewSupabase';
import { requireUser } from '../_auth';
import { CloudflareEnv } from '../_shared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

interface BoRegisterInput {
  email: string;
  phone: string;
  password: string;
  fullName: string;
  emailOtp: string;
  smsOtp: string;
  registrationSessionId: string;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env: rawEnv } = context;
  const env = withResolvedSupabaseEnv(rawEnv, request);
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    await ensureBoRegistrationSessionTable(env.DB);
    await ensureSmsOtpTable(env.DB);
  } catch (err: any) {
    console.error('Failed to verify BO registration persistence:', err);
    return errorJson('Database persistence for BO registration is currently unavailable.', 503);
  }

  const clientIp = getClientIp(request);

  // Rate limit: registration attempts per IP
  const ipLimit = await checkRateLimit(env, `bo_register_ip:${clientIp || 'unknown'}`, 10, 3600);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit, 'Too many registration attempts. Please try again later.');
  }

  const body = await parseJsonBody<BoRegisterInput>(request);
  if (!body) {
    return errorJson('Invalid JSON body.', 400);
  }

  const cleanEmail = sanitizeText(body.email, 254).trim().toLowerCase();
  if (!isValidEmailAddress(cleanEmail)) {
    return errorJson('Please provide a valid email address.', 400);
  }

  const phone = sanitizeText(body.phone, 20);
  if (!phone || phone.length < 10) {
    return errorJson('Please provide a valid phone number.', 400);
  }

  const password = String(body.password || '');
  if (password.length < 6 || password.length > 128) {
    return errorJson('Password must be between 6 and 128 characters.', 400);
  }

  const fullName = sanitizeText(body.fullName, 100);
  if (!fullName) {
    return errorJson('Full name is required.', 400);
  }

  const emailOtp = sanitizeText(body.emailOtp, 10).trim();
  const smsOtp = sanitizeText(body.smsOtp, 10).trim();
  const registrationSessionId = sanitizeText(body.registrationSessionId, 64);

  if (!/^\d{6}$/.test(emailOtp)) {
    return errorJson('Email verification code must be exactly 6 digits.', 400);
  }
  if (!/^\d{6}$/.test(smsOtp)) {
    return errorJson('SMS verification code must be exactly 6 digits.', 400);
  }
  if (!registrationSessionId) {
    return errorJson('Registration session ID is required.', 400);
  }

  // ========================================================================
  // STEP 1: Verify email OTP was consumed for this email (purpose='registration')
  // We check the auth_email_otps table for a consumed OTP matching this email.
  // The OTP must have been verified server-side (consumed_at is not null).
  // ========================================================================
  const emailOtpRecord = await env.DB.prepare(
    `SELECT id, consumed_at, metadata_json, expires_at, attempts, max_attempts
     FROM auth_email_otps
     WHERE email = ? AND purpose = ? AND consumed_at IS NOT NULL
     ORDER BY id DESC LIMIT 1`
  )
    .bind(cleanEmail, 'registration')
    .first<{
      id: number;
      consumed_at: string | null;
      metadata_json: string;
      expires_at: string;
      attempts: number;
      max_attempts: number;
    }>();

  if (!emailOtpRecord || !emailOtpRecord.consumed_at) {
    return errorJson('Email verification is required before registration.', 403);
  }

  // Verify the email OTP is not expired (UTC-safe comparison)
  const emailExpired = isUtcTimestampExpired(emailOtpRecord.expires_at);
  if (emailExpired) {
    return errorJson('Email verification code has expired. Please request a new code.', 403);
  }

  // Parse email OTP metadata and verify it references this registration session
  let emailMetadata: Record<string, any> = {};
  try {
    emailMetadata = JSON.parse(emailOtpRecord.metadata_json || '{}');
  } catch {}

  if (String(emailMetadata.registrationSessionId || '') !== registrationSessionId) {
    return errorJson('Email verification does not match this registration session.', 403);
  }

  // ========================================================================
  // STEP 2: Verify SMS OTP was consumed for this phone (purpose='bo_registration')
  // We check the auth_sms_otps table for a consumed OTP matching this phone.
  // ========================================================================
  const smsOtpRecord = await env.DB.prepare(
    `SELECT id, consumed_at, metadata_json, expires_at, attempts, max_attempts
     FROM auth_sms_otps
     WHERE phone = ? AND purpose = ? AND consumed_at IS NOT NULL
     ORDER BY id DESC LIMIT 1`
  )
    .bind(phone, 'bo_registration')
    .first<{
      id: number;
      consumed_at: string | null;
      metadata_json: string;
      expires_at: string;
      attempts: number;
      max_attempts: number;
    }>();

  if (!smsOtpRecord || !smsOtpRecord.consumed_at) {
    return errorJson('SMS verification is required before registration.', 403);
  }

  // Verify the SMS OTP is not expired (UTC-safe comparison)
  const smsExpired = isUtcTimestampExpired(smsOtpRecord.expires_at);
  if (smsExpired) {
    return errorJson('SMS verification code has expired. Please request a new code.', 403);
  }

  // Parse SMS OTP metadata and verify it references this registration session
  let smsMetadata: Record<string, any> = {};
  try {
    smsMetadata = JSON.parse(smsOtpRecord.metadata_json || '{}');
  } catch {}

  if (String(smsMetadata.registrationSessionId || '') !== registrationSessionId) {
    return errorJson('SMS verification does not match this registration session.', 403);
  }

  // ========================================================================
  // STEP 3: Verify the BO registration session binds both email and phone
  // and that neither verification has been tampered with.
  // ========================================================================
  const session = await env.DB.prepare(
    `SELECT id, email, phone, email_verified, sms_verified
     FROM auth_bo_registration_sessions
     WHERE id = ? AND email = ? AND phone = ?`
  )
    .bind(registrationSessionId, cleanEmail, phone)
    .first<{
      id: string;
      email: string;
      phone: string;
      email_verified: number;
      sms_verified: number;
    }>();

  if (!session) {
    return errorJson('Registration session not found or does not match email and phone.', 403);
  }

  if (Number(session.email_verified) !== 1) {
    return errorJson('Email verification not recorded in registration session.', 403);
  }
  if (Number(session.sms_verified) !== 1) {
    return errorJson('SMS verification not recorded in registration session.', 403);
  }

  // ========================================================================
  // STEP 4: Server-side dual-verification condition enforced.
  // Both email_verified AND sms_verified must be true before provisioning.
  // Client-supplied flags are never trusted.
  // ========================================================================
  const dualVerified =
    Number(session.email_verified) === 1 &&
    Number(session.sms_verified) === 1;

  if (!dualVerified) {
    return errorJson('Both email and SMS verification are required before account activation.', 403);
  }

  // ========================================================================
  // STEP 5: Provision the Business Owner account.
  // Role is never taken from client input. The provisioning endpoint
  // creates a customer-role Supabase identity; Business Owner role is
  // assigned server-side through the platform_owner singleton D1 table.
  // ========================================================================
  const provisionInput: ProvisionCustomerInput = {
    email: cleanEmail,
    password,
    fullName,
    phone,
  };

  const provision = await provisionVerifiedCustomer(env, provisionInput, { requestOrHost: request });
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

  // ========================================================================
  // STEP 5b: Assign the authoritative Business Owner (shop_owner) profile role.
  // Supabase profiles.role is authoritative for authorization; vv_users D1
  // mirror stays 'customer'/'admin' (CHECK constraint). The role update is
  // best-effort: the customer account is created regardless, and a role
  // assignment failure is logged but does not block activation.
  // ========================================================================
  const roleUpdated = await updateSupabaseProfileRole(env, provision.userId, 'shop_owner');
  if (!roleUpdated.ok) {
    await writeAuditLog(env, {
      actorId: provision.userId,
      actorRole: 'business_owner',
      action: 'business_owner_role_assignment_failed',
      targetType: 'business_owner_registration',
      targetId: provision.userId,
      details: { email: cleanEmail, phone, roleError: roleUpdated.code },
    });
    return json({
      ok: false,
      activated: false,
      error: 'Business Owner role assignment failed. Account was created but the shop_owner role could not be assigned. Please contact support.',
      code: 'BUSINESS_OWNER_ROLE_ASSIGNMENT_FAILED',
      provisioningCreated: provision.created,
    }, 500);
  }

  // ========================================================================
  // STEP 6: Mark the BO registration session as completed.
  // The account is now activated with dual OTP verification.
  // ========================================================================
  await env.DB.prepare(
    `UPDATE auth_bo_registration_sessions
     SET email_verified = 1, sms_verified = 1
     WHERE id = ?`
  )
    .bind(registrationSessionId)
    .run();

  // Audit log: BO registration completed with dual OTP
  await writeAuditLog(env, {
    actorId: provision.userId,
    actorRole: 'business_owner',
    action: 'business_owner_registered_dual_otp',
    targetType: 'business_owner_registration',
    targetId: provision.userId,
    details: { email: cleanEmail, phone, dualVerified: true },
  });

  return json({
    ok: true,
    activated: true,
    message: 'Business Owner account activated with dual email and SMS verification.',
    user: {
      id: provision.userId,
      email: cleanEmail,
      fullName,
      phone,
      role: 'business_owner',
      emailVerified: true,
      phoneVerified: true,
      dualOtpVerified: true,
    },
    provisioningCreated: provision.created,
  }, 201);
}

/**
 * Safely compare a stored OTP/session expiry timestamp against now, in UTC.
 * Handles both UTC ISO 8601 ('2026-12-02T15:30:00Z') and legacy timezone-less
 * SQLite datetime() ('2026-12-02 15:30:00', treated as UTC) formats.
 * Returns true if the timestamp is expired (in the past).
 */
function isUtcTimestampExpired(expiresAt: string): boolean {
  const expiry = parseUtcTimestamp(expiresAt);
  return expiry.getTime() <= Date.now();
}

function parseUtcTimestamp(ts: string): Date {
  const iso = new Date(ts);
  if (!isNaN(iso.getTime())) return iso;
  // Fallback: legacy timezone-less SQLite datetime() treated as UTC
  const m = ts.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (m) {
    return new Date(Date.UTC(
      +m[1], +m[2] - 1, +m[3],
      +m[4], +m[5], +m[6]
    ));
  }
  return new Date(ts);
}
