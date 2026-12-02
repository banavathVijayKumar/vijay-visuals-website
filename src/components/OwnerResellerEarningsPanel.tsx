// ============================================================================
// VIJAY VISUALS — OWNER-ONLY "DOMAIN & HOSTING EARNINGS" + COMMISSION SETTINGS
// Mounted exclusively inside BusinessOwnerDashboard (requireOwner protected).
// - All financial numbers come from verified D1 owner_commission_ledger rows.
// - Never counts pending/failed/cancelled/refunded as completed earnings.
// - Separates Sandbox vs Live revenue and gross margin vs net earnings.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  CircleDollarSign,
  Coins,
  Filter,
  Globe2,
  RefreshCw,
  Server,
  Sliders,
  WalletCards,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  calculateCustomerSellingPrice,
  HOSTING_PROVIDER_COMPARISON,
  type MarkupType,
} from '../lib/resellerCatalog';

interface EarningsSummary {
  totalDomainSalesInr: number;
  totalHostingSalesInr: number;
  totalDomainCommissionInr: number;
  totalHostingCommissionInr: number;
  totalDomainRenewalEarningsInr: number;
  totalHostingRenewalEarningsInr: number;
  totalWebsitePackageRevenueInr: number;
  totalProviderCostsInr: number;
  grossMarginInr: number;
  netEarningsInr: number;
  pendingEarningsInr: number;
  settledEarningsInr: number;
  refundedTransactionsCount: number;
  refundedAmountInr: number;
  sandboxTotalSalesInr: number;
  sandboxNetEarningsInr: number;
  domainBreakdown: {
    registrationEarningsInr: number;
    renewalEarningsInr: number;
    transferEarningsInr: number;
  };
  hostingBreakdown: {
    activationEarningsInr: number;
    renewalEarningsInr: number;
    upgradeEarningsInr: number;
    affiliateCommissionInr: number;
  };
  otherBreakdown: {
    websitePackageRevenueInr: number;
    additionalServicesRevenueInr: number;
  };
}

interface CommissionTransactionRow {
  id: number;
  customer_id: string;
  customer_name: string;
  revenue_group: string;
  service_type: string;
  plan_or_domain: string;
  provider_name: string;
  revenue_model: string;
  provider_wholesale_cost_inr: number;
  customer_selling_price_inr: number;
  provider_commission_inr: number;
  vijay_visuals_markup_inr: number;
  gross_margin_inr: number;
  payment_processing_cost_inr: number;
  refunds_adjustments_inr: number;
  net_earnings_inr: number;
  transaction_date: string;
  renewal_date: string | null;
  payment_status: string;
  provider_transaction_ref: string;
  settlement_status: string;
  environment: string;
}

interface CommissionRuleItem {
  id: number;
  rule_scope: 'domain_tld' | 'hosting_plan' | 'website_package' | 'service_addon';
  item_code: string;
  display_name: string;
  provider_key: string;
  is_active: number;
  wholesale_initial_inr: number;
  wholesale_renewal_inr: number;
  wholesale_transfer_inr: number;
  markup_type: MarkupType;
  initial_markup_value: number;
  renewal_markup_value: number;
  upgrade_markup_value: number;
  affiliate_commission_pct: number;
  customer_initial_price_inr: number;
  customer_renewal_price_inr: number;
  billing_cycle: 'monthly' | 'yearly' | 'one_time';
}

interface ProviderConfigItem {
  provider_key: string;
  service_category: 'domain' | 'hosting';
  display_name: string;
  is_enabled: number;
  is_default: number;
  environment: 'sandbox' | 'production';
  commission_model: string;
  notes: string;
}

interface HostingPlanItem {
  plan_code: string;
  name: string;
  provider_key: string;
  storage_gb: number;
  bandwidth_gb: number;
  customer_initial_inr: number;
  customer_renewal_inr: number;
  is_active: number;
  requires_provider_credentials: number;
}

interface EarningsPayload {
  ok: boolean;
  summary: EarningsSummary;
  monthlyRevenue: Array<{ month: string; revenueInr: number; netEarningsInr: number }>;
  yearlyRevenue: Array<{ year: string; revenueInr: number; netEarningsInr: number }>;
  renewalSummary: {
    upcomingDomainsCount: number;
    upcomingHostingCount: number;
    renewalsCompletedCount: number;
    renewalRevenueInr: number;
    renewalProviderCostsInr: number;
    renewalMarginInr: number;
    pendingRenewalCommissionsInr: number;
    settledRenewalCommissionsInr: number;
  };
  transactions: CommissionTransactionRow[];
}

interface SettingsPayload {
  ok: boolean;
  credentialsReadiness: {
    resellerClub: {
      configured: boolean;
      environment: string;
      liveAuthorized: boolean;
      missingEnvVars: string[];
      message: string;
    };
    cloudflareApiConfigured: boolean;
  };
  providers: ProviderConfigItem[];
  rules: CommissionRuleItem[];
  hostingPlans: HostingPlanItem[];
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

function fmt(val: number | undefined): string {
  return inr.format(Number(val || 0));
}

export const OwnerResellerEarningsPanel: React.FC<{
  mode: 'earnings' | 'settings';
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ mode, onNotify }) => {
  const [busy, setBusy] = useState(false);
  const [earnings, setEarnings] = useState<EarningsPayload | null>(null);
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters for Earnings ledger
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterCustomer, setFilterCustomer] = useState('');
  const [filterProvider, setFilterProvider] = useState('');
  const [filterServiceType, setFilterServiceType] = useState('');
  const [filterPaymentStatus, setFilterPaymentStatus] = useState('');
  const [filterSettlementStatus, setFilterSettlementStatus] = useState('');
  const [filterEnvironment, setFilterEnvironment] = useState('');

  // Local edits for commission rules
  const [editingRule, setEditingRule] = useState<CommissionRuleItem | null>(null);
  const [savingRule, setSavingRule] = useState(false);

  const loadData = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'earnings') {
        const params = new URLSearchParams();
        if (filterDateFrom) params.set('dateFrom', filterDateFrom);
        if (filterDateTo) params.set('dateTo', filterDateTo);
        if (filterCustomer) params.set('customer', filterCustomer);
        if (filterProvider) params.set('provider', filterProvider);
        if (filterServiceType) params.set('serviceType', filterServiceType);
        if (filterPaymentStatus) params.set('paymentStatus', filterPaymentStatus);
        if (filterSettlementStatus) params.set('settlementStatus', filterSettlementStatus);
        if (filterEnvironment) params.set('environment', filterEnvironment);

        const res = await apiFetch<EarningsPayload>(
          `/api/platform-owner/reseller-earnings?${params.toString()}`
        );
        setEarnings(res);
      } else {
        const res = await apiFetch<SettingsPayload>('/api/platform-owner/reseller-settings');
        setSettings(res);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load reseller data.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setBusy(false);
    }
  }, [
    mode,
    filterDateFrom,
    filterDateTo,
    filterCustomer,
    filterProvider,
    filterServiceType,
    filterPaymentStatus,
    filterSettlementStatus,
    filterEnvironment,
    onNotify,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    setSavingRule(true);
    try {
      await apiFetch('/api/platform-owner/reseller-settings', {
        method: 'PUT',
        body: JSON.stringify({
          action: 'update_rule',
          itemCode: editingRule.item_code,
          ruleScope: editingRule.rule_scope,
          displayName: editingRule.display_name,
          providerKey: editingRule.provider_key,
          isActive: Boolean(editingRule.is_active),
          wholesaleInitialInr: editingRule.wholesale_initial_inr,
          wholesaleRenewalInr: editingRule.wholesale_renewal_inr,
          wholesaleTransferInr: editingRule.wholesale_transfer_inr,
          markupType: editingRule.markup_type,
          initialMarkupValue: editingRule.initial_markup_value,
          renewalMarkupValue: editingRule.renewal_markup_value,
          upgradeMarkupValue: editingRule.upgrade_markup_value,
          affiliateCommissionPct: editingRule.affiliate_commission_pct,
          billingCycle: editingRule.billing_cycle,
        }),
      });
      onNotify(`Saved commission rule for ${editingRule.item_code}.`, 'success');
      setEditingRule(null);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save rule.', 'error');
    } finally {
      setSavingRule(false);
    }
  };

  const handleToggleHostingPlan = async (plan: HostingPlanItem) => {
    try {
      await apiFetch('/api/platform-owner/reseller-settings', {
        method: 'PUT',
        body: JSON.stringify({
          action: 'toggle_hosting_plan',
          planCode: plan.plan_code,
          isActive: !plan.is_active,
        }),
      });
      onNotify(`Updated ${plan.plan_code} status.`, 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot toggle plan.', 'error');
    }
  };

  const handleMarkSettled = async (ledgerId: number) => {
    try {
      await apiFetch('/api/platform-owner/reseller-earnings', {
        method: 'POST',
        body: JSON.stringify({ action: 'mark_settled', ledgerId }),
      });
      onNotify(`Commission #${ledgerId} marked settled.`, 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Settlement update failed.', 'error');
    }
  };

  if (error) {
    return (
      <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-5 text-xs text-rose-200 space-y-2">
        <p className="font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          Reseller Ledger Notice
        </p>
        <p>{error}</p>
        <p className="text-[11px] text-rose-300/80">
          Ensure D1 migration <code>0033_domain_hosting_reseller_commission.sql</code> has been applied to Preview D1.
        </p>
      </div>
    );
  }

  if (mode === 'settings') {
    const previewInit = editingRule
      ? calculateCustomerSellingPrice({
          wholesaleInr: editingRule.wholesale_initial_inr,
          markupType: editingRule.markup_type,
          markupValue: editingRule.initial_markup_value,
        })
      : null;
    const previewRenew = editingRule
      ? calculateCustomerSellingPrice({
          wholesaleInr: editingRule.wholesale_renewal_inr,
          markupType: editingRule.markup_type,
          markupValue: editingRule.renewal_markup_value,
        })
      : null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37]">Owner-Only Controls</p>
            <h2 className="font-luxury text-xl text-white">Domain &amp; Hosting Commission Settings</h2>
            <p className="text-xs text-[#8E8EA2]">
              Configure fixed (₹) or percentage (%) reseller margins, TLD pricing, renewal markups &amp; provider status. Customers and Super Admins cannot access or modify these settings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 px-3 py-2 text-xs text-[#F5E2AC] hover:bg-[#D4AF37]/10"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Provider Credentials Status (Booleans Only — Never Exposes Secrets) */}
        {settings && (
          <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#D4AF37]" />
              Provider Credentials &amp; Readiness
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#242433] bg-[#101019] p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">ResellerClub API (Domains &amp; Hosting)</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      settings.credentialsReadiness.resellerClub.configured
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {settings.credentialsReadiness.resellerClub.configured
                      ? settings.credentialsReadiness.resellerClub.environment.toUpperCase()
                      : 'CREDENTIALS PENDING'}
                  </span>
                </div>
                <p className="text-[#9E9EB2] text-[11px]">{settings.credentialsReadiness.resellerClub.message}</p>
              </div>
              <div className="rounded-lg border border-[#242433] bg-[#101019] p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Cloudflare API (Custom Domain Edge SSL)</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      settings.credentialsReadiness.cloudflareApiConfigured
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-500/20 text-slate-300'
                    }`}
                  >
                    {settings.credentialsReadiness.cloudflareApiConfigured ? 'CONFIGURED' : 'OPTIONAL / MANUAL DNS'}
                  </span>
                </div>
                <p className="text-[#9E9EB2] text-[11px]">
                  Shared Cloudflare Pages hosts builder storefronts only (no Cloudflare reseller commission).
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Commission Rule Editor */}
        {editingRule && previewInit && previewRenew && (
          <form
            onSubmit={handleSaveRule}
            className="rounded-xl border border-[#D4AF37]/40 bg-[#12100B] p-4 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-[#F5E2AC]">
                Editing Commission Rule: {editingRule.item_code} ({editingRule.rule_scope})
              </h4>
              <button
                type="button"
                onClick={() => setEditingRule(null)}
                className="text-[#8E8EA2] hover:text-white"
              >
                Cancel
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">Markup Type</span>
                <select
                  value={editingRule.markup_type}
                  onChange={(e) =>
                    setEditingRule({ ...editingRule, markup_type: e.target.value as MarkupType })
                  }
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2 text-white"
                >
                  <option value="fixed">Fixed Markup (₹)</option>
                  <option value="percentage">Percentage Markup (%)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">Wholesale Initial Cost (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={editingRule.wholesale_initial_inr}
                  onChange={(e) =>
                    setEditingRule({ ...editingRule, wholesale_initial_inr: Number(e.target.value) })
                  }
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">
                  Initial Markup ({editingRule.markup_type === 'percentage' ? '%' : '₹'})
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={editingRule.initial_markup_value}
                  onChange={(e) =>
                    setEditingRule({ ...editingRule, initial_markup_value: Number(e.target.value) })
                  }
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">Wholesale Renewal Cost (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={editingRule.wholesale_renewal_inr}
                  onChange={(e) =>
                    setEditingRule({ ...editingRule, wholesale_renewal_inr: Number(e.target.value) })
                  }
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">
                  Renewal Markup ({editingRule.markup_type === 'percentage' ? '%' : '₹'})
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={editingRule.renewal_markup_value}
                  onChange={(e) =>
                    setEditingRule({ ...editingRule, renewal_markup_value: Number(e.target.value) })
                  }
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">Status</span>
                <select
                  value={editingRule.is_active ? '1' : '0'}
                  onChange={(e) =>
                    setEditingRule({ ...editingRule, is_active: Number(e.target.value) })
                  }
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2 text-white"
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>
              </label>
            </div>
            <div className="rounded-lg border border-[#242433] bg-[#0D0D14] p-3 flex flex-wrap gap-4 justify-between">
              <span>
                Customer Initial Price: <strong className="text-[#ECC86A]">{fmt(previewInit.sellingPriceInr)}</strong> (Owner Margin: {fmt(previewInit.markupInr)})
              </span>
              <span>
                Customer Renewal Price: <strong className="text-[#ECC86A]">{fmt(previewRenew.sellingPriceInr)}</strong> (Renewal Margin: {fmt(previewRenew.markupInr)})
              </span>
            </div>
            <button
              type="submit"
              disabled={savingRule}
              className="rounded-lg bg-gold-gradient px-4 py-2 font-semibold text-[#08080A] disabled:opacity-50"
            >
              {savingRule ? 'Saving...' : 'Save & Recalculate Server-Side'}
            </button>
          </form>
        )}

        {/* Commission Rules Table */}
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">Domain Extensions &amp; Hosting Margins</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="text-[#77778A] border-b border-[#1D1D28]">
                <tr>
                  <th className="py-2">Item</th>
                  <th className="py-2">Scope</th>
                  <th className="py-2">Wholesale</th>
                  <th className="py-2">Markup</th>
                  <th className="py-2">Customer Initial</th>
                  <th className="py-2">Customer Renewal</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D28] text-[#D7D7E2]">
                {(settings?.rules || []).map((rule) => (
                  <tr key={rule.item_code}>
                    <td className="py-2.5 font-semibold text-white">{rule.item_code}</td>
                    <td className="py-2.5 text-[#9E9EB2]">{rule.rule_scope}</td>
                    <td className="py-2.5 font-mono-tabular">{fmt(rule.wholesale_initial_inr)}</td>
                    <td className="py-2.5 font-mono-tabular">
                      {rule.initial_markup_value} {rule.markup_type === 'percentage' ? '%' : '₹'}
                    </td>
                    <td className="py-2.5 font-mono-tabular text-[#ECC86A]">{fmt(rule.customer_initial_price_inr)}</td>
                    <td className="py-2.5 font-mono-tabular">{fmt(rule.customer_renewal_price_inr)}</td>
                    <td className="py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] ${
                          rule.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-500/20 text-slate-300'
                        }`}
                      >
                        {rule.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => setEditingRule(rule)}
                        className="text-[#ECC86A] hover:underline"
                      >
                        Edit Margin
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Hosting Plans Activation & Honest Infrastructure Matrix */}
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">Hosting Catalogue Activation &amp; Provider Audit</h3>
          <div className="grid gap-3 md:grid-cols-3">
            {(settings?.hostingPlans || []).map((plan) => (
              <div key={plan.plan_code} className="rounded-lg border border-[#242433] bg-[#101019] p-3 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-white">{plan.name}</p>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] shrink-0 ${
                      plan.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {plan.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-[#8E8EA2]">
                  {plan.storage_gb} GB Storage · {plan.bandwidth_gb} GB Bandwidth · Price: {fmt(plan.customer_initial_inr)}
                </p>
                <button
                  type="button"
                  onClick={() => void handleToggleHostingPlan(plan)}
                  className="w-full rounded border border-[#2A2A3A] py-1.5 text-[11px] text-[#ECC86A] hover:bg-[#D4AF37]/10"
                >
                  {plan.is_active ? 'Deactivate Plan' : 'Activate Plan (Requires Credentials)'}
                </button>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            <p className="text-[11px] font-semibold text-[#D4AF37]">Hosting Infrastructure Boundary Verification</p>
            {HOSTING_PROVIDER_COMPARISON.map((comp) => (
              <div key={comp.providerKey} className="rounded-lg border border-[#20202E] bg-[#0B0B11] p-3 text-[11px] text-[#9E9EB2]">
                <span className="font-semibold text-white">{comp.providerName}:</span> {comp.resellerCommissionType}. Suitable for: {comp.cloudflareSharedSuitableFor}.
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // EARNINGS VIEW: "Domain & Hosting Earnings"
  const s = earnings?.summary;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37]">Owner Financial Ledger</p>
          <h2 className="font-luxury text-xl text-white">Domain &amp; Hosting Earnings</h2>
          <p className="text-xs text-[#8E8EA2]">
            Verified commission &amp; reseller margin ledger. Pending, failed, cancelled &amp; refunded orders are never counted as completed earnings. Sandbox totals stay strictly separated from Live.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 px-3 py-2 text-xs text-[#F5E2AC] hover:bg-[#D4AF37]/10"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#D4AF37]/10 to-[#0D0D14] p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-[#9E9EB2]">Live Net Earnings</p>
          <p className="font-mono-tabular mt-1.5 text-lg font-bold text-white">{fmt(s?.netEarningsInr)}</p>
          <p className="text-[10px] text-[#8E8EA2]">Gross Margin: {fmt(s?.grossMarginInr)}</p>
        </div>
        <div className="rounded-xl border border-[#242433] bg-[#101019] p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-[#9E9EB2]">Domain Sales / Comm.</p>
          <p className="font-mono-tabular mt-1.5 text-lg font-bold text-white">{fmt(s?.totalDomainSalesInr)}</p>
          <p className="text-[10px] text-emerald-300">Earned Margin: {fmt(s?.totalDomainCommissionInr)}</p>
        </div>
        <div className="rounded-xl border border-[#242433] bg-[#101019] p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-[#9E9EB2]">Hosting Sales / Comm.</p>
          <p className="font-mono-tabular mt-1.5 text-lg font-bold text-white">{fmt(s?.totalHostingSalesInr)}</p>
          <p className="text-[10px] text-emerald-300">Earned Margin: {fmt(s?.totalHostingCommissionInr)}</p>
        </div>
        <div className="rounded-xl border border-[#242433] bg-[#101019] p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-[#9E9EB2]">Website Packages</p>
          <p className="font-mono-tabular mt-1.5 text-lg font-bold text-white">{fmt(s?.totalWebsitePackageRevenueInr)}</p>
          <p className="text-[10px] text-[#8E8EA2]">Provider Costs: {fmt(s?.totalProviderCostsInr)}</p>
        </div>
        <div className="rounded-xl border border-[#242433] bg-[#101019] p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-[#9E9EB2]">Domain Renewals</p>
          <p className="font-mono-tabular mt-1.5 text-base font-bold text-white">{fmt(s?.totalDomainRenewalEarningsInr)}</p>
        </div>
        <div className="rounded-xl border border-[#242433] bg-[#101019] p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-[#9E9EB2]">Hosting Renewals</p>
          <p className="font-mono-tabular mt-1.5 text-base font-bold text-white">{fmt(s?.totalHostingRenewalEarningsInr)}</p>
        </div>
        <div className="rounded-xl border border-[#242433] bg-[#101019] p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-[#9E9EB2]">Settled / Pending</p>
          <p className="font-mono-tabular mt-1.5 text-sm font-bold text-emerald-300">{fmt(s?.settledEarningsInr)} settled</p>
          <p className="text-[10px] text-amber-300">{fmt(s?.pendingEarningsInr)} pending</p>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-3.5">
          <p className="text-[10px] uppercase tracking-wider text-amber-300">Sandbox Test Revenue</p>
          <p className="font-mono-tabular mt-1.5 text-base font-bold text-amber-200">{fmt(s?.sandboxTotalSalesInr)}</p>
          <p className="text-[10px] text-amber-300/80">
            Refunded: {s?.refundedTransactionsCount || 0} ({fmt(s?.refundedAmountInr)})
          </p>
        </div>
      </div>

      {/* A / B / C Revenue Breakdown + Renewal Tracking */}
      <div className="grid gap-4 md:grid-cols-3 text-xs">
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-1.5">
          <h3 className="font-semibold text-[#F5E2AC] flex items-center gap-1.5">
            <Globe2 className="w-4 h-4" /> A. Domain Revenue
          </h3>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Registration</span><span>{fmt(s?.domainBreakdown.registrationEarningsInr)}</span></div>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Renewals</span><span>{fmt(s?.domainBreakdown.renewalEarningsInr)}</span></div>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Transfers</span><span>{fmt(s?.domainBreakdown.transferEarningsInr)}</span></div>
        </div>
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-1.5">
          <h3 className="font-semibold text-[#F5E2AC] flex items-center gap-1.5">
            <Server className="w-4 h-4" /> B. Hosting Revenue
          </h3>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Activations</span><span>{fmt(s?.hostingBreakdown.activationEarningsInr)}</span></div>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Renewals</span><span>{fmt(s?.hostingBreakdown.renewalEarningsInr)}</span></div>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Upgrades</span><span>{fmt(s?.hostingBreakdown.upgradeEarningsInr)}</span></div>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Affiliate Commission</span><span>{fmt(s?.hostingBreakdown.affiliateCommissionInr)}</span></div>
        </div>
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-1.5">
          <h3 className="font-semibold text-[#F5E2AC] flex items-center gap-1.5">
            <WalletCards className="w-4 h-4" /> Renewals &amp; C. Other
          </h3>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Upcoming Domain/Hosting Renewals</span><span>{(earnings?.renewalSummary.upcomingDomainsCount || 0) + (earnings?.renewalSummary.upcomingHostingCount || 0)}</span></div>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Renewals Completed</span><span>{earnings?.renewalSummary.renewalsCompletedCount || 0}</span></div>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Renewal Margin</span><span>{fmt(earnings?.renewalSummary.renewalMarginInr)}</span></div>
          <div className="flex justify-between"><span className="text-[#8E8EA2]">Additional Services</span><span>{fmt(s?.otherBreakdown.additionalServicesRevenueInr)}</span></div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-3 text-xs">
        <p className="font-semibold text-white flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#D4AF37]" /> Filter Commission Transactions
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input type="date" value={filterDateFrom} onChange={(e) => setFilterDateFrom(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-2 py-1.5 text-white" aria-label="From date" />
          <input type="date" value={filterDateTo} onChange={(e) => setFilterDateTo(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-2 py-1.5 text-white" aria-label="To date" />
          <input type="text" placeholder="Customer ID / Name" value={filterCustomer} onChange={(e) => setFilterCustomer(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-2 py-1.5 text-white" />
          <input type="text" placeholder="Provider (e.g. ResellerClub)" value={filterProvider} onChange={(e) => setFilterProvider(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-2 py-1.5 text-white" />
          <select value={filterServiceType} onChange={(e) => setFilterServiceType(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-2 py-1.5 text-white">
            <option value="">All Service Types</option>
            <option value="domain_registration">Domain Registration</option>
            <option value="domain_renewal">Domain Renewal</option>
            <option value="domain_transfer">Domain Transfer</option>
            <option value="hosting_activation">Hosting Activation</option>
            <option value="hosting_renewal">Hosting Renewal</option>
            <option value="hosting_upgrade">Hosting Upgrade</option>
            <option value="website_package">Website Package</option>
          </select>
          <select value={filterPaymentStatus} onChange={(e) => setFilterPaymentStatus(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-2 py-1.5 text-white">
            <option value="">All Payment Statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="refunded">Refunded</option>
          </select>
          <select value={filterSettlementStatus} onChange={(e) => setFilterSettlementStatus(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-2 py-1.5 text-white">
            <option value="">All Settlement Statuses</option>
            <option value="pending">Pending Settlement</option>
            <option value="settled">Settled</option>
            <option value="voided">Voided</option>
            <option value="refunded">Refunded</option>
          </select>
          <select value={filterEnvironment} onChange={(e) => setFilterEnvironment(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-2 py-1.5 text-white">
            <option value="">Live + Sandbox</option>
            <option value="live">Live Only</option>
            <option value="sandbox">Sandbox Only</option>
          </select>
        </div>
      </div>

      {/* Transaction Ledger */}
      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-3">
        <h3 className="text-sm font-semibold text-white">Auditable Commission Ledger</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="text-[#77778A] border-b border-[#1D1D28]">
              <tr>
                <th className="py-2">Date</th>
                <th className="py-2">Customer</th>
                <th className="py-2">Service / Item</th>
                <th className="py-2">Provider</th>
                <th className="py-2">Wholesale</th>
                <th className="py-2">Selling</th>
                <th className="py-2">Gross Margin</th>
                <th className="py-2">Net Earnings</th>
                <th className="py-2">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D1D28] text-[#D7D7E2]">
              {(earnings?.transactions || []).length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-[#8E8EA2]">
                    No verified domain or hosting commission transactions recorded yet.
                  </td>
                </tr>
              ) : (
                (earnings?.transactions || []).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2 text-[#8E8EA2]">{tx.transaction_date}</td>
                    <td className="py-2">{tx.customer_name || tx.customer_id}</td>
                    <td className="py-2">
                      <span className="font-semibold text-white">{tx.plan_or_domain}</span>
                      <span className="block text-[10px] text-[#8E8EA2]">{tx.service_type}</span>
                    </td>
                    <td className="py-2">{tx.provider_name}</td>
                    <td className="py-2 font-mono-tabular">{fmt(tx.provider_wholesale_cost_inr)}</td>
                    <td className="py-2 font-mono-tabular">{fmt(tx.customer_selling_price_inr)}</td>
                    <td className="py-2 font-mono-tabular">{fmt(tx.gross_margin_inr)}</td>
                    <td className="py-2 font-mono-tabular text-[#ECC86A]">{fmt(tx.net_earnings_inr)}</td>
                    <td className="py-2">
                      <span className="block text-[10px] uppercase">{tx.payment_status} · {tx.settlement_status}</span>
                      <span className="text-[10px] text-[#8E8EA2]">{tx.environment}</span>
                    </td>
                    <td className="py-2">
                      {tx.payment_status === 'paid' && tx.settlement_status === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => void handleMarkSettled(tx.id)}
                          className="text-emerald-300 hover:underline"
                        >
                          Mark Settled
                        </button>
                      ) : (
                        <span className="text-[#77778A]">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default OwnerResellerEarningsPanel;
