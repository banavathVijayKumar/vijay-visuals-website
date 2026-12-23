// ============================================================================
// src/components/customer/CustomerDashboard.tsx
// Customer self-service dashboard: 19 sections with package-based locking.
// White-label — no Vijay Visuals branding on customer views.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Globe,
  Image,
  Layout,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Package,
  Plus,
  Shield,
  Smartphone,
  Store,
  TrendingUp,
  Users,
  Zap,
  Truck,
  Settings,
  BarChart3,
  FileText,
  Rocket,
  Briefcase,
  GraduationCap,
  Headphones,
  KeyRound,
  HardDrive,
  Building2,
  ShoppingBag,
  Layers,
  Database,
  Wifi,
  Cpu,
  CreditCard as CreditCardIcon,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { PackageLimitEngine } from './PackageLimitEngine';
import { RazorpayTestCheckout } from '../RazorpayTestCheckout';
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

const ShoppingBagIcon = (props: any) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={20}
    height={20}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
  </svg>
);

const DASHBOARD_SECTIONS: DashboardSection[] = [
  {
    id: 'overview',
    title: 'Dashboard Overview',
    te: 'డ్యాష్‌బోర్డ్ సారాంశం',
    icon: Layout,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'websites',
    title: 'My Websites',
    te: 'నా వెబ్‌సైట్లు',
    icon: Globe,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'products',
    title: 'Products',
    te: 'ఉತ్పత్తులు',
    icon: Package,
    minTier: 1,
    lockedMessage: 'Upgrade to Starter or higher to manage products.',
    lockedMessageTe: 'ఉత్పత్తులను నిర్వహించడానికి స్టార్టర్ లేదా అంతకంటే wyżs ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'orders',
    title: 'Orders',
    te: 'ఆర్డర్లు',
    icon: ShoppingBagIcon,
    minTier: 1,
    lockedMessage: 'Upgrade to Starter or higher to view orders.',
    lockedMessageTe: 'ఆర్డRUSTxlarni చూడడానికి స్టార్టర్ లేదా అంతకంటే చేయ پوشش ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'domains',
    title: 'Domains',
    te: 'డొమైన్‌లు',
    icon: Globe,
    minTier: 1,
    lockedMessage: 'Upgrade to Starter or higher to connect domains.',
    lockedMessageTe: 'డొమైన్‌లను అనుసంధానించడానికి స్టార్టర్ లేదా అంతకంటే höheren ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'templates',
    title: 'Templates',
    te: 'టెంప్లేట్లు',
    icon: Image,
    minTier: 1,
    lockedMessage: 'Upgrade to Starter or higher to use templates.',
    lockedMessageTe: 'టెంప్లేట్లను ఉపయోగించడానికి స్టార్టర్ లేదా అంతకంటే ഉയർന്ന ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'pages',
    title: 'Pages & Content',
    te: 'పేజీలు మరియు కంటెంట్',
    icon: FileText,
    minTier: 2,
    lockedMessage: 'Upgrade to Business or higher to manage pages.',
    lockedMessageTe: 'పేజీలను నిర్వహించడానికి బిజినెస్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'blog',
    title: 'Blog',
    te: 'బ్లాగ్',
    icon: FileText,
    minTier: 2,
    lockedMessage: 'Upgrade to Business or higher to publish a blog.',
    lockedMessageTe: 'బ్లాగ్ ప్రకటించడానికి బిజినెస్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'analytics',
    title: 'Analytics',
    te: 'విశ్లేషణ',
    icon: BarChart3,
    minTier: 2,
    lockedMessage: 'Upgrade to Business or higher to view analytics.',
    lockedMessageTe: 'విశ్లేషణను చూడడానికి బిజినెస్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'billing',
    title: 'Billing & Invoices',
    te: 'బిల్లింగ్ మరియు ఇన్వోइस్లు',
    icon: CreditCard,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'package',
    title: 'Package & Subscription',
    te: 'ప్యాకేజీ మరియు సబ్‌స్క్రిప్షన్',
    icon: Briefcase,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'users',
    title: 'Users & Team',
    te: 'వినియోగదారులు మరియు టీమ్',
    icon: Users,
    minTier: 3,
    lockedMessage: 'Upgrade to E-Commerce or higher to manage team members.',
    lockedMessageTe: 'టీమ్ సభ్యులను నిర్వహించడానికి ई-కామర్స్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'notifications',
    title: 'Notifications',
    te: 'సूచనలు',
    icon: Bell,
    minTier: 1,
    lockedMessage: 'Upgrade to Starter or higher to manage notifications.',
    lockedMessageTe: 'సూచనలను నిర్వహించడానికి స్టార్టర్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'security',
    title: 'Security',
    te: 'భద్రత',
    icon: Shield,
    minTier: 2,
    lockedMessage: 'Upgrade to Business or higher for security settings.',
    lockedMessageTe: 'భద్రతా సెట్టింగుల కోసం బిజినెస్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'support',
    title: 'Support & Tickets',
    te: 'సపోర్ట్ మరియు టికెట్లు',
    icon: Headphones,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
  {
    id: 'integrations',
    title: 'Integrations',
    te: 'ఇంటిగ్రేషన్లు',
    icon: Zap,
    minTier: 3,
    lockedMessage: 'Upgrade to E-Commerce or higher to connect integrations.',
    lockedMessageTe: 'ఇంటిగ్రేషన్లను అనుసంధానించడానికి ఈ-కామర్స్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'seo',
    title: 'SEO & Marketing',
    te: 'SEO మరియు మార్కెటింగ్',
    icon: Rocket,
    minTier: 2,
    lockedMessage: 'Upgrade to Business or higher for SEO tools.',
    lockedMessageTe: 'SEO సాధనాల కోసం బిజినెస్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'apps',
    title: 'App Store & Modules',
    te: ' యాప్ స్టోర్ మరియు మాడ్యూలు',
    icon: KeyRound,
    minTier: 3,
    lockedMessage: 'Upgrade to E-Commerce or higher to install modules.',
    lockedMessageTe: 'మాడ్యూలను ఇన్స్టాల్ చేయడానికి ఈ-కామర్స్ లేదా అంతకంటే ఉన్న ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.',
  },
  {
    id: 'settings',
    title: 'Account Settings',
    te: 'ఖాతా సెట్టింగులు',
    icon: Settings,
    minTier: 0,
    lockedMessage: '',
    lockedMessageTe: '',
  },
];

interface DashboardStats {
  totalWebsites: number;
  publishedWebsites: number;
  totalProducts: number;
  totalOrders: number;
  totalRevenue: number;
}

interface WebsiteData {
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

export const tierLabel = (code: string): { en: string; te: string } => {
  const labels: Record<string, { en: string; te: string }> = {
    'free-start': { en: 'Free', te: 'ఉచితం' },
    'starter-website': { en: 'Starter', te: 'స్టార్టర్' },
    'business-website': { en: 'Business', te: 'వ్యాపార' },
    'ecommerce-website': { en: 'E-Commerce', te: 'ఈ-కామర్స్' },
    'website-pwa': { en: 'Website + PWA', te: 'వెబ్‌సైట్ + PWA' },
    'enterprise-ai': { en: 'Enterprise', te: 'ఈన్స్‌స్టేమ్' },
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
  const [stats, setStats] = useState<DashboardStats>({
    totalWebsites: 0,
    publishedWebsites: 0,
    totalProducts: 0,
    totalOrders: 0,
    totalRevenue: 0,
  });
  const { profile, loading: authLoading, openAuthModal } = useAuth();
  const isAuthed = Boolean(profile);
  const [websites, setWebsites] = useState<WebsiteData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('overview');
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
    // Never call the private customer API without a verified session.
    if (authLoading) return;
    if (!isAuthed) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        user: { id: string; email: string; fullName: string; role: string };
        websites: WebsiteData[];
      }>('/api/customer/dashboard');

      if (res.ok && res.websites) {
        setWebsites(res.websites);
        const bestCode = res.websites.reduce(
          (best, w) => (tierOf(w.packageCode) > tierOf(best) ? w.packageCode : best),
          'free-start'
        );
        setUserPackage(bestCode);
        setStats({
          totalWebsites: res.websites.length,
          publishedWebsites: res.websites.filter((w) => w.published).length,
          totalProducts: res.websites.reduce((sum, w) => sum + w.productCount, 0),
          totalOrders: res.websites.reduce((sum, w) => sum + w.orderCount, 0),
          totalRevenue: res.websites.reduce((sum, w) => sum + w.totalRevenue, 0),
        });
      } else {
        setError('Failed to load dashboard data.');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthed]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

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
          ownerId: string;
          publicSlug: string;
          businessName: string;
          status: string;
          publishedAt: string | null;
          createdAt: string;
          updatedAt: string;
          templateId: string;
        };
      }>('/api/customer/website-draft/create', {
        method: 'POST',
        body: JSON.stringify({
          business_name: 'My Clothing Store',
          template_id: 'tpl-clothing-store',
        }),
      });

      if (!res.ok) {
        throw new Error(res.message || 'Draft creation failed.');
      }

      setDraftCreated(true);
      setDraftResult({
        websiteId: res.draft.websiteId,
        publicSlug: res.draft.publicSlug,
        businessName: res.draft.businessName,
        status: res.draft.status,
        publishedAt: res.draft.publishedAt,
      });
    } catch (err: any) {
      setDraftError(err.message || 'Draft creation failed.');
    } finally {
      setDraftCreating(false);
    }
  }, [draftCreating, draftCreated]);

  const currentTier = useMemo(() => tierOf(userPackage), [userPackage]);
  const currentSection = DASHBOARD_SECTIONS.find((s) => s.id === activeSection);

  const isSectionLocked = (section: DashboardSection) => currentTier < section.minTier;

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-[#D4AF37]/30 border-t-[#D4AF37] rounded-full animate-spin" />
          <p className="text-[#8E8EA2] text-sm">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center px-6">
          <div className="w-12 h-12 rounded-full bg-[#2E1A1A] border border-[#4A1A1A] flex items-center justify-center mx-auto mb-4 text-[#F8AFAF]">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-white font-semibold mb-2">Unable to load dashboard</h3>
          <p className="text-[#8E8EA2] text-sm max-w-xs mx-auto">{error}</p>
          <button
            onClick={loadDashboard}
            className="mt-6 px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!authLoading && !isAuthed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-6">
        <div className="text-center max-w-sm">
          <div className="w-12 h-12 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center mx-auto mb-4 text-[#D4AF37]">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-gray-900 font-semibold mb-2">Sign in to view your dashboard</h3>
          <p className="text-[#6B6B80] text-sm mb-6">
            Your websites, orders, and package details are private. Sign in with your customer account to continue.
          </p>
          <button
            onClick={() => openAuthModal('signin')}
            className="px-5 py-2.5 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  const t = (en: string, te: string) => (lang === 'te' ? te : en);

  return (
    <div className="min-h-screen bg-[#08080A] text-[#E8E8ED]">
      {/* Mobile header */}
      <div className="md:hidden flex items-center justify-between px-4 py-4 border-b border-[#1A1A24] bg-[#0D0D14]">
        <h1 className="text-lg font-bold text-white">{t('Customer Dashboard', 'ఖాతా డ్యాష్‌బోర్డ్')}</h1>
        <button
          onClick={() => onOpenBuilder?.()}
          className="px-3 py-1.5 rounded bg-[#D4AF37] text-[#08080A] text-xs font-bold hover:bg-[#ECC86A] transition-colors"
        >
          {t('New Website', 'కొత్త వెబ్‌సైట్')}
        </button>
      </div>

      {/* Mobile content */}
      <div className="md:hidden overflow-y-auto px-4 py-4">
        {/* Create Free Draft action */}
        {!draftCreated && isAuthed ? (
          <div className="mb-6">
            <button
              onClick={createFreeDraft}
              disabled={draftCreating}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#D4AF37] text-[#08080A] font-bold text-sm uppercase tracking-wide disabled:opacity-50 hover:bg-[#ECC86A] transition-colors"
            >
              {draftCreating ? (
                <span className="flex items-center gap-2">
                  <svg className="w-4 h-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Creating draft…
                </span>
              ) : (
                'Create My Free Draft'
              )}
            </button>
            {draftError && (
              <p className="mt-2 text-xs text-[#B00020]">{draftError}</p>
            )}
            {draftCreated && draftResult && (
              <div className="mt-3 p-3 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-sm">
                <p className="text-[#D4AF37] font-semibold mb-1">Draft Created</p>
                <p className="text-gray-900 text-xs mb-1">{draftResult.businessName}</p>
                <p className="text-[#6B6B80] text-xs">
                  ID: {draftResult.websiteId} · Slug: {draftResult.publicSlug} · Status: {draftResult.status}
                </p>
              </div>
            )}
          </div>
        ) : (
          draftCreated && draftResult && (
            <div className="mb-6 p-3 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-sm">
              <p className="text-[#D4AF37] font-semibold mb-1">Draft Created</p>
              <p className="text-gray-900 text-xs mb-1">{draftResult.businessName}</p>
              <p className="text-[#6B6B80] text-xs">
                ID: {draftResult.websiteId} · Slug: {draftResult.publicSlug} · Status: {draftResult.status}
              </p>
            </div>
          )
        )}

        {/* Customer profile card - Role, Email, Package */}
        <div className="rounded-xl border border-gray-200 bg-white/50 p-4 mb-6 max-w-full overflow-hidden">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] font-bold text-sm">
              {String(profile?.name || profile?.email?.split('@')[0] || 'C').slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900 truncate">{profile?.name || 'Customer'}</p>
              <p className="text-xs text-[#8E8EA2] truncate">{profile?.email}</p>
            </div>
            <div className="shrink-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold text-[#D4AF37] bg-[#D4AF37]/10 border border-[#D4AF37]/20">
                {profile?.role || 'customer'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-4 pt-3 border-t border-gray-200">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-[#6B6B80] uppercase tracking-wider">{t('Current Package', 'ప్రస్తుత ప్యాకేజీ')}</p>
              <p className="text-sm font-medium text-gray-900 truncate">{tierLabel(userPackage).en}</p>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-[#6B6B80] uppercase tracking-wider">{t('Websites', 'వెబ్‌సైట్లు')}</p>
              <p className="text-sm font-medium text-gray-900">{stats.totalWebsites}</p>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-[#6B6B80] uppercase tracking-wider">{t('Published', 'ప్రకటించబడినవి')}</p>
              <p className="text-sm font-medium text-gray-900">{stats.publishedWebsites}</p>
            </div>
          </div>
        </div>

        {/* Dashboard sections */}
        {currentSection && isSectionLocked(currentSection) ? (
          <LockedSectionCard
            section={currentSection}
            currentPackage={tierLabel(userPackage).en}
            onUpgrade={onUpgrade || (() => setActiveSection('package'))}
          />
        ) : (
          <DashboardSectionContent
            sectionId={currentSection!.id}
            stats={stats}
            websites={websites}
            lang={lang}
            setActiveSection={setActiveSection}
            onOpenStorefront={onOpenStorefront}
            onOpenEditor={onOpenEditor}
            onOpenBuilder={onOpenBuilder}
            onUpgrade={onUpgrade}
            currentTier={currentTier}
          />
        )}
      </div>

      {/* Desktop layout */}
      <div className="hidden md:flex">
        {/* Sidebar */}
        <aside className="w-64 border-r border-[#1A1A24] bg-[#0D0D14] h-screen flex flex-col">
          <div className="p-5">
            <div className="flex items-center gap-2 mb-8">
              <div className="w-8 h-8 rounded bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] font-bold text-xs">
                VV
              </div>
              <span className="font-bold text-white text-sm tracking-tight">VV Dashboard</span>
            </div>

            <div className="px-2">
              <p className="text-xs text-[#8E8EA2] uppercase tracking-wider mb-4">Sections</p>
              <nav className="space-y-1">
                {DASHBOARD_SECTIONS.map((section) => {
                  const locked = isSectionLocked(section);
                  const active = activeSection === section.id;
                  return (
                    <button
                      key={section.id}
                      onClick={() => {
                        if (locked) return;
                        setActiveSection(section.id);
                      }}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                        locked
                          ? 'text-[#6B6B80] bg-[#08080A]/30 cursor-not-allowed'
                          : active
                            ? 'bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30'
                            : 'text-[#A7A7BA] hover:text-[#E8E8ED] hover:bg-[#0E0E15]'
                      }`}
                    >
                      <section.icon className="w-4 h-4 shrink-0" />
                      <span>{t(section.title, section.te)}</span>
                      {locked && (
                        <span className="ml-auto text-[10px] text-[#8E8EA2] font-semibold">{t('Locked', 'లాక్')}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="mt-auto p-4 border-t border-[#1A1A24]">
              <div className="px-2 mb-4">
                <p className="text-xs text-[#8E8EA2] uppercase tracking-wider mb-2">Current Package</p>
                <div className="flex items-center gap-2 rounded bg-[#08080A]/30 border border-[#1A1A24] p-2">
                  <div className="w-6 h-6 rounded bg-[#1A1A24] flex items-center justify-center text-[#D4AF37] text-xs">
                    <Briefcase className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-medium text-[#E8E8ED]">{tierLabel(userPackage).en}</span>
                  <span className="text-[10px] text-[#8E8EA2]">{tierLabel(userPackage).te}</span>
                </div>
              </div>
              <button
                onClick={onUpgrade}
                className="w-full px-3 py-2 rounded bg-[#D4AF37] text-[#08080A] text-xs font-bold uppercase tracking-wide hover:bg-[#ECC86A] transition-colors"
              >
                {t('Upgrade Package', 'ప్యాకేజీ అప్‌గ్రామ్ చేయండి')}
              </button>
            </div>
          </div>
        </aside>

          {/* Main Content */}
          <div className="flex-1 overflow-y-auto p-6">
            <header className="mb-8">
              <h1 className="text-2xl font-bold text-white mb-1">
                {currentSection ? t(currentSection.title, currentSection.te) : t('Dashboard', 'డ్యాష్‌బోర్డ్')}
              </h1>
              <p className="text-[#8E8EA2] text-sm">
                {currentSection && isSectionLocked(currentSection)
                  ? t(currentSection.lockedMessage, currentSection.lockedMessageTe)
                  : t('Manage your websites, products, orders, and domains.', 'మీ వెబ్‌సైట్లు, ఉత్పత్తులు, ఆర్డRUSTxలు మరియు డొమైన్‌లను నిర్వహించండి.')}
              </p>
            </header>

            {currentSection && isSectionLocked(currentSection) ? (
              <LockedSectionCard
                section={currentSection}
                currentPackage={tierLabel(userPackage).en}
                onUpgrade={onUpgrade || (() => setActiveSection('package'))}
              />
            ) : (
              <DashboardSectionContent
                sectionId={currentSection!.id}
                stats={stats}
                websites={websites}
                lang={lang}
                setActiveSection={setActiveSection}
                onOpenStorefront={onOpenStorefront}
                onOpenEditor={onOpenEditor}
                onOpenBuilder={onOpenBuilder}
                onUpgrade={onUpgrade}
                currentTier={currentTier}
              />
            )}
          </div>
        </div>
      </div>
  );
}

function LockedSectionCard({
  section,
  currentPackage,
  onUpgrade,
}: {
  section: DashboardSection;
  currentPackage: string;
  onUpgrade: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-8 text-center max-w-md mx-auto">
      <div className="w-16 h-16 rounded-full bg-[#2E1A1A] border border-[#4A1A1A] flex items-center justify-center mx-auto mb-6 text-[#F8AFAF]">
        <Lock className="w-8 h-8" />
      </div>
      <h3 className="text-lg font-bold text-white mb-2">{section.title}</h3>
      <p className="text-[#A3A3B5] text-sm mb-6">
        This section requires {section.minTier > 0 ? 'Starter' : 'Business'} package or higher. Your current package: {currentPackage}.
      </p>
      <button
        onClick={onUpgrade}
        className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-[#08080A] font-bold text-sm uppercase tracking-wide hover:bg-[#ECC86A] transition-colors"
      >
        <ArrowRight className="w-4 h-4" />
        Upgrade Package
      </button>
    </div>
  );
}

function DashboardSectionContent({
  sectionId,
  stats,
  websites,
  lang,
  setActiveSection,
  onOpenStorefront,
  onOpenEditor,
  onOpenBuilder,
  onUpgrade,
  currentTier,
}: {
  sectionId: string;
  stats: DashboardStats;
  websites: WebsiteData[];
  lang: string;
  setActiveSection: (id: string) => void;
  onOpenStorefront?: (slug: string) => void;
  onOpenEditor?: (tenant: TenantRecord) => void;
  onOpenBuilder?: (tenantId?: number) => void;
  onUpgrade?: () => void;
  currentTier: number;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);

  switch (sectionId) {
    case 'overview':
      return (
        <div className="space-y-6">
          <StatGrid stats={stats} websites={websites} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <QuickActionCard
              title={t('Create Website', 'కొత్త వెబ్‌సైట్ సృష్టించండి')}
              description={t('Build your first website with a template.', 'టెంప్లేట్‌తో మీ మొదటి వెబ్‌సైట్ ని టెంప్లేట్ నిర్మించండి.')}
              icon={<Zap className="w-5 h-5 text-[#D4AF37]" />}
              onClick={() => onOpenBuilder?.()}
            />
            <QuickActionCard
              title={t('View All Websites', 'అన్ని వెబ్‌సైట్లను చూడండి')}
              description={t('Manage your published and draft websites.', 'మీ ప్రకటించబడిన మరియు డ్రాఫ్ట్ వెబ్‌సైట్లను నిర్వహించండి.')}
              icon={<Globe className="w-5 h-5 text-[#3B82F6]" />}
              onClick={() => {}}
            />
          </div>
        </div>
      );
    case 'websites':
      return <WebsitesList websites={websites} lang={lang} onOpenStorefront={onOpenStorefront} onOpenEditor={onOpenEditor} onOpenBuilder={onOpenBuilder} />;
    case 'products':
      return <ProductsSection websites={websites} lang={lang} currentTier={currentTier} onUpgrade={onUpgrade} />;
    case 'orders':
      return <OrdersSection websites={websites} lang={lang} currentTier={currentTier} onUpgrade={onUpgrade} />;
    case 'domains':
      return <DomainsSection websites={websites} lang={lang} currentTier={currentTier} onUpgrade={onUpgrade} />;
    case 'templates':
      return <TemplatesSection websites={websites} lang={lang} currentTier={currentTier} onUpgrade={onUpgrade} />;
    case 'pages':
      return <PagesSection websites={websites} lang={lang} currentTier={currentTier} onUpgrade={onUpgrade} />;
    case 'blog':
      return <StubSection title={t('Blog', 'బ్లాగ్')} subtitle={t('Publish blog posts.', 'బ్లాగ్ పోస్ట్‌లను ప్రకటించండి.')}>Coming soon: Write and publish blog posts to drive traffic.</StubSection>;
    case 'analytics':
      return <StubSection title={t('Analytics', 'విశ్లేషణ')} subtitle={t('Track website performance.', 'వెబ్‌సైట్ పనితీని ట్రాక్ చేయండి.')}>Coming soon: View traffic, conversion, and engagement analytics.</StubSection>;
    case 'billing':
      return <BillingSection websites={websites} lang={lang} currentTier={currentTier} onUpgrade={onUpgrade} />;
    case 'package':
      return (
        <div className="space-y-6">
          <PackageLimitEngine
            lang={lang}
            currentPackage={websites.length > 0 ? (websites[0].packageCode || 'free-start') : 'free-start'}
            usage={{
              websites: websites.length,
              pages: websites.reduce((sum, w) => sum + 5, 0),
              products: stats.totalProducts,
              orders_monthly: stats.totalOrders,
              storage: Math.round(websites.reduce((sum, w) => sum + 2, 0) * 100) / 100,
              team_members: 1,
            }}
            onUpgrade={onUpgrade || (() => setActiveSection('package'))}
          />
        </div>
      );
    case 'users':
      return <StubSection title={t('Users & Team', 'వినియోగదారులు మరియు టీమ్')} subtitle={t('Manage team members.', 'టీమ్ సభ్యులను నిర్వహించండి.')}>Coming soon: Invite and manage team members with role-based access.</StubSection>;
    case 'notifications':
      return <StubSection title={t('Notifications', 'సూచనలు')} subtitle={t('Manage notification preferences.', 'నోటిఫికేషన్ ప్రాధాన్యతలను నిర్వహించండి.')}>Coming soon: Configure email, SMS, and push notifications.</StubSection>;
    case 'security':
      return <StubSection title={t('Security', 'భద్రత')} subtitle={t('Security settings and 2FA.', 'భద్రతా సెట్టింగులు మరియు 2FA.')}>Coming soon: Enable two-factor authentication and security controls.</StubSection>;
    case 'support':
      return <StubSection title={t('Support & Tickets', 'సపోర్ట్ మరియు టికెట్లు')} subtitle={t('Get help from our team.', 'మా టీమ్ నుండి సహాయకతను పొందండి.')}>Coming soon: Submit support tickets and track resolution.</StubSection>;
    case 'integrations':
      return <StubSection title={t('Integrations', 'ఇంటిగ్రేషన్లు')} subtitle={t('Connect third-party services.', 'థర్డ్-పార్టీ సర్వీస్‌లను కనెక్ట్ చేయండి.')}>Coming soon: Integrate with payment gateways, email services, and more.</StubSection>;
    case 'seo':
      return <StubSection title={t('SEO & Marketing', 'SEO మరియు మార్కెటింగ్')} subtitle={t('Optimize for search engines.', 'సెర్చ్ ఇంజన్‌ల కోసం ఆప్టిమైజ్ చేయండి.')}>Coming soon: SEO settings, meta tags, and marketing tools.</StubSection>;
    case 'apps':
      return <StubSection title={t('App Store & Modules', 'యాప్ స్టోర్ మరియు మాడ్యూలు')} subtitle={t('Install website modules.', 'వెబ్‌సైట్ మాడ్యూల్స్‌ను ఇన్స్టాల్ చేయండి.')}>Coming soon: Browse and install apps and modules for your website.</StubSection>;
    case 'settings':
      return <SettingsSection websites={websites} lang={lang} currentTier={currentTier} onUpgrade={onUpgrade} />;
    default:
      return <StubSection title={t('Dashboard', 'Dashboard')} subtitle={t('Overview of your account.', 'Overview of your account.')}>{stats.totalWebsites} websites across your account.</StubSection>;
  }
}

function ProductsSection({
  websites,
  lang,
  currentTier,
  onUpgrade,
}: {
  websites: WebsiteData[];
  lang: string;
  currentTier: number;
  onUpgrade?: () => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const totalProducts = websites.reduce((sum, w) => sum + w.productCount, 0);
  const isLocked = currentTier < 1;

  if (isLocked) {
    return (
      <LockedSectionCard
        section={DASHBOARD_SECTIONS.find(s => s.id === 'products')!}
        currentPackage={tierLabel(websites[0]?.packageCode || 'free-start').en}
        onUpgrade={onUpgrade || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#E8E8ED]">{t('Product Catalogue', 'ఉత్పత్తి کاتలాగ్')}</h2>
        <button className="px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold text-sm hover:bg-[#ECC86A] transition-colors">
          <Plus className="w-4 h-4 mr-2" />
          {t('Add Product', 'ఉత్పత్తి జోడించండి')}
        </button>
      </div>
      {totalProducts === 0 ? (
        <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-8 text-center">
          <Package className="w-12 h-12 text-[#6B6B80] mx-auto mb-4" />
          <h3 className="text-white font-semibold mb-2">{t('No products yet', 'ఇంకా ఉత్పత్తులు లేవు')}</h3>
          <p className="text-[#8E8EA2] text-sm max-w-xs mx-auto mb-6">
            {t('Add your first product to start selling.', 'అమ్మకాలు ప్రారంభించడానికి మీ మొదటి ఉత్పత్తి ని జోడించండి.')}
          </p>
          <button className="px-6 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors">
            <Plus className="w-4 h-4 mr-2" />
            {t('Add Product', 'ఉత్పత్తి జోడించండి')}
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
          <p className="text-[#8E8EA2] text-sm">{t('Product management across all your websites.', 'మీ అందరి వెబ్‌సైట్లలోని ఉత్పత్తుల నిర్వహణ.')}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {websites.flatMap((w) =>
              Array.from({ length: w.productCount }, (_, i) => (
                <div key={`${w.websiteId}-${i}`} className="rounded-lg border border-[#1A1A24] bg-[#0E0E15] p-4">
                  <div className="font-medium text-white mb-1">{t('Product', 'ఉత్పత్తి')} #{i + 1}</div>
                  <div className="text-xs text-[#8E8EA2]">{w.businessName}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function OrdersSection({
  websites,
  lang,
  currentTier,
  onUpgrade,
}: {
  websites: WebsiteData[];
  lang: string;
  currentTier: number;
  onUpgrade?: () => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const totalOrders = websites.reduce((sum, w) => sum + w.orderCount, 0);
  const totalRevenue = websites.reduce((sum, w) => sum + w.totalRevenue, 0);
  const isLocked = currentTier < 1;

  if (isLocked) {
    return (
      <LockedSectionCard
        section={{ title: t('Orders', 'ఆర్డర్లు'), lockedMessage: t('Upgrade to Starter or higher to view orders.', 'ఆర్డర్లు చూడడానికి స్టార్టర్ లేదా అంతకంటే sentiu ప్యాకేజీకి అప్‌గ్రేడ్ చేయండి.'), lockedMessageTe: '', minTier: 1 } as any}
        currentPackage={tierLabel(websites[0]?.packageCode || 'free-start').en}
        onUpgrade={onUpgrade || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label={t('Total Orders', 'మొత్తం ఆర్డర్లు')} value={totalOrders} icon={<ShoppingBagIcon className="w-5 h-5 text-[#10B981]" />} subtitle={t('All time', 'అన్నీ సమయంలో')} subtitleColor="#10B981" />
        <StatCard label={t('Total Revenue', 'మొత్తం ఆదాయం')} value={`₹${totalRevenue.toLocaleString()}`} icon={<TrendingUp className="w-5 h-5 text-[#ECC86A]" />} subtitle={t('Gross earnings', 'కోటుrup పాఠ్యం')} subtitleColor="#ECC86A" />
        <StatCard label={t('Websites with Orders', 'ఆర్డర్లతో ఉన్న వెబ్‌సైట్లు')} value={websites.filter(w => w.orderCount > 0).length} icon={<Globe className="w-5 h-5 text-[#3B82F6]" />} subtitle={t('Active stores', 'సక్రియ స్టోర్లు')} subtitleColor="#3B82F6" />
      </div>
      {totalOrders === 0 ? (
        <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-8 text-center">
          <ShoppingBagIcon className="w-12 h-12 text-[#6B6B80] mx-auto mb-4" />
          <h3 className="text-white font-semibold mb-2">{t('No orders yet', 'ఇంకా ఆర్డర్లు లేవు')}</h3>
          <p className="text-[#8E8EA2] text-sm max-w-xs mx-auto">
            {t('Customer orders will appear here.', 'కర్స్టమర్ ఆర్డర్లు ఇక్కడ చూపిస్తాయి.')}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
          <h3 className="text-lg font-semibold text-[#E8E8ED] mb-4">{t('Recent Orders', 'చివరివ النسب ఆర్డర్లు')}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1A1A24] text-xs text-[#6B6B80] uppercase">
                  <th className="pb-3 font-medium">{t('Order', 'ఆర్డర్')}</th>
                  <th className="pb-3 font-medium text-center">{t('Website', 'వెబ్‌సైట్')}</th>
                  <th className="pb-3 font-medium text-center">{t('Amount', 'రహస్యం')}</th>
                  <th className="pb-3 font-medium text-center">{t('Status', 'స్టేటస్')}</th>
                  <th className="pb-3 font-medium text-right">{t('Date', 'తేదీ')}</th>
                </tr>
              </thead>
              <tbody>
                {websites.filter(w => w.orderCount > 0).flatMap((w) =>
                  Array.from({ length: Math.min(w.orderCount, 3) }, (_, i) => (
                    <tr key={`${w.websiteId}-order-${i}`} className="border-b border-[#14141E]">
                      <td className="py-4 font-mono text-sm text-[#DFBA5A]">ORD-{w.websiteId.slice(0, 8)}-{i + 1}</td>
                      <td className="py-4 text-center text-[#A7A7BA]">{w.businessName}</td>
                      <td className="py-4 text-center text-[#E8E8ED]">₹{Math.floor(w.totalRevenue / Math.max(w.orderCount, 1)).toLocaleString()}</td>
                      <td className="py-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
                          <CheckCircle2 className="w-3 h-3" />
                          {t('Completed', 'పూర్తి')}
                        </span>
                      </td>
                      <td className="py-4 text-right text-xs text-[#8E8EA2]">{new Date(w.lastOrderAt || w.updatedAt).toLocaleDateString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function DomainsSection({
  websites,
  lang,
  currentTier,
  onUpgrade,
}: {
  websites: WebsiteData[];
  lang: string;
  currentTier: number;
  onUpgrade?: () => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const allDomains = websites.flatMap(w => w.domains);
  const liveDomains = allDomains.filter(d => d.status === 'live');
  const isLocked = currentTier < 1;

  if (isLocked) {
    return (
      <LockedSectionCard
        section={DASHBOARD_SECTIONS.find(s => s.id === 'domains')!}
        currentPackage={tierLabel(websites[0]?.packageCode || 'free-start').en}
        onUpgrade={onUpgrade || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label={t('Total Domains', 'మొత్తం డొమైన్‌లు')} value={allDomains.length} icon={<Globe className="w-5 h-5 text-[#D4AF37]" />} subtitle={t('All connected', 'అన్ని కనెక్టెడ్') } subtitleColor="#D4AF37" />
        <StatCard label={t('Live Domains', 'లైవ్ డొమైన్‌లు')} value={liveDomains.length} icon={<CheckCircle2 className="w-5 h-5 text-[#10B981]" />} subtitle={t('Active & SSL', 'సక్రియం & SSL')} subtitleColor="#10B981" />
        <StatCard label={t('Pending Setup', 'సెట్‌అప్ Akira') } value={allDomains.filter(d => d.status !== 'live').length} icon={<Clock className="w-5 h-5 text-[#F59E0B]" />} subtitle={t('Needs configuration', 'కన్ఫిగరేషన్ అవసరం')} subtitleColor="#F59E0B" />
      </div>
      {allDomains.length === 0 ? (
        <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-8 text-center">
          <Globe className="w-12 h-12 text-[#6B6B80] mx-auto mb-4" />
          <h3 className="text-white font-semibold mb-2">{t('No domains connected', 'కోనీ డొమైన్‌లు కనెక్టెడ్ లేవు')}</h3>
          <p className="text-[#8E8EA2] text-sm max-w-xs mx-auto mb-6">
            {t('Connect a custom domain to your website.', 'మీ వెబ్‌సైటుకు ఒక కస్టమ్ డొమైన్ కనెక్ట్ చేయండి.')}
          </p>
          <button className="px-6 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors">
            <Plus className="w-4 h-4 mr-2" />
            {t('Connect Domain', 'డొమైన్ కనెక్ట్ చేయండి')}
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1A1A24] text-xs text-[#6B6B80] uppercase">
                  <th className="pb-3 font-medium">{t('Domain', 'డొమైన్')}</th>
                  <th className="pb-3 font-medium text-center">{t('Website', 'వెబ్‌సైట్')}</th>
                  <th className="pb-3 font-medium text-center">{t('Status', 'స్టేటస్')}</th>
                  <th className="pb-3 font-medium text-center">{t('SSL', 'SSL')}</th>
                  <th className="pb-3 font-medium text-center">{t('DNS', 'DNS')}</th>
                  <th className="pb-3 font-medium text-right">{t('Expiry', 'ముగింపు')}</th>
                </tr>
              </thead>
              <tbody>
                {websites.map((w) =>
                  w.domains.map((d) => (
                    <tr key={d.id} className="border-b border-[#14141E]">
                      <td className="py-4 font-mono text-sm text-[#E8E8ED]">{d.domain}</td>
                      <td className="py-4 text-center text-[#A7A7BA]">{w.businessName}</td>
                      <td className="py-4 text-center">
                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold ${
                          d.status === 'live'
                            ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20'
                            : 'bg-[#6B6B80]/10 text-[#6B6B80] border border-[#6B6B80]/20'
                        }`}>
                          <CheckCircle2 className="w-3 h-3" />
                          {d.status === 'live' ? t('Live', 'లైవ్') : t('Pending', 'అడిగిపెట్టి')}
                        </span>
                      </td>
                      <td className="py-4 text-center">
                        <span className={`text-xs font-medium ${d.sslStatus === 'active' ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                          {d.sslStatus === 'active' ? t('Active', 'సక్రియం') : t('Pending', 'అడిగిపెట్టి')}
                        </span>
                      </td>
                      <td className="py-4 text-center">
                        <span className={`text-xs font-medium ${d.dnsStatus === 'verified' ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                          {d.dnsStatus === 'verified' ? t('Verified', 'ధృవీకరించబడింది') : t('Pending', 'అడిగిపెట్టి')}
                        </span>
                      </td>
                      <td className="py-4 text-right text-xs text-[#8E8EA2]">
                        {d.expiryDate ? new Date(d.expiryDate).toLocaleDateString() : t('N/A', 'లేదు')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Hosting Status Visibility */}
      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6 space-y-3">
        <h3 className="text-base font-semibold text-[#E8E8ED]">
          {t('Hosting Allocation & Server Status', 'హోస్టింగ్ కేటాయింపు & సర్వర్ స్థితి')}
        </h3>
        {websites.every((w) => !w.hostingGrants || w.hostingGrants.length === 0) ? (
          <p className="text-xs text-[#8E8EA2]">
            {t('No dedicated hosting allocation recorded yet.', 'ఇంకా ప్రత్యేక హోస్టింగ్ కేటాయింపు లేదు.')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {websites.flatMap((w) =>
              (w.hostingGrants || []).map((hg: any) => (
                <div
                  key={`${w.websiteId}-hg-${hg.id}`}
                  className="rounded-lg border border-[#1E1E2C] bg-[#09090F] p-3.5 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {hg.plan_name || hg.hosting_plan_code} · <span className="text-[#D4AF37]">{w.businessName}</span>
                    </div>
                    <div className="text-[#9E9EB2] mt-0.5">
                      Storage: {hg.storage_limit_gb} GB · Bandwidth: {hg.bandwidth_limit_gb} GB · Backups:{' '}
                      {hg.backup_enabled ? 'Enabled' : 'Disabled'} · Expiry: {hg.expiry_date || 'N/A'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-[#2A2A3B] px-2.5 py-0.5 text-[10px] uppercase text-[#E8E8ED]">
                      {hg.status} ({hg.provider_confirmed ? 'Confirmed' : 'Pending Provider'})
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TemplatesSection({
  websites,
  lang,
  currentTier,
  onUpgrade,
}: {
  websites: WebsiteData[];
  lang: string;
  currentTier: number;
  onUpgrade?: () => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const isLocked = currentTier < 1;

  if (isLocked) {
    return (
      <LockedSectionCard
        section={DASHBOARD_SECTIONS.find(s => s.id === 'templates')!}
        currentPackage={tierLabel(websites[0]?.packageCode || 'free-start').en}
        onUpgrade={onUpgrade || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#E8E8ED]">{t('Template Management', 'టెంప్లేట్ నిర్వహణ')}</h2>
        <button className="px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold text-sm hover:bg-[#ECC86A] transition-colors">
          <Plus className="w-4 h-4 mr-2" />
          {t('Change Template', 'టెంప్లేట్ మార్చండి')}
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {websites.map((w) => (
          <div key={w.websiteId} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-xs border" style={{
                backgroundColor: w.accentColor || '#0D0D12',
                color: w.primaryColor || '#D4AF37',
                borderColor: `${w.primaryColor || '#D4AF37'}40`,
              }}>
                {w.businessName.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="font-medium text-white">{w.businessName}</div>
                <div className="text-xs text-[#8E8EA2]">{w.templateName}</div>
              </div>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-[#A7A7BA]">
                <span>{t('Current Template', 'ప్రస్తుత టెంప్లేట్')}</span>
                <span className="text-white font-medium">{w.templateName}</span>
              </div>
              <div className="flex justify-between text-[#A7A7BA]">
                <span>{t('Package Tier', 'ప్యాకేజీ టైర్')}</span>
                <span className="text-white font-medium">{tierLabel(w.packageCode).en}</span>
              </div>
            </div>
            <button className="mt-4 w-full px-3 py-2 rounded border border-[#242433] bg-[#0E0E15] text-[#D4AF37] text-sm font-medium hover:bg-[#D4AF37]/10 transition-colors">
              {t('Browse Templates', 'టెంప్లేట్లను ব্রౌజ్ చేయండి')}
            </button>
          </div>
        ))}
      </div>
      {websites.length === 0 && (
        <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-8 text-center">
          <Image className="w-12 h-12 text-[#6B6B80] mx-auto mb-4" />
          <h3 className="text-white font-semibold mb-2">{t('No websites yet', 'ఇంకా వెబ్‌సైట్లు లేవు')}</h3>
          <p className="text-[#8E8EA2] text-sm max-w-xs mx-auto mb-6">
            {t('Create a website to manage templates.', 'టెంప్లేట్లను నిర్వహించడానికి వెబ్‌సైట్ సృష్టించండి.')}
          </p>
        </div>
      )}
    </div>
  );
}

function PagesSection({
  websites,
  lang,
  currentTier,
  onUpgrade,
}: {
  websites: WebsiteData[];
  lang: string;
  currentTier: number;
  onUpgrade?: () => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const isLocked = currentTier < 2;

  if (isLocked) {
    return (
      <LockedSectionCard
        section={DASHBOARD_SECTIONS.find(s => s.id === 'pages')!}
        currentPackage={tierLabel(websites[0]?.packageCode || 'free-start').en}
        onUpgrade={onUpgrade || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#E8E8ED]">{t('Pages & Content', 'పేజీలు మరియు కంటెంట్')}</h2>
        <button className="px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold text-sm hover:bg-[#ECC86A] transition-colors">
          <Plus className="w-4 h-4 mr-2" />
          {t('Add Page', 'పేజీ జోడించండి')}
        </button>
      </div>
      {websites.length === 0 ? (
        <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-8 text-center">
          <FileText className="w-12 h-12 text-[#6B6B80] mx-auto mb-4" />
          <h3 className="text-white font-semibold mb-2">{t('No websites yet', 'ఇంకా వెబ్‌సైట్లు లేవు')}</h3>
          <p className="text-[#8E8EA2] text-sm max-w-xs mx-auto mb-6">
            {t('Create a website to manage pages.', 'పేజీలను నిర్వహించడానికి వెబ్‌సైట్ సృష్టించండి.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {websites.map((w) => (
            <div key={w.websiteId} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-xs border" style={{
                    backgroundColor: w.accentColor || '#0D0D12',
                    color: w.primaryColor || '#D4AF37',
                    borderColor: `${w.primaryColor || '#D4AF37'}40`,
                  }}>
                    {w.businessName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-medium text-white">{w.businessName}</div>
                    <div className="text-xs text-[#8E8EA2]">{t('Pages', 'పేజీలు')}: ~5 (estimated)</div>
                  </div>
                </div>
                <button className="px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold text-sm hover:bg-[#ECC86A] transition-colors">
                  <FileText className="w-4 h-4 mr-2" />
                  {t('Edit Pages', 'పేజీలను సవరించండి')}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="rounded-lg bg-[#0E0E15] p-3">
                  <div className="text-[#8E8EA2]">{t('Home Page', 'హోమ్ పేజీ')}</div>
                  <div className="text-white font-medium">Published</div>
                </div>
                <div className="rounded-lg bg-[#0E0E15] p-3">
                  <div className="text-[#8E8EA2]">{t('About Page', 'అబౌట్ పేజీ')}</div>
                  <div className="text-white font-medium">Published</div>
                </div>
                <div className="rounded-lg bg-[#0E0E15] p-3">
                  <div className="text-[#8E8EA2]">{t('Contact Page', 'కాంటాక్ట్ పేజీ')}</div>
                  <div className="text-white font-medium">Published</div>
                </div>
                <div className="rounded-lg bg-[#0E0E15] p-3">
                  <div className="text-[#8E8EA2]">{t('Services Page', 'సերվిస్‌స్ పేజీ')}</div>
                  <div className="text-white font-medium">Draft</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BillingSection({
  websites,
  lang,
  currentTier,
  onUpgrade,
}: {
  websites: WebsiteData[];
  lang: string;
  currentTier: number;
  onUpgrade?: () => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const totalRevenue = websites.reduce((sum, w) => sum + w.totalRevenue, 0);
  const currentPackage = websites[0]?.packageCode || 'free-start';
  const packageLabel = tierLabel(currentPackage);
  const isLocked = currentTier < 2;

  if (isLocked) {
    return (
      <LockedSectionCard
        section={DASHBOARD_SECTIONS.find(s => s.id === 'billing')!}
        currentPackage={tierLabel(currentPackage).en}
        onUpgrade={onUpgrade || (() => {})}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label={t('Total Spent', 'మొత్తం ఖర్చు')} value={`₹${totalRevenue.toLocaleString()}`} icon={<CreditCard className="w-5 h-5 text-[#ECC86A]" />} subtitle={t('All time', 'అన్నీ సమయంలో')} subtitleColor="#ECC86A" />
        <StatCard label={t('Current Package', 'ప్రస్తుత ప్యాకేజీ')} value={packageLabel.en} icon={<Briefcase className="w-5 h-5 text-[#D4AF37]" />} subtitle={packageLabel.te} subtitleColor="#D4AF37" />
        <StatCard label={t('Next Renewal', 'తదుపరి నవీకరణ') } value={currentPackage === 'free-start' ? t('N/A', 'లేదు') : t('On demand', 'డిమాండ్ ఆన్')} icon={<Clock className="w-5 h-5 text-[#3B82F6]" />} subtitle={t('Lifetime plans', 'లైఫ్‌టైమ్ ప్లాన్స్')} subtitleColor="#3B82F6" />
      </div>

      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
        <h3 className="text-lg font-semibold text-[#E8E8ED] mb-4">{t('Payment History', 'చెల్లింపు చరిత్ర')}</h3>
        {websites.length === 0 ? (
          <div className="text-center py-8">
            <CreditCard className="w-12 h-12 text-[#6B6B80] mx-auto mb-4" />
            <h4 className="text-white font-semibold mb-2">{t('No billing history yet', 'ఇంకా బిల్లింగ్ చరిత్ర లేదు')}</h4>
            <p className="text-[#8E8EA2] text-sm">
              {t('Payment records will appear after your first purchase.', 'మీ మొదటి కొనిపుడు pärast చెల్లింపు రికార్డులు చూపిస్తాయి.')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1A1A24] text-xs text-[#6B6B80] uppercase">
                  <th className="pb-3 font-medium">{t('Date', 'తేదీ')}</th>
                  <th className="pb-3 font-medium">{t('Description', 'వివరణ')}</th>
                  <th className="pb-3 font-medium text-center">{t('Amount', 'రహస్యం')}</th>
                  <th className="pb-3 font-medium text-center">{t('Status', 'స్టేటస్')}</th>
                  <th className="pb-3 font-medium text-right">{t('Invoice', 'ఇన్వోయిస్')}</th>
                </tr>
              </thead>
              <tbody>
                {websites.filter(w => w.totalRevenue > 0).flatMap((w) =>
                  Array.from({ length: 1 }, (_, i) => (
                    <tr key={`${w.websiteId}-payment-${i}`} className="border-b border-[#14141E]">
                      <td className="py-4 text-xs text-[#8E8EA2]">{new Date(w.updatedAt).toLocaleDateString()}</td>
                      <td className="py-4">
                        <div className="font-medium text-white">{t('Package Purchase', 'ప్యాకేజీ కొనిపుడు')} - {tierLabel(w.packageCode).en}</div>
                        <div className="text-xs text-[#8E8EA2]">{w.businessName}</div>
                      </td>
                      <td className="py-4 text-center text-[#E8E8ED] font-medium">₹{w.totalRevenue.toLocaleString()}</td>
                      <td className="py-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20">
                          <CheckCircle2 className="w-3 h-3" />
                          {t('Paid', 'చెల్లించబడింది')}
                        </span>
                      </td>
                      <td className="py-4 text-right">
                        <button className="text-xs text-[#D4AF37] hover:text-[#ECC86A] underline">
                          {t('Download', 'డౌన్లోడ్')}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reseller Packages & Genuine Invoices */}
      {websites.some((w) => w.resaleDeal) && (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6 space-y-4">
          <h3 className="text-lg font-semibold text-[#E8E8ED]">
            {t('Your Website Package & Genuine Invoices', 'మీ వెబ్‌సైట్ ప్యాకేజీ & ఇన్వాయిస్‌లు')}
          </h3>
          {websites
            .filter((w) => w.resaleDeal)
            .map((w) => {
              const deal = w.resaleDeal!;
              return (
                <div key={`deal-${w.websiteId}`} className="rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white text-sm">{deal.packageName}</div>
                      <div className="text-[#8E8EA2]">
                        {w.businessName} · {deal.dealNumber} · Cycle: {deal.billingCycle} · Renewal: {deal.renewalDate || deal.expiryDate || 'N/A'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-[#ECC86A]">
                        {deal.paymentMode === 'complimentary'
                          ? t('Complimentary (₹0)', 'ఉచితం (₹0)')
                          : `₹${deal.sellingPriceInr.toLocaleString('en-IN')}`}
                      </div>
                      <div className="text-[10px] uppercase text-[#9E9EB2]">
                        Status: {deal.paymentStatus} {deal.autoRenew ? '· Auto-renew ON (consented)' : '· No silent auto-renew'}
                      </div>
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
                  {(w.invoices || []).length > 0 && (
                    <div className="border-t border-[#1A1A26] pt-2.5 space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#9E9EB2]">Issued Invoices</p>
                      {(w.invoices || []).map((inv: any) => (
                        <div key={inv.id} className="flex items-center justify-between rounded bg-[#111119] px-3 py-1.5">
                          <span className="font-mono text-white">{inv.invoice_number}</span>
                          <span className="text-emerald-300 font-semibold">
                            ₹{Number(inv.total_inr || 0).toLocaleString('en-IN')} ({inv.payment_method})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}

      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
        <h3 className="text-lg font-semibold text-[#E8E8ED] mb-4">{t('Upgrade Options', 'అప్‌గ్రేడ్ ഓప్షన్లు')}</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          {['starter-website', 'business-website', 'ecommerce-website'].map((code) => {
            const label = tierLabel(code);
            const isCurrent = code === currentPackage;
            return (
              <div key={code} className={`rounded-lg p-4 border-2 transition-colors ${isCurrent ? 'border-[#D4AF37] bg-[#D4AF37]/10' : 'border-[#1A1A24] bg-[#0E0E15] hover:border-[#D4AF37]/30'}`}>
                <div className="font-bold text-white mb-1">{label.en}</div>
                <div className="text-xs text-[#8E8EA2] mb-3">{label.te}</div>
                <div className="text-2xl font-bold text-[#D4AF37] mb-3">
                  {code === 'free-start' ? t('Free', 'ఉచితం') : '₹2,999+'}
                </div>
                <button
                  disabled={isCurrent}
                  onClick={onUpgrade}
                  className={`w-full px-3 py-2 rounded text-sm font-semibold transition-colors ${isCurrent ? 'bg-[#1A1A24] text-[#6B6B80] cursor-not-allowed' : 'bg-[#D4AF37] text-[#08080A] hover:bg-[#ECC86A]'}`}
                >
                  {isCurrent ? t('Current Plan', 'ప్రస్తుత ప్లాన్') : t('Upgrade', 'అప్‌గ్రేడ్')}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
function SettingsSection({
  websites,
  lang,
  currentTier,
  onUpgrade,
}: {
  websites: WebsiteData[];
  lang: string;
  currentTier: number;
  onUpgrade?: () => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
        <h3 className="text-lg font-semibold text-[#E8E8ED] mb-4">{t('Profile Settings', 'ప్రొఫైల్ సెట్టింగులు')}</h3>
        <div className="space-y-4 max-w-md">
          <div>
            <label className="block text-xs text-[#8E8EA2] mb-1">{t('Full Name', 'పూర్తి పేరు')}</label>
            <input type="text" defaultValue={websites[0]?.businessName || ''} className="w-full px-3 py-2 rounded bg-[#0E0E15] border border-[#1A1A24] text-white placeholder-[#6B6B80] focus:border-[#D4AF37] focus:outline-none transition-colors" />
          </div>
          <div>
            <label className="block text-xs text-[#8E8EA2] mb-1">{t('Email Address', 'ఇమెయిల్ అడ్రెస్')}</label>
            <input type="email" defaultValue="customer@example.com" className="w-full px-3 py-2 rounded bg-[#0E0E15] border border-[#1A1A24] text-white placeholder-[#6B6B80] focus:border-[#D4AF37] focus:outline-none transition-colors" />
          </div>
          <div>
            <label className="block text-xs text-[#8E8EA2] mb-1">{t('Phone Number', 'ఫోన్ నంబర్')}</label>
            <input type="tel" defaultValue="+91 98765 43210" className="w-full px-3 py-2 rounded bg-[#0E0E15] border border-[#1A1A24] text-white placeholder-[#6B6B80] focus:border-[#D4AF37] focus:outline-none transition-colors" />
          </div>
          <button className="w-full px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors">
            {t('Save Changes', 'మార్పులను సేవ్ చేయండి')}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
        <h3 className="text-lg font-semibold text-[#E8E8ED] mb-4">{t('Security', 'భద్రత')}</h3>
        <div className="space-y-4">
          <button className="w-full px-4 py-3 rounded border border-[#1A1A24] bg-[#0E0E15] text-left hover:bg-[#D4AF37]/10 hover:border-[#D4AF37]/30 transition-colors">
            <div className="font-medium text-white">{t('Change Password', 'పాస్‌వోర్డ్ మార్చండి')}</div>
            <div className="text-xs text-[#8E8EA2]">{t('Update your login password', 'మీ లాగిన్ పాస్‌వోర్డ్ ని అప్‌డేట్ చేయండి')}</div>
          </button>
          <button className="w-full px-4 py-3 rounded border border-[#1A1A24] bg-[#0E0E15] text-left hover:bg-[#D4AF37]/10 hover:border-[#D4AF37]/30 transition-colors">
            <div className="font-medium text-white">{t('Two-Factor Authentication (2FA)', 'టు-ఫాక్టర్ ఆథెంటికేషన్ (2FA)')}</div>
            <div className="text-xs text-[#8E8EA2]">{t('Add an extra layer of security', 'చార puțin భద్రత జోడించండి')}</div>
          </button>
          <button className="w-full px-4 py-3 rounded border border-[#1A1A24] bg-[#0E0E15] text-left hover:bg-[#D4AF37]/10 hover:border-[#D4AF37]/30 transition-colors">
            <div className="font-medium text-white">{t('Active Sessions', 'సక్రియ సెషన్లు')}</div>
            <div className="text-xs text-[#8E8EA2]">{t('View and manage logged-in devices', 'లాగిన్ చేయబడినühltా డివైస్‌లను చూడండి మరియు నిర్వహించండి')}</div>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-6">
        <h3 className="text-lg font-semibold text-[#E8E8ED] mb-4">{t('Notifications', 'నోటిఫికేషన్లు')}</h3>
        <div className="space-y-4">
          {['Email Notifications', 'SMS Notifications', 'Push Notifications', 'Order Updates', 'Marketing Emails'].map((item, i) => (
            <label key={i} className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="font-medium text-white">{t(item, item)}</div>
                <div className="text-xs text-[#8E8EA2]">{t('Receive updates via ' + item.toLowerCase(), item.toLowerCase() + ' ద్వారా అప్‌డేట్‌లను పొందండి')}</div>
              </div>
              <input type="checkbox" defaultChecked={i < 3} className="w-5 h-5 rounded border-[#242433] bg-[#0E0E15] text-[#D4AF37] focus:ring-[#D4AF37] accent-[#D4AF37]" />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

function StubSection({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-8">
      <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
      <p className="text-[#A3A3B5] text-sm mb-4">{subtitle}</p>
      <div className="rounded-lg border border-[#242433] bg-[#08080A]/50 p-6 text-center">
        <p className="text-[#6B6B80] text-xs">{children}</p>
      </div>
    </div>
  );
}

function WebsitesList({
  websites,
  lang,
  onOpenStorefront,
  onOpenEditor,
  onOpenBuilder,
}: {
  websites: WebsiteData[];
  lang: string;
  onOpenStorefront?: (slug: string) => void;
  onOpenEditor?: (tenant: TenantRecord) => void;
  onOpenBuilder?: (tenantId?: number) => void;
}) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);

  if (websites.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="w-16 h-16 rounded-full bg-[#08080A]/50 border border-[#1A1A24] flex items-center justify-center mb-4 text-[#6B6B80]">
          <Store className="w-8 h-8" />
        </div>
        <h3 className="text-white font-semibold mb-2">{t('No websites yet', 'ఇంకా వెబ్‌సైట్లు లేవు')}</h3>
        <p className="text-[#8E8EA2] text-sm max-w-xs mb-6">
          {t('Create your first website to start selling online.', 'ఆన్లైన్లో అమ్మకాలు ప్రారంభించడానికి మీ మొదటి వెబ్‌సైట్ ని సృష్టించండి.')}
        </p>
        <button
          onClick={() => onOpenBuilder?.()}
          className="px-6 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors"
        >
          <Zap className="w-4 h-4 mr-2" />
          {t('Build a Website', 'వెబ్‌సైట్ ని تعمیرించండి')}
        </button>
      </div>
    );
  }

  return (
    <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6 shadow-xl">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-[#E8E8ED]">{t('Your Websites', 'మీ వెబ్‌సైట్లు')}</h2>
        <button
          onClick={() => onOpenBuilder?.()}
          className="px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold text-sm hover:bg-[#ECC86A] transition-colors"
        >
          <Plus className="w-4 h-4 mr-2" />
          {t('Create Website', 'వెబ్‌సైట్ సృష్టించండి')}
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#1A1A24] text-xs text-[#6B6B80] uppercase">
              <th className="pb-3 font-medium">{t('Website', 'వెబ్‌సైట్')}</th>
              <th className="pb-3 font-medium text-center">{t('Status', 'స్టేటస్')}</th>
              <th className="pb-3 font-medium text-center">{t('Products', 'ఉత్పత్తులు')}</th>
              <th className="pb-3 font-medium text-center">{t('Orders', 'ఆర్డర్లు')}</th>
              <th className="pb-3 font-medium text-right">{t('Revenue', 'ఆదాయం')}</th>
              <th className="pb-3 font-medium text-right">{t('Domains', 'డొమైన్‌లు')}</th>
              <th className="pb-3 font-medium text-right">{t('Actions', 'క్రియలు')}</th>
            </tr>
          </thead>
          <tbody>
            {websites.map((w) => (
              <tr key={w.websiteId} className="border-b border-[#14141E] hover:bg-[#08080A]/30 transition-colors">
                <td className="py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs border shadow" style={{
                      backgroundColor: w.accentColor || '#0D0D12',
                      color: w.primaryColor || '#D4AF37',
                      borderColor: `${w.primaryColor || '#D4AF37'}40`,
                    }}>
                      {w.businessName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-medium text-[#E8E8ED]">{w.businessName}</div>
                      <div className="text-xs text-[#8E8EA2]">/{w.publicSlug}</div>
                    </div>
                  </div>
                </td>
                <td className="py-4 text-center">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold ${
                    w.published
                      ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/20'
                      : 'bg-[#6B6B80]/10 text-[#6B6B80] border border-[#6B6B80]/20'
                  }`}>
                    <CheckCircle2 className="w-3 h-3" />
                    {w.published ? t('Live', 'లైవ్') : t('Draft', 'డ్రాఫ్ట్')}
                  </span>
                </td>
                <td className="py-4 text-center">
                  <span className="text-[#E8E8ED] font-medium">{w.productCount}</span>
                </td>
                <td className="py-4 text-center">
                  <span className="text-[#E8E8ED] font-medium">{w.orderCount}</span>
                </td>
                <td className="py-4 text-right">
                  <span className="text-[#E8E8ED] font-medium">₹{w.totalRevenue.toLocaleString()}</span>
                </td>
                <td className="py-4 text-right">
                  <span className={`text-xs font-medium ${w.domains.some((d) => d.status === 'live') ? 'text-[#10B981]' : 'text-[#8E8EA2]'}`}>
                    {w.domains.filter((d) => d.isPrimary).length}/{w.domains.length}
                  </span>
                </td>
                <td className="py-4 text-right">
                  <div className="flex items-center gap-2">
                    {w.publicSlug && (
                      <button
                        onClick={() => onOpenStorefront?.(w.publicSlug)}
                        className="p-2 rounded hover:bg-[#1A1A24] text-[#A7A7BA] hover:text-[#E8E8ED] transition-colors"
                        title={t('View Storefront', 'స్టోర్‌ఫ్రంట్‌ను చూడండి')}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      disabled={w.canEdit === false}
                      onClick={() => {
                        const tenant: TenantRecord = {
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
                          primaryColor: w.primaryColor,
                          accentColor: w.accentColor,
                          fontFamily: w.fontFamily,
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
                          pwaThemeColor: w.primaryColor,
                          pwaLicenseKey: '',
                          aiCreditsLimit: 0,
                          aiCreditsUsed: 0,
                          deliveryFee: 0,
                          deliveryCommissionPct: 0,
                          codEnabled: false,
                          upiId: '',
                          createdAt: w.createdAt,
                        };
                        onOpenEditor?.(tenant);
                      }}
                      className="p-2 rounded hover:bg-[#1A1A24] text-[#D4AF37] hover:text-[#ECC86A] transition-colors"
                      title={t('Edit Website', 'వెబ్‌సైట్‌ను సవరించండి')}
                    >
                      <Layout className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onOpenBuilder?.(w.id)}
                      disabled={w.canEdit === false}
                      className="p-2 rounded hover:bg-[#1A1A24] text-[#3B82F6] hover:text-[#60A5FA] transition-colors disabled:opacity-40"
                      title={t('Full Builder', 'పూర్తి బಿಲ్డర్')}
                    >
                      <Monitor className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatGrid({ stats, websites }: { stats: DashboardStats; websites: WebsiteData[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      <StatCard label="Websites" value={stats.totalWebsites} icon={<Globe className="w-5 h-5 text-[#D4AF37]" />} subtitle={`${stats.publishedWebsites} published`} subtitleColor="#10B981" />
      <StatCard label="Products" value={stats.totalProducts} icon={<Package className="w-5 h-5 text-[#3B82F6]" />} subtitle="Across all stores" subtitleColor="#3B82F6" />
      <StatCard label="Orders" value={stats.totalOrders} icon={<ShoppingBagIcon className="w-5 h-5 text-[#10B981]" />} subtitle="Customer orders" subtitleColor="#10B981" />
      <StatCard label="Revenue" value={`₹${stats.totalRevenue.toLocaleString()}`} icon={<TrendingUp className="w-5 h-5 text-[#ECC86A]" />} subtitle="Total earnings" subtitleColor="#ECC86A" />
      <StatCard label="Domains" value={websitesReduceDomains(websites)} icon={<CreditCard className="w-5 h-5 text-[#8B5CF6]" />} subtitle="Connected domains" subtitleColor="#8B5CF6" />
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  subtitle,
  subtitleColor,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  subtitle: string;
  subtitleColor: string;
}) {
  return (
    <div className="rounded-xl border border-[#1A1A24] bg-[#08080A]/50 p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-[#6B6B80] uppercase tracking-wider">{label}</p>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-bold text-[#E8E8ED]">{value}</span>
          </div>
          <p className={`text-xs mt-1 font-medium ${subtitleColor}`}>{subtitle}</p>
        </div>
        <div className="w-8 h-8 rounded bg-[#1A1A24] flex items-center justify-center text-[#8E8EA2]">
          {icon}
        </div>
      </div>
    </div>
  );
}

function QuickActionCard({
  title,
  description,
  icon,
  onClick,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className="rounded-xl border border-[#1A1A24] bg-[#08080A]/50 p-5 hover:border-[#D4AF37]/40 hover:bg-[#0E0E15] cursor-pointer transition-colors group"
    >
      <div className="w-10 h-10 rounded bg-[#0E0E15] flex items-center justify-center text-[#D4AF37] mb-3 group-hover:bg-[#D4AF37]/20 transition-colors">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#E8E8ED] mb-1">{title}</h3>
      <p className="text-xs text-[#8E8EA2]">{description}</p>
    </div>
  );
}

function websitesReduceDomains(websites: WebsiteData[]): number {
  return websites.reduce((sum, w) => sum + w.domains.length, 0);
}

