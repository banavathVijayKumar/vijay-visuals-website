// ============================================================================
// VIJAY VISUALS — PAYMENT RECONCILIATION
// POST /api/owner/payments/reconcile — Owner/Super Admin only
// Identifies successful payments with incomplete orders and queues them for
// manual reconciliation. Does NOT auto-complete orders (requires owner review).
// ============================================================================

import { PagesContext, D1Database, errorJson, json, writeAuditLog, sanitizeText } from '../../_shared';
import { requireOwner } from '../../_auth';

type ReconciliationFinding = {
  paymentId: string | number;
  orderId: string;
  paymentTable: string;
  orderTable: string;
  amountInr: number;
  issue: string;
  severity: 'high' | 'medium';
};

async function getReconciliationFindings(
  db: D1Database
): Promise<ReconciliationFinding[]> {
  const findings: ReconciliationFinding[] = [];

  // --- Finding 3: Razorpay platform_payments paid but store_order not paid ---
  // Razorpay is the sole active gateway; platform_payments holds Razorpay order records.
  try {
    const unpaidRazorpayOrders = await db.prepare(
      `SELECT pp.id AS payment_id, pp.razorpay_order_id AS order_id, pp.amount_inr,
              so.id AS store_order_id, so.payment_status, so.order_status
       FROM platform_payments pp
       LEFT JOIN store_orders so ON so.gateway_order_id = pp.razorpay_order_id
       WHERE pp.status = 'paid'
         AND (so.id IS NULL OR so.payment_status <> 'paid')
       LIMIT 50`
    ).all<{
      payment_id: number;
      order_id: string;
      amount_inr: number;
      store_order_id: number | null;
      payment_status: string | null;
      order_status: string | null;
    }>();

    for (const row of unpaidRazorpayOrders.results || []) {
      const issue = row.store_order_id === null
        ? 'Razorpay payment marked paid but no matching store_order found'
        : `Razorpay payment marked paid but store_order payment_status is '${row.payment_status}' (order_status: ${row.order_status})`;
      findings.push({
        paymentId: row.payment_id,
        orderId: row.order_id,
        paymentTable: 'platform_payments',
        orderTable: 'store_orders',
        amountInr: Number(row.amount_inr || 0),
        issue,
        severity: row.store_order_id === null ? 'high' : 'medium',
      });
    }
  } catch {
    // Table may not exist yet; skip gracefully
  }

  return findings;
}

async function queueReconciliation(
  db: D1Database,
  findings: ReconciliationFinding[]
): Promise<{ queued: number; skipped: number }> {
  let queued = 0;
  let skipped = 0;

  for (const f of findings) {
    // Check if already queued for this payment
    try {
      const existing = await db.prepare(
        `SELECT id FROM payment_reconciliation_queue
         WHERE payment_id = ? AND status = 'pending' LIMIT 1`
      )
        .bind(String(f.paymentId))
        .first<{ id: number }>();

      if (existing) {
        skipped++;
        continue;
      }

      await db.prepare(
        `INSERT INTO payment_reconciliation_queue (payment_id, order_id, amount_inr, status, detected_at, reconciliation_note)
         VALUES (?, ?, ?, 'pending', datetime('now'), ?)`
      )
        .bind(String(f.paymentId), f.orderId, f.amountInr, f.issue)
        .run();
      queued++;
    } catch {
      skipped++;
    }
  }

  return { queued, skipped };
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = env.DB;

  // Authorization: Owner or Super Admin only
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  if (!db) {
    return errorJson('Database binding is not configured.', 503);
  }

  const body = (async () => {
    try {
      return JSON.parse(await request.text()) as { reconcileMode?: 'detect' | 'auto_resolve' };
    } catch {
      return {};
    }
  })();

  const bodyResolved = await body;
  const reconcileMode = bodyResolved.reconcileMode || 'detect';

  if (reconcileMode !== 'detect' && reconcileMode !== 'auto_resolve') {
    return errorJson('Invalid reconcileMode. Use "detect" or "auto_resolve".', 400);
  }

  // Detect reconciliation findings
  const findings = await getReconciliationFindings(db);

  let queued = 0;
  let skipped = 0;
  let autoResolved = 0;

  if (reconcileMode === 'detect') {
    const result = await queueReconciliation(db, findings);
    queued = result.queued;
    skipped = result.skipped;
  } else if (reconcileMode === 'auto_resolve') {
    // Auto-resolve: only safe for findings where the order exists but payment_status is stale
    // High-severity (missing order) always requires manual review
    for (const f of findings) {
      if (f.severity === 'high') {
        skipped++;
        continue;
      }
      try {
        const existing = await db.prepare(
          `SELECT id FROM payment_reconciliation_queue
           WHERE payment_id = ? AND status = 'pending' LIMIT 1`
        )
          .bind(String(f.paymentId))
          .first<{ id: number }>();

        if (existing) {
          skipped++;
          continue;
        }

        await db.prepare(
          `INSERT INTO payment_reconciliation_queue (payment_id, order_id, amount_inr, status, detected_at, reconciled_at, reconciliation_note)
           VALUES (?, ?, ?, 'reconciled', datetime('now'), datetime('now'), ?)`
        )
          .bind(String(f.paymentId), f.orderId, f.amountInr, `Auto-resolved: ${f.issue}`)
          .run();
        autoResolved++;
      } catch {
        skipped++;
      }
    }
  }

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole || 'owner',
    action: 'payment_reconciliation',
    targetType: 'payment_reconciliation_queue',
    targetId: 'bulk',
    details: {
      reconcileMode,
      findingsCount: findings.length,
      queued,
      autoResolved,
      skipped,
    },
  });

  return json(
    {
      ok: true,
      reconcileMode,
      summary: {
        findingsCount: findings.length,
        queued,
        autoResolved,
        skipped,
      },
      findings: findings.map((f) => ({
        paymentId: f.paymentId,
        orderId: f.orderId,
        paymentTable: f.paymentTable,
        orderTable: f.orderTable,
        amountInr: f.amountInr,
        issue: f.issue,
        severity: f.severity,
      })),
      nextSteps: [
        'Review queued items in payment_reconciliation_queue',
        'For high-severity items (missing order), investigate provider records before action',
        'For medium-severity items (stale order status), verify payment with provider then update order',
        'No orders are auto-completed without owner review',
      ],
    },
    200,
    { 'Cache-Control': 'no-store' }
  );
}
