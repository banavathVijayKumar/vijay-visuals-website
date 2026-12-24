// ============================================================================
// src/components/customer/CustomerDashboard.tsx
// Tenant-scoped Customer Business Dashboard (mobile drawer + desktop sidebar).
// White-label: zero Platform Owner tools or synthetic/placeholder records.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  CreditCard,
  Globe,
  Headphones,
  Layout,
  Lock,
  Menu,
  Package,
  Palette,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { PackageLimitEngine } from './PackageLimitEngine';
import { ProductManager } from './ProductManager';
import { OrderManager } from './OrderManager';
import {
  CustomerAccountPanel,
  CustomerAiToolsPanel,
  CustomerAnalyticsPanel,
  CustomerBillingInvoicesPanel,
  CustomerBookingSummary,
  CustomerBookingsEnquiriesPanel,
  CustomerCustomersPanel,
  CustomerDashboardStats,
  CustomerDomainsHostingPanel,
  CustomerEnquirySummary,
  CustomerNotificationsPanel,
  CustomerOrderSummary,
  CustomerOverviewPanel,
  CustomerSupportPanel,
  CustomerTemplatesPanel,
  CustomerWebsiteSummary,
  CustomerWebsitesPanel,
} from './CustomerDashboardModules';
import { TenantRecord } from '../../types/platform';

export const PACKAGE_TIER_ORDER: Record<string, number> = {
  'free-start': 0,
  starter: 1,
  'starter-preview': 1,
  'starter-website': 1,
  business: 2,
  'business-website': 2,
  'website-only': 2,
  ecommerce: 3,
  'ecommerce-website': 3,
  'website-plus-pwa': 3,
  'custom-dev-enterprise': 3,
  'portal-cinebharat-premium': 3,
  premium: 3,
  enterprise: 3,
};

interface DashboardSection {
  id: string;
  title: string;
  te: string;
  icon: React.ElementType;
  minTier: number;
  lockedMessage: string;
  lockedMessageTe: string;
}

const DASHBOARD_SECTIONS: DashboardSection[] = [
  {
    id: 'overview',
    title: 'Overview',
    te: 'సారాంశం',
    icon: Layout,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'websites',
    title: 'My Website',
    te: 'నా వెబ్‌సైట్',
    icon: Store,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'templates',
    title: 'Templates',
    te: 'టెంప్లేట్‌లు',
    icon: Palette,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'products',
    title: 'Products & Services',
    te: 'ఉత్పత్తులు & సేవలు',
    icon: Package,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'orders',
    title: 'Orders & Sales',
    te: 'ఆర్డర్లు & అమ్మకాలు',
    icon: ShoppingBag,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'customers',
    title: 'My Customers',
    te: 'నా కస్టమర్లు',
    icon: Users,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'bookings',
    title: 'Bookings & Enquiries',
    te: 'బుకింగ్స్ & విచారణలు',
    icon: Calendar,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'billing',
    title: 'Payments & Invoices',
    te: 'చెల్లింపులు & ఇన్వాయిస్‌లు',
    icon: CreditCard,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'analytics',
    title: 'Analytics',
    te: 'విశ్లేషణ',
    icon: BarChart3,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'domains',
    title: 'Domain & Hosting',
    te: 'డొమైన్ & హోస్టింగ్',
    icon: Globe,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'ai_tools',
    title: 'AI Tools & Credits',
    te: 'AI సాధనాలు & క్రెడిట్లు',
    icon: Sparkles,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'notifications',
    title: 'Notifications',
    te: 'నోటిఫికేషన్లు',
    icon: Bell,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'package',
    title: 'Package & Plan',
    te: 'ప్యాకేజీ & ప్లాన్',
    icon: Briefcase,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'support',
    title: 'Support',
    te: 'సపోర్ట్',
    icon: Headphones,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'settings',
    title: 'Account Settings',
    te: 'ఖాతా సెట్టింగ్స్',
    icon: Settings,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
];

export const tierLabel = (code: string): { en: string; te: string } => {
  const labels: Record<string, { en: string; te: string }> = {
    'free-start': { en: 'Free Start', te: 'ఉచిత ప్లాన్' },
    'starter-website': { en: 'Starter', te: 'స్టార్టర్' },
    'business-website': { en: 'Gold / Business', te: 'గోల్డ్ / బిజినెస్' },
    'ecommerce-website': { en: 'Premium / E-Commerce', te: 'ప్రీమియం / ఈ-కామర్స్' },
    'website-pwa': { en: 'Website + PWA', te: 'వెబ్‌సైట్ + PWA' },
    'portal-cinebharat-premium': { en: 'CineBharat Portal', te: 'సినీభారత్ పోర్టల్' },
    'enterprise-ai': { en: 'Enterprise', te: 'ఎంటర్‌ప్రైజ్' },
  };
  return labels[code] ?? labels['free-start'];
};

interface CustomerDashboardProps {
  lang?: string;
  onOpenStorefront?: (slug: string) => void;
  onOpenEditor?: (tenant: TenantRecord) => void;
  onOpenBuilder?: (tenantId?: number) => void;
  onUpgrade?: () => void;
}

export function CustomerDashboard({
  lang = 'en',
  onOpenStorefront,
  onOpenEditor,
  onOpenBuilder,
  onUpgrade,
}: CustomerDashboardProps) {
  const [stats, setStats] = useState<CustomerDashboardStats>({
    totalWebsites: 0,
    publishedWebsites: 0,
    totalProducts: 0,
    totalOrders: 0,
    totalRevenue: 0,
  });
  const { profile, loading: authLoading, openAuthModal, refreshProfile } = useAuth();
  const isAuthed = Boolean(profile);
  const [websites, setWebsites] = useState<CustomerWebsiteSummary[]>([]);
  const [selectedWebsiteId, setSelectedWebsiteId] = useState<string>('');
  const [orders, setOrders] = useState<CustomerOrderSummary[]>([]);
  const [bookings, setBookings] = useState<CustomerBookingSummary[]>([]);
  const [enquiries, setEnquiries] = useState<CustomerEnquirySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userPackage, setUserPackage] = useState<string>('free-start');

  const [draftCreating, setDraftCreating] = useState(false);
  const [draftCreated, setDraftCreated] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [draftResult, setDraftResult] = useState<{
    websiteId: string;
    publicSlug: string;
    businessName: string;
    status: string;
    publishedAt: string | null;
  } | null>(null);

  const tierOf = (code: string): number => PACKAGE_TIER_ORDER[code] ?? 0;

  const loadDashboard = useCallback(async () => {
    if (authLoading) return;
    if (!isAuthed) {
      setWebsites([]);
      setOrders([]);
      setBookings([]);
      setEnquiries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        user: { id: string; email: string; fullName: string; role: string };
        websites: CustomerWebsiteSummary[];
      }>('/api/customer/dashboard');

      if (res.ok && res.websites) {
        setWebsites(res.websites);
        setSelectedWebsiteId((prev) =>
          res.websites.some((w) => w.websiteId === prev)
            ? prev
            : (res.websites[0]?.websiteId || '')
        );
        const bestCode = res.websites.reduce(
          (best, w) => (tierOf(w.packageCode) > tierOf(best) ? w.packageCode : best),
          'free-start'
        );
        setUserPackage(bestCode);
        setStats({
          totalWebsites: res.websites.length,
          publishedWebsites: res.websites.filter((w) => w.published).length,
          totalProducts: res.websites.reduce((sum, w) => sum + Number(w.productCount || 0), 0),
          totalOrders: res.websites.reduce((sum, w) => sum + Number(w.orderCount || 0), 0),
          totalRevenue: res.websites.reduce((sum, w) => sum + Number(w.totalRevenue || 0), 0),
        });
      } else {
        setError('Failed to load dashboard data.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthed]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const activeWebsite = useMemo(
    () => websites.find((w) => w.websiteId === selectedWebsiteId) || websites[0] || null,
    [websites, selectedWebsiteId]
  );

  const loadTenantActivity = useCallback(async () => {
    if (!isAuthed || !activeWebsite) {
      setOrders([]);
      setBookings([]);
      setEnquiries([]);
      return;
    }
    const reqs: Promise<void>[] = [
      apiFetch<{ ok?: boolean; orders?: CustomerOrderSummary[] }>(
        `/api/customer/orders?websiteId=${encodeURIComponent(activeWebsite.websiteId)}`
      )
        .then((res) => setOrders(Array.isArray(res.orders) ? res.orders : []))
        .catch(() => setOrders([])),
    ];
    if (activeWebsite.id) {
      reqs.push(
        apiFetch<{ appointments?: CustomerBookingSummary[] }>(
          `/api/owner/tenants/${activeWebsite.id}/appointments`
        )
          .then((res) => setBookings(Array.isArray(res.appointments) ? res.appointments : []))
          .catch(() => setBookings([])),
        apiFetch<{ enquiries?: CustomerEnquirySummary[] }>(
          `/api/owner/tenants/${activeWebsite.id}/enquiries`
        )
          .then((res) => setEnquiries(Array.isArray(res.enquiries) ? res.enquiries : []))
          .catch(() => setEnquiries([]))
      );
    } else {
      setBookings([]);
      setEnquiries([]);
    }
    await Promise.all(reqs);
  }, [isAuthed, activeWebsite]);

  useEffect(() => {
    void loadTenantActivity();
  }, [loadTenantActivity]);

  const createFreeDraft = useCallback(async () => {
    if (draftCreating || draftCreated) return;
    setDraftCreating(true);
    setDraftError(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        draft: {
          websiteId: string;
          publicSlug: string;
          businessName: string;
          status: string;
          publishedAt: string | null;
        };
      }>('/api/customer/website-draft/create', {
        method: 'POST',
        body: JSON.stringify({
          business_name: 'My Clothing Store',
          template_id: 'tpl-clothing-store',
        }),
      });
      if (!res.ok) throw new Error(res.message || 'Draft creation failed.');
      setDraftCreated(true);
      setDraftResult({
        websiteId: res.draft.websiteId,
        publicSlug: res.draft.publicSlug,
        businessName: res.draft.businessName,
        status: res.draft.status,
        publishedAt: res.draft.publishedAt,
      });
      await loadDashboard();
    } catch (err: any) {
      setDraftError(err?.message || 'Draft creation failed.');
    } finally {
      setDraftCreating(false);
    }
  }, [draftCreating, draftCreated, loadDashboard]);

  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const currentTier = useMemo(() => tierOf(userPackage), [userPackage]);
  const currentSection =
    DASHBOARD_SECTIONS.find((s) => s.id === activeSection) || DASHBOARD_SECTIONS[0];
  const isSectionLocked = (section: DashboardSection) => currentTier < section.minTier;

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#08080A] text-sm text-[#8E8EA2]">
        {t('Loading your business dashboard...', 'మీ వ్యాపార డ్యాష్‌బోర్డ్ లోడ్ అవుతోంది...')}
      </div>
    );
  }

  if (!isAuthed) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-[#E8E8ED]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#D4AF37]/30 bg-[#14141E] text-[#D4AF37]">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="text-lg font-bold text-white">{t('Customer Sign-In Required', 'కస్టమర్ లాగిన్ అవసరం')}</h2>
        <p className="mt-2 text-xs text-[#8E8EA2]">
          {t(
            'Your websites, orders, and package details are private. Sign in with your customer account to continue.',
            'మీ వెబ్‌సైట్లు, ఆర్డర్లు మరియు ప్యాకేజీ వివరాలు సురక్షితం. కొనసాగడానికి మీ ఖాతాతో సైన్ ఇన్ చేయండి.'
          )}
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('signin')}
          className="mt-5 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A]"
        >
          {t('Sign In', 'సైన్ ఇన్')}
        </button>
      </div>
    );
  }

  const renderSection = () => {
    if (isSectionLocked(currentSection)) {
      return (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-8 text-center">
          <Lock className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]" />
          <h3 className="text-base font-bold text-white">{t(currentSection.title, currentSection.te)}</h3>
          <p className="mt-2 text-xs text-[#8E8EA2]">{t(currentSection.lockedMessage, currentSection.lockedMessageTe)}</p>
          <button
            type="button"
            onClick={() => (onUpgrade ? onUpgrade() : setActiveSection('package'))}
            className="mt-4 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A]"
          >
            {t('View Packages', 'ప్యాకేజీలు చూడండి')}
          </button>
        </div>
      );
    }

    switch (currentSection.id) {
      case 'overview':
        return (
          <CustomerOverviewPanel
            lang={lang}
            profileName={profile?.name || profile?.email || ''}
            activeWebsite={activeWebsite}
            websites={websites}
            stats={stats}
            orders={orders}
            bookings={bookings}
            enquiries={enquiries}
            onNavigateSection={setActiveSection}
            onOpenStorefront={onOpenStorefront}
            onOpenEditor={onOpenEditor}
            onOpenBuilder={onOpenBuilder}
          />
        );
      case 'websites':
        return (
          <CustomerWebsitesPanel
            lang={lang}
            websites={websites}
            onRefresh={loadDashboard}
            onOpenStorefront={onOpenStorefront}
            onOpenEditor={onOpenEditor}
            onOpenBuilder={onOpenBuilder}
          />
        );
      case 'templates':
        return (
          <CustomerTemplatesPanel
            lang={lang}
            activeWebsite={activeWebsite}
            onOpenBuilder={onOpenBuilder}
            onOpenStorefront={onOpenStorefront}
          />
        );
      case 'products':
        return activeWebsite ? (
          <ProductManager lang={lang} websiteId={activeWebsite.websiteId} />
        ) : (
          <CustomerWebsitesPanel
            lang={lang}
            websites={websites}
            onRefresh={loadDashboard}
            onOpenStorefront={onOpenStorefront}
            onOpenEditor={onOpenEditor}
            onOpenBuilder={onOpenBuilder}
          />
        );
      case 'orders':
        return activeWebsite ? (
          <OrderManager lang={lang} websiteId={activeWebsite.websiteId} />
        ) : (
          <CustomerWebsitesPanel
            lang={lang}
            websites={websites}
            onRefresh={loadDashboard}
            onOpenStorefront={onOpenStorefront}
            onOpenEditor={onOpenEditor}
            onOpenBuilder={onOpenBuilder}
          />
        );
      case 'customers':
        return (
          <CustomerCustomersPanel lang={lang} tenantId={activeWebsite?.id} orders={orders} />
        );
      case 'bookings':
        return (
          <CustomerBookingsEnquiriesPanel
            lang={lang}
            tenantId={activeWebsite?.id}
            bookings={bookings}
            enquiries={enquiries}
            onReload={loadTenantActivity}
          />
        );
      case 'billing':
        return <CustomerBillingInvoicesPanel lang={lang} websites={websites} />;
      case 'analytics':
        return (
          <CustomerAnalyticsPanel
            lang={lang}
            websites={websites}
            orders={orders}
            bookings={bookings}
            enquiries={enquiries}
          />
        );
      case 'domains':
        return (
          <CustomerDomainsHostingPanel
            lang={lang}
            websites={websites}
            activeWebsite={activeWebsite}
            onOpenBuilder={onOpenBuilder}
          />
        );
      case 'ai_tools':
        return <CustomerAiToolsPanel lang={lang} activeWebsite={activeWebsite} />;
      case 'notifications':
        return (
          <CustomerNotificationsPanel
            lang={lang}
            orders={orders}
            bookings={bookings}
            enquiries={enquiries}
            onNavigate={(sec) => setActiveSection(sec)}
          />
        );
      case 'package':
        return (
          <PackageLimitEngine
            lang={lang}
            currentPackage={activeWebsite?.packageCode || userPackage}
            usage={{
              websites: websites.length,
              pages: websites.length * 5,
              products: stats.totalProducts,
              orders_monthly: stats.totalOrders,
              storage: websites.length * 0.25,
              team_members: 1,
            }}
            onUpgrade={onUpgrade || (() => setActiveSection('billing'))}
          />
        );
      case 'support':
        return <CustomerSupportPanel lang={lang} activeWebsite={activeWebsite} />;
      case 'settings':
        return (
          <CustomerAccountPanel
            lang={lang}
            userEmail={profile?.email || ''}
            userName={profile?.name || ''}
            userPhone={profile?.phone || ''}
            onProfileSaved={refreshProfile}
          />
        );
      default:
        return null;
    }
  };

  const pendingNotifications = orders.filter((o) => o.status === 'placed').length + enquiries.length;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#08080A] text-[#E8E8ED]">
      {/* Mobile Top Bar & Drawer */}
      <div className="md:hidden sticky top-0 z-30 border-b border-[#1A1A24] bg-[#0D0D14]/95 backdrop-blur">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle dashboard navigation"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#242433] bg-[#14141E] text-white"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {activeWebsite?.businessName || t('Customer Dashboard', 'కస్టమర్ డ్యాష్‌బోర్డ్')}
              </p>
              <p className="text-[10px] text-[#8E8EA2] truncate">
                {t(currentSection.title, currentSection.te)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            aria-label="Refresh dashboard"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#242433] text-[#D4AF37]"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Quick Pill Nav on Mobile */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-2.5">
          {DASHBOARD_SECTIONS.map((sec) => {
            const active = activeSection === sec.id;
            return (
              <button
                key={`mob-pill-${sec.id}`}
                type="button"
                onClick={() => {
                  setActiveSection(sec.id);
                  setMobileMenuOpen(false);
                }}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#D4AF37] text-[#08080A]'
                    : 'border border-[#242433] bg-[#111119] text-[#A7A7BA]'
                }`}
              >
                {t(sec.title, sec.te)}
              </button>
            );
          })}
        </div>

        {mobileMenuOpen && (
          <nav className="border-t border-[#1A1A24] bg-[#0B0B10] px-4 py-3 grid grid-cols-2 gap-2">
            {DASHBOARD_SECTIONS.map((sec) => (
              <button
                key={`mob-drawer-${sec.id}`}
                type="button"
                onClick={() => {
                  setActiveSection(sec.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  activeSection === sec.id
                    ? 'bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/40'
                    : 'bg-[#12121B] text-[#C8C8D8]'
                }`}
              >
                <sec.icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t(sec.title, sec.te)}</span>
              </button>
            ))}
          </nav>
        )}
      </div>

      {/* Main Layout */}
      <div className="flex">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-[#1A1A24] bg-[#0D0D14] min-h-screen">
          <div className="p-5 border-b border-[#1A1A24]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D4AF37]/20 text-xs font-bold text-[#D4AF37]">
                {(activeWebsite?.businessName || profile?.name || 'B').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {activeWebsite?.businessName || t('Business Portal', 'వ్యాపార పోర్టల్')}
                </p>
                <p className="text-[10px] text-[#8E8EA2] truncate">
                  {tierLabel(activeWebsite?.packageCode || userPackage)[lang === 'te' ? 'te' : 'en']}
                </p>
              </div>
            </div>
            {websites.length > 1 && (
              <select
                value={selectedWebsiteId}
                onChange={(e) => setSelectedWebsiteId(e.target.value)}
                aria-label="Select website"
                className="mt-3 w-full rounded-lg border border-[#242433] bg-[#08080A] px-2.5 py-1.5 text-xs text-white"
              >
                {websites.map((w) => (
                  <option key={w.websiteId} value={w.websiteId}>
                    {w.businessName}
                  </option>
                ))}
              </select>
            )}
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {DASHBOARD_SECTIONS.map((sec) => {
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30'
                      : 'text-[#A7A7BA] hover:bg-[#14141F] hover:text-white'
                  }`}
                >
                  <sec.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t(sec.title, sec.te)}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-[#1A1A24] text-xs space-y-2">
            <p className="text-[#8E8EA2] truncate">{profile?.email}</p>
            {!draftCreated && websites.length === 0 && (
              <button
                type="button"
                onClick={createFreeDraft}
                disabled={draftCreating}
                className="w-full rounded-lg bg-[#D4AF37] py-2 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A] disabled:opacity-50"
              >
                {draftCreating ? 'Creating draft…' : 'Create My Free Draft'}
              </button>
            )}
          </div>
        </aside>

        {/* Content Pane */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl">
          <div className="hidden md:flex items-center justify-between pb-5 mb-6 border-b border-[#1A1A24]">
            <div>
              <h1 className="text-xl font-bold text-white">{t(currentSection.title, currentSection.te)}</h1>
              <p className="text-xs text-[#8E8EA2]">
                {activeWebsite
                  ? `${activeWebsite.businessName} · ${activeWebsite.published ? t('Live', 'లైవ్') : t('Draft', 'డ్రాఫ్ట్')}`
                  : t('Manage your business website, products, orders, and account.', 'మీ వెబ్‌సైట్, ఉత్పత్తులు, ఆర్డర్లు మరియు ఖాతాను నిర్వహించండి.')}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveSection('notifications')}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#242433] bg-[#0D0D14] text-[#A7A7BA] hover:text-white"
                aria-label="Store notifications"
              >
                <Bell className="h-4 w-4" />
                {pendingNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-[#D4AF37] px-1.5 text-[10px] font-bold text-[#08080A]">
                    {pendingNotifications}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  void loadDashboard();
                  void loadTenantActivity();
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#242433] bg-[#0D0D14] px-3 text-xs text-[#A7A7BA] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('Refresh', 'రీఫ్రెష్')}
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {draftError && (
            <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
              {draftError}
            </div>
          )}

          {draftCreated && draftResult && (
            <div className="mb-4 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-3 text-xs">
              <p className="font-semibold text-[#D4AF37]">Draft Created: {draftResult.businessName}</p>
              <p className="text-[#A7A7BA]">
                ID: {draftResult.websiteId} · Slug: {draftResult.publicSlug} · Status: {draftResult.status}
              </p>
            </div>
          )}

          {renderSection()}
        </main>
      </div>
    </div>
  );
}
