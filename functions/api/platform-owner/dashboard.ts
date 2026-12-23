// ============================================================================
// GET /api/platform-owner/dashboard — OWNER-ONLY BUSINESS INTELLIGENCE
// Read-only, tenant-safe aggregates. No customer PII, provider secrets, webhook
// payloads, payment session IDs, raw JSON, or bank details are returned.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  D1Database,
  PagesContext,
  handleOptions,
  jsonResponse,
} from '../_shared';
import {
  PLATFORM_OWNER_EMAIL,
  PLATFORM_OWNER_FULL_NAME,
  PLATFORM_OWNER_TITLE,
} from '../_ownerRole';

type SubsystemHealth = {
  name: string;
  status: 'healthy' | 'degraded' | 'down';
  detail: string;
  lastChecked: string;
};

type IncidentSummary = {
  incidentId: string;
  title: string;
  severity: string;
  status: string;
  detectedAt: string;
};

async function getSystemHealth(
  db: D1Database | undefined,
  env: Record<string, unknown> | undefined
): Promise<{
  overallStatus: 'healthy' | 'degraded' | 'outage';
  subsystems: SubsystemHealth[];
  openIncidents: IncidentSummary[];
  recentFailures: { endpoint: string; provider: string; count: number }[];
}> {
  const subsystems: SubsystemHealth[] = [];
  const downSystems: string[] = [];
  const degradedSystems: string[] = [];

  // D1 check
  {
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'D1 reachable';
    try {
      if (!db) throw new Error('D1 binding not configured');
      await db.prepare('SELECT 1 AS ok').first();
    } catch {
      status = 'down';
      detail = 'D1 unreachable';
      downSystems.push('d1');
    }
    subsystems.push({ name: 'cloudflare_d1', status, detail, lastChecked: new Date().toISOString() });
  }

  // Supabase Auth check
  {
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'Supabase Auth configured';
    try {
      const url = env?.VITE_SUPABASE_URL || env?.SUPABASE_URL;
      const anonKey = env?.VITE_SUPABASE_ANON_KEY || env?.SUPABASE_ANON_KEY;
      if (!url || !anonKey) {
        throw new Error('Supabase URL or anon key not configured');
      }
      detail = 'Supabase Auth configured';
    } catch {
      status = 'down';
      detail = 'Supabase Auth not configured';
      downSystems.push('supabase_auth');
    }
    subsystems.push({ name: 'supabase_auth', status, detail, lastChecked: new Date().toISOString() });
  }

  // Razorpay check
  {
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'Razorpay configured';
    const hasKeyId = Boolean(env?.RAZORPAY_KEY_ID);
    const hasKeySecret = Boolean(env?.RAZORPAY_KEY_SECRET);
    if (!hasKeyId || !hasKeySecret) {
      status = 'down';
      detail = 'Razorpay keys not configured';
      downSystems.push('razorpay');
    }
    subsystems.push({ name: 'razorpay', status, detail, lastChecked: new Date().toISOString() });
  }

  // Email provider check
  {
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'Email provider configured';
    const hasSmtp = Boolean(env?.SMTP_HOST && env?.SMTP_USER && env?.SMTP_PASS);
    const hasResend = Boolean(env?.RESEND_API_KEY);
    if (!hasSmtp && !hasResend) {
      status = 'down';
      detail = 'No email provider configured';
      downSystems.push('email');
    }
    subsystems.push({ name: 'email', status, detail, lastChecked: new Date().toISOString() });
  }

  // SMS provider check
  {
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'SMS provider configured';
    const hasWhatsApp = Boolean(env?.WHATSAPP_CLOUD_API_TOKEN && env?.WHATSAPP_PHONE_NUMBER_ID);
    if (!hasWhatsApp) {
      status = 'down';
      detail = 'SMS provider not configured';
      downSystems.push('sms');
    }
    subsystems.push({ name: 'sms', status, detail, lastChecked: new Date().toISOString() });
  }

  const overallStatus = downSystems.length > 0 ? 'outage' : degradedSystems.length > 0 ? 'degraded' : 'healthy';

  // Open incidents
  const openIncidents: IncidentSummary[] = [];
  if (db) {
    try {
      const result = await db.prepare(
        `SELECT incident_id, title, severity, status, detected_at
         FROM system_incident
         WHERE status IN ('open','investigating','mitigated')
         ORDER BY detected_at DESC LIMIT 10`
      ).all<{ incident_id: string; title: string; severity: string; status: string; detected_at: string }>();
      for (const r of result.results || []) {
        openIncidents.push({
          incidentId: r.incident_id,
          title: r.title,
          severity: r.severity,
          status: r.status,
          detectedAt: r.detected_at,
        });
      }
    } catch {
      // Table may not exist yet (migration 0036 not applied)
    }
  }

  // Recent API failures
  const recentFailures: { endpoint: string; provider: string; count: number }[] = [];
  if (db) {
    try {
      const result = await db.prepare(
        `SELECT endpoint, provider, COUNT(*) AS cnt
         FROM api_failure_log
         WHERE occurred_at >= datetime('now', '-60 minutes')
         GROUP BY endpoint, provider
         ORDER BY cnt DESC LIMIT 10`
      ).all<{ endpoint: string; provider: string; cnt: number }>();
      for (const r of result.results || []) {
        recentFailures.push({ endpoint: r.endpoint, provider: r.provider, count: Number(r.cnt || 0) });
      }
    } catch {
      // Table may not exist yet (migration 0036 not applied)
    }
  }

  return { overallStatus, subsystems, openIncidents, recentFailures };
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

type Row = Record<string, unknown>;

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value: unknown): number {
  return Math.round(num(value) * 100) / 100;
}

async function scalar(
  db: D1Database | undefined,
  sql: string,
  binds: unknown[] = []
): Promise<number> {
  if (!db) return 0;
  try {
    const row = await db.prepare(sql).bind(...binds).first<Row>();
    if (!row) return 0;
    const firstKey = Object.keys(row)[0];
    return num(firstKey ? row[firstKey] : 0);
  } catch {
    return 0;
  }
}

async function rows(
  db: D1Database | undefined,
  sql: string,
  binds: unknown[] = []
): Promise<Row[]> {
  if (!db) return [];
  try {
    const result = await db.prepare(sql).bind(...binds).all<Row>();
    return Array.isArray(result.results) ? result.results : [];
  } catch {
    return [];
  }
}

function groupCounts(source: Row[], key: string): Record<string, number> {
  const output: Record<string, number> = {};
  for (const row of source) {
    const label = String(row[key] ?? 'unknown');
    output[label] = num(row.cnt ?? row.count ?? 0);
  }
  return output;
}

// ============================================================================
// PAYMENT ENVIRONMENT SAFETY
// Missing, malformed, or unrecognised values are always "Unknown". Only an
// explicit sandbox/test or production/live value is classified. Sandbox rows
// are never included in the Live revenue totals.
// ============================================================================

type PaymentEnvironmentKey = 'sandbox' | 'live' | 'unknown';

type PaymentEnvironmentTotals = {
  revenue: number;
  paidCount: number;
  failedCount: number;
  pendingCount: number;
  refundedCount: number;
  refundAmount: number;
};

type MonthlyEnvironmentRevenue = {
  month: string;
  amount: number;
  environment: PaymentEnvironmentKey;
  environmentLabel: string;
};

const PAYMENT_ENVIRONMENT_LABELS: Record<PaymentEnvironmentKey, string> = {
  sandbox: 'Sandbox',
  live: 'Live',
  unknown: 'Unknown',
};

function paymentEnvironmentKey(value: unknown): PaymentEnvironmentKey {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'sandbox' || raw === 'test' || raw === 'testing' || raw.startsWith('rzp_test_')) return 'sandbox';
  if (raw === 'production' || raw === 'live' || raw.startsWith('rzp_live_')) return 'live';
  return 'unknown';
}

function paymentEnvironmentLabel(key: PaymentEnvironmentKey): string {
  return PAYMENT_ENVIRONMENT_LABELS[key];
}

function paymentStatusBucket(
  value: unknown
): 'paid' | 'failed' | 'pending' | 'refunded' | 'other' {
  const status = String(value ?? '').trim().toUpperCase();
  if (status === 'PAID') return 'paid';
  if (status === 'FAILED') return 'failed';
  if (status === 'CREATED' || status === 'PENDING') return 'pending';
  if (status === 'REFUNDED') return 'refunded';
  return 'other';
}

function emptyEnvironmentTotals(): PaymentEnvironmentTotals {
  return {
    revenue: 0,
    paidCount: 0,
    failedCount: 0,
    pendingCount: 0,
    refundedCount: 0,
    refundAmount: 0,
  };
}

function buildEnvironmentTotals(
  source: Row[]
): Record<PaymentEnvironmentKey, PaymentEnvironmentTotals> {
  const output: Record<PaymentEnvironmentKey, PaymentEnvironmentTotals> = {
    sandbox: emptyEnvironmentTotals(),
    live: emptyEnvironmentTotals(),
    unknown: emptyEnvironmentTotals(),
  };

  for (const row of source) {
    const key = paymentEnvironmentKey(row.environment);
    const bucket = paymentStatusBucket(row.status);
    const amount = money(row.amount);
    const count = num(row.cnt ?? row.count ?? 0);
    const totals = output[key];

    if (bucket === 'paid') {
      totals.revenue = money(totals.revenue + amount);
      totals.paidCount += count;
    } else if (bucket === 'failed') {
      totals.failedCount += count;
    } else if (bucket === 'pending') {
      totals.pendingCount += count;
    } else if (bucket === 'refunded') {
      totals.refundedCount += count;
      totals.refundAmount = money(totals.refundAmount + amount);
    }
  }

  return output;
}

function buildMonthlyRevenueByEnvironment(
  source: Row[]
): Record<PaymentEnvironmentKey, MonthlyEnvironmentRevenue[]> {
  const output: Record<PaymentEnvironmentKey, MonthlyEnvironmentRevenue[]> = {
    sandbox: [],
    live: [],
    unknown: [],
  };

  for (const row of source) {
    const key = paymentEnvironmentKey(row.environment);
    output[key].push({
      month: String(row.month ?? ''),
      amount: money(row.amount),
      environment: key,
      environmentLabel: paymentEnvironmentLabel(key),
    });
  }

  return output;
}

function configuredPaymentEnvironment(env: unknown): PaymentEnvironmentKey {
  if (!env || typeof env !== 'object') return 'unknown';
  const source = env as Record<string, unknown>;
  let raw = typeof source.RAZORPAY_KEY_ID === 'string' ? source.RAZORPAY_KEY_ID.trim() : '';

  if (!raw) {
    for (const key of Object.keys(source)) {
      if (key.trim() === 'RAZORPAY_KEY_ID') {
        const value = source[key];
        if (typeof value === 'string' && value.trim()) raw = value.trim();
        break;
      }
    }
  }

  return paymentEnvironmentKey(raw);
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  const currentMonth = new Date().toISOString().slice(0, 7);

  // System health & incident status (non-fatal: dashboard loads even if health tables missing)
  const systemHealth = await getSystemHealth(db, env);
  const previousDate = new Date();
  previousDate.setMonth(previousDate.getMonth() - 1);
  const previousMonth = previousDate.toISOString().slice(0, 7);

  const [currentUsers, previousUsers] = await Promise.all([
    scalar(
      db,
      `SELECT COUNT(*) AS cnt FROM vv_users WHERE substr(created_at, 1, 7) = ?`,
      [currentMonth]
    ),
    scalar(
      db,
      `SELECT COUNT(*) AS cnt FROM vv_users WHERE substr(created_at, 1, 7) = ?`,
      [previousMonth]
    ),
  ]);

  const settledAmount = 0;
  const pendingSettlementAmount = 0;
  const [
    totalCustomers,
    totalWebsites,
    publishedWebsites,
    allStores,
    activeSubscriptions,
    refundCount,
    refundAmount,
    expenseCount,
    expenseAmount,
    openTickets,
    changeRequests,
    totalOrders,
    paidOrders,
  ] = await Promise.all([
    scalar(db, `SELECT COUNT(*) AS cnt FROM vv_users WHERE role = 'customer'`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM customer_website_publications`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM customer_website_publications WHERE status = 'published'`),
    scalar(db, `SELECT COUNT(DISTINCT website_id) AS cnt FROM store_products`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM tenant_subscriptions WHERE status = 'active'`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM refunds`),
    scalar(db, `SELECT COALESCE(SUM(amount_inr), 0) AS cnt FROM refunds`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM finance_ledger WHERE entry_type = 'expense'`),
    scalar(db, `SELECT COALESCE(SUM(amount_inr), 0) AS cnt FROM finance_ledger WHERE entry_type = 'expense'`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM support_tickets WHERE status IN ('open', 'in_progress')`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM website_change_requests`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM store_orders`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM store_orders WHERE payment_status = 'paid'`),
  ]);

  const [
    websiteCustomers,
    ecommerceCustomers,
    customerStatusRows,
    websiteStatusRows,
    proposalStatusRows,
    staffRoleRows,
    recentPayments,
    recentActivity,
    backupStatusRows,
    auditLogTotal,
  ] = await Promise.all([
    scalar(db, `SELECT COUNT(DISTINCT owner_id) AS cnt FROM customer_website_publications`),
    scalar(db, `SELECT COUNT(DISTINCT owner_id) AS cnt FROM store_orders`),
    rows(db, `SELECT status, COUNT(*) AS cnt FROM vv_users WHERE role = 'customer' GROUP BY status`),
    rows(db, `SELECT status, COUNT(*) AS cnt FROM customer_website_publications GROUP BY status`),
    rows(db, `SELECT status, COUNT(*) AS cnt FROM platform_proposals GROUP BY status`),
    rows(db, `SELECT staff_role, COUNT(*) AS cnt FROM platform_staff WHERE is_active = 1 GROUP BY staff_role`),
    rows(
      db,
      `SELECT id, purpose AS entity_type, amount_inr, currency, status, created_at, razorpay_mode AS environment
       FROM platform_payments ORDER BY created_at DESC LIMIT 12`
    ),
    rows(
      db,
      `SELECT id, action, entity_type, created_at
       FROM vv_audit_log ORDER BY created_at DESC LIMIT 12`
    ),
    rows(db, `SELECT status, COUNT(*) AS cnt FROM backup_audit_records GROUP BY status`),
    scalar(db, `SELECT COUNT(*) AS cnt FROM vv_audit_log`),
  ]);

  const [environmentStatusRows, monthlyEnvironmentRows] = await Promise.all([
    rows(
      db,
      `SELECT razorpay_mode AS environment, status, COUNT(*) AS cnt, COALESCE(SUM(amount_inr), 0) AS amount
       FROM platform_payments GROUP BY razorpay_mode, status`
    ),
    rows(
      db,
      `SELECT razorpay_mode AS environment, substr(created_at, 1, 7) AS month, COALESCE(SUM(amount_inr), 0) AS amount
       FROM platform_payments
       WHERE status = 'paid' AND created_at >= date('now', '-5 months')
       GROUP BY razorpay_mode, month ORDER BY month`
    ),
  ]);

  const environmentTotals = buildEnvironmentTotals(environmentStatusRows);
  const monthlyRevenueByEnvironment = buildMonthlyRevenueByEnvironment(monthlyEnvironmentRows);
  const configuredMode = configuredPaymentEnvironment(env);

  // Live revenue is the only revenue that may be presented as business revenue.
  // Sandbox and Unknown totals are reported separately below.
  const paidRevenue = environmentTotals.live.revenue;
  const sandboxRevenue = environmentTotals.sandbox.revenue;
  const unknownRevenue = environmentTotals.unknown.revenue;
  const razorpaySuccess =
    environmentTotals.live.paidCount +
    environmentTotals.sandbox.paidCount +
    environmentTotals.unknown.paidCount;
  const razorpayFailed =
    environmentTotals.live.failedCount +
    environmentTotals.sandbox.failedCount +
    environmentTotals.unknown.failedCount;
  const razorpayRefunded =
    environmentTotals.live.refundedCount +
    environmentTotals.sandbox.refundedCount +
    environmentTotals.unknown.refundedCount;
  const pendingPayments =
    environmentTotals.live.pendingCount +
    environmentTotals.sandbox.pendingCount +
    environmentTotals.unknown.pendingCount;

  const [superAdmins, platformStaff, activePlans, totalPlans, lifetimeEntitlements] =
    await Promise.all([
      scalar(
        db,
        `SELECT COUNT(*) AS cnt FROM vv_users WHERE role = 'admin' AND id NOT IN (SELECT user_id FROM platform_owner WHERE singleton_id = 1)`
      ),
      scalar(db, `SELECT COUNT(*) AS cnt FROM platform_staff WHERE is_active = 1`),
      scalar(db, `SELECT COUNT(*) AS cnt FROM subscription_plans WHERE is_active = 1`),
      scalar(db, `SELECT COUNT(*) AS cnt FROM subscription_plans`),
      scalar(db, `SELECT COUNT(*) AS cnt FROM tenant_lifetime_entitlements WHERE status = 'active'`),
    ]);

  const growthPercent =
    previousUsers > 0 ? Math.round(((currentUsers - previousUsers) / previousUsers) * 1000) / 10 : 0;
  const expenses = money(expenseAmount) + money(refundAmount);
  const netProfit = money(paidRevenue) - expenses;

  return jsonResponse(
    {
      ok: true,
      paymentEnvironment: {
        configuredMode,
        configuredLabel: paymentEnvironmentLabel(configuredMode),
        source: 'RAZORPAY_KEY_ID',
        policy:
          'Sandbox test payments and Unknown-mode records are reported separately and are never counted as Live revenue.',
      },
      owner: {
        fullName: PLATFORM_OWNER_FULL_NAME,
        email: PLATFORM_OWNER_EMAIL,
        title: PLATFORM_OWNER_TITLE,
      },
      overview: {
        totalCustomers,
        websiteCustomers,
        ecommerceCustomers,
        totalWebsites,
        publishedWebsites,
        unpublishedWebsites: Math.max(totalWebsites - publishedWebsites, 0),
        allStores,
        activeSubscriptions,
        lifetimeEntitlements,
        totalRevenue: money(paidRevenue),
        liveRevenue: money(paidRevenue),
        sandboxRevenue: money(sandboxRevenue),
        unknownRevenue: money(unknownRevenue),
        pendingPayments,
        monthlyGrowthPercent: growthPercent,
        currentMonthUsers: currentUsers,
        previousMonthUsers: previousUsers,
      },
      finance: {
        payments: {
          successful: razorpaySuccess,
          failed: razorpayFailed,
          refunded: razorpayRefunded,
          pending: pendingPayments,
          totalRevenue: money(paidRevenue),
          sandboxRevenue: money(sandboxRevenue),
          unknownRevenue: money(unknownRevenue),
          environmentTotals,
        },
        razorpay: {
          successful: razorpaySuccess,
          failed: razorpayFailed,
          refunded: razorpayRefunded,
          pending: pendingPayments,
          totalRevenue: money(paidRevenue),
          sandboxRevenue: money(sandboxRevenue),
          unknownRevenue: money(unknownRevenue),
          environmentTotals,
        },
        settlements: {
          settledAmount: money(settledAmount),
          pendingAmount: money(pendingSettlementAmount),
        },
        refunds: { count: refundCount, amount: money(refundAmount) },
        expenses: { count: expenseCount, amount: money(expenseAmount) },
        profitAndLoss: {
          revenue: money(paidRevenue),
          expenses,
          netProfit,
        },
        monthlyRevenue: monthlyRevenueByEnvironment.live,
        monthlyRevenueByEnvironment,
        recentPayments: recentPayments.map((r) => {
          const key = paymentEnvironmentKey(r.environment);
          return {
            id: num(r.id),
            entityType: String(r.entity_type ?? ''),
            amount: money(r.amount_inr),
            currency: String(r.currency ?? 'INR'),
            status: String(r.status ?? ''),
            createdAt: String(r.created_at ?? ''),
            environment: key,
            environmentLabel: paymentEnvironmentLabel(key),
          };
        }),
      },
      customers: {
        total: totalCustomers,
        websiteCustomers,
        ecommerceCustomers,
        statusCounts: groupCounts(customerStatusRows, 'status'),
        openSupportTickets: openTickets,
      },
      websites: {
        total: totalWebsites,
        statusCounts: groupCounts(websiteStatusRows, 'status'),
        websiteRequests: changeRequests,
      },
      ecommerce: {
        stores: allStores,
        totalOrders,
        paidOrders,
      },
      team: {
        superAdmins,
        platformStaff,
        rolePermissions: groupCounts(staffRoleRows, 'staff_role'),
        activityLogs: recentActivity.map((r) => ({
          id: String(r.id ?? ''),
          action: String(r.action ?? ''),
          entityType: String(r.entity_type ?? ''),
          createdAt: String(r.created_at ?? ''),
        })),
      },
      settings: {
        plans: { total: totalPlans, active: activePlans },
        offers: proposalStatusRows.reduce((sum, r) => sum + num(r.cnt ?? r.count), 0),
        requestsByStatus: groupCounts(proposalStatusRows, 'status'),
      },
      security: {
        ownerProfile: {
          fullName: PLATFORM_OWNER_FULL_NAME,
          email: PLATFORM_OWNER_EMAIL,
          title: PLATFORM_OWNER_TITLE,
          emailVerified: auth.user.emailVerified === true,
        },
        loginSecurity: { mfaStatus: 'managed_by_supabase_auth', passwordHandling: 'owner_controlled' },
        auditLogSample: recentActivity.length,
        auditLogTotal,
        backupStatus: groupCounts(backupStatusRows, 'status'),
        criticalSettings: {
          database: Boolean(env.DB),
          supabase: Boolean(env.VITE_SUPABASE_URL || env.SUPABASE_URL),
          razorpay: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
        },
        systemHealth: {
          overallStatus: systemHealth.overallStatus,
          subsystems: systemHealth.subsystems,
          openIncidents: systemHealth.openIncidents,
          recentFailures: systemHealth.recentFailures,
        },
      },
    },
    200,
    { 'Cache-Control': 'no-store' }
  );
}
