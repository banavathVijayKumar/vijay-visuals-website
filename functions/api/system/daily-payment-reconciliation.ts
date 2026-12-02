// ============================================================================
// POST /api/system/daily-payment-reconciliation
// Secure external/Owner-triggered Razorpay reconciliation.
// - Owner bearer OR exact CRON_SECRET required.
// - Fetches real provider payment records for rows with a payment ID.
// - Never marks an internal payment paid from an unverified response.
// - Queues mismatches and audit events for manual review.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  PagesContext,
  errorJson,
  json,
  writeAuditLog,
  safeEqual,
} from '../_shared';

interface PaymentRow {
  id: number;
  owner_id: string;
  amount_inr: number;
  currency: string;
  razorpay_mode: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  status: string;
  signature_verified: number;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const cronSecret = String(context.env.CRON_SECRET || '').trim();
  const cronHeader = context.request.headers.get('X-Cron-Secret') || '';
  const cronAuthorized =
    Boolean(cronSecret) && Boolean(cronHeader) && safeEqual(cronHeader, cronSecret);

  let actorId = 'scheduled-reconciliation';
  let actorRole = 'cron';
  if (!cronAuthorized) {
    const auth = await requireOwner(context.request, context.env);
    if (!auth.ok) return auth.response;
    actorId = auth.user.id;
    actorRole = 'owner';
  }

  if (!context.env.DB) return errorJson('Database binding is not configured.', 503);

  const keyId = String(context.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(context.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    return json({
      ok: false,
      reconciled: false,
      reason: 'razorpay_credentials_unconfigured',
      message: 'Razorpay reconciliation cannot run without server-side Test credentials.',
    }, 503);
  }

  const rows = await context.env.DB.prepare(
    `SELECT id, owner_id, amount_inr, currency, razorpay_mode,
            razorpay_order_id, razorpay_payment_id, status, signature_verified
       FROM platform_payments
      WHERE razorpay_payment_id IS NOT NULL
        AND TRIM(razorpay_payment_id) <> ''
      ORDER BY id DESC
      LIMIT 200`
  ).all<PaymentRow>();

  let checked = 0;
  let mismatches = 0;
  let queued = 0;
  let skipped = 0;

  for (const row of rows.results || []) {
    checked++;
    try {
      const response = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(row.razorpay_payment_id || '')}`,
        {
          headers: {
            Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`),
            'Content-Type': 'application/json',
          },
        }
      );
      if (!response.ok) {
        skipped++;
        continue;
      }
      const provider = await response.json() as {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
      };

      const providerAmountPaise = Number(provider.amount);
      const internalAmountPaise = Math.round(Number(row.amount_inr || 0) * 100);
      const amountMismatch =
        Number.isFinite(providerAmountPaise) && providerAmountPaise !== internalAmountPaise;
      const currencyMismatch =
        Boolean(provider.currency) &&
        String(provider.currency).toUpperCase() !== String(row.currency || 'INR').toUpperCase();
      const orderMismatch =
        Boolean(provider.order_id) &&
        String(provider.order_id) !== String(row.razorpay_order_id);
      const statusMismatch =
        (String(provider.status || '').toLowerCase() === 'captured' && row.status !== 'paid') ||
        (['failed', 'cancelled'].includes(String(provider.status || '').toLowerCase()) &&
          row.status === 'paid');

      if (!amountMismatch && !currencyMismatch && !orderMismatch && !statusMismatch) continue;

      mismatches++;
      const existing = await context.env.DB.prepare(
        `SELECT id FROM payment_reconciliation_queue
         WHERE payment_id = ? AND status = 'pending' LIMIT 1`
      ).bind(String(row.id)).first<{ id: number }>();
      if (existing) continue;

      const issue =
        [
          amountMismatch ? 'amount_mismatch' : '',
          currencyMismatch ? 'currency_mismatch' : '',
          orderMismatch ? 'order_mismatch' : '',
          statusMismatch ? 'status_mismatch' : '',
        ].filter(Boolean).join(',');

      await context.env.DB.prepare(
        `INSERT INTO payment_reconciliation_queue
          (payment_id, order_id, amount_inr, status, detected_at, reconciliation_note)
         VALUES (?, ?, ?, 'pending', datetime('now'), ?)`
      )
        .bind(String(row.id), row.razorpay_order_id, row.amount_inr, issue)
        .run();
      queued++;
    } catch {
      skipped++;
    }
  }

  await writeAuditLog(context.env, {
    actorId,
    actorRole,
    action: 'daily_payment_reconciliation',
    targetType: 'payment_reconciliation_queue',
    targetId: 'daily',
    details: { checked, mismatches, queued, skipped, liveRowsNeverChanged: true },
  });

  return json({
    ok: true,
    reconciled: true,
    checked,
    mismatches,
    queued,
    skipped,
    liveRowsChanged: false,
  });
}
