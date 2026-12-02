// ============================================================================
// POST /api/auth/sms-otp/send — Generate & Send SMS Verification Code
// Separate from email OTP. Uses auth_sms_otps table, never auth_email_otps.
// Enforces rate limiting, cooldown, hashed storage, provider delivery.
// ZERO secrets or OTP codes returned in API response or logs.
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
import {
  sendSms,
  normalizePhone,
  isValidE164,
} from './_smsProvider';
import {
  SMS_DELIVERY_UNAVAILABLE_MESSAGE,
  ensureSmsOtpTable,
  generateSalt,
  generateSecureNumericOtp,
  hashOtp,
  SMS_MAX_OTP_ATTEMPTS,
  SMS_OTP_EXPIRY_MINUTES,
  SMS_RESEND_COOLDOWN_SECONDS,
} from './_otpShared';
import { ensureBoRegistrationSessionTable } from './_otpShared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    await ensureSmsOtpTable(env.DB);
    await ensureBoRegistrationSessionTable(env.DB);
  } catch (err: any) {
    console.error('Failed to verify SMS OTP persistence in send.ts:', err);
    return errorJson('Database persistence for SMS OTP is currently unavailable.', 503);
  }

  const body = await parseJsonBody<{
    phone?: string;
    email?: string;
    fullName?: string;
    registrationSessionId?: string;
    purpose?: string;
  }>(request);

  if (!body || !body.phone) {
    return errorJson('Phone number is required.', 400);
  }

  const phone = normalizePhone(body.phone);
  if (!isValidE164(phone)) {
    return errorJson('Please provide a valid phone number.', 400);
  }

  // Validate email if provided (for BO dual registration binding)
  let cleanEmail: string | null = null;
  if (body.email) {
    cleanEmail = sanitizeText(body.email, 254).trim().toLowerCase();
    if (!isValidEmailAddress(cleanEmail)) {
      return errorJson('Please provide a valid email address.', 400);
    }
  }

  const purpose = body.purpose && /^[a-z_]+$/.test(body.purpose) ? body.purpose : 'bo_registration';
  const registrationSessionId = body.registrationSessionId
    ? sanitizeText(body.registrationSessionId, 64)
    : crypto.randomUUID();

  const fullName = sanitizeText(body.fullName || '', 100);

  const clientIp = getClientIp(request);

  // Fail-closed IP throttle: prevents one caller from enumerating many recipients.
  const ipLimit = await checkRateLimit(env, `sms_otp_send_ip:${clientIp || 'unknown'}`, 20, 3600);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit, 'Too many SMS verification code requests. Please try again later.');
  }

  // Per-phone throttle: prevents one caller from spamming a single number.
  const phoneLimit = await checkRateLimit(env, `sms_otp_send_phone:${phone}`, 10, 3600);
  if (!phoneLimit.allowed) {
    return rateLimitResponse(phoneLimit, 'Too many SMS verification code requests for this phone. Please try again later.');
  }

  // Check for existing active OTP and cooldown
  const activeOtp = await env.DB.prepare(
    `SELECT id, resend_available_at, expires_at, created_at FROM auth_sms_otps
     WHERE phone = ? AND purpose = ? AND consumed_at IS NULL AND strftime('%Y-%m-%dT%H:%M:%SZ', 'now') < expires_at
     ORDER BY id DESC LIMIT 1`
  )
    .bind(phone, purpose)
    .first<{ id: number; resend_available_at: string; expires_at: string; created_at: string }>();

  if (activeOtp) {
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

  // Invalidate any existing unconsumed OTPs for this phone and purpose
  await env.DB.prepare(
    `UPDATE auth_sms_otps
     SET consumed_at = datetime('now')
     WHERE phone = ? AND purpose = ? AND consumed_at IS NULL`
  )
    .bind(phone, purpose)
    .run();

  // Generate cryptographic 6-digit numeric OTP & salt
  const rawOtp = generateSecureNumericOtp();
  const salt = generateSalt();
  const otpHash = await hashOtp(rawOtp, salt);

  const metadataJson = JSON.stringify({
    fullName,
    email: cleanEmail || '',
    registrationSessionId,
    purpose,
  });

  // Store in D1 ledger
  await env.DB.prepare(
    `INSERT INTO auth_sms_otps (
      phone, otp_hash, salt, purpose, metadata_json,
      attempts, max_attempts, expires_at, resend_available_at, created_at, ip_address
    ) VALUES (
      ?, ?, ?, ?, ?,
      0, ${SMS_MAX_OTP_ATTEMPTS}, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+${SMS_OTP_EXPIRY_MINUTES} minutes'),
      strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+${SMS_RESEND_COOLDOWN_SECONDS} seconds'),
      strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), ?
    )`
  )
    .bind(phone, otpHash, salt, purpose, metadataJson, clientIp)
    .run();

  // Create or update BO registration session binding email + phone
  await env.DB.prepare(
    `INSERT INTO auth_bo_registration_sessions
      (id, email, phone, email_verified, sms_verified, created_at, expires_at)
     VALUES (?, ?, ?, 0, 0, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+60 minutes'))
     ON CONFLICT(id) DO UPDATE SET
      email = COALESCE(?, email),
       phone = COALESCE(?, phone),
       expires_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+60 minutes')`
  )
    .bind(
      registrationSessionId,
      cleanEmail || '',
      phone,
      cleanEmail || '',
      phone
    )
    .run();

  // Send SMS via provider
  const message = `Your Vijay Visuals verification code is ${rawOtp}. Your account is not activated until this code is verified. This code expires in ${SMS_OTP_EXPIRY_MINUTES} minutes. Never share this code with anyone.`;

  const sendResult = await sendSms(phone, message, env);

  if (!sendResult.ok) {
    // Never report a code as dispatched when the provider did not accept it.
    // Consume the just-stored code so an undelivered OTP cannot be redeemed later.
    await env.DB.prepare(
      `UPDATE auth_sms_otps SET consumed_at = datetime('now')
       WHERE phone = ? AND purpose = ? AND consumed_at IS NULL`
    )
      .bind(phone, purpose)
      .run();

    if (sendResult.status === 'setup_required') {
      return errorJson(sendResult.error || SMS_DELIVERY_UNAVAILABLE_MESSAGE, 503, {
        code: 'SMS_PROVIDER_NOT_CONFIGURED',
      });
    }
    return errorJson(SMS_DELIVERY_UNAVAILABLE_MESSAGE, 503, {
      code: 'SMS_DELIVERY_FAILED',
    });
  }

  return json({
    ok: true,
    message: 'A 6-digit verification code has been sent to your phone via SMS.',
    phone,
    cooldownSeconds: SMS_RESEND_COOLDOWN_SECONDS,
    expiresMinutes: SMS_OTP_EXPIRY_MINUTES,
    registrationSessionId,
    smsDeliveryStatus: sendResult.status,
    providerMessageId: sendResult.providerMessageId || null,
  });
}
