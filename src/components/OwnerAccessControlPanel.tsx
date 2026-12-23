import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Database,
  Globe,
  HardDrive,
  History,
  KeyRound,
  Layers,
  Package,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface OwnerAccessControlPanelProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface CustomerListItem {
  id: string;
  authSubject: string;
  email: string;
  fullName: string;
  status: string;
  createdAt: string;
  websiteCount: number;
  publishedCount: number;
  activeGrantCount: number;
  hostingGrantCount: number;
  domainCount: number;
  primaryWebsiteId: string | null;
  primarySlug: string | null;
}

interface HostingPlanItem {
  code: string;
  name: string;
  providerType: string;
  billingCycle: string;
  basePriceInr: number;
  storageGb: number;
  bandwidthGb: number;
  backupIncluded: boolean;
  sslIncluded: boolean;
  requiresProviderCredentials: boolean;
  providerReady: boolean;
  isActive: boolean;
  availabilityLabel: string;
}

interface AccessOverviewResponse {
  ok: boolean;
  ownerIdentity: {
    id: string;
    email: string;
    platformRole: string;
    fullUnlockActive: boolean;
  };
  customers: CustomerListItem[];
  catalog: {
    templates: Array<{ id: string; name: string; category: string; badge: string }>;
    packages: Array<{
      code: string;
      name: string;
      monthly_price_inr: number;
      max_websites: number;
      max_products: number;
      max_custom_domains: number;
    }>;
    hostingPlans: HostingPlanItem[];
    saasModules: Array<{ code: string; name: string; billingCycleDefault: string }>;
  };
  selectedCustomer: {
    profile: { id: string; authSubject: string; email: string; fullName: string; role: string; status: string };
    websites: Array<{
      websiteId: string;
      publicSlug: string;
      businessName: string;
      status: string;
      publishedAt: string | null;
      updatedAt: string;
    }>;
    grants: Array<Record<string, any>>;
    grantHistory: Array<Record<string, any>>;
    domains: Array<Record<string, any>>;
    hostingGrants: Array<Record<string, any>>;
    backups: Array<Record<string, any>>;
    paidSubscriptions: Array<Record<string, any>>;
    saas: {
      tenant: { id: number; name: string; status: string } | null;
      modules: Array<{ moduleCode: string; name: string; isEnabled: boolean; subscribedAt: string | null }>;
      trial: Record<string, any> | null;
    };
    billingSeparation: {
      paidPaymentsCount: number;
      paidPayments: Array<Record<string, any>>;
      complimentaryPaymentRowsCreated: number;
      autoRenewConsentNote: string;
    };
    auditLogs: Array<Record<string, any>>;
  } | null;
}

const STATUS_BADGES: Record<string, string> = {
  active: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  live: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  configured: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
  pending: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  pending_dns: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  expired: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  revoked: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  disconnected: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-300',
  unavailable: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-300',
};

function badgeClass(status: string): string {
  return STATUS_BADGES[String(status || '').toLowerCase()] || 'border-[#2B2B3D] bg-[#14141F] text-[#B8B8C8]';
}

export const OwnerAccessControlPanel: React.FC<OwnerAccessControlPanelProps> = ({ onNotify }) => {
  const [data, setData] = useState<AccessOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [subTab, setSubTab] = useState<'entitlements' | 'hosting_domains' | 'saas_audit'>('entitlements');

  // Grant form state
  const [accessType, setAccessType] = useState<'package' | 'template' | 'both'>('both');
  const [planCode, setPlanCode] = useState('business-website');
  const [templateId, setTemplateId] = useState('grocery-store');
  const [websiteId, setWebsiteId] = useState('');
  const [isLifetime, setIsLifetime] = useState(false);
  const [durationMonths, setDurationMonths] = useState('6');
  const [expiryDate, setExpiryDate] = useState('');
  const [reason, setReason] = useState('Owner direct complimentary entitlement');

  // Hosting form state
  const [hostingPlanCode, setHostingPlanCode] = useState('host-cf-edge-shared');
  const [hostingMode, setHostingMode] = useState<'free' | 'paid' | 'manual'>('free');
  const [hostingDomain, setHostingDomain] = useState('');
  const [hostingExpiry, setHostingExpiry] = useState('');
  const [hostingAutoRenewConsent, setHostingAutoRenewConsent] = useState(false);
  const [hostingNotes, setHostingNotes] = useState('');

  // Domain form state
  const [domainInput, setDomainInput] = useState('');
  const [registrarInput, setRegistrarInput] = useState('Customer External Registrar');
  const [domainExpiry, setDomainExpiry] = useState('');
  const [domainPrimary, setDomainPrimary] = useState(true);

  const loadData = useCallback(async (customerIdToLoad?: string, queryText?: string) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (queryText !== undefined ? queryText : search) qs.set('search', (queryText ?? search).trim());
      const cid = customerIdToLoad !== undefined ? customerIdToLoad : selectedCustomerId;
      if (cid) qs.set('customerId', cid);
      const res = await apiFetch<AccessOverviewResponse>(
        `/api/platform-owner/access-management${qs.toString() ? `?${qs.toString()}` : ''}`
      );
      setData(res);
      if (!cid && res.customers.length > 0 && !selectedCustomerId) {
        const firstId = res.customers[0].id;
        setSelectedCustomerId(firstId);
        const detail = await apiFetch<AccessOverviewResponse>(
          `/api/platform-owner/access-management?customerId=${encodeURIComponent(firstId)}`
        );
        setData(detail);
      }
    } catch (err: any) {
      onNotify(err?.message || 'Unable to load Owner Access Control panel.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, selectedCustomerId, onNotify]);

  useEffect(() => {
    void loadData();
  }, []);

  const selectCustomer = async (cid: string) => {
    setSelectedCustomerId(cid);
    setWebsiteId('');
    await loadData(cid);
  };

  const runMutation = async (
    method: 'POST' | 'PATCH',
    payload: Record<string, unknown>,
    successFallback: string
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; message?: string }>(
        '/api/platform-owner/access-management',
        { method, body: payload }
      );
      onNotify(res.message || successFallback, 'success');
      await loadData(selectedCustomerId);
    } catch (err: any) {
      onNotify(err?.message || 'Action failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const selected = data?.selectedCustomer || null;
  const templates = data?.catalog.templates || [];
  const packages = data?.catalog.packages || [];
  const hostingPlans = data?.catalog.hostingPlans || [];

  return (
    <div className="space-y-6" data-testid="owner-access-control-panel">
      {/* Owner Full Unlock Status Banner */}
      <section className="rounded-2xl border border-emerald-400/35 bg-gradient-to-r from-emerald-950/50 via-[#0C1512] to-[#0D0D14] p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="h-4 w-4" /> Official Platform Owner Account · Complimentary Full Unlock
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">
              Centralized Customer Entitlement, Hosting, Domain &amp; SaaS Access Control
            </h2>
            <p className="mt-1 text-xs text-[#C7D7D0]">
              Owner account ({data?.ownerIdentity?.email || 'verified'}) gets all {data ? `${templates.length} ` : ''}templates,
              unlimited websites (capacity ceiling 1,000), builder features &amp; all 5 SaaS modules free (₹0).
              Complimentary grants to customers never create fake payment rows or auto-charge billing records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData(selectedCustomerId)}
            disabled={loading || busy}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#14141D] px-3.5 py-2 text-xs font-semibold text-[#F5E2AC] hover:bg-[#D4AF37]/10 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Access Directory
          </button>
        </div>
      </section>

      {/* Customer Selector */}
      <section className="rounded-2xl border border-[#222230] bg-[#0B0B11] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#8E8EA2] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void loadData(selectedCustomerId, search);
              }}
              placeholder="Search customer by email, name, or site slug..."
              className="w-full rounded-lg border border-[#2A2A38] bg-[#12121A] pl-9 pr-3 py-2 text-xs text-white placeholder-[#76768A]"
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Select customer account"
              value={selectedCustomerId}
              onChange={(e) => void selectCustomer(e.target.value)}
              className="rounded-lg border border-[#2A2A38] bg-[#12121A] px-3 py-2 text-xs text-white min-w-[240px]"
            >
              <option value="">-- Choose customer --</option>
              {(data?.customers || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.email} ({c.websiteCount} sites · {c.activeGrantCount} grants)
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadData(selectedCustomerId, search)}
              className="rounded-lg border border-[#2A2A38] bg-[#161622] px-3 py-2 text-xs text-[#E5E5F0] hover:border-[#D4AF37]/50"
            >
              Filter
            </button>
          </div>
        </div>

        {!selected ? (
          <p className="text-xs text-[#8E8EA2] py-4">
            Select a verified customer account above to manage templates, packages, hosting, domains, and SaaS modules.
          </p>
        ) : (
          <div className="space-y-5">
            {/* Selected Customer Summary + Billing Separation */}
            <div className="grid gap-3 md:grid-cols-3 rounded-xl border border-[#1E1E2B] bg-[#101018] p-4 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#8E8EA2]">Customer Account (Protected Role)</p>
                <p className="mt-1 font-semibold text-white">{selected.profile.email}</p>
                <p className="text-[#9E9EB2]">
                  {selected.profile.fullName || 'No display name'} · Role: <code>{selected.profile.role}</code> ({selected.profile.status})
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#8E8EA2]">Workspaces &amp; Entitlements</p>
                <p className="mt-1 text-white">
                  Websites: <strong>{selected.websites.length}</strong> · Comp Grants:{' '}
                  <strong>{selected.grants.filter((g) => g.status === 'active').length}</strong> · Hosting:{' '}
                  <strong>{selected.hostingGrants.length}</strong> · Domains: <strong>{selected.domains.length}</strong>
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#8E8EA2]">Billing Separation Guardrail</p>
                <p className="mt-1 text-emerald-300">
                  Paid Payments: {selected.billingSeparation.paidPaymentsCount} · Fake/Comp Payments:{' '}
                  <strong>{selected.billingSeparation.complimentaryPaymentRowsCreated}</strong>
                </p>
                <p className="text-[10px] text-[#8E8EA2]">{selected.billingSeparation.autoRenewConsentNote}</p>
              </div>
            </div>

            {/* Sub-Navigation */}
            <div className="flex flex-wrap gap-2 border-b border-[#1E1E2B] pb-3">
              {[
                { key: 'entitlements', label: 'Templates, Packages & Expiry', icon: Package },
                { key: 'hosting_domains', label: 'Domains, Hosting & Backups', icon: Server },
                { key: 'saas_audit', label: 'SaaS Modules, Trials & Audit Log', icon: Layers },
              ].map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSubTab(key as typeof subTab)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    subTab === key
                      ? 'bg-[#D4AF37] text-[#08080A]'
                      : 'border border-[#262636] bg-[#12121B] text-[#C8C8D8] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              ))}
            </div>

            {/* SUBTAB 1: TEMPLATES & PACKAGES */}
            {subTab === 'entitlements' && (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-5 rounded-xl border border-[#222230] bg-[#101018] p-4 space-y-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#D4AF37]" /> Grant Complimentary Package / Template
                  </h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Access Type</span>
                      <select
                        value={accessType}
                        onChange={(e) => setAccessType(e.target.value as any)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      >
                        <option value="both">Package + Template</option>
                        <option value="package">Website Package Only</option>
                        <option value="template">Individual Template Only</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Website Target</span>
                      <select
                        value={websiteId}
                        onChange={(e) => setWebsiteId(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      >
                        <option value="">Auto-resolve / create workspace</option>
                        {selected.websites.map((w) => (
                          <option key={w.websiteId} value={w.websiteId}>
                            {w.businessName} (/{w.publicSlug})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {accessType !== 'template' && (
                    <label className="block space-y-1 text-xs">
                      <span className="text-[#9E9EB2]">Website Package</span>
                      <select
                        value={planCode}
                        onChange={(e) => setPlanCode(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      >
                        {packages.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name} ({p.code}) — Catalog ₹{p.monthly_price_inr} · Grant ₹0
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {accessType !== 'package' && (
                    <label className="block space-y-1 text-xs">
                      <span className="text-[#9E9EB2]">Template ({templates.length} available)</span>
                      <select
                        value={templateId}
                        onChange={(e) => setTemplateId(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      >
                        {templates.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.name} ({tpl.category})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <div className="flex items-center gap-3 text-xs pt-1">
                    <label className="inline-flex items-center gap-2 text-white">
                      <input
                        type="checkbox"
                        checked={isLifetime}
                        onChange={(e) => setIsLifetime(e.target.checked)}
                      />
                      Lifetime Complimentary Access (no expiry)
                    </label>
                  </div>

                  {!isLifetime && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <label className="space-y-1">
                        <span className="text-[#9E9EB2]">Duration (Months)</span>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={durationMonths}
                          onChange={(e) => setDurationMonths(e.target.value)}
                          className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[#9E9EB2]">Or Exact Expiry Date</span>
                        <input
                          type="date"
                          value={expiryDate}
                          onChange={(e) => setExpiryDate(e.target.value)}
                          className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                        />
                      </label>
                    </div>
                  )}

                  <label className="block space-y-1 text-xs">
                    <span className="text-[#9E9EB2]">Grant Reason / Notes</span>
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runMutation(
                        'POST',
                        {
                          action: 'grant_access',
                          customerId: selected.profile.id,
                          accessType,
                          planCode: accessType === 'template' ? undefined : planCode,
                          templateId: accessType === 'package' ? undefined : templateId,
                          websiteId: websiteId || undefined,
                          isLifetime,
                          durationMonths: isLifetime ? undefined : Number(durationMonths || 6),
                          expiryDate: isLifetime || !expiryDate ? undefined : expiryDate,
                          reason,
                        },
                        'Complimentary entitlement granted without payment.'
                      )
                    }
                    className="w-full rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#08080A] hover:brightness-110 disabled:opacity-60"
                  >
                    Grant Access Free (No Payment Row)
                  </button>
                </div>

                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-xl border border-[#222230] bg-[#101018] p-4">
                    <h3 className="text-sm font-bold text-white mb-3">Current Customer Package &amp; Template Grants</h3>
                    {selected.grants.length === 0 ? (
                      <p className="text-xs text-[#8E8EA2]">No complimentary grants assigned to this customer yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {selected.grants.map((g) => (
                          <div
                            key={g.id}
                            className="rounded-lg border border-[#242433] bg-[#0B0B11] p-3 text-xs flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-white">{g.plan_name || g.plan_code}</span>
                                {g.template_id ? (
                                  <span className="rounded bg-[#1C1C2A] px-2 py-0.5 text-[10px] text-[#E5E5F0]">
                                    tpl: {g.template_id}
                                  </span>
                                ) : null}
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase ${badgeClass(String(g.status))}`}>
                                  {g.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#9E9EB2] mt-1">
                                {g.is_lifetime ? 'Lifetime' : `Expires: ${g.expiry_date || 'N/A'}`} · Website: <code>{g.website_id}</code>
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runMutation(
                                    'PATCH',
                                    { action: 'grant_action', grantId: g.id, operation: 'extend', additionalMonths: 6 },
                                    'Grant extended by 6 months.'
                                  )
                                }
                                className="rounded border border-[#2B2B3C] px-2.5 py-1 text-[11px] text-white hover:border-[#D4AF37]"
                              >
                                +6m Extend
                              </button>
                              {g.status !== 'revoked' ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runMutation(
                                      'PATCH',
                                      { action: 'grant_action', grantId: g.id, operation: 'revoke', reason: 'Owner revoked from Access Control' },
                                      'Grant revoked immediately.'
                                    )
                                  }
                                  className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runMutation(
                                      'PATCH',
                                      { action: 'grant_action', grantId: g.id, operation: 'renew', durationMonths: 6 },
                                      'Grant renewed.'
                                    )
                                  }
                                  className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
                                >
                                  Renew 6m
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {selected.paidSubscriptions.length > 0 && (
                    <div className="rounded-xl border border-[#222230] bg-[#101018] p-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#9E9EB2] mb-2">
                        Customer Paid Subscriptions (Billing Separate)
                      </h3>
                      <div className="space-y-1.5 text-xs">
                        {selected.paidSubscriptions.map((sub) => (
                          <div key={sub.id} className="flex items-center justify-between border-b border-[#1A1A26] pb-1.5 last:border-0">
                            <span className="text-white">{sub.plan_code} ({sub.billing_cycle})</span>
                            <span className="text-[#9E9EB2]">
                              Status: {sub.status} · Auto-renew: {sub.cancel_at_period_end ? 'Paused/Manual' : 'Per Consent'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUBTAB 2: DOMAINS, HOSTING & BACKUPS */}
            {subTab === 'hosting_domains' && (
              <div className="grid gap-5 lg:grid-cols-2">
                {/* Hosting Controls */}
                <div className="rounded-xl border border-[#222230] bg-[#101018] p-4 space-y-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-[#D4AF37]" /> Assign Hosting Plan (Free / Paid / Manual)
                  </h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Hosting Plan</span>
                      <select
                        value={hostingPlanCode}
                        onChange={(e) => setHostingPlanCode(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      >
                        {hostingPlans.map((hp) => (
                          <option key={hp.code} value={hp.code}>
                            {hp.name} ({hp.availabilityLabel})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Grant Mode</span>
                      <select
                        value={hostingMode}
                        onChange={(e) => {
                          const next = e.target.value as any;
                          setHostingMode(next);
                          if (next !== 'paid') setHostingAutoRenewConsent(false);
                        }}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      >
                        <option value="free">Free (Complimentary)</option>
                        <option value="manual">Manual Owner Allocation</option>
                        <option value="paid">Paid Hosting (Explicit Consent)</option>
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Associated Domain (optional)</span>
                      <input
                        type="text"
                        value={hostingDomain}
                        onChange={(e) => setHostingDomain(e.target.value)}
                        placeholder="shop.example.in"
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Expiry Date (optional)</span>
                      <input
                        type="date"
                        value={hostingExpiry}
                        onChange={(e) => setHostingExpiry(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      />
                    </label>
                  </div>
                  {hostingMode === 'paid' && (
                    <label className="flex items-center gap-2 text-xs text-amber-200">
                      <input
                        type="checkbox"
                        checked={hostingAutoRenewConsent}
                        onChange={(e) => setHostingAutoRenewConsent(e.target.checked)}
                      />
                      Customer gave explicit auto-renewal consent for this paid plan
                    </label>
                  )}
                  <input
                    type="text"
                    value={hostingNotes}
                    onChange={(e) => setHostingNotes(e.target.value)}
                    placeholder="Hosting allocation notes..."
                    className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runMutation(
                        'POST',
                        {
                          action: 'assign_hosting',
                          customerId: selected.profile.id,
                          websiteId: websiteId || undefined,
                          hostingPlanCode,
                          grantMode: hostingMode,
                          domainName: hostingDomain,
                          expiryDate: hostingExpiry || undefined,
                          autoRenewConsent: hostingMode === 'paid' && hostingAutoRenewConsent,
                          notes: hostingNotes,
                        },
                        'Hosting allocation recorded.'
                      )
                    }
                    className="w-full rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:brightness-110 disabled:opacity-60"
                  >
                    Assign Hosting Entitlement
                  </button>

                  <div className="pt-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white">Hosting Allocations &amp; Backup Snapshots</h4>
                      {selected.websites[0] ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runMutation(
                              'POST',
                              {
                                action: 'record_backup_snapshot',
                                customerId: selected.profile.id,
                                websiteId: selected.websites[0].websiteId,
                              },
                              'Website backup snapshot recorded.'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#D4AF37]/40 px-2.5 py-1 text-[11px] text-[#F5E2AC] hover:bg-[#D4AF37]/10"
                        >
                          <Database className="w-3 h-3" /> Record Backup Snapshot
                        </button>
                      ) : null}
                    </div>
                    {selected.hostingGrants.length === 0 ? (
                      <p className="text-xs text-[#8E8EA2]">No hosting grants yet.</p>
                    ) : (
                      selected.hostingGrants.map((hg) => (
                        <div key={hg.id} className="rounded-lg border border-[#242433] bg-[#0B0B11] p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">{hg.plan_name || hg.hosting_plan_code}</span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase ${badgeClass(String(hg.status))}`}>
                              {hg.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#9E9EB2]">
                            Mode: {hg.grant_mode} · Storage: {hg.storage_limit_gb} GB · Bandwidth: {hg.bandwidth_limit_gb} GB · Provider Confirmed:{' '}
                            {hg.provider_confirmed ? 'Yes (Platform)' : 'No (External Pending/Manual)'}
                          </p>
                          <div className="flex gap-2 pt-1">
                            {hg.status !== 'revoked' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runMutation(
                                    'PATCH',
                                    { action: 'hosting_action', hostingGrantId: hg.id, operation: 'revoke' },
                                    'Hosting grant revoked.'
                                  )
                                }
                                className="rounded border border-rose-500/40 px-2 py-0.5 text-[11px] text-rose-200"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                    {selected.backups.length > 0 && (
                      <p className="text-[11px] text-emerald-300">
                        Latest backup snapshot: {selected.backups[0].status} · {selected.backups[0].size_bytes || 0} bytes ({selected.backups[0].created_at})
                      </p>
                    )}
                  </div>
                </div>

                {/* Domain Controls */}
                <div className="rounded-xl border border-[#222230] bg-[#101018] p-4 space-y-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#D4AF37]" /> Assign &amp; Monitor Custom Domain
                  </h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Domain Name</span>
                      <input
                        type="text"
                        value={domainInput}
                        onChange={(e) => setDomainInput(e.target.value)}
                        placeholder="brandstore.in"
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Registrar / Source</span>
                      <input
                        type="text"
                        value={registrarInput}
                        onChange={(e) => setRegistrarInput(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Expiry Date (optional)</span>
                      <input
                        type="date"
                        value={domainExpiry}
                        onChange={(e) => setDomainExpiry(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                      />
                    </label>
                    <label className="flex items-center gap-2 pt-5 text-white">
                      <input
                        type="checkbox"
                        checked={domainPrimary}
                        onChange={(e) => setDomainPrimary(e.target.checked)}
                      />
                      Primary Domain
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !domainInput.trim()}
                    onClick={() =>
                      void runMutation(
                        'POST',
                        {
                          action: 'assign_domain',
                          customerId: selected.profile.id,
                          websiteId: websiteId || undefined,
                          domainName: domainInput.trim(),
                          registrarName: registrarInput,
                          expiryDate: domainExpiry || undefined,
                          isPrimary: domainPrimary,
                        },
                        'Domain assigned with pending DNS verification.'
                      )
                    }
                    className="w-full rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:brightness-110 disabled:opacity-60"
                  >
                    Assign Domain (Honest Pending DNS Status)
                  </button>

                  <div className="pt-2 space-y-2">
                    <h4 className="text-xs font-bold text-white">Assigned Domains</h4>
                    {selected.domains.length === 0 ? (
                      <p className="text-xs text-[#8E8EA2]">No custom domains assigned to this customer yet.</p>
                    ) : (
                      selected.domains.map((d) => (
                        <div key={d.id} className="rounded-lg border border-[#242433] bg-[#0B0B11] p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {d.domain_name} {d.is_primary ? '★ Primary' : ''}
                            </span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase ${badgeClass(String(d.status))}`}>
                              {d.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#9E9EB2]">
                            DNS: {d.dns_verification_status} · SSL: {d.ssl_status} · CNAME Target: <code>{d.cnameTarget}</code>
                          </p>
                          <div className="flex gap-2 pt-1">
                            {!d.is_primary && d.status !== 'disconnected' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runMutation(
                                    'PATCH',
                                    { action: 'domain_action', domainId: d.id, operation: 'set_primary' },
                                    'Primary domain updated.'
                                  )
                                }
                                className="rounded border border-[#2B2B3C] px-2 py-0.5 text-[11px] text-white"
                              >
                                Set Primary
                              </button>
                            )}
                            {d.status !== 'disconnected' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runMutation(
                                    'PATCH',
                                    { action: 'domain_action', domainId: d.id, operation: 'disconnect' },
                                    'Domain disconnected.'
                                  )
                                }
                                className="rounded border border-rose-500/40 px-2 py-0.5 text-[11px] text-rose-200"
                              >
                                Disconnect
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SUBTAB 3: SAAS MODULES & AUDIT LOG */}
            {subTab === 'saas_audit' && (
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-xl border border-[#222230] bg-[#101018] p-4 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#D4AF37]" /> Customer SaaS Product Modules &amp; Trial Control
                  </h3>
                  <div className="space-y-2">
                    {selected.saas.modules.map((m) => (
                      <div
                        key={m.moduleCode}
                        className="flex items-center justify-between rounded-lg border border-[#242433] bg-[#0B0B11] px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">{m.name}</p>
                          <p className="text-[10px] text-[#8E8EA2]">{m.moduleCode}</p>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runMutation(
                              'POST',
                              {
                                action: 'toggle_saas_module',
                                customerId: selected.profile.id,
                                moduleCode: m.moduleCode,
                                isEnabled: !m.isEnabled,
                              },
                              `${m.name} updated.`
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                            m.isEnabled
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                              : 'border-[#2B2B3C] bg-[#151520] text-[#B8B8C8]'
                          }`}
                        >
                          {m.isEnabled ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                          {m.isEnabled ? 'Enabled' : 'Disabled'}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border border-[#242433] bg-[#0B0B11] p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" /> Customer Trial Window
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase ${badgeClass(String(selected.saas.trial?.status || 'unavailable'))}`}>
                        {selected.saas.trial?.status || 'No trial yet'}
                      </span>
                    </div>
                    {selected.saas.trial?.expires_at && (
                      <p className="text-[11px] text-[#9E9EB2]">Expires: {selected.saas.trial.expires_at}</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runMutation(
                            'POST',
                            { action: 'manage_trial', customerId: selected.profile.id, trialAction: 'extend', extendDays: 7 },
                            'Trial extended by 7 days.'
                          )
                        }
                        className="rounded border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 text-[11px] text-emerald-200"
                      >
                        Extend +7 Days
                      </button>
                      {selected.saas.trial && selected.saas.trial.status === 'active' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runMutation(
                              'POST',
                              { action: 'manage_trial', customerId: selected.profile.id, trialAction: 'revoke' },
                              'Trial expired.'
                            )
                          }
                          className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-[11px] text-rose-200"
                        >
                          Expire Trial
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#222230] bg-[#101018] p-4 space-y-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <History className="w-4 h-4 text-[#D4AF37]" /> Customer Access History &amp; Audit Trail
                  </h3>
                  <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
                    {selected.grantHistory.length === 0 && selected.auditLogs.length === 0 ? (
                      <p className="text-[#8E8EA2]">No access control events logged for this customer yet.</p>
                    ) : (
                      <>
                        {selected.grantHistory.map((h) => (
                          <div key={`gh-${h.id}`} className="rounded border border-[#20202E] bg-[#0B0B11] px-3 py-2">
                            <div className="flex justify-between">
                              <span className="font-semibold text-[#F5E2AC]">
                                Grant #{h.grant_id} · {h.action} ({h.new_status})
                              </span>
                              <span className="text-[10px] text-[#8E8EA2]">{h.created_at}</span>
                            </div>
                          </div>
                        ))}
                        {selected.auditLogs.map((a) => (
                          <div key={`al-${a.id}`} className="rounded border border-[#20202E] bg-[#0B0B11] px-3 py-2">
                            <div className="flex justify-between">
                              <span className="font-semibold text-emerald-300 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> {a.action}
                              </span>
                              <span className="text-[10px] text-[#8E8EA2]">{a.created_at}</span>
                            </div>
                            <p className="text-[10px] text-[#8E8EA2] mt-0.5 truncate">
                              Target: {a.target_type}#{a.target_id}
                            </p>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
