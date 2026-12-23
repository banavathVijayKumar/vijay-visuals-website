// ============================================================================
// src/components/customer/CustomerDashboardModules.tsx
// Real tenant-scoped panels for the Customer Business Dashboard.
// Every metric, customer row, enquiry, booking, order, domain, invoice and
// ticket is fetched exclusively from authorized customer/tenant endpoints.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Headphones,
  Layers,
  Lock,
  MessageSquare,
  Package,
  Printer,
  RefreshCw,
  Send,
  Shield,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { initSupabaseClient } from '../../lib/supabase';
import { RazorpayTestCheckout } from '../RazorpayTestCheckout';
import { DomainConnector } from './DomainConnector';
import { TenantRecord } from '../../types/platform';

export interface CustomerWebsiteSummary {
  id?: number;
  websiteId: string;
  publicSlug: string;
  businessName: string;
  status: string;
  published: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  templateId: string;
  templateName: string;
  packageCode: string;
  packageName: string;
  primaryColor: string;
  accentColor: string;
  fontFamily: string;
  enabledModules: any;
  productCount: number;
  orderCount: number;
  totalRevenue: number;
  lastOrderAt: string | null;
  canEdit?: boolean;
  canPublish?: boolean;
  domains: Array<{
    id: number;
    domain: string;
    status: string;
    sslStatus: string;
    dnsStatus: string;
    isPrimary: boolean;
    expiryDate: string | null;
    renewalDate: string | null;
  }>;
  hostingGrants?: Array<Record<string, any>>;
  resaleDeal?: {
    id: number;
    dealNumber: string;
    packageName: string;
    billingCycle: string;
    basePackageInr: number;
    designChargeInr: number;
    developmentChargeInr: number;
    domainChargeInr: number;
    hostingChargeInr: number;
    maintenanceChargeInr: number;
    addons: Array<{ name: string; amountInr: number }>;
    discountInr: number;
    sellingPriceInr: number;
    paymentMode: string;
    paymentStatus: string;
    autoRenew: boolean;
    renewalDate: string | null;
    expiryDate: string | null;
    customerEditAccess: boolean;
    customerPublishPermission: boolean;
    dealStatus: string;
  } | null;
  invoices?: Array<Record<string, any>>;
}

export interface CustomerDashboardStats {
  totalWebsites: number;
  publishedWebsites: number;
  totalProducts: number;
  totalOrders: number;
  totalRevenue: number;
}

export interface CustomerOrderSummary {
  id: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  createdAt: string;
}

export interface CustomerBookingSummary {
  id: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceName: string;
  bookingDate: string;
  timeSlot: string;
  status: string;
  notes: string;
  createdAt: string;
}

export interface CustomerEnquirySummary {
  id: number;
  name: string;
  email: string;
  contact: string;
  source: string;
  stage: string;
  notes?: string;
  createdAt: string;
}

function toTenantRecord(w: CustomerWebsiteSummary): TenantRecord {
  return {
    id: Number(w.id || 0),
    websiteId: w.websiteId,
    ownerUserId: null,
    name: w.businessName,
    slug: w.publicSlug,
    category: '',
    templateId: w.templateId,
    templateName: w.templateName,
    tagline: '',
    heroHeadline: '',
    heroSubheadline: '',
    ctaText: '',
    description: '',
    logoText: w.businessName.slice(0, 2).toUpperCase(),
    bannerImage: '',
    primaryColor: w.primaryColor || '#D4AF37',
    accentColor: w.accentColor || '#0D0D12',
    fontFamily: w.fontFamily || 'Cinzel',
    customDomain: w.domains.find((d) => d.isPrimary)?.domain || '',
    phone: '',
    whatsapp: '',
    address: '',
    enabledModules: w.enabledModules,
    published: w.published,
    planTier: 'website_only',
    pwaEnabled: false,
    pwaAppName: w.businessName,
    pwaShortName: w.businessName.slice(0, 12),
    pwaThemeColor: w.primaryColor || '#D4AF37',
    pwaLicenseKey: '',
    aiCreditsLimit: 0,
    aiCreditsUsed: 0,
    deliveryFee: 0,
    deliveryCommissionPct: 0,
    codEnabled: false,
    upiId: '',
    createdAt: w.createdAt,
  };
}

function formatInr(amount: number): string {
  return `₹${Math.round(Number(amount || 0)).toLocaleString('en-IN')}`;
}

export function KpiTile({
  label,
  value,
  sublabel,
  accent,
  icon,
}: {
  label: string;
  value: string | number;
  sublabel: string;
  accent: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#1E1E2B] bg-[#0D0D14] p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-[#8E8EA2] truncate">{label}</p>
          <p className="mt-1 text-xl font-bold text-white truncate">{value}</p>
          <p className="mt-1 text-[11px] font-medium truncate" style={{ color: accent }}>
            {sublabel}
          </p>
        </div>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#161622] text-[#D4AF37]">
          {icon}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// A. OVERVIEW MODULE
// ============================================================================
export function CustomerOverviewPanel({
  lang,
  profileName,
  activeWebsite,
  websites,
  stats,
  orders,
  bookings,
  enquiries,
  onNavigateSection,
  onOpenStorefront,
  onOpenEditor,
  onOpenBuilder,
}: {
  lang: string;
  profileName: string;
  activeWebsite: CustomerWebsiteSummary | null;
  websites: CustomerWebsiteSummary[];
  stats: CustomerDashboardStats;
  orders: CustomerOrderSummary[];
  bookings: CustomerBookingSummary[];
  enquiries: CustomerEnquirySummary[];
  onNavigateSection: (section: string) => void;
  onOpenStorefront?: (slug: string) => void;
  onOpenEditor?: (tenant: TenantRecord) => void;
  onOpenBuilder?: (tenantId?: number) => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const pendingPaymentsCount = orders.filter((o) => o.paymentStatus !== 'paid').length +
    websites.filter((w) => w.resaleDeal && w.resaleDeal.paymentStatus !== 'paid' && w.resaleDeal.paymentMode !== 'complimentary').length;
  const upcomingBookingsCount = bookings.filter((b) => ['pending', 'confirmed'].includes((b.status || '').toLowerCase())).length;
  const newEnquiriesCount = enquiries.filter((e) => ['new', 'open', 'quoted'].includes((e.stage || '').toLowerCase())).length;

  const uniqueCustomers = useMemo(() => {
    const keys = new Set<string>();
    for (const o of orders) {
      const k = (o.customerEmail || o.customerPhone || o.customerName || '').trim().toLowerCase();
      if (k) keys.add(k);
    }
    return keys.size;
  }, [orders]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#242433] bg-gradient-to-br from-[#12121B] to-[#0B0B10] p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
              {t('Welcome back', 'స్వాగతం')}, {profileName || t('Business Owner', 'వ్యాపార యజమాని')}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              {activeWebsite ? activeWebsite.businessName : t('Your Business Workspace', 'మీ వ్యాపార వర్క్‌స్పేస్')}
            </h2>
            {activeWebsite && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A7A7BA]">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                    activeWebsite.published
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {activeWebsite.published ? t('Live Website', 'లైవ్ వెబ్‌సైట్') : t('Draft', 'డ్రాఫ్ట్')}
                </span>
                <span className="font-mono text-[#D4AF37]">/site/{activeWebsite.publicSlug}</span>
              </div>
            )}
          </div>
          {activeWebsite && (
            <div className="flex flex-wrap gap-2">
              {activeWebsite.publicSlug && (
                <button
                  type="button"
                  onClick={() => onOpenStorefront?.(activeWebsite.publicSlug)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#2A2A38] bg-[#14141F] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#D4AF37]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#D4AF37]" />
                  {t('View Website', 'వెబ్‌సైట్ చూడండి')}
                </button>
              )}
              <button
                type="button"
                disabled={activeWebsite.canEdit === false}
                onClick={() =>
                  activeWebsite.id ? onOpenBuilder?.(activeWebsite.id) : onOpenEditor?.(toTenantRecord(activeWebsite))
                }
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A] disabled:opacity-40"
              >
                <Zap className="h-3.5 w-3.5" />
                {t('Edit Website', 'వెబ్‌సైట్ ఎడిట్ చేయండి')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Real Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiTile
          label={t('Total Sales', 'మొత్తం అమ్మకాలు')}
          value={formatInr(stats.totalRevenue)}
          sublabel={`${stats.totalOrders} ${t('orders', 'ఆర్డర్లు')}`}
          accent="#ECC86A"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiTile
          label={t('Total Orders', 'మొత్తం ఆర్డర్లు')}
          value={stats.totalOrders}
          sublabel={`${pendingPaymentsCount} ${t('pending payments', 'పెండింగ్ చెల్లింపులు')}`}
          accent="#10B981"
          icon={<ShoppingBag className="h-4 w-4" />}
        />
        <KpiTile
          label={t('Customers & Enquiries', 'కస్టమర్లు & విచారణలు')}
          value={uniqueCustomers}
          sublabel={`${newEnquiriesCount} ${t('new enquiries', 'కొత్త విచారణలు')}`}
          accent="#60A5FA"
          icon={<Users className="h-4 w-4" />}
        />
        <KpiTile
          label={t('Bookings & Products', 'బుకింగ్స్ & ఉత్పత్తులు')}
          value={`${upcomingBookingsCount} / ${stats.totalProducts}`}
          sublabel={`${stats.publishedWebsites}/${stats.totalWebsites} ${t('live sites', 'లైవ్ సైట్లు')}`}
          accent="#A78BFA"
          icon={<Calendar className="h-4 w-4" />}
        />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            label: t('Edit Website', 'వెబ్‌సైట్ ఎడిట్'),
            icon: <Store className="h-4 w-4" />,
            action: () =>
              activeWebsite?.id ? onOpenBuilder?.(activeWebsite.id) : onOpenBuilder?.(),
          },
          {
            label: t('Add Product', 'ఉత్పత్తి జోడించు'),
            icon: <Package className="h-4 w-4" />,
            action: () => onNavigateSection('products'),
          },
          {
            label: t('View Orders', 'ఆర్డర్లు చూడండి'),
            icon: <ShoppingBag className="h-4 w-4" />,
            action: () => onNavigateSection('orders'),
          },
          {
            label: t('View Customers', 'కస్టమర్లు చూడండి'),
            icon: <Users className="h-4 w-4" />,
            action: () => onNavigateSection('customers'),
          },
          {
            label: t('View Website', 'వెబ్‌సైట్ చూడండి'),
            icon: <Globe className="h-4 w-4" />,
            action: () =>
              activeWebsite?.publicSlug
                ? onOpenStorefront?.(activeWebsite.publicSlug)
                : onNavigateSection('websites'),
          },
          {
            label: t('Contact Support', 'సపోర్ట్ సంప్రదించండి'),
            icon: <Headphones className="h-4 w-4" />,
            action: () => onNavigateSection('support'),
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.action}
            className="flex min-h-14 flex-col items-start justify-between rounded-xl border border-[#222230] bg-[#0D0D14] p-3.5 text-left hover:border-[#D4AF37]/50 hover:bg-[#14141F] transition-colors"
          >
            <span className="text-[#D4AF37]">{item.icon}</span>
            <span className="mt-2 text-xs font-semibold text-white">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Recent Activity */}
      <div className="rounded-xl border border-[#222230] bg-[#0D0D14] p-5">
        <h3 className="text-sm font-semibold text-white mb-3">
          {t('Recent Store Activity', 'తాజా స్టోర్ కార్యాచరణ')}
        </h3>
        {orders.length === 0 && enquiries.length === 0 && bookings.length === 0 ? (
          <p className="text-xs text-[#8E8EA2]">
            {t(
              'No recent orders, bookings, or enquiries yet for this website.',
              'ఈ వెబ్‌సైట్‌కు ఇంకా ఆర్డర్లు, బుకింగ్‌లు లేదా విచారణలు లేవు.'
            )}
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {orders.slice(0, 3).map((o) => (
              <div key={`act-ord-${o.id}`} className="flex items-center justify-between rounded-lg bg-[#09090F] px-3 py-2 border border-[#191924]">
                <span className="text-[#E8E8ED]">
                  Order <span className="font-mono text-[#D4AF37]">#{o.orderNumber}</span> · {o.customerName}
                </span>
                <span className="text-[#10B981] font-semibold">{formatInr(o.total)} · {o.status}</span>
              </div>
            ))}
            {bookings.slice(0, 2).map((b) => (
              <div key={`act-bk-${b.id}`} className="flex items-center justify-between rounded-lg bg-[#09090F] px-3 py-2 border border-[#191924]">
                <span className="text-[#E8E8ED]">
                  Booking: {b.serviceName} · {b.customerName}
                </span>
                <span className="text-[#60A5FA]">{b.bookingDate || b.status}</span>
              </div>
            ))}
            {enquiries.slice(0, 2).map((eq) => (
              <div key={`act-eq-${eq.id}`} className="flex items-center justify-between rounded-lg bg-[#09090F] px-3 py-2 border border-[#191924]">
                <span className="text-[#E8E8ED]">
                  Enquiry ({eq.source}): {eq.name}
                </span>
                <span className="text-[#A7A7BA]">{eq.stage}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// B. MY WEBSITES MODULE (Publish/Unpublish, Builder, SEO, Preview)
// ============================================================================
export function CustomerWebsitesPanel({
  lang,
  websites,
  onRefresh,
  onOpenStorefront,
  onOpenEditor,
  onOpenBuilder,
}: {
  lang: string;
  websites: CustomerWebsiteSummary[];
  onRefresh: () => Promise<void>;
  onOpenStorefront?: (slug: string) => void;
  onOpenEditor?: (tenant: TenantRecord) => void;
  onOpenBuilder?: (tenantId?: number) => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const [busySiteId, setBusySiteId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const handleTogglePublish = async (w: CustomerWebsiteSummary) => {
    if (!w.id || w.canPublish === false) return;
    setBusySiteId(w.websiteId);
    setActionMsg(null);
    try {
      await apiFetch(`/api/owner/tenants/${w.id}/publish`, {
        method: 'PATCH',
        body: { published: !w.published },
      });
      await onRefresh();
      setActionMsg(
        !w.published
          ? `${w.businessName} is now published live.`
          : `${w.businessName} moved back to draft.`
      );
    } catch (err: any) {
      setActionMsg(err?.message || 'Unable to update publication status.');
    } finally {
      setBusySiteId(null);
    }
  };

  if (websites.length === 0) {
    return (
      <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-8 text-center">
        <Store className="mx-auto mb-3 h-10 w-10 text-[#6B6B80]" />
        <h3 className="text-base font-bold text-white">{t('No websites yet', 'ఇంకా వెబ్‌సైట్లు లేవు')}</h3>
        <p className="mt-1 text-xs text-[#8E8EA2]">
          {t('Open the Website Builder to launch your first business website.', 'మీ మొదటి వ్యాపార వెబ్‌సైట్ ప్రారంభించడానికి బిల్డర్ ఓపెన్ చేయండి.')}
        </p>
        <button
          type="button"
          onClick={() => onOpenBuilder?.()}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A]"
        >
          <Zap className="h-4 w-4" />
          {t('Open Website Builder', 'వెబ్‌సైట్ బిల్డర్ ఓపెన్ చేయండి')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">{t('My Websites', 'నా వెబ్‌సైట్లు')}</h2>
          <p className="text-xs text-[#8E8EA2]">
            {t('Edit content, preview storefronts, and manage publishing status.', 'కంటెంట్ ఎడిట్ చేయండి, ప్రివ్యూ చూడండి మరియు పబ్లిష్ స్థితిని నిర్వహించండి.')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenBuilder?.()}
          className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A]"
        >
          {t('Open Website Builder', 'వెబ్‌సైట్ బిల్డర్')}
        </button>
      </div>

      {actionMsg && (
        <div className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-2.5 text-xs text-[#ECC86A]">
          {actionMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {websites.map((w) => (
          <div key={w.websiteId} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white truncate">{w.businessName}</h3>
                <p className="text-xs font-mono text-[#D4AF37] truncate">/site/{w.publicSlug}</p>
                <p className="mt-1 text-[11px] text-[#8E8EA2]">
                  {w.templateName || w.templateId} · {w.packageName || w.packageCode}
                </p>
              </div>
              <span
                className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  w.published
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-[#1A1A24] text-[#A7A7BA] border border-[#2A2A38]'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                {w.published ? t('Live', 'లైవ్') : t('Draft', 'డ్రాఫ్ట్')}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#1B1B28] bg-[#09090F] p-3 text-center text-xs">
              <div>
                <p className="text-[10px] text-[#8E8EA2]">{t('Products', 'ఉత్పత్తులు')}</p>
                <p className="font-bold text-white">{w.productCount}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8E8EA2]">{t('Orders', 'ఆర్డర్లు')}</p>
                <p className="font-bold text-white">{w.orderCount}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8E8EA2]">{t('Revenue', 'ఆదాయం')}</p>
                <p className="font-bold text-[#ECC86A]">{formatInr(w.totalRevenue)}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {w.publicSlug && (
                <button
                  type="button"
                  onClick={() => onOpenStorefront?.(w.publicSlug)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#2A2A38] px-3 py-1.5 text-xs font-medium text-[#E8E8ED] hover:border-[#D4AF37]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t('Preview / View URL', 'వెబ్‌సైట్ చూడండి')}
                </button>
              )}
              <button
                type="button"
                disabled={w.canEdit === false}
                onClick={() => (w.id ? onOpenBuilder?.(w.id) : onOpenEditor?.(toTenantRecord(w)))}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A] disabled:opacity-40"
              >
                {t('Open Website Builder', 'బిల్డర్‌లో ఎడిట్ చేయండి')}
              </button>
              <button
                type="button"
                disabled={!w.id || w.canPublish === false || busySiteId === w.websiteId}
                onClick={() => void handleTogglePublish(w)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#2A2A38] px-3 py-1.5 text-xs font-medium text-[#ECC86A] hover:bg-[#191926] disabled:opacity-40"
              >
                {busySiteId === w.websiteId
                  ? t('Updating...', 'అప్‌డేట్ అవుతోంది...')
                  : w.published
                    ? t('Unpublish', 'అన్‌పబ్లిష్')
                    : t('Publish Live', 'పబ్లిష్ చేయండి')}
              </button>
            </div>
            {w.canPublish === false && (
              <p className="text-[11px] text-amber-300">
                {t(
                  'Publishing is currently restricted by platform approval or pending payment.',
                  'ప్రస్తుతం పబ్లిష్ చేయడం ప్లాట్‌ఫామ్ అనుమతి లేదా పెండింగ్ చెల్లింపు వల్ల పరిమితం చేయబడింది.'
                )}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// E. MY CUSTOMERS MODULE (Real tenant-scoped orders + CRM contacts)
// ============================================================================
export function CustomerCustomersPanel({
  lang,
  tenantId,
  orders,
}: {
  lang: string;
  tenantId?: number;
  orders: CustomerOrderSummary[];
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const [search, setSearch] = useState('');
  const [crmLeads, setCrmLeads] = useState<Array<{ id: number; name: string; phone: string; email: string; stage: string; source: string }>>([]);

  useEffect(() => {
    if (!tenantId) return;
    apiFetch<{ leads?: any[] }>(`/api/owner/tenants/${tenantId}/crm`)
      .then((res) => setCrmLeads(Array.isArray(res.leads) ? res.leads : []))
      .catch(() => setCrmLeads([]));
  }, [tenantId]);

  const customers = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; phone: string; email: string; ordersCount: number; totalSpent: number; lastPurchase: string; stage: string }
    >();
    for (const o of orders) {
      const key = (o.customerEmail || o.customerPhone || o.customerName || `ord-${o.id}`).trim().toLowerCase();
      const prev = map.get(key);
      if (prev) {
        prev.ordersCount += 1;
        prev.totalSpent += Number(o.total || 0);
        if (o.createdAt > prev.lastPurchase) prev.lastPurchase = o.createdAt;
      } else {
        map.set(key, {
          key,
          name: o.customerName || 'Customer',
          phone: o.customerPhone || '',
          email: o.customerEmail || '',
          ordersCount: 1,
          totalSpent: Number(o.total || 0),
          lastPurchase: o.createdAt || '',
          stage: 'buyer',
        });
      }
    }
    for (const l of crmLeads) {
      const key = (l.email || l.phone || l.name || `crm-${l.id}`).trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: l.name || 'Lead',
          phone: l.phone || '',
          email: l.email || '',
          ordersCount: 0,
          totalSpent: 0,
          lastPurchase: '',
          stage: l.stage || l.source || 'lead',
        });
      }
    }
    const q = search.trim().toLowerCase();
    return [...map.values()].filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [orders, crmLeads, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">{t('My Customers', 'నా కస్టమర్లు')}</h2>
          <p className="text-xs text-[#8E8EA2]">
            {t('Customers who ordered from or enquired on your website.', 'మీ వెబ్‌సైట్‌లో ఆర్డర్ చేసిన లేదా విచారించిన కస్టమర్లు.')}
          </p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('Search customer name, phone, email...', 'పేరు, ఫోన్ లేదా ఇమెయిల్ ద్వారా వెతకండి...')}
          className="rounded-lg border border-[#242433] bg-[#0D0D14] px-3 py-2 text-xs text-white placeholder-[#6B6B80] outline-none focus:border-[#D4AF37] sm:w-72"
        />
      </div>

      {customers.length === 0 ? (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-8 text-center text-xs text-[#8E8EA2]">
          {t('No customer records yet for this website.', 'ఈ వెబ్‌సైట్‌కు ఇంకా కస్టమర్ రికార్డులు లేవు.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {customers.map((c) => (
            <div key={c.key} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-white text-sm truncate">{c.name}</p>
                {c.phone && <p className="text-xs text-[#A7A7BA]">{c.phone}</p>}
                {c.email && <p className="text-xs text-[#8E8EA2] truncate">{c.email}</p>}
                <p className="text-[11px] text-[#6B6B80]">
                  {c.lastPurchase ? `${t('Last order', 'చివరి ఆర్డర్')}: ${new Date(c.lastPurchase).toLocaleDateString()}` : `Stage: ${c.stage}`}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-bold text-[#ECC86A]">{formatInr(c.totalSpent)}</p>
                <p className="text-[11px] text-[#8E8EA2]">{c.ordersCount} {t('orders', 'ఆర్డర్లు')}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// BOOKINGS & ENQUIRIES MODULE
// ============================================================================
export function CustomerBookingsEnquiriesPanel({
  lang,
  tenantId,
  bookings,
  enquiries,
  onReload,
}: {
  lang: string;
  tenantId?: number;
  bookings: CustomerBookingSummary[];
  enquiries: CustomerEnquirySummary[];
  onReload: () => Promise<void>;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const updateBookingStatus = async (id: number, status: string) => {
    setUpdatingId(id);
    setErr(null);
    try {
      await apiFetch(`/api/owner/appointments/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      await onReload();
    } catch (e: any) {
      setErr(e?.message || 'Unable to update booking status.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {err && <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">{err}</div>}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">{t('Bookings & Appointments', 'బుకింగ్స్ & అపాయింట్‌మెంట్లు')}</h2>
          <button
            type="button"
            onClick={() => void onReload()}
            className="rounded-lg border border-[#242433] px-3 py-1.5 text-xs text-[#A7A7BA] hover:text-white"
          >
            {t('Refresh', 'రీఫ్రెష్')}
          </button>
        </div>
        {!tenantId || bookings.length === 0 ? (
          <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6 text-center text-xs text-[#8E8EA2]">
            {t('No customer bookings recorded yet.', 'ఇంకా కస్టమర్ బుకింగ్స్ లేవు.')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {bookings.map((b) => (
              <div key={b.id} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-semibold text-white">{b.serviceName} — {b.customerName}</p>
                  <p className="text-[#8E8EA2]">
                    {b.bookingDate} {b.timeSlot} · {b.customerPhone} {b.customerEmail ? `· ${b.customerEmail}` : ''}
                  </p>
                </div>
                <select
                  value={b.status}
                  disabled={updatingId === b.id}
                  onChange={(e) => void updateBookingStatus(b.id, e.target.value)}
                  aria-label={`Booking status for ${b.customerName}`}
                  className="rounded-lg border border-[#2A2A38] bg-[#08080A] px-2.5 py-1.5 text-xs text-white"
                >
                  {['pending', 'confirmed', 'completed', 'cancelled', 'no_show'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-bold text-white">{t('Shop Enquiries', 'షాప్ విచారణలు')}</h3>
        {!tenantId || enquiries.length === 0 ? (
          <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6 text-center text-xs text-[#8E8EA2]">
            {t('No quote or contact enquiries yet.', 'ఇంకా కోట్ లేదా కాంటాక్ట్ విచారణలు లేవు.')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {enquiries.map((eq) => (
              <div key={eq.id} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-white">{eq.name || 'Customer Enquiry'}</p>
                  <p className="text-[#8E8EA2]">
                    {eq.contact || eq.email || 'Private'} · {eq.source}
                  </p>
                </div>
                <span className="inline-flex rounded-full border border-[#2A2A38] bg-[#14141F] px-2.5 py-0.5 text-[11px] font-medium text-[#ECC86A]">
                  {eq.stage}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// F. PAYMENTS & INVOICES MODULE (Real Platform Payments + Genuine Invoices)
// ============================================================================
export function CustomerBillingInvoicesPanel({
  lang,
  websites,
}: {
  lang: string;
  websites: CustomerWebsiteSummary[];
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const [platformPayments, setPlatformPayments] = useState<Array<Record<string, any>>>([]);
  const [loadingPayments, setLoadingPayments] = useState(true);
  const [selectedInvoice, setSelectedInvoice] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    setLoadingPayments(true);
    apiFetch<{ payments?: Array<Record<string, any>> }>('/api/payments/platform/history')
      .then((res) => setPlatformPayments(Array.isArray(res.payments) ? res.payments : []))
      .catch(() => setPlatformPayments([]))
      .finally(() => setLoadingPayments(false));
  }, []);

  const allInvoices = useMemo<Array<Record<string, any> & { businessName: string }>>(
    () =>
      websites.flatMap((w) =>
        (w.invoices || []).map((inv) => ({ ...(inv as Record<string, any>), businessName: w.businessName }))
      ),
    [websites]
  );

  const totalPaid = useMemo(() => {
    const gatewayPaid = platformPayments
      .filter((p) => String(p.status) === 'paid')
      .reduce((s, p) => s + Number(p.amountInr || p.amount_inr || 0), 0);
    const invoicePaid = allInvoices.reduce((s, inv) => s + Number(inv.total_inr || 0), 0);
    return Math.max(gatewayPaid, invoicePaid);
  }, [platformPayments, allInvoices]);

  const totalPendingDeals = useMemo(
    () =>
      websites
        .filter((w) => w.resaleDeal && w.resaleDeal.paymentStatus !== 'paid' && w.resaleDeal.paymentMode !== 'complimentary')
        .reduce((s, w) => s + Number(w.resaleDeal?.sellingPriceInr || 0), 0),
    [websites]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiTile label={t('Verified Paid', 'ధృవీకరించబడిన చెల్లింపు')} value={formatInr(totalPaid)} sublabel={`${allInvoices.length} ${t('invoices', 'ఇన్వాయిస్‌లు')}`} accent="#10B981" icon={<CheckCircle2 className="h-4 w-4" />} />
        <KpiTile label={t('Pending Balance', 'పెండింగ్ బ్యాలెన్స్')} value={formatInr(totalPendingDeals)} sublabel={t('Active deals', 'యాక్టివ్ డీల్స్')} accent="#F59E0B" icon={<CreditCard className="h-4 w-4" />} />
        <KpiTile label={t('Websites', 'వెబ్‌సైట్లు')} value={websites.length} sublabel={t('Under this account', 'ఈ ఖాతా కింద')} accent="#D4AF37" icon={<Store className="h-4 w-4" />} />
      </div>

      {/* Reseller Package Deals */}
      {websites.some((w) => w.resaleDeal) && (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-3">
          <h3 className="text-base font-bold text-white">{t('Website Package & Billing', 'వెబ్‌సైట్ ప్యాకేజీ & బిల్లింగ్')}</h3>
          {websites
            .filter((w) => w.resaleDeal)
            .map((w) => {
              const deal = w.resaleDeal!;
              return (
                <div key={`deal-${w.websiteId}`} className="rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-white text-sm">{deal.packageName} — {w.businessName}</p>
                      <p className="text-[#8E8EA2]">{deal.dealNumber} · Cycle: {deal.billingCycle} · Renewal: {deal.renewalDate || deal.expiryDate || 'N/A'}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold text-[#ECC86A]">
                        {deal.paymentMode === 'complimentary' ? t('Complimentary (₹0)', 'ఉచితం (₹0)') : formatInr(deal.sellingPriceInr)}
                      </p>
                      <p className="text-[10px] uppercase text-[#9E9EB2]">{deal.paymentStatus}</p>
                    </div>
                  </div>
                  {deal.paymentMode === 'razorpay' &&
                    deal.paymentStatus !== 'paid' &&
                    deal.sellingPriceInr > 0 &&
                    deal.dealStatus === 'active' && (
                      <div className="pt-2 border-t border-[#1A1A26]">
                        <RazorpayTestCheckout
                          planCode="website-reseller"
                          itemName={`${deal.packageName} — ${w.businessName}`}
                          billingCycle={deal.billingCycle === 'yearly' ? 'yearly' : 'monthly'}
                          purpose="website_purchase"
                          websiteId={w.websiteId}
                          resellerDealId={deal.id}
                        />
                      </div>
                    )}
                </div>
              );
            })}
        </div>
      )}

      {/* Genuine Issued Invoices */}
      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-3">
        <h3 className="text-base font-bold text-white">{t('Issued Invoices & Receipts', 'జారీ చేయబడిన ఇన్వాయిస్‌లు')}</h3>
        {allInvoices.length === 0 ? (
          <p className="text-xs text-[#8E8EA2]">
            {t('No verified invoices issued yet. Invoices appear automatically once full payment is verified.', 'ఇంకా ధృవీకరించబడిన ఇన్వాయిస్‌లు జారీ చేయబడలేదు.')}
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {allInvoices.map((inv: any) => (
              <div key={`${inv.id}-${inv.invoice_number}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1B1B28] bg-[#09090F] px-3.5 py-2.5">
                <div>
                  <span className="font-mono font-bold text-white">{inv.invoice_number}</span>
                  <span className="ml-2 text-[#8E8EA2]">{inv.businessName} · {inv.payment_method}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-emerald-300">{formatInr(inv.total_inr)}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedInvoice(selectedInvoice?.invoice_number === inv.invoice_number ? null : inv)}
                    className="rounded border border-[#D4AF37]/40 px-2.5 py-1 text-[11px] text-[#ECC86A] hover:bg-[#D4AF37]/10"
                  >
                    {t('View / Print', 'చూడండి / ప్రింట్')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedInvoice && (
          <div className="mt-3 rounded-xl border border-[#D4AF37]/30 bg-[#09090F] p-4 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-[#ECC86A]">Receipt #{selectedInvoice.invoice_number}</span>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-3 py-1 font-bold text-[#08080A]"
              >
                <Printer className="h-3 w-3" /> Print
              </button>
            </div>
            <p className="text-[#D4D4E2]">Website: {selectedInvoice.businessName}</p>
            <p className="text-[#A7A7BA]">
              Method: {selectedInvoice.payment_method} · Ref: {selectedInvoice.external_receipt_ref || selectedInvoice.razorpay_payment_id || 'Verified'}
            </p>
            <p className="text-[#A7A7BA]">
              Total: {formatInr(selectedInvoice.total_inr)} (GST {Number(selectedInvoice.gst_percent || 0)}%) · Issued: {selectedInvoice.issued_at ? new Date(selectedInvoice.issued_at).toLocaleString() : 'N/A'}
            </p>
          </div>
        )}
      </div>

      {/* Platform Razorpay Payment History */}
      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-3">
        <h3 className="text-base font-bold text-white">{t('Online Payment Records', 'ఆన్‌లైన్ చెల్లింపు రికార్డులు')}</h3>
        {loadingPayments ? (
          <p className="text-xs text-[#8E8EA2]">{t('Loading payment records...', 'చెల్లింపు రికార్డులు లోడ్ అవుతున్నాయి...')}</p>
        ) : platformPayments.length === 0 ? (
          <p className="text-xs text-[#8E8EA2]">{t('No online gateway transactions recorded.', 'ఆన్‌లైన్ చెల్లింపు లావాదేవీలు లేవు.')}</p>
        ) : (
          <div className="space-y-2 text-xs">
            {platformPayments.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1B1B28] bg-[#09090F] px-3.5 py-2.5">
                <div>
                  <span className="font-semibold text-white">{p.planName || p.plan_name || p.purpose}</span>
                  <span className="ml-2 text-[#8E8EA2]">Ref: {p.receiptNumber || p.receipt || p.id}</span>
                </div>
                <span className={p.status === 'paid' ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
                  {formatInr(p.amountInr ?? p.amount_inr ?? 0)} · {p.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// DOMAINS & HOSTING MODULE
// ============================================================================
export function CustomerDomainsHostingPanel({
  lang,
  websites,
  activeWebsite,
  onOpenBuilder,
}: {
  lang: string;
  websites: CustomerWebsiteSummary[];
  activeWebsite: CustomerWebsiteSummary | null;
  onOpenBuilder?: (tenantId?: number) => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const [servicesData, setServicesData] = useState<{
    myDomains: Array<Record<string, any>>;
    myHosting: Array<Record<string, any>>;
  }>({ myDomains: [], myHosting: [] });

  useEffect(() => {
    apiFetch<{ ok?: boolean; myDomains?: any[]; myHosting?: any[] }>('/api/customer/services')
      .then((res) => {
        if (res.ok) {
          setServicesData({
            myDomains: Array.isArray(res.myDomains) ? res.myDomains : [],
            myHosting: Array.isArray(res.myHosting) ? res.myHosting : [],
          });
        }
      })
      .catch(() => {});
  }, []);

  const allDomains = websites.flatMap((w) => w.domains);
  const liveCount = allDomains.filter((d) => d.status === 'live').length;
  const grantHostingRows = useMemo(() => {
    const combined: Array<Record<string, any>> = [...servicesData.myHosting];
    const seenIds = new Set(servicesData.myHosting.map((h: any) => `svc-${h.id || h.plan_code}`));
    for (const w of websites) {
      for (const hg of w.hostingGrants || []) {
        const key = `grant-${hg.id || `${w.websiteId}-${hg.hosting_plan_code || hg.plan_code}`}`;
        if (seenIds.has(key)) continue;
        seenIds.add(key);
        combined.push({
          ...hg,
          id: key,
          plan_code: hg.hosting_plan_code || hg.plan_code || 'managed',
          plan_name: hg.plan_name || hg.hosting_plan_code || hg.plan_code || 'Managed Hosting',
          domain_name: hg.domain_name || w.publicSlug,
          business_name: w.businessName,
          status: hg.status || 'active',
          ssl_status: hg.ssl_status || (w.published ? 'active' : 'pending'),
        });
      }
    }
    return combined;
  }, [servicesData.myHosting, websites]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiTile label={t('Connected Domains', 'కనెక్టెడ్ డొమైన్‌లు')} value={allDomains.length} sublabel={`${liveCount} ${t('live', 'లైవ్')}`} accent="#10B981" icon={<Globe className="h-4 w-4" />} />
        <KpiTile
          label={t('Hosting Environment', 'హోస్టింగ్ స్థితి')}
          value={grantHostingRows.length > 0 ? grantHostingRows[0].plan_name || grantHostingRows[0].plan_code || 'Managed' : t('Shared Edge', 'షేర్డ్ ఎడ్జ్')}
          sublabel={activeWebsite?.published ? t('Edge SSL Active', 'ఎడ్జ్ SSL యాక్టివ్') : t('Ready when published', 'పబ్లిష్ చేసినప్పుడు యాక్టివ్')}
          accent="#60A5FA"
          icon={<Layers className="h-4 w-4" />}
        />
        <KpiTile label={t('Managed Hosting Rows', 'హోస్టింగ్ ఖాతాలు')} value={grantHostingRows.length} sublabel="Cloudflare Pages / Reseller" accent="#D4AF37" icon={<Sparkles className="h-4 w-4" />} />
      </div>

      {activeWebsite ? (
        <DomainConnector lang={lang} websiteId={activeWebsite.websiteId} />
      ) : (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6 text-center text-xs text-[#8E8EA2]">
          <p className="mb-3">{t('Create a website first to connect a custom domain.', 'కస్టమ్ డొమైన్ కనెక్ట్ చేయడానికి ముందుగా వెబ్‌సైట్ సృష్టించండి.')}</p>
          <button
            type="button"
            onClick={() => onOpenBuilder?.()}
            className="rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-[#08080A]"
          >
            {t('Create Website', 'వెబ్‌సైట్ సృష్టించండి')}
          </button>
        </div>
      )}

      {grantHostingRows.length > 0 && (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-2 text-xs">
          <h3 className="text-sm font-bold text-white">{t('Hosting Details', 'హోస్టింగ్ వివరాలు')}</h3>
          {grantHostingRows.map((h: any) => (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#09090F] px-3 py-2 border border-[#1B1B28]">
              <span className="text-white font-semibold">{h.plan_name || h.plan_code} · {h.domain_name || h.business_name}</span>
              <span className="text-[#10B981]">
                {h.status} · SSL: {h.ssl_status || 'pending'}
                {h.storage_limit_gb ? ` · ${h.storage_limit_gb} GB` : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// REAL ANALYTICS MODULE (Zero synthetic traffic — real D1 store figures only)
// ============================================================================
export function CustomerAnalyticsPanel({
  lang,
  websites,
  orders,
  bookings,
  enquiries,
}: {
  lang: string;
  websites: CustomerWebsiteSummary[];
  orders: CustomerOrderSummary[];
  bookings: CustomerBookingSummary[];
  enquiries: CustomerEnquirySummary[];
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const totalRevenue = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid').length;
  const avgOrder = orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0;
  const deliveredOrders = orders.filter((o) => o.status === 'delivered').length;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white">{t('Sales & Store Analytics', 'అమ్మకాలు & స్టోర్ విశ్లేషణ')}</h2>
        <p className="text-xs text-[#8E8EA2]">
          {t('Verified metrics computed directly from your orders, bookings, and enquiries.', 'మీ ఆర్డర్లు, బుకింగ్స్ మరియు విచారణల నుండి నేరుగా గణించిన వాస్తవ గణాంకాలు.')}
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiTile label={t('Order Revenue', 'ఆర్డర్ ఆదాయం')} value={formatInr(totalRevenue)} sublabel={`${paidOrders}/${orders.length} ${t('paid', 'చెల్లించినవి')}`} accent="#ECC86A" icon={<BarChart3 className="h-4 w-4" />} />
        <KpiTile label={t('Avg. Order Value', 'సగటు ఆర్డర్ విలువ')} value={formatInr(avgOrder)} sublabel={`${deliveredOrders} ${t('delivered', 'డెలివరీ అయినవి')}`} accent="#10B981" icon={<TrendingUp className="h-4 w-4" />} />
        <KpiTile label={t('Bookings & Enquiries', 'బుకింగ్స్ & విచారణలు')} value={bookings.length + enquiries.length} sublabel={`${bookings.length} bookings · ${enquiries.length} leads`} accent="#60A5FA" icon={<MessageSquare className="h-4 w-4" />} />
        <KpiTile label={t('Active Stores', 'యాక్టివ్ స్టోర్లు')} value={`${websites.filter((w) => w.published).length}/${websites.length}`} sublabel={t('Live publications', 'లైవ్ వెబ్‌సైట్లు')} accent="#A78BFA" icon={<Globe className="h-4 w-4" />} />
      </div>
    </div>
  );
}

// ============================================================================
// SUPPORT TICKETS MODULE (/api/customer/tickets + POST /api/tickets)
// ============================================================================
export function CustomerSupportPanel({
  lang,
  activeWebsite,
}: {
  lang: string;
  activeWebsite: CustomerWebsiteSummary | null;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const [tickets, setTickets] = useState<Array<{ id: number; subject: string; message: string; category: string; status: string; createdAt: string }>>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('general_assistance');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiFetch<{ tickets?: any[] }>('/api/customer/tickets');
      setTickets(Array.isArray(res.tickets) ? res.tickets : []);
    } catch {
      setTickets([]);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch('/api/tickets', {
        method: 'POST',
        body: {
          websiteId: activeWebsite?.websiteId || undefined,
          subject: subject.trim(),
          category,
          message: message.trim(),
        },
      });
      setSubject('');
      setMessage('');
      setFeedback(t('Support ticket submitted.', 'సపోర్ట్ టికెట్ సమర్పించబడింది.'));
      await loadTickets();
    } catch (err: any) {
      setFeedback(err?.message || 'Unable to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreateTicket} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-3">
        <h2 className="text-base font-bold text-white">{t('Contact Support', 'సపోర్ట్ సంప్రదించండి')}</h2>
        {feedback && <p className="text-xs text-[#ECC86A]">{feedback}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={t('Subject (e.g. Custom domain help)', 'విషయం')}
            className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
          >
            <option value="general_assistance">General Assistance</option>
            <option value="design_changes">Design Changes</option>
            <option value="product_content">Products &amp; Content</option>
            <option value="domain_dns">Domain &amp; DNS</option>
            <option value="technical_bugs">Technical Issue</option>
          </select>
        </div>
        <textarea
          required
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t('Describe what you need help with...', 'మీకు ఏ సహాయం కావాలో వివరించండి...')}
          className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
        />
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {submitting ? t('Submitting...', 'పంపుతోంది...') : t('Submit Support Ticket', 'టికెట్ పంపండి')}
        </button>
      </form>

      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">{t('Your Support Tickets', 'మీ సపోర్ట్ టికెట్లు')} ({tickets.length})</h3>
        {tickets.length === 0 ? (
          <p className="text-xs text-[#8E8EA2]">{t('No support tickets raised yet.', 'ఇంకా సపోర్ట్ టికెట్లు లేవు.')}</p>
        ) : (
          <div className="space-y-2 text-xs">
            {tickets.map((tk) => (
              <div key={tk.id} className="rounded-lg border border-[#1B1B28] bg-[#09090F] p-3 flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">{tk.subject}</p>
                  <p className="text-[#8E8EA2] mt-0.5">{tk.message}</p>
                </div>
                <span className="shrink-0 rounded-full border border-[#2A2A38] px-2 py-0.5 text-[10px] uppercase text-[#ECC86A]">
                  {tk.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// ACCOUNT SETTINGS & SECURITY MODULE (PATCH /api/me + Supabase Password Change)
// ============================================================================
export function CustomerAccountPanel({
  lang,
  userEmail,
  userName,
  userPhone,
  onProfileSaved,
}: {
  lang: string;
  userEmail: string;
  userName: string;
  userPhone: string;
  onProfileSaved: () => Promise<any>;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const [nameInput, setNameInput] = useState(userName);
  const [phoneInput, setPhoneInput] = useState(userPhone);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(userName);
    setPhoneInput(userPhone);
  }, [userName, userPhone]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await apiFetch('/api/me', {
        method: 'PATCH',
        body: { name: nameInput.trim(), phone: phoneInput.trim(), preferredLang: lang },
      });
      const client = await initSupabaseClient();
      if (client) {
        await client.auth
          .updateUser({ data: { full_name: nameInput.trim(), phone: phoneInput.trim() } })
          .catch(() => {});
      }
      await onProfileSaved();
      setProfileMsg(t('Account profile saved.', 'ఖాతా ప్రొఫైల్ సేవ్ చేయబడింది.'));
    } catch (err: any) {
      setProfileMsg(err?.message || 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 8) {
      setPwMsg('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const client = await initSupabaseClient();
      if (!client || !userEmail) {
        setPwMsg('Account service is unavailable. Please try again.');
        return;
      }
      const { error: reauthErr } = await client.auth.signInWithPassword({
        email: userEmail,
        password: currentPassword,
      });
      if (reauthErr) {
        setPwMsg('Current password is incorrect.');
        return;
      }
      const { error: updateErr } = await client.auth.updateUser({
        password: newPassword,
        current_password: currentPassword,
      } as Record<string, unknown> as { password: string });
      if (updateErr) {
        const msg = String((updateErr as { message?: string })?.message || '').toLowerCase();
        if (msg.includes('current password') || msg.includes('invalid')) {
          setPwMsg('Current password is incorrect.');
        } else if (msg.includes('different')) {
          setPwMsg('New password must be different from your current password.');
        } else if (msg.includes('weak') || msg.includes('character')) {
          setPwMsg('Please choose a stronger password (at least 8 characters with letters and numbers).');
        } else {
          setPwMsg('Unable to update password right now.');
        }
        return;
      }
      await client.auth.signOut({ scope: 'others' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg('Password updated. Other sessions have been signed out.');
    } catch {
      setPwMsg('Unable to update password right now.');
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form onSubmit={handleSaveProfile} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-[#D4AF37]" />
          <h3 className="text-base font-bold text-white">{t('Account Profile', 'ఖాతా ప్రొఫైల్')}</h3>
        </div>
        {profileMsg && <p className="text-xs text-[#ECC86A]">{profileMsg}</p>}
        <div>
          <label className="block text-xs text-[#8E8EA2] mb-1">{t('Full Name', 'పూర్తి పేరు')}</label>
          <input
            type="text"
            required
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-[#8E8EA2] mb-1">{t('Verified Email', 'ధృవీకరించబడిన ఇమెయిల్')}</label>
          <input
            type="email"
            disabled
            value={userEmail}
            className="w-full rounded-lg border border-[#1E1E2B] bg-[#08080A]/60 px-3 py-2 text-xs text-[#8E8EA2]"
          />
        </div>
        <div>
          <label className="block text-xs text-[#8E8EA2] mb-1">{t('Phone Number', 'ఫోన్ నంబర్')}</label>
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
          />
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A] disabled:opacity-50"
        >
          {savingProfile ? t('Saving...', 'సేవ్ అవుతోంది...') : t('Save Profile', 'ప్రొఫైల్ సేవ్ చేయండి')}
        </button>
      </form>

      <form onSubmit={handlePasswordChange} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#D4AF37]" />
          <h3 className="text-base font-bold text-white">{t('Change Password', 'పాస్‌వర్డ్ మార్చండి')}</h3>
        </div>
        {pwMsg && <p className="text-xs text-[#ECC86A]">{pwMsg}</p>}
        <input
          type="password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder={t('Current password', 'ప్రస్తుత పాస్‌వర్డ్')}
          className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
        />
        <input
          type="password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder={t('New password (8+ characters)', 'కొత్త పాస్‌వర్డ్ (8+ అక్షరాలు)')}
          className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
        />
        <input
          type="password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder={t('Confirm new password', 'కొత్త పాస్‌వర్డ్ నిర్ధారించండి')}
          className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
        />
        <button
          type="submit"
          disabled={pwBusy}
          className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A] disabled:opacity-50"
        >
          {pwBusy ? t('Updating...', 'అప్‌డేట్ అవుతోంది...') : t('Update Password', 'పాస్‌వర్డ్ మార్చండి')}
        </button>
      </form>
    </div>
  );
}
