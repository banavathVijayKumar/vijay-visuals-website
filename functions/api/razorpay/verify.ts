// ============================================================================
// POST /api/razorpay/verify — Server-side payment signature verification
// - HMAC SHA-256 over razorpay_order_id|razorpay_payment_id.
// - This endpoint NEVER marks an order PAID or activates an entitlement.
// - Only the signed webhook at /api/webhooks/razorpay may change ledger status.
// ============================================================================

import { requireVerifiedEmail } from '../_auth';
import type { PagesContext } from '../_shared';
import { errorJson, json, parseJsonBody, sanitizeText } from '../_shared';
import {
  getRazorpayPreviewStatus,
  isRazorpayProductionRequest,
  isRazorpayRequest,
  isRazorpayPreviewRequest,
  verifyRazorpayPaymentSignature,
} from './_shared';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isRazorpayRequest(context.env, context.request)) {
    return errorJson('Razorpay is unavailable on this host.', 410);
  }

  const status = getRazorpayPreviewStatus(context.env);
  if (!isRazorpayPreviewRequest(context.env, context.request) && status.mode === 'test') {
    return json({ status: 'test_key_blocked', message: 'Test keys are blocked in Production.' }, 410);
  }
  if (status.mode === 'live' && !isRazorpayProductionRequest(context.env, context.request)) {
    return json(
      { status: 'live_host_blocked', message: 'Razorpay Live Mode is authorized only on the Production host.' },
      410
    );
  }
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    return json(
      { status: status.mode === 'live_locked' ? 'live_key_blocked' : 'setup_required', message: status.message },
      status.mode === 'live_locked' ? 403 : 503
    );
  }

  const auth = await requireVerifiedEmail(context.request, context.env);
  if (!auth.ok) return auth.response;
  if (!context.env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  }>(context.request);

  const orderId = sanitizeText(body?.razorpay_order_id || '', 120);
  const paymentId = sanitizeText(body?.razorpay_payment_id || '', 120);
  const signature = sanitizeText(body?.razorpay_signature || '', 200);
  if (!orderId || !paymentId || !signature) {
    return errorJson('Missing Razorpay verification parameters.', 400);
  }

  const ledger = await context.env.DB.prepare(
    'SELECT id, owner_id, razorpay_payment_id FROM platform_payments WHERE razorpay_order_id = ? LIMIT 1'
  )
    .bind(orderId)
    .first<{ id: number; owner_id: string; razorpay_payment_id: string | null }>();
  if (!ledger) {
    return errorJson('Razorpay order not found for this account.', 404);
  }
  if (
    ledger.owner_id !== auth.user.id &&
    ledger.owner_id !== auth.user.authSubject
  ) {
    return errorJson('Razorpay order does not belong to this customer.', 403);
  }
  if (ledger.razorpay_payment_id && ledger.razorpay_payment_id !== paymentId) {
    return errorJson('Razorpay payment ID does not match the order ledger.', 400);
  }

  const verified = await verifyRazorpayPaymentSignature(context.env, orderId, paymentId, signature);
  if (!verified) {
    return errorJson('Invalid Razorpay payment signature; no entitlement was activated.', 400);
  }

  // Record that the client-side signature was verified. Status remains 'created'
  // until the verified Razorpay webhook transitions it to 'paid'. This is
  // idempotent: re-verifying the same payment is safe.
  await context.env.DB.prepare(
    `UPDATE platform_payments
     SET signature_verified = 1, updated_at = datetime('now')
     WHERE razorpay_order_id = ? AND signature_verified = 0`
  )
    .bind(orderId)
    .run();

  return json({
    verified: true,
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    entitlement: 'unchanged',
    message: 'Client callback verified. PAID status requires a verified Razorpay webhook.',
  });
}
