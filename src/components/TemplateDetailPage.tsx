import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, CreditCard, Eye, ShieldCheck, Sparkles } from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { TEMPLATES_DATA } from '../lib/templatesData';
import { getTemplateVisual } from '../lib/templateVisuals';
import { templatePriceTier, templatePriceTierInr } from '../lib/customerPricing';
import { apiFetch } from '../lib/api';
import { initiatePlatformCheckout } from '../lib/razorpayClient';
import { fetchPaymentReadiness, DEFAULT_READINESS } from '../lib/paymentReadiness';

interface TemplateDetailPageProps {
  templateId: string;
  plans: any[];
  lang: Lang;
  onUseTemplate: (templateId: string) => void;
  onNotify: (msg: string) => void;
}

export function TemplateDetailPage({ templateId, plans, lang, onUseTemplate, onNotify }: TemplateDetailPageProps) {
  const t = getI18n(lang);
  const [paymentReadiness, setPaymentReadiness] = useState(DEFAULT_READINESS);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const template = useMemo(() => TEMPLATES_DATA.find((t) => t.id === templateId), [templateId]);
  const visual = template ? getTemplateVisual(template.id) : null;
  const tier = template ? templatePriceTier(template.id) : null;
  const price = tier ? templatePriceTierInr(tier) : null;

  const loadReadiness = useCallback(() => {
    fetchPaymentReadiness().then(setPaymentReadiness).catch(() => {});
  }, []);

  const handleBuy = () => {
    if (!template || !price || price <= 0) {
      onNotify('This template is not available for purchase yet.');
      return;
    }
    setCheckoutBusy(true);
    initiatePlatformCheckout({
      planCode: `tpl-${templateId}`,
      planName: template.name,
      prefill: {},
      onSuccess: (result: any) => {
        setCheckoutBusy(false);
        onNotify(`Payment verified: ${result.razorpayPaymentId}. Entitlement activation pending server webhook.`);
      },
      onError: (error: any) => {
        setCheckoutBusy(false);
        onNotify(error.message || 'Checkout failed. No payment was created.');
      },
      onDismiss: () => setCheckoutBusy(false),
    });
  };

  useEffect(() => {
    loadReadiness();
  }, [loadReadiness]);

  if (!template) {
    return (
      <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col items-center justify-center py-20">
        <h1 className="text-white font-bold text-xl">Template Not Found</h1>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Templates</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">{template.name}</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-6xl mx-auto px-6 sm:px-8 py-12">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="relative h-80 rounded-xl overflow-hidden border border-[#242433] bg-[#151522]">
              <img
                src={visual?.hero || '/assets/images/hero_vijay_studio_1795055804014.jpg'}
                alt={`${template.name} preview`}
                width={1200}
                height={800}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-[#060609]/40" />
              <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#060609]/80 backdrop-blur text-[10px] font-semibold text-[#ECC86A]">
                <Sparkles className="w-3 h-3" />
                {tier ? `${tier.charAt(0).toUpperCase() + tier.slice(1)} Tier` : 'Standard'}
              </div>
            </div>
            <p className="mt-4 text-sm text-[#B8B8C8] leading-relaxed">{template.description}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {template.features.map((f, i) => (
                <span key={i} className="px-2.5 py-1 rounded border border-[#242433] bg-[#0A0A0F] text-xs text-[#B8B8C8]">
                  {f}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sticky top-24">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-base font-bold text-white">Price</h3>
                <span className={`
                  inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#2A2A38] text-xs font-semibold text-[#B8B8C8]
                `}>
                  One-time
                </span>
              </div>
              <div className="mb-6">
                <span className="text-3xl font-bold text-[#ECC86A]">{price ? `₹${price}` : 'Contact for price'}</span>
              </div>
              <p className="text-xs text-[#8E8EA2] mb-6 leading-relaxed">
                GST applicable as per server configuration. Final payable amount confirmed before payment.
              </p>

              <button
                type="button"
                disabled={!price || price <= 0 || !paymentReadiness.testReady || checkoutBusy}
                onClick={handleBuy}
                className={`w-full py-3.5 rounded-lg text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  price && price > 0 && paymentReadiness.testReady
                    ? 'bg-[#D4AF37] text-[#08080A] hover:bg-[#ECC86A] shadow-[0_0_20px_rgba(212,175,55,0.35)]'
                    : 'border border-[#2A2A38] bg-[#0A0A0F] text-[#6B6B84]'
                }`}
              >
                {checkoutBusy ? (
                  <>
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Processing…
                    </span>
                  </>
                ) : price && price > 0 && paymentReadiness.testReady ? (
                  <>
                    <CreditCard className="w-4 h-4 mr-2" />
                    Buy Now — ₹{price}
                  </>
                ) : !paymentReadiness.testReady ? (
                  'Checkout blocked — server not ready'
                ) : (
                  'Not available for purchase'
                )}
              </button>

              {!paymentReadiness.testReady && (
                <div className="mt-4 rounded-md border border-amber-500/40 bg-amber-950/20 p-3 text-[10px] text-[#D8C7A5]">
                  <p className="font-semibold text-amber-300">Razorpay Test Mode is not configured.</p>
                  <p className="mt-1">Server credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are required for live Preview checkout.</p>
                </div>
              )}

              <div className="mt-8 border-t border-[#242433] pt-6">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">What's Included</h4>
                <ul className="space-y-2 text-xs text-[#B8B8C8]">
                  {[
                    'One-time website template purchase for one website.',
                    'Editable responsive design: colours, fonts, images, logo, header, footer.',
                    'Product or service catalogue editor.',
                    'Live responsive preview before purchase.',
                    'Platform subdomain included; custom domain guided separately.',
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 rounded-md border border-[#242433] bg-[#0A0A0F]/50 p-4">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Security</h4>
                <p className="text-xs text-[#8E8EA2] leading-relaxed">
                  Payment success is verified server-side via Razorpay signature verification. Browser success messages alone never trigger entitlement activation. No Cashfree is used.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
