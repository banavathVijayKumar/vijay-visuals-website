// ============================================================================
// POST /api/auth/password/reset-complete
// Completes a password reset after OTP verification.
// - Validates the reset authorization token
// - Looks up the user via Supabase Admin API
// - Updates the user's password server-side (no recovery session needed)
// - Sends confirmation email via the application email provider
// ============================================================================

import {
  PagesContext,
  errorJson,
  handleOptions,
  json,
  parseJsonBody,
  sanitizeText,
} from '../../_shared';
import { ensureOtpTable } from '../_otpShared';
import { getSupabaseAdminConfig, createSupabaseAdminClient } from '../_supabaseAdmin';
import { sendTransactionalEmail, buildPasswordResetConfirmationEmailHtml } from '../../_email';

const GENERIC_UNAVAILABLE_MESSAGE = 'Password reset could not be completed. Please try again later.';
const GENERIC_INVALID_MESSAGE = 'Invalid or expired reset authorization.';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    await ensureOtpTable(env.DB);
  } catch {
    return errorJson('Database persistence is currently unavailable.', 503);
  }

  const body = await parseJsonBody<{
    email?: string;
    resetToken?: string;
    password?: string;
  }>(request);

  if (!body || !body.email || !body.resetToken || !body.password) {
    return errorJson('Email, reset token, and new password are required.', 400);
  }

  const cleanEmail = sanitizeText(body.email, 254).trim().toLowerCase();
  const resetToken = String(body.resetToken).trim();
  const password = String(body.password || '');

  if (password.length < 6 || password.length > 128 || !password.trim()) {
    return errorJson('Password must be between 6 and 128 characters.', 400);
  }

  // Find the authorized OTP record for this email with a matching reset token.
  const record = await env.DB.prepare(
    `SELECT id, metadata_json, consumed_at, expires_at,
            strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at AS is_expired
     FROM auth_email_otps
     WHERE email = ? AND purpose = 'password_recovery' AND consumed_at IS NULL
     ORDER BY id DESC LIMIT 1`
  )
    .bind(cleanEmail)
    .first<{ id: number; metadata_json: string; consumed_at: string | null; expires_at: string; is_expired: number }>();

  if (!record) {
    return errorJson(GENERIC_INVALID_MESSAGE, 404);
  }

  if (record.is_expired === 1) {
    await env.DB.prepare('UPDATE auth_email_otps SET consumed_at = datetime(\'now\') WHERE id = ?')
      .bind(record.id).run();
    return errorJson(GENERIC_INVALID_MESSAGE, 400);
  }

  let metadata: Record<string, any> = {};
  try { metadata = JSON.parse(record.metadata_json || '{}'); } catch {}

  if (metadata.reset_authorized !== true || metadata.reset_token !== resetToken) {
    return errorJson(GENERIC_INVALID_MESSAGE, 403);
  }

  // Atomically claim the reset authorization before changing the password.
  // This makes concurrent completions fail closed; the OTP is consumed even if
  // the later provider call fails, so a new code must be requested.
  const claim = await env.DB.prepare(
    `UPDATE auth_email_otps
     SET consumed_at = datetime('now')
     WHERE id = ? AND consumed_at IS NULL
       AND json_extract(metadata_json, '$.reset_authorized') = 1
       AND json_extract(metadata_json, '$.reset_token') = ?`
  )
    .bind(record.id, resetToken)
    .run();

  if (!claim.meta?.changes) {
    return errorJson(GENERIC_INVALID_MESSAGE, 403);
  }

  // Configure Supabase admin client
  const config = getSupabaseAdminConfig(env, request);
  if (!config) {
    return errorJson(GENERIC_UNAVAILABLE_MESSAGE, 503);
  }

  const adminClient = createSupabaseAdminClient(config);

  // Find the existing user by email
  let existingUserId: string | null = null;
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    const users = Array.isArray(data?.users) ? data.users : [];
    const match = users.find((u: any) => String(u.email || '').trim().toLowerCase() === cleanEmail);
    if (match) {
      existingUserId = String(match.id);
      break;
    }
    if (users.length < 1000) break;
  }

  if (!existingUserId) {
    return errorJson('No account found for this email address.', 404);
  }

  // Update the user's password via the admin API
  const { error: updateError } = await adminClient.auth.admin.updateUserById(existingUserId, {
    password,
  });

  if (updateError) {
    return errorJson(GENERIC_UNAVAILABLE_MESSAGE, 502);
  }

  // The OTP was already consumed atomically before the password update above.

  // Send confirmation email (fire-and-forget; never blocks the response).
  try {
    const baseUrl = String(env.APP_BASE_URL || 'https://vijay-visuals-site.pages.dev').replace(/\/+$/, '');
    const dashboardUrl = `${baseUrl}/customer-dashboard`;
    const resetAt = new Date().toISOString();
    await sendTransactionalEmail(env, {
      to: cleanEmail,
      subject: 'Password Reset Complete — VIJAY VISUALS',
      html: buildPasswordResetConfirmationEmailHtml({
        customerName: cleanEmail.split('@')[0],
        email: cleanEmail,
        resetAt,
        dashboardUrl,
      }),
      eventType: 'password_reset_confirmation',
      audience: 'customer',
      idempotencyKey: `pw_reset_complete_${existingUserId}_${Date.now()}`,
    });
  } catch {
    // Email failure must not reverse a completed password reset.
  }

  return json({
    ok: true,
    message: 'Password updated successfully. You can now sign in with your new password.',
    email: cleanEmail,
  });
}
