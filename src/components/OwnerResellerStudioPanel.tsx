import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Edit3,
  ExternalLink,
  Globe,
  HardDrive,
  History,
  KeyRound,
  Layout,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../hooks/useAuth';

interface OwnerResellerStudioPanelProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onOpenBuilder: (tenantRowId?: number) => void;
  onOpenStorefront: (slug: string) => void;
}

interface ResellerTemplateItem {
  id: string;
  name: string;
  category: string;
  badge: string;
  description: string;
  accentColor: string;
  demoSlug: string;
}

interface CustomerOption {
  id: string;
  authSubject: string;
  email: string;
  fullName: string;
  status: string;
}

interface AddonItem {
  name: string;
  amountInr: number;
}

interface StudioWebsiteItem {
  tenantRowId: number;
  websiteId: string;
  ownerId: string;
  publicSlug: string;
  businessName: string;
  status: string;
  publishedAt: string | null;
  templateId: string;
  templateName: string;
  primaryColor: string;
  customer: CustomerOption | null;
  deal: Record<string, any> | null;
  domains: Array<Record<string, any>>;
  hostingGrants: Array<Record<string, any>>;
  hostingAccounts: Array<Record<string, any>>;
  memberships: Array<Record<string, any>>;
  invoices: Array<Record<string, any>>;
}

interface ResellerStudioResponse {
  ok: boolean;
  ownerUnlockActive: boolean;
  templates: ResellerTemplateItem[];
  customers: CustomerOption[];
  websites: StudioWebsiteItem[];
  hostingCatalog: Array<Record<string, any>>;
  domainTldPricing: Array<Record<string, any>>;
  providers: {
    resellerClub: {
      configured: boolean;
      environment: string;
      liveAuthorized: boolean;
      message: string;
    };
    razorpay: {
      mode: string;
      configured: boolean;
      keyIdPrefix: string;
      refundPolicyApproved: boolean;
      readyForTestPayments: boolean;
      readyForLivePayments: boolean;
      message: string;
    };
    gst: { registrationStatus: string; taxRatePercent: number };
  };
  auditLogs: Array<Record<string, any>>;
}

const BADGE_MAP: Record<string, string> = {
  published: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  active: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  paid: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  live: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  complimentary: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
  configured: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
  unpublished: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  pending: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  pending_dns: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  unpaid: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  order_created: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  suspended: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  revoked: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  unavailable: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-300',
};

function badge(status: string): string {
  return BADGE_MAP[String(status || '').toLowerCase()] || 'border-[#2A2A3B] bg-[#141420] text-[#B8B8C8]';
}

export const OwnerResellerStudioPanel: React.FC<OwnerResellerStudioPanelProps> = ({
  onNotify,
  onOpenBuilder,
  onOpenStorefront,
}) => {
  const { refreshProfile } = useAuth();
  const [data, setData] = useState<ResellerStudioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modeTab, setModeTab] = useState<'control_center' | 'create_wizard' | 'audit'>('control_center');
  const [search, setSearch] = useState('');
  const [selectedWebsiteId, setSelectedWebsiteId] = useState<string>('');

  // Customer creation / selection state
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustConsent, setNewCustConsent] = useState(false);

  // Website & template state
  const [tplSearch, setTplSearch] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('grocery-store');
  const [businessName, setBusinessName] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [taglineInput, setTaglineInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [primaryColorInput, setPrimaryColorInput] = useState('#D4AF37');
  const [publishOnCreate, setPublishOnCreate] = useState(false);

  // Domain check & assignment state
  const [domainQuery, setDomainQuery] = useState('');
  const [domainCheckResults, setDomainCheckResults] = useState<Array<Record<string, any>>>([]);
  const [domainMode, setDomainMode] = useState<'assign_existing' | 'register_new'>('assign_existing');
  const [domainNameInput, setDomainNameInput] = useState('');
  const [registrarNameInput, setRegistrarNameInput] = useState('Customer Owned Registrar');
  const [registrantFullName, setRegistrantFullName] = useState('');
  const [registrantEmail, setRegistrantEmail] = useState('');
  const [registrantPhone, setRegistrantPhone] = useState('');
  const [domainInitialChargeInr, setDomainInitialChargeInr] = useState('999');
  const [domainRenewalChargeInr, setDomainRenewalChargeInr] = useState('1199');
  const [domainExpiryDate, setDomainExpiryDate] = useState('');

  // Hosting state
  const [hostingPlanCode, setHostingPlanCode] = useState('host-cf-edge-shared');
  const [hostingGrantMode, setHostingGrantMode] = useState<'free' | 'paid' | 'manual'>('free');
  const [attemptLiveHostingProvision, setAttemptLiveHostingProvision] = useState(false);
  const [hostingAutoRenewConsent, setHostingAutoRenewConsent] = useState(false);
  const [hostingExpiryDate, setHostingExpiryDate] = useState('');

  // Pricing & Package state
  const [packageName, setPackageName] = useState('Custom White-Label Business Website');
  const [billingCycle, setBillingCycle] = useState<'one_time' | 'monthly' | 'yearly'>('one_time');
  const [basePackageInr, setBasePackageInr] = useState('7999');
  const [designChargeInr, setDesignChargeInr] = useState('0');
  const [developmentChargeInr, setDevelopmentChargeInr] = useState('0');
  const [domainChargeInr, setDomainChargeInr] = useState('0');
  const [hostingChargeInr, setHostingChargeInr] = useState('0');
  const [maintenanceChargeInr, setMaintenanceChargeInr] = useState('0');
  const [discountInr, setDiscountInr] = useState('0');
  const [actualDomainCostInr, setActualDomainCostInr] = useState('0');
  const [actualHostingCostInr, setActualHostingCostInr] = useState('0');
  const [addons, setAddons] = useState<AddonItem[]>([]);
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonPrice, setNewAddonPrice] = useState('');
  const [paymentMode, setPaymentMode] = useState<'complimentary' | 'razorpay' | 'manual_external'>('razorpay');
  const [autoRenewConsent, setAutoRenewConsent] = useState(false);
  const [renewalDate, setRenewalDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [manualPaidConfirmed, setManualPaidConfirmed] = useState(false);
  const [externalReceiptRef, setExternalReceiptRef] = useState('');
  const [dealNotes, setDealNotes] = useState('');

  // Upgrade hosting target for control center
  const [upgradeHostingPlan, setUpgradeHostingPlan] = useState('host-cf-edge-shared');

  const loadData = useCallback(
    async (searchText?: string) => {
      setLoading(true);
      try {
        const q = (searchText ?? search).trim();
        const res = await apiFetch<ResellerStudioResponse>(
          `/api/platform-owner/reseller-studio${q ? `?search=${encodeURIComponent(q)}` : ''}`
        );
        setData(res);
        if (!selectedCustomerId && res.customers.length > 0) {
          setSelectedCustomerId(res.customers[0].id);
        }
        if (!selectedWebsiteId && res.websites.length > 0) {
          setSelectedWebsiteId(res.websites[0].websiteId);
        }
      } catch (err: any) {
        onNotify(err?.message || 'Unable to load Reseller Control Center.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [search, selectedCustomerId, selectedWebsiteId, onNotify]
  );

  useEffect(() => {
    void loadData();
  }, []);

  const selectedWebsite = useMemo(
    () => (data?.websites || []).find((w) => w.websiteId === selectedWebsiteId) || null,
    [data, selectedWebsiteId]
  );

  useEffect(() => {
    if (!selectedWebsite?.deal) return;
    const d = selectedWebsite.deal;
    setPackageName(String(d.package_name || 'Custom White-Label Website'));
    setBillingCycle((d.billing_cycle as any) || 'one_time');
    setBasePackageInr(String(d.base_package_inr ?? 0));
    setDesignChargeInr(String(d.design_charge_inr ?? 0));
    setDevelopmentChargeInr(String(d.development_charge_inr ?? 0));
    setDomainChargeInr(String(d.domain_charge_inr ?? 0));
    setHostingChargeInr(String(d.hosting_charge_inr ?? 0));
    setMaintenanceChargeInr(String(d.maintenance_charge_inr ?? 0));
    setDiscountInr(String(d.discount_inr ?? 0));
    setActualDomainCostInr(String(d.actual_domain_cost_inr ?? 0));
    setActualHostingCostInr(String(d.actual_hosting_cost_inr ?? 0));
    setAddons(Array.isArray(d.addons) ? d.addons : []);
    setPaymentMode((d.payment_mode as any) || 'complimentary');
    setAutoRenewConsent(Boolean(d.auto_renew));
    setRenewalDate(d.renewal_date ? String(d.renewal_date) : '');
    setExpiryDate(d.expiry_date ? String(d.expiry_date) : '');
    setDealNotes(String(d.notes || ''));
    if (selectedWebsite.customer) {
      setRegistrantFullName((prev) => prev || selectedWebsite.customer?.fullName || '');
      setRegistrantEmail((prev) => prev || selectedWebsite.customer?.email || '');
    }
  }, [selectedWebsite]);

  const pricingPreview = useMemo(() => {
    const addonsTotal = addons.reduce((acc, a) => acc + Math.max(0, Number(a.amountInr || 0)), 0);
    const gross =
      Number(basePackageInr || 0) +
      Number(designChargeInr || 0) +
      Number(developmentChargeInr || 0) +
      Number(domainChargeInr || 0) +
      Number(hostingChargeInr || 0) +
      Number(maintenanceChargeInr || 0) +
      addonsTotal;
    const discount = Math.min(gross, Math.max(0, Number(discountInr || 0)));
    const selling = Math.max(0, gross - discount);
    const totalCost = Math.max(0, Number(actualDomainCostInr || 0)) + Math.max(0, Number(actualHostingCostInr || 0));
    const margin = selling - totalCost;
    return { gross, discount, selling, totalCost, margin };
  }, [
    basePackageInr,
    designChargeInr,
    developmentChargeInr,
    domainChargeInr,
    hostingChargeInr,
    maintenanceChargeInr,
    addons,
    discountInr,
    actualDomainCostInr,
    actualHostingCostInr,
  ]);

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase();
    const list = data?.templates || [];
    if (!q) return list;
    return list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
    );
  }, [data, tplSearch]);

  const runPost = async <T extends Record<string, any>>(
    payload: Record<string, unknown>,
    successMsg?: string
  ): Promise<T | null> => {
    if (busy) return null;
    setBusy(true);
    try {
      const res = await apiFetch<T & { message?: string }>('/api/platform-owner/reseller-studio', {
        method: 'POST',
        body: payload,
      });
      onNotify(res.message || successMsg || 'Saved successfully.', 'success');
      await loadData();
      return res;
    } catch (err: any) {
      onNotify(err?.message || 'Action failed.', 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const runPatch = async (payload: Record<string, unknown>, successMsg: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await apiFetch('/api/platform-owner/reseller-studio', {
        method: 'PATCH',
        body: payload,
      });
      onNotify(successMsg, 'success');
      await loadData();
    } catch (err: any) {
      onNotify(err?.message || 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async (w: StudioWebsiteItem) => {
    if (busy) return;
    const nextPublished = w.status !== 'published';
    if (
      nextPublished &&
      w.deal &&
      w.deal.payment_status !== 'paid' &&
      w.deal.payment_status !== 'complimentary'
    ) {
      onNotify(
        'Cannot publish an unpaid website. Verify Cash/UPI/Razorpay payment or assign a ₹0 complimentary entitlement first.',
        'error'
      );
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/tenants/${w.tenantRowId}/publish`, {
        method: 'POST',
        body: { published: nextPublished },
      });
      onNotify(
        nextPublished ? `"${w.businessName}" is now published live.` : `"${w.businessName}" unpublished.`,
        'success'
      );
      await loadData();
    } catch (err: any) {
      onNotify(err?.message || 'Unable to update publication status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenInBuilder = async (tenantRowId: number) => {
    await refreshProfile();
    onOpenBuilder(tenantRowId);
  };

  const handleCreateCustomerWebsite = async () => {
    let targetCustomerId = selectedCustomerId;
    if (customerMode === 'new') {
      if (!newCustConsent) {
        onNotify('Confirm customer consent before sending account setup invite.', 'error');
        return;
      }
      const created = await runPost<{ customer: CustomerOption }>({
        action: 'create_customer_account',
        email: newCustEmail.trim(),
        fullName: newCustName.trim(),
        phone: newCustPhone.trim(),
        customerConsent: newCustConsent,
      });
      if (!created?.customer?.id) return;
      targetCustomerId = created.customer.id;
      setSelectedCustomerId(targetCustomerId);
      setCustomerMode('existing');
    }

    if (!targetCustomerId) {
      onNotify('Select or create a customer account first.', 'error');
      return;
    }

    const res = await runPost<{
      websiteId: string;
      tenantRowId: number;
      publicSlug: string;
    }>({
      action: 'create_customer_website',
      customerId: targetCustomerId,
      businessName,
      slug: slugInput,
      templateId: selectedTemplateId,
      tagline: taglineInput,
      phone: phoneInput,
      primaryColor: primaryColorInput,
      packageName,
      billingCycle,
      basePackageInr: Number(basePackageInr || 0),
      designChargeInr: Number(designChargeInr || 0),
      developmentChargeInr: Number(developmentChargeInr || 0),
      domainChargeInr: Number(domainChargeInr || 0),
      hostingChargeInr: Number(hostingChargeInr || 0),
      maintenanceChargeInr: Number(maintenanceChargeInr || 0),
      addons,
      discountInr: Number(discountInr || 0),
      actualDomainCostInr: Number(actualDomainCostInr || 0),
      actualHostingCostInr: Number(actualHostingCostInr || 0),
      paymentMode,
      autoRenewConsent: paymentMode === 'razorpay' && billingCycle !== 'one_time' && autoRenewConsent,
      renewalDate,
      expiryDate,
      publishNow: paymentMode === 'complimentary' ? publishOnCreate : false,
      unlockImmediately: paymentMode === 'complimentary',
    });

    if (res?.websiteId) {
      setSelectedWebsiteId(res.websiteId);
      setModeTab('control_center');
      await refreshProfile();
    }
  };

  const handleCheckDomain = async () => {
    const res = await runPost<{ results: Array<Record<string, any>> }>(
      {
        action: 'check_domain_availability',
        query: domainQuery.trim(),
      },
      'Domain check complete.'
    );
    if (res?.results) {
      setDomainCheckResults(res.results);
    }
  };

  return (
    <div className="space-y-6" data-testid="owner-reseller-studio-panel">
      {/* Header Banner */}
      <section className="rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-r from-[#17130A] via-[#0E0E15] to-[#0B1211] p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#ECC86A]">
              <Sparkles className="w-4 h-4" /> Owner Website Creation &amp; White-Label Resale System
            </p>
            <h2 className="mt-1 text-xl font-bold text-white">
              Create, Customize, Domain, Host &amp; Sell Websites Under Your Control
            </h2>
            <p className="mt-1 text-xs text-[#B8B8C8]">
              All {data?.templates.length ?? 49} templates unlocked free (₹0) for Platform Owner. Domain registrar:{' '}
              <strong>{data?.providers.resellerClub.configured ? 'ResellerClub Configured' : 'ResellerClub Credentials Required'}</strong> ·
              Razorpay: <strong>{data?.providers.razorpay.mode || 'checking'}</strong> ({data?.providers.razorpay.refundPolicyApproved ? 'Refund Approved' : 'Refund Policy Pending'}).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setModeTab('create_wizard')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:brightness-110"
            >
              <Plus className="w-4 h-4" /> Create Website for Customer
            </button>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading || busy}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2C2C3C] bg-[#12121B] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#D4AF37]/50 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* Navigation Pills */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#222230] pt-4">
          {[
            { key: 'control_center', label: `Reseller Control Center (${data?.websites.length || 0} Sites)`, icon: Layout },
            { key: 'create_wizard', label: 'Create Website for Customer (Workflow)', icon: Rocket },
            { key: 'audit', label: 'Reseller Audit Trail', icon: History },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setModeTab(key as typeof modeTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                modeTab === key
                  ? 'bg-[#D4AF37] text-[#08080A]'
                  : 'border border-[#262636] bg-[#101018] text-[#C8C8D8] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: CREATE WEBSITE FOR CUSTOMER WORKFLOW */}
      {modeTab === 'create_wizard' && (
        <section className="rounded-2xl border border-[#222230] bg-[#0B0B11] p-5 space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Steps 1 & 2: Customer + Website Details + Pricing */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl border border-[#222230] bg-[#101018] p-4 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#D4AF37]" /> 1. Customer Account
                </h3>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setCustomerMode('existing')}
                    className={`flex-1 rounded py-1.5 font-semibold border ${
                      customerMode === 'existing'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5E2AC]'
                        : 'border-[#262636] text-[#9E9EB2]'
                    }`}
                  >
                    Select Existing Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMode('new')}
                    className={`flex-1 rounded py-1.5 font-semibold border ${
                      customerMode === 'new'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5E2AC]'
                        : 'border-[#262636] text-[#9E9EB2]'
                    }`}
                  >
                    Create New Customer
                  </button>
                </div>

                {customerMode === 'existing' ? (
                  <select
                    aria-label="Choose existing customer"
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-3 py-2 text-xs text-white"
                  >
                    <option value="">-- Select customer --</option>
                    {(data?.customers || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.email} {c.fullName ? `(${c.fullName})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid gap-2 text-xs">
                    <input
                      type="text"
                      value={newCustName}
                      onChange={(e) => setNewCustName(e.target.value)}
                      placeholder="Customer Full Name"
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-3 py-2 text-white"
                    />
                    <input
                      type="email"
                      value={newCustEmail}
                      onChange={(e) => setNewCustEmail(e.target.value)}
                      placeholder="Customer Login Email"
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={newCustPhone}
                      onChange={(e) => setNewCustPhone(e.target.value)}
                      placeholder="Phone / WhatsApp (10 digits, optional)"
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-3 py-2 text-white"
                    />
                    <label className="flex items-center gap-2 text-[11px] text-[#C8C8D8]">
                      <input
                        type="checkbox"
                        checked={newCustConsent}
                        onChange={(e) => setNewCustConsent(e.target.checked)}
                        className="accent-[#D4AF37]"
                      />
                      <span>Customer consented to invite email (sets own password securely)</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#222230] bg-[#101018] p-4 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-[#D4AF37]" /> 2. Business &amp; Selling Price Setup
                </h3>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Business Name (e.g. Royal Jewels Hyderabad)"
                  className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-3 py-2 text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="URL slug (optional)"
                    className="rounded border border-[#2A2A38] bg-[#0B0B11] px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Business Phone"
                    className="rounded border border-[#2A2A38] bg-[#0B0B11] px-3 py-2 text-white"
                  />
                </div>
                <input
                  type="text"
                  value={taglineInput}
                  onChange={(e) => setTaglineInput(e.target.value)}
                  placeholder="Tagline / Headline"
                  className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-3 py-2 text-white"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Starter ₹2,999', price: '2999', name: 'Starter Website Package' },
                    { label: 'Gold ₹7,999', price: '7999', name: 'Business Website Package' },
                    { label: 'Premium ₹14,999', price: '14999', name: 'E-Commerce Website Package' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setBasePackageInr(preset.price);
                        setPackageName(preset.name);
                      }}
                      className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                        basePackageInr === preset.price
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5E2AC]'
                          : 'border-[#2A2A38] bg-[#0B0B11] text-[#B8B8C8] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="space-y-1">
                    <span className="text-[#9E9EB2]">Brand Color</span>
                    <input
                      type="color"
                      value={primaryColorInput}
                      onChange={(e) => setPrimaryColorInput(e.target.value)}
                      className="h-9 w-full rounded border border-[#2A2A38] bg-[#0B0B11]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#9E9EB2]">Package Price (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={basePackageInr}
                      onChange={(e) => setBasePackageInr(e.target.value)}
                      className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#9E9EB2]">Discount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={discountInr}
                      onChange={(e) => setDiscountInr(e.target.value)}
                      className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#9E9EB2]">Payment Mode</span>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value as any)}
                      className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-2 text-white"
                    >
                      <option value="razorpay">Razorpay Checkout</option>
                      <option value="manual_external">Cash / UPI / Bank (Offline)</option>
                      <option value="complimentary">Complimentary (₹0)</option>
                    </select>
                  </label>
                </div>
                {paymentMode === 'complimentary' && (
                  <label className="flex items-center gap-2 text-[#D5D5E2]">
                    <input
                      type="checkbox"
                      checked={publishOnCreate}
                      onChange={(e) => setPublishOnCreate(e.target.checked)}
                    />
                    Publish ₹0 complimentary site live immediately
                  </label>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateCustomerWebsite()}
                  className="w-full rounded-lg bg-[#D4AF37] px-4 py-3 text-xs font-bold text-[#08080A] hover:brightness-110 disabled:opacity-60"
                >
                  Create Customer Website &amp; Resale Deal
                </button>
              </div>
            </div>

            {/* Step 3: Full 49-Template Catalog Picker */}
            <div className="lg:col-span-7 rounded-xl border border-[#222230] bg-[#101018] p-4 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="text-sm font-bold text-white">
                  3. Choose Any Template ({filteredTemplates.length} Free for Platform Owner)
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#8E8EA2] absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={tplSearch}
                    onChange={(e) => setTplSearch(e.target.value)}
                    placeholder="Filter 49 templates..."
                    className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] pl-8 pr-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto pr-1">
                {filteredTemplates.map((tpl) => {
                  const active = selectedTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSelectedTemplateId(tpl.id);
                        setPrimaryColorInput(tpl.accentColor || '#D4AF37');
                        setPackageName(`${tpl.name} — Custom Package`);
                      }}
                      className={`text-left rounded-xl border p-3 transition ${
                        active
                          ? 'border-[#D4AF37] bg-[#1B170E]'
                          : 'border-[#232332] bg-[#0B0B11] hover:border-[#D4AF37]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">{tpl.name}</span>
                        <span className="shrink-0 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          ₹0 Owner
                        </span>
                      </div>
                      <p className="text-[10px] uppercase tracking-wider text-[#D4AF37] mt-0.5">
                        {tpl.category}
                      </p>
                      <p className="text-[11px] text-[#9E9EB2] line-clamp-2 mt-1">{tpl.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: RESELLER CONTROL CENTER */}
      {modeTab === 'control_center' && (
        <div className="space-y-6">
          {/* Customer Websites Directory Table */}
          <section className="rounded-2xl border border-[#222230] bg-[#0B0B11] p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#8E8EA2] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void loadData(search);
                  }}
                  placeholder="Search websites by customer, business, domain, or slug..."
                  className="w-full rounded-lg border border-[#2A2A38] bg-[#12121A] pl-9 pr-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadData(search)}
                className="rounded-lg border border-[#2A2A38] bg-[#161622] px-3.5 py-2 text-xs text-white hover:border-[#D4AF37]/50"
              >
                Search Websites
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E1E2B] text-[11px] uppercase tracking-wider text-[#8E8EA2]">
                    <th className="py-2.5 pr-3">Website &amp; Customer</th>
                    <th className="py-2.5 pr-3">Template &amp; Status</th>
                    <th className="py-2.5 pr-3">Domain &amp; DNS</th>
                    <th className="py-2.5 pr-3">Hosting &amp; Provider</th>
                    <th className="py-2.5 pr-3">Price / Margin / Payment</th>
                    <th className="py-2.5 pr-3">Customer Edit</th>
                    <th className="py-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.websites || []).map((w) => {
                    const isSel = selectedWebsiteId === w.websiteId;
                    const primaryDom = w.domains[0];
                    const latestHost = w.hostingGrants[0];
                    return (
                      <tr
                        key={w.websiteId}
                        onClick={() => setSelectedWebsiteId(w.websiteId)}
                        className={`cursor-pointer border-b border-[#151521] transition ${
                          isSel ? 'bg-[#17140D]' : 'hover:bg-[#11111A]'
                        }`}
                      >
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-white">{w.businessName}</div>
                          <div className="text-[11px] text-[#8E8EA2]">/{w.publicSlug}</div>
                          <div className="text-[11px] text-[#D4AF37]">{w.customer?.email || w.ownerId}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="text-white">{w.templateId}</div>
                          <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] uppercase ${badge(w.status)}`}>
                            {w.status}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          {primaryDom ? (
                            <>
                              <div className="font-mono text-white">{primaryDom.domain_name}</div>
                              <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] uppercase ${badge(String(primaryDom.status))}`}>
                                {primaryDom.status} · SSL {primaryDom.ssl_status}
                              </span>
                            </>
                          ) : (
                            <span className="text-[#78788E]">No domain assigned</span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          {latestHost ? (
                            <>
                              <div className="text-white">{latestHost.hosting_plan_code}</div>
                              <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] uppercase ${badge(String(latestHost.status))}`}>
                                {latestHost.status} · {latestHost.provider_confirmed ? 'Confirmed' : 'Pending'}
                              </span>
                            </>
                          ) : (
                            <span className="text-[#78788E]">No hosting allocated</span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          {w.deal ? (
                            <>
                              <div className="font-semibold text-white">
                                ₹{Number(w.deal.selling_price_inr || 0).toLocaleString('en-IN')}{' '}
                                <span className="text-[10px] text-[#8E8EA2]">({w.deal.billing_cycle})</span>
                              </div>
                              <div className="text-[10px] text-emerald-300">
                                Margin: ₹{Number(w.deal.estimated_margin_inr || 0).toLocaleString('en-IN')}
                              </div>
                              <span className={`mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[10px] uppercase ${badge(String(w.deal.payment_status))}`}>
                                {w.deal.payment_status}
                              </span>
                            </>
                          ) : (
                            <span className="text-[#78788E]">Not configured</span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[10px] ${
                              w.deal?.customerEditAccess !== false
                                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {w.deal?.customerEditAccess !== false ? 'Edit Enabled' : 'Suspended'}
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => void handleOpenInBuilder(w.tenantRowId)}
                              className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-2.5 py-1 text-[11px] font-bold text-[#08080A] hover:brightness-110"
                            >
                              <Edit3 className="w-3 h-3" /> Edit in Builder
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTogglePublish(w)}
                              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold disabled:opacity-50 ${
                                w.status === 'published'
                                  ? 'border-amber-500/40 text-amber-200 hover:bg-amber-500/10'
                                  : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10'
                              }`}
                            >
                              {w.status === 'published' ? 'Unpublish' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenStorefront(w.publicSlug)}
                              className="inline-flex items-center gap-1 rounded border border-[#2B2B3C] px-2 py-1 text-[11px] text-white hover:border-[#D4AF37]/50"
                            >
                              <ExternalLink className="w-3 h-3" /> Preview
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Selected Website Inspector: Domain + Hosting + Selling Pricing + Access Controls */}
          {selectedWebsite && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* PANEL A: DOMAIN AVAILABILITY & REGISTRATION / ASSIGNMENT */}
              <section className="rounded-2xl border border-[#222230] bg-[#0B0B11] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#D4AF37]" /> Domain Management — {selectedWebsite.businessName}
                  </h3>
                  <span className="text-[10px] text-[#9E9EB2]">
                    {data?.providers.resellerClub.configured ? 'ResellerClub Ready' : 'Registrar Creds Missing'}
                  </span>
                </div>

                {/* Live Availability Lookup */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={domainQuery}
                    onChange={(e) => setDomainQuery(e.target.value)}
                    placeholder="Check domain availability (e.g. royaljewels)"
                    className="flex-1 rounded border border-[#2A2A38] bg-[#12121A] px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={busy || domainQuery.trim().length < 2}
                    onClick={() => void handleCheckDomain()}
                    className="rounded bg-[#1E1E2C] border border-[#D4AF37]/40 px-3 py-2 text-xs font-semibold text-[#F5E2AC] hover:bg-[#D4AF37]/10 disabled:opacity-50"
                  >
                    Check Availability
                  </button>
                </div>

                {domainCheckResults.length > 0 && (
                  <div className="rounded-lg border border-[#1E1E2B] bg-[#101018] p-3 space-y-1.5 text-xs">
                    {domainCheckResults.map((r) => (
                      <div key={r.domain} className="flex items-center justify-between gap-2 border-b border-[#191926] pb-1.5 last:border-0">
                        <div>
                          <span className="font-mono text-white">{r.domain}</span>
                          <span className="ml-2 text-[10px] text-[#8E8EA2]">
                            Reg: ₹{r.suggestedCustomerInitialInr || 0} · Renew: ₹{r.suggestedCustomerRenewalInr || 0}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] ${badge(String(r.availabilityStatus))}`}>
                            {r.availabilityStatus}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDomainNameInput(String(r.domain));
                              setDomainInitialChargeInr(String(r.suggestedCustomerInitialInr || 999));
                              setDomainRenewalChargeInr(String(r.suggestedCustomerRenewalInr || 1199));
                            }}
                            className="text-[11px] text-[#D4AF37] underline"
                          >
                            Use
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Register or Assign Form */}
                <div className="rounded-xl border border-[#1E1E2B] bg-[#101018] p-4 space-y-3 text-xs">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDomainMode('assign_existing')}
                      className={`flex-1 rounded py-1.5 font-semibold border ${
                        domainMode === 'assign_existing'
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5E2AC]'
                          : 'border-[#262636] text-[#9E9EB2]'
                      }`}
                    >
                      Assign Customer-Owned Domain
                    </button>
                    <button
                      type="button"
                      onClick={() => setDomainMode('register_new')}
                      className={`flex-1 rounded py-1.5 font-semibold border ${
                        domainMode === 'register_new'
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5E2AC]'
                          : 'border-[#262636] text-[#9E9EB2]'
                      }`}
                    >
                      Register New via ResellerClub
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={domainNameInput}
                      onChange={(e) => setDomainNameInput(e.target.value)}
                      placeholder="Domain (e.g. clientbrand.in)"
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={registrarNameInput}
                      onChange={(e) => setRegistrarNameInput(e.target.value)}
                      placeholder="Registrar"
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={registrantFullName}
                      onChange={(e) => setRegistrantFullName(e.target.value)}
                      placeholder="Customer Legal Name (Owner)"
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    />
                    <input
                      type="email"
                      value={registrantEmail}
                      onChange={(e) => setRegistrantEmail(e.target.value)}
                      placeholder="Customer Registrant Email"
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={registrantPhone}
                      onChange={(e) => setRegistrantPhone(e.target.value)}
                      placeholder="Phone"
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Registration Fee (₹)</span>
                      <input
                        type="number"
                        value={domainInitialChargeInr}
                        onChange={(e) => setDomainInitialChargeInr(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Renewal Fee (₹)</span>
                      <input
                        type="number"
                        value={domainRenewalChargeInr}
                        onChange={(e) => setDomainRenewalChargeInr(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Expiry Date</span>
                      <input
                        type="date"
                        value={domainExpiryDate}
                        onChange={(e) => setDomainExpiryDate(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !domainNameInput.trim()}
                    onClick={() =>
                      void runPost({
                        action: 'register_or_assign_domain',
                        websiteId: selectedWebsite.websiteId,
                        mode: domainMode,
                        domainName: domainNameInput.trim(),
                        registrarName: registrarNameInput,
                        registrantFullName,
                        registrantEmail,
                        registrantPhone,
                        initialChargeInr: Number(domainInitialChargeInr || 0),
                        renewalChargeInr: Number(domainRenewalChargeInr || 0),
                        expiryDate: domainExpiryDate || undefined,
                      })
                    }
                    className="w-full rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-[#08080A] hover:brightness-110 disabled:opacity-50"
                  >
                    {domainMode === 'register_new'
                      ? 'Register Domain via Provider (Confirmed Only)'
                      : 'Assign Domain to Customer Website'}
                  </button>
                </div>

                {/* Hosting Management Card */}
                <div className="rounded-xl border border-[#1E1E2B] bg-[#101018] p-4 space-y-3 text-xs">
                  <h4 className="font-bold text-white flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-[#D4AF37]" /> Hosting Provisioning &amp; Lifecycle
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Hosting plan"
                      value={hostingPlanCode}
                      onChange={(e) => setHostingPlanCode(e.target.value)}
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    >
                      {(data?.hostingCatalog || []).map((hp) => (
                        <option key={hp.plan_code} value={hp.plan_code}>
                          {hp.name} ({hp.storage_gb}GB / {hp.bandwidth_gb}GB)
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Hosting grant mode"
                      value={hostingGrantMode}
                      onChange={(e) => {
                        const val = e.target.value as any;
                        setHostingGrantMode(val);
                        if (val !== 'paid') setHostingAutoRenewConsent(false);
                      }}
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-2 text-white"
                    >
                      <option value="free">Free Hosting</option>
                      <option value="manual">Manual Grant</option>
                      <option value="paid">Paid Hosting</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-3 items-center">
                    <input
                      type="date"
                      value={hostingExpiryDate}
                      onChange={(e) => setHostingExpiryDate(e.target.value)}
                      className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-1.5 text-white"
                    />
                    <label className="inline-flex items-center gap-1.5 text-[#D5D5E2]">
                      <input
                        type="checkbox"
                        checked={attemptLiveHostingProvision}
                        onChange={(e) => setAttemptLiveHostingProvision(e.target.checked)}
                      />
                      Call live provider API (fails closed if unconfigured)
                    </label>
                    {hostingGrantMode === 'paid' && (
                      <label className="inline-flex items-center gap-1.5 text-amber-200">
                        <input
                          type="checkbox"
                          checked={hostingAutoRenewConsent}
                          onChange={(e) => setHostingAutoRenewConsent(e.target.checked)}
                        />
                        Auto-renew consent
                      </label>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runPost({
                        action: 'provision_hosting',
                        websiteId: selectedWebsite.websiteId,
                        hostingPlanCode,
                        grantMode: hostingGrantMode,
                        domainName: selectedWebsite.domains[0]?.domain_name || '',
                        expiryDate: hostingExpiryDate || undefined,
                        attemptLiveProvision: attemptLiveHostingProvision,
                        autoRenewConsent: hostingGrantMode === 'paid' && hostingAutoRenewConsent,
                      })
                    }
                    className="w-full rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-4 py-2 font-bold text-[#F5E2AC] hover:bg-[#D4AF37]/25 disabled:opacity-50"
                  >
                    Provision / Allocate Hosting Plan
                  </button>

                  {selectedWebsite.hostingGrants.map((hg) => (
                    <div key={hg.id} className="rounded border border-[#242433] bg-[#0B0B11] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{hg.plan_name || hg.hosting_plan_code}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase ${badge(String(hg.status))}`}>
                          {hg.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9E9EB2]">
                        {hg.storage_limit_gb} GB SSD · {hg.bandwidth_limit_gb} GB BW · Backups: {hg.backup_enabled ? 'Included' : 'Off'} · Expiry: {hg.expiry_date || 'N/A'}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label="Upgrade or downgrade target"
                          value={upgradeHostingPlan}
                          onChange={(e) => setUpgradeHostingPlan(e.target.value)}
                          className="rounded border border-[#2A2A38] bg-[#12121A] px-2 py-0.5 text-[11px] text-white"
                        >
                          {(data?.hostingCatalog || []).map((hp) => (
                            <option key={hp.plan_code} value={hp.plan_code}>{hp.plan_code}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runPatch(
                              { action: 'hosting_lifecycle', hostingGrantId: hg.id, operation: 'upgrade', newPlanCode: upgradeHostingPlan },
                              'Hosting plan updated.'
                            )
                          }
                          className="rounded border border-[#2B2B3C] px-2 py-0.5 text-[11px] text-white"
                        >
                          Upgrade/Downgrade
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runPatch(
                              { action: 'hosting_lifecycle', hostingGrantId: hg.id, operation: hg.status === 'revoked' ? 'resume' : 'suspend' },
                              hg.status === 'revoked' ? 'Hosting resumed.' : 'Hosting suspended.'
                            )
                          }
                          className="rounded border border-amber-500/40 px-2 py-0.5 text-[11px] text-amber-200"
                        >
                          {hg.status === 'revoked' ? 'Resume' : 'Suspend'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* PANEL B: RESALE PRICING, MARGIN, INVOICING & CUSTOMER ACCESS */}
              <section className="rounded-2xl border border-[#222230] bg-[#0B0B11] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#D4AF37]" /> Resale Pricing, Cost Margin &amp; Customer Access
                  </h3>
                  {selectedWebsite.deal?.deal_number && (
                    <span className="font-mono text-[10px] text-[#8E8EA2]">{selectedWebsite.deal.deal_number}</span>
                  )}
                </div>

                <div className="rounded-xl border border-[#1E1E2B] bg-[#101018] p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Package Label</span>
                      <input
                        type="text"
                        value={packageName}
                        onChange={(e) => setPackageName(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-1.5 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Billing Cycle</span>
                      <select
                        value={billingCycle}
                        onChange={(e) => setBillingCycle(e.target.value as any)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-1.5 text-white"
                      >
                        <option value="one_time">One-Time</option>
                        <option value="monthly">Monthly</option>
                        <option value="yearly">Yearly</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[
                      ['Base Package (₹)', basePackageInr, setBasePackageInr],
                      ['Design (₹)', designChargeInr, setDesignChargeInr],
                      ['Development (₹)', developmentChargeInr, setDevelopmentChargeInr],
                      ['Domain Charge (₹)', domainChargeInr, setDomainChargeInr],
                      ['Hosting Charge (₹)', hostingChargeInr, setHostingChargeInr],
                      ['Maintenance (₹)', maintenanceChargeInr, setMaintenanceChargeInr],
                      ['Discount (₹)', discountInr, setDiscountInr],
                      ['Actual Domain Cost (₹)', actualDomainCostInr, setActualDomainCostInr],
                      ['Actual Hosting Cost (₹)', actualHostingCostInr, setActualHostingCostInr],
                    ].map(([label, val, setter]) => (
                      <label key={String(label)} className="space-y-1">
                        <span className="text-[10px] text-[#9E9EB2]">{String(label)}</span>
                        <input
                          type="number"
                          min={0}
                          value={String(val)}
                          onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                          className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Custom Add-ons */}
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newAddonName}
                        onChange={(e) => setNewAddonName(e.target.value)}
                        placeholder="Optional Add-on (e.g. Custom Logo)"
                        className="flex-1 rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                      />
                      <input
                        type="number"
                        value={newAddonPrice}
                        onChange={(e) => setNewAddonPrice(e.target.value)}
                        placeholder="₹ Price"
                        className="w-24 rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newAddonName.trim()) return;
                          setAddons((prev) => [
                            ...prev,
                            { name: newAddonName.trim(), amountInr: Math.max(0, Number(newAddonPrice || 0)) },
                          ]);
                          setNewAddonName('');
                          setNewAddonPrice('');
                        }}
                        className="rounded border border-[#2A2A38] bg-[#161624] px-2.5 py-1.5 text-white"
                      >
                        + Add
                      </button>
                    </div>
                    {addons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {addons.map((a, idx) => (
                          <span key={`${a.name}-${idx}`} className="inline-flex items-center gap-1 rounded bg-[#1A1A28] px-2 py-0.5 text-[11px] text-[#E5E5F0]">
                            {a.name}: ₹{a.amountInr}
                            <button
                              type="button"
                              onClick={() => setAddons((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-300 ml-1"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Live Margin Summary */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#D4AF37]/30 bg-[#17140D] p-3">
                    <div>
                      <p className="text-[10px] text-[#9E9EB2]">Total Selling Price</p>
                      <p className="text-base font-bold text-[#ECC86A]">₹{pricingPreview.selling.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#9E9EB2]">Actual Provider Cost</p>
                      <p className="text-base font-bold text-white">₹{pricingPreview.totalCost.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#9E9EB2]">Estimated Margin</p>
                      <p className={`text-base font-bold ${pricingPreview.margin >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                        ₹{pricingPreview.margin.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Payment Mode</span>
                      <select
                        value={paymentMode}
                        onChange={(e) => {
                          const next = e.target.value as any;
                          setPaymentMode(next);
                          if (next !== 'razorpay') setAutoRenewConsent(false);
                        }}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                      >
                        <option value="razorpay">Razorpay Checkout</option>
                        <option value="complimentary">Complimentary (₹0)</option>
                        <option value="manual_external">Manual External Receipt</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Renewal Date</span>
                      <input
                        type="date"
                        value={renewalDate}
                        onChange={(e) => setRenewalDate(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9E9EB2]">Expiry Date</span>
                      <input
                        type="date"
                        value={expiryDate}
                        onChange={(e) => setExpiryDate(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0B0B11] px-2 py-1.5 text-white"
                      />
                    </label>
                  </div>

                  {paymentMode === 'razorpay' && billingCycle !== 'one_time' && (
                    <label className="flex items-center gap-2 text-amber-200">
                      <input
                        type="checkbox"
                        checked={autoRenewConsent}
                        onChange={(e) => setAutoRenewConsent(e.target.checked)}
                      />
                      Explicit customer consent recorded for recurring auto-renewal
                    </label>
                  )}

                  {paymentMode === 'manual_external' && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={externalReceiptRef}
                        onChange={(e) => setExternalReceiptRef(e.target.value)}
                        placeholder="Verified Bank/UPI Receipt Ref"
                        className="rounded border border-[#2A2A38] bg-[#0B0B11] px-2.5 py-1.5 text-white"
                      />
                      <label className="flex items-center gap-2 text-emerald-200">
                        <input
                          type="checkbox"
                          checked={manualPaidConfirmed}
                          onChange={(e) => setManualPaidConfirmed(e.target.checked)}
                        />
                        Paid confirmed &amp; issue invoice
                      </label>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runPost({
                        action: 'save_resale_pricing',
                        websiteId: selectedWebsite.websiteId,
                        packageName,
                        billingCycle,
                        basePackageInr: Number(basePackageInr || 0),
                        designChargeInr: Number(designChargeInr || 0),
                        developmentChargeInr: Number(developmentChargeInr || 0),
                        domainChargeInr: Number(domainChargeInr || 0),
                        hostingChargeInr: Number(hostingChargeInr || 0),
                        maintenanceChargeInr: Number(maintenanceChargeInr || 0),
                        addons,
                        discountInr: Number(discountInr || 0),
                        actualDomainCostInr: Number(actualDomainCostInr || 0),
                        actualHostingCostInr: Number(actualHostingCostInr || 0),
                        paymentMode,
                        autoRenewConsent: paymentMode === 'razorpay' && billingCycle !== 'one_time' && autoRenewConsent,
                        renewalDate: renewalDate || undefined,
                        expiryDate: expiryDate || undefined,
                        manualPaidConfirmed,
                        externalReceiptRef,
                        notes: dealNotes,
                      })
                    }
                    className="w-full rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-[#08080A] hover:brightness-110 disabled:opacity-60"
                  >
                    Save Selling Price &amp; Billing Rules
                  </button>
                </div>

                {/* Access, Suspend/Restore & Invoices */}
                <div className="rounded-xl border border-[#1E1E2B] bg-[#101018] p-4 space-y-3 text-xs">
                  <h4 className="font-bold text-white flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#D4AF37]" /> Customer Website Access &amp; Governance
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runPost({
                          action: 'invite_grant_customer_access',
                          websiteId: selectedWebsite.websiteId,
                          customerId: selectedWebsite.customer?.id,
                          customerEditAccess: true,
                          customerPublishPermission: true,
                        })
                      }
                      className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Grant / Refresh Customer Full Edit Access
                    </button>
                    {selectedWebsite.deal && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runPatch(
                              {
                                action: 'deal_lifecycle',
                                dealId: selectedWebsite.deal!.id,
                                operation: selectedWebsite.deal!.deal_status === 'suspended' ? 'restore' : 'suspend',
                                reason: 'Owner dashboard lifecycle action',
                              },
                              selectedWebsite.deal!.deal_status === 'suspended' ? 'Website & access restored.' : 'Website & editing suspended.'
                            )
                          }
                          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-semibold text-amber-200"
                        >
                          {selectedWebsite.deal.deal_status === 'suspended' ? 'Restore Access' : 'Suspend Website'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runPatch(
                              {
                                action: 'deal_lifecycle',
                                dealId: selectedWebsite.deal!.id,
                                operation: 'revoke',
                                reason: 'Owner revoked entitlement',
                              },
                              'Customer entitlement revoked.'
                            )
                          }
                          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-semibold text-rose-200"
                        >
                          Revoke Access
                        </button>
                      </>
                    )}
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-[#9E9EB2] mb-1">
                      Genuine Invoices ({selectedWebsite.invoices.length})
                    </p>
                    {selectedWebsite.invoices.length === 0 ? (
                      <p className="text-[11px] text-[#76768A]">
                        No invoice issued yet. Invoices appear only after verified Razorpay or confirmed external payment.
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {selectedWebsite.invoices.map((inv) => (
                          <div key={inv.id} className="flex items-center justify-between rounded border border-[#222230] bg-[#0B0B11] px-2.5 py-1.5">
                            <span className="font-mono text-white">{inv.invoice_number}</span>
                            <span className="text-emerald-300 font-semibold">₹{Number(inv.total_inr || 0).toLocaleString('en-IN')} ({inv.payment_method})</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AUDIT TRAIL */}
      {modeTab === 'audit' && (
        <section className="rounded-2xl border border-[#222230] bg-[#0B0B11] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37]" /> Platform Owner &amp; Reseller Audit Trail
          </h3>
          <div className="space-y-2 max-h-[520px] overflow-y-auto text-xs">
            {(data?.auditLogs || []).map((log) => (
              <div key={log.id} className="rounded-lg border border-[#1E1E2B] bg-[#101018] px-3 py-2 flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-emerald-300 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> {log.action}
                  </span>
                  <span className="ml-2 text-[#9E9EB2]">
                    {log.entity_type}#{log.entity_id}
                  </span>
                </div>
                <span className="text-[11px] text-[#7E7E94]">{log.created_at}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
