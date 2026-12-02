// ============================================================================
// POST /api/auth/otp/send — Generate & Send 6-Digit Email Verification Code
// - Enforces 60-second cooldown per email
// - Hashes OTP with cryptographic salt before storing in D1
// - Sends luxury branded verification email via Resend
// - ZERO secrets or OTP codes returned in API response or logs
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
} from '../../_shared';
import { sendTransactionalEmail, buildOtpEmailHtml, getCustomerOtpSender } from '../../_email';
import {
  EMAIL_DELIVERY_UNAVAILABLE_MESSAGE,
  ensureBoRegistrationSessionTable,
  ensureOtpTable,
  generateSalt,
  generateSecureNumericOtp,
  hashOtp,
  MAX_OTP_ATTEMPTS,
  OTP_EXPIRY_MINUTES,
  RESEND_COOLDOWN_SECONDS,
} from '../_otpShared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    await ensureOtpTable(env.DB);
    await ensureBoRegistrationSessionTable(env.DB);
  } catch (err: any) {
    console.error('Failed to verify OTP persistence in send.ts:', err);
    return errorJson('Database persistence for OTP is currently unavailable.', 503);
  }

  const body = await parseJsonBody<{
    email?: string;
    fullName?: string;
    phone?: string;
    requestedRole?: string;
    registrationSessionId?: string;
  }>(request);

  if (!body || !body.email) {
    return errorJson('Email address is required.', 400);
  }

  const cleanEmail = sanitizeText(body.email, 254).trim().toLowerCase();
  if (!isValidEmailAddress(cleanEmail)) {
    return errorJson('Please provide a valid email address.', 400);
  }

  // Registration is the only purpose served by this endpoint; client input
  // cannot select a different OTP namespace.
  const purpose = 'registration' as const;
  const fullName = sanitizeText(body.fullName || '', 100);
  const phone = sanitizeText(body.phone || '', 20);
  // Role is never taken from the client. OTP registration can only create a
  // customer; privileged roles must be granted server-side after verification.
  const requestedRole = 'customer';

  // registrationSessionId is optional. When provided (BO dual-OTP flow), it is
  // validated server-side against auth_bo_registration_sessions: the session
  // must exist and must bind the same email (and phone, when supplied). A
  // client-supplied session ID is never trusted without this check.
  let registrationSessionId: string | null = null;
  if (body.registrationSessionId) {
    const candidateSessionId = sanitizeText(body.registrationSessionId, 64);
    const session = await env.DB.prepare(
      `SELECT id, email, phone FROM auth_bo_registration_sessions WHERE id = ? LIMIT 1`
    )
      .bind(candidateSessionId)
      .first<{ id: string; email: string; phone: string }>();
    if (!session) {
      return errorJson('Registration session not found.', 403);
    }
    const sessionEmail = String(session.email || '').trim().toLowerCase();
    // An empty session email means the SMS-first flow created the session
    // without an email yet; this endpoint binds it now. A non-empty session
    // email must match the requested email.
    if (sessionEmail.length > 0 && sessionEmail !== cleanEmail) {
      return errorJson('Registration session email does not match.', 403);
    }
    if (phone && String(session.phone || '') !== phone) {
      return errorJson('Registration session phone does not match.', 403);
    }
    registrationSessionId = candidateSessionId;

    // Bind this email to the BO registration session (mirrors sms/send.ts
    // binding the phone). Safe to run before or after SMS OTP; the session
    // row is created by whichever OTP send is called first.
    if (registrationSessionId) {
      await env.DB.prepare(
        `UPDATE auth_bo_registration_sessions
         SET email = COALESCE(?, email),
             expires_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+60 minutes')
         WHERE id = ?`
      )
        .bind(cleanEmail, registrationSessionId)
        .run();
    }
  }

  const clientIp = getClientIp(request);

  // Fail-closed IP throttle: prevents one caller from enumerating many recipients.
  const ipLimit = await checkRateLimit(env, `otp_send_ip:${clientIp || 'unknown'}`, 20, 3600);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit, 'Too many verification code requests. Please try again later.');
  }

  // 1. Check Rate Limiting / 60-second Resend Cooldown
  const activeOtp = await env.DB.prepare(
    `SELECT id, resend_available_at, expires_at, created_at FROM auth_email_otps
     WHERE email = ? AND purpose = ? AND consumed_at IS NULL AND strftime('%Y-%m-%dT%H:%M:%SZ', 'now') < expires_at
     ORDER BY id DESC LIMIT 1`
  )
    .bind(cleanEmail, purpose)
    .first<{ id: number; resend_available_at: string; expires_at: string; created_at: string }>();

  if (activeOtp) {
    // Check if cooldown has elapsed
    const cooldownCheck = await env.DB.prepare(
      `SELECT strftime('%Y-%m-%dT%H:%M:%SZ', 'now') < ? AS in_cooldown,
              ROUND((strftime('%s', ?) - strftime('%s', strftime('%Y-%m-%dT%H:%M:%SZ', 'now')))) AS remaining_seconds`
    )
      .bind(activeOtp.resend_available_at, activeOtp.resend_available_at)
      .first<{ in_cooldown: number; remaining_seconds: number }>();

    if (cooldownCheck && cooldownCheck.in_cooldown === 1 && cooldownCheck.remaining_seconds > 0) {
      return json(
        {
          ok: false,
          error: `Please wait ${cooldownCheck.remaining_seconds} seconds before requesting a new code.`,
          cooldownRemaining: cooldownCheck.remaining_seconds,
        },
        429
      );
    }
  }

  // 2. Invalidate any existing unconsumed OTPs for this email and purpose
  await env.DB.prepare(
    `UPDATE auth_email_otps
     SET consumed_at = datetime('now')
     WHERE email = ? AND purpose = ? AND consumed_at IS NULL`
  )
    .bind(cleanEmail, purpose)
    .run();

  // 3. Generate Cryptographic 6-Digit Numeric OTP & Salt
  const rawOtp = generateSecureNumericOtp();
  const salt = generateSalt();
  const otpHash = await hashOtp(rawOtp, salt);

  const metadataJson = JSON.stringify({
    fullName,
    phone,
    requestedRole,
    ...(registrationSessionId ? { registrationSessionId } : {}),
  });

  // 4. Store in D1 Ledger
  await env.DB.prepare(
    `INSERT INTO auth_email_otps (
      email, otp_hash, salt, purpose, metadata_json,
      attempts, max_attempts, expires_at, resend_available_at, created_at, ip_address
    ) VALUES (
      ?, ?, ?, ?, ?,
      0, ${MAX_OTP_ATTEMPTS}, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+${OTP_EXPIRY_MINUTES} minutes'),
      strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+${RESEND_COOLDOWN_SECONDS} seconds'),
      strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), ?
    )`
  )
    .bind(cleanEmail, otpHash, salt, purpose, metadataJson, clientIp)
    .run();

  // 5. Send Branded Email via Resend
  const emailHtml = buildOtpEmailHtml(rawOtp, OTP_EXPIRY_MINUTES);
  const emailText = `Your verification code is ${rawOtp}. Your account is not created until this code is verified. This code expires in ${OTP_EXPIRY_MINUTES} minutes. Never share this code with anyone.`;
  const otpSender = getCustomerOtpSender(env);

  const sendResult = await sendTransactionalEmail(env, {
    to: cleanEmail,
    subject: 'Your verification code',
    html: emailHtml,
    text: emailText,
    eventType: 'registration_otp',
    audience: 'customer',
    tenantBrandName: otpSender.name,
    verifiedSenderEmail: otpSender.email,
    verifiedSenderDomain: otpSender.email.split('@')[1] || '',
    idempotencyKey: `otp_${cleanEmail}_${Date.now()}`,
  });

  if (!sendResult.ok) {
    // Never report a code as dispatched when the provider did not accept it.
    // Consume the just-stored code so an undelivered OTP cannot be redeemed later.
    await env.DB.prepare(
      `UPDATE auth_email_otps SET consumed_at = datetime('now')
       WHERE email = ? AND purpose = ? AND consumed_at IS NULL`
    )
      .bind(cleanEmail, purpose)
      .run();
    console.error('OTP email delivery failed; status:', sendResult.status || 'unknown');
    return errorJson(EMAIL_DELIVERY_UNAVAILABLE_MESSAGE, 503, {
      code: 'EMAIL_DELIVERY_UNAVAILABLE',
    });
  }

  return json({
    ok: true,
    message: 'A 6-digit verification code has been sent to your email address.',
    email: cleanEmail,
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    expiresMinutes: OTP_EXPIRY_MINUTES,
  });
}
