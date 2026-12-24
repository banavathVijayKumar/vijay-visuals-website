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
  Lock,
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
import {
  isPreviewLikeHost,
  RazorpayPreviewAuthResult,
  verifyRazorpayPreviewAuthConnection,
} from '../lib/razorpayPreviewClient';
import { useAuth } from '../hooks/useAuth';
import { VijayVisualsLogo } from './VijayVisualsLogo';
import { OwnerTemplatePricing } from './OwnerTemplatePricing';
import { OwnerTemplateDemos } from './OwnerTemplateDemos';
import { OwnerResellerEarningsPanel } from './OwnerResellerEarningsPanel';
import { SpecialCustomersPanel } from './SpecialCustomersPanel';
import { OwnerAccessControlPanel } from './OwnerAccessControlPanel';
import { OwnerResellerStudioPanel } from './OwnerResellerStudioPanel';
import { OwnerResellerCrmPanel } from './OwnerResellerCrmPanel';
import { OwnerOfflinePaymentsPanel } from './OwnerOfflinePaymentsPanel';
import { AdminSaasPrices } from './AdminSaasPrices';
import { AdminSaasSubscriptions } from './AdminSaasSubscriptions';

function formatBoolOrUnavailable(value: boolean | undefined): string {
  if (value === undefined) return 'Unavailable';
  return value ? 'Yes' : 'No';
}

function formatNumOrUnavailable(value: number | undefined): string {
  if (value === undefined) return 'Unavailable';
  return String(value);
}

const OWNER_EMAIL = 'vk66278@gmail.com';

const TEST_RECOVERY_ORDER_ID = 'order_UC0dq9makRJNhI';
const TEST_RECOVERY_PAYMENT_ID = 'pay_UC0fa3XBYyI0kM';

interface RazorpayTestRecoveryResult {
  ok: boolean;
  recovered?: boolean;
  alreadyRecovered?: boolean;
  entitlement?: string;
  status?: string;
  reason?: string;
  message?: string;
}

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
  | 'offline_payments'
  | 'reseller_earnings'
  | 'commission_settings'
  | 'customers'
  | 'websites'
  | 'ecommerce'
  | 'team'
  | 'settings'
  | 'security'
  | 'template_demos'
  | 'saas_subscriptions'
  | 'saas_prices'
  | 'reseller_studio'
  | 'reseller_crm'
  | 'access_control'
  | 'special_customers'
  | 'registration_metrics';

const MODULES: Array<{ key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', label: 'Business Overview', icon: BarChart3 },
  { key: 'reseller_studio', label: 'Reseller Studio & Website Builder', icon: Globe2 },
  { key: 'reseller_crm', label: 'Reseller CRM & Offline Sales', icon: UserCheck },
  { key: 'access_control', label: 'Access Control Center', icon: ShieldCheck },
  { key: 'finance', label: 'Financial Management', icon: WalletCards },
  { key: 'offline_payments', label: 'Payment Management (Offline)', icon: CircleDollarSign },
  { key: 'reseller_earnings', label: 'Domain & Hosting Earnings', icon: Globe2 },
  { key: 'commission_settings', label: 'Commission Settings', icon: Sliders },
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'websites', label: 'Websites', icon: Globe2 },
  { key: 'template_demos', label: 'Template Demos', icon: Monitor },
  { key: 'ecommerce', label: 'E-Commerce', icon: ShoppingBag },
  { key: 'team', label: 'Team & Staff', icon: BadgeCheck },
  { key: 'settings', label: 'Pricing & Offers', icon: ClipboardList },
  { key: 'saas_subscriptions', label: 'SaaS Subscriptions & Trials', icon: CreditCard },
  { key: 'saas_prices', label: 'SaaS Pricing', icon: Coins },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'special_customers', label: 'Special Customers', icon: UserCheck },
  { key: 'registration_metrics', label: 'Registration Metrics', icon: Activity },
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
  onNavigate?: (view: string, tenantId?: number) => void;
  onOpenStorefront?: (slug: string) => void;
}

export const BusinessOwnerDashboard: React.FC<BusinessOwnerDashboardProps> = ({
  onNotify,
  onGoDashboards,
  onNavigate,
  onOpenStorefront,
}) => {
  const { isPlatformOwner, loading, openAuthModal } = useAuth();
  const hasAccess = !loading && canAccessBusinessOwnerDashboard(isPlatformOwner);
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [module, setModule] = useState<ModuleKey>('overview');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [razorpayVerifyBusy, setRazorpayVerifyBusy] = useState(false);
  const [razorpayVerifyResult, setRazorpayVerifyResult] = useState<RazorpayPreviewAuthResult | null>(null);
  const [razorpayVerifyError, setRazorpayVerifyError] = useState<string | null>(null);
  const [testRecoveryConfirming, setTestRecoveryConfirming] = useState(false);
  const [testRecoveryBusy, setTestRecoveryBusy] = useState(false);
  const [testRecoveryResult, setTestRecoveryResult] = useState<RazorpayTestRecoveryResult | null>(null);
  const [testRecoveryError, setTestRecoveryError] = useState<string | null>(null);
  const showPreviewRazorpayCheck = isPreviewLikeHost(typeof window === 'undefined' ? '' : window.location.hostname);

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

  const handleVerifyRazorpayTestConnection = useCallback(async () => {
    if (!hasAccess || razorpayVerifyBusy) return;
    setRazorpayVerifyBusy(true);
    setRazorpayVerifyError(null);
    setRazorpayVerifyResult(null);
    try {
      const result = await verifyRazorpayPreviewAuthConnection();
      setRazorpayVerifyResult(result);
      onNotify(
        `Razorpay Test verification ${result.status} (HTTP ${result.httpStatus ?? 'N/A'})`,
        result.status === 'PASS' ? 'success' : 'error'
      );
    } catch (err: any) {
      const message = String(err?.message || 'Unable to verify Razorpay Test connection.');
      setRazorpayVerifyError(message);
      setRazorpayVerifyResult(null);
      onNotify(message, 'error');
    } finally {
      setRazorpayVerifyBusy(false);
    }
  }, [hasAccess, razorpayVerifyBusy, onNotify]);

  const handleRecoverTestPayment = useCallback(async () => {
    if (!showPreviewRazorpayCheck || testRecoveryBusy || !testRecoveryConfirming) return;
    setTestRecoveryBusy(true);
    setTestRecoveryError(null);
    setTestRecoveryResult(null);
    try {
      const result = await apiFetch<RazorpayTestRecoveryResult>('/api/razorpay/recover-test-payment', {
        method: 'POST',
        body: { orderId: TEST_RECOVERY_ORDER_ID, paymentId: TEST_RECOVERY_PAYMENT_ID },
      });
      setTestRecoveryResult(result);
      setTestRecoveryConfirming(false);
      onNotify(result.message || 'TEST payment recovery completed.', 'success');
    } catch (err: any) {
      const status = err?.status ? `HTTP ${err.status}` : 'HTTP unknown';
      const message = `${status} — ${String(err?.message || 'TEST payment recovery failed. No change was confirmed.')}`;
      setTestRecoveryError(message);
      setTestRecoveryConfirming(false);
      onNotify(message, 'error');
    } finally {
      setTestRecoveryBusy(false);
    }
  }, [showPreviewRazorpayCheck, testRecoveryBusy, testRecoveryConfirming, onNotify]);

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
            {data?.owner.fullName || 'Vijay kumar Banavath'} · {data?.owner.title || 'Founder & Creative Director'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={onGoDashboards}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#1A160B] px-4 py-2 text-xs font-semibold text-[#F5E2AC] hover:bg-[#D4AF37]/15"
          >
            <Building2 className="h-3.5 w-3.5" />
            Admin &amp; Tenant Console
          </button>
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('builder')}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#2A2A38] bg-[#11111A] px-3.5 py-2 text-xs font-medium text-[#D5D5E2] hover:border-[#D4AF37]/60"
              >
                <Globe2 className="h-3.5 w-3.5 text-[#D4AF37]" />
                Website Builder
              </button>
              <button
                type="button"
                onClick={() => onNavigate('saas-modules')}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#2A2A38] bg-[#11111A] px-3.5 py-2 text-xs font-medium text-[#D5D5E2] hover:border-[#D4AF37]/60"
              >
                <Package className="h-3.5 w-3.5 text-[#D4AF37]" />
                SaaS Modules
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#D4AF37]/40 px-4 py-2 text-sm font-medium text-[#F5E2AC] hover:bg-[#D4AF37]/10 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </header>

      {isPreviewLikeHost() && hasAccess && (
        <section
          aria-label="Razorpay Test Connection Check"
          className="mb-6 rounded-2xl border border-[#D4AF37]/30 bg-[#0D0D14]/95 p-4 sm:p-5 shadow-[0_18px_60px_rgba(0,0,0,0.35)]"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D4AF37]">
                Preview-Only Diagnostics · Read-Only
              </p>
              <h2 className="mt-1 text-sm font-semibold text-white">
                Razorpay Test Mode Credential Check
              </h2>
              <p className="mt-0.5 text-xs text-[#9E9EB2]">
                Runs read-only <code>GET /api/razorpay/verify-auth</code> using your authenticated Owner
                session. Creates zero orders, payments, refunds, or D1 records.
              </p>
              <p className="mt-2 text-xs text-[#A5A5B8]">
                Preview Test Mode only. No payment will be made.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleVerifyRazorpayTestConnection()}
              disabled={razorpayVerifyBusy}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:opacity-95 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {razorpayVerifyBusy ? 'Verifying…' : 'Verify Razorpay Test Connection'}
            </button>
          </div>

          {razorpayVerifyError ? (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              {razorpayVerifyError}
            </div>
          ) : null}

          {razorpayVerifyResult ? (
            <div
              role="status"
              className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-[#242433] bg-[#08080C] p-3 text-xs sm:grid-cols-5"
            >
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Result</p>
                <p
                  className={`mt-1 font-bold ${
                    razorpayVerifyResult.status === 'PASS' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {razorpayVerifyResult.status}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">HTTP Status</p>
                <p className="font-mono-tabular mt-1 text-white">
                  {razorpayVerifyResult.httpStatus !== null
                    ? `HTTP ${razorpayVerifyResult.httpStatus}`
                    : 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Test Mode</p>
                <p className="mt-1 text-white">
                  {razorpayVerifyResult.testMode ? 'Confirmed (test)' : `No (${razorpayVerifyResult.mode})`}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Key Prefix</p>
                <p className="font-mono-tabular mt-1 text-white">
                  {razorpayVerifyResult.keyIdPrefix || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Key ID Configured</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.keyIdMetadata?.configured)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Key ID Length</p>
                <p className="mt-1 font-mono-tabular text-white">
                  {formatNumOrUnavailable(razorpayVerifyResult.keyIdMetadata?.length)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Key ID Normalized Length</p>
                <p className="mt-1 font-mono-tabular text-white">
                  {formatNumOrUnavailable(razorpayVerifyResult.keyIdMetadata?.normalizedLength)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Key ID matches expected test ID</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.keyIdMetadata?.matchesExpectedTestKeyId)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Key ID has whitespace</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.keyIdMetadata?.hasWhitespace)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Key ID has quotes</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.keyIdMetadata?.hasQuotes)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Key ID has equals sign</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.keyIdMetadata?.hasEquals)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret Configured</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.secretMetadata?.configured)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret Length</p>
                <p className="mt-1 font-mono-tabular text-white">
                  {formatNumOrUnavailable(razorpayVerifyResult.secretMetadata?.length)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret Normalized Length</p>
                <p className="mt-1 font-mono-tabular text-white">
                  {formatNumOrUnavailable(razorpayVerifyResult.secretMetadata?.normalizedLength)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret alphanumeric-only</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.secretMetadata?.alphanumericOnly)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret has whitespace</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.secretMetadata?.hasWhitespace)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret has quotes</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.secretMetadata?.hasQuotes)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret has equals sign</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.secretMetadata?.hasEquals)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret equals Key ID</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.secretMetadata?.equalsConfiguredKeyId)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Secret starts with rzp_ Prefix</p>
                <p className="mt-1 text-white">
                  {formatBoolOrUnavailable(razorpayVerifyResult.secretMetadata?.startsWithRzpPrefix)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#77778A]">Checked At</p>
                <p className="font-mono-tabular mt-1 text-[#B8B8C8]">
                  {razorpayVerifyResult.checkedAt}
                </p>
              </div>
            </div>
          ) : null}

          {showPreviewRazorpayCheck ? (
            <section
              aria-label="Preview Razorpay TEST Payment Recovery"
              data-testid="razorpay-test-recovery-card"
              className="mb-6 rounded-2xl border border-amber-300/30 bg-[#0D0D14]/95 p-4 sm:p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#B8B8C8]">Preview Razorpay TEST Payment Recovery</p>
                  <p className="mt-0.5 font-bold text-white">Re-verify a captured TEST payment</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-mono-tabular text-[#B8B8C8]">Order:</p>
                  <p className="mt-0.5 font-mono-tabular text-white">{TEST_RECOVERY_ORDER_ID}</p>
                  <p className="text-[10px] font-mono-tabular text-[#B8B8C8]">Payment:</p>
                  <p className="mt-0.5 font-mono-tabular text-white">{TEST_RECOVERY_PAYMENT_ID}</p>
                </div>
              </div>
              <p className="text-[11px] text-[#8E8EA2] mb-4">
                Re-verifies a captured TEST payment server-side against the Razorpay Payments API. Ledger row,
                amount, currency, status, and owner must all match before any D1 update. TEST packages never
                receive a subscription or entitlement from this endpoint.
              </p>
              {!testRecoveryConfirming ? (
                <button
                  type="button"
                  data-testid="razorpay-test-recovery-button"
                  onClick={() => {
                    setTestRecoveryError(null);
                    setTestRecoveryResult(null);
                    setTestRecoveryConfirming(true);
                  }}
                  disabled={testRecoveryBusy}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-amber-300/40 bg-amber-300/10 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-300/20 disabled:opacity-60"
                >
                  <RefreshCw className="h-4 w-4" />
                  {testRecoveryBusy ? 'Processing…' : 'Recover ₹10 TEST Payment…'}
                </button>
              ) : null}
              {testRecoveryConfirming ? (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="razorpay-test-recovery-confirm-button"
                    onClick={() => void handleRecoverTestPayment()}
                    disabled={testRecoveryBusy}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-300 px-4 py-2 text-xs font-bold text-[#08080A] hover:opacity-95 disabled:opacity-60"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {testRecoveryBusy ? 'Processing…' : 'Confirm Recovery'}
                  </button>
                  <button
                    type="button"
                    data-testid="razorpay-test-recovery-cancel-button"
                    onClick={() => setTestRecoveryConfirming(false)}
                    disabled={testRecoveryBusy}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#242433] bg-[#08080C] px-4 py-2 text-xs font-bold text-[#B8B8C8] hover:text-white disabled:opacity-60"
                  >
                    <AlertCircle className="h-4 w-4" />
                    Cancel
                  </button>
                </div>
              ) : null}
              {testRecoveryError ? (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                >
                  {testRecoveryError}
                </div>
              ) : null}
              {testRecoveryResult ? (
                <div role="status" className="mt-3 rounded-lg border border-[#242433] bg-[#08080C] p-3 text-xs">
                  <p className="font-semibold mb-1">
                    {testRecoveryResult.alreadyRecovered
                      ? 'Already recovered — no duplicate change made.'
                      : testRecoveryResult.recovered
                        ? 'TEST payment recovered and ledger row marked paid.'
                        : 'Recovery completed.'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[#B8B8C8]">
                    {[
                      testRecoveryResult.status ? `status=${testRecoveryResult.status}` : null,
                      testRecoveryResult.entitlement ? `entitlement=${testRecoveryResult.entitlement}` : null,
                      testRecoveryResult.reason ? `reason=${testRecoveryResult.reason}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {testRecoveryResult.message ? <p className="mt-1">{testRecoveryResult.message}</p> : null}
                </div>
              ) : null}
            </section>
          ) : null}
        </section>
      )}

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

          {module === 'saas_subscriptions' ? (
            <Panel title="SaaS Subscriptions &amp; 7-Day Trials" subtitle="Customer SaaS module subscriptions and trial grants">
              <AdminSaasSubscriptions lang="en" onNotify={onNotify} />
            </Panel>
          ) : null}

          {module === 'saas_prices' ? (
            <Panel title="SaaS Package Pricing" subtitle="Monthly and yearly recurring price catalog for SaaS modules">
              <AdminSaasPrices lang="en" onNotify={onNotify} />
            </Panel>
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

          {module === 'reseller_studio' ? (
            <OwnerResellerStudioPanel
              onNotify={onNotify}
              onOpenBuilder={(tenantRowId) => onNavigate?.('builder', tenantRowId)}
              onOpenStorefront={(slug) => onOpenStorefront?.(slug)}
            />
          ) : null}

          {module === 'reseller_crm' ? (
            <OwnerResellerCrmPanel
              onNotify={onNotify}
              onOpenBuilder={(tenantRowId) => onNavigate?.('builder', tenantRowId)}
              onOpenStorefront={(slug) => onOpenStorefront?.(slug)}
            />
          ) : null}

          {module === 'access_control' ? (
            <OwnerAccessControlPanel onNotify={onNotify} />
          ) : null}

          {module === 'special_customers' ? (
            <SpecialCustomersPanel onNotify={onNotify} />
          ) : null}

          {module === 'offline_payments' ? (
            <OwnerOfflinePaymentsPanel onNotify={onNotify} />
          ) : null}

          {module === 'registration_metrics' ? (
            <RegistrationMetricsPanel onNotify={onNotify} />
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

// ============================================================================
// REGISTRATION METRICS PANEL
// Owner-only view of customer registration OTP flow, email delivery, and rate limits
// ============================================================================

interface RegistrationMetricsData {
  ok: boolean;
  timeRange: { from: string; to: string };
  otp: {
    sent: { total: number; byProvider: Record<string, number>; byStatus: Record<string, number> };
    verified: { total: number; successRate: number };
    failed: { total: number; byReason: Record<string, number> };
    resend: { total: number; cooldownBlocks: number };
  };
  emailDelivery: {
    totalAttempts: number;
    sent: number;
    delivered: number;
    failed: number;
    setupRequired: number;
    inProgress: number;
    idempotentDuplicates: number;
    byProvider: Record<string, { sent: number; failed: number }>;
    byEventType: Record<string, { sent: number; failed: number }>;
  };
  rateLimits: {
    ipThrottleHits: number;
    emailCooldownBlocks: number;
    supabaseRateLimited: number;
    resendRateLimited: number;
    gmailOAuthRateLimited: number;
  };
  registration: {
    totalAttempts: number;
    completed: number;
    abandoned: number;
    duplicatePrevented: number;
    identityConflicts: number;
    byStatus: Record<string, number>;
  };
  providerHealth: {
    resend: { configured: boolean; lastError: string | null; estimatedDailyLimit: number; estimatedUsed: number };
    sendgrid: { configured: boolean; lastError: string | null; estimatedDailyLimit: number; estimatedUsed: number };
    gmailOAuth: { configured: boolean; lastError: string | null; estimatedDailyLimit: number; estimatedUsed: number };
    supabaseAuth: { configured: boolean; adminKeyValid: boolean; lastError: string | null; estimatedDailyLimit: number; estimatedUsed: number };
  };
  recentFailures: Array<{
    timestamp: string;
    email: string;
    stage: 'send' | 'verify' | 'resend' | 'provision' | 'email_delivery';
    error: string;
    provider?: string;
  }>;
}

interface RegistrationMetricsPanelProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const RegistrationMetricsPanel: React.FC<RegistrationMetricsPanelProps> = ({ onNotify }) => {
  const [data, setData] = useState<RegistrationMetricsData | null>(null);
  const [busy, setBusy] = useState(false);
  const [hours, setHours] = useState(24);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await apiFetch<RegistrationMetricsData>(`/api/platform-owner/registration-metrics?hours=${hours}`);
      setData(response);
    } catch (err: any) {
      const message = String(err?.message || 'Unable to load registration metrics.');
      setError(message);
      onNotify(message, 'error');
    } finally {
      setBusy(false);
    }
  }, [hours, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const formatNumber = (num: number): string => {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
  };

  const formatPercent = (num: number): string => num.toFixed(1) + '%';

  const getStatusColor = (status: 'healthy' | 'degraded' | 'down' | 'unknown'): string => {
    switch (status) {
      case 'healthy': return 'text-emerald-300 bg-emerald-300/10';
      case 'degraded': return 'text-amber-300 bg-amber-300/10';
      case 'down': return 'text-rose-300 bg-rose-300/10';
      default: return 'text-slate-300 bg-slate-300/10';
    }
  };

  const getStatusIcon = (status: 'healthy' | 'degraded' | 'down' | 'unknown'): React.ReactNode => {
    switch (status) {
      case 'healthy': return <CheckCircle2 className="w-4 h-4" />;
      case 'degraded': return <AlertCircle className="w-4 h-4" />;
      case 'down': return <WifiOff className="w-4 h-4" />;
      default: return <Activity className="w-4 h-4" />;
    }
  };

  if (busy && !data) {
    return (
      <div className="rounded-2xl border border-[#242433] bg-[#0D0D14]/95 p-6 text-center text-[#9E9EB2]">
        Loading registration metrics…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-[#242433] bg-[#0D0D14]/95 p-6 text-center text-[#9E9EB2]">
        No data available.
      </div>
    );
  }

  const providerStatus = (provider: { configured: boolean; lastError: string | null }) => {
    if (!provider.configured) return { status: 'unknown' as const, detail: 'Not configured' };
    if (provider.lastError) return { status: 'degraded' as const, detail: provider.lastError };
    return { status: 'healthy' as const, detail: 'Operational' };
  };

  return (
    <div className="space-y-6">
      {/* Time Range Selector */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-sm text-[#8E8EA2]">Time range:</span>
          <select
            value={hours}
            onChange={(e) => setHours(parseInt(e.target.value))}
            className="rounded-lg border border-[#242433] bg-[#101019] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
          >
            <option value={1}>Last 1 hour</option>
            <option value={6}>Last 6 hours</option>
            <option value={24}>Last day</option>
            <option value={72}>Last 3 days</option>
            <option value={168}>Last 7 days</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 px-4 py-2 text-sm font-medium text-[#F5E2AC] hover:bg-[#D4AF37]/10 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* OTP Flow Overview */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <StatCard label="OTP Sent" value={formatNumber(data.otp.sent.total)} icon={Mail} accent />
        <StatCard label="Verified" value={formatNumber(data.otp.verified.total)} icon={CheckCircle2} />
        <StatCard label="Success Rate" value={formatPercent(data.otp.verified.successRate)} icon={BarChart3} />
        <StatCard label="Failed" value={formatNumber(data.otp.failed.total)} icon={AlertCircle} />
        <StatCard label="Resend Requests" value={formatNumber(data.otp.resend.total)} icon={RefreshCw} />
        <StatCard label="Cooldown Blocks" value={formatNumber(data.otp.resend.cooldownBlocks)} icon={LockKeyhole} />
      </div>

      {/* Email Delivery */}
      <Panel title="Email Delivery Status" subtitle={`Total attempts: ${formatNumber(data.emailDelivery.totalAttempts)}`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Sent" value={formatNumber(data.emailDelivery.sent)} icon={Mail} />
          <StatCard label="Delivered" value={formatNumber(data.emailDelivery.delivered)} icon={CheckCircle2} />
          <StatCard label="Failed" value={formatNumber(data.emailDelivery.failed)} icon={AlertCircle} />
          <StatCard label="Setup Required" value={formatNumber(data.emailDelivery.setupRequired)} icon={Database} />
          <StatCard label="In Progress" value={formatNumber(data.emailDelivery.inProgress)} icon={Activity} />
          <StatCard label="Duplicates Blocked" value={formatNumber(data.emailDelivery.idempotentDuplicates)} icon={ShieldCheck} />
        </div>

        {/* By Provider */}
        {Object.keys(data.emailDelivery.byProvider).length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-2">By Provider</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(data.emailDelivery.byProvider).map(([provider, stats]) => (
                <div key={provider} className="rounded-lg border border-[#20202E] bg-[#101019] px-3 py-2">
                  <p className="text-xs uppercase tracking-wider text-[#77778A]">{provider.toUpperCase()}</p>
                  <div className="flex gap-4 mt-1 text-sm">
                    <span className="text-emerald-300">Sent: {formatNumber(stats.sent)}</span>
                    <span className="text-rose-300">Failed: {formatNumber(stats.failed)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* By Event Type */}
        {Object.keys(data.emailDelivery.byEventType).length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-2">By Event Type</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(data.emailDelivery.byEventType).map(([event, stats]) => (
                <div key={event} className="rounded-lg border border-[#20202E] bg-[#101019] px-3 py-2">
                  <p className="text-xs uppercase tracking-wider text-[#77778A]">{event.replace(/_/g, ' ')}</p>
                  <div className="flex gap-4 mt-1 text-sm">
                    <span className="text-emerald-300">Sent: {formatNumber(stats.sent)}</span>
                    <span className="text-rose-300">Failed: {formatNumber(stats.failed)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      {/* Rate Limits */}
      <Panel title="Rate Limit Consumption" subtitle="Monitoring for capacity planning and abuse detection">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard label="IP Throttle Hits" value={formatNumber(data.rateLimits.ipThrottleHits)} icon={Activity} />
          <StatCard label="Email Cooldown Blocks" value={formatNumber(data.rateLimits.emailCooldownBlocks)} icon={LockKeyhole} />
          <StatCard label="Supabase Rate Limited" value={formatNumber(data.rateLimits.supabaseRateLimited)} icon={AlertCircle} />
          <StatCard label="Resend Rate Limited" value={formatNumber(data.rateLimits.resendRateLimited)} icon={Mail} />
          <StatCard label="Gmail OAuth Rate Limited" value={formatNumber(data.rateLimits.gmailOAuthRateLimited)} icon={Globe2} />
        </div>
      </Panel>

      {/* Registration Outcomes */}
      <Panel title="Registration Outcomes" subtitle={`Total attempts: ${formatNumber(data.registration.totalAttempts)}`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Completed" value={formatNumber(data.registration.completed)} icon={CheckCircle2} accent />
          <StatCard label="Abandoned" value={formatNumber(data.registration.abandoned)} icon={AlertCircle} />
          <StatCard label="Duplicates Prevented" value={formatNumber(data.registration.duplicatePrevented)} icon={ShieldCheck} />
          <StatCard label="Identity Conflicts" value={formatNumber(data.registration.identityConflicts)} icon={UserCheck} />
        </div>

        {Object.keys(data.registration.byStatus).length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-2">By Status</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(data.registration.byStatus).map(([status, count]) => (
                <div key={status} className="rounded-lg border border-[#20202E] bg-[#101019] px-3 py-2">
                  <p className="text-xs uppercase tracking-wider text-[#77778A]">{status.replace(/_/g, ' ')}</p>
                  <p className="font-mono-tabular mt-1 text-lg text-white">{formatNumber(count)}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      {/* Provider Health */}
      <Panel title="Email Provider Health" subtitle="Real-time configuration and connectivity status">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { name: 'Resend', ...providerStatus(data.providerHealth.resend), limit: data.providerHealth.resend.estimatedDailyLimit, used: data.providerHealth.resend.estimatedUsed },
            { name: 'SendGrid', ...providerStatus(data.providerHealth.sendgrid), limit: 0, used: 0 },
            { name: 'Gmail OAuth', ...providerStatus(data.providerHealth.gmailOAuth), limit: data.providerHealth.gmailOAuth.estimatedDailyLimit, used: data.providerHealth.gmailOAuth.estimatedUsed },
            { name: 'Supabase Auth', ...providerStatus(data.providerHealth.supabaseAuth), limit: 0, used: 0 },
          ].map((provider) => (
            <div key={provider.name} className="rounded-lg border border-[#20202E] bg-[#101019] p-3">
              <div className="flex items-center gap-2 mb-1">
                {getStatusIcon(provider.status)}
                <span className="font-semibold text-white">{provider.name}</span>
                <span className={`ml-auto text-xs font-semibold px-2 py-0.5 rounded ${getStatusColor(provider.status)}`}>
                  {provider.status.charAt(0).toUpperCase() + provider.status.slice(1)}
                </span>
              </div>
              <p className="text-xs text-[#8E8EA2]">{provider.detail}</p>
              {provider.limit > 0 && (
                <div className="mt-2">
                  <div className="flex justify-between text-xs text-[#77778A] mb-1">
                    <span>Daily Usage</span>
                    <span>{formatNumber(provider.used)} / {formatNumber(provider.limit)} ({formatPercent((provider.used / provider.limit) * 100)})</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#1A1A26]">
                    <div className="h-1.5 rounded-full bg-gold-gradient" style={{ width: `${Math.min(100, (provider.used / provider.limit) * 100)}%` }} />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {/* Recent Failures */}
      {data.recentFailures.length > 0 && (
        <Panel title="Recent Registration Failures" subtitle={`Last ${data.recentFailures.length} failures (most recent first)`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="text-[#77778A]">
                <tr>
                  <th className="py-2">Time</th>
                  <th className="py-2">Email</th>
                  <th className="py-2">Stage</th>
                  <th className="py-2">Provider</th>
                  <th className="py-2">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D28] text-[#D7D7E2]">
                {data.recentFailures.map((failure, index) => (
                  <tr key={index}>
                    <td className="py-2 text-[#8E8EA2]">{new Date(failure.timestamp).toLocaleString()}</td>
                    <td className="py-2 font-mono-tabular">{failure.email}</td>
                    <td className="py-2">
                      <span className="inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] border-amber-400/30 bg-amber-400/10 text-amber-200">
                        {failure.stage.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2">{failure.provider || '—'}</td>
                    <td className="py-2 text-rose-200 max-w-xs truncate" title={failure.error}>{failure.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {data.recentFailures.length === 0 && (
        <Panel title="Recent Registration Failures" subtitle="No failures in the selected time range">
          <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span className="text-sm text-emerald-300">All registration flows succeeded. No email delivery failures recorded.</span>
            </div>
          </div>
        </Panel>
      )}

      {/* OTP Status Breakdown */}
      <Panel title="OTP Status Breakdown" subtitle="Detailed view of OTP lifecycle states">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(data.otp.sent.byStatus).map(([status, count]) => (
            <div key={status} className="rounded-lg border border-[#20202E] bg-[#101019] px-3 py-2">
              <p className="text-xs uppercase tracking-wider text-[#77778A]">{status}</p>
              <p className="font-mono-tabular mt-1 text-lg text-white">{formatNumber(count)}</p>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-2">Failure Reasons</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Object.entries(data.otp.failed.byReason).map(([reason, count]) => (
              <div key={reason} className="rounded-lg border border-[#20202E] bg-[#101019] px-3 py-2">
                <p className="text-xs uppercase tracking-wider text-[#77778A]">{reason.replace(/_/g, ' ')}</p>
                <p className="font-mono-tabular mt-1 text-lg text-rose-300">{formatNumber(count)}</p>
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
};
