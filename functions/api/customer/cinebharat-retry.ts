// ============================================================================
// POST /api/customer/cinebharat-retry — Retry CineBharat website activation
// Idempotent: preserves verified payment, never creates duplicate websites or
// entitlements. Only the authenticated payment owner may trigger a retry.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  json,
  sanitizeText,
  writeAuditLog,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
} from '../_shared';
import { provisionCineBharatAfterPaidPayment } from '../cinebharat/_core';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const userId = auth.user.id;
  const authSub = auth.user.authSubject;

  const rl = await checkRateLimit(env, `customer_api_cinebharat_retry:${getClientIp(request)}`, 5, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Retry request rate limit exceeded. Please slow down.');

  const body = await request.json().catch(() => null);
  const orderId = sanitizeText(body?.orderId || '', 120);
  if (!orderId) {
    return errorJson('orderId is required.', 400);
  }

  // Look up the payment; ownership is enforced by matching owner_id to the
  // authenticated user ID or auth subject — never trusting browser-supplied IDs.
  const payment = await env.DB.prepare(
    `SELECT id, owner_id, plan_code, status, signature_verified, razorpay_order_id, razorpay_payment_id, amount_inr, notes_json
     FROM platform_payments
     WHERE razorpay_order_id = ? LIMIT 1`
  )
    .bind(orderId)
    .first<{
      id: number;
      owner_id: string;
      plan_code: string;
      status: string;
      signature_verified: number;
      razorpay_order_id: string;
      razorpay_payment_id: string | null;
      amount_inr: number;
      notes_json: string | null;
    }>();

  if (!payment) {
    return errorJson('Payment not found.', 404);
  }

  // Tenant isolation: customer can only retry their own payment.
  const isOwner =
    payment.owner_id === userId ||
    payment.owner_id === authSub ||
    (Boolean(auth.user.email) && payment.owner_id.toLowerCase() === auth.user.email.toLowerCase()) ||
    auth.user.isOwner ||
    auth.user.isSuperAdmin;
  if (!isOwner) {
    return errorJson('Forbidden: you do not own this payment.', 403);
  }

  if (payment.plan_code !== 'portal-cinebharat-premium') {
    return errorJson('Not a CineBharat payment.', 400);
  }

  if (payment.status !== 'paid' || Number(payment.signature_verified) !== 1) {
    return errorJson('Payment is not verified and paid. Activation cannot proceed.', 409);
  }

  // Idempotent provisioning: existing license returns cleanly, no duplicate.
  let result;
  try {
    result = await provisionCineBharatAfterPaidPayment(env, {
      orderId: payment.razorpay_order_id,
      paymentId: String(payment.razorpay_payment_id || ''),
      ownerId: payment.owner_id,
      source: 'cinebharat_retry_endpoint',
      customizationJson: payment.notes_json || undefined,
    });
  } catch (err) {
    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_retry_failed',
      targetType: 'platform_payments',
      targetId: String(payment.id),
      details: { orderId, reason: err instanceof Error ? err.message : 'unknown' },
    });
    return errorJson('Activation retry failed. Payment is preserved.', 500);
  }

  if (result.ok && result.duplicate) {
    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_retry_duplicate',
      targetType: 'platform_payments',
      targetId: String(payment.id),
      details: { orderId, websiteId: result.websiteId, licenseKey: result.licenseKey },
    });
    return json({
      ok: true,
      duplicate: true,
      websiteId: result.websiteId,
      publicSlug: result.publicSlug,
      licenseKey: result.licenseKey,
      invoiceNumber: result.invoiceNumber,
      message: 'CineBharat website already activated for this payment.',
    });
  }

  if (!result.ok) {
    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_retry_failed',
      targetType: 'platform_payments',
      targetId: String(payment.id),
      details: { orderId, reason: result.reason },
    });
    return errorJson(`Activation not ready: ${result.reason}.`, 409);
  }

  await writeAuditLog(env, {
    actorId: userId,
    actorRole: auth.user.platformRole,
    action: 'cinebharat_retry_success',
    targetType: 'platform_payments',
    targetId: String(payment.id),
    details: { orderId, websiteId: result.websiteId, licenseKey: result.licenseKey },
  });

  return json({
    ok: true,
    duplicate: false,
    websiteId: result.websiteId,
    publicSlug: result.publicSlug,
    licenseKey: result.licenseKey,
    invoiceNumber: result.invoiceNumber,
    message: 'CineBharat website activated successfully.',
  });
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204 });
}
