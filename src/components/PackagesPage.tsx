import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, ShieldCheck, Sparkles } from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { getPackageDetail, PACKAGE_DETAILS } from '../lib/packageDetails';
import { apiFetch } from '../lib/api';
import type { AppView } from '../types/platform';

interface PackagesPageProps {
  lang: Lang;
  onNavigate: (view: AppView, slug?: string | null) => void;
  onNotify: (msg: string) => void;
}

const PACKAGE_ORDER = [
  'starter-website',
  'business-website',
  'ecommerce-website',
];

interface FreeStartLimits {
  maxWebsites: number;
  maxCustomDomains: number;
  maxProducts: number;
  maxStaff: number;
  storageQuotaMb: number;
  monthlyAiCredits: number;
}

interface FreeStartPlan {
  code: string;
  name: string;
  priceInr: number;
  gstPercent: number;
  totalInr: number;
  limits: FreeStartLimits;
}

export function PackagesPage({ lang, onNavigate, onNotify }: PackagesPageProps) {
  const t = getI18n(lang);
  const [freePlan, setFreePlan] = useState<FreeStartPlan | null>(null);
  const [freePlanLoaded, setFreePlanLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<{ packages: FreeStartPlan[] }>('/api/platform/pricing/packages', { method: 'GET' })
      .then((data) => {
        if (!active) return;
        const plan = (data?.packages || []).find((entry) => entry.code === 'free-start');
        setFreePlan(plan || null);
      })
      .catch(() => {
        if (active) setFreePlan(null);
      })
      .finally(() => {
        if (active) setFreePlanLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const freeLimitRows = freePlan
    ? [
        `${freePlan.limits.maxWebsites} mobile-responsive website`,
        `${freePlan.limits.maxProducts} catalog products`,
        `${freePlan.limits.maxStaff} staff accounts`,
        `${freePlan.limits.storageQuotaMb} MB media storage`,
        `${freePlan.limits.monthlyAiCredits} AI credits / month`,
        `${freePlan.limits.maxCustomDomains} custom domain`,
      ]
    : [];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">{t.policyNavBackToStudio || 'Back to Home'}</span>
          </button>
          <h1 className="text-lg sm:text-2xl font-serif font-bold text-white">Packages</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-12">
        <p className="text-sm text-[#8E8EA2] mb-10">
          Start free, then upgrade to one of three transparent one-time packages. No hidden fees.
        </p>

        <section className="mb-8 rounded-xl border border-emerald-500/30 bg-[#0A1410] p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <Sparkles className="w-3.5 h-3.5" />
                Free Start Plan
              </span>
              <h2 className="mt-3 text-xl font-bold text-white">
                {freePlan?.name || 'Free Start Package'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#B8B8C8]">
                Build and publish a starter business website at no cost. Upgrade to Starter, Gold or
                Premium at any time as your catalogue, staff or domain needs grow.
              </p>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-3xl font-bold text-emerald-300">₹0</span>
                <span className="text-xs text-[#8E8EA2]">
                  {freePlan && freePlan.gstPercent > 0
                    ? `+ GST ${freePlan.gstPercent}%`
                    : 'GST not applicable'}
                </span>
              </div>
            </div>
            <div className="w-full max-w-md">
              {!freePlanLoaded ? (
                <div className="h-28 animate-pulse rounded-lg border border-[#242433] bg-[#101018]" />
              ) : freePlan ? (
                <ul className="grid grid-cols-1 gap-2 text-xs text-[#C5C5D6] sm:grid-cols-2">
                  {freeLimitRows.map((row) => (
                    <li key={row} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" />
                      <span>{row}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#8E8EA2]">
                  Free plan limits are unavailable right now. The paid packages below are unchanged.
                </p>
              )}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onNavigate('builder')}
                  className="flex-1 rounded-lg bg-emerald-500 px-3 py-2.5 text-xs font-bold text-[#08080A] hover:brightness-110"
                >
                  Start Free
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('package-detail', 'starter-website')}
                  className="flex-1 rounded-lg border border-[#2A2A38] bg-[#101018] px-3 py-2.5 text-xs font-semibold text-[#C5C5D6] hover:text-white"
                >
                  Compare upgrades
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {PACKAGE_ORDER.map((code) => {
            const detail = PACKAGE_DETAILS[code];
            if (!detail) return null;
            return (
              <article
                key={code}
                className="flex flex-col rounded-xl border border-[#242433] bg-[#0A0A0F] hover:border-[#D4AF37]/50 transition-colors"
              >
                <div className="p-6">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h3 className="text-base font-bold text-white">{detail.nameEn}</h3>
                    <span className="border border-[#2A2A38] text-[#B8B8C8] text-[10px] font-semibold">
                      Website Package
                    </span>
                  </div>
                  <p className="text-sm text-[#B8B8C8] mb-4 leading-relaxed">{detail.shortDescEn}</p>
                  <div className="mb-6">
                    <span className="text-3xl font-bold text-[#ECC86A]">{detail.priceEn}</span>
                    <span className="text-xs text-[#8E8EA2] ml-2">one-time · no hidden fees</span>
                  </div>
                  <ul className="space-y-2 mb-6 text-xs text-[#B8B8C8]">
                    {detail.featuresEn.slice(0, 5).map((f, i) => (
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
                    onClick={() => onNavigate('package-detail', code)}
                    className="w-full py-3 rounded-lg text-sm font-semibold border border-[#2A2A38] bg-[#0A0A0F] text-[#E8E8ED] hover:border-[#D4AF37]/60 transition-colors"
                  >
                    View Details
                  </button>
                  <p className="text-[10px] text-[#6B6B84] mt-3 text-center">
                    Upgrade anytime from your dashboard
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-12 rounded-xl border border-[#242433] bg-[#0A0A0F] p-6">
          <h3 className="text-base font-bold text-white mb-4">Important Notes</h3>
          <ul className="space-y-3 text-xs text-[#B8B8C8]">
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>All prices are one-time. Domain registration, renewal and hosting overages are separate.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
