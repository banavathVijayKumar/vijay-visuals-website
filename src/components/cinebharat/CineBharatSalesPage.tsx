// ============================================================================
// CineBharat — Template Product Sales & Checkout Page (/templates/cinebharat-premium)
// Displays ₹8,999 One-Time price (from server D1), GST disclosure, Demo switcher,
// 10 Included / 10 Not Included, 8 FAQs, Razorpay Test checkout & auto-install.
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  Film,
  HelpCircle,
  Lock,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  CINEBHARAT_BASE_PRICE_INR,
  CINEBHARAT_FAQS,
  CINEBHARAT_INCLUDED_FEATURES,
  CINEBHARAT_NOT_INCLUDED,
  CINEBHARAT_PLAN_CODE,
  CINEBHARAT_RBAC_ROLES,
} from '../../data/cinebharatData';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { RazorpayTestCheckout } from '../RazorpayTestCheckout';

interface CineBharatSalesPageProps {
  onBack: () => void;
  onOpenDemo: () => void;
  onOpenWorkspace: (websiteId?: string) => void;
  onRequireLogin: () => void;
}

interface CatalogResponse {
  ok: boolean;
  product: {
    templateId: string;
    planCode: string;
    name: string;
    active: boolean;
    ownerApproved: boolean;
    basePriceInr: number;
    gstPercent: number;
    gstAmountInr: number;
    finalPayableInr: number;
    taxNote: string;
    gstRegistrationStatus: string;
  };
  readiness: {
    refundPolicyApproved: boolean;
    previewTestModeAvailable: boolean;
    gatewayMode: string;
    gatewayConfigured: boolean;
    gatewayMessage: string;
    purchasableInCurrentEnv: boolean;
  };
}

type PreviewTab = 'desktop' | 'mobile' | 'movie' | 'review' | 'box_office' | 'ott' | 'admin';

const PREVIEW_TABS: Array<{ id: PreviewTab; label: string; summary: string }> = [
  {
    id: 'desktop',
    label: 'Desktop Home',
    summary: 'Dark #101010 editorial spotlight with #D4AF37 gold highlights, trending carousel, and 9 regional cinema tabs.',
  },
  {
    id: 'mobile',
    label: 'Mobile View',
    summary: 'Zero-horizontal-overflow responsive cinema grid, swipe-friendly filter bar, and quick drawer navigation.',
  },
  {
    id: 'movie',
    label: 'Movie Database',
    summary: 'Dedicated movie profile with cast, crew, runtime, certificate, language tags, safe trailer embed & metadata.',
  },
  {
    id: 'review',
    label: '0–10 Reviews',
    summary: 'Verified critic & audience scoring on a 0–10 scale with spoiler warnings, anti-spam duplicate guards & moderation.',
  },
  {
    id: 'box_office',
    label: 'Box Office',
    summary: 'India Net, Overseas, Worldwide breakdown requiring strict Source URL + Reported Date (else Data Not Available).',
  },
  {
    id: 'ott',
    label: 'OTT & Upcoming',
    summary: 'OTT platform release calendar with verified watch URLs plus audience reminder toggles.',
  },
  {
    id: 'admin',
    label: '7-Role Admin CMS',
    summary: 'Zero-code Visual Customizer, 10-step Setup Wizard, Revision Undo, Newsroom CMS, Ad Ops, Health & SHA-256 Backups.',
  },
];

export const CineBharatSalesPage: React.FC<CineBharatSalesPageProps> = ({
  onBack,
  onOpenDemo,
  onOpenWorkspace,
  onRequireLogin,
}) => {
  const { isPlatformOwner } = useAuth();
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePreview, setActivePreview] = useState<PreviewTab>('desktop');
  const [userEmail, setUserEmail] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const [siteNameInput, setSiteNameInput] = useState('My Cinema Portal');
  const [installing, setInstalling] = useState(false);
  const [installResult, setInstallResult] = useState<{
    websiteId?: string;
    publicSlug?: string;
    licenseKey?: string;
    message?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [authRes, catRes] = await Promise.all([
          supabase ? supabase.auth.getUser() : Promise.resolve({ data: { user: null } }),
          fetch('/api/cinebharat/catalog'),
        ]);
        const authData = authRes.data;
        if (!active) return;
        setUserEmail(authData.user?.email || '');
        setUserName(String(authData.user?.user_metadata?.full_name || ''));
        if (catRes.ok) {
          setCatalog(await catRes.json());
        }
      } catch {
        // Fallback defaults render safely below
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const basePrice = catalog?.product?.basePriceInr ?? CINEBHARAT_BASE_PRICE_INR;
  const gstPercent = catalog?.product?.gstPercent ?? 0;
  const gstAmount = catalog?.product?.gstAmountInr ?? 0;
  const finalPayable = catalog?.product?.finalPayableInr ?? basePrice;
  const isSkuActive = Boolean(catalog?.product?.active);
  const refundApproved = Boolean(catalog?.readiness?.refundPolicyApproved);
  const canAttemptPurchase = Boolean(userEmail) && isSkuActive && refundApproved;

  let disabledReason = '';
  if (!userEmail) {
    disabledReason = 'Please log in with your verified VIJAY VISUALS customer account before purchasing.';
  } else if (!isSkuActive) {
    disabledReason = 'Awaiting VIJAY VISUALS Owner approval (this premium template starts inactive until enabled in Owner Settings).';
  } else if (!refundApproved) {
    disabledReason = 'Package checkout is gated pending Owner Refund/Cancellation Policy verification.';
  }

  const handlePaymentVerified = async (
    verifyResult: { razorpayOrderId: string; razorpayPaymentId: string; message?: string },
    order: { order?: { id?: string } }
  ) => {
    const orderId = verifyResult?.razorpayOrderId || order?.order?.id || '';
    const paymentId = verifyResult?.razorpayPaymentId || '';
    if (!orderId || !paymentId) return;
    setInstalling(true);
    try {
      const sess = supabase ? (await supabase.auth.getSession()).data : { session: null };
      const token = sess.session?.access_token;
      const res = await fetch('/api/cinebharat/install', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          orderId,
          paymentId,
          siteName: siteNameInput,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setInstallResult({
          error: json.error || verifyResult.message || 'Webhook auto-provision completes once captured.',
        });
      } else {
        setInstallResult({
          websiteId: json.websiteId,
          publicSlug: json.publicSlug,
          licenseKey: json.licenseKey,
          message: 'CineBharat portal installed and ready for 10-step customization.',
        });
      }
    } catch {
      setInstallResult({ error: 'Network error while provisioning CineBharat workspace.' });
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-white border border-zinc-800 px-3 py-1.5 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Marketplace
          </button>
          <span className="text-xs px-3 py-1 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#D4AF37] font-semibold">
            Standalone Premium Portal Product · {CINEBHARAT_PLAN_CODE}
          </span>
        </div>

        {/* Hero Product Card */}
        <section className="grid grid-cols-1 lg:grid-cols-5 gap-6 rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-[#191112] to-zinc-950 p-6 sm:p-8">
          <div className="lg:col-span-3 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C62828]/20 border border-[#C62828]/40 text-xs font-semibold text-red-200">
              <Film className="w-3.5 h-3.5" /> CineBharat — Indian Movie & Entertainment Portal
            </div>
            <h1 className="text-3xl sm:text-4xl font-serif font-bold text-white leading-tight">
              Launch Your Own Independent Cinema, Reviews & OTT Portal
            </h1>
            <p className="text-sm text-zinc-300 leading-relaxed">
              A complete white-label entertainment publishing platform engineered for film portals, regional cinema networks,
              critics, box office trackers, and entertainment media brands — with zero code customization, 7-role RBAC team
              access, and verified data safeguards.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={onOpenDemo}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm bg-zinc-900 border border-[#D4AF37]/60 text-[#D4AF37] hover:bg-zinc-800"
              >
                <Eye className="w-4 h-4" /> Open Live Interactive Demo
              </button>
              {userEmail && (
                <button
                  type="button"
                  onClick={() => onOpenWorkspace()}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm border border-zinc-700 text-zinc-200 hover:bg-zinc-900"
                >
                  Open My CineBharat Portals
                </button>
              )}
            </div>
          </div>

          {/* Pricing & Direct One-Time Purchase Panel */}
          <div className="lg:col-span-2 rounded-2xl border border-[#D4AF37]/40 bg-zinc-950/90 p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-wider text-zinc-400">
                {isPlatformOwner ? 'Platform Owner Licence' : 'One-Time Template Licence'}
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                {isPlatformOwner ? 'Owner Unlocked Free' : isSkuActive ? 'Owner Approved' : 'Approval Required'}
              </span>
            </div>

            <div>
              <div className="text-3xl font-bold text-white">
                {isPlatformOwner ? '₹0 (Free)' : `₹${basePrice.toLocaleString('en-IN')}`}
              </div>
              <div className="text-xs text-zinc-400 mt-1">
                {isPlatformOwner
                  ? 'Complimentary Platform Owner full unlock — zero purchase, credit, or payment needed.'
                  : gstPercent > 0
                    ? `+ ${gstPercent}% GST (₹${gstAmount.toLocaleString('en-IN')}) = ₹${finalPayable.toLocaleString('en-IN')} total payable`
                    : catalog?.product?.taxNote || 'GST not charged (Platform GST not registered).'}
              </div>
            </div>

            {!loading && isPlatformOwner ? (
              <div className="space-y-3 pt-1">
                <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/50 text-xs text-emerald-200">
                  Official Platform Owner account active. Launch your CineBharat Studio Portal workspace immediately with no payment gate.
                </div>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace()}
                  className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-bold text-sm hover:brightness-110"
                >
                  Open CineBharat Workspace Free (Owner)
                </button>
              </div>
            ) : !loading ? (
              <div className="space-y-2 pt-1">
                <label className="block text-xs text-zinc-300">
                  Initial Portal Name
                  <input
                    type="text"
                    value={siteNameInput}
                    onChange={(e) => setSiteNameInput(e.target.value)}
                    placeholder="My Cinema Portal"
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                </label>

                {!userEmail && (
                  <button
                    type="button"
                    onClick={onRequireLogin}
                    className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-bold text-sm hover:brightness-110"
                  >
                    Sign In to Purchase CineBharat
                  </button>
                )}

                <RazorpayTestCheckout
                  planCode={CINEBHARAT_PLAN_CODE}
                  itemName="CineBharat – Premium Movie & Entertainment Portal"
                  billingCycle="monthly"
                  purpose="website_purchase"
                  prefill={{ name: userName, email: userEmail }}
                  disabled={!canAttemptPurchase}
                  disabledReason={disabledReason}
                  onVerified={handlePaymentVerified}
                />

                {installing && (
                  <p className="text-xs text-amber-300">Provisioning isolated CineBharat workspace...</p>
                )}

                {installResult?.websiteId && (
                  <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700/60 space-y-2 text-xs text-emerald-200">
                    <div className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Portal Provisioned
                    </div>
                    <div>Licence Key: <span className="font-mono">{installResult.licenseKey}</span></div>
                    <button
                      type="button"
                      onClick={() => onOpenWorkspace(installResult.websiteId)}
                      className="px-3 py-1.5 rounded bg-emerald-500 text-black font-bold"
                    >
                      Launch 10-Step Setup Wizard
                    </button>
                  </div>
                )}

                {installResult?.error && (
                  <p className="text-xs text-amber-300">{installResult.error}</p>
                )}
              </div>
            ) : null}
          </div>
        </section>

        {/* Interactive Feature Screen Preview Switcher */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-serif font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D4AF37]" /> Multi-Module Portal Showcase
            </h2>
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Monitor className="w-4 h-4" /> Desktop & <Smartphone className="w-4 h-4" /> Mobile Ready
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {PREVIEW_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActivePreview(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  activePreview === t.id
                    ? 'bg-[#D4AF37] text-black'
                    : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5 rounded-xl border border-zinc-800 bg-[#101010] space-y-2">
            <div className="text-sm font-bold text-[#D4AF37]">
              {PREVIEW_TABS.find((t) => t.id === activePreview)?.label}
            </div>
            <p className="text-sm text-zinc-300">
              {PREVIEW_TABS.find((t) => t.id === activePreview)?.summary}
            </p>
            <div className="pt-2">
              <button type="button" onClick={onOpenDemo} className="text-xs font-semibold text-[#D4AF37] underline">
                Inspect full interactive view inside Live Demo →
              </button>
            </div>
          </div>
        </section>

        {/* Included vs Not Included */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
            <h2 className="text-lg font-serif font-bold text-emerald-300 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" /> 10 Included Capabilities
            </h2>
            <ul className="space-y-2.5 text-xs text-zinc-300">
              {CINEBHARAT_INCLUDED_FEATURES.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
            <h2 className="text-lg font-serif font-bold text-amber-300 flex items-center gap-2">
              <Lock className="w-5 h-5" /> 10 Transparent Exclusions
            </h2>
            <ul className="space-y-2.5 text-xs text-zinc-300">
              {CINEBHARAT_NOT_INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <XCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 7-Role Team Access Overview */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <h2 className="text-xl font-serif font-bold">7-Role Editorial & Admin Permission Architecture</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {CINEBHARAT_RBAC_ROLES.map((r) => (
              <div key={r.key} className="p-3.5 rounded-xl border border-zinc-800 bg-black/40 space-y-1">
                <div className="text-sm font-bold text-[#D4AF37]">{r.label}</div>
                <p className="text-xs text-zinc-400 leading-relaxed">{r.summary}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 8 FAQs */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <h2 className="text-xl font-serif font-bold flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#D4AF37]" /> Frequently Asked Questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CINEBHARAT_FAQS.map((f) => (
              <div key={f.q} className="p-4 rounded-xl border border-zinc-800 bg-black/30 space-y-1.5">
                <div className="text-sm font-semibold text-white">{f.q}</div>
                <p className="text-xs text-zinc-400 leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
