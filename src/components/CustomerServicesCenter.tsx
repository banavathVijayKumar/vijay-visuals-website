// ============================================================================
// VIJAY VISUALS — CUSTOMER "MY SERVICES" + MOBILE-FIRST LAUNCH WIZARD
// Android-friendly mobile-first UI with Telugu & English labels:
//   - Launch Flow (Website Package -> Templates -> Domain -> Hosting -> Price)
//   - Buy Domain & Domain Search
//   - Buy Hosting (only real active plans shown as purchasable; honest comparison)
//   - My Domains, My Hosting, My Website, Renew Services, Payment History
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Globe,
  HardDrive,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatInr } from '../lib/customerPricing';
import {
  buildClearCustomerPriceSummary,
  RESELLER_UI_LABELS,
  type UiLang,
} from '../lib/resellerCatalog';
import { TEMPLATES_DATA } from '../lib/templatesData';
import type { TenantRecord } from '../types/platform';

interface CatalogPayload {
  ok: boolean;
  gstConfig: { registrationStatus: 'NOT_REGISTERED' | 'REGISTERED'; taxRatePercent: number };
  paymentPolicy: {
    gateway: string;
    previewTestHost: boolean;
    razorpayMode: string;
    razorpayConfigured: boolean;
    refundPolicyApproved: boolean;
    onlineCheckoutAllowed: boolean;
    message: string;
  };
  resellerClubStatus: {
    configured: boolean;
    environment: string;
    liveAuthorized: boolean;
    message: string;
  };
  websitePackages: Array<{
    code: string;
    name: string;
    basePriceInr: number;
    maxWebsites: number;
    maxCustomDomains: number;
    maxProducts: number;
    features: string[];
  }>;
  domainExtensions: Array<{
    extension: string;
    displayName: string;
    initialPriceInr: number;
    renewalPriceInr: number;
    purchasable: boolean;
    registrarConfigured: boolean;
    mandatoryThirdPartyNote: string;
  }>;
  hostingPlans: Array<{
    planCode: string;
    providerKey: string;
    name: string;
    billingCycle: 'monthly' | 'yearly';
    storageGb: number;
    bandwidthGb: number;
    emailAccountsLimit: number;
    databasesLimit: number;
    sslIncluded: boolean;
    backupFrequency: string;
    uptimeSlaNote: string;
    suitableFor: string[];
    exclusions: string[];
    initialPriceInr: number;
    renewalPriceInr: number;
    isSharedIncludedTier: boolean;
    purchasable: boolean;
  }>;
  pendingHostingPlans: Array<{
    planCode: string;
    name: string;
    storageGb: number;
    bandwidthGb: number;
    initialPriceInr: number;
    renewalPriceInr: number;
    providerConfigured: boolean;
  }>;
}

interface CustomerServicesPayload {
  ok: boolean;
  myWebsites: Array<{
    tenantId: number;
    websiteId: string;
    slug: string;
    businessName: string;
    websiteStatus: string;
    packageCode: string;
    templateId: string;
    templateName: string;
    connectedDomain: string | null;
    domainStatus: string;
    hostingStatus: string;
    managementUrl: string;
  }>;
  myDomains: Array<{
    id: number;
    domainName: string;
    registrantName: string;
    registrantEmail: string;
    registrationDate: string | null;
    expiryDate: string | null;
    renewalDate: string | null;
    renewalPriceInr: number;
    autoRenew: boolean;
    nameservers: string[];
    transferStatus: string;
    status: string;
    dnsStatus: string;
    sslStatus: string;
    registrarName: string;
  }>;
  myHosting: Array<{
    id: number;
    domain_name: string;
    plan_code: string;
    provider_key: string;
    status: string;
    ssl_status: string;
    backup_status: string;
    storage_used_mb: number;
    bandwidth_used_gb: number;
    expiry_date: string | null;
    renewal_price_inr: number;
    auto_renew: number;
    control_panel_url: string;
  }>;
  paymentHistory: Array<{
    id: number;
    order_type: string;
    domain_name: string;
    hosting_plan_code: string;
    website_plan_code: string;
    total_payable_inr: number;
    payment_status: string;
    service_status: string;
    provider_confirmed: number;
    created_at: string;
  }>;
}

type SectionKey =
  | 'launch_flow'
  | 'buy_domain'
  | 'buy_hosting'
  | 'my_domains'
  | 'my_hosting'
  | 'my_website'
  | 'renew_services'
  | 'payment_history';

export const CustomerServicesCenter: React.FC<{
  ownedTenants: TenantRecord[];
  onOpenBuilder?: () => void;
  onOpenDomainCenter?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ onOpenBuilder, onOpenDomainCenter, onNotify }) => {
  const [lang, setLang] = useState<UiLang>('en');
  const labels = RESELLER_UI_LABELS[lang];
  const [section, setSection] = useState<SectionKey>('my_domains');
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [services, setServices] = useState<CustomerServicesPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // Domain search state
  const [domainQuery, setDomainQuery] = useState('');
  const [checkingDomain, setCheckingDomain] = useState(false);
  const [domainResults, setDomainResults] = useState<
    Array<{
      domain: string;
      extension: string;
      availabilityStatus: string;
      initialPriceInr: number;
      finalPayableFirstYearInr: number;
      renewalPriceInr: number;
      reason?: string;
    }>
  >([]);

  // Combined Wizard selections
  const [selectedPkgCode, setSelectedPkgCode] = useState('business-website');
  const [selectedTemplateId, setSelectedTemplateId] = useState(TEMPLATES_DATA[0]?.id || 'fashion-boutique');
  const [selectedDomain, setSelectedDomain] = useState<{
    domainName: string;
    extension: string;
    initialPriceInr: number;
    renewalPriceInr: number;
  } | null>(null);
  const [selectedHostingCode, setSelectedHostingCode] = useState('host-cf-edge-shared');

  // Verified registrant profile inputs (customer owns domain)
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regCity, setRegCity] = useState('');
  const [regState, setRegState] = useState('');
  const [regZip, setRegZip] = useState('');
  const [ownershipAccepted, setOwnershipAccepted] = useState(false);
  const [autoRenewConsentText, setAutoRenewConsentText] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, svcRes] = await Promise.all([
        apiFetch<CatalogPayload>('/api/reseller/catalog'),
        apiFetch<CustomerServicesPayload>('/api/customer/services').catch(() => null),
      ]);
      setCatalog(catRes);
      if (svcRes) setServices(svcRes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load My Services.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleDomainSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainQuery.trim()) return;
    setCheckingDomain(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        results: Array<{
          domain: string;
          extension: string;
          availabilityStatus: string;
          initialPriceInr: number;
          finalPayableFirstYearInr: number;
          renewalPriceInr: number;
          reason?: string;
        }>;
      }>('/api/reseller/domains/check', {
        method: 'POST',
        body: JSON.stringify({ query: domainQuery }),
      });
      setDomainResults(res.results || []);
      onNotify(res.message, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Domain search failed.', 'error');
    } finally {
      setCheckingDomain(false);
    }
  };

  const handleDisableAutoRenew = async (type: 'domain' | 'hosting', id: number) => {
    try {
      await apiFetch('/api/customer/services/manage', {
        method: 'POST',
        body: JSON.stringify({
          action: type === 'domain' ? 'toggle_domain_auto_renew' : 'toggle_hosting_auto_renew',
          ...(type === 'domain' ? { domainId: id } : { hostingId: id }),
          autoRenew: false,
        }),
      });
      onNotify('Auto-renew disabled.', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update auto-renew.', 'error');
    }
  };

  const priceSummary = useMemo(() => {
    if (!catalog) return null;
    const pkg = catalog.websitePackages.find((p) => p.code === selectedPkgCode) || null;
    const host = catalog.hostingPlans.find((h) => h.planCode === selectedHostingCode) || null;
    return buildClearCustomerPriceSummary({
      websitePackage: pkg
        ? { code: pkg.code, name: pkg.name, priceInr: pkg.basePriceInr }
        : null,
      domain: selectedDomain
        ? {
            domainName: selectedDomain.domainName,
            extension: selectedDomain.extension,
            initialPriceInr: selectedDomain.initialPriceInr,
            renewalPriceInr: selectedDomain.renewalPriceInr,
            years: 1,
          }
        : null,
      hosting: host
        ? {
            planCode: host.planCode,
            name: host.name,
            billingCycle: host.billingCycle,
            initialPriceInr: host.initialPriceInr,
            renewalPriceInr: host.renewalPriceInr,
            isSharedIncludedTier: host.isSharedIncludedTier,
          }
        : null,
      gstStatus: catalog.gstConfig.registrationStatus,
      gstPercent: catalog.gstConfig.taxRatePercent,
    });
  }, [catalog, selectedPkgCode, selectedDomain, selectedHostingCode]);

  const navItems: Array<{ key: SectionKey; label: string }> = [
    { key: 'my_domains', label: labels.myDomains },
    { key: 'my_hosting', label: labels.myHosting },
    { key: 'my_website', label: labels.myWebsite },
    { key: 'buy_domain', label: labels.buyDomain },
    { key: 'buy_hosting', label: labels.buyHosting },
    { key: 'launch_flow', label: labels.combinedWizardTitle },
    { key: 'renew_services', label: labels.renewServices },
    { key: 'payment_history', label: labels.paymentHistory },
  ];

  return (
    <section className="rounded-2xl border border-[#242433] bg-[#0B0B11] p-4 sm:p-6 space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#D4AF37]">
            VIJAY VISUALS · {labels.myServices}
          </p>
          <h2 className="font-luxury text-lg sm:text-xl font-bold text-white">
            Domains, Hosting &amp; Website Launch Center
          </h2>
          <p className="text-[11px] text-[#9E9EB2]">
            {labels.registrantOwnershipNotice}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
            className="rounded-lg border border-[#D4AF37]/40 px-3 py-2 text-[11px] font-semibold text-[#ECC86A]"
          >
            {lang === 'en' ? 'తెలుగు' : 'English'}
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="rounded-lg border border-[#2A2A3A] p-2 text-[#9E9EB2] hover:text-white"
            aria-label="Refresh My Services"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Honest Gateway & Registrar Status Banner */}
      {catalog && (!catalog.paymentPolicy.onlineCheckoutAllowed || !catalog.resellerClubStatus.configured) && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 text-[11px] text-amber-200 flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">{labels.providerPendingNotice}</p>
            <p className="text-amber-200/80">
              Payment Gateway: {catalog.paymentPolicy.gateway} ({catalog.paymentPolicy.message}) · ResellerClub: {catalog.resellerClubStatus.message}
            </p>
          </div>
        </div>
      )}

      {/* Mobile-First Touch Navigation */}
      <nav className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setSection(item.key)}
            className={`shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
              section === item.key
                ? 'bg-gold-gradient text-[#08080A]'
                : 'border border-[#242433] bg-[#12121B] text-[#C5C5D6] hover:border-[#D4AF37]/40'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* MY DOMAINS */}
      {section === 'my_domains' && (
        <div className="space-y-3">
          {(services?.myDomains || []).length === 0 ? (
            <div className="rounded-xl border border-[#20202D] bg-[#101018] p-5 space-y-2">
              <p className="font-semibold text-white">No domains linked to your account yet.</p>
              <p className="text-[#9E9EB2]">
                Search available extensions under "{labels.buyDomain}" or connect your existing domain for free DNS verification.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSection('buy_domain')}
                  className="rounded-lg bg-gold-gradient px-3.5 py-2 font-semibold text-[#08080A]"
                >
                  {labels.buyDomain}
                </button>
                {onOpenDomainCenter && (
                  <button
                    type="button"
                    onClick={onOpenDomainCenter}
                    className="rounded-lg border border-[#2A2A3A] px-3.5 py-2 text-white"
                  >
                    Manage Existing Domain DNS
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {services?.myDomains.map((dom) => (
                <div key={dom.id} className="rounded-xl border border-[#242433] bg-[#101018] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-white flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-[#D4AF37]" />
                      {dom.domainName}
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
                      {dom.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[#9E9EB2]">
                    <span>Registrant: <strong className="text-white">{dom.registrantName || 'Customer'}</strong></span>
                    <span>Registrar: <strong className="text-white">{dom.registrarName || 'External'}</strong></span>
                    <span>Expiry: <strong className="text-white">{dom.expiryDate || 'Not set'}</strong></span>
                    <span>Renewal Price: <strong className="text-[#ECC86A]">{dom.renewalPriceInr ? formatInr(dom.renewalPriceInr) : 'At Registrar'}</strong></span>
                    <span>SSL: <strong className="text-white">{dom.sslStatus}</strong></span>
                    <span>Auto-Renew: <strong className="text-white">{dom.autoRenew ? 'ON (Consented)' : 'OFF'}</strong></span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {onOpenDomainCenter && (
                      <button
                        type="button"
                        onClick={onOpenDomainCenter}
                        className="rounded border border-[#D4AF37]/40 px-2.5 py-1.5 text-[11px] text-[#ECC86A]"
                      >
                        DNS &amp; Nameservers
                      </button>
                    )}
                    {dom.autoRenew && (
                      <button
                        type="button"
                        onClick={() => void handleDisableAutoRenew('domain', dom.id)}
                        className="rounded border border-rose-400/40 px-2.5 py-1.5 text-[11px] text-rose-200"
                      >
                        Disable Auto-Renew
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY HOSTING */}
      {section === 'my_hosting' && (
        <div className="space-y-3">
          {(services?.myHosting || []).length === 0 ? (
            <div className="rounded-xl border border-[#20202D] bg-[#101018] p-5 space-y-2">
              <p className="font-semibold text-white">No dedicated hosting account active yet.</p>
              <p className="text-[#9E9EB2]">
                Static Vijay Visuals websites can run on shared Cloudflare Pages edge infrastructure; dynamic PHP/WordPress/email sites require dedicated reseller hosting once activated.
              </p>
              <button
                type="button"
                onClick={() => setSection('buy_hosting')}
                className="rounded-lg bg-gold-gradient px-3.5 py-2 font-semibold text-[#08080A]"
              >
                {labels.buyHosting}
              </button>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {services?.myHosting.map((h) => (
                <div key={h.id} className="rounded-xl border border-[#242433] bg-[#101018] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <Server className="w-4 h-4 text-[#D4AF37]" />
                      {h.plan_code}
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
                      {h.status}
                    </span>
                  </div>
                  <p className="text-[#9E9EB2]">Domain: {h.domain_name || 'Pending'} · Provider: {h.provider_key}</p>
                  <p className="text-[#9E9EB2]">
                    SSL: {h.ssl_status} · Backups: {h.backup_status} · Expiry: {h.expiry_date || '—'} · Renewal: {formatInr(h.renewal_price_inr)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY WEBSITE */}
      {section === 'my_website' && (
        <div className="space-y-3">
          {(services?.myWebsites || []).length === 0 ? (
            <div className="rounded-xl border border-[#20202D] bg-[#101018] p-5 space-y-2">
              <p className="font-semibold text-white">You have not created a business website yet.</p>
              {onOpenBuilder && (
                <button
                  type="button"
                  onClick={onOpenBuilder}
                  className="rounded-lg bg-gold-gradient px-3.5 py-2 font-semibold text-[#08080A]"
                >
                  Open Website Builder
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {services?.myWebsites.map((w) => (
                <div key={w.websiteId} className="rounded-xl border border-[#242433] bg-[#101018] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{w.businessName}</span>
                    <span className="rounded-full bg-[#D4AF37]/20 px-2 py-0.5 text-[10px] text-[#ECC86A]">
                      {w.websiteStatus}
                    </span>
                  </div>
                  <p className="text-[#9E9EB2]">Package: {w.packageCode} · Template: {w.templateName}</p>
                  <p className="text-[#9E9EB2]">Connected Domain: {w.connectedDomain || `/site/${w.slug}`} · Hosting: {w.hostingStatus}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BUY DOMAIN */}
      {section === 'buy_domain' && (
        <div className="space-y-4">
          <form onSubmit={handleDomainSearch} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={domainQuery}
              onChange={(e) => setDomainQuery(e.target.value)}
              placeholder={labels.searchDomainPlaceholder}
              className="flex-1 rounded-lg border border-[#2A2A3A] bg-[#101018] px-3 py-3 text-white text-sm"
            />
            <button
              type="submit"
              disabled={checkingDomain}
              className="rounded-lg bg-gold-gradient px-5 py-3 font-bold text-[#08080A] flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" />
              {checkingDomain ? 'Checking...' : labels.checkAvailabilityBtn}
            </button>
          </form>

          {domainResults.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {domainResults.map((item) => (
                <div key={item.domain} className="rounded-xl border border-[#242433] bg-[#101018] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-white text-sm">{item.domain}</p>
                    <p className="text-[11px] text-[#9E9EB2]">
                      Status: <strong>{item.availabilityStatus}</strong> · First Year: {formatInr(item.finalPayableFirstYearInr)} · Renewal: {formatInr(item.renewalPriceInr)}/yr
                    </p>
                    {item.reason && <p className="text-[10px] text-amber-300 mt-0.5">{item.reason}</p>}
                  </div>
                  <button
                    type="button"
                    disabled={item.availabilityStatus === 'registered'}
                    onClick={() => {
                      setSelectedDomain({
                        domainName: item.domain,
                        extension: item.extension,
                        initialPriceInr: item.initialPriceInr,
                        renewalPriceInr: item.renewalPriceInr,
                      });
                      setSection('launch_flow');
                    }}
                    className="rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-[11px] font-semibold text-[#ECC86A] disabled:opacity-40"
                  >
                    Select
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BUY HOSTING (Only active purchasable plans can be selected; inactive plans never purchasable) */}
      {section === 'buy_hosting' && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {(catalog?.hostingPlans || []).map((plan) => (
              <div key={plan.planCode} className="rounded-xl border border-[#242433] bg-[#101018] p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-bold text-white text-sm">{plan.name}</p>
                    <p className="text-[11px] text-[#8E8EA2]">
                      {plan.storageGb} GB Storage · {plan.bandwidthGb} GB Bandwidth · SSL Included
                    </p>
                  </div>
                  <span className="font-mono-tabular font-bold text-[#ECC86A]">
                    {plan.initialPriceInr === 0 ? 'Included' : `${formatInr(plan.initialPriceInr)}/${plan.billingCycle}`}
                  </span>
                </div>
                <ul className="space-y-1 text-[11px] text-[#C5C5D6]">
                  {plan.suitableFor.map((s) => (
                    <li key={s} className="flex gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />{s}</li>
                  ))}
                  {plan.exclusions.map((ex) => (
                    <li key={ex} className="flex gap-1.5 text-[#9E9EB2]"><AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />{ex}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHostingCode(plan.planCode);
                    setSection('launch_flow');
                  }}
                  className="w-full rounded-lg border border-[#D4AF37]/50 py-2 font-semibold text-[#ECC86A]"
                >
                  Choose Plan
                </button>
              </div>
            ))}
          </div>

          {(catalog?.pendingHostingPlans || []).length > 0 && (
            <div className="rounded-xl border border-[#20202E] bg-[#0D0D14] p-4 space-y-2">
              <p className="font-semibold text-[#C5C5D6] flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-amber-300" />
                External Reseller Hosting Plans (Credentials Pending — Not Yet Purchasable)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {catalog?.pendingHostingPlans.map((p) => (
                  <div key={p.planCode} className="rounded-lg border border-[#20202E] bg-[#101018] p-3 opacity-75">
                    <p className="font-semibold text-white">{p.name}</p>
                    <p className="text-[11px] text-[#8E8EA2]">
                      {p.storageGb} GB SSD · {p.bandwidthGb} GB Bandwidth · Initial: {formatInr(p.initialPriceInr)} · Renewal: {formatInr(p.renewalPriceInr)}/yr
                    </p>
                    <p className="text-[10px] text-amber-300 mt-1">Inactive until ResellerClub credentials are configured.</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* COMBINED 14-STEP LAUNCH FLOW */}
      {section === 'launch_flow' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#242433] bg-[#101018] p-4 space-y-3">
            <h3 className="font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
              {labels.combinedWizardTitle}
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">1. Website Package</span>
                <select
                  value={selectedPkgCode}
                  onChange={(e) => setSelectedPkgCode(e.target.value)}
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2.5 text-white"
                >
                  {(catalog?.websitePackages || []).map((pkg) => (
                    <option key={pkg.code} value={pkg.code}>
                      {pkg.name} ({formatInr(pkg.basePriceInr)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">2. Business Template</span>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2.5 text-white"
                >
                  {TEMPLATES_DATA.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tpl.category})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#9E9EB2]">3. Active Hosting Tier</span>
                <select
                  value={selectedHostingCode}
                  onChange={(e) => setSelectedHostingCode(e.target.value)}
                  className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-2.5 py-2.5 text-white"
                >
                  {(catalog?.hostingPlans || []).map((h) => (
                    <option key={h.planCode} value={h.planCode}>
                      {h.name} ({h.isSharedIncludedTier ? 'Included' : formatInr(h.initialPriceInr)})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Domain Registrant Details (Customer Ownership Guarantee) */}
          <div className="rounded-xl border border-[#242433] bg-[#101018] p-4 space-y-3">
            <h4 className="font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              Verified Domain Registrant Details (100% Customer Ownership)
            </h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <input placeholder="Registrant Full Name" value={regName} onChange={(e) => setRegName(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-3 py-2 text-white" />
              <input placeholder="Registrant Email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-3 py-2 text-white" />
              <input placeholder="Phone Number" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-3 py-2 text-white" />
              <input placeholder="Street Address" value={regAddress} onChange={(e) => setRegAddress(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-3 py-2 text-white" />
              <input placeholder="City" value={regCity} onChange={(e) => setRegCity(e.target.value)} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-3 py-2 text-white" />
              <input placeholder="State & PIN Code" value={`${regState} ${regZip}`.trim()} onChange={(e) => { setRegState(e.target.value); setRegZip(e.target.value); }} className="rounded border border-[#2A2A3A] bg-[#0B0B11] px-3 py-2 text-white" />
            </div>
            <label className="flex items-start gap-2 text-[11px] text-[#C5C5D6]">
              <input type="checkbox" checked={ownershipAccepted} onChange={(e) => setOwnershipAccepted(e.target.checked)} className="mt-0.5" />
              <span>{labels.registrantOwnershipNotice}</span>
            </label>
          </div>

          {/* ONE CLEAR CUSTOMER PRICE SUMMARY */}
          {priceSummary && (
            <div className="rounded-xl border border-[#D4AF37]/40 bg-[#14110A] p-4 space-y-2">
              <h4 className="font-bold text-[#F5E2AC]">{labels.oneClearPriceTitle}</h4>
              {priceSummary.lines.map((line) => (
                <div key={line.code + line.label} className="flex justify-between text-[#D7D7E2]">
                  <span>{line.label} ({line.billingPeriod})</span>
                  <span className="font-mono-tabular">
                    {line.includedInPackage ? 'Included (₹0)' : formatInr(line.initialPriceInr)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between text-[#9E9EB2] border-t border-[#2A2518] pt-2">
                <span>Tax ({priceSummary.gstRegistrationStatus} · {priceSummary.gstPercent}%)</span>
                <span className="font-mono-tabular">{formatInr(priceSummary.gstAmountInr)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#ECC86A] border-t border-[#2A2518] pt-2">
                <span>Final Payable Now</span>
                <span className="font-mono-tabular">{formatInr(priceSummary.finalPayableInr)}</span>
              </div>
              <p className="text-[11px] text-[#9E9EB2]">
                Estimated Annual Renewal (Year 2+): <strong>{formatInr(priceSummary.totalRecurringRenewalInr)}/yr</strong> · {priceSummary.taxNote}
              </p>
              <p className="text-[11px] text-amber-200">{labels.renewalCostWarning}</p>
              <button
                type="button"
                disabled={!catalog?.paymentPolicy.onlineCheckoutAllowed || !ownershipAccepted}
                className="w-full rounded-lg bg-gold-gradient py-3 font-bold text-[#08080A] disabled:opacity-45 flex items-center justify-center gap-2 mt-2"
              >
                <CreditCard className="w-4 h-4" />
                {catalog?.paymentPolicy.onlineCheckoutAllowed
                  ? `Pay via Razorpay Test (${formatInr(priceSummary.finalPayableInr)})`
                  : 'Checkout Disabled Pending Payment & Refund Policy Approval'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* RENEW SERVICES */}
      {section === 'renew_services' && (
        <div className="rounded-xl border border-[#242433] bg-[#101018] p-4 space-y-3">
          <h3 className="font-bold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#D4AF37]" />
            {labels.renewServices}
          </h3>
          <p className="text-[#9E9EB2]">
            {labels.autoRenewConsentLabel} Auto-renew can be disabled with one tap below and never runs without a valid payment authorization.
          </p>
          <input
            type="text"
            value={autoRenewConsentText}
            onChange={(e) => setAutoRenewConsentText(e.target.value)}
            placeholder="Authorized payment mandate ID (for auto-renew opt-in only)"
            className="w-full rounded border border-[#2A2A3A] bg-[#0B0B11] px-3 py-2 text-white"
          />
          {(services?.myDomains || []).map((dom) => (
            <div key={dom.id} className="rounded-lg border border-[#20202D] bg-[#0B0B11] p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-white">{dom.domainName}</p>
                <p className="text-[11px] text-[#9E9EB2]">
                  Expiry: {dom.expiryDate || 'External'} · Advance Renewal Price: {formatInr(dom.renewalPriceInr)}
                </p>
              </div>
              {dom.autoRenew && (
                <button
                  type="button"
                  onClick={() => void handleDisableAutoRenew('domain', dom.id)}
                  className="rounded border border-rose-400/40 px-3 py-1.5 text-[11px] text-rose-200"
                >
                  Disable Auto-Renew
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* PAYMENT HISTORY */}
      {section === 'payment_history' && (
        <div className="rounded-xl border border-[#242433] bg-[#101018] p-4 space-y-3">
          <h3 className="font-bold text-white">{labels.paymentHistory}</h3>
          {(services?.paymentHistory || []).length === 0 ? (
            <p className="text-[#8E8EA2]">No domain or hosting reseller payment records yet.</p>
          ) : (
            <div className="space-y-2">
              {services?.paymentHistory.map((ord) => (
                <div key={ord.id} className="rounded-lg border border-[#20202D] bg-[#0B0B11] p-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">
                      {ord.domain_name || ord.hosting_plan_code || ord.website_plan_code} ({ord.order_type})
                    </p>
                    <p className="text-[11px] text-[#8E8EA2]">
                      {ord.created_at} · Service: {ord.service_status} · Provider Confirmed: {ord.provider_confirmed ? 'Yes' : 'Pending'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono-tabular font-bold text-[#ECC86A]">{formatInr(ord.total_payable_inr)}</p>
                    <p className="text-[10px] uppercase text-[#9E9EB2]">{ord.payment_status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default CustomerServicesCenter;
