// ============================================================================
// GET & POST /api/platform-owner/reseller-earnings
// STRICTLY OWNER-ONLY ("Domain & Hosting Earnings" & Renewal Commissions).
// - Tracks Domain Revenue, Hosting Revenue, and Other Revenue separately.
// - Separates Live vs Sandbox/Test records; never inflates Live earnings.
// - Never counts pending, failed, cancelled, or refunded rows as completed.
// - All values come exclusively from verified D1 records.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import {
  aggregateCommissionLedgerRows,
  voidOrRefundCommissionForOrder,
} from '../reseller/_commission';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    const url = new URL(request.url);
    const dateFrom = sanitizeText(url.searchParams.get('dateFrom') || '', 32);
    const dateTo = sanitizeText(url.searchParams.get('dateTo') || '', 32);
    const customer = sanitizeText(url.searchParams.get('customer') || '', 120).toLowerCase();
    const provider = sanitizeText(url.searchParams.get('provider') || '', 80).toLowerCase();
    const serviceType = sanitizeText(url.searchParams.get('serviceType') || '', 60).toLowerCase();
    const paymentStatus = sanitizeText(url.searchParams.get('paymentStatus') || '', 30).toLowerCase();
    const settlementStatus = sanitizeText(url.searchParams.get('settlementStatus') || '', 30).toLowerCase();
    const environment = sanitizeText(url.searchParams.get('environment') || '', 20).toLowerCase();

    const where: string[] = [];
    const binds: unknown[] = [];

    if (dateFrom) {
      where.push('substr(transaction_date, 1, 10) >= ?');
      binds.push(dateFrom);
    }
    if (dateTo) {
      where.push('substr(transaction_date, 1, 10) <= ?');
      binds.push(dateTo);
    }
    if (customer) {
      where.push('(LOWER(customer_id) LIKE ? OR LOWER(customer_name) LIKE ?)');
      binds.push(`%${customer}%`, `%${customer}%`);
    }
    if (provider) {
      where.push('LOWER(provider_name) LIKE ?');
      binds.push(`%${provider}%`);
    }
    if (serviceType) {
      where.push('LOWER(service_type) = ?');
      binds.push(serviceType);
    }
    if (paymentStatus) {
      where.push('LOWER(payment_status) = ?');
      binds.push(paymentStatus);
    }
    if (settlementStatus) {
      where.push('LOWER(settlement_status) = ?');
      binds.push(settlementStatus);
    }
    if (environment === 'live' || environment === 'sandbox') {
      where.push('LOWER(environment) = ?');
      binds.push(environment);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const ledgerRes = await env.DB.prepare(
      `SELECT * FROM owner_commission_ledger ${whereSql} ORDER BY transaction_date DESC, id DESC LIMIT 500`
    )
      .bind(...binds)
      .all<Record<string, unknown>>();

    const rows = ledgerRes.results || [];
    const summary = aggregateCommissionLedgerRows(rows, { includeSandboxInPrimary: false });

    // Monthly & Yearly series from verified paid live rows
    const monthlyMap = new Map<string, { month: string; revenueInr: number; netEarningsInr: number }>();
    const yearlyMap = new Map<string, { year: string; revenueInr: number; netEarningsInr: number }>();

    for (const r of rows) {
      if (String(r.payment_status) !== 'paid' || String(r.environment) !== 'live') continue;
      const dt = String(r.transaction_date || '');
      const month = dt.slice(0, 7);
      const year = dt.slice(0, 4);
      const selling = Number(r.customer_selling_price_inr || 0);
      const net = Number(r.net_earnings_inr || 0);
      if (month) {
        const cur = monthlyMap.get(month) || { month, revenueInr: 0, netEarningsInr: 0 };
        cur.revenueInr += selling;
        cur.netEarningsInr += net;
        monthlyMap.set(month, cur);
      }
      if (year) {
        const curY = yearlyMap.get(year) || { year, revenueInr: 0, netEarningsInr: 0 };
        curY.revenueInr += selling;
        curY.netEarningsInr += net;
        yearlyMap.set(year, curY);
      }
    }

    // Upcoming & completed renewals summary
    const [upcomingDomainsRes, upcomingHostingRes, renewalsHistoryRes] = await Promise.all([
      env.DB.prepare(
        `SELECT td.id, td.domain_name, td.owner_id, td.expiry_date, td.renewal_date, td.auto_renew,
                COALESCE(m.renewal_price_inr, 0) AS renewal_price_inr
         FROM tenant_domains td
         LEFT JOIN tenant_domain_reseller_meta m ON m.domain_id = td.id
         WHERE td.expiry_date IS NOT NULL AND td.expiry_date != ''
           AND td.status NOT IN ('disconnected', 'rejected')
         ORDER BY td.expiry_date ASC LIMIT 50`
      ).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT id, domain_name, plan_code, owner_id, expiry_date, renewal_price_inr, auto_renew, status
         FROM tenant_hosting_accounts
         WHERE expiry_date IS NOT NULL AND expiry_date != ''
           AND status IN ('active', 'provisioning')
         ORDER BY expiry_date ASC LIMIT 50`
      ).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT * FROM service_renewal_history ORDER BY created_at DESC LIMIT 100`
      ).all<Record<string, unknown>>(),
    ]);

    const renewalRows = rows.filter(
      (r) =>
        (r.service_type === 'domain_renewal' || r.service_type === 'hosting_renewal') &&
        r.payment_status === 'paid' &&
        r.environment === 'live'
    );
    const renewalSummary = {
      upcomingDomainsCount: (upcomingDomainsRes.results || []).length,
      upcomingHostingCount: (upcomingHostingRes.results || []).length,
      renewalsCompletedCount: (renewalsHistoryRes.results || []).filter(
        (h) => h.status === 'completed' && Number(h.provider_confirmed) === 1
      ).length,
      renewalRevenueInr: renewalRows.reduce((s, r) => s + Number(r.customer_selling_price_inr || 0), 0),
      renewalProviderCostsInr: renewalRows.reduce((s, r) => s + Number(r.provider_wholesale_cost_inr || 0), 0),
      renewalMarginInr: renewalRows.reduce((s, r) => s + Number(r.net_earnings_inr || 0), 0),
      pendingRenewalCommissionsInr: rows
        .filter(
          (r) =>
            (r.service_type === 'domain_renewal' || r.service_type === 'hosting_renewal') &&
            r.payment_status === 'paid' &&
            r.settlement_status === 'pending' &&
            r.environment === 'live'
        )
        .reduce((s, r) => s + Number(r.net_earnings_inr || 0), 0),
      settledRenewalCommissionsInr: renewalRows
        .filter((r) => r.settlement_status === 'settled')
        .reduce((s, r) => s + Number(r.net_earnings_inr || 0), 0),
    };

    return jsonResponse({
      ok: true,
      summary,
      monthlyRevenue: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
      yearlyRevenue: Array.from(yearlyMap.values()).sort((a, b) => a.year.localeCompare(b.year)),
      renewalSummary,
      upcomingRenewals: {
        domains: upcomingDomainsRes.results || [],
        hosting: upcomingHostingRes.results || [],
      },
      transactions: rows,
    });
  } catch (err) {
    return errorJson(
      err instanceof Error ? `Unable to load Owner earnings report: ${err.message}` : 'Unable to load earnings.',
      503
    );
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    action?: 'mark_settled' | 'mark_refunded';
    ledgerId?: number;
    serviceOrderId?: number;
    refundAmountInr?: number;
  }>(request);
  if (!body) return errorJson('Invalid JSON payload.', 400);

  if (body.action === 'mark_settled' && Number.isInteger(body.ledgerId)) {
    const row = await env.DB.prepare(
      'SELECT id, payment_status, settlement_status, environment FROM owner_commission_ledger WHERE id = ? LIMIT 1'
    )
      .bind(body.ledgerId)
      .first<{ id: number; payment_status: string; settlement_status: string; environment: string }>();
    if (!row) return errorJson('Ledger entry not found.', 404);
    if (row.payment_status !== 'paid') {
      return errorJson('Only paid commissions can be marked settled.', 400);
    }

    await env.DB.prepare(
      `UPDATE owner_commission_ledger SET settlement_status = 'settled', updated_at = datetime('now') WHERE id = ?`
    )
      .bind(row.id)
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: 'platform_owner',
      action: 'owner_commission_settled',
      targetType: 'owner_commission_ledger',
      targetId: String(row.id),
    });

    return jsonResponse({ ok: true, ledgerId: row.id, settlementStatus: 'settled' });
  }

  if (body.action === 'mark_refunded' && Number.isInteger(body.serviceOrderId)) {
    await voidOrRefundCommissionForOrder(
      env.DB,
      Number(body.serviceOrderId),
      'refunded',
      body.refundAmountInr
    );
    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: 'platform_owner',
      action: 'owner_commission_refund_adjusted',
      targetType: 'reseller_service_orders',
      targetId: String(body.serviceOrderId),
      details: { refundAmountInr: body.refundAmountInr },
    });
    return jsonResponse({ ok: true, serviceOrderId: body.serviceOrderId, status: 'refunded' });
  }

  return errorJson('Invalid Owner commission ledger action.', 400);
}
