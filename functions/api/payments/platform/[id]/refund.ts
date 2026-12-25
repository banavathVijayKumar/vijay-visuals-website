// ============================================================================
// POST /api/payments/platform/:id/refund — Super Admin Platform Refund Endpoint
// - Razorpay is the only active gateway.
// - Deterministic merchant refund_id + x-idempotency-key make retries safe.
// - Terminal REFUNDED status is written only after Razorpay confirms SUCCESS;
//   pending refunds stay visible in the refunds ledger without rewriting the
//   successful payment as refunded.
// ============================================================================

import { requireAdmin } from '../../../_auth';
import { finalizeRazorpayPlatformRefund } from '../../../_tenantAccess';
import {
  PagesContext,
  errorJson,
  json,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../../../_shared';
import {
  createRazorpayGatewayRefund,
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
  isRazorpayRequest,
  resolveRazorpayRuntimeStatus,
} from '../../../razorpay/_shared';

function toIntegerPaise(amount: unknown): number {
  if (typeof amount === 'string' && amount.trim() === '') return -1;
  const num = Number(amount);
  if (!Number.isFinite(num) || Number.isNaN(num) || num <= 0) return -1;
  return Math.round(num * 100);
}

function buildRefundIdentity({
  paymentId,
  orderId,
  amountInr,
  sequence,
}: {
  paymentId: number;
  orderId: string;
  amountInr: number;
  sequence: number;
}): {
  refundId: string;
  idempotencyKey: string;
} {
  const refundId = `rv_${paymentId}_${amountInr}_${sequence}`;
  const idempotencyKey = `rzp_refund:${orderId}:${amountInr}:${sequence}`.slice(0, 240);
  return { refundId, idempotencyKey };
}

export async function onRequestPost(context: PagesContext<{ id: string }>): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!isRazorpayRequest(env, request)) {
    return errorJson('Razorpay refunds are unavailable on this host.', 410);
  }
  const rzpStatus = await resolveRazorpayRuntimeStatus(env);
  if (!isRazorpayPreviewRequest(env, request) && rzpStatus.mode === 'test') {
    return json({ status: 'test_key_blocked', error: 'Test keys are blocked in Production.' }, 410);
  }
  if (rzpStatus.mode === 'live' && !isRazorpayProductionRequest(env, request)) {
    return json(
      { status: 'live_host_blocked', error: 'Razorpay Live Mode is authorized only on the Production host.' },
      410
    );
  }
  if (!rzpStatus.configured || (rzpStatus.mode !== 'test' && rzpStatus.mode !== 'live')) {
    return errorJson(rzpStatus.message, rzpStatus.mode === 'live_locked' ? 403 : 503);
  }
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const paymentId = Number(params.id);
  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    return errorJson('Invalid platform payment ID.', 400);
  }

  const row = await env.DB.prepare('SELECT * FROM platform_payments WHERE id = ? LIMIT 1')
    .bind(paymentId)
    .first<{
      id: number;
      website_id: string | null;
      owner_id: string;
      amount_inr: number;
      razorpay_payment_id: string | null;
      signature_verified: number;
      status: string;
      subscription_id: number | null;
      refund_id: string | null;
    }>();

  if (!row) return errorJson('Platform payment not found.', 404);

  const body =
    (await parseJsonBody<{ amountInr?: number | string | null; reason?: string; sequence?: number | string }>(
      request
    )) || {};
  const reason = sanitizeText(body.reason || 'Super Admin initiated refund', 300);
  const requestedAmount =
    body.amountInr === undefined || body.amountInr === null || body.amountInr === ''
      ? row.amount_inr
      : Number(body.amountInr);
  if (
    !Number.isFinite(requestedAmount) ||
    !Number.isInteger(requestedAmount) ||
    requestedAmount < 1 ||
    requestedAmount > row.amount_inr
  ) {
    return errorJson('Refund amount must be a whole rupee amount within the captured payment amount.', 400);
  }
  const refundAmount = requestedAmount;

  const rawSequence = body.sequence === undefined || body.sequence === '' ? 1 : Number(body.sequence);
  if (!Number.isInteger(rawSequence) || rawSequence < 1 || rawSequence > 100) {
    return errorJson('Refund sequence must be a whole number from 1 to 100.', 400);
  }
  const sequence = rawSequence;

  if (requestedAmount !== Number(row.amount_inr) || sequence !== 1) {
    return errorJson(
      'Only one full refund of the captured amount is supported here. Partial or repeat refunds require manual operator handling.',
      400
    );
  }
  const refundAmountInr = refundAmount;

  const persistedOrderRef = String((row as any).razorpay_order_id || '').trim();
  const orderId = persistedOrderRef || `vv_order_${row.id}`;
  const identity = buildRefundIdentity({
    paymentId: row.id,
    orderId,
    amountInr: refundAmountInr,
    sequence,
  });

  const findRefund = () =>
    env.DB!.prepare('SELECT * FROM refunds WHERE razorpay_refund_id = ? LIMIT 1')
      .bind(identity.refundId)
      .first<{ status: string; amount_inr: number; razorpay_refund_id: string }>();

  const existingRefund = await findRefund();
  if (existingRefund?.status === 'processed') {
    const updated = await env.DB.prepare('SELECT * FROM platform_payments WHERE id = ?')
      .bind(row.id)
      .first();
    return json({
      refunded: true,
      idempotentReplay: true,
      refund: {
        id: row.refund_id || identity.refundId,
        merchantRefundId: identity.refundId,
        status: 'SUCCESS',
        amount: Number(existingRefund.amount_inr || refundAmountInr),
      },
      payment: updated,
    });
  }

  const localCaptureConfirmed =
    String(row.status || '').toLowerCase() === 'paid' &&
    Number(row.signature_verified) === 1 &&
    Boolean(row.razorpay_payment_id);
  if (!localCaptureConfirmed) {
    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: 'super_admin',
      action: 'platform_refund_rejected_uncaptured',
      targetType: 'platform_payments',
      targetId: String(row.id),
      details: { orderId, reason: 'local ledger is not a verified captured payment' },
    });
    return errorJson('Refund rejected: payment is not confirmed as captured.', 409);
  }

  try {
    const reserve = await env.DB.prepare(
      `INSERT OR IGNORE INTO refunds
       (flow_type, website_id, platform_payment_id, store_order_id,
        razorpay_payment_id, razorpay_refund_id, amount_inr, reason,
        status, requested_by, processed_by, created_at, updated_at)
       VALUES ('platform_payment', ?, ?, NULL, ?, ?, ?, ?, 'requested', ?, ?, datetime('now'), datetime('now'))`
    )
      .bind(
        row.website_id,
        row.id,
        row.razorpay_payment_id || '',
        identity.refundId,
        refundAmountInr,
        reason,
        auth.user.id,
        auth.user.id
      )
      .run();

    if (reserve.meta?.changes === 0) {
      const concurrent = await findRefund();
      if (concurrent?.status === 'processed') {
        const updated = await env.DB.prepare('SELECT * FROM platform_payments WHERE id = ?')
          .bind(row.id)
          .first();
        return json({
          refunded: true,
          idempotentReplay: true,
          refund: {
            id: row.refund_id || identity.refundId,
            merchantRefundId: identity.refundId,
            status: 'SUCCESS',
            amount: Number(concurrent.amount_inr || refundAmountInr),
          },
          payment: updated,
        });
      }
      await env.DB.prepare(
        `UPDATE refunds
         SET status = 'requested', processed_by = ?, updated_at = datetime('now')
         WHERE razorpay_refund_id = ?`
      )
        .bind(auth.user.id, identity.refundId)
        .run();
    }

    const refund = await createRazorpayGatewayRefund(env, {
      paymentId: String(row.razorpay_payment_id || ''),
      amountInr: refundAmountInr,
      receipt: identity.refundId,
      idempotencyKey: identity.idempotencyKey,
    });
    const providerStatus = String(refund.status || '').toUpperCase();

    if (providerStatus === 'SUCCESS' || providerStatus === 'PROCESSED') {
      // Terminal revocation: cancel the subscription and revoke the durable
      // entitlement so a refunded customer can no longer publish. The
      // provider already confirmed SUCCESS above; a revocation failure is
      // audited loudly and never rolls back the completed refund.
      try {
        await finalizeRazorpayPlatformRefund(env, {
          paymentId: row.id,
          orderId,
          merchantRefundId: identity.refundId,
          razorpayRefundId: String(refund.id || ''),
          amountInr: refundAmountInr,
          reason,
          providerStatus: 'SUCCESS',
          actorId: auth.user.id,
        });
      } catch (revocationError) {
        console.error('Refund entitlement revocation failed:', revocationError);
        await writeAuditLog(env, {
          actorId: auth.user.id,
          actorRole: 'super_admin',
          action: 'platform_refund_revocation_failed',
          targetType: 'platform_payments',
          targetId: String(row.id),
          details: {
            orderId,
            merchantRefundId: identity.refundId,
            razorpayRefundId: String(refund.id || ''),
            amountInr: refundAmountInr,
          },
        }).catch(() => undefined);
      }

      await env.DB.prepare(
        `UPDATE platform_payments
         SET status = 'refunded', refund_id = ?, updated_at = datetime('now')
         WHERE id = ? AND status = 'paid'`
      )
        .bind(identity.refundId, row.id)
        .run();

      await env.DB.prepare(
        `UPDATE refunds
         SET status = 'processed', processed_by = ?, updated_at = datetime('now')
         WHERE razorpay_refund_id = ?`
      )
        .bind(auth.user.id, identity.refundId)
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: 'super_admin',
        action: 'platform_refund_processed',
        targetType: 'platform_payments',
        targetId: String(row.id),
        details: {
          orderId,
          merchantRefundId: identity.refundId,
          razorpayRefundId: refund.id,
          amountInr: refundAmountInr,
          providerStatus,
        },
      });

      const updated = await env.DB.prepare('SELECT * FROM platform_payments WHERE id = ?')
        .bind(row.id)
        .first();
      return json({ refunded: true, idempotentReplay: false, refund, payment: updated });
    }

    await env.DB.prepare(
      `UPDATE refunds
       SET status = 'created', reason = ?, processed_by = ?, updated_at = datetime('now')
       WHERE razorpay_refund_id = ?`
    )
      .bind(reason, auth.user.id, identity.refundId)
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: 'super_admin',
      action: 'platform_refund_requested',
      targetType: 'platform_payments',
      targetId: String(row.id),
      details: {
        orderId,
        merchantRefundId: identity.refundId,
        razorpayRefundId: refund.id,
        amountInr: refundAmountInr,
        providerStatus,
      },
    });

    return json({
      refunded: false,
      refundPending: true,
      idempotentReplay: false,
      refund,
      payment: row,
    });
  } catch (err) {
    await env.DB.prepare(
      `UPDATE refunds
       SET status = 'failed', updated_at = datetime('now')
       WHERE razorpay_refund_id = ?`
    )
      .bind(identity.refundId)
      .run();
    console.error('Razorpay platform refund failed:', err instanceof Error ? err.message : 'unknown');
    return errorJson('Unable to process the Razorpay refund right now.', 502);
  }
}
