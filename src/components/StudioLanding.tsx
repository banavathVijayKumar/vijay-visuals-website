import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  CreditCard,
  ExternalLink,
  Eye,
  Globe,
  Instagram,
  LayoutDashboard,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Play,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { RazorpayTestCheckout } from './RazorpayTestCheckout';
import {
  BUSINESS_CATEGORIES,
  CONTACT_INFO,
  CORE_BUSINESS_CATEGORY_COUNT,
  CurrencyCode,
  FAQS,
  formatMoneyFromInr,
  getI18n,
  INDICATIVE_FX_DISCLOSURE,
  isFullPublicSurfaceLanguage,
  Lang,
  PLATFORM_SECTION,
  PLATFORM_SERVICES_DATA,
  PORTFOLIO_DATA,
  SUPPORTED_LANGUAGES,
  TEMPLATE_CATEGORY_COUNT,
  TEMPLATE_COUNT,
  TESTIMONIALS_DATA,
} from '../data/content';
import { apiFetch } from '../lib/api';
import { formatInr, describePlanCheckoutPrice } from '../lib/customerPricing';
import { initiatePlatformCheckout } from '../lib/razorpayClient';
import { fetchPaymentReadiness, DEFAULT_READINESS } from '../lib/paymentReadiness';
import {
  PACKAGE_CHECKOUT_BLOCKED_LABEL,
  PACKAGE_CHECKOUT_BLOCKED_NOTICE,
} from '../lib/packageCheckoutDisclosure';
import { getScrollBehavior } from '../lib/motion';
import { DEMO_STORE_SLUGS } from '../data/demo';
import { validateIndiaWhatsAppNumber } from '../../shared/indiaWhatsapp';
import { AppView, PlatformPlanRecord, TenantRecord } from '../types/platform';
import { VijayVisualsLogo } from './VijayVisualsLogo';
import { PWAInstallButton } from './PWAControls';
import { GlobalGrowthHub } from './GlobalGrowthHub';
import { CinematicHero } from './CinematicHero';
import { VideoShowcaseSection } from './VideoShowcaseSection';
import heroStudioImg from '../assets/images/hero_vijay_studio_1795055804014.jpg';
import fashionStoreImg from '../assets/images/store_fashion_royal_1795055802960.jpg';
import electronicsStoreImg from '../assets/images/store_electronics_audio_1795055804216.jpg';
import diningStoreImg from '../assets/images/store_gourmet_dining_1795055802368.jpg';

const PORTFOLIO_IMAGE_MAP: Record<string, string> = {
  'deccan-couture': fashionStoreImg,
  'nocturne-audio': electronicsStoreImg,
  'nizam-kitchen': diningStoreImg,
};

const PLATFORM_ICONS: Record<string, typeof Truck> = {
  'online-shopping': ShoppingBag,
  'business-management': LayoutDashboard,
  'delivery-tracking': Truck,
  'multi-store-commerce': Building2,
  'growth-insights': BarChart3,
};

/** Secondary, indicative-only conversion. INR stays primary for every price/CTA. */
function IndicativeAmount({
  amountInr,
  currency,
  fxRates,
  fxSource,
  className = '',
}: {
  amountInr: number;
  currency: CurrencyCode;
  fxRates: Record<string, number> | null;
  fxSource?: string | null;
  className?: string;
}) {
  const rate = fxRates?.[currency];
  if (
    currency === 'INR' ||
    !rate ||
    rate <= 0 ||
    !Number.isFinite(amountInr) ||
    amountInr <= 0
  ) {
    return null;
  }
  return (
    <span className={`block text-[10px] leading-relaxed text-[#8E8EA2] ${className}`}>
      {formatMoneyFromInr(amountInr, currency, fxRates)} · {INDICATIVE_FX_DISCLOSURE} · via{' '}
      {fxSource || 'live FX'}
    </span>
  );
}

interface StudioLandingProps {
  mode: 'studio' | 'marketplace';
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  currency?: CurrencyCode;
  fxRates?: Record<string, number> | null;
  fxSource?: string | null;
  tenants: TenantRecord[];
  plans: PlatformPlanRecord[];
  onNavigate: (view: AppView) => void;
  onUseTheme?: (themeId: string) => void;
  onOpenStorefront: (slug: string) => void;
  onOpenTracker: () => void;
  onNotify: (msg: string) => void;
}

export const StudioLanding: React.FC<StudioLandingProps> = ({
  mode,
  lang,
  onChangeLang,
  currency = 'INR',
  fxRates = null,
  fxSource = null,
  tenants,
  plans,
  onNavigate,
  onUseTheme,
  onOpenStorefront,
  onOpenTracker,
  onNotify,
}) => {
  const t = getI18n(lang);
  // Source-sentence translations for the scoped public surface. English is the
  // fallback for keys that do not have a reviewed Telugu translation.
  const tp = (text: string) => t[text] || text;
  const checkoutBlockedLabel = PACKAGE_CHECKOUT_BLOCKED_LABEL;
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [storeSearch, setStoreSearch] = useState('');

  // Stage 3 Modules 10 & 11: Server-Validated Platform Package Cart & Locked Quotation Builder
  const [selectedPlanCodes, setSelectedPlanCodes] = useState<string[]>(['business-website']);
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [serverCalc, setServerCalc] = useState<{
    items: Array<{ code: string; name: string; cycleLabel: string; lineTotalInr: number }>;
    oneTimeSubtotalInr: number;
    recurringSubtotalInr: number;
    gstInr: number;
    grandTotalInr: number;
    thirdPartyNote: string;
  } | null>(null);
  const [propName, setPropName] = useState('');
  const [propEmail, setPropEmail] = useState('');
  const [propPhone, setPropPhone] = useState('');
  const [propBiz, setPropBiz] = useState('');
  const [propBusy, setPropBusy] = useState(false);
  const [lockedProposal, setLockedProposal] = useState<{ proposalNumber: string; grandTotalInr: number; gstInr: number } | null>(null);

  const { profile, ownedTenants, openAuthModal } = useAuth();
  const [buyingPlan, setBuyingPlan] = useState<PlatformPlanRecord | null>(null);
  const [selectedCheckoutWebsiteId, setSelectedCheckoutWebsiteId] = useState('');
  const [purchasing, setPurchasing] = useState(false);
  const [paymentReadiness, setPaymentReadiness] = useState(DEFAULT_READINESS);
  const selectableCheckoutWebsites = useMemo(
    () => ownedTenants.filter((item) => Boolean(String(item.websiteId || '').trim())),
    [ownedTenants]
  );
  const activeCheckoutWebsiteId =
    selectableCheckoutWebsites.find((w) => w.websiteId === selectedCheckoutWebsiteId)?.websiteId ||
    selectableCheckoutWebsites[0]?.websiteId ||
    '';
  const checkoutPrice = useMemo(
    () => (buyingPlan ? describePlanCheckoutPrice(buyingPlan) : null),
    [buyingPlan]
  );

  const handleOpenBuyNow = (plan: PlatformPlanRecord) => {
    if (!paymentReadiness.testReady) {
      onNotify(PACKAGE_CHECKOUT_BLOCKED_NOTICE);
      return;
    }
    if (!profile) {
      openAuthModal('signin');
      onNotify(t.checkoutSignInRequired);
      return;
    }
    setBuyingPlan(plan);
  };

  // Retained for historical/webhook compatibility only. Preview platform
  // checkout offers Razorpay Test Mode exclusively; this handler is not wired
  // to any new-purchase UI.
  const handleConfirmPurchase = async () => {
    if (!buyingPlan) return;
    if (!paymentReadiness.testReady) {
      onNotify(PACKAGE_CHECKOUT_BLOCKED_NOTICE);
      return;
    }
    const checkoutPrice = describePlanCheckoutPrice(buyingPlan);
    if (!checkoutPrice || checkoutPrice.finalPayableInr <= 0) {
      onNotify(t.checkoutPriceUnavailable);
      return;
    }
    setPurchasing(true);
    try {
      await initiatePlatformCheckout({
        planCode: buyingPlan.code,
        planName: buyingPlan.name,
        billingCycle: buyingPlan.billingCycle as 'monthly' | 'yearly',
        prefill: {
          name: profile?.name || undefined,
          email: profile?.email || undefined,
          contact: profile?.phone || undefined,
        },
        onSuccess: (result) => {
          onNotify(`Razorpay Test payment verified: ${result.razorpayPaymentId}. Entitlement activation pending server webhook.`);
          setPurchasing(false);
          setBuyingPlan(null);
        },
        onError: (error) => {
          onNotify(error.message || 'Checkout failed. No payment was created.');
          setPurchasing(false);
        },
        onDismiss: () => {
          setPurchasing(false);
        },
      });
    } catch (error) {
      setPurchasing(false);
      onNotify(error instanceof Error ? error.message : 'Checkout failed.');
    }
  };

  // Platform Newsletter Consent Form
  const [platNewsEmail, setPlatNewsEmail] = useState('');
  const [platNewsConsent, setPlatNewsConsent] = useState(false);

  // Contact inquiry form (saved to D1 support_tickets)
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactSubject, setContactSubject] = useState(t.inquiryDefaultSubject);
  const [contactMsg, setContactMsg] = useState('');
  const [contactWhatsappOptIn, setContactWhatsappOptIn] = useState(false);
  const [submittingContact, setSubmittingContact] = useState(false);

  const matchesCategory = useCallback((itemCategory: string, selectedCatId: string): boolean => {
    if (selectedCatId === 'all') return true;
    const ic = (itemCategory || '').toLowerCase();
    const sc = selectedCatId.toLowerCase();
    if (ic === sc) return true;
    if (sc === 'grocery' && (ic.includes('grocery') || ic.includes('organic') || ic.includes('kirana') || ic.includes('provisions') || ic.includes('store') || ic.includes('dairy'))) return true;
    if (sc === 'clothing' && (ic.includes('clothing') || ic.includes('fashion') || ic.includes('silk') || ic.includes('boutique') || ic.includes('textile') || ic.includes('apparel') || ic.includes('couture'))) return true;
    if (sc === 'restaurant' && (ic.includes('restaurant') || ic.includes('cafe') || ic.includes('food') || ic.includes('kitchen') || ic.includes('dining') || ic.includes('biryani') || ic.includes('bakery'))) return true;
    if (sc === 'photography' && (ic.includes('photo') || ic.includes('studio') || ic.includes('cinema') || ic.includes('film') || ic.includes('visual'))) return true;
    if (sc === 'electronics' && (ic.includes('electro') || ic.includes('tech') || ic.includes('hardware') || ic.includes('gadget') || ic.includes('audio'))) return true;
    if (sc === 'professional_services' && (ic.includes('agency') || ic.includes('marketing') || ic.includes('consult') || ic.includes('service') || ic.includes('digital') || ic.includes('media'))) return true;
    if (sc === 'beauty_salon' && (ic.includes('beauty') || ic.includes('salon') || ic.includes('spa') || ic.includes('parlour'))) return true;
    if (sc === 'hotel' && (ic.includes('hotel') || ic.includes('resort') || ic.includes('hospitality') || ic.includes('lodge'))) return true;
    if (sc === 'gym' && (ic.includes('gym') || ic.includes('fitness') || ic.includes('workout') || ic.includes('crossfit'))) return true;
    if (sc === 'education' && (ic.includes('educat') || ic.includes('coach') || ic.includes('school') || ic.includes('academy') || ic.includes('institute'))) return true;
    if (sc === 'real_estate' && (ic.includes('real') || ic.includes('estate') || ic.includes('property') || ic.includes('realty'))) return true;
    if (sc === 'automobile' && (ic.includes('auto') || ic.includes('motor') || ic.includes('car') || ic.includes('bike') || ic.includes('garage'))) return true;
    return ic.includes(sc);
  }, []);

  const filteredTenants = useMemo(() => {
    return tenants.filter((item) => {
      const catMatch = matchesCategory(item.category, selectedCategory);
      const q = storeSearch.trim().toLowerCase();
      const textMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.tagline.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [tenants, selectedCategory, storeSearch, matchesCategory]);

  const togglePlanCode = (code: string) => {
    setSelectedPlanCodes((prev) =>
      prev.includes(code) ? (prev.length > 1 ? prev.filter((c) => c !== code) : prev) : [...prev, code]
    );
  };

  React.useEffect(() => {
    if (selectedPlanCodes.length === 0) return;
    let active = true;
    apiFetch<NonNullable<typeof serverCalc>>('/api/proposals/calculate', {
      method: 'POST',
      body: JSON.stringify({ planCodes: selectedPlanCodes, billingPeriod }),
    })
      .then((res) => {
        if (active) setServerCalc(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedPlanCodes, billingPeriod, plans]);

  useEffect(() => {
    fetchPaymentReadiness().then(setPaymentReadiness);
  }, []);

  const handleLockProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propName.trim() || !propEmail.trim() || !propPhone.trim() || !propBiz.trim()) {
      onNotify(t.proposalDetailsRequired);
      return;
    }
    setPropBusy(true);
    try {
      const res = await apiFetch<{ proposal: { proposalNumber: string; grandTotalInr: number; gstInr: number } }>(
        '/api/proposals',
        {
          method: 'POST',
          body: JSON.stringify({
            planCodes: selectedPlanCodes,
            billingPeriod,
            customerName: propName.trim(),
            customerEmail: propEmail.trim(),
            customerPhone: propPhone.trim(),
            businessName: propBiz.trim(),
          }),
        }
      );
      setLockedProposal(res.proposal);
      onNotify(
        `${t.proposalLockedPrefix} ${res.proposal.proposalNumber} ${t.proposalLockedSuffix}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.proposalLockFailed);
    } finally {
      setPropBusy(false);
    }
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMsg.trim()) {
      onNotify(t.inquiryNameEmailRequired);
      return;
    }
    const phoneCheck = contactPhone.trim()
      ? validateIndiaWhatsAppNumber(contactPhone.trim())
      : null;
    if (phoneCheck && !phoneCheck.ok) {
      onNotify(phoneCheck.error || t.inquiryPhoneInvalid);
      return;
    }
    if (contactWhatsappOptIn && !phoneCheck?.ok) {
      onNotify(t.inquiryWhatsappOptInRequired);
      return;
    }
    setSubmittingContact(true);
    try {
      const result = await apiFetch<{
        success?: boolean;
        whatsapp?: { status?: string; notice?: string };
      }>('/api/public/platform/project-inquiry', {
        method: 'POST',
        body: JSON.stringify({
          customerName: contactName.trim(),
          customerEmail: contactEmail.trim(),
          customerPhone: phoneCheck?.ok ? phoneCheck.value!.e164 : '',
          subject: contactSubject.trim() || t.projectInquirySubject,
          message: contactMsg.trim(),
          category: 'project_inquiry',
          whatsappOptIn: contactWhatsappOptIn,
        }),
      });
      setContactName('');
      setContactEmail('');
      setContactPhone('');
      setContactMsg('');
      setContactWhatsappOptIn(false);
      const waStatus = result?.whatsapp?.status;
      onNotify(
        waStatus && waStatus !== 'sent'
          ? `${t.inquirySavedWhatsapp} ${waStatus.replace(/_/g, ' ')}.`
          : t.inquirySavedNotice
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.inquiryFailed);
    } finally {
      setSubmittingContact(false);
    }
  };

  const renderMarketplaceSection = () => (
    <section id="marketplace" className="py-16 md:py-24 border-b border-[#1D1D26]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#D4AF37] mb-2">
              {t.marketplaceKicker}
            </p>
            <span className="inline-flex min-h-8 items-center rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[#ECC86A]">
              {t.marketplaceDemoBadge}
            </span>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
              {t.liveStoresTitle}
            </h2>
            <p className="text-sm text-[#9D9DB0] mt-2 max-w-2xl">{t.liveStoresSubtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#737388] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label={t.searchStorefrontsPlaceholder}
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder={t.searchStorefrontsPlaceholder}
                className="min-h-11 w-full pl-9 pr-3 py-2 text-xs rounded-md border border-[#262634] bg-[#0D0D13] text-white placeholder-[#6D6D80] focus:border-[#D4AF37] focus:outline-none sm:w-56"
              />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('builder')}
              className="min-h-11 px-4 py-2 text-xs font-semibold rounded-md bg-gold-gradient text-[#08080A] whitespace-nowrap shrink-0"
            >
              {t.createYourBusinessSite}
            </button>
          </div>
        </div>

        {/* Category Filter Tabs (Functional buttons, not static metadata pills) */}
        <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-3 mb-8 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-11 px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#D4AF37] text-[#08080A]'
                : 'bg-[#12121A] text-[#A5A5B8] hover:text-white border border-[#222230]'
            }`}
          >
            {t.allCategories} ({tenants.length})
          </button>
          {BUSINESS_CATEGORIES.map((cat) => {
            const count = tenants.filter((t) => matchesCategory(t.category, cat.id)).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-11 px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-[#D4AF37] text-[#08080A]'
                    : 'bg-[#12121A] text-[#A5A5B8] hover:text-white border border-[#222230]'
                }`}
              >
                {lang === 'te' ? cat.te : cat.label} {count > 0 ? `(${count})` : ''}
              </button>
            );
          })}
        </div>

        {filteredTenants.length === 0 ? (
          <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-10 text-center">
            <p className="text-sm text-[#A3A3B5] mb-4">
              {t.marketplaceEmpty}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('builder')}
              className="min-h-11 px-5 py-2.5 rounded-md bg-gold-gradient text-[#08080A] text-xs font-semibold"
            >
              {t.buildCategoryWebsite}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTenants.map((store) => (
              <article
                key={store.id}
                className="rounded-xl border border-[#21212E] bg-[#0E0E14] overflow-hidden flex flex-col hover:border-[#D4AF37]/50 transition-colors"
              >
                <div className="aspect-[4/3] bg-[#14141D] relative overflow-hidden">
                  {store.bannerImage ? (
                    <img
                      src={store.bannerImage}
                      alt={store.name}
                      width={1200}
                      height={896}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-luxury text-2xl text-[#D4AF37]">
                      {store.logoText}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#08080A]/85 via-[#08080A]/25 to-transparent" />
                  {DEMO_STORE_SLUGS.has(store.slug) && (
                    <span className="absolute left-3 top-3 rounded-full border border-[#D4AF37]/50 bg-[#08080A]/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#ECC86A]">
                      {t.demoSampleData}
                    </span>
                  )}
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-[#E8E8ED]">
                    <span className="font-mono-tabular text-[#ECC86A]">/site/{store.slug}</span>
                    <span>{store.pwaEnabled ? t.websitePlusPwa : t.websiteOnly}</span>
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="text-xs text-[#9898AA] mb-1.5 flex items-center gap-2">
                    <span className="capitalize">{store.category.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{store.codEnabled ? t.codUpi : t.onlyUpi}</span>
                    {store.customDomain && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{store.customDomain}</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-luxury text-lg font-semibold text-white mb-1.5">{store.name}</h3>
                  <p className="text-xs text-[#9E9EB2] leading-relaxed mb-5 flex-1">
                    {store.tagline || store.description}
                  </p>
                  <a
                    href={`/site/${encodeURIComponent(store.slug)}`}
                    onClick={(event) => {
                      event.preventDefault();
                      onOpenStorefront(store.slug);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md border border-[#D4AF37]/45 text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A] text-xs font-semibold transition-colors"
                  >
                    <span>{DEMO_STORE_SLUGS.has(store.slug) ? t.openDemoStorefront : t.openStore}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );

  if (mode === 'marketplace') {
    return (
      <div className="min-h-screen bg-[#08080A]">
        <div className="border-b border-[#1D1D26] bg-[#0B0B10] py-4">
          <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-[#A3A3B5]">{t.marketplaceExploreNote}</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onOpenTracker}
                className="inline-flex items-center gap-1.5 text-xs text-[#ECC86A] hover:underline"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>{t.trackOrder}</span>
              </button>
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
        {renderMarketplaceSection()}
      </div>
    );
  }

  return (
    <main id="main-content" className="bg-[#08080A] text-[#E8E8ED]">
      {/* Utility Sub-Bar (keeps Top Header strictly 3 zones) */}
      <div className="border-b border-[#181822] bg-[#0B0B10] w-full">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[#9D9DB0] text-[11px] sm:text-xs">
            <span className="truncate max-w-[200px] sm:max-w-none">{CONTACT_INFO.location}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenTracker}
              className="inline-flex min-h-11 items-center gap-1.5 text-[#ECC86A] hover:underline shrink-0"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>{t.trackOrder}</span>
            </button>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <select
              aria-label={t.quickLanguageSwitcher}
              value={lang}
              onChange={(e) => onChangeLang(e.target.value as Lang)}
              className="hidden min-h-11 rounded-md border border-[#252534] bg-[#0E0E15] px-2 py-1 text-[11px] text-[#ECC86A] focus:border-[#D4AF37] focus:outline-none sm:block sm:max-w-none sm:text-xs"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.englishName})
                </option>
              ))}
            </select>
            <PWAInstallButton compact />
          </div>
        </div>
        {!isFullPublicSurfaceLanguage(lang) && (
          <p className="border-t border-[#181822] px-3 py-1.5 text-center text-[11px] text-[#D8C7A5] sm:px-6">
            {t.partialTranslationNotice}
          </p>
        )}
      </div>

      {/* Cinematic 3D Studio Hero Section */}
      <CinematicHero
        lang={lang}
        onNavigate={onNavigate}
        onOpenQuote={() => {
          const el = document.getElementById('pricing');
          if (el) el.scrollIntoView({ behavior: getScrollBehavior() });
        }}
      />

      {/* Grounded Studio Core Capabilities Row */}
      <section className="py-8 border-b border-[#1C1C26] bg-[#070913]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-6">
            <div>
              <p className="font-luxury text-xl sm:text-2xl font-semibold text-white">
                {TEMPLATE_COUNT} {t.templatesStatSuffix}
              </p>
              <p className="text-xs text-[#8E8EA2] mt-1">
                {CORE_BUSINESS_CATEGORY_COUNT} {t.coreStatIndustryGroups} · {TEMPLATE_CATEGORY_COUNT}{' '}
                {t.coreStatReadyTemplates}
              </p>
            </div>
            <div>
              <p className="font-luxury text-xl sm:text-2xl font-semibold text-white">{t.customWebDesignTitle}</p>
              <p className="text-xs text-[#8E8EA2] mt-1">{t.customWebDesignDesc}</p>
            </div>
            <div>
              <p className="font-luxury text-xl sm:text-2xl font-semibold text-white">{t.rolePortalsTitle}</p>
              <p className="text-xs text-[#8E8EA2] mt-1">{t.rolePortalsDesc}</p>
            </div>
          </div>
        </div>
      </section>

      {/* About Vijay Visuals & Complete E-Commerce Architecture */}
      <section id="about" className="py-16 md:py-20 border-b border-[#1D1D26] bg-[#0B0B10] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-medium text-[#D4AF37]">{t.aboutKicker}</p>
              <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
                {t.aboutTitle}
              </h2>
              <p className="text-sm text-[#A1A1B5] leading-relaxed">{t.aboutBody}</p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('builder')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#D4AF37] text-[#08080A] text-sm font-semibold hover:bg-[#E5C453]"
                >
                  {t.launchYourWebsite}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('marketplace')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-[#2C2C3C] bg-[#12121A] text-sm font-medium text-[#E4E4EE] hover:border-[#D4AF37]/50"
                >
                  {t.exploreLiveWebsites}
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { title: t.aboutFeature1Title, desc: t.aboutFeature1Desc },
                { title: t.aboutFeature2Title, desc: t.aboutFeature2Desc },
                { title: t.aboutFeature3Title, desc: t.aboutFeature3Desc },
                { title: t.aboutFeature4Title, desc: t.aboutFeature4Desc },
              ].map((item) => (
                <div key={item.title} className="rounded-xl border border-[#20202C] bg-[#0F0F16] p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Check className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span>{item.title}</span>
                  </div>
                  <p className="text-xs text-[#A1A1B5] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Our Platform — exactly five connected-commerce capability cards */}
      <section
        id="services"
        aria-labelledby="our-platform-title"
        className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl mb-10 md:mb-12">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#D4AF37] mb-3">
              {t.platformEyebrow}
            </p>
            <h2
              id="our-platform-title"
              className="font-luxury text-3xl md:text-4xl font-bold tracking-wide text-white text-balance"
            >
              {PLATFORM_SECTION.title}
            </h2>
            <p className="mt-3 text-base md:text-lg font-medium leading-relaxed text-[#ECC86A]">
              {PLATFORM_SECTION.subtitle}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#A3A3B5]">
              {PLATFORM_SECTION.description}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {PLATFORM_SERVICES_DATA.map((service, index) => {
              const Icon = PLATFORM_ICONS[service.id] ?? ShoppingBag;
              return (
                <article
                  key={service.id}
                  className="group relative flex flex-col rounded-2xl border border-[#242432] bg-gradient-to-b from-[#101018] to-[#0B0B11] p-6 shadow-[0_10px_30px_rgba(0,0,0,0.25)] transition-all duration-300 hover:-translate-y-1 hover:border-[#D4AF37]/60 hover:shadow-[0_16px_40px_rgba(0,0,0,0.4)]"
                >
                  <div className="mb-5 flex items-start justify-between gap-4">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#ECC86A] transition-colors group-hover:bg-[#D4AF37]/20">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[11px] tracking-[0.2em] text-[#737387]">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <h3 className="font-luxury text-lg md:text-xl font-semibold leading-snug text-white">
                    {tp(service.title)}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#A9A9BA]">{tp(service.description)}</p>
                  <ul className="mt-5 space-y-2 border-t border-[#222230] pt-4">
                    {service.highlights.map((highlight) => (
                      <li
                        key={highlight}
                        className="flex items-start gap-2.5 text-xs leading-relaxed text-[#D5D5E0]"
                      >
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]" aria-hidden="true" />
                        <span>{tp(highlight)}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Official VIJAY VISUALS promotional demo showcase */}
      <VideoShowcaseSection lang={lang} onChangeLang={onChangeLang} onNavigate={onNavigate} />

      {/* Live Multi-Tenant Business Marketplace */}
      {renderMarketplaceSection()}

      {/* Portfolio & Testimonials */}
      <section id="portfolio" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="mb-12">
            <p className="text-xs font-medium text-[#D4AF37] mb-2">
              {t.portfolioKicker || 'Illustrative Studio Examples'}
            </p>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white">
              {t.portfolioTitle}
            </h2>
            <p className="mt-3 max-w-3xl text-xs leading-relaxed text-[#8E8EA2]">
              {t.portfolioDisclosure ||
                'Demonstration content only: names, quotes and workflow descriptions below are sample copy, not verified client testimonials or measured performance results.'}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-14">
            {PORTFOLIO_DATA.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#21212E] bg-[#0E0E14] overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-[#14141D]">
                  <img
                    src={PORTFOLIO_IMAGE_MAP[item.id] || heroStudioImg}
                    alt={item.title}
                    width={1200}
                    height={896}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-xs text-[#9898AA] mb-1">
                    {item.category} · {item.client}
                  </p>
                  <h3 className="font-luxury text-lg font-semibold text-white mb-2">{item.title}</h3>
                  <p className="text-xs font-mono-tabular text-[#ECC86A] mb-3">{item.metric}</p>
                  <p className="text-xs text-[#A3A3B5] leading-relaxed flex-1 mb-4">{item.summary}</p>
                  <a
                    href={`/site/${encodeURIComponent(item.slug)}`}
                    onClick={(event) => {
                      event.preventDefault();
                      onOpenStorefront(item.slug);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-[#ECC86A] hover:underline"
                  >
                    <span>{t.inspectSampleStorefront}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>

          <div id="testimonials" className="pt-8 scroll-mt-24">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <h3 className="font-luxury text-xl font-semibold text-white">{t.sampleTestimonialsTitle}</h3>
              <span className="rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-1 text-[11px] font-semibold text-[#ECC86A]">
                {t.testimonialDisclosure || 'Illustrative only · not verified customer reviews'}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {TESTIMONIALS_DATA.map((rev) => (
                <blockquote
                  key={rev.id}
                  className="rounded-xl border border-[#1E1E2A] bg-[#0C0C12] p-6 flex flex-col justify-between"
                >
                  <p className="text-sm text-[#D2D2DF] leading-relaxed mb-5">“{rev.quote}”</p>
                  <footer className="text-xs border-t border-[#1D1D28] pt-3">
                    <p className="font-semibold text-white">{rev.name}</p>
                    <p className="text-[#8E8EA0]">
                      {rev.role}, {rev.company} · {rev.location}
                    </p>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Transparent Pricing & Interactive Estimator (Module 11) */}
      <section id="pricing" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl mb-12">
            <p className="text-xs font-medium text-[#D4AF37] mb-2">{t.pricingKicker}</p>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
              {t.pricingTitle}
            </h2>
            <p className="text-sm text-[#A0A0B2] mt-2">{t.pricingSubtitle}</p>
          </div>

          {!paymentReadiness.testReady && (
            <div
              role="status"
              className="mb-8 rounded-lg border border-amber-500/40 bg-amber-950/20 p-4 text-xs leading-relaxed text-[#D8C7A5]"
            >
              <p className="font-semibold text-amber-300">{checkoutBlockedLabel}</p>
              <p className="mt-1">{PACKAGE_CHECKOUT_BLOCKED_NOTICE}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-10">
            {plans
              .filter((p) => p.active && p.category === 'website' && p.code !== 'free-start')
              .map((plan) => {
                let features: string[] = [];
                try {
                  features = JSON.parse(plan.featuresJson || '[]');
                } catch {
                  features = [];
                }
                const inCart = selectedPlanCodes.includes(plan.code);
                return (
                  <div
                    key={plan.id}
                    className={`rounded-xl border p-6 flex flex-col transition-colors ${
                      inCart ? 'border-[#D4AF37] bg-[#14120C]' : 'border-[#222230] bg-[#0E0E14]'
                    }`}
                  >
                    <p className="text-xs text-[#9D9DB0] mb-1">
                      {plan.billingCycle.replace('_', ' ')} ·{' '}
                      {plan.includesPwa ? t.priceIncludesPwa : t.priceEditableStarting}
                    </p>
                    <h3 className="font-luxury text-lg font-semibold text-white mb-2">{plan.name}</h3>
                    <p className="font-mono-tabular text-3xl font-bold text-[#ECC86A] mb-1">
                      {formatInr(plan.priceInr)}
                    </p>
                    <div className="mb-3 min-h-[1rem]">
                      <IndicativeAmount
                        amountInr={plan.priceInr}
                        currency={currency}
                        fxRates={fxRates}
                        fxSource={fxSource}
                      />
                    </div>
                    <ul className="space-y-2 text-xs text-[#CFCFDA] flex-1 mb-5">
                      {features.map((f, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="space-y-2 mb-3">
                      <button
                        type="button"
                        onClick={() => handleOpenBuyNow(plan)}
                        disabled={!paymentReadiness.testReady}
                        aria-disabled={!paymentReadiness.testReady}
                        className={`w-full py-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-opacity ${
                          paymentReadiness.testReady
                            ? 'bg-gold-gradient text-[#08080A] hover:opacity-95 shadow-sm'
                            : 'cursor-not-allowed border border-[#3A3A4B] bg-[#12121B] text-[#8E8EA2]'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>
                          {paymentReadiness.testReady
                            ? `${t.buyNowPrefix} · ${formatInr(plan.priceInr)}`
                            : checkoutBlockedLabel}
                        </span>
                      </button>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigate('builder')}
                          className="py-1.5 px-2 rounded-md border border-[#2B2B3C] text-[11px] font-medium text-[#C8C8D8] hover:text-white hover:border-[#D4AF37]/50 transition-colors"
                        >
                          {t.draftFirst}
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePlanCode(plan.code)}
                          className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors ${
                            inCart
                              ? 'bg-[#D4AF37]/20 text-[#ECC86A] border border-[#D4AF37]/60'
                              : 'border border-[#2B2B3C] text-[#8E8EA2] hover:text-[#ECC86A]'
                          }`}
                        >
                          {inCart ? t.inQuote : t.addToQuote}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#8A8A9C] border-t border-[#1D1D28] pt-3 leading-relaxed">
                      {plan.thirdPartyDisclosure}
                    </p>
                  </div>
                );
              })}
          </div>

          {/* Stage 3 Modules 10 & 11: Selectable Add-Ons + Server-Validated Shopping Cart & Locked Quotation Builder */}
          <div className="rounded-xl border border-[#242434] bg-[#0D0D13] p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-luxury text-xl font-semibold text-white">{t.cartTitle}</h3>
                  <p className="text-xs text-[#9E9EB2] mt-1">{t.cartSubtitle}</p>
                </div>
                <div className="inline-flex rounded-md border border-[#2A2A38] bg-[#08080C] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setBillingPeriod('monthly')}
                    className={`inline-flex min-h-11 items-center px-3 py-1 rounded ${billingPeriod === 'monthly' ? 'bg-[#D4AF37] text-[#08080A] font-semibold' : 'text-[#A3A3B5]'}`}
                  >
                    {t.billingMonthly}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingPeriod('yearly')}
                    className={`inline-flex min-h-11 items-center px-3 py-1 rounded ${billingPeriod === 'yearly' ? 'bg-[#D4AF37] text-[#08080A] font-semibold' : 'text-[#A3A3B5]'}`}
                  >
                    {t.billingYearly}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {plans
                  .filter((p) => p.active && (p.category === 'addon' || p.category === 'addon_ai' || p.category === 'addon_storage'))
                  .map((addon) => {
                    const checked = selectedPlanCodes.includes(addon.code);
                    return (
                      <label
                        key={addon.id}
                        className={`flex items-start justify-between gap-2 rounded-lg border p-3 cursor-pointer transition-colors ${
                          checked ? 'border-[#D4AF37] bg-[#16130B]' : 'border-[#1F1F2D] bg-[#09090D] hover:border-[#323246]'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePlanCode(addon.code)}
                            className="accent-[#D4AF37] mt-0.5"
                          />
                          <div>
                            <p className="text-white font-medium">{addon.name}</p>
                            <p className="text-[10px] text-[#8E8EA2] capitalize">{addon.billingCycle.replace('_', ' ')}</p>
                          </div>
                        </div>
                        <span className="text-right">
                          <span className="block font-mono-tabular text-[#ECC86A] font-semibold whitespace-nowrap">
                            {formatInr(addon.priceInr)}
                          </span>
                          <IndicativeAmount
                            amountInr={Number(addon.priceInr || 0)}
                            currency={currency}
                            fxRates={fxRates}
                            fxSource={fxSource}
                          />
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#20202E] pt-6 lg:pt-0 lg:pl-8 space-y-4 text-xs">
              <div>
                <p className="text-[#ECC86A] font-semibold mb-2">{t.cartSummaryTitle}</p>
          {!paymentReadiness.testReady && (
                  <p
                    role="status"
                    className="mb-3 rounded-md border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[10px] leading-relaxed text-[#D8C7A5]"
                  >
                    {PACKAGE_CHECKOUT_BLOCKED_NOTICE}
                  </p>
                )}
                <div className="space-y-1.5 max-h-40 overflow-y-auto border-b border-[#1E1E2B] pb-3">
                  {(serverCalc?.items || []).map((it) => (
                    <div key={it.code} className="flex justify-between gap-2">
                      <span className="text-[#CFCFDA] truncate">
                        {it.name} <span className="text-[10px] text-[#7E7E92]">({it.cycleLabel})</span>
                      </span>
                      <span className="font-mono-tabular text-white">₹{it.lineTotalInr.toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1 pt-3 font-mono-tabular">
                  <div className="flex justify-between text-[#9E9EB2]">
                    <span>{t.cartOneTimeSubtotal}</span>
                    <span>{formatInr(serverCalc?.oneTimeSubtotalInr ?? 0)}</span>
                  </div>
                  <IndicativeAmount
                    amountInr={serverCalc?.oneTimeSubtotalInr ?? 0}
                    currency={currency}
                    fxRates={fxRates}
                    fxSource={fxSource}
                  />
                  <div className="flex justify-between text-[#9E9EB2]">
                    <span>
                      {t.cartRecurringSubtotal} ({billingPeriod})
                    </span>
                    <span>{formatInr(serverCalc?.recurringSubtotalInr ?? 0)}</span>
                  </div>
                  <IndicativeAmount
                    amountInr={serverCalc?.recurringSubtotalInr ?? 0}
                    currency={currency}
                    fxRates={fxRates}
                    fxSource={fxSource}
                  />
                  <div className="flex justify-between text-[#9E9EB2]">
                    <span>{t.cartApplicableTaxes}</span>
                    <span className="text-right">{t.cartTaxesConfirmed}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-[#ECC86A] pt-2 border-t border-[#1E1E2B]">
                    <span>{t.cartBaseSubtotal}</span>
                    <span>
                      {formatInr(
                        (serverCalc?.oneTimeSubtotalInr ?? 0) + (serverCalc?.recurringSubtotalInr ?? 0)
                      )}
                    </span>
                  </div>
                  <IndicativeAmount
                    amountInr={(serverCalc?.oneTimeSubtotalInr ?? 0) + (serverCalc?.recurringSubtotalInr ?? 0)}
                    currency={currency}
                    fxRates={fxRates}
                    fxSource={fxSource}
                  />
                </div>

                {selectedPlanCodes.length > 0 && (() => {
                  const primaryPlan =
                    plans.find((p) => p.code === selectedPlanCodes[0] && p.category !== 'addon') ||
                    plans.find((p) => p.code === 'business-website') ||
                    plans[0];
                  return primaryPlan ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenBuyNow(primaryPlan)}
                        disabled={!paymentReadiness.testReady}
                        aria-disabled={!paymentReadiness.testReady}
                        className={`w-full mt-3 py-2.5 rounded-md font-semibold text-xs flex items-center justify-center gap-1.5 transition-opacity ${
                          paymentReadiness.testReady
                            ? 'bg-gold-gradient text-[#08080A] hover:opacity-95 shadow-sm'
                            : 'cursor-not-allowed border border-[#3A3A4B] bg-[#12121B] text-[#8E8EA2]'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>
                          {paymentReadiness.testReady
                            ? `${t.buyNowPrefix} ${primaryPlan.name} (${formatInr(primaryPlan.priceInr)})`
                            : checkoutBlockedLabel}
                        </span>
                      </button>
                      <IndicativeAmount
                        amountInr={primaryPlan.priceInr}
                        currency={currency}
                        fxRates={fxRates}
                        fxSource={fxSource}
                      />
                    </>
                  ) : null;
                })()}

                <p className="text-[10px] text-[#858599] mt-2 leading-relaxed">
                  {serverCalc?.thirdPartyNote || t.thirdPartyNoteFallback}
                </p>
              </div>

              {lockedProposal ? (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/20 p-4 space-y-2">
                  <p className="font-mono-tabular font-semibold text-emerald-300">
                    {t.lockedQuoteSaved} {lockedProposal.proposalNumber}
                  </p>
                  <p className="text-[11px] text-[#D5D5E2]">{t.lockedQuoteReady}</p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded border border-[#2A2A38] text-white"
                    >
                      {t.printPdf}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('builder')}
                      className="px-3 py-1.5 rounded bg-gold-gradient text-[#08080A] font-semibold"
                    >
                      {t.launchBuilder}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleLockProposal} className="space-y-2 pt-2 border-t border-[#1E1E2B]">
                  <p className="font-semibold text-white">{t.saveLockQuote}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <input aria-label={t.proposalNameLabel} type="text" required value={propName} onChange={(e) => setPropName(e.target.value)} placeholder={t.proposalNameLabel} className="min-h-11 rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-white" />
                    <input aria-label={t.proposalBusinessLabel} type="text" required value={propBiz} onChange={(e) => setPropBiz(e.target.value)} placeholder={t.proposalBusinessLabel} className="min-h-11 rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-white" />
                    <input aria-label={t.proposalEmailLabel} type="email" required value={propEmail} onChange={(e) => setPropEmail(e.target.value)} placeholder={t.proposalEmailLabel} className="min-h-11 rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-white" />
                    <input aria-label={t.proposalPhoneLabel} type="tel" required value={propPhone} onChange={(e) => setPropPhone(e.target.value)} placeholder={t.proposalPhoneLabel} className="min-h-11 rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-white" />
                  </div>
                  <button
                    type="submit"
                    disabled={propBusy}
                    className="min-h-11 w-full py-2.5 rounded-md bg-gold-gradient text-[#08080A] text-xs font-semibold"
                  >
                    {propBusy ? t.proposalLocking : t.proposalGenerate}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Module 14: Guided Customer Publishing Journey */}
          <div className="mt-10 rounded-xl border border-[#1E1E2B] bg-[#0B0B11] p-6">
            <p className="text-xs font-semibold text-[#D4AF37] mb-1">{t.guidedWorkflowKicker}</p>
            <h3 className="font-luxury text-lg font-semibold text-white mb-4">{t.guidedWorkflowTitle}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-[11px]">
              {t.workflowSteps.split('|').map((step) => (
                <div key={step} className="rounded border border-[#1F1F2D] bg-[#0E0E15] px-2.5 py-2 text-[#CFCFDA]">
                  {step}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Made in India Trust, Public Template Gallery, Free SEO Audit, Blog & Referral Program */}
      <GlobalGrowthHub lang={lang} onNavigate={onNavigate} onUseTheme={onUseTheme} onNotify={onNotify} />

      {/* ======================================================================== */}
      {/* Customer Journey — 4 Simple Steps */}
      {/* ======================================================================== */}
      <section id="customer-journey" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24 bg-[#09090E]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-12 text-center">
            <p className="text-xs font-medium text-[#D4AF37] mb-2">{t.journeyKicker}</p>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
              {t.journeyTitle}
            </h2>
            <p className="text-sm text-[#A0A0B2] mt-4">{t.journeySubtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { num: '1', title: t.step1Title, desc: t.step1Desc },
              { num: '2', title: t.step2Title, desc: t.step2Desc },
              { num: '3', title: t.step3Title, desc: t.step3Desc },
              { num: '4', title: t.step4Title, desc: t.step4Desc },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-[#222230] bg-[#0E0E14] p-6 flex flex-col"
              >
                <div className="w-10 h-10 rounded-full bg-[#D4AF37]/10 flex items-center justify-center mb-4">
                  <span className="text-[#D4AF37] font-bold text-lg">{step.num}</span>
                </div>
                <h3 className="font-luxury text-lg font-semibold text-white mb-2">{step.title}</h3>
                <p className="text-sm text-[#CFCFDA] leading-relaxed flex-1">{step.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
            <a
              href="/#pricing"
              onClick={(e) => {
                e.preventDefault();
                const el = document.getElementById('pricing');
                if (el) el.scrollIntoView({ behavior: getScrollBehavior() });
              }}
              className="inline-flex items-center justify-center gap-2 w-full py-4 rounded-xl bg-gold-gradient text-[#08080A] font-bold text-sm sm:text-base transition-all hover:opacity-95"
            >
              {t.ctaViewPricing}
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="/#android-app"
              onClick={(e) => {
                e.preventDefault();
                const el = document.getElementById('android-app');
                if (el) el.scrollIntoView({ behavior: getScrollBehavior() });
              }}
              className="inline-flex items-center justify-center gap-2 w-full py-4 rounded-xl border border-[#D4AF37]/60 bg-[#0E1324]/80 text-[#F5E2AC] font-bold text-sm sm:text-base transition-all hover:bg-[#D4AF37]/10 hover:border-[#ECC86A]"
            >
              {t.ctaGetAndroidApp}
              <Smartphone className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* ======================================================================== */}
      {/* Domain Pricing (Optional) */}
      {/* ======================================================================== */}
      <section id="domain-pricing" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24 bg-[#060609]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-12 text-center">
            <p className="text-xs font-medium text-[#D4AF37] mb-2">{t.domainSectionKicker}</p>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
              {t.domainSectionTitle}
            </h2>
            <p className="text-sm text-[#A0A0B2] mt-4">{t.domainSectionSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="rounded-xl border border-[#222230] bg-[#0E0E14] p-8 text-center">
              <div className="w-12 h-12 rounded-full bg-[#D4AF37]/10 flex items-center justify-center mx-auto mb-4">
                <Globe className="w-6 h-6 text-[#D4AF37]" />
              </div>
              <h3 className="font-luxury text-xl font-semibold text-white mb-2">{t.domainInLabel}</h3>
              <p className="font-mono-tabular text-3xl font-bold text-[#ECC86A] mb-2">{t.domainInPrice}</p>
              <p className="text-xs text-[#8A8A9C] leading-relaxed mb-6">{t.domainNote1}</p>
              <ul className="text-xs text-[#A0A0B2] space-y-2 text-left">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.domainNote2}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.domainNote3}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.domainNote4}</span>
                </li>
              </ul>
              <p className="text-[10px] text-[#B08A3C] mt-4">{t.domainDraftNotice}</p>
            </div>

            <div className="rounded-xl border border-[#222230] bg-[#0E0E14] p-8 text-center border-[#D4AF37]/30">
              <div className="w-12 h-12 rounded-full bg-[#D4AF37]/20 flex items-center justify-center mx-auto mb-4">
                <Globe className="w-6 h-6 text-[#D4AF37]" />
              </div>
              <h3 className="font-luxury text-xl font-semibold text-white mb-2">{t.domainComLabel}</h3>
              <p className="font-mono-tabular text-3xl font-bold text-[#ECC86A] mb-2">{t.domainComPrice}</p>
              <p className="text-xs text-[#8A8A9C] leading-relaxed mb-6">{t.domainNote1}</p>
              <ul className="text-xs text-[#A0A0B2] space-y-2 text-left">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.domainNote2}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.domainNote3}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.domainNote4}</span>
                </li>
              </ul>
              <p className="text-[10px] text-[#B08A3C] mt-4">{t.domainDraftNotice}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================================== */}
      {/* Hosting Pricing (Optional) */}
      {/* ======================================================================== */}
      <section id="hosting-pricing" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24 bg-[#09090E]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-12 text-center">
            <p className="text-xs font-medium text-[#D4AF37] mb-2">{t.hostingSectionKicker}</p>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
              {t.hostingSectionTitle}
            </h2>
            <p className="text-sm text-[#A0A0B2] mt-4">{t.hostingSectionSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { name: t.hostingStarter, price: t.hostingStarterPrice, desc: t.hostingStarterDesc },
              { name: t.hostingBusiness, price: t.hostingBusinessPrice, desc: t.hostingBusinessDesc },
              { name: t.hostingEcommerce, price: t.hostingEcommercePrice, desc: t.hostingEcommerceDesc },
              { name: t.hostingPwa, price: t.hostingPwaPrice, desc: t.hostingPwaDesc },
            ].map((h) => (
              <div
                key={h.name}
                className="rounded-xl border border-[#222230] bg-[#0E0E14] p-6 flex flex-col"
              >
                <h3 className="font-luxury text-lg font-semibold text-white mb-2">{h.name}</h3>
                <p className="font-mono-tabular text-2xl font-bold text-[#ECC86A] mb-2">{h.price}</p>
                <p className="text-sm text-[#CFCFDA] leading-relaxed flex-1 mb-6">{h.desc}</p>
                <button
                  type="button"
                  className="w-full py-2.5 rounded-md border border-[#D4AF37]/40 text-[11px] font-medium text-[#D4AF37]/80 hover:bg-[#D4AF37]/10 transition-colors"
                >
                  Contact for details
                </button>
              </div>
            ))}
          </div>

          <ul className="mt-8 text-xs text-[#8A8A9C] space-y-2">
            <li>{t.hostingNote1}</li>
            <li>{t.hostingNote2}</li>
            <li>{t.hostingNote3}</li>
          </ul>
          <p className="mt-4 text-[10px] text-[#B08A3C]">{t.hostingDraftNotice}</p>
        </div>
      </section>

      {/* ======================================================================== */}
      {/* Bundle Calculator */}
      {/* ======================================================================== */}
      <section id="bundle-calculator" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24 bg-[#060609]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-12 text-center">
            <p className="text-xs font-medium text-[#D4AF37] mb-2">{t.bundleSectionKicker}</p>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
              {t.bundleSectionTitle}
            </h2>
            <p className="text-sm text-[#A0A0B2] mt-4">{t.bundleSectionSubtitle}</p>
          </div>

          <div className="rounded-xl border border-[#222230] bg-[#0E0E14] p-8">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
              <div className="p-4 rounded-lg border border-[#1E1E2C] bg-[#09090D]">
                <p className="text-[10px] text-[#8A8A9C] uppercase tracking-wider">{t.bundlePackage}</p>
                <select
                  defaultValue="starter"
                  className="mt-2 w-full py-2 rounded border border-[#2A2A38] bg-[#08080C] text-white text-sm"
                >
                  <option value="starter">Starter Website — ₹2,999</option>
                  <option value="business">Business Website — ₹7,999</option>
                  <option value="ecommerce">E-Commerce Website — ₹14,999</option>
                  <option value="pwa">Website + PWA — ₹22,999</option>
                  <option value="enterprise">Enterprise — ₹49,999 onwards</option>
                </select>
              </div>
              <div className="p-4 rounded-lg border border-[#1E1E2C] bg-[#09090D]">
                <p className="text-[10px] text-[#8A8A9C] uppercase tracking-wider">{t.bundleDomain}</p>
                <select
                  defaultValue="in"
                  className="mt-2 w-full py-2 rounded border border-[#2A2A38] bg-[#08080C] text-white text-sm"
                >
                  <option value="none">None — I already have a domain</option>
                  <option value="in">.in Domain — ₹999/year</option>
                  <option value="com">.com Domain — ₹1,499/year</option>
                </select>
              </div>
              <div className="p-4 rounded-lg border border-[#1E1E2C] bg-[#09090D]">
                <p className="text-[10px] text-[#8A8A9C] uppercase tracking-wider">{t.bundleHosting}</p>
                <select
                  defaultValue="starter"
                  className="mt-2 w-full py-2 rounded border border-[#2A2A38] bg-[#08080C] text-white text-sm"
                >
                  <option value="none">None — I already have hosting</option>
                  <option value="starter">Starter Hosting — ₹1,999/year</option>
                  <option value="business">Business Hosting — ₹2,999/year</option>
                  <option value="ecommerce">E-Commerce Hosting — ₹4,999/year</option>
                  <option value="pwa">Website + PWA Hosting — ₹5,999/year</option>
                </select>
              </div>
              <div className="p-4 rounded-lg border border-[#1E1E2C] bg-[#09090D]">
                <p className="text-[10px] text-[#8A8A9C] uppercase tracking-wider">{t.bundleAndroidApp}</p>
                <select
                  defaultValue="none"
                  className="mt-2 w-full py-2 rounded border border-[#2A2A38] bg-[#08080C] text-white text-sm"
                >
                  <option value="none">None</option>
                  <option value="app">Android App — Starting ₹34,999</option>
                </select>
              </div>
            </div>

            <div className="border border-[#222230] bg-[#0A0A0F] rounded-lg p-6">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-[#A0A0B2]">{t.bundleFirstYear}</span>
                <span className="font-mono-tabular font-bold text-[#ECC86A]">₹5,997 + GST</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-[#A0A0B2]">{t.bundleSecondYear}</span>
                <span className="font-mono-tabular font-bold text-[#8A8A9C]">Contact for renewal rates</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-[#A0A0B2]">{t.bundleGst}</span>
                <span className="font-mono-tabular text-[#8A8A9C]">18% (estimated)</span>
              </div>
              <p className="mt-4 text-[10px] text-[#B08A3C]">{t.bundleDraftNotice}</p>
            </div>

            <div className="mt-6 text-xs text-[#8A8A9C] space-y-1">
              <p>• {t.bundleStarterTotal}</p>
              <p>• {t.bundleBusinessTotal}</p>
              <p>• {t.bundleEcommerceTotal}</p>
              <p>• {t.bundlePwaTotal}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================================== */}
      {/* Android App + Play Store */}
      {/* ======================================================================== */}
      <section id="android-app" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24 bg-[#09090E]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-12 text-center">
            <p className="text-xs font-medium text-[#D4AF37] mb-2">{t.androidSectionKicker}</p>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
              {t.androidSectionTitle}
            </h2>
            <p className="text-sm text-[#A0A0B2] mt-4">{t.androidSectionSubtitle}</p>
          </div>

          <div className="rounded-xl border border-[#222230] bg-[#0E0E14] p-8">
            <div className="flex flex-col md:flex-row gap-8 items-start md:items-center">
              <div className="md:w-1/2">
                <div className="w-16 h-16 rounded-2xl bg-[#D4AF37]/10 flex items-center justify-center mb-6">
                  <Smartphone className="w-8 h-8 text-[#D4AF37]" />
                </div>
                <h3 className="font-luxury text-2xl font-bold text-white mb-4">Android App Development</h3>
                <p className="font-mono-tabular text-2xl font-bold text-[#ECC86A] mb-6">{t.androidPrice}</p>
                <ul className="text-sm text-[#CFCFDA] space-y-3">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                    <span>Native Android app — separate from your website and PWA</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                    <span>You own your Google Play Developer account</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                    <span>App maintenance and updates priced separately</span>
                  </li>
                </ul>
              </div>
              <div className="md:w-1/2 space-y-3">
                <p className="text-sm text-[#A0A0B2] leading-relaxed">{t.androidNote1}</p>
                <p className="text-sm text-[#A0A0B2] leading-relaxed">{t.androidNote2}</p>
                <p className="text-sm text-[#A0A0B2] leading-relaxed">{t.androidNote3}</p>
                <p className="text-sm text-[#A0A0B2] leading-relaxed">{t.androidNote4}</p>
                <p className="text-sm text-[#A0A0B2] leading-relaxed">{t.androidNote5}</p>
                <p className="text-sm text-[#A0A0B2] leading-relaxed">{t.androidNote6}</p>
                <p className="text-sm text-[#A0A0B2] leading-relaxed">{t.androidNote7}</p>
                <p className="mt-4 text-[10px] text-[#B08A3C]">{t.androidDraftNotice}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================================== */}
      {/* Razorpay Payment Explanation */}
      {/* ======================================================================== */}
      <section id="razorpay-payments" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24 bg-[#060609]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-12 text-center">
            <p className="text-xs font-medium text-[#D4AF37] mb-2">{t.razorpaySectionKicker}</p>
            <h2 className="font-luxury text-2xl md:text-4xl font-bold text-white text-balance">
              {t.razorpaySectionTitle}
            </h2>
            <p className="text-sm text-[#A0A0B2] mt-4">{t.razorpaySectionSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="rounded-xl border border-[#222230] bg-[#0E0E14] p-8">
              <h3 className="font-luxury text-xl font-semibold text-white mb-4">{t.razorpayCustomerTitle}</h3>
              <p className="text-sm text-[#CFCFDA] leading-relaxed mb-6">{t.razorpayCustomerDesc}</p>
              <ul className="text-xs text-[#A0A0B2] space-y-2">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.razorpayNote1}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.razorpayNote2}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.razorpayNote3}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{t.razorpayGatewayNotice}</span>
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-[#222230] bg-[#0E0E14] p-8 border-amber-500/10">
              <h3 className="font-luxury text-xl font-semibold text-white mb-4">{t.razorpaySellerTitle}</h3>
              <p className="text-sm text-[#CFCFDA] leading-relaxed">{t.razorpaySellerDesc}</p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQs & Contact Form */}
      <section id="contact" className="py-16 md:py-24 border-b border-[#1D1D26] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-xs font-medium text-[#D4AF37] mb-2">{t.faqKicker}</p>
              <h2 className="font-luxury text-2xl md:text-3xl font-bold text-white">
                {t.faqTitle}
              </h2>
            </div>
            <div className="space-y-4">
              {FAQS.map((faq) => (
                <div key={faq.q} className="rounded-lg border border-[#20202D] bg-[#0D0D13] p-5">
                  <h3 className="text-sm font-semibold text-white mb-1.5">{tp(faq.q)}</h3>
                  <p className="text-xs text-[#A3A3B5] leading-relaxed">{tp(faq.a)}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl border border-[#222230] bg-[#0E0E14] p-6 md:p-8">
              <h3 className="font-luxury text-xl font-semibold text-white mb-1">
                {t.contactTitle}
              </h3>
              <p className="text-xs text-[#9A9AAE] mb-6">
                {t.contactIntroPrefix}
                {CONTACT_INFO.whatsappDisplay}).
              </p>
              <form onSubmit={handleInquirySubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[#A7A7B8] mb-1">{t.contactNameLabel}</label>
                    <input
                      aria-label={t.contactNameLabel}
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="w-full rounded-md border border-[#292938] bg-[#09090D] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A7A7B8] mb-1">{t.contactEmailLabel}</label>
                    <input
                      aria-label={t.contactEmailLabel}
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="w-full rounded-md border border-[#292938] bg-[#09090D] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[#A7A7B8] mb-1">{t.contactPhoneLabel}</label>
                    <input
                      aria-label={t.contactPhoneLabel}
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder={t.contactPhonePlaceholder}
                      className="w-full rounded-md border border-[#292938] bg-[#09090D] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A7A7B8] mb-1">{t.contactSubjectLabel}</label>
                    <input
                      aria-label={t.contactSubjectLabel}
                      type="text"
                      value={contactSubject}
                      onChange={(e) => setContactSubject(e.target.value)}
                      className="w-full rounded-md border border-[#292938] bg-[#09090D] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#A7A7B8] mb-1">{t.contactRequirementsLabel}</label>
                  <textarea
                    aria-label={t.contactRequirementsLabel}
                    rows={4}
                    required
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    placeholder={t.contactRequirementsPlaceholder}
                    className="w-full rounded-md border border-[#292938] bg-[#09090D] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <label className="flex min-h-11 items-center gap-2 text-[11px] text-[#9A9AAE] cursor-pointer">
                  <input
                    aria-label={t.contactConsentAria}
                    type="checkbox"
                    checked={contactWhatsappOptIn}
                    onChange={(e) => setContactWhatsappOptIn(e.target.checked)}
                    className="h-10 w-10 shrink-0 accent-[#D4AF37]"
                  />
                  <span>{t.contactWhatsappConsent}</span>
                </label>
                <button
                  type="submit"
                  disabled={submittingContact}
                  className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-md bg-gold-gradient text-[#08080A] text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingContact ? t.submittingInquiry : t.submitInquiry}</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer with Consent-Based Newsletter */}
      <footer className="bg-[#060609] py-12 text-xs text-[#8B8B9E]">
        <div className="max-w-7xl mx-auto px-6 space-y-8">
          <div className="rounded-lg border border-[#1B1B26] bg-[#0B0B11] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="text-white font-semibold">{t.newsletterTitle}</p>
              <p className="text-[11px] text-[#858599]">{t.newsletterSubtitle}</p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!platNewsConsent) {
                  onNotify(t.newsletterConsentRequired);
                  return;
                }
                try {
                  await apiFetch('/api/newsletter/subscribe', {
                    method: 'POST',
                    body: JSON.stringify({
                      email: platNewsEmail.trim(),
                      source: 'vijay_visuals_landing',
                      consentGiven: true,
                    }),
                  });
                  setPlatNewsEmail('');
                  setPlatNewsConsent(false);
                  onNotify(t.newsletterSubscribed);
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : t.newsletterFailed);
                }
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                aria-label={t.newsletterEmailLabel}
                type="email"
                required
                value={platNewsEmail}
                onChange={(e) => setPlatNewsEmail(e.target.value)}
                placeholder="you@business.in"
                className="rounded border border-[#282838] bg-[#08080C] px-3 py-1.5 text-white"
              />
              <label className="inline-flex min-h-11 items-center gap-1.5 text-[11px] text-[#9A9AAE] cursor-pointer">
                <input
                  aria-label={t.newsletterOptInAria}
                  type="checkbox"
                  checked={platNewsConsent}
                  onChange={(e) => setPlatNewsConsent(e.target.checked)}
                  className="h-10 w-10 shrink-0 accent-[#D4AF37]"
                />
                <span>{t.newsletterOptInLabel}</span>
              </label>
              <button type="submit" className="min-h-11 px-3.5 py-1.5 rounded bg-gold-gradient text-[#08080A] font-semibold">
                {t.newsletterSubscribe}
              </button>
            </form>
          </div>

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pt-4">
            <div>
              <VijayVisualsLogo variant="full" size="md" mode="dark" showTagline />
              <p className="mt-2 text-[#7D7D90]">
                {t.footerTagline} · {CONTACT_INFO.location}
              </p>
              <p className="mt-1 text-[11px] text-[#8A8AA0]">
                {t.footerThirdPartyNotice}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <a href="/privacy" className="inline-flex min-h-11 items-center hover:text-[#ECC86A]">
                {t.footerPrivacy}
              </a>
              <a href="/terms" className="inline-flex min-h-11 items-center hover:text-[#ECC86A]">
                {t.footerTerms}
              </a>
              <a href="/refund" className="inline-flex min-h-11 items-center hover:text-[#ECC86A]">
                {t.footerRefund}
              </a>
              <a href="/shipping" className="inline-flex min-h-11 items-center hover:text-[#ECC86A]">
                {t.footerShipping}
              </a>
              <a href="/cancellation" className="inline-flex min-h-11 items-center hover:text-[#ECC86A]">
                {t.footerCancellation}
              </a>
              <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-[#ECC86A]">
                {t.footerSitemap}
              </a>
              <a href="tel:+919381362201" className="inline-flex min-h-11 items-center gap-1.5 hover:text-[#ECC86A]">
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>+91 9381362201</span>
              </a>
              <a href={CONTACT_INFO.whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 hover:text-[#ECC86A]">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t.footerWhatsApp}</span>
              </a>
              <a href={CONTACT_INFO.instagramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 hover:text-[#ECC86A]">
                <Instagram className="w-3.5 h-3.5" />
                <span>@{CONTACT_INFO.instagram}</span>
              </a>
              <a href={CONTACT_INFO.instagramDmUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 hover:text-[#ECC86A]">
                <Instagram className="w-3.5 h-3.5" />
                <span>Instagram DM</span>
              </a>
              <a href={`mailto:${CONTACT_INFO.email}`} className="inline-flex min-h-11 items-center gap-1.5 hover:text-[#ECC86A]">
                <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{CONTACT_INFO.email}</span>
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Package Purchase Order Summary & Checkout Modal */}
      {buyingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-xl border border-[#2B2B3E] bg-[#0E0E15] p-6 text-xs text-[#E4E4EE] shadow-2xl max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => !purchasing && setBuyingPlan(null)}
              disabled={purchasing}
              aria-label={t.checkoutCloseModal}
              className="absolute top-4 right-4 p-1.5 rounded-md text-[#8E8EA2] hover:text-white hover:bg-[#1A1A26] transition-colors disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
              <h2 className="font-luxury text-lg font-bold text-white">{t.checkoutReviewTitle}</h2>
            </div>
            <p className="text-[#9E9EB2] text-[11px] mb-4">
              {t.checkoutSecureNote}
            </p>

            {/* Selected Package Details */}
            <div className="rounded-lg border border-[#232332] bg-[#12121B] p-4 mb-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-[#D4AF37]/20 text-[#ECC86A] mb-1">
                    {buyingPlan.category.toUpperCase()} {t.checkoutPackageSuffix}
                  </span>
                  <h3 className="font-luxury text-base font-bold text-white">{buyingPlan.name}</h3>
                  <p className="text-[11px] text-[#A2A2B6]">{t.checkoutFullAccess}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono-tabular text-xl font-bold text-[#ECC86A]">
                    {formatInr(checkoutPrice?.finalPayableInr ?? 0)}
                  </p>
                  <p className="text-[10px] text-[#7A7A8E]">{t.checkoutFinalPayableLabel}</p>
                </div>
              </div>

              {/* Price Calculation Breakdown */}
              <div className="border-t border-[#1E1E2C] pt-2.5 space-y-1.5 font-mono-tabular text-[11px]">
                <div className="flex justify-between text-[#A0A0B4]">
                  <span>{t.checkoutBasePriceLabel}</span>
                  <span>{formatInr(checkoutPrice?.basePriceInr ?? 0)}</span>
                </div>
                <div className="flex justify-between text-[#A0A0B4]">
                  <span>{t.checkoutSetupFeeLabel}</span>
                  <span>{formatInr(checkoutPrice?.setupFeeInr ?? 0)}</span>
                </div>
                <div className="flex justify-between text-[#A0A0B4]">
                  <span>{t.checkoutTemplateAddOnLabel}</span>
                  <span>{t.checkoutTemplateIncluded}</span>
                </div>
                <div className="flex justify-between text-[#A0A0B4]">
                  <span>
                    {t.checkoutGstLabel}
                    {checkoutPrice?.gstPercent ?? 0}
                    {t.checkoutServerConfigured}
                  </span>
                  <span className="text-right">
                    {checkoutPrice && checkoutPrice.gstPercent > 0
                      ? formatInr(checkoutPrice.gstAmountInr)
                      : t.checkoutNoneConfigured}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-[#1E1E2C]">
                  <span>{t.checkoutFinalPayableTotal}</span>
                  <span className="text-[#ECC86A]">{formatInr(checkoutPrice?.finalPayableInr ?? 0)}</span>
                </div>
                <IndicativeAmount
                  amountInr={checkoutPrice?.finalPayableInr ?? 0}
                  currency={currency}
                  fxRates={fxRates}
                  fxSource={fxSource}
                />
              </div>
              <p className="text-[10px] leading-relaxed text-[#8E8EA2]">
                {checkoutPrice?.taxNote || t.checkoutTaxUnavailable}
              </p>
                {!paymentReadiness.testReady && (
                <p
                  role="status"
                  className="rounded-md border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[10px] leading-relaxed text-[#D8C7A5]"
                >
                  {PACKAGE_CHECKOUT_BLOCKED_NOTICE}
                </p>
              )}
            </div>

            {/* What is Included */}
            <div className="rounded-lg border border-[#20202F] bg-[#0A0A0F] p-3 mb-4 space-y-2">
              <p className="font-semibold text-[#D4AF37] text-[11px]">{t.checkoutIncludedTitle}</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#C2C2D4]">
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{t.checkoutIncluded1}</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{t.checkoutIncluded2}</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{t.checkoutIncluded3}</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{t.checkoutIncluded4}</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{t.checkoutIncluded5}</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{t.checkoutIncluded6}</span>
                </li>
              </ul>
            </div>

            {/* Important Package Boundaries & Third-Party Disclosures */}
            <div className="rounded-lg border border-amber-500/20 bg-amber-950/10 p-3 mb-4 text-[10px] text-[#C4B79A] leading-relaxed space-y-1">
              <p className="font-semibold text-amber-300">{t.checkoutBoundariesTitle}</p>
              <p>{t.checkoutBoundaryDomain}</p>
              <p>{t.checkoutBoundaryHosting}</p>
              <p>{t.checkoutBoundaryGateway}</p>
            </div>

            {/* Customer Prefill Summary */}
            <div className="border border-[#1E1E2C] rounded-lg p-2.5 mb-5 bg-[#0A0A0F] flex items-center justify-between text-[11px]">
              <div>
                <span className="text-[#8E8EA0]">{t.checkoutBilledTo} </span>
                <span className="text-white font-medium">{profile?.name || t.checkoutCustomer}</span>
                <span className="text-[#8E8EA0]"> ({profile?.email || t.checkoutSignedInAccount})</span>
              </div>
              <span className="text-[10px] text-emerald-400 font-medium">{t.checkoutVerifiedAccount}</span>
            </div>

            {/* Preview platform checkout: Razorpay Test Mode only */}
            <div role="status" className="rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-3 mb-4 text-[10px] leading-relaxed text-[#D8C7A5]">
              Preview platform checkout uses Razorpay Test Mode only. Only Razorpay is the intended platform gateway. Online checkout remains disabled until activation.
            </div>

            {selectableCheckoutWebsites.length > 0 ? (
              <div className="mb-4 rounded-lg border border-[#1E1E2C] bg-[#0A0A0F] p-3">
                <label className="block text-[10px] uppercase tracking-wide text-[#8E8EA0] mb-1">
                  Target Website Draft
                </label>
                {selectableCheckoutWebsites.length === 1 ? (
                  <p className="text-[11px] font-medium text-white">
                    {selectableCheckoutWebsites[0].name} ({selectableCheckoutWebsites[0].slug})
                  </p>
                ) : (
                  <select
                    value={activeCheckoutWebsiteId}
                    onChange={(e) => setSelectedCheckoutWebsiteId(e.target.value)}
                    className="w-full rounded border border-[#2B2B3C] bg-[#08080C] px-2.5 py-2 text-[11px] text-white outline-none focus:border-[#D4AF37]"
                  >
                    {selectableCheckoutWebsites.map((site) => (
                      <option key={site.websiteId} value={site.websiteId}>
                        {site.name} ({site.slug})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <div role="status" className="mb-4 rounded-lg border border-amber-500/35 bg-amber-950/20 p-3 space-y-2 text-[11px] text-[#D8C7A5]">
                <p>
                  Create or save a website draft first so this package entitlement attaches to your website.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setBuyingPlan(null);
                    onNavigate('builder');
                  }}
                  className="rounded border border-[#D4AF37]/60 px-3 py-1.5 text-[11px] font-semibold text-[#ECC86A] hover:bg-[#D4AF37]/10"
                >
                  Open Website Builder to Create Draft
                </button>
              </div>
            )}

            <RazorpayTestCheckout
              planCode={buyingPlan.code}
              itemName={buyingPlan.name}
              purpose="platform_subscription"
              websiteId={activeCheckoutWebsiteId || undefined}
              prefill={{
                name: profile?.name || '',
                email: profile?.email || '',
                contact: profile?.phone || '',
              }}
              disabled={
                purchasing || !paymentReadiness.testReady || !checkoutPrice || !activeCheckoutWebsiteId
              }
              disabledReason={
                !paymentReadiness.testReady
                  ? PACKAGE_CHECKOUT_BLOCKED_NOTICE
                  : !checkoutPrice
                    ? 'Server-authoritative price is unavailable. Razorpay Test checkout is blocked.'
                    : !activeCheckoutWebsiteId
                      ? 'Create or select a website draft in Website Builder before purchasing a package.'
                      : 'Razorpay Test checkout is unavailable in this state.'
              }
              onVerified={() =>
                onNotify(
                  'Razorpay Test signature verified. Entitlement remains pending until the verified server webhook; do not pay again.'
                )
              }
            />

            {/* Modal Actions — Razorpay Test is the only platform checkout option */}
            <div className="space-y-2">
              <div
                role="status"
                className="w-full py-3 rounded-md border border-[#2B2B3C] text-[#B8B8C8] text-xs font-semibold flex items-center justify-center gap-2"
              >
                {!paymentReadiness.testReady ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>{checkoutBlockedLabel}</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4" />
                    <span>Use Razorpay Test Mode above — the only Preview platform checkout option.</span>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBuyingPlan(null);
                    onNavigate('builder');
                  }}
                  disabled={purchasing}
                  className="w-full py-2 rounded-md border border-[#2B2B3C] text-[11px] font-medium text-[#B8B8CA] hover:text-white hover:border-[#D4AF37]/50 transition-colors disabled:opacity-50"
                >
                  {t.checkoutCustomizeDraft}
                </button>
                <button
                  type="button"
                  onClick={() => !purchasing && setBuyingPlan(null)}
                  disabled={purchasing}
                  className="w-full py-2 rounded-md border border-[#2B2B3C] text-[11px] font-medium text-[#8E8EA0] hover:text-white transition-colors disabled:opacity-50"
                >
                  {t.checkoutCancel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
