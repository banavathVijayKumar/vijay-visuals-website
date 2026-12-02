import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  ChevronRight,
  CreditCard,
  Eye,
  Globe,
  LayoutDashboard,
  Mail,
  Phone,
  Play,
  Rocket,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Truck,
  User,
  Zap,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { RazorpayTestCheckout } from './RazorpayTestCheckout';
import { VijayVisualsLogo } from './VijayVisualsLogo';
import { BannerSlider } from './BannerSlider';
import { FeatureExplanation } from './FeatureExplanation';
import {
  BUSINESS_CATEGORIES,
  CONTACT_INFO,
  getI18n,
  Lang,
  TEMPLATE_COUNT,
  TEMPLATE_CATEGORY_COUNT,
} from '../data/content';
import { TEMPLATES_DATA } from '../lib/templatesData';
import { getTemplateVisual } from '../lib/templateVisuals';
import { templatePriceTier, templatePriceTierInr, formatInr as fmtInr } from '../lib/customerPricing';
import { getPackageDetail, PACKAGE_DETAILS } from '../lib/packageDetails';
import { apiFetch } from '../lib/api';
import { initiatePlatformCheckout } from '../lib/razorpayClient';
import { fetchPaymentReadiness, DEFAULT_READINESS } from '../lib/paymentReadiness';
import { AppView, PlatformPlanRecord } from '../types/platform';
import founderPortrait from '../assets/images/founder_hero_portrait.png';

const FEATURED_TEMPLATE_IDS = [
  'grocery-store',
  'clothing-store',
  'restaurant',
  'bakery',
  'fashion-boutique',
  'electronics-store',
];

interface PremiumHomepageProps {
  mode: AppView;
  lang: Lang;
  currency: string;
  fxRates: Record<string, number> | null;
  fxSource: string | null;
  plans: PlatformPlanRecord[];
  onNavigate: (v: AppView) => void;
  onUseTheme: (themeId: string) => void;
  onOpenStorefront: (slug: string) => void;
  onOpenTracker: () => void;
  onNotify: (msg: string) => void;
}

export function PremiumHomepage({
  mode,
  lang,
  currency,
  fxRates,
  fxSource,
  plans,
  onNavigate,
  onUseTheme,
  onOpenStorefront,
  onOpenTracker,
  onNotify,
}: PremiumHomepageProps) {
  const { profile, signInWithGoogle } = useAuth();
  const t = getI18n(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentReadiness, setPaymentReadiness] = useState(DEFAULT_READINESS);

  const featuredTemplates = useMemo(() => {
    return TEMPLATES_DATA.filter((t) => FEATURED_TEMPLATE_IDS.includes(t.id));
  }, []);

  const categoryFilter = useMemo(() => {
    if (!searchQuery) return BUSINESS_CATEGORIES;
    return BUSINESS_CATEGORIES.filter((c) =>
      c.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.te?.includes(searchQuery)
    );
  }, [searchQuery]);

  const handleBuyTemplate = (templateId: string) => {
    const tier = templatePriceTier(templateId);
    const price = tier ? templatePriceTierInr(tier) : 0;
    if (price <= 0) {
      onNotify('This template is not yet available for purchase.');
      return;
    }
    onNavigate('marketplace');
    setTimeout(() => {
      const el = document.getElementById(`template-${templateId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleBuyPackage = (code: string) => {
    const detail = PACKAGE_DETAILS[code];
    if (!detail) return;
    onNavigate('studio');
    setTimeout(() => {
      document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const loadReadiness = useCallback(() => {
    fetchPaymentReadiness().then(setPaymentReadiness).catch(() => {});
  }, []);

  useEffect(() => {
    loadReadiness();
  }, [loadReadiness]);

  return (
    <main className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      {/* 1. Premium Header + Navigation */}
      <header className="sticky top-0 z-50 border-b border-[#14141e]/60 bg-[#060609]/90 backdrop-blur-md w-full">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-4">
          <a
            href="/"
            onClick={() => onNavigate('studio')}
            aria-label="Vijay Visuals — home"
            className="flex items-center gap-2 sm:gap-2.5 shrink-0"
          >
            <VijayVisualsLogo variant="compact" size="md" mode="dark" onClick={() => onNavigate('studio')} />
          </a>

          <nav className="hidden sm:flex items-center gap-1 sm:gap-2 text-[10px] sm:text-xs font-medium text-[#A7A7BA]">
            <a
              href="#hero"
              onClick={(e) => { e.preventDefault(); document.getElementById('hero')?.scrollIntoView({ behavior: 'smooth' }); }}
              className="px-2.5 py-1 rounded-md hover:bg-[#14141e]/40 hover:text-white transition-colors"
            >
              Home
            </a>
            <a
              href="#templates"
              onClick={(e) => { e.preventDefault(); document.getElementById('templates')?.scrollIntoView({ behavior: 'smooth' }); }}
              className="px-2.5 py-1 rounded-md hover:bg-[#14141e]/40 hover:text-white transition-colors"
            >
              Templates
            </a>
            <a
              href="#categories"
              onClick={(e) => { e.preventDefault(); document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' }); }}
              className="px-2.5 py-1 rounded-md hover:bg-[#14141e]/40 hover:text-white transition-colors"
            >
              Categories
            </a>
            <a
              href="#packages"
              onClick={(e) => { e.preventDefault(); document.getElementById('packages')?.scrollIntoView({ behavior: 'smooth' }); }}
              className="px-2.5 py-1 rounded-md hover:bg-[#14141e]/40 hover:text-white transition-colors"
            >
              Packages
            </a>
            <a
              href="#offers"
              onClick={(e) => { e.preventDefault(); document.getElementById('offers')?.scrollIntoView({ behavior: 'smooth' }); }}
              className="px-2.5 py-1 rounded-md hover:bg-[#14141e]/40 hover:text-white transition-colors"
            >
              Offers
            </a>
            <a
              href="/my-account"
              onClick={(e) => { e.preventDefault(); onNavigate('customer-dashboard'); }}
              className="px-2.5 py-1 rounded-md hover:bg-[#14141e]/40 hover:text-white transition-colors"
            >
              My Account
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {profile ? (
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-[10px] font-semibold text-[#ECC86A] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/10 transition-colors"
                onClick={() => onNavigate('customer-dashboard')}
              >
                <User className="w-3.5 h-3.5 mr-1.5" /> {profile.name || 'Account'}
              </button>
            ) : (
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-[10px] hover:bg-[#ECC86A] transition-colors"
                onClick={() => { signInWithGoogle?.(); }}
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              className="sm:hidden p-1.5 rounded-lg text-[#A7A7BA] hover:text-white hover:bg-[#14141e]/40 transition-colors"
              aria-label="Menu"
            >
              <Globe className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section id="hero" className="relative h-[70vh] sm:h-[80vh] lg:h-[90vh] flex items-center justify-center overflow-hidden bg-[#050507]">
        <div className="absolute inset-0 w-full h-full">
          <img
            src="/assets/images/hero_vijay_studio_1795055804014.jpg"
            alt="Vijay Visuals studio"
            width={1920}
            height={1080}
            loading="eager"
            decoding="async"
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#060609]/40 via-[#060609] to-[#040406]" />
        </div>
        <div className="relative z-10 max-w-4xl mx-auto px-6 sm:px-8 text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#D4AF37]/30 bg-[#0A0A0F]/80 backdrop-blur text-[10px] font-semibold text-[#ECC86A] mb-6">
            <Sparkles className="w-3 h-3" /> Premium Website Marketplace
          </span>
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-serif font-bold text-white mb-6 tracking-tight leading-tight">
            Build Your Business<br />
            <span className="text-transparent bg-gradient-to-r from-[#D4AF37] via-[#F5E2AC] to-[#C29729] bg-clip-text">Online, Your Way</span>
          </h1>
          <p className="text-lg sm:text-xl text-[#B8B8C8] mb-10 max-w-2xl mx-auto leading-relaxed">
            Choose from 36 industry-approved templates across 16 business categories. Transparent pricing from ₹50.
            No hidden fees. Razorpay Test Mode checkout with server-side verification.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              type="button"
              onClick={() => { document.getElementById('templates')?.scrollIntoView({ behavior: 'smooth' }); }}
              className="px-8 py-3.5 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-sm sm:text-base hover:bg-[#ECC86A] transition-colors shadow-[0_0_20px_rgba(212,175,55,0.35)]"
            >
              Browse Templates <ArrowRight className="w-4 h-4 ml-2" />
            </button>
            <button
              type="button"
              onClick={() => { document.getElementById('packages')?.scrollIntoView({ behavior: 'smooth' }); }}
              className="px-8 py-3.5 rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-[#E8E8ED] font-semibold text-sm sm:text-base hover:border-[#D4AF37]/60 transition-colors"
            >
              View Packages
            </button>
          </div>
        </div>
      </section>

      {/* 3. Promotional Banner Slider */}
      <section id="offers" className="py-16 sm:py-24 bg-[#0A0A0F]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-2">Current Offers</h2>
              <p className="text-sm text-[#8E8EA2]">Real, time-bound promotions. No fake countdowns or misleading claims.</p>
            </div>
          </div>
          <BannerSlider lang={lang as 'en' | 'te'} fetchFromApi />
        </div>
      </section>

      {/* 4. Featured Templates */}
      <section id="templates" className="py-16 sm:py-24 bg-[#060609]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-2">Featured Templates</h2>
              <p className="text-sm text-[#8E8EA2]">Curated selection from our {TEMPLATE_COUNT} approved templates.</p>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="search"
                placeholder="Search templates…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-64 rounded-lg border border-[#242433] bg-[#0A0A0F] px-4 py-2.5 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => { document.getElementById('templates-grid')?.scrollIntoView({ behavior: 'smooth' }); }}
                className="px-5 py-2.5 rounded-lg border border-[#D4AF37]/50 text-[#D4AF37] text-sm font-semibold hover:bg-[#D4AF37]/10 hover:text-white transition-colors"
              >
                View All Templates
              </button>
            </div>
          </div>

          <div id="templates-grid" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {featuredTemplates.map((template) => {
              const visual = getTemplateVisual(template.id);
              const tier = templatePriceTier(template.id);
              const price = tier ? templatePriceTierInr(tier) : null;
              const tierLabel = tier ? `${tier.charAt(0).toUpperCase() + tier.slice(1)} Tier` : 'Standard';
              return (
                <article
                  key={template.id}
                  id={`template-${template.id}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#242433] bg-[#0A0A0F] hover:border-[#D4AF37]/50 transition-colors"
                >
                  <div className="relative h-48 overflow-hidden bg-[#151522]">
                    <img
                      src={visual.hero}
                      alt={`${template.name} template preview`}
                      width={640}
                      height={360}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#060609] via-[#060609]/60 to-transparent" />
                    <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#2A2A38]/60 bg-[#060609]/80 backdrop-blur text-[10px] font-semibold text-[#B8B8C8]">
                      {tierLabel}
                    </div>
                    <div className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#2A2A38]/60 bg-[#060609]/80 backdrop-blur text-[10px] font-semibold text-[#ECC86A]">
                      {price ? `₹${price}` : 'Contact for price'}
                    </div>
                  </div>
                  <div className="p-4">
                    <h3 className="text-sm font-semibold text-white group-hover:text-[#ECC86A] transition-colors mb-1">{template.name}</h3>
                    <p className="text-xs text-[#8E8EA2] mb-4">{template.category}</p>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-bold text-white">{price ? `₹${price}` : '—'}</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => { onNavigate('marketplace'); }}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-[#B8B8C8] hover:bg-[#1A1A26] hover:text-white transition-colors"
                          aria-label={`Preview ${template.name}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {price ? (
                          <button
                            type="button"
                            onClick={() => handleBuyTemplate(template.id)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D4AF37] text-[#08080A] hover:bg-[#ECC86A] transition-colors"
                            aria-label={`Buy ${template.name}`}
                          >
                            <CreditCard className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Business Categories Preview */}
      <section id="categories" className="py-16 sm:py-24 bg-[#0A0A0F]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-2">Business Categories</h2>
              <p className="text-sm text-[#8E8EA2]">{TEMPLATE_CATEGORY_COUNT} template categories across {BUSINESS_CATEGORIES.length} business types.</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {categoryFilter.map((cat) => {
              const count = TEMPLATES_DATA.filter((t) => categoryForTemplate(t.id) === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className="group relative h-32 sm:h-40 rounded-xl overflow-hidden border border-[#242433] bg-[#0A0A0F] hover:border-[#D4AF37]/50 transition-colors"
                >
                  <div className="absolute inset-0 w-full h-full">
                    <img
                      src={cat.defaultBanner}
                      alt={cat.label}
                      width={400}
                      height={300}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover opacity-60 group-hover:opacity-75 transition-opacity duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#060609] to-transparent" />
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-[#060609]/90 to-transparent">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#060609]/80 backdrop-blur text-[9px] font-semibold text-[#ECC86A]">
                      {count} templates
                    </span>
                    <h3 className="text-sm font-bold text-white mt-1">{cat.label}</h3>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Packages Preview */}
      <section id="packages" className="py-16 sm:py-24 bg-[#060609]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-2">Packages</h2>
              <p className="text-sm text-[#8E8EA2]">Transparent one-time pricing. Start with the ₹50 Starter Preview Package.</p>
            </div>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              'starter-preview',
              'starter-website',
              'business-website',
              'ecommerce-website',
              'website-pwa',
              'enterprise-ai',
            ].map((code) => {
              const detail = PACKAGE_DETAILS[code];
              if (!detail) return null;
              const isPreview = code === 'starter-preview';
              return (
                <article
                  key={code}
                  className="flex flex-col rounded-xl border border-[#242433] bg-[#0A0A0F] hover:border-[#D4AF37]/50 transition-colors"
                >
                  <div className="p-6">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <h3 className="text-base font-bold text-white">{detail.nameEn}</h3>
                        <p className="text-xs text-[#8E8EA2]">{detail.shortDescEn}</p>
                      </div>
                      <span className={`
                        inline-flex items-center gap-1 px-2 py-0.5 rounded-full
                        ${isPreview ? 'border border-[#D4AF37]/40 bg-[#0A0A0F]/80 text-[#ECC86A]' : 'border border-[#2A2A38] text-[#B8B8C8]'}
                        text-[10px] font-semibold
                      `}>
                        {isPreview ? 'Preview' : 'Paid'}
                      </span>
                    </div>
                    <div className="mb-6">
                      <span className="text-2xl font-bold text-[#ECC86A]">{detail.priceEn}</span>
                      <span className="text-xs text-[#8E8EA2] ml-2">one-time</span>
                    </div>
                    <ul className="space-y-2 mb-6 text-xs text-[#B8B8C8]">
                      {detail.featuresEn.slice(0, 4).map((f, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="border-t border-[#242433] p-4">
                    <button
                      type="button"
                      onClick={() => handleBuyPackage(code)}
                      className={`w-full py-3 rounded-lg text-sm font-semibold transition-colors ${
                        isPreview
                          ? 'bg-[#D4AF37] text-[#08080A] hover:bg-[#ECC86A]'
                          : 'border border-[#2A2A38] bg-[#0A0A0F] text-[#E8E8ED] hover:border-[#D4AF37]/60'
                      }`}
                    >
                      {isPreview ? 'Start Preview — ₹50' : `View ${detail.nameEn}`}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. How It Works */}
      <section className="py-16 sm:py-24 bg-[#0A0A0F]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8">
          <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-12 text-center">How It Works</h2>
          <div className="grid gap-8 sm:grid-cols-3 lg:grid-cols-4">
            {[
              { step: 1, title: 'Browse', desc: 'Explore templates, categories and packages on our marketplace.', icon: <Globe className="w-5 h-5 text-[#D4AF37]" /> },
              { step: 2, title: 'Preview', desc: 'Open any template to see its design, features and exact price.', icon: <Eye className="w-5 h-5 text-[#D4AF37]" /> },
              { step: 3, title: 'Register', desc: 'Sign up with email OTP and SMS OTP verification.', icon: <ShieldCheck className="w-5 h-5 text-[#D4AF37]" /> },
              { step: 4, title: 'Purchase', desc: 'Pay securely through Razorpay Test Mode. Server verifies every payment.', icon: <CreditCard className="w-5 h-5 text-[#D4AF37]" /> },
              { step: 5, title: 'Publish', desc: 'Activate your entitlement, edit features, preview and publish.', icon: <Rocket className="w-5 h-5 text-[#D4AF37]" /> },
            ].map((item) => (
              <div key={item.step} className="flex flex-col items-center gap-4 text-center">
                <div className="w-10 h-10 rounded-full border border-[#D4AF37]/40 bg-[#0A0A0F] flex items-center justify-center text-[#D4AF37] font-bold text-sm">
                  {item.step}
                </div>
                {item.icon}
                <h3 className="text-sm font-bold text-white">{item.title}</h3>
                <p className="text-xs text-[#8E8EA2] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Key Platform Features & Trust */}
      <section className="py-16 sm:py-24 bg-[#060609]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8">
          <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-2 text-center">Why Vijay Visuals</h2>
          <p className="text-sm text-[#8E8EA2] text-center mb-12">Transparent pricing, secure payments and real templates — no surprises.</p>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { title: 'Transparent Pricing', desc: 'Every template and package price is shown upfront. No hidden fees.', icon: <Zap className="w-5 h-5 text-[#D4AF37]" /> },
              { title: 'Server-Verified Payments', desc: 'Razorpay Test Mode with server-side signature verification and idempotency.', icon: <ShieldCheck className="w-5 h-5 text-[#D4AF37]" /> },
              { title: 'No Cashfree', desc: 'Razorpay is the only platform payment gateway in Preview.', icon: <CreditCard className="w-5 h-5 text-[#D4AF37]" /> },
              { title: '36 Industry Templates', desc: 'Across 16 business categories with real preview images.', icon: <Building2 className="w-5 h-5 text-[#D4AF37]" /> },
              { title: 'Customer Dashboard', desc: 'Manage your purchased package, edit features and preview before publishing.', icon: <LayoutDashboard className="w-5 h-5 text-[#D4AF37]" /> },
              { title: 'Edit Before Publish', desc: 'Changes are never auto-published. You control when your site goes live.', icon: <Play className="w-5 h-5 text-[#D4AF37]" /> },
            ].map((item, i) => (
              <div key={i} className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 hover:border-[#D4AF37]/50 transition-colors">
                <div className="w-10 h-10 rounded-lg bg-[#1A1A26] flex items-center justify-center mb-4">{item.icon}</div>
                <h3 className="text-sm font-bold text-white mb-2">{item.title}</h3>
                <p className="text-xs text-[#8E8EA2] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Telugu Feature Explanations */}
      <section id="feature-help" className="py-16 sm:py-24 bg-[#060609]">
        <FeatureExplanation lang={lang as 'en' | 'te'} />
      </section>

      {/* 10. Founder Section */}
      <section id="founder" className="py-16 sm:py-24 bg-[#0A0A0F]">
        <div className="max-w-4xl mx-auto px-6 sm:px-8">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-12 sm:gap-16">
            <div className="flex-shrink-0 sm:w-1/2">
              <div
                className="group relative w-full h-[400px] sm:h-[560px] flex-shrink-0"
                style={{
                  animation: 'fadeInFounder 1.2s ease-out forwards',
                  opacity: 0,
                }}
              >
                <div
                  className="absolute inset-0 rounded-full border-2 border-[#D4AF37]/40 shadow-[0_0_40px_rgba(212,175,55,0.25)] transition-all duration-500 ease-in-out group-hover:border-[#D4AF37]/80 group-hover:shadow-[0_0_50px_rgba(212,175,55,0.4)]"
                  style={{
                    transform: 'scale(1)',
                    transition: 'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                >
                  <img
                    src={founderPortrait}
                    alt="Vijay Kumar — Founder & Creative Director"
                    width={600}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover rounded-full group-hover:scale-105 transition-transform duration-500 ease-in-out"
                    style={{
                      transform: 'scale(1)',
                      transition: 'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
                    }}
                  />
                </div>
                <style>{`
                  @keyframes fadeInFounder {
                    from { opacity: 0; transform: translateY(12px); }
                    to { opacity: 1; transform: translateY(0); }
                  }
                  @media (prefers-reduced-motion: reduce) {
                    .founder-reduced-motion, [style*="fadeInFounder"] {
                      animation: none !important;
                      opacity: 1 !important;
                      transform: none !important;
                    }
                  }
                `}</style>
              </div>
            </div>
            <div className="flex-1 sm:w-1/2">
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-4">Founder</h2>
              <p className="text-lg sm:text-xl font-semibold text-white leading-tight mb-2">Vijay Kumar</p>
              <p className="text-sm sm:text-base text-[#ECC86A] font-medium mb-6">Founder &amp; Creative Director</p>
              <p className="text-sm text-[#B8B8C8] leading-relaxed mb-6">
                Vijay Visuals is built on the principle that every business deserves a professional,
                transparent online presence. We combine premium design with honest pricing — from ₹50
                preview packages to full e-commerce websites.
              </p>
              <div className="flex items-center gap-4 text-sm text-[#8E8EA2]">
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{CONTACT_INFO.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{CONTACT_INFO.phone}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 10. Footer */}
      <footer className="border-t border-[#14141e] bg-[#050507] py-12 sm:py-16 text-[#8E8EA2]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 mb-10">
            <div className="col-span-2 sm:col-span-1">
              <VijayVisualsLogo variant="compact" size="sm" mode="dark" />
              <p className="text-xs text-[#6B6B84] mt-3 leading-relaxed">
                Premium website marketplace for Indian businesses. Transparent pricing from ₹50.
              </p>
            </div>
            <div>
              <h4 className="text-white font-semibold text-sm mb-4">Marketplace</h4>
              <ul className="space-y-2 text-xs text-[#B8B8C8]">
                <li><a href="#templates" className="hover:text-[#ECC86A] transition-colors">Templates</a></li>
                <li><a href="#categories" className="hover:text-[#ECC86A] transition-colors">Categories</a></li>
                <li><a href="#packages" className="hover:text-[#ECC86A] transition-colors">Packages</a></li>
                <li><a href="#offers" className="hover:text-[#ECC86A] transition-colors">Offers</a></li>
              </ul>
            </div>
            <div>
              <h4 className="text-white font-semibold text-sm mb-4">Customer</h4>
              <ul className="space-y-2 text-xs text-[#B8B8C8]">
                <li><a href="/my-account" className="hover:text-[#ECC86A] transition-colors">My Account</a></li>
                <li><a href="#" className="hover:text-[#ECC86A] transition-colors">Customer Dashboard</a></li>
                <li><a href="#" className="hover:text-[#ECC86A] transition-colors">Support</a></li>
              </ul>
            </div>
            <div>
              <h4 className="text-white font-semibold text-sm mb-4">Legal</h4>
              <ul className="space-y-2 text-xs text-[#B8B8C8]">
                <li><a href="/privacy" className="hover:text-[#ECC86A] transition-colors">Privacy</a></li>
                <li><a href="/terms" className="hover:text-[#ECC86A] transition-colors">Terms</a></li>
                <li><a href="/refund" className="hover:text-[#ECC86A] transition-colors">Refund</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-[#1A1A26] pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6B6B84]">
            <p>Vijay Visuals · Made in India · Built for the World</p>
            <p>
              <a href="/privacy" className="hover:text-[#ECC86A]">Privacy</a> ·
              <a href="/terms" className="hover:text-[#ECC86A]">Terms</a> ·
              <a href="/refund" className="hover:text-[#ECC86A]">Refund</a>
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}

function categoryForTemplate(templateId: string): string {
  const template = TEMPLATES_DATA.find((t) => t.id === templateId);
  return template ? template.category : '';
}
