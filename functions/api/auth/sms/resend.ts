// ============================================================================
// POST /api/auth/sms-otp/resend — Resend SMS Verification Code
// Strictly validates 60-second cooldown timer. Invalidates previous OTP.
// Generates fresh cryptographic 6-digit code and dispatches via SMS provider.
// ============================================================================

import {
  PagesContext,
  checkRateLimit,
  errorJson,
  getClientIp,
  handleOptions,
  json,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
} from '../../_shared';
import { sendSms, normalizePhone, isValidE164 } from './_smsProvider';
import {
  SMS_DELIVERY_UNAVAILABLE_MESSAGE,
  ensureSmsOtpTable,
  ensureBoRegistrationSessionTable,
  generateSalt,
  generateSecureNumericOtp,
  hashOtp,
  SMS_MAX_OTP_ATTEMPTS,
  SMS_OTP_EXPIRY_MINUTES,
  SMS_RESEND_COOLDOWN_SECONDS,
} from './_otpShared';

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
    console.error('Failed to verify SMS OTP persistence in resend.ts:', err);
    return errorJson('Database persistence for SMS OTP is currently unavailable.', 503);
  }

  const body = await parseJsonBody<{ phone?: string; email?: string; registrationSessionId?: string; purpose?: string }>(request);

  if (!body || !body.phone) {
    return errorJson('Phone number is required.', 400);
  }

  const phone = normalizePhone(body.phone);
  if (!isValidE164(phone)) {
    return errorJson('Please provide a valid phone number.', 400);
  }

  let cleanEmail: string | null = null;
  if (body.email) {
    cleanEmail = sanitizeText(body.email, 254).trim().toLowerCase();
  }

  const purpose = body.purpose && /^[a-z_]+$/.test(body.purpose) ? body.purpose : 'bo_registration';
  const registrationSessionId = body.registrationSessionId
    ? sanitizeText(body.registrationSessionId, 64)
    : crypto.randomUUID();

  const clientIp = getClientIp(request);

  // Fail-closed IP throttle
  const ipLimit = await checkRateLimit(env, `sms_otp_resend_ip:${clientIp || 'unknown'}`, 20, 3600);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit, 'Too many SMS verification code requests. Please try again later.');
  }

  // Check existing active OTP for cooldown
  const activeOtp = await env.DB.prepare(
    `SELECT id, resend_available_at, metadata_json,
            strftime('%Y-%m-%dT%H:%M:%SZ', 'now') < resend_available_at AS in_cooldown,
            ROUND((strftime('%s', resend_available_at) - strftime('%s', strftime('%Y-%m-%dT%H:%M:%SZ', 'now')))) AS remaining_seconds
     FROM auth_sms_otps
     WHERE phone = ? AND purpose = ? AND consumed_at IS NULL
     ORDER BY id DESC LIMIT 1`
  )
    .bind(phone, purpose)
    .first<{
      id: number;
      resend_available_at: string;
      metadata_json: string;
      in_cooldown: number;
      remaining_seconds: number;
    }>();

  if (activeOtp && Number(activeOtp.in_cooldown) === 1 && Number(activeOtp.remaining_seconds) > 0) {
    return json(
      {
        ok: false,
        error: `Please wait ${activeOtp.remaining_seconds} seconds before requesting a new code.`,
        cooldownRemaining: Number(activeOtp.remaining_seconds),
      },
      429
    );
  }

  // Invalidate any prior active OTPs
  await env.DB.prepare(
    `UPDATE auth_sms_otps
     SET consumed_at = datetime('now')
     WHERE phone = ? AND purpose = ? AND consumed_at IS NULL`
  )
    .bind(phone, purpose)
    .run();

  // Generate new OTP
  const rawOtp = generateSecureNumericOtp();
  const salt = generateSalt();
  const otpHash = await hashOtp(rawOtp, salt);

  const existingMetadata = activeOtp ? activeOtp.metadata_json : '{}';
  let metadata: Record<string, any> = {};
  try {
    metadata = JSON.parse(existingMetadata || '{}');
  } catch {}
  metadata.fullName = sanitizeText(body.email ? '' : '', 100);
  metadata.email = cleanEmail || '';
  metadata.registrationSessionId = registrationSessionId;
  metadata.purpose = purpose;

  const metadataJson = JSON.stringify(metadata);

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

  // Create or update BO registration session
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
    await env.DB.prepare(
      `UPDATE auth_sms_otps SET consumed_at = datetime('now')
       WHERE phone = ? AND purpose = ? AND consumed_at IS NULL`
    )
      .bind(phone, 'bo_registration')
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
    message: 'A fresh 6-digit verification code has been dispatched to your phone via SMS.',
    phone,
    cooldownSeconds: SMS_RESEND_COOLDOWN_SECONDS,
    expiresMinutes: SMS_OTP_EXPIRY_MINUTES,
    registrationSessionId,
    smsDeliveryStatus: sendResult.status,
    providerMessageId: sendResult.providerMessageId || null,
  });
}
