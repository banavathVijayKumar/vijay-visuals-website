// ============================================================================
// POST /api/auth/password/reset-verify
// Verifies a 6-digit password reset OTP and authorizes a password change.
// - Constant-time cryptographic verification
// - Enforces max attempts and server-side expiry
// - Marks OTP consumed upon successful verification
// - Issues a short-lived reset authorization token for reset-complete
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
import { ensureOtpTable, hashOtp, timingSafeEqual } from '../_otpShared';

const OTP_INVALID_MESSAGE = 'Invalid or expired reset code. Please request a new code.';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    await ensureOtpTable(env.DB);
  } catch {
    return errorJson('Database persistence for OTP is currently unavailable.', 503);
  }

  const body = await parseJsonBody<{
    email?: string;
    otp?: string;
  }>(request);

  if (!body || !body.email || !body.otp) {
    return errorJson('Email address and 6-digit reset code are required.', 400);
  }

  const cleanEmail = sanitizeText(body.email, 254).trim().toLowerCase();
  const rawOtp = sanitizeText(body.otp, 10).trim();

  if (!/^\d{6}$/.test(rawOtp)) {
    return errorJson('Reset code must be exactly 6 digits.', 400);
  }

  const clientIp = getClientIp(request);
  const ipLimit = await checkRateLimit(env, `password_reset_verify_ip:${clientIp || 'unknown'}`, 30, 600);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit, 'Too many verification attempts. Please try again later.');
  }
  const emailLimit = await checkRateLimit(env, `password_reset_verify_email:${cleanEmail}`, 15, 600);
  if (!emailLimit.allowed) {
    return rateLimitResponse(emailLimit, 'Too many verification attempts. Please try again later.');
  }

  const record = await env.DB.prepare(
    `SELECT id, otp_hash, salt, attempts, max_attempts, expires_at, metadata_json,
            strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at AS is_expired
     FROM auth_email_otps
     WHERE email = ? AND purpose = 'password_recovery' AND consumed_at IS NULL
     ORDER BY id DESC LIMIT 1`
  )
    .bind(cleanEmail)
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

  if (record.attempts >= record.max_attempts) {
    await env.DB.prepare(
      `UPDATE auth_email_otps SET consumed_at = datetime('now') WHERE id = ? AND consumed_at IS NULL`
    ).bind(record.id).run();
    return json(
      { ok: false, error: OTP_INVALID_MESSAGE, code: 'MAX_ATTEMPTS_EXCEEDED' },
      429
    );
  }

  if (record.is_expired === 1) {
    await env.DB.prepare('UPDATE auth_email_otps SET consumed_at = datetime(\'now\') WHERE id = ?')
      .bind(record.id).run();
    return json(
      { ok: false, error: OTP_INVALID_MESSAGE, code: 'OTP_EXPIRED' },
      400
    );
  }

  const computedHash = await hashOtp(rawOtp, record.salt);
  const isMatch = timingSafeEqual(computedHash, record.otp_hash);

  if (!isMatch) {
    const claim = await env.DB.prepare(
      `UPDATE auth_email_otps
       SET attempts = attempts + 1,
           consumed_at = CASE WHEN attempts + 1 >= max_attempts THEN datetime('now') ELSE consumed_at END
       WHERE id = ? AND consumed_at IS NULL AND attempts < max_attempts`
    ).bind(record.id).run();

    if (!claim.meta?.changes) {
      return json({ ok: false, error: OTP_INVALID_MESSAGE, code: 'MAX_ATTEMPTS_EXCEEDED', remainingAttempts: 0 }, 429);
    }

    const updated = await env.DB.prepare('SELECT attempts, max_attempts, consumed_at FROM auth_email_otps WHERE id = ? LIMIT 1')
      .bind(record.id).first<{ attempts: number; max_attempts: number; consumed_at: string | null }>();

    const nextAttempts = Number(updated?.attempts ?? record.attempts + 1);
    const maxAttempts = Number(updated?.max_attempts ?? record.max_attempts);
    const remaining = Math.max(0, maxAttempts - nextAttempts);

    if (updated?.consumed_at || remaining === 0) {
      return json({ ok: false, error: OTP_INVALID_MESSAGE, code: 'MAX_ATTEMPTS_EXCEEDED', remainingAttempts: 0 }, 429);
    }

    return json({ ok: false, error: OTP_INVALID_MESSAGE, code: 'INVALID_OTP', remainingAttempts: remaining }, 400);
  }

  const consume = await env.DB.prepare(
    `UPDATE auth_email_otps SET consumed_at = datetime('now')
     WHERE id = ? AND consumed_at IS NULL AND attempts < max_attempts
       AND strftime('%Y-%m-%dT%H:%M:%SZ', 'now') <= expires_at`
  ).bind(record.id).run();

  if (!consume.meta?.changes) {
    return json({ ok: false, error: OTP_INVALID_MESSAGE, code: 'OTP_NO_LONGER_VALID' }, 409);
  }

  // Mark this OTP as password-reset-authorized so reset-complete can authorize the password change.
  let metadata: Record<string, any> = {};
  try { metadata = JSON.parse(record.metadata_json || '{}'); } catch {}
  metadata.reset_authorized = true;
  metadata.reset_authorized_at = new Date().toISOString();

  await env.DB.prepare(
    `UPDATE auth_email_otps SET metadata_json = ? WHERE id = ?`
  ).bind(JSON.stringify(metadata), record.id).run();

  // Issue a short-lived reset authorization token.
  const resetToken = crypto.randomUUID();
  await env.DB.prepare(
    `UPDATE auth_email_otps SET metadata_json = json_set(metadata_json, '$.reset_token', ?) WHERE id = ?`
  ).bind(resetToken, record.id).run();

  return json({
    ok: true,
    verified: true,
    message: 'Reset code verified. You can now set a new password.',
    email: cleanEmail,
    resetToken,
    expiresMinutes: 10,
  });
}
