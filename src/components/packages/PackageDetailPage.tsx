import React, { useState } from 'react';
import { ArrowRight, ChevronRight, Crown, ExternalLink, Globe, Layers, LayoutGrid, List, Rocket, Shield, ShoppingCart, Smartphone, Sparkles, TrendingUp, User, Zap } from 'lucide-react';
import { Lang } from '../../data/content';
import { formatInr } from '../../lib/customerPricing';
import { getPackageDetail, PackageDetail } from '../../lib/packageDetails';
import { TEMPLATE_TIER_BASIC_PRICE, TEMPLATE_TIER_STANDARD_PRICE, TEMPLATE_TIER_PROFESSIONAL_PRICE, TEMPLATE_TIER_PREMIUM_PRICE, TEMPLATE_TIER_ADVANCED_ECOMMERCE_PRICE } from '../../lib/customerPricing';
import { PackageCheckoutFlow } from '../../components/customer/PackageCheckoutFlow';
import { useAuth } from '../../hooks/useAuth';

interface PackageDetailPageProps {
  lang: Lang;
  packageCode: string;
  onBack?: () => void;
  onSelectPackage?: (code: string) => void;
}

const SECTION_LABELS: Record<string, { en: string; te: string }> = {
  A: { en: 'Overview', te: 'వివరాలు' },
  B: { en: 'Key Features Included', te: 'ముఖ్య లక్షణాలు చేర్చబడింది' },
  C: { en: 'Pricing & GST', te: 'దరాలు మరియు GST' },
  D: { en: 'Available Templates', te: 'లಭ్యమైన టెంప్లేట్లు' },
  E: { en: 'Not Included', te: 'చేర్చబడలేదు' },
  F: { en: 'Ideal For', te: 'ఉత్తమంగా దేనికి' },
  G: { en: 'Comparison & Upgrade', te: 'సాందర్షణ మరియు అప్‌గ్రేడ్' },
  H: { en: 'FAQ & Next Steps', te: 'సాధారణ ప్రశ్నలు మరియు తదుపరి దశలు' },
};

const ICON_BY_SECTION: Record<string, React.ElementType> = {
  A: LayoutGrid,
  B: Sparkles,
  C: Zap,
  D: List,
  E: Shield,
  F: User,
  G: TrendingUp,
  H: Globe,
};

function translate(lang: Lang, en: string, te: string): string {
  return lang === 'te' ? te : en;
}

export function PackageDetailPage({ lang, packageCode, onBack, onSelectPackage }: PackageDetailPageProps) {
  const detail = getPackageDetail(packageCode);
  if (!detail) {
    return (
      <div className="min-h-screen bg-[#08080A] text-[#E8E8ED] flex flex-col p-6">
        <div className="max-w-2xl mx-auto text-center py-20">
          <h1 className="text-2xl font-bold text-white mb-4">{translate(lang, 'Package Not Found', 'ప్యాకేజీ కనుగొనబడలేదు')}</h1>
          <p className="text-[#A3A3B5] mb-6">{translate(lang, 'The requested package details are unavailable.', 'వినవలసిన ప్యాకేజీ వివరాలు అందుబాటులో లేవు.')}</p>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2B2B3C] bg-[#101018] px-4 py-2 text-[12px] font-semibold text-[#C5C5D6] hover:text-white"
            >
              <ArrowRight className="w-4 h-4 rotate-180" />
              {translate(lang, 'Back', 'తirai')}
            </button>
          )}
        </div>
      </div>
    );
  }

  const { profile } = useAuth();
  const userEmail = profile?.email || '';
  const userPhone = profile?.phone || '';
  const userFullName = profile?.name || '';

  const [showCheckout, setShowCheckout] = useState(false);

  const handlePurchaseComplete = (code: string) => {
    // Purchase completion is handled by PackageCheckoutFlow (CongratulationsScreen).
    // Do not close the checkout flow here — CongratulationsScreen needs to render.
  };

  const priceNum = parseInt(detail.priceEn.replace(/[^0-9]/g, ''), 10) || 0;

  return (
    <div className="min-h-screen bg-[#08080A] text-[#E8E8ED] flex flex-col">
      {onBack && (
        <div className="border-b border-[#181822] bg-[#0B0B10] px-6 py-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2B2B3C] bg-[#101018] px-3 py-1.5 text-[11px] font-semibold text-[#C5C5D6] hover:text-white"
          >
            <ArrowRight className="w-3.5 h-3.5 rotate-180" />
            {translate(lang, 'Back to Packages', 'ప్యాకేజీలకు వెనుక')}
          </button>
        </div>
      )}

      <div className="flex-1 max-w-7xl mx-auto px-6 py-8">
        <div className="grid lg:grid-cols-12 gap-8">
          {/* Left Column: Package Header & Sections */}
          <div className="lg:col-span-8 space-y-8">
            <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#08080A]/60 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#D4AF37]">
                    {detail.priceEn}
                  </span>
                  <h1 className="mt-2 text-3xl font-luxury font-bold text-white tracking-tight">
                    {detail.nameEn}
                  </h1>
                  <p className="mt-1 text-xl text-[#A3A3B5]">{detail.nameTe}</p>
                </div>
                <div className="flex items-end gap-2">
                  <span className="text-4xl font-bold text-[#D4AF37]">{detail.priceEn.replace('₹', '').replace(/\D/g, '')}</span>
                  <span className="text-xs text-[#8E8EA2] self-start">one-time</span>
                </div>
              </div>

              <p className="text-[#C5C5D6] leading-relaxed">{detail.shortDescEn}</p>
              <p className="mt-2 text-[#C5C5D6] leading-relaxed text-sm">{detail.shortDescTe}</p>

              <div className="mt-6 rounded-xl border border-[#242433] bg-[#101018] p-4">
                <h3 className="text-xs uppercase tracking-widest text-[#8E8EA2] mb-3">{translate(lang, 'Ideal For', 'ఉత్తమంగా దేనికి')}</h3>
                <p className="text-[#A3A3B5] text-sm">{detail.idealForEn}</p>
                <p className="mt-1 text-[#A3A3B5] text-xs">{detail.idealForTe}</p>
              </div>
            </div>

            {/* Sections A-H */}
            {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((sectionKey) => {
              const section = detail.sections[sectionKey];
              const label = SECTION_LABELS[sectionKey];
              const Icon = ICON_BY_SECTION[sectionKey];
              if (!section || !label) return null;

              return (
                <div key={sectionKey} className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sm:p-8 overflow-hidden">
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B2B3C] bg-[#101018] text-[#D4AF37]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="text-base font-semibold text-white">
                        {translate(lang, label.en, label.te)} <span className="text-xs font-normal text-[#8E8EA2] ml-1">({sectionKey})</span>
                      </h3>
                    </div>
                  </div>

                  {sectionKey === 'B' && detail.featuresEn.length > 0 ? (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {detail.featuresEn.map((feature: string, i: number) => (
                        <div key={i} className="flex items-start gap-2 rounded border border-[#242433] bg-[#101018] p-3">
                          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#D4AF37]/30 bg-[#08080A] text-[10px] font-bold text-[#D4AF37]">
                            ✓
                          </div>
                          <p className="text-sm text-[#C5C5D6] leading-relaxed">{feature}</p>
                          <p className="text-xs text-[#8E8EA2] mt-1">{detail.featuresTe[i] || ''}</p>
                        </div>
                      ))}
                    </div>
                  ) : sectionKey === 'C' ? (
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-[#242433] bg-[#101018] p-4">
                        <p className="text-xs uppercase tracking-widest text-[#8E8EA2] mb-1">{translate(lang, 'Package Price', 'ప్యాకేజీ ధర')}</p>
                        <p className="text-2xl font-bold text-[#D4AF37]">{detail.priceEn}</p>
                        <p className="text-[11px] text-[#A3A3B5] mt-1">{translate(lang, 'One-time setup price. GST included where applicable.', 'ఒకసారి సెటప్ ధర. వర్తిస్తే GST చేర్చబడింది.')}</p>
                      </div>
                      <div className="rounded-xl border border-[#242433] bg-[#101018] p-4">
                        <p className="text-xs uppercase tracking-widest text-[#8E8EA2] mb-1">{translate(lang, 'Template Price Tiers', 'టెంప్లేట్ ధర టైర్లు')}</p>
                        <ul className="space-y-1 text-sm text-[#C5C5D6]">
                          <li className="flex justify-between">
                            <span>Basic (₹{TEMPLATE_TIER_BASIC_PRICE})</span>
                            <span className="text-[#8E8EA2]">10 templates</span>
                          </li>
                          <li className="flex justify-between">
                            <span>Standard (₹{TEMPLATE_TIER_STANDARD_PRICE})</span>
                            <span className="text-[#8E8EA2]">10 templates</span>
                          </li>
                          <li className="flex justify-between">
                            <span>Professional (₹{TEMPLATE_TIER_PROFESSIONAL_PRICE})</span>
                            <span className="text-[#8E8EA2]">7 templates</span>
                          </li>
                          <li className="flex justify-between">
                            <span>Premium (₹{TEMPLATE_TIER_PREMIUM_PRICE})</span>
                            <span className="text-[#8E8EA2]">5 templates</span>
                          </li>
                          <li className="flex justify-between">
                            <span>Advanced E-Commerce (₹{TEMPLATE_TIER_ADVANCED_ECOMMERCE_PRICE})</span>
                            <span className="text-[#8E8EA2]">3 templates</span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  ) : sectionKey === 'D' && detail.templatesEn.length > 0 ? (
                    <div className="space-y-3">
                      {detail.templatesEn.map((t: string, i: number) => (
                        <div key={i} className="rounded-xl border border-[#242433] bg-[#101018] p-4">
                          <p className="text-xs uppercase tracking-widest text-[#8E8EA2] mb-2">{translate(lang, 'Templates', 'టెంప్లేట్లు')}</p>
                          <p className="text-sm text-[#C5C5D6] leading-relaxed">{t}</p>
                          <p className="text-xs text-[#8E8EA2] mt-1">{detail.templatesTe[i] || ''}</p>
                        </div>
                      ))}
                    </div>
                  ) : sectionKey === 'E' && detail.exclusionsEn.length > 0 ? (
                    <ul className="space-y-2">
                      {detail.exclusionsEn.map((ex: string, i: number) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-[#C5C5D6] leading-relaxed">
                          <span className="flex shrink-0 items-center text-[#C5C5D6]">✕</span>
                          <span>{ex}</span>
                          <p className="text-xs text-[#8E8EA2] mt-1">{detail.exclusionsTe[i] || ''}</p>
                        </li>
                      ))}
                    </ul>
                  ) : sectionKey === 'F' ? (
                    <div className="rounded-xl border border-[#242433] bg-[#101018] p-5">
                      <p className="text-sm text-[#C5C5D6] leading-relaxed">{detail.idealForEn}</p>
                      <p className="mt-2 text-sm text-[#A3A3B5]">{detail.idealForTe}</p>
                    </div>
                  ) : sectionKey === 'G' ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-[#242433] bg-[#101018] p-4">
                        <p className="text-xs uppercase tracking-widest text-[#8E8EA2] mb-2">{translate(lang, 'Upgrade Path', 'అప్‌గ్రేడ్ మార్గం')}</p>
                        {detail.upgradeTo ? (
                          <>
                            <p className="text-sm text-[#C5C5D6]">{detail.upgradeNoteEn}</p>
                            <p className="mt-1 text-xs text-[#A3A3B5]">{detail.upgradeNoteTe || ''}</p>
                            <button
                              type="button"
                              onClick={() => onSelectPackage?.(detail.upgradeTo!)}
                              className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/40 bg-[#08080A]/60 px-3 py-1.5 text-[11px] font-bold text-[#D4AF37] hover:bg-[#D4AF37]/20"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                              {translate(lang, `View ${detail.nameEn}`, `${detail.nameTe} చూడండి`)}
                            </button>
                          </>
                        ) : (
                          <p className="text-sm text-[#C5C5D6]">{translate(lang, 'This is the highest tier package.', 'ఇది అత్యుద్ది ప్యాకేజీకి ఏది').toUpperCase()}</p>
                        )}
                      </div>
                    </div>
                  ) : sectionKey === 'H' && detail.faqEn.length > 0 ? (
                    <div className="space-y-3">
                      {detail.faqEn.map((item: { q: string; a: string }, i: number) => (
                        <div key={i} className="rounded-xl border border-[#242433] bg-[#101018] p-4">
                          <p className="text-sm font-semibold text-white">{item.q}</p>
                          <p className="mt-1 text-sm text-[#C5C5D6] leading-relaxed">{item.a}</p>
                          <p className="mt-1 text-xs text-[#A3A3B5]">{detail.faqTe[i]?.q ? detail.faqTe[i].q : ''}</p>
                          {detail.faqTe[i]?.a && <p className="text-xs text-[#A3A3B5]">{detail.faqTe[i].a}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[#A3A3B5] text-sm">{translate(lang, 'Section content coming soon.', 'వಿಭాగం ఉদాహరణ వ assunto త్వరలో విడుదల అవుతుంది.')}</p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right Column: Quick Summary & CTAs */}
          <div className="lg:col-span-4 space-y-6">
            <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 sticky top-6">
              <h2 className="text-lg font-bold text-white mb-4">{translate(lang, 'Quick Summary', 'ਤੁ whirlwind Conclusion')}</h2>
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Package', 'ప్యాకేజీ')}</span>
                  <span className="text-lg font-bold text-white">{detail.nameEn}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Price', 'ధర')}</span>
                  <span className="text-2xl font-bold text-[#D4AF37]">{detail.priceEn}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Templates', 'టెంప్లేట్లు')}</span>
                  <span className="text-sm text-[#C5C5D6]">{detail.templatesEn[0]?.split(',').length || '0'} options</span>
                </div>
                <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-[#20202E]">
                  <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Billing', 'ಚೆ ਕਿ')}</span>
                  <span className="text-sm text-[#C5C5D6]">One-time</span>
                </div>
              </div>

              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowCheckout(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-[#08080A] font-bold text-sm uppercase tracking-wide hover:filter hover:brightness-110 transition-all"
                >
                  <ShoppingCart className="w-4 h-4" />
                  {translate(lang, 'Buy Now — Razorpay Test', 'ఇప్పుడు కొనుగోలు చేయండి — రజర్పేయ్ టెస్ట్')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      const url = new URL(window.location.href);
                      url.searchParams.set('package', packageCode);
                      window.history.pushState({}, '', url.toString());
                    }
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#2B2B3C] bg-[#101018] px-4 py-3 text-[12px] font-semibold text-[#C5C5D6] hover:text-white"
                >
                  <Globe className="w-4 h-4" />
                  {translate(lang, 'Compare All Packages', 'అన్ని ప్యాకేజీలను పోల్చండి')}
                </button>
              </div>

              <div className="mt-6 rounded-xl border border-[#242433] bg-[#101018] p-4">
                <p className="text-[10px] uppercase tracking-widest text-[#8E8EA2] mb-3">{translate(lang, 'Important Notes', 'ముఖ్యమైన గమనికలు')}</p>
                <ul className="text-xs text-[#A3A3B5] space-y-2 leading-relaxed">
                  <li>Prices are proposed and subject to Owner approval.</li>
                  <li>GST included where applicable.</li>
                  <li>Templates are one-time purchases.</li>
                  <li>Custom domain and hosting are separate.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
      {showCheckout && (
        <PackageCheckoutFlow
          lang={lang}
          packageCode={packageCode}
          packageName={detail.nameEn}
          packagePrice={detail.priceEn}
          email={userEmail}
          phone={userPhone}
          fullName={userFullName}
          templateCount={detail.templatesEn?.length || 0}
          onPurchaseComplete={handlePurchaseComplete}
          onClose={() => setShowCheckout(false)}
        />
      )}
    </div>
  );
}

export interface PackageCardProps {
  lang: Lang;
  code: string;
  onSelect: (code: string) => void;
}

export function PackageCard({ lang, code, onSelect }: PackageCardProps) {
  const detail = getPackageDetail(code);
  if (!detail) return null;

  return (
    <article
      className="group relative rounded-2xl border border-[#242433] bg-[#0D0D14] overflow-hidden hover:border-[#D4AF37]/50 transition-all"
    >
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[#000000]/30" />
      <div className="relative z-10 p-6">
        <div className="flex items-start justify-between gap-3 mb-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#08080A]/60 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#D4AF37]">
            {detail.priceEn}
          </span>
          <span className="text-xs font-semibold text-[#8E8EA2]">{detail.code}</span>
        </div>
        <h3 className="text-lg font-bold text-white group-hover:text-[#D4AF37] transition-colors">{detail.nameEn}</h3>
        <p className="mt-2 text-sm text-[#C5C5D6] line-clamp-2">{detail.shortDescEn}</p>
        <p className="mt-1 text-xs text-[#A3A3B5]">{detail.shortDescTe}</p>
      </div>

      <div className="absolute inset-x-0 bottom-0 p-6">
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <span className="text-2xl font-bold text-[#D4AF37]">{detail.priceEn.replace(/[^0-9]/g, '')}</span>
          <span className="text-xs text-[#8E8EA2]">one-time</span>
        </div>
        <button
          type="button"
          onClick={() => onSelect(code)}
          className="w-full rounded-xl border border-[#D4AF37]/40 bg-[#08080A]/60 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#08080A] transition-all"
        >
          {translate(lang, 'View Details', 'వివరాలు చూడండి')}
        </button>
      </div>
    </article>
  );
}

export interface MiniPackageCardProps {
  lang: Lang;
  code: string;
  onSelect: (code: string) => void;
}

export function MiniPackageCard({ lang, code, onSelect }: MiniPackageCardProps) {
  const detail = getPackageDetail(code);
  if (!detail) return null;

  const ICON_BY_CODE: Record<string, React.ElementType> = {
    'free-start': Rocket,
    'starter-website': ShoppingCart,
    'business-website': Layers,
    'ecommerce-website': ShoppingCart,
    'website-pwa': Smartphone,
    'enterprise-ai': Crown,
  };
  const Icon = ICON_BY_CODE[code] || Zap;

  return (
    <article
      className="group rounded-2xl border border-[#242433] bg-[#0D0D14] overflow-hidden hover:border-[#D4AF37]/50 transition-all cursor-pointer"
      onClick={() => onSelect(code)}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[#000000]/30" />
      <div className="relative z-10 p-6">
        <div className="flex items-start justify-between gap-3 mb-3">
          <Icon className="w-5 h-5 text-[#D4AF37]" />
          <span className="text-xs font-semibold text-[#8E8EA2]">{detail.code}</span>
        </div>
        <h3 className="text-lg font-bold text-white group-hover:text-[#D4AF37] transition-colors">{detail.nameEn}</h3>
        <p className="mt-2 text-sm text-[#C5C5D6] line-clamp-2">{detail.shortDescEn}</p>
        <p className="mt-1 text-xs text-[#A3A3B5]">{detail.shortDescTe}</p>
      </div>

      <div className="absolute inset-x-0 bottom-0 p-6">
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <span className="text-2xl font-bold text-[#D4AF37]">{detail.priceEn.replace(/[^0-9]/g, '')}</span>
          <span className="text-xs text-[#8E8EA2]">one-time</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(code);
          }}
          className="w-full rounded-xl border border-[#D4AF37]/40 bg-[#08080A]/60 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#08080A] transition-all"
        >
          {translate(lang, 'View Details', 'వివరాలు చూడండి')}
        </button>
      </div>
    </article>
  );
}
