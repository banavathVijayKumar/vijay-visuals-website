// ============================================================================
// TemplateSalesPage — Complete customer-facing sales page for each demo template
// Shows demo preview, benefits, features, package recommendation, price, GST,
// and BUY NOW button. No browser-side price authority; prices come from the
// approved package mapping and are enforced server-side.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  ExternalLink,
  Globe,
  Image,
  Layout,
  List,
  Lock,
  Mail,
  Monitor,
  Phone,
  Rocket,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tablet,
  Truck,
  User,
  X,
} from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { TEMPLATES_DATA, type BusinessTemplate } from '../lib/templatesData';
import {
  getTemplateVisual,
  TEMPLATE_VISUAL_DISCLOSURE,
  type TemplateVisual,
} from '../lib/templateVisuals';
import {
  TEMPLATE_PACKAGE_ASSIGNMENTS,
  getTemplatePackage,
  getFreeTemplatePackage,
  APPROVED_PACKAGE_CODES,
  CINEBHARAT_STANDALONE_PRICE,
  type ApprovedPackageCode,
  type FreeTemplateAssignment,
} from '../lib/templatePackageMapping';
import { planCodeForTemplate, CINEBHARAT_PLAN_CODE } from '@/functions/api/_planTiers';
import { apiFetch } from '../lib/api';
import { calculatePriceWithConfiguredTax, formatInr } from '../lib/customerPricing';
import {
  formatConfiguredGstLabel,
  resolveAuthoritativeGstSnapshot,
} from '../lib/platformGstClient';
import {
  fetchRazorpayCheckoutConfig,
  getRazorpayCheckoutHostEnvironment,
} from '../lib/razorpayPreviewClient';
import {
  fetchPaymentReadiness,
  isCheckoutEnabledForHost,
  DEFAULT_READINESS,
} from '../lib/paymentReadiness';
import {
  PACKAGE_CHECKOUT_BLOCKED_LABEL,
  PACKAGE_CHECKOUT_BLOCKED_NOTICE,
} from '../lib/packageCheckoutDisclosure';
import { useAuth } from '../hooks/useAuth';
import { RazorpayTestCheckout } from './RazorpayTestCheckout';
import { CongratulationsScreen } from '../components/customer/CongratulationsScreen';
import { AddOnCatalogue } from './AddOnCatalogue';

interface TemplateSalesPageProps {
  templateId: string;
  lang: Lang;
  onBack: () => void;
  onUseTemplate: (templateId: string) => void;
  onNavigateDemo: (slug: string) => void;
  onOpenDashboard?: () => void;
  onNotify: (msg: string) => void;
}

  const GST_PERCENT = 0;

function translate(lang: Lang, en: string, te: string): string {
  return lang === 'te' ? te : en;
}

function formatMoney(value: number): string {
  return `₹${value.toLocaleString('en-IN')}`;
}

export function TemplateSalesPage({
  templateId,
  lang,
  onBack,
  onUseTemplate,
  onNavigateDemo,
  onOpenDashboard,
  onNotify,
}: TemplateSalesPageProps) {
  const t = getI18n(lang);
  const { supabaseUser, profile, isPlatformOwner, loading: authLoading, openAuthModal } = useAuth();
  const isAuthenticated = Boolean(supabaseUser && profile);

  // Server-fetched template pricing (authoritative). Falls back to package
  // price only while the server request is in flight.
  const [templatePrice, setTemplatePrice] = useState<number | null>(null);
  const [templateGstPercent, setTemplateGstPercent] = useState<number | null>(null);
  const [templateGstAmount, setTemplateGstAmount] = useState<number | null>(null);
  const [templateTotal, setTemplateTotal] = useState<number | null>(null);
  const [pricingLoaded, setPricingLoaded] = useState(false);
  const [pricingError, setPricingError] = useState<string | null>(null);

  const template = useMemo(
    () => TEMPLATES_DATA.find((tmpl) => tmpl.id === templateId),
    [templateId]
  );
  const visual = template ? getTemplateVisual(template.id) : null;
  const demoSlug = template ? getDemoSlug(template.id) : null;
  const isCineBharat = templateId === 'cinebharat-premium';
  const assignment = useMemo(
    () => getTemplatePackage(templateId),
    [templateId]
  );
  const freeAssignment = useMemo(
    () => (assignment ? undefined : getFreeTemplatePackage(templateId)),
    [assignment, templateId]
  );
  const packageInfo = assignment
    ? APPROVED_PACKAGE_CODES[assignment.packageCode]
    : null;

  if (!template) {
    return (
      <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col items-center justify-center py-20">
        <h1 className="text-white font-bold text-xl">
          {translate(lang, 'Template Not Found', 'టెంప్లేట్ కనుగొనబడలేదు')}
        </h1>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 inline-flex items-center gap-1.5 rounded-md border border-[#2B2B3C] bg-[#101018] px-4 py-2 text-[12px] font-semibold text-[#C5C5D6] hover:text-white"
        >
          <ArrowRight className="w-4 h-4 rotate-180" />
          {translate(lang, 'Back to Marketplace', 'మార్కెట్‌ప్లేస్‌కు వెనుక')}
        </button>
      </div>
    );
  }

  // Calculate GST-inclusive price server-side style (client-side display only;
  // server enforces final amount at checkout)
  const basePrice = isCineBharat ? CINEBHARAT_STANDALONE_PRICE : packageInfo?.price ?? 0;
  const gstAmount = Math.round((basePrice * GST_PERCENT) / 100);
  const finalPayable = basePrice + gstAmount;

  // Authoritative template pricing from the server (D1 subscription_plans).
  // Falls back to the approved package price while the server request is in flight.
  const displayPrice = templatePrice !== null ? templatePrice : basePrice;
  const displayGstPercent = templateGstPercent !== null ? templateGstPercent : GST_PERCENT;
  const displayGstAmount = templateGstAmount !== null ? templateGstAmount : gstAmount;
  const displayTotal = templateTotal !== null ? templateTotal : finalPayable;

  // Fetch authoritative template pricing from the server (D1 subscription_plans).
  useEffect(() => {
    let active = true;
    apiFetch<{
      packages: Array<{
        code: string;
        name: string;
        priceInr: number;
        gstPercent: number;
        gstAmountInr: number;
        totalInr: number;
        currency: string;
      }>;
      gst: { registrationStatus: string; taxRatePercent: number };
    }>('/api/platform/pricing/packages')
      .then((data) => {
        if (!active) return;
        const pkg = data.packages.find((p) => p.code === (isCineBharat ? CINEBHARAT_PLAN_CODE : planCodeForTemplate(templateId)));
        const gstSnapshot = resolveAuthoritativeGstSnapshot(data.gst);
        if (pkg) {
          setTemplatePrice(pkg.priceInr);
          setTemplateGstPercent(pkg.gstPercent);
          setTemplateGstAmount(pkg.gstAmountInr);
          setTemplateTotal(pkg.totalInr);
        } else {
          const fallbackTax = calculatePriceWithConfiguredTax({
            basePriceInr: basePrice,
            gstPercent: gstSnapshot.effectiveGstPercent,
          });
          setTemplatePrice(basePrice);
          setTemplateGstPercent(gstSnapshot.effectiveGstPercent);
          setTemplateGstAmount(fallbackTax.gstAmountInr);
          setTemplateTotal(fallbackTax.finalPayableInr);
        }
        setPricingError(null);
        setPricingLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setPricingError('Unable to confirm server tax rate; showing configured 0% GST.');
        setPricingLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [templateId]);

  const [showPurchaseFlow, setShowPurchaseFlow] = useState(false);
  const [showCongrats, setShowCongrats] = useState(false);
  const [paymentVerified, setPaymentVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkoutUnavailable, setCheckoutUnavailable] = useState<boolean | null>(null);
  const [paymentReadiness, setPaymentReadiness] = useState(DEFAULT_READINESS);
  const [alreadyOwnedTemplate, setAlreadyOwnedTemplate] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const checkoutHostEnv = getRazorpayCheckoutHostEnvironment();
  const isFreeCatalogTemplate = !isCineBharat && !assignment && template?.badge === 'Free';
  const targetPlanCode = isCineBharat ? CINEBHARAT_PLAN_CODE : planCodeForTemplate(templateId);
  const [savedDraft, setSavedDraft] = useState<Record<string, any> | null>(null);
  const [deliveryState, setDeliveryState] = useState<{
    websiteId?: string;
    publicSlug?: string;
    websiteUrl?: string;
    orderId?: string;
    paymentId?: string;
    retryable?: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    try {
      const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('vv_anonymous_builder_draft') : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.templateId === templateId) {
          setSavedDraft(parsed);
        }
      }
    } catch {}
    if (!isAuthenticated) {
      return () => {
        active = false;
      };
    }
    apiFetch<{ ok: boolean; draft: Record<string, any> | null }>(
      `/api/customer/website-draft/load?templateId=${encodeURIComponent(templateId)}`
    )
      .then((res) => {
        if (active && res.ok && res.draft) {
          setSavedDraft(res.draft);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [templateId, isAuthenticated]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    fetchPaymentReadiness()
      .then((readiness) => {
        if (active) setPaymentReadiness(readiness);
      })
      .catch(() => {});
    fetchRazorpayCheckoutConfig()
      .then(() => {
        if (active) setCheckoutUnavailable(false);
      })
      .catch(() => {
        if (active) setCheckoutUnavailable(true);
      });
    timer = setTimeout(() => {
      if (active) setCheckoutUnavailable(false);
    }, 10000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated || isPlatformOwner || !targetPlanCode) {
      setAlreadyOwnedTemplate(false);
      return () => {
        active = false;
      };
    }
    apiFetch<{ ok: boolean; ownedPlanCodes?: string[] }>('/api/customer/template-purchases', {
      method: 'GET',
    })
      .then((res) => {
        if (!active || !res?.ok) return;
        setAlreadyOwnedTemplate((res.ownedPlanCodes || []).includes(targetPlanCode));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, isPlatformOwner, targetPlanCode]);

  const handlePurchaseComplete = useCallback(
    async (result: any, order: any) => {
      setBusy(true);
      const razorpayOrderId = String(result?.razorpayOrderId || order?.razorpayOrderId || '');
      const razorpayPaymentId = String(result?.razorpayPaymentId || '');
      try {
        const activation = await apiFetch<{
          ok: boolean;
          activated?: boolean;
          alreadyActive?: boolean;
          activationStatus?: string;
          websiteId?: string;
          publicSlug?: string;
          websiteUrl?: string;
          status?: string;
        }>('/api/customer/package-activation', {
          method: 'POST',
          body: JSON.stringify({
            razorpayOrderId,
            razorpayPaymentId,
          }),
        });
        if ((activation?.activated || activation?.alreadyActive) && activation?.websiteId) {
          setDeliveryState({
            websiteId: activation.websiteId,
            publicSlug: activation.publicSlug,
            websiteUrl: activation.websiteUrl,
            orderId: razorpayOrderId,
            paymentId: razorpayPaymentId,
            retryable: false,
          });
          setShowPurchaseFlow(false);
          setPaymentVerified(false);
          setShowCongrats(true);
          onNotify('Customized template purchased and automatically delivered to your Customer Dashboard!');
          return;
        }
        setDeliveryState({
          orderId: razorpayOrderId,
          paymentId: razorpayPaymentId,
          retryable: true,
        });
        setPaymentVerified(true);
        setShowCongrats(false);
      } catch {
        setDeliveryState({
          orderId: razorpayOrderId,
          paymentId: razorpayPaymentId,
          retryable: true,
        });
        setPaymentVerified(true);
        setShowCongrats(false);
      } finally {
        setBusy(false);
      }
    },
    [onNotify]
  );

  const handleRetryDelivery = async () => {
    if (!deliveryState?.orderId) return;
    setBusy(true);
    try {
      const activation = await apiFetch<{
        ok: boolean;
        activated?: boolean;
        alreadyActive?: boolean;
        activationStatus?: string;
        websiteId?: string;
        publicSlug?: string;
        websiteUrl?: string;
      }>('/api/customer/package-activation', {
        method: 'POST',
        body: JSON.stringify({
          razorpayOrderId: deliveryState.orderId,
          razorpayPaymentId: deliveryState.paymentId,
        }),
      });
      if ((activation?.activated || activation?.alreadyActive) && activation?.websiteId) {
        setDeliveryState({
          websiteId: activation.websiteId,
          publicSlug: activation.publicSlug,
          websiteUrl: activation.websiteUrl,
          orderId: deliveryState.orderId,
          paymentId: deliveryState.paymentId,
          retryable: false,
        });
        setPaymentVerified(false);
        setShowPurchaseFlow(false);
        setShowCongrats(true);
        onNotify('Your customized website has been delivered to your dashboard.');
      } else {
        onNotify('Webhook verification still settling. Retry in a few seconds — you will not be charged again.');
      }
    } catch {
      onNotify('Automatic delivery retry pending. Check your Customer Dashboard Orders/Retry section.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 min-h-16 py-2 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex shrink-0 whitespace-nowrap items-center gap-1.5 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180 shrink-0" />
            <span className="text-xs sm:text-sm font-medium">{translate(lang, 'Back to Templates', 'టెంప్లేట్లకు వెనుక')}</span>
          </button>
          <h1 className="text-base sm:text-2xl font-serif font-bold text-white truncate text-right sm:text-center">{template.name}</h1>
          <div className="hidden sm:block w-10 shrink-0" />
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto px-6 sm:px-8 py-12">
        {/* Hero: Template preview + badges */}
        <div className="mb-8">
          <div className="relative h-[400px] sm:h-[500px] rounded-2xl overflow-hidden border border-[#242433] bg-[#151522]">
            <img
              src={visual?.hero || `/templates/${template.id}/hero.jpg`}
              alt={`${template.name} template preview`}
              width={1200}
              height={800}
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-[#060609]/40" />
            <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#060609]/80 backdrop-blur text-[10px] font-semibold text-[#ECC86A]">
                <Sparkles className="w-3 h-3" />
                {template.badge}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#242433]/60 bg-[#060609]/80 backdrop-blur text-[10px] font-semibold text-[#B8B8C8]">
                {template.category}
              </span>
              {isCineBharat && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#060609]/80 backdrop-blur text-[10px] font-bold text-[#F5E2AC]">
                  Standalone Exception · ₹8,999
                </span>
              )}
            </div>
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap sm:flex-nowrap items-end justify-between gap-2.5 p-3 sm:p-4 bg-gradient-to-t from-[#060609]/90 via-[#060609]/55 to-transparent">
              <div className="flex min-w-0 flex-1 basis-56 items-end gap-2">
                <img
                  src={visual?.logo || `/templates/${template.id}/logo.svg`}
                  alt={visual?.businessName || template.name}
                  width={48}
                  height={48}
                  loading="lazy"
                  decoding="async"
                  className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-lg border border-white/25 bg-black/50 object-cover"
                />
                <div className="min-w-0 mb-0.5">
                  <div className="truncate text-sm font-semibold text-white">
                    {visual?.businessName || template.name}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-[#D8D8E6]">
                    {visual?.subheadline || template.description}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-[#08080A]/90 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#F0F0F8]">
                Sample business · demo only
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-[#8E8EA2] uppercase tracking-wider">
              Business Category
            </span>
            <span className="px-3 py-1 rounded border border-[#242433] bg-[#0A0A0F] text-[11px] text-[#C5C5D6]">
              {template.category}
            </span>
            <span className="px-3 py-1 rounded border border-[#242433] bg-[#0A0A0F] text-[11px] text-[#C5C5D6]">
              {visual?.sampleItems.length} sample listings
            </span>
            <span className="px-3 py-1 rounded border border-[#242433] bg-[#0A0A0F] text-[11px] text-[#C5C5D6]">
              Desktop + Mobile ready
            </span>
          </div>
        </div>

        {/* Description */}
        <div className="mb-8">
          <h2 className="text-lg font-bold text-white mb-2">
            {translate(lang, 'About This Template', 'ఈ టెంప్లేట్ గురించి')}
          </h2>
          <p className="text-sm text-[#B8B8C8] leading-relaxed max-w-2xl">
            {template.description}
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-[#8E8EA2]">
            {TEMPLATE_VISUAL_DISCLOSURE}
          </p>
        </div>

        {/* Main content grid */}
        <div className="grid lg:grid-cols-12 gap-8">
          {/* Left column: Features, benefits, problems */}
          <div className="lg:col-span-7 space-y-8">
            {/* Suitable business types */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <User className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Suitable Business Types', 'ఉ త్తమమైన వ్యాపార రకాలు')}
                </h3>
              </div>
              <p className="text-sm text-[#B8B8C8] mb-4">
                {translate(
                  lang,
                  'This template is designed for businesses in the following categories.',
                  'ఈ టెంప్లేట్ క్రింది వర్గాల వ్యాపారాల కోసంృష్టించబడింది.'
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                {getSuitableBusinessTypes(template.category).map((type, i) => (
                  <span
                    key={i}
                    className="px-3 py-1.5 rounded border border-[#242433] bg-[#0A0A0F] text-xs text-[#C5C5D6]"
                  >
                    {type}
                  </span>
                ))}
              </div>
            </section>

            {/* What the customer can do */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Rocket className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'What You Can Do With This Website', 'ఈ వెబ్‌సైట్‌తో మీరు చేయగలది')}
                </h3>
              </div>
              <ul className="space-y-3 text-sm text-[#B8B8C8] leading-relaxed">
                {getCustomerActions(template).map((action, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                    <span>{action}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Customer benefits */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Customer Benefits', 'వినియోగదారు ప్రయోజనాలు')}
                </h3>
              </div>
              <ul className="space-y-3 text-sm text-[#B8B8C8] leading-relaxed">
                {getCustomerBenefits(template).map((benefit, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Problems it solves */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Lock className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Problems This Template Solves', 'ఈ టెంప్లేట్ పరిష్కరించు సమస్యలు')}
                </h3>
              </div>
              <ul className="space-y-3 text-sm text-[#B8B8C8] leading-relaxed">
                {getProblemsSolved(template).map((problem, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="w-3.5 h-3.5 text-[#F8AFAF] shrink-0 mt-0.5">✕</span>
                    <span>{problem}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Right column: Demo preview, features, package, BUY NOW */}
          <div className="lg:col-span-5 space-y-8">
            {/* Demo / Customized Live Preview */}
            <section className="rounded-2xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-base font-bold text-white">
                    {savedDraft
                      ? translate(lang, 'Live Customized Preview', 'లైవ్ కస్టమైజ్డ్ ప్రివ్యూ')
                      : translate(lang, 'Live Demo Preview', 'లైవ్ డెమో ప్రివ్యూ')}
                  </h3>
                  {savedDraft && (
                    <p className="text-[11px] text-[#ECC86A] mt-0.5">
                      Showing your saved customization draft ({savedDraft.name || visual?.businessName})
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-[#242433] bg-[#101018] p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    aria-label="Desktop preview"
                    className={`rounded px-2 py-1 text-[10px] font-semibold flex items-center gap-1 ${previewDevice === 'desktop' ? 'bg-[#D4AF37] text-[#08080A]' : 'text-[#A3A3B5]'}`}
                  >
                    <Monitor className="w-3 h-3" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('tablet')}
                    aria-label="Tablet preview"
                    className={`rounded px-2 py-1 text-[10px] font-semibold flex items-center gap-1 ${previewDevice === 'tablet' ? 'bg-[#D4AF37] text-[#08080A]' : 'text-[#A3A3B5]'}`}
                  >
                    <Tablet className="w-3 h-3" /> Tablet
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    aria-label="Mobile preview"
                    className={`rounded px-2 py-1 text-[10px] font-semibold flex items-center gap-1 ${previewDevice === 'mobile' ? 'bg-[#D4AF37] text-[#08080A]' : 'text-[#A3A3B5]'}`}
                  >
                    <Smartphone className="w-3 h-3" /> Mobile
                  </button>
                </div>
              </div>
              <div
                className={`relative h-[300px] mx-auto rounded-xl overflow-hidden border border-[#242433] bg-[#08080A] mb-4 transition-all ${
                  previewDevice === 'mobile' ? 'max-w-[320px]' : previewDevice === 'tablet' ? 'max-w-[540px]' : 'w-full'
                }`}
              >
                <img
                  src={savedDraft?.bannerImage || visual?.hero || `/templates/${template.id}/hero.jpg`}
                  alt={savedDraft?.bannerAlt || `${template.name} demo preview`}
                  width={600}
                  height={400}
                  loading="lazy"
                  decoding="async"
                  style={{
                    objectPosition: `${savedDraft?.bannerFocalX ?? 50}% ${savedDraft?.bannerFocalY ?? 50}%`,
                  }}
                  className="w-full h-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-[#060609]/40" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
                  <div className="flex items-end gap-2">
                    <img
                      src={savedDraft?.logoImage || visual?.logo || `/templates/${template.id}/logo.svg`}
                      alt={savedDraft?.logoAlt || savedDraft?.name || visual?.businessName || template.name}
                      width={40}
                      height={40}
                      loading="lazy"
                      decoding="async"
                      className="h-9 w-9 shrink-0 rounded border border-white/25 bg-black/50 object-cover"
                    />
                    <div className="min-w-0 mb-1">
                      <div className="truncate text-sm font-semibold text-white">
                        {savedDraft?.name || visual?.businessName || template.name}
                      </div>
                      <p className="mt-0.5 text-[10px] text-[#D8D8E6] line-clamp-1">
                        {savedDraft?.heroHeadline || savedDraft?.tagline || visual?.headline || template.description}
                      </p>
                      {savedDraft?.ctaText && (
                        <span
                          className="mt-1 inline-block rounded px-2 py-0.5 text-[9px] font-bold text-[#08080A]"
                          style={{ backgroundColor: savedDraft.primaryColor || '#D4AF37' }}
                        >
                          {savedDraft.ctaText}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-[#08080A]/85 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-[#F0F0F8]">
                    {savedDraft ? 'Your Custom Draft' : demoSlug ? 'Demo content' : 'Visual preview'}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => {
                    if (demoSlug) {
                      onNavigateDemo(demoSlug);
                    } else {
                      onNotify('Interactive demo opens inside the Customize Template live preview editor.');
                    }
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#2B2B3C] bg-[#101018] px-3 py-2 text-xs font-semibold text-[#C5C5D6] hover:text-white"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {translate(lang, 'View Demo', 'డెమోని చూడండి')}
                </button>
                <button
                  type="button"
                  onClick={() => onUseTemplate(template.id)}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/50 bg-[#17140B] px-3 py-2 text-xs font-bold text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A]"
                >
                  <Layout className="w-3.5 h-3.5" />
                  {savedDraft
                    ? translate(lang, 'Edit Customized Design', 'కస్టమైజ్డ్ డిజైన్‌ను సవరించండి')
                    : translate(lang, 'Customize Template (Free)', 'టెంప్లేట్ కస్టమైజ్ చేయండి')}
                </button>
              </div>
              <p className="text-[10px] text-[#8E8EA2] leading-relaxed">
                {translate(
                  lang,
                  'Preview the template design on desktop and mobile before you buy. Sample content is for illustration only.',
                  'కొнас ముందు డెస్క్‌టాప్ మరియు మొబైల్‌లో టెంప్లేట్ డిజైన్లను ప్రিভ్యూ చేయండి. సాధారణ కంటెంట్ కేవలం ఉదాహరణకే.'
                )}
              </p>
            </section>

            {/* Included pages */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <List className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Included Pages', 'చేర్చబడిన పేజీలు')}
                </h3>
              </div>
              <ul className="space-y-2 text-sm text-[#B8B8C8]">
                {getIncludedPages(template).map((page, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
                    <span>{page}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Implemented features */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Globe className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Implemented Features', 'అమలు చేయబడిన లక్షణాలు')}
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {template.features.map((feature, i) => (
                  <span key={i} className="px-2.5 py-1 rounded border border-[#242433] bg-[#0A0A0F] text-xs text-[#C5C5D6]">
                    {feature}
                  </span>
                ))}
              </div>
            </section>

            {/* Catalogue capabilities */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <ShoppingCart className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Catalogue & Commerce', 'కేటలాగ్ & Commerce')}
                </h3>
              </div>
              <div className="space-y-3 text-sm text-[#B8B8C8]">
                {getCommerceCapabilities(assignment || freeAssignment).map((cap, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="w-3 h-3 shrink-0 mt-0.5 text-[#10B981]">✓</span>
                    <span>{cap}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Contact & WhatsApp */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Mail className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Contact & WhatsApp', 'సंपర్కం & WhatsApp')}
                </h3>
              </div>
              <div className="space-y-3 text-sm text-[#B8B8C8]">
                {getContactCapabilities(assignment || freeAssignment).map((cap, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="w-3 h-3 shrink-0 mt-0.5 text-[#10B981]">✓</span>
                    <span>{cap}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Future expansion */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <ChevronRight className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Future Business Expansion', 'భవిష్యత్ వ్యాపార విస్తరణ')}
                </h3>
              </div>
              <ul className="space-y-3 text-sm text-[#B8B8C8] leading-relaxed">
                {getFutureExpansion(template).map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <ArrowRight className="w-3.5 h-3.5 text-[#8E8EA2] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Upgrades needed */}
            <section className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <Truck className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-bold text-white">
                  {translate(lang, 'Future Upgrade Requirements', 'భవిష్యత్ అప్‌గ్రేడ్ అవసరాలు')}
                </h3>
              </div>
              <ul className="space-y-3 text-sm text-[#B8B8C8] leading-relaxed">
                {getUpgradeRequirements(assignment, freeAssignment).map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="w-3.5 h-3.5 text-[#8E8EA2] shrink-0 mt-0.5">→</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Package recommendation */}
            <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#12100C] p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-4">
                <StarIcon />
                <h3 className="text-base font-bold text-[#F5E2AC]">
                  {translate(lang, 'Recommended Package', 'సూచించబడిన ప్యాకేజీ')}
                </h3>
              </div>
              <div className="mb-4">
                <p className="text-xs uppercase tracking-widest text-[#8E8EA2] mb-1">
                  {translate(lang, 'Package', 'ప్యాకేజీ')}
                </p>
                <p className="text-xl font-bold text-white">
                  {isFreeCatalogTemplate
                    ? translate(lang, 'Free Start (Included)', 'ఉచిత ప్రారంభం (చేర్చబడింది)')
                    : isCineBharat
                      ? 'CineBharat Standalone Portal'
                      : packageInfo?.name || '—'}
                </p>
                <p className="text-xs text-[#B8B8C8] mt-1">
                  {isFreeCatalogTemplate ? 'free-start' : assignment?.packageCode || (isCineBharat ? CINEBHARAT_PLAN_CODE : '—')}
                </p>
              </div>
              <div className="mb-4">
                <p className="text-xs uppercase tracking-widest text-[#8E8EA2] mb-1">
                  {translate(lang, 'Price', 'ధర')}
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-[#D4AF37]">
                    {isPlatformOwner ? '₹0 (Owner Free)' : formatMoney(basePrice)}
                  </span>
                  <span className="text-xs text-[#8E8EA2] ml-1">
                    {isPlatformOwner ? 'complimentary' : isFreeCatalogTemplate ? 'included' : 'one-time'}
                  </span>
                </div>
                <p className="text-xs text-[#B8B8C8] mt-1">
                  {!pricingLoaded
                    ? translate(lang, 'Checking server GST rate…', 'సర్వర్ GST రేటును తనిఖీ చేస్తోంది…')
                    : displayGstPercent === 0
                      ? translate(
                          lang,
                          'GST 0% (Not charged). Final payable shown below.',
                          'GST 0% (వసూలు చేయబడదు). క్రింది చివరి చెల్లింపు చూపబడుతుంది.'
                        )
                      : translate(
                          lang,
                          `GST ${displayGstPercent}% calculated at checkout. Final payable shown below.`,
                          `చెకౌట్‌ನಲ್ಲಿ GST ${displayGstPercent}% లెక్కించబడుతుంది. క్రింది చివరి చెల్లింపు చూపబడుతుంది.`
                        )}
                </p>
              </div>
              <div className="mb-4 rounded-lg border border-[#242433] bg-[#0A0A0F] p-3">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-[#A3A3B5]">Base Price</span>
                  <span className="text-[#C5C5D6] font-mono">{formatMoney(displayPrice)}</span>
                </div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-[#A3A3B5]">
                    {formatConfiguredGstLabel(displayGstPercent, !pricingLoaded)}
                  </span>
                  <span className="text-[#C5C5D6] font-mono">{formatMoney(displayGstAmount)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-white pt-1 border-t border-[#242433]">
                  <span>{translate(lang, 'Final Payable', 'చివరి చెల్లింపు')}</span>
                  <span className="text-[#D4AF37] font-mono">{formatMoney(displayTotal)}</span>
                </div>
                {pricingError && (
                  <p className="mt-2 text-[10px] text-amber-300">{pricingError}</p>
                )}
              </div>
              <p className="text-[10px] text-[#8E8EA2] mt-3 leading-relaxed">
                {translate(
                  lang,
                  'One eligible demo template is included in this package at no extra template price.',
                  'ఒక అర్హమైన డెమో టెంప్లేట్ ఈ ప్యాకేజీలో ఎటువנטివి అదనపు టెంప్లేట్ ధరగా బనుపత్రి.'
                )}
              </p>
              <p className="text-[10px] text-[#8E8EA2] leading-relaxed">
                {assignment?.rationaleEn || freeAssignment?.rationaleEn || ''}
              </p>
              <p className="text-[10px] text-[#8E8EA2] leading-relaxed mt-1">
                {assignment?.rationaleTe || freeAssignment?.rationaleTe || ''}
              </p>

              {/* Inclusions */}
              <div className="mt-4 rounded-lg border border-[#242433] bg-[#0A0A0F] p-3">
                <p className="text-xs uppercase tracking-widest text-[#10B981] mb-2">
                  {translate(lang, 'Included', 'చేర్చబడింది')}
                </p>
                <ul className="space-y-1 text-xs text-[#C5C5D6]">
                  {getPackageInclusions(assignment?.packageCode, freeAssignment).map((item, i) => (
                    <li key={i} className="flex items-start gap-1">
                      <Check className="w-3 h-3 text-[#10B981] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Exclusions */}
              <div className="mt-4 rounded-lg border border-[#242433] bg-[#0A0A0F] p-3">
                <p className="text-xs uppercase tracking-widest text-[#F8AFAF] mb-2">
                  {translate(lang, 'Not Included', 'చేర్చబడలేదు')}
                </p>
                <ul className="space-y-1 text-xs text-[#C5C5D6]">
                  {getPackageExclusions(assignment?.packageCode).map((item, i) => (
                    <li key={i} className="flex items-start gap-1">
                      <span className="w-3 h-3 text-[#F8AFAF] shrink-0 mt-0.5">✕</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Add-On Catalogue */}
              <div className="mt-6">
                <AddOnCatalogue
                  lang={lang}
                  selectedTemplateId={templateId}
                  onNotify={onNotify}
                  showGst={true}
                />
              </div>

              {/* Checkout availability notice */}
              {!isPlatformOwner && !isFreeCatalogTemplate && (!isCheckoutEnabledForHost(paymentReadiness) || checkoutUnavailable === true) && (
                <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-950/20 p-3">
                  <p className="text-[11px] font-semibold text-amber-300">
                    {PACKAGE_CHECKOUT_BLOCKED_LABEL}
                  </p>
                  <p className="mt-1 text-[10px] text-[#D8C7A5] leading-relaxed">
                    {checkoutHostEnv === 'production'
                      ? PACKAGE_CHECKOUT_BLOCKED_NOTICE
                      : translate(
                          lang,
                          'Buy Now is unavailable until server-side Razorpay Test Mode checkout endpoints are verified.',
                          'సర్వర్-సైడ్ Razorpay Test Mode చెకౌట్ ఎండ్‌పాయింట్లు ధృవీకరించబడే వరకు కొనుగోలు అందుబాటులో ఉండదు.'
                        )}
                  </p>
                </div>
              )}
              {checkoutUnavailable === null && (
                <div className="mt-4 rounded-lg border border-[#2B2B3C] bg-[#101018] p-3">
                  <p className="text-[10px] text-[#8E8EA2] leading-relaxed">
                    {translate(
                      lang,
                      'Checking checkout availability…',
                      'చెకౌట్ లభ్యతను తనిఖీ చేస్తోంది…'
                    )}
                  </p>
                </div>
              )}

              {!authLoading && !isAuthenticated && !savedDraft && (
                <div
                  data-testid="sales-draft-signin-prompt"
                  className="mt-4 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D4AF37]/30 bg-[#101018] px-3 py-2.5 text-[11px]"
                >
                  <span className="text-[#C5C5D6]">
                    {translate(
                      lang,
                      'Sign in to load your saved template customization drafts.',
                      'మీ సేవ్ చేసిన టెంప్లేట్ డ్రాఫ్ట్‌లను లోడ్ చేయడానికి సైన్ ఇన్ చేయండి.'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signin')}
                    className="shrink-0 rounded-md border border-[#D4AF37]/50 px-2.5 py-1 text-[11px] font-semibold text-[#ECC86A] hover:bg-[#D4AF37]/10"
                  >
                    {translate(lang, 'Sign In', 'సైన్ ఇన్')}
                  </button>
                </div>
              )}

              {/* Owner Full Unlock / Free Template / Already Owned OR BUY NOW button */}
              {isPlatformOwner ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                    <strong>Platform Owner Full Unlock:</strong> All website templates (including Premium)
                    are included free (₹0) with no payment, credit deduction, or checkout gate.
                  </div>
                  <button
                    type="button"
                    onClick={() => onUseTemplate(templateId)}
                    className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-[#08080A] font-bold text-sm uppercase tracking-wide shadow-lg bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] hover:brightness-110 transition-all"
                  >
                    <Sparkles className="w-4 h-4" />
                    {translate(lang, 'Use & Customize Template Free (Owner)', 'ఉచితంగా టెంప్లేట్ వాడండి (ఓనర్)')}
                  </button>
                </div>
              ) : isFreeCatalogTemplate ? (
                <button
                  type="button"
                  onClick={() => onUseTemplate(templateId)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-[#08080A] font-bold text-sm uppercase tracking-wide shadow-lg bg-emerald-500 hover:brightness-110 transition-all"
                >
                  <Sparkles className="w-4 h-4" />
                  {translate(lang, 'Use Free Template in Builder', 'బిల్డర్‌లో ఉచిత టెంప్లేట్ వాడండి')}
                </button>
              ) : alreadyOwnedTemplate ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/20 px-3.5 py-2.5 text-xs text-emerald-200">
                    You have already purchased this template SKU. Duplicate checkout is disabled.
                  </div>
                  <button
                    type="button"
                    onClick={() => onUseTemplate(templateId)}
                    className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-[#08080A] font-bold text-sm uppercase tracking-wide shadow-lg bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] hover:brightness-110 transition-all"
                  >
                    <Layout className="w-4 h-4" />
                    {translate(lang, 'Already Owned — Open in Builder', 'ఇప్పటికే కొనుగోలు చేశారు — బిల్డర్‌లో తెరవండి')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPurchaseFlow(true)}
                  disabled={(!packageInfo && !isCineBharat) || checkoutUnavailable === true || !isCheckoutEnabledForHost(paymentReadiness)}
                  className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 font-bold text-sm uppercase tracking-wide shadow-lg transition-all ${
                    (packageInfo || isCineBharat) && checkoutUnavailable !== true && isCheckoutEnabledForHost(paymentReadiness)
                      ? 'bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] text-[#08080A] hover:brightness-110'
                      : 'bg-[#1A1A24] border border-[#2B2B3C] text-[#6B6B80] cursor-not-allowed opacity-60'
                  }`}
                >
                  <ShoppingCart className="w-4 h-4" />
                  {!isCheckoutEnabledForHost(paymentReadiness) || checkoutUnavailable === true
                    ? PACKAGE_CHECKOUT_BLOCKED_LABEL
                    : savedDraft
                      ? translate(lang, 'BUY CUSTOMIZED TEMPLATE', 'కస్టమైజ్డ్ టెంప్లేట్ కొనుగోలు చేయండి')
                      : translate(lang, 'BUY NOW — Customize & Checkout', 'ఇప్పుడు కొనుగోలు చేయండి — సురక్షిత చెకౌట్')}
                </button>
              )}

              {/* CineBharat standalone note */}
              {isCineBharat && (
                <div className="mt-4 rounded-lg border border-[#D4AF37]/30 bg-[#12100C] p-3">
                  <p className="text-[10px] text-[#B8B8C8] leading-relaxed">
                    Standalone flagship portal — ₹8,999 one-time. Does not include a website package, domain,
                    hosting or ongoing maintenance. Those are separate unless included in an approved package.
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Purchase Flow Modal */}
      {showPurchaseFlow && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[92vh] w-full max-w-md overflow-y-auto bg-[#0E0E16] border border-[#2B2B3C] rounded-2xl p-6 shadow-2xl relative"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#1E1E2C] mb-6">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B2B3C] bg-[#101018] text-[#D4AF37]">
                  <CreditCardIcon />
                </div>
                <div>
                  <h3 className="font-luxury font-bold text-white text-lg">
                    {translate(lang, 'Purchase Template Package', 'టెంప్లేట్ ప్యాకేజీ కొనుగోలు చేయండి')}
                  </h3>
                  <p className="text-[11px] text-[#868698]">
                    {template.name} — {packageInfo?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPurchaseFlow(false)}
                className="inline-flex h-10 w-10 items-center justify-center text-[#848496] hover:text-white"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5">
              <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4">
                <div className="flex items-baseline justify-between gap-2 mb-3">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Template', 'టెంప్లేట్')}</span>
                  <span className="text-lg font-bold text-white">{template.name}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2 mb-3">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Package', 'ప్యాకేజీ')}</span>
                  <span className="text-lg font-bold text-white">{packageInfo?.name}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2 mb-3">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Template price', 'టెంప్లేట్ ధర')}</span>
                  <span className="text-lg font-bold text-white">{formatMoney(displayPrice)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'GST', 'జిస్టీ')}</span>
                  <span className="text-lg font-bold text-white">+{formatMoney(displayGstAmount)} ({displayGstPercent}%)</span>
                </div>
                <div className="flex items-baseline justify-between gap-2 mt-2">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Final Payable (incl. GST)', 'చివరి చెల్లింపు (GSTతో సహా)')}</span>
                  <span className="text-2xl font-bold text-[#D4AF37]">{formatMoney(displayTotal)}</span>
                </div>
                <div className="mt-3 text-[10px] text-[#8E8EA2]">
                  {checkoutHostEnv === 'production'
                    ? translate(
                        lang,
                        'Price and GST are enforced server-side. Razorpay Live Mode — one-time purchase with no auto-renewal.',
                        'ధర మరియు GST సర్వర్-వైపుగా అమలు చేయబడతాయి. Razorpay Live Mode — ఆటో-రెన్యువల్ లేకుండా ఒకసారి కొనుగోలు.'
                      )
                    : translate(
                        lang,
                        'Price is enforced server-side. Razorpay Test Mode only — no real money is charged.',
                        'ధర సర్వర్-వైపుగా అమలు చేయబడుతుంది. Razorpay Test Mode మాత్రమే — ఎటువంటి నిజమైన నగదు వసూలు చేయబడదు.'
                      )}
                </div>
                <div className="mt-2 text-[10px] text-[#8E8EA2]">
                  {pricingLoaded
                    ? translate(
                        lang,
                        'Pricing confirmed from server configuration.',
                        'సర్వర్ నుండి ధర ధృవీకరించబడింది.'
                      )
                    : translate(
                        lang,
                        'Loading server pricing…',
                        'సర్వర్ నుండి ధరను చూస్తోంది…'
                      )}
                </div>
              </div>

              <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="h-5 w-5 rounded-full border border-[#2B2B3C] bg-[#101018] text-[#DFBA5A] flex items-center justify-center text-[10px]">1</div>
                  <div className="h-5 w-5 rounded-full border border-[#2B2B3C] bg-[#101018] text-[#868698] flex items-center justify-center text-[10px]">2</div>
                  <div className="h-5 w-5 rounded-full border border-[#2B2B3C] bg-[#101018] text-[#868698] flex items-center justify-center text-[10px]">3</div>
                </div>
                <p className="text-xs text-[#A3A3B5] mb-4">
                  {translate(
                    lang,
                    'Register or sign in with your verified email OTP account. Then complete secure checkout.',
                    'మీ ధృవీకరించిన ఇమెయిల్ OTP ఖాతాతో నమోదు చేసుకోండి లేదా సైన్ ఇన్ చేయండి. తర్వాత సురక్షిత చెకౌట్‌ను పూర్తి చేయండి.'
                  )}
                </p>
              {assignment && !isCineBharat && (
                <RazorpayTestCheckout
                  planCode={planCodeForTemplate(templateId)}
                  itemName={`${template.name} — Customized Template`}
                  purpose="website_purchase"
                  prefill={{ name: '', email: '', contact: '' }}
                  customization={JSON.stringify({
                    templateId,
                    businessName: savedDraft?.name || template.name,
                    packageCode: assignment?.packageCode,
                    planCode: planCodeForTemplate(templateId),
                  })}
                  onVerified={handlePurchaseComplete}
                />
              )}
              {isCineBharat && (
                <RazorpayTestCheckout
                  planCode={CINEBHARAT_PLAN_CODE}
                  itemName={template.name}
                  purpose="website_purchase"
                  prefill={{ name: '', email: '', contact: '' }}
                  customization={JSON.stringify({
                    templateId,
                    businessName: savedDraft?.name || template.name,
                    planCode: CINEBHARAT_PLAN_CODE,
                  })}
                  onVerified={handlePurchaseComplete}
                />
              )}
              </div>

              {busy && (
                <div className="flex items-center gap-2 text-xs text-[#DFBA5A]">
                  <div className="h-3 w-3 rounded-full border-2 border-[#DFBA5A] border-t-transparent rounded-full animate-spin" />
                  <span>{translate(lang, 'Activating your package…', 'మీ ప్యాకేజీని యాక్టివేట్ చేస్తోంది…')}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payment verified — entitlement pending server webhook activation.
           Do not show congrats until the webhook activates the package. */}
      {paymentVerified && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="max-w-md w-full bg-[#0E0E16] border border-[#2B2B3C] rounded-2xl p-6 shadow-2xl text-center"
          >
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#10B981] mb-4" />
            <h3 className="font-bold text-white text-lg mb-2">
              {translate(lang, 'Payment Verified', 'చెల్లிப்பு ధృవీకరించబడింది')}
            </h3>
            <p className="text-[#B8B8C8] text-sm mb-6">
              {translate(
                lang,
                'Your payment signature is verified. Entitlement is pending server webhook activation. Your package will be active shortly.',
                'మీ చెల్లிப்பு ధృవీకరించబడింది. ప్యాకేజీ యాక్టివేషన్ సర్వర్ వెబ్ హుక్ ద్వారా పూర్తి కానుంది.'
              )}
            </p>
            <div className="space-y-2.5">
              {deliveryState?.retryable && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRetryDelivery}
                  className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 border border-[#D4AF37] text-[#ECC86A] font-bold text-xs uppercase tracking-wide disabled:opacity-50"
                >
                  {busy ? 'Checking Delivery…' : 'Retry Automatic Website Delivery'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPaymentVerified(false);
                  setShowPurchaseFlow(false);
                  if (onOpenDashboard) {
                    onOpenDashboard();
                  } else {
                    onNotify('Check your Customer Dashboard to continue editing your customized template.');
                  }
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] text-[#08080A] font-bold text-sm uppercase tracking-wide"
              >
                <ArrowRight className="w-4 h-4" />
                {translate(lang, 'Go to Customer Dashboard', 'డాష్‌బోర్డ్‌కు పోవండి')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCongrats && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-2xl w-full">
            <CongratulationsScreen
              lang={lang}
              packageName={`${template.name} (${savedDraft?.name || 'Customized'})`}
              packagePrice={formatMoney(displayTotal)}
              packageCode={isCineBharat ? CINEBHARAT_PLAN_CODE : planCodeForTemplate(templateId)}
              email=""
              phone=""
              onGoToDashboard={() => {
                setShowCongrats(false);
                if (onOpenDashboard) onOpenDashboard();
              }}
              onCreateWebsite={() => {
                setShowCongrats(false);
                onUseTemplate(template.id);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function CreditCardIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
      <line x1="1" y1="10" x2="7" y2="10" />
      <line x1="1" y1="14" x2="7" y2="14" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function getDemoSlug(templateId: string): string | null {
  const template = TEMPLATES_DATA.find((tmpl) => tmpl.id === templateId);
  return template ? template.demo_slug : null;
}

function getSuitableBusinessTypes(category: string): string[] {
  const typeMap: Record<string, string[]> = {
    'Grocery Store': ['Kirana stores', 'Provision shops', 'Daily needs stores'],
    'Supermarket': ['Hypermarkets', 'Department stores', 'Food retail'],
    'Clothing Store': ['Ethnic wear shops', 'Readymade garment stores', 'Boutiques'],
    'Fashion Boutique': ['Designer boutiques', 'Couture studios', 'Silk saree shops'],
    'Mobile Store': ['Mobile phone shops', 'Accessory stores', 'Gadget retailers'],
    'Electronics Store': ['Home appliance shops', 'Electronics retailers', 'Smart device stores'],
    'Medical Store': ['Pharmacies', 'Chemist shops', 'Medical supply stores'],
    'Pharmacy': ['Wellness pharmacies', 'Chemist stores', 'Health product retailers'],
    'Hospital and Clinic': ['Multispeciality hospitals', 'Diagnostic clinics', 'Polyclinics'],
    'Restaurant': ['Fine dining', 'Cloud kitchens', 'Family restaurants'],
    'Cloud Kitchen': ['Delivery kitchens', 'Meal prep services', 'Combo meal providers'],
    'Hotel': ['Heritage hotels', 'Boutique hotels', 'Suites and resorts'],
    'Bakery': ['Artisan bakeries', 'Pastry shops', 'Cake studios'],
    'Jewellery Store': ['Gold jewellery showrooms', 'Diamond boutiques', 'Temple jewellery stores'],
    'Portrait & Event Photography': ['Portrait studios', 'Event photographers', 'Wedding photographers'],
    'Creator Video Portfolio': ['Video editors', 'Content creators', 'Brand film studios'],
    'Wedding Photography Business': ['Wedding photographers', 'Pre-wedding studios', 'Album designers'],
    'Event Management': ['Wedding planners', 'Corporate event organizers', 'Banquet stylists'],
    'Real Estate': ['Property dealers', 'Villa developers', 'Real estate agencies'],
    'Automobile Showroom': ['Luxury car dealers', 'Pre-owned car showrooms', 'Car care centers'],
    'Bike Garage': ['Superbike service centers', 'Custom garages', 'Riding gear shops'],
    'Beauty Salon': ['Unisex salons', 'Makeover studios', 'Hair and beauty salons'],
    Spa: ['Ayurvedic spas', 'Wellness retreats', 'Therapy centers'],
    'Gym and Fitness': ['Strength gyms', 'Crossfit boxes', 'Fitness clubs'],
    'Education and Coaching': ['IAS academies', 'Competitive coaching centers', 'Study centers'],
    'Travel Agency': ['Holiday planners', 'Pilgrimage tour operators', 'Travel desks'],
    'Furniture Store': ['Handcrafted furniture shops', 'Teak wood studios', 'Home furnishing stores'],
    'Interior Design': ['Interior design studios', 'Modular kitchen designers', 'Space planners'],
    'Hardware Store': ['Tools and paint shops', 'Sanitary hardware stores', 'Building material depots'],
    'Pet Store': ['Pet supply shops', 'Veterinary care stores', 'Pet grooming centers'],
    'Organic Farming': ['Organic produce farms', 'Staple grain sellers', 'Cold-pressed oil producers'],
    'Dairy Business': ['A2 milk dairies', 'Fresh curd producers', 'Paneer and ghee farms'],
    'Florist and Gift Store': ['Flower shops', 'Gift boutiques', 'Wedding florists'],
    'Legal and Financial Services': ['Legal advisory firms', 'Tax consultancies', 'Corporate filing services'],
    'Digital Marketing Agency': ['SEO agencies', 'Content studios', 'Growth marketing firms'],
    'Custom Business Template': ['Multi-tenant portals', 'Mixed retail-service businesses', 'Enterprise sites'],
  };
  return typeMap[category] || ['Small businesses', 'Service providers', 'Local shops'];
}

function getCustomerActions(template: BusinessTemplate): string[] {
  const actions = [
    'Edit business name, logo, colours and brand details',
    'Add and manage products or services with prices',
    'Publish the website on a platform subdomain',
    'Receive customer enquiries through contact forms',
  ];
  if (template.features.some((f) => f.toLowerCase().includes('whatsapp'))) {
    actions.push('Share WhatsApp enquiry number with customers');
  }
  if (template.features.some((f) => f.toLowerCase().includes('map'))) {
    actions.push('Display business location on Google Maps');
  }
  actions.push('Preview changes on desktop and mobile before publishing');
  return actions;
}

function getCustomerBenefits(template: BusinessTemplate): string[] {
  return [
    'Professional online presence without design skills',
    'Mobile-responsive website that works on all devices',
    'Editable content — update anytime from your dashboard',
    'One eligible demo template included at no extra cost',
    'GST-inclusive pricing with no hidden template charges',
    'Server-verified payment and package activation',
  ];
}

function getProblemsSolved(template: BusinessTemplate): string[] {
  return [
    'No website or online presence for your business',
    'Difficulty showcasing products or services online',
    'No way for customers to contact you digitally',
    'High cost of custom website development',
    'No mobile-friendly design for customers on phones',
  ];
}

function getIncludedPages(template: BusinessTemplate): string[] {
  return [
    'Home page with hero banner and business highlights',
    'Catalogue or services page with listings',
    'Gallery page with images',
    'Contact page with enquiry form',
    'Editable custom pages (where supported by template)',
  ];
}

function getCommerceCapabilities(assignment: any): string[] {
  if (!assignment) return ['Commerce not available for this template.'];
  const caps: string[] = [];
  if (assignment.ecommerceCapable) {
    caps.push('Product or service catalogue with categories and prices');
    caps.push('Product photos and descriptions');
  }
  if (assignment.cartCheckoutImplemented) {
    caps.push('Shopping cart and checkout flow (where configured)');
  }
  if (assignment.inventoryImplemented) {
    caps.push('Inventory and stock tracking fields');
  }
  if (caps.length === 0) {
    caps.push('Product or service catalogue (enquiry-based, no online checkout)');
  }
  return caps;
}

function getContactCapabilities(assignment: any): string[] {
  const caps: string[] = ['Customer contact/enquiry form'];
  if (assignment?.whatsappImplemented) {
    caps.push('WhatsApp enquiry integration with verified business number');
  }
  caps.push('Business address and hours display');
  return caps;
}

function getFutureExpansion(template: BusinessTemplate): string[] {
  return [
    'Add more products or services as your business grows',
    'Connect a custom domain (separately purchased)',
    'Add more pages beyond the package limit (upgrade required)',
    'Enable online payments with your own Razorpay merchant account',
    'Add team members and staff access (higher package required)',
  ];
}

function getUpgradeRequirements(
  assignment: any,
  freeAssignment?: FreeTemplateAssignment
): string[] {
  if (!assignment && freeAssignment) {
    const target = APPROVED_PACKAGE_CODES[freeAssignment.recommendedUpgradeCode];
    const reqs = [
      `Upgrade to ${target.name} (₹${target.price.toLocaleString('en-IN')}) when you need custom domain support, more pages, or extended onboarding.`,
    ];
    if (freeAssignment.recommendedUpgradeCode !== 'ecommerce-website') {
      reqs.push(
        `Upgrade to ${APPROVED_PACKAGE_CODES['ecommerce-website'].name} (₹${APPROVED_PACKAGE_CODES['ecommerce-website'].price.toLocaleString('en-IN')}) for online shopping cart, checkout, and inventory management.`
      );
    }
    return reqs;
  }
  const reqs: string[] = [];
  if (assignment?.packageCode === 'starter-website') {
    reqs.push('Upgrade to Gold for WhatsApp enquiry, enhanced catalogue and advanced branding');
    reqs.push('Upgrade to Premium for shopping cart, checkout and order management');
  } else if (assignment?.packageCode === 'business-website') {
    reqs.push('Upgrade to Premium for shopping cart, checkout, order management and inventory');
  } else {
    reqs.push('This is the highest tier package. Contact Owner for custom enterprise needs.');
  }
  return reqs;
}

function getPackageInclusions(
  packageCode: ApprovedPackageCode | undefined,
  freeAssignment?: FreeTemplateAssignment
): string[] {
  if (!packageCode && freeAssignment) {
    return [
      'Free Start design template included at ₹0 with selected Starter/Gold/Premium website package or complimentary grant',
      'Business name, logo, brand colours and contact/WhatsApp setup in Website Builder',
      'Responsive desktop and mobile layout preview',
      'Service or product catalogue editor (enquiry-based)',
    ];
  }
  if (!packageCode) return ['Select an approved package to review full inclusions.'];
  const base = [
    'One eligible demo template included at no extra template price',
    'Business name, logo, colours and details setup',
    'Responsive desktop and mobile design',
    'Customer Dashboard access',
  ];
  if (packageCode === 'starter-website') {
    return [...base, 'Up to 7 agreed website pages', 'Product/service enquiry catalogue', 'Contact forms'];
  }
  if (packageCode === 'business-website') {
    return [
      ...base,
      'Up to 7 agreed website pages',
      'Product/service catalogue with categories and prices',
      'WhatsApp enquiry integration',
      'Contact form and Google Maps integration',
      'Basic SEO setup',
      '30 days of technical support',
    ];
  }
  if (packageCode === 'ecommerce-website') {
    return [
      ...base,
      'Up to 10 agreed website pages',
      'Product catalogue with categories, variants, prices and inventory',
      'Shopping cart and checkout flow',
      'Order management and customer accounts',
      'WhatsApp enquiry integration',
      'Contact form and Google Maps integration',
      'Basic SEO setup',
      '30 days of technical support',
    ];
  }
  return base;
}

function getPackageExclusions(packageCode: ApprovedPackageCode | undefined): string[] {
  return [
    'Custom domain registration and renewal (paid separately to registrar)',
    'Hosting charges beyond included platform allowance',
    'Payment gateway merchant approval, MDR and settlement charges',
    'Premium plugins or third-party licences',
    'Custom integrations, API/webhook, ERP, POS, data migration',
    'Content creation, professional photography, paid marketing',
    'Unlimited revisions, unlimited support, lifetime hosting, guaranteed rankings',
    ...(packageCode !== 'ecommerce-website'
      ? ['Shopping cart, checkout and online payment processing', 'Product variants and inventory management']
      : ['Unlimited products, variants and inventory']),
  ];
}
