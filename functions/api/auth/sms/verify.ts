// ============================================================================
// POST /api/auth/sms-otp/verify — Verify SMS 6-Digit Verification Code
// Separate from email OTP. Uses auth_sms_otps table, never auth_email_otps.
// Constant-time cryptographic verification. Marks OTP consumed on success.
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
import { ensureSmsOtpTable, ensureBoRegistrationSessionTable, hashOtp, timingSafeEqual } from './_otpShared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

interface SmsOtpRecord {
  id: number;
  otp_hash: string;
  salt: string;
  attempts: number;
  max_attempts: number;
  expires_at: string;
  metadata_json: string;
  is_expired: number;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    await ensureSmsOtpTable(env.DB);
    await ensureBoRegistrationSessionTable(env.DB);
  } catch (err: any) {
    console.error('Failed to verify SMS OTP persistence in verify.ts:', err);
    return errorJson('Database persistence for SMS OTP is currently unavailable.', 503);
  }

  const body = await parseJsonBody<{
    phone?: string;
    otp?: string;
    registrationSessionId?: string;
    purpose?: string;
  }>(request);

  if (!body || !body.phone || !body.otp) {
    return errorJson('Phone number and 6-digit verification code are required.', 400);
  }

  const phone = sanitizeText(body.phone, 20);
  const rawOtp = sanitizeText(body.otp, 10).trim();
  const registrationSessionId = body.registrationSessionId
    ? sanitizeText(body.registrationSessionId, 64)
    : '';
  const purpose = body.purpose && /^[a-z_]+$/.test(body.purpose) ? body.purpose : 'bo_registration';

  if (!/^\d{6}$/.test(rawOtp)) {
    return errorJson('Verification code must be exactly 6 digits.', 400);
  }

  // Fail-closed throttles: per-IP and per-phone
  const clientIp = getClientIp(request);
  const ipLimit = await checkRateLimit(env, `sms_otp_verify_ip:${clientIp}`, 30, 600);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit, 'Too many SMS verification attempts. Please try again later.');
  }
  const phoneLimit = await checkRateLimit(env, `sms_otp_verify_phone:${phone}`, 15, 600);
  if (!phoneLimit.allowed) {
    return rateLimitResponse(phoneLimit, 'Too many SMS verification attempts for this phone. Please try again later.');
  }

  // Retrieve the latest active unconsumed OTP record
  const record = await env.DB.prepare(
    `SELECT id, otp_hash, salt, attempts, max_attempts, expires_at, metadata_json,
            strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at AS is_expired
     FROM auth_sms_otps
     WHERE phone = ? AND purpose = ? AND consumed_at IS NULL
     ORDER BY id DESC LIMIT 1`
  )
    .bind(phone, purpose)
    .first<SmsOtpRecord>();

  if (!record) {
    return errorJson('Invalid or expired verification code. Please request a new code.', 404);
  }

  // Check if already exceeded maximum attempts
  if (Number(record.attempts) >= Number(record.max_attempts)) {
    await env.DB.prepare(
      `UPDATE auth_sms_otps SET consumed_at = datetime('now')
       WHERE id = ? AND consumed_at IS NULL`
    )
      .bind(record.id)
      .run();
    return json(
      {
        ok: false,
        error: 'Invalid or expired verification code. Please request a new code.',
        code: 'MAX_ATTEMPTS_EXCEEDED',
      },
      429
    );
  }

  // Check if expired
  if (Number(record.is_expired) === 1) {
    await env.DB.prepare('UPDATE auth_sms_otps SET consumed_at = datetime(\'now\') WHERE id = ?')
      .bind(record.id)
      .run();
    return json(
      {
        ok: false,
        error: 'Invalid or expired verification code. Please request a new code.',
        code: 'OTP_EXPIRED',
      },
      400
    );
  }

  // Constant-time verification
  const computedHash = await hashOtp(rawOtp, record.salt);
  const isMatch = timingSafeEqual(computedHash, record.otp_hash);

  if (!isMatch) {
    const claim = await env.DB.prepare(
      `UPDATE auth_sms_otps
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
          error: 'Invalid or expired verification code. Please request a new code.',
          code: 'MAX_ATTEMPTS_EXCEEDED',
          remainingAttempts: 0,
        },
        429
      );
    }

    const updated = await env.DB.prepare(
      'SELECT attempts, max_attempts, consumed_at FROM auth_sms_otps WHERE id = ? LIMIT 1'
    )
      .bind(record.id)
      .first<{ attempts: number; max_attempts: number; consumed_at: string | null }>();

    const nextAttempts = Number(updated?.attempts ?? Number(record.attempts) + 1);
    const maxAttempts = Number(updated?.max_attempts ?? Number(record.max_attempts));
    const remaining = Math.max(0, maxAttempts - nextAttempts);

    if (updated?.consumed_at || remaining === 0) {
      return json(
        {
          ok: false,
          error: 'Invalid or expired verification code. Please request a new code.',
          code: 'MAX_ATTEMPTS_EXCEEDED',
          remainingAttempts: 0,
        },
        429
      );
    }

    return json(
      {
        ok: false,
        error: 'Invalid or expired verification code. Please request a new code.',
        code: 'INVALID_OTP',
        remainingAttempts: remaining,
      },
      400
    );
  }

  // Claim the OTP atomically BEFORE returning success
  const consume = await env.DB.prepare(
    `UPDATE auth_sms_otps SET consumed_at = datetime('now')
     WHERE id = ? AND consumed_at IS NULL AND attempts < max_attempts
        AND strftime('%Y-%m-%dT%H:%M:%SZ', 'now') <= expires_at`
  )
    .bind(record.id)
    .run();

  if (!consume.meta?.changes) {
    return json(
      {
        ok: false,
        error: 'Invalid or expired verification code. Please request a new code.',
        code: 'OTP_NO_LONGER_VALID',
      },
      409
    );
  }

  // Parse metadata and bind SMS verification to the BO registration session
  let metadata: Record<string, any> = {};
  try {
    metadata = JSON.parse(record.metadata_json || '{}');
  } catch {}

  const sessionId = registrationSessionId || String(metadata.registrationSessionId || '');

  if (sessionId) {
    await env.DB.prepare(
      `UPDATE auth_bo_registration_sessions
       SET sms_verified = 1
       WHERE id = ? AND email IS NOT NULL AND phone = ?`
    )
      .bind(sessionId, phone)
      .run();
  }

  return json({
    ok: true,
    verified: true,
    message: 'Phone number successfully verified via SMS.',
    phone,
    purpose,
    registrationSessionId: sessionId || null,
    phoneVerified: true,
  });
}
