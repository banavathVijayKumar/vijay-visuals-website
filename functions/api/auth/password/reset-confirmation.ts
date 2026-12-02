// ============================================================================
// POST /api/auth/password/reset-confirmation — Send password reset confirmation email
// Requires authenticated session. Called by the client after a successful
// password reset via completePasswordRecovery(). Sends confirmation email and
// logs the event. Never exposes OTPs, tokens, or passwords.
// ============================================================================

import { requireUser } from '../../_auth';
import {
  PagesContext,
  errorJson,
  json,
  sanitizeText,
  writeAuditLog,
} from '../../_shared';
import { buildPasswordResetConfirmationEmailHtml, sendTransactionalEmail } from '../../_email';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const user = auth.user;
  const userId = user.id;
  const email = user.email || '';
  const fullName = user.fullName || email.split('@')[0] || 'Customer';

  const body = await request.json().catch(() => null);
  const dashboardUrl = sanitizeText(body?.dashboardUrl || '', 300) || String(env.APP_BASE_URL || '') + '/dashboard';

  if (!email) {
    return errorJson('No email address on file for this account.', 400);
  }

  const resetAt = new Date().toISOString();

  // Send confirmation email (fire-and-forget style but await for audit).
  let emailSent = false;
  try {
    const emailResult = await sendTransactionalEmail(env, {
      to: email,
      subject: 'Password Reset Complete — VIJAY VISUALS',
      html: buildPasswordResetConfirmationEmailHtml({
        customerName: fullName,
        email,
        resetAt,
        dashboardUrl,
      }),
      eventType: 'password_reset_confirmation',
      audience: 'customer',
      idempotencyKey: `pw_reset_confirm_${userId}_${Date.now()}`,
    });
    emailSent = emailResult.ok || emailResult.status === 'idempotent_duplicate';
  } catch {
    emailSent = false;
  }

  await writeAuditLog(env, {
    actorId: userId,
    actorRole: user.platformRole,
    action: 'password_reset_confirmation_sent',
    targetType: 'customer_account',
    targetId: userId,
    details: { emailSent, email },
  });

  return json({
    ok: true,
    emailSent,
    message: emailSent
      ? 'Password reset confirmation email has been sent.'
      : 'Password reset completed. Email confirmation could not be sent.',
    resetAt,
  });
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204 });
}
