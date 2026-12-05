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
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { PackageLimitEngine } from './PackageLimitEngine';
import { TenantRecord } from '../../types/platform';

export const PACKAGE_TIER_ORDER: Record<string, number> = {
  'starter-website': 0,
  'business-website': 1,
  'ecommerce-website': 2,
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
  const [websites, setWebsites] = useState<WebsiteData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('overview');
  const [userPackage, setUserPackage] = useState<string>('free-start');

  const tierOf = (code: string): number => PACKAGE_TIER_ORDER[code] ?? 0;

  const loadDashboard = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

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
      return <StubSection title={t('Products', 'ఉత్పత్తులు')} subtitle={t('Manage your product catalogue.', 'మీ ఉత్పత్తి کاتలాగ్‌ను నిర్వహించండి.')}>Coming soon: Add, edit, and track products across your websites.</StubSection>;
    case 'orders':
      return <StubSection title={t('Orders', 'ఆర్డర్లు')} subtitle={t('Track customer orders.', 'trituradora ఆర్డర్‌లని ట్రాక్ చేయండి.')}>Coming soon: View, filter, and fulfill customer orders.</StubSection>;
    case 'domains':
      return <StubSection title={t('Domains', 'డొమైన్‌లు')} subtitle={t('Connect custom domains.', 'కస్టమ్ డొమైన్‌లను కనెక్ట్ చేయండి.')}>Coming soon: Register, connect, and manage custom domains.</StubSection>;
    case 'templates':
      return <StubSection title={t('Templates', 'టెంప్లేట్లు')} subtitle={t('Choose from tier templates.', 'మీ టైర్ టెంప్లేట్‌ల నుండి ఎంచుకోండి.')}>Coming soon: Browse and apply templates to your websites.</StubSection>;
    case 'pages':
      return <StubSection title={t('Pages & Content', 'పేజీలు మరియు కంటెంట్')} subtitle={t('Edit website pages.', 'వెబ్‌సైట్ పేజీలను ఎడిట్ చేయండి.')}>Coming soon: Create and edit website pages with the visual editor.</StubSection>;
    case 'blog':
      return <StubSection title={t('Blog', 'బ్లాగ్')} subtitle={t('Publish blog posts.', 'బ్లాగ్ పోస్ట్‌లను ప్రకటించండి.')}>Coming soon: Write and publish blog posts to drive traffic.</StubSection>;
    case 'analytics':
      return <StubSection title={t('Analytics', 'విశ్లేషణ')} subtitle={t('Track website performance.', 'వెబ్‌సైట్ పనితీని ట్రాక్ చేయండి.')}>Coming soon: View traffic, conversion, and engagement analytics.</StubSection>;
    case 'billing':
      return <StubSection title={t('Billing & Invoices', 'బిల్లింగ్ మరియు ఇన్వోइस్లు')} subtitle={t('View invoices and payment history.', 'ఇన్వోइस్‌లు మరియు చెల్లింపు చరిత్రను చూడండి.')}>Coming soon: Download invoices and view payment history.</StubSection>;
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
      return <StubSection title={t('Account Settings', 'ఖాతా సెట్టింగులు')} subtitle={t('Manage your account profile.', 'మీ ఖాతా ప్రొఫైల్‌ను నిర్వహించండి.')}>Coming soon: Update your profile, password, and preferences.</StubSection>;
    default:
      return <StubSection title={t('Dashboard', 'Dashboard')} subtitle={t('Overview of your account.', 'Overview of your account.')}>{stats.totalWebsites} websites across your account.</StubSection>;
  }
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
                      onClick={() => {
                        const tenant: TenantRecord = {
                          id: 0,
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
                      onClick={() => onOpenBuilder?.()}
                      className="p-2 rounded hover:bg-[#1A1A24] text-[#3B82F6] hover:text-[#60A5FA] transition-colors"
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
