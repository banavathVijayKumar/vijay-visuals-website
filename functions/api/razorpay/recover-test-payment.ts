// ============================================================================
// POST /api/razorpay/recover-test-payment — Preview-only TEST payment recovery
// - Platform Owner authenticated only; Preview host + Razorpay Test Mode only.
// - Recovers a TEST ONLY ledger row whose captured webhook never arrived by
//   re-verifying the payment server-side against the Razorpay Payments API.
// - Accepts ONLY { orderId, paymentId }. Amount, currency, status and owner
//   are never trusted from the caller — they come from the ledger row and the
//   provider response, and must all match exactly before any D1 update.
// - Idempotent: an already-paid row with the same payment ID is a no-op; a
//   different payment ID against a paid row is rejected. TEST packages never
//   receive a subscription or entitlement from this endpoint.
// - Never logs secrets, credentials, provider response bodies, or customer
//   details. No webhook event row is ever fabricated by this endpoint.
// ============================================================================

import { requireOwner } from '../_auth';
import { isRazorpayTestPackageCode } from '../_planTiers';
import type { PagesContext } from '../_shared';
import { errorJson, json, parseJsonBody, sanitizeText, writeAuditLog } from '../_shared';
import {
  buildRazorpayBasicAuthHeader,
  getRazorpayPreviewStatus,
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
  isRazorpayRequest,
} from './_shared';

interface RecoveryLedgerRow {
  id: number;
  owner_id: string;
  plan_code: string;
  amount_inr: number;
  currency: string | null;
  status: string;
  razorpay_payment_id: string | null;
}

interface ProviderPaymentSummary {
  id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
}

function changesOf(result: unknown): number {
  const changes = (result as { meta?: { changes?: number } } | undefined)?.meta?.changes;
  return Number.isFinite(changes) ? Number(changes) : 1;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isRazorpayRequest(context.env, context.request)) {
    return errorJson('Razorpay recovery is unavailable on this host.', 410);
  }

  const status = getRazorpayPreviewStatus(context.env);
  if (!isRazorpayPreviewRequest(context.env, context.request) && status.mode === 'test') {
    return json({ status: 'test_key_blocked', message: 'Test keys are blocked in Production.' }, 410);
  }
  if (status.mode === 'live' && !isRazorpayProductionRequest(context.env, context.request)) {
    return json(
      { status: 'live_host_blocked', message: 'Razorpay Live Mode recovery is authorized only on the Production host.' },
      410
    );
  }
  if (!status.configured || status.mode !== 'test') {
    return json(
      { status: status.mode === 'live_locked' ? 'live_key_blocked' : 'setup_required', message: status.message },
      status.mode === 'live_locked' ? 403 : 503
    );
  }

  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;
  if (!context.env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{ orderId?: string; paymentId?: string }>(context.request);
  const orderId = sanitizeText(body?.orderId || '', 120);
  const paymentId = sanitizeText(body?.paymentId || '', 120);
  if (!orderId || !paymentId) {
    return errorJson('Missing orderId or paymentId.', 400);
  }

  const ledger = await context.env.DB.prepare(
    `SELECT id, owner_id, plan_code, amount_inr, currency, status, razorpay_payment_id
       FROM platform_payments
      WHERE razorpay_order_id = ? LIMIT 1`
  )
    .bind(orderId)
    .first<RecoveryLedgerRow>();
  if (!ledger) {
    return errorJson('Razorpay order not found in the ledger.', 404);
  }
  if (!isRazorpayTestPackageCode(ledger.plan_code || '')) {
    return json(
      { ok: false, reason: 'not_test_package', message: 'Recovery is available only for TEST ONLY packages.' },
      403
    );
  }
  if (ledger.status === 'paid') {
    if (ledger.razorpay_payment_id === paymentId) {
      return json({
        ok: true,
        recovered: false,
        alreadyRecovered: true,
        orderId,
        paymentId,
        planCode: ledger.plan_code,
        status: 'paid',
        entitlement: 'none',
        message: 'This TEST payment was already recovered. No change was made.',
      });
    }
    return json(
      { ok: false, reason: 'different_payment_already_recorded', message: 'A different payment is already recorded for this order. Recovery refused.' },
      409
    );
  }
  if (ledger.status !== 'created') {
    return json(
      { ok: false, reason: 'ledger_not_created', message: 'Only a created TEST ledger row can be recovered.' },
      409
    );
  }
  if (!ledger.owner_id) {
    return json(
      { ok: false, reason: 'ledger_owner_missing', message: 'The ledger row has no owner. Recovery refused.' },
      409
    );
  }

  const authHeader = buildRazorpayBasicAuthHeader(context.env);
  if (!authHeader) {
    return errorJson('Razorpay credentials are not configured.', 503);
  }

  let provider: ProviderPaymentSummary;
  try {
    const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok) {
      return json(
        { ok: false, reason: 'provider_fetch_failed', message: 'Razorpay did not return this payment. No ledger change was made.' },
        502
      );
    }
    provider = (await response.json()) as ProviderPaymentSummary;
  } catch {
    return json(
      { ok: false, reason: 'provider_fetch_failed', message: 'Razorpay payment lookup failed. No ledger change was made.' },
      502
    );
  }

  const reject = async (reason: string, message: string): Promise<Response> => {
    await writeAuditLog(context.env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole || 'owner',
      action: 'razorpay_test_recovery_rejected',
      targetType: 'platform_payments',
      targetId: String(ledger.id),
      details: { orderId, paymentId, planCode: ledger.plan_code, reason, testOnly: true },
    });
    return json({ ok: false, reason, message }, 409);
  };

  if (String(provider.id || '') !== paymentId) {
    return reject('payment_id_mismatch', 'Provider payment ID does not match the requested payment. No ledger change was made.');
  }
  if (String(provider.order_id || '') !== orderId) {
    return reject('order_mismatch', 'Provider payment belongs to a different order. No ledger change was made.');
  }
  if (String(provider.status || '').toLowerCase() !== 'captured') {
    return reject('payment_not_captured', 'Provider payment is not captured. No ledger change was made.');
  }
  const providerAmountPaise = Number(provider.amount);
  const ledgerAmountPaise = Math.round(Number(ledger.amount_inr || 0) * 100);
  if (!Number.isFinite(providerAmountPaise) || providerAmountPaise !== ledgerAmountPaise) {
    return reject('amount_mismatch', 'Provider amount does not match the ledger amount. No ledger change was made.');
  }
  const ledgerCurrency = String(ledger.currency || 'INR').toUpperCase();
  if (!provider.currency || String(provider.currency).toUpperCase() !== ledgerCurrency) {
    return reject('currency_mismatch', 'Provider currency does not match the ledger currency. No ledger change was made.');
  }

  const update = await context.env.DB.prepare(
    `UPDATE platform_payments
        SET razorpay_payment_id = ?, signature_verified = 1, status = 'paid',
            paid_at = datetime('now'), updated_at = datetime('now')
      WHERE razorpay_order_id = ? AND status <> 'paid'`
  )
    .bind(paymentId, orderId)
    .run();

  if (!(changesOf(update) > 0)) {
    const current = await context.env.DB.prepare(
      'SELECT status, razorpay_payment_id FROM platform_payments WHERE razorpay_order_id = ? LIMIT 1'
    )
      .bind(orderId)
      .first<{ status: string; razorpay_payment_id: string | null }>();
    if (current?.status === 'paid' && current.razorpay_payment_id === paymentId) {
      return json({
        ok: true,
        recovered: false,
        alreadyRecovered: true,
        orderId,
        paymentId,
        planCode: ledger.plan_code,
        status: 'paid',
        entitlement: 'none',
        message: 'This TEST payment was already recovered. No change was made.',
      });
    }
    return json(
      { ok: false, reason: 'ledger_race_conflict', message: 'The ledger changed during recovery. No duplicate update was applied.' },
      409
    );
  }

  await writeAuditLog(context.env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole || 'owner',
    action: 'razorpay_test_payment_recovered',
    targetType: 'platform_payments',
    targetId: String(ledger.id),
    details: {
      orderId,
      paymentId,
      planCode: ledger.plan_code,
      amountInr: Number(ledger.amount_inr || 0),
      testOnly: true,
      verificationSource: 'provider_api_fetch',
      recovered: true,
    },
  });

  return json({
    ok: true,
    recovered: true,
    alreadyRecovered: false,
    orderId,
    paymentId,
    planCode: ledger.plan_code,
    status: 'paid',
    entitlement: 'none',
    message: 'TEST payment verified with Razorpay and recovered into the ledger. No entitlement was granted.',
  });
}
