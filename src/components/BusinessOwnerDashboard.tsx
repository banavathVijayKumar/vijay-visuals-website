// ============================================================================
// VIJAY VISUALS — BUSINESS OWNER DASHBOARD
// Separate platform-owner workspace. The server is the authority: this page
// only renders after useAuth receives the server-verified Owner flag.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BadgeCheck,
  BarChart3,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Coins,
  CreditCard,
  Database,
  Globe2,
  LockKeyhole,
  Mail,
  Monitor,
  Package,
  Phone,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Store,
  UserCheck,
  Users,
  WalletCards,
  WifiOff,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { canAccessBusinessOwnerDashboard } from '../lib/dashboardAccess';
import { useAuth } from '../hooks/useAuth';
import { VijayVisualsLogo } from './VijayVisualsLogo';
import { OwnerTemplatePricing } from './OwnerTemplatePricing';
import { OwnerTemplateDemos } from './OwnerTemplateDemos';
import { OwnerResellerEarningsPanel } from './OwnerResellerEarningsPanel';
import { SpecialCustomersPanel } from './SpecialCustomersPanel';

const OWNER_EMAIL = 'vk66278@gmail.com';

type PaymentEnvironmentKey = 'live' | 'sandbox' | 'unknown';

const PAYMENT_ENVIRONMENT_KEYS: PaymentEnvironmentKey[] = ['live', 'sandbox', 'unknown'];

const PAYMENT_ENVIRONMENT_LABELS: Record<PaymentEnvironmentKey, string> = {
  live: 'Live',
  sandbox: 'Sandbox (test)',
  unknown: 'Unknown',
};

const PAYMENT_ENVIRONMENT_BADGES: Record<PaymentEnvironmentKey, string> = {
  live: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  sandbox: 'border-amber-300/30 bg-amber-300/10 text-amber-200',
  unknown: 'border-slate-400/30 bg-slate-400/10 text-slate-200',
};

type EnvironmentTotals = {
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

interface OwnerDashboardData {
  ok: boolean;
  paymentEnvironment: {
    configuredMode: PaymentEnvironmentKey;
    configuredLabel: string;
    source: string;
    policy: string;
  };
  owner: { fullName: string; email: string; title: string };
  overview: {
    totalCustomers: number;
    websiteCustomers: number;
    ecommerceCustomers: number;
    totalWebsites: number;
    publishedWebsites: number;
    unpublishedWebsites: number;
    allStores: number;
    activeSubscriptions: number;
    lifetimeEntitlements: number;
    totalRevenue: number;
    liveRevenue: number;
    sandboxRevenue: number;
    unknownRevenue: number;
    pendingPayments: number;
    monthlyGrowthPercent: number;
    currentMonthUsers: number;
    previousMonthUsers: number;
  };
  finance: {
    payments: {
      successful: number;
      failed: number;
      refunded: number;
      pending: number;
      totalRevenue: number;
      sandboxRevenue: number;
      unknownRevenue: number;
      environmentTotals: Record<PaymentEnvironmentKey, EnvironmentTotals>;
    };
    settlements: { settledAmount: number; pendingAmount: number };
    refunds: { count: number; amount: number };
    expenses: { count: number; amount: number };
    profitAndLoss: { revenue: number; expenses: number; netProfit: number };
    monthlyRevenue: MonthlyEnvironmentRevenue[];
    monthlyRevenueByEnvironment: Record<PaymentEnvironmentKey, MonthlyEnvironmentRevenue[]>;
    recentPayments: Array<{
      id: number;
      entityType: string;
      amount: number;
      currency: string;
      status: string;
      createdAt: string;
      environment: PaymentEnvironmentKey;
      environmentLabel: string;
    }>;
  };
  customers: {
    total: number;
    websiteCustomers: number;
    ecommerceCustomers: number;
    statusCounts: Record<string, number>;
    openSupportTickets: number;
  };
  websites: {
    total: number;
    statusCounts: Record<string, number>;
    websiteRequests: number;
  };
  ecommerce: { stores: number; totalOrders: number; paidOrders: number };
  team: {
    superAdmins: number;
    platformStaff: number;
    rolePermissions: Record<string, number>;
    activityLogs: Array<{ id: string; action: string; entityType: string; createdAt: string }>;
  };
  settings: {
    plans: { total: number; active: number };
    offers: number;
    requestsByStatus: Record<string, number>;
  };
  security: {
    ownerProfile: { fullName: string; email: string; title: string; emailVerified: boolean };
    loginSecurity: { mfaStatus: string; passwordHandling: string };
    auditLogSample: number;
    auditLogTotal: number;
    backupStatus: Record<string, number>;
    criticalSettings: Record<string, boolean>;
    systemHealth: {
      overallStatus: 'healthy' | 'degraded' | 'outage';
      subsystems: Array<{ name: string; status: 'healthy' | 'degraded' | 'down'; detail: string; lastChecked: string }>;
      openIncidents: Array<{ incidentId: string; title: string; severity: string; status: string; detectedAt: string }>;
      recentFailures: Array<{ endpoint: string; provider: string; count: number }>;
    };
  };
}

type ModuleKey =
  | 'overview'
  | 'finance'
  | 'reseller_earnings'
  | 'commission_settings'
  | 'customers'
  | 'websites'
  | 'ecommerce'
  | 'team'
  | 'settings'
  | 'security'
  | 'template_demos'
  | 'special_customers';

const MODULES: Array<{ key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', label: 'Business Overview', icon: BarChart3 },
  { key: 'finance', label: 'Financial Management', icon: WalletCards },
  { key: 'reseller_earnings', label: 'Domain & Hosting Earnings', icon: Globe2 },
  { key: 'commission_settings', label: 'Commission Settings', icon: Sliders },
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'websites', label: 'Websites', icon: Globe2 },
  { key: 'template_demos', label: 'Template Demos', icon: Monitor },
  { key: 'ecommerce', label: 'E-Commerce', icon: ShoppingBag },
  { key: 'team', label: 'Team & Staff', icon: BadgeCheck },
  { key: 'settings', label: 'Pricing & Offers', icon: ClipboardList },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'special_customers', label: 'Special Customers', icon: UserCheck },
];

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function formatMoney(value: number | undefined): string {
  return inr.format(Number(value || 0));
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#242433] bg-[#0D0D14]/95 p-4 sm:p-6 shadow-[0_18px_60px_rgba(0,0,0,0.35)]">
      <div className="mb-4">
        <h3 className="font-luxury text-lg sm:text-xl text-[#F5E2AC]">{title}</h3>
        {subtitle ? <p className="mt-1 text-xs sm:text-sm text-[#8E8EA2]">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  );
}

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  accent = false,
}: {
  label: string;
  value: string | number;
  detail?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        accent
          ? 'border-[#D4AF37]/40 bg-gradient-to-br from-[#D4AF37]/12 to-[#0D0D14]'
          : 'border-[#242433] bg-[#101019]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <Icon className={`h-5 w-5 ${accent ? 'text-[#ECC86A]' : 'text-[#9E9EB2]'}`} />
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#77778A]">{label}</span>
      </div>
      <p className="font-mono-tabular mt-3 text-xl sm:text-2xl font-semibold text-white">{value}</p>
      {detail ? <p className="mt-1 text-[11px] text-[#8E8EA2]">{detail}</p> : null}
    </div>
  );
}

function CountGrid({ values }: { values: Record<string, number> }) {
  const entries = Object.entries(values || {});
  if (entries.length === 0) return <p className="text-sm text-[#8E8EA2]">No records yet.</p>;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {entries.map(([key, value]) => (
        <div key={key} className="rounded-lg border border-[#242433] bg-[#101019] px-3 py-2">
          <p className="text-[10px] uppercase tracking-[0.12em] text-[#77778A]">{key.replaceAll('_', ' ')}</p>
          <p className="font-mono-tabular mt-1 text-lg text-white">{value}</p>
        </div>
      ))}
    </div>
  );
}

type RevenueChartPoint = MonthlyEnvironmentRevenue & { width: string };

function EnvironmentBadge({ environment }: { environment: PaymentEnvironmentKey }) {
  const safeKey: PaymentEnvironmentKey = PAYMENT_ENVIRONMENT_KEYS.includes(environment)
    ? environment
    : 'unknown';
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${PAYMENT_ENVIRONMENT_BADGES[safeKey]}`}
    >
      {PAYMENT_ENVIRONMENT_LABELS[safeKey]}
    </span>
  );
}

function RevenueSeries({ title, rows }: { title: string; rows: RevenueChartPoint[] }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-[#8E8EA2]">No successful {title.toLowerCase()} payments recorded yet.</p>
      ) : (
        <div className="space-y-3">
          {rows.map((item) => (
            <div key={`${item.environment}-${item.month}`} className="grid grid-cols-[64px_1fr_100px] items-center gap-3">
              <span className="text-xs text-[#8E8EA2]">{item.month}</span>
              <div className="h-2 rounded-full bg-[#1A1A26]">
                <div className="h-2 rounded-full bg-gold-gradient" style={{ width: item.width }} />
              </div>
              <span className="font-mono-tabular text-right text-xs text-white">
                {formatMoney(item.amount)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface BusinessOwnerDashboardProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onGoDashboards: () => void;
  onNavigate?: (view: string) => void;
}

export const BusinessOwnerDashboard: React.FC<BusinessOwnerDashboardProps> = ({
  onNotify,
  onGoDashboards,
  onNavigate,
}) => {
  const { isPlatformOwner, loading, openAuthModal } = useAuth();
  const hasAccess = !loading && canAccessBusinessOwnerDashboard(isPlatformOwner);
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [module, setModule] = useState<ModuleKey>('overview');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!hasAccess) return;
    setBusy(true);
    setError(null);
    try {
      const response = await apiFetch<OwnerDashboardData>('/api/platform-owner/dashboard');
      setData(response);
    } catch (err: any) {
      const message = String(err?.message || 'Unable to load the Owner dashboard.');
      setData(null);
      setError(message);
      onNotify(message, 'error');
    } finally {
      setBusy(false);
    }
  }, [hasAccess, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const revenueChart = useMemo(() => {
    const output: Record<PaymentEnvironmentKey, RevenueChartPoint[]> = {
      live: [],
      sandbox: [],
      unknown: [],
    };

    for (const key of PAYMENT_ENVIRONMENT_KEYS) {
      const series = data?.finance.monthlyRevenueByEnvironment?.[key] || [];
      const max = Math.max(...series.map((item) => item.amount), 1);
      output[key] = series.map((item) => ({
        ...item,
        width: `${Math.max((item.amount / max) * 100, 2)}%`,
      }));
    }

    return output;
  }, [data]);

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center text-[#9E9EB2]">
        Verifying Owner access…
      </main>
    );
  }

  if (!hasAccess) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-2xl border border-rose-400/30 bg-[#120C12] p-8 text-center">
          <LockKeyhole className="mx-auto h-10 w-10 text-rose-300" />
          <h1 className="font-luxury mt-4 text-2xl text-white">Owner access required</h1>
          <p className="mt-3 text-sm text-[#A5A5B8]">
            This workspace is restricted to the verified Business Owner account. Super Admin and
            customer sessions cannot access it.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal('signin')}
            className="mt-6 rounded-full bg-gold-gradient px-5 py-2.5 text-sm font-semibold text-[#08080A]"
          >
            Sign in as {OWNER_EMAIL}
          </button>
          <button
            type="button"
            onClick={onGoDashboards}
            className="mt-3 block w-full text-sm text-[#9E9EB2] hover:text-white"
          >
            Back to Workspaces
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-12">
      <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <VijayVisualsLogo variant="compact" size="sm" mode="dark" />
          <p className="mt-4 text-[11px] uppercase tracking-[0.28em] text-[#D4AF37]">
            Exclusive Founder Workspace
          </p>
          <h1 className="font-luxury mt-2 text-3xl sm:text-4xl text-white">Business Owner Dashboard</h1>
          <p className="mt-2 text-sm text-[#9E9EB2]">
            {data?.owner.fullName || 'Vijay Kumar'} · {data?.owner.title || 'Founder & Creative Director'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 self-start rounded-full border border-[#D4AF37]/40 px-4 py-2 text-sm font-medium text-[#F5E2AC] hover:bg-[#D4AF37]/10 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      {error ? (
        <div className="mb-6 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      ) : null}

      {!data ? (
        <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-10 text-center text-[#9E9EB2]">
          {busy ? 'Loading verified business intelligence…' : 'No business data available.'}
        </div>
      ) : (
        <>
          <nav className="no-scrollbar mb-6 flex gap-2 overflow-x-auto rounded-xl border border-[#20202E] bg-[#0B0B11] p-2">
            {MODULES.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setModule(key)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  module === key
                    ? 'bg-gold-gradient text-[#08080A]'
                    : 'text-[#9E9EB2] hover:bg-[#171722] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </nav>

          {module === 'overview' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                <StatCard label="Customers" value={data.overview.totalCustomers} icon={Users} accent />
                <StatCard label="Websites" value={data.overview.totalWebsites} icon={Globe2} />
                <StatCard label="Stores" value={data.overview.allStores} icon={Store} />
                <StatCard label="Active Subs" value={data.overview.activeSubscriptions} icon={BadgeCheck} />
                <StatCard label="Live revenue" value={formatMoney(data.overview.liveRevenue)} icon={CircleDollarSign} accent />
                <StatCard label="Sandbox (test)" value={formatMoney(data.overview.sandboxRevenue)} icon={CreditCard} />
                <StatCard label="Unknown mode" value={formatMoney(data.overview.unknownRevenue)} icon={Activity} />
                <StatCard label="Pending" value={data.overview.pendingPayments} icon={CreditCard} />
                <StatCard label="Growth" value={`${data.overview.monthlyGrowthPercent}%`} icon={BarChart3} />
                <StatCard label="Published" value={data.overview.publishedWebsites} icon={Globe2} />
              </div>
              <Panel
                title="Revenue trajectory by payment mode"
                subtitle={`Recorded payment environment: ${data.paymentEnvironment.configuredLabel}. Sandbox test payments are never included in Live revenue.`}
              >
                <div className="space-y-6">
                  {PAYMENT_ENVIRONMENT_KEYS.map((key) => (
                    <RevenueSeries
                      key={key}
                      title={PAYMENT_ENVIRONMENT_LABELS[key]}
                      rows={revenueChart[key]}
                    />
                  ))}
                </div>
                <p className="mt-5 text-xs text-[#8E8EA2]">{data.paymentEnvironment.policy}</p>
              </Panel>
            </div>
          ) : null}

          {module === 'finance' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                <StatCard label="Historical successful payments (all modes)" value={data.finance.payments.successful} icon={CreditCard} accent />
                <StatCard label="Failed" value={data.finance.payments.failed} icon={Activity} />
                <StatCard label="Refunds" value={data.finance.refunds.count} icon={Coins} />
                <StatCard label="Live net (est.)" value={formatMoney(data.finance.profitAndLoss.netProfit)} icon={CircleDollarSign} accent />
                <StatCard label="Expenses" value={formatMoney(data.finance.expenses.amount)} icon={WalletCards} />
                <StatCard label="Settled" value={formatMoney(data.finance.settlements.settledAmount)} icon={BadgeCheck} />
                <StatCard label="Pending settle" value={formatMoney(data.finance.settlements.pendingAmount)} icon={CreditCard} />
                <StatCard label="Refund value" value={formatMoney(data.finance.refunds.amount)} icon={Coins} />
              </div>
              <Panel
                title="Payment environment"
                subtitle={`Recorded payment environment: ${data.paymentEnvironment.configuredLabel}. Revenue totals are separated by mode.`}
              >
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <StatCard label="Live revenue" value={formatMoney(data.finance.payments.totalRevenue)} icon={CircleDollarSign} accent />
                  <StatCard label="Sandbox (test) revenue" value={formatMoney(data.finance.payments.sandboxRevenue)} icon={CreditCard} />
                  <StatCard label="Unclassified payment revenue" value={formatMoney(data.finance.payments.unknownRevenue)} icon={Activity} />
                </div>
                <p className="mt-4 text-xs text-[#8E8EA2]">
                  Sandbox test payments and Unknown-mode records are never counted as Live revenue or Live net (est.).
                </p>
              </Panel>
              <Panel title="Historical payment records" subtitle="Aggregate-safe fields only; no customer or bank details">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="text-[#77778A]">
                      <tr>
                        <th className="py-2">Order</th>
                        <th className="py-2">Type</th>
                        <th className="py-2">Amount</th>
                        <th className="py-2">Status</th>
                        <th className="py-2">Mode</th>
                        <th className="py-2">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D1D28] text-[#D7D7E2]">
                      {data.finance.recentPayments.length === 0 ? (
                        <tr><td colSpan={6} className="py-4 text-[#8E8EA2]">No payment records yet.</td></tr>
                      ) : (
                        data.finance.recentPayments.map((payment) => (
                          <tr key={payment.id}>
                            <td className="py-2 font-mono-tabular">#{payment.id}</td>
                            <td className="py-2">{payment.entityType.replaceAll('_', ' ')}</td>
                            <td className="py-2 font-mono-tabular">{formatMoney(payment.amount)}</td>
                            <td className="py-2">{payment.status}</td>
                            <td className="py-2"><EnvironmentBadge environment={payment.environment} /></td>
                            <td className="py-2 text-[#8E8EA2]">{payment.createdAt}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>
          ) : null}

          {module === 'customers' ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Customer portfolio" subtitle="Strictly aggregate counts">
                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Total" value={data.customers.total} icon={Users} accent />
                  <StatCard label="Website" value={data.customers.websiteCustomers} icon={Globe2} />
                  <StatCard label="Store" value={data.customers.ecommerceCustomers} icon={ShoppingBag} />
                  <StatCard label="Open support" value={data.customers.openSupportTickets} icon={Activity} />
                </div>
              </Panel>
              <Panel title="Customer status" subtitle="Account state distribution">
                <CountGrid values={data.customers.statusCounts} />
              </Panel>
            </div>
          ) : null}

          {module === 'websites' ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Website portfolio" subtitle="Published and unpublished customer websites">
                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Total" value={data.websites.total} icon={Globe2} accent />
                  <StatCard label="Published" value={data.overview.publishedWebsites} icon={BadgeCheck} />
                  <StatCard label="Unpublished" value={data.overview.unpublishedWebsites} icon={Building2} />
                  <StatCard label="Requests" value={data.websites.websiteRequests} icon={ClipboardList} />
                </div>
              </Panel>
              <Panel title="Website status" subtitle="Publication state distribution">
                <CountGrid values={data.websites.statusCounts} />
              </Panel>
            </div>
          ) : null}

          {module === 'ecommerce' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <StatCard label="Stores" value={data.ecommerce.stores} icon={Store} accent />
                <StatCard label="Orders" value={data.ecommerce.totalOrders} icon={Package} />
                <StatCard label="Paid orders" value={data.ecommerce.paidOrders} icon={BadgeCheck} />
              </div>
              <Panel title="Store operations" subtitle="Orders overview without customer PII">
                <p className="text-sm text-[#A5A5B8]">
                  {data.ecommerce.paidOrders} of {data.ecommerce.totalOrders} orders are paid. Store
                  status and subscription data remain tenant-scoped in the existing owner workspace.
                </p>
              </Panel>
            </div>
          ) : null}

          {module === 'team' ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Super Admin & staff" subtitle="No Owner privilege is granted by these roles">
                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Super Admins" value={data.team.superAdmins} icon={ShieldCheck} accent />
                  <StatCard label="Staff" value={data.team.platformStaff} icon={Users} />
                </div>
                <div className="mt-5">
                  <CountGrid values={data.team.rolePermissions} />
                </div>
              </Panel>
              <Panel title="Activity logs" subtitle="Recent safe audit metadata">
                <div className="space-y-2">
                  {data.team.activityLogs.length === 0 ? (
                    <p className="text-sm text-[#8E8EA2]">No activity recorded yet.</p>
                  ) : (
                    data.team.activityLogs.map((log) => (
                      <div key={log.id} className="rounded-lg border border-[#20202E] bg-[#101019] px-3 py-2 text-xs">
                        <span className="text-white">{log.action}</span>
                        <span className="text-[#77778A]"> · {log.entityType}</span>
                        <span className="float-right text-[#77778A]">{log.createdAt}</span>
                      </div>
                    ))
                  )}
                </div>
              </Panel>
            </div>
          ) : null}

          {module === 'settings' ? (
            <div className="space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Existing Packages &amp; Subscriptions" subtitle="Active server-configured catalog and lifetime entitlements">
                  <div className="grid grid-cols-2 gap-3">
                    <StatCard label="Plans" value={data.settings.plans.total} icon={ClipboardList} accent />
                    <StatCard label="Active plans" value={data.settings.plans.active} icon={BadgeCheck} />
                    <StatCard label="Lifetime" value={data.overview.lifetimeEntitlements} icon={BadgeCheck} />
                  </div>
                </Panel>
                <Panel title="Special Offers" subtitle="Separate proposal and offer workflow; no package price is changed here">
                  <div className="grid grid-cols-2 gap-3">
                    <StatCard label="Offers" value={data.settings.offers} icon={Coins} accent />
                  </div>
                  <div className="mt-4">
                    <p className="text-[10px] uppercase tracking-wider text-[#8E8EA0]">Requests by status</p>
                    <CountGrid values={data.settings.requestsByStatus} />
                  </div>
                </Panel>
              </div>
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-[#D4AF37]">Independent one-time design SKUs</p>
                  <h3 className="font-luxury text-lg font-semibold text-[#F5E2AC]">36 Website Template Prices</h3>
                </div>
                <OwnerTemplatePricing onNotify={onNotify} />
              </div>
            </div>
          ) : null}

          {module === 'template_demos' ? (
            <OwnerTemplateDemos onNotify={onNotify} />
          ) : null}

          {module === 'security' ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Owner profile & login security" subtitle="Verified singleton identity">
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between gap-4"><span className="text-[#8E8EA2]">Name</span><span className="text-white">{data.security.ownerProfile.fullName}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#8E8EA2]">Email</span><span className="text-white">{data.security.ownerProfile.email}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#8E8EA2]">Designation</span><span className="text-white">{data.security.ownerProfile.title}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#8E8EA2]">Email verified</span><span className="text-white">{String(data.security.ownerProfile.emailVerified)}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#8E8EA2]">MFA</span><span className="text-white">{data.security.loginSecurity.mfaStatus}</span></div>
                </div>
              </Panel>
              <Panel title="Audit & backup status" subtitle="Critical settings without secret values">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <StatCard label="Audit logs" value={data.security.auditLogTotal} icon={Activity} accent />
                    <StatCard label="Sample" value={data.security.auditLogSample} icon={ClipboardList} />
                  </div>
                  <CountGrid values={data.security.backupStatus} />
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {Object.entries(data.security.criticalSettings).map(([key, value]) => (
                      <div key={key} className="rounded-lg border border-[#20202E] bg-[#101019] px-3 py-2 text-xs">
                        <span className="text-[#8E8EA2]">{key}</span>
                        <span className={`float-right font-semibold ${value ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {value ? 'ready' : 'missing'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>
              <Panel title="System health & incident status" subtitle="Real-time platform health, outage detection, and incident tracking">
                <div className="space-y-4">
                  <div className="flex items-center gap-3 px-3 py-2 rounded-lg border bg-[#101019]">
                    <span className={`w-2.5 h-2.5 rounded-full ${data.security.systemHealth.overallStatus === 'healthy' ? 'bg-emerald-500' : data.security.systemHealth.overallStatus === 'degraded' ? 'bg-amber-500' : 'bg-rose-500'}`} />
                    <span className="text-sm font-semibold text-white">Overall: {data.security.systemHealth.overallStatus.charAt(0).toUpperCase() + data.security.systemHealth.overallStatus.slice(1)}</span>
                    <span className="ml-auto text-xs text-[#8E8EA2]">{data.security.systemHealth.subsystems.length} subsystems checked</span>
                  </div>
                  <div className="grid gap-2">
                    {data.security.systemHealth.subsystems.map((sub) => {
                      const statusColor = sub.status === 'healthy' ? 'text-emerald-300 bg-emerald-300/10' : sub.status === 'degraded' ? 'text-amber-300 bg-amber-300/10' : 'text-rose-300 bg-rose-300/10';
                      const statusIcon = sub.status === 'healthy' ? <CheckCircle2 className="w-4 h-4" /> : sub.status === 'degraded' ? <AlertCircle className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />;
                      return (
                        <div key={sub.name} className="rounded-lg border border-[#20202E] bg-[#101019] px-3 py-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              {statusIcon}
                              <span className="text-xs font-semibold text-white capitalize">{sub.name.replace(/_/g, ' ')}</span>
                            </div>
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded ${statusColor}`}>{sub.status}</span>
                          </div>
                          <div className="mt-1 text-xs text-[#8E8EA2]">{sub.detail}</div>
                        </div>
                      );
                    })}
                  </div>
                  {data.security.systemHealth.openIncidents.length > 0 && (
                    <div className="rounded-lg border border-[#20202E] bg-[#101019] p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <AlertCircle className="w-4 h-4 text-rose-400" />
                        <span className="text-sm font-semibold text-rose-300">Open incidents ({data.security.systemHealth.openIncidents.length})</span>
                      </div>
                      <div className="space-y-2">
                        {data.security.systemHealth.openIncidents.map((inc) => (
                          <div key={inc.incidentId} className="rounded border border-rose-400/20 bg-rose-400/5 px-3 py-2">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-semibold text-white">{inc.title}</span>
                              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${inc.severity === 'critical' ? 'bg-rose-500/20 text-rose-300' : inc.severity === 'high' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-500/20 text-slate-300'}`}>{inc.severity}</span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-[#8E8EA2]">
                              <span>{inc.status}</span>
                              <span>•</span>
                              <span>{new Date(inc.detectedAt).toLocaleString()}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {data.security.systemHealth.recentFailures.length > 0 && (
                    <div className="rounded-lg border border-[#20202E] bg-[#101019] p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Activity className="w-4 h-4 text-amber-400" />
                        <span className="text-sm font-semibold text-amber-300">Recent API failures (last 60 min)</span>
                      </div>
                      <div className="space-y-2">
                        {data.security.systemHealth.recentFailures.map((f) => (
                          <div key={`${f.endpoint}-${f.provider}`} className="flex items-center justify-between text-xs text-[#8E8EA2]">
                            <span>{f.endpoint}</span>
                            <span className="flex gap-2">
                              <span>{f.provider}</span>
                              <span className="font-mono-tabular">{f.count}x</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {data.security.systemHealth.openIncidents.length === 0 && data.security.systemHealth.recentFailures.length === 0 && data.security.systemHealth.subsystems.every((s) => s.status === 'healthy') && (
                    <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-4">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span className="text-sm text-emerald-300">All systems healthy. No open incidents or recent failures.</span>
                      </div>
                    </div>
                  )}
                </div>
              </Panel>
            </div>
          ) : null}

          {module === 'special_customers' ? (
            <SpecialCustomersPanel onNotify={onNotify} />
          ) : null}

          {module === 'reseller_earnings' ? (
            <OwnerResellerEarningsPanel mode="earnings" onNotify={onNotify} />
          ) : null}

          {module === 'commission_settings' ? (
            <OwnerResellerEarningsPanel mode="settings" onNotify={onNotify} />
          ) : null}
        </>
      )}
    </main>
  );
};
