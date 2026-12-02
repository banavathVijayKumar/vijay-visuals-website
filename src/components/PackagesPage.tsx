import React from 'react';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { getPackageDetail, PACKAGE_DETAILS } from '../lib/packageDetails';

interface PackagesPageProps {
  lang: Lang;
  onNavigate: (view: string) => void;
  onNotify: (msg: string) => void;
}

const PACKAGE_ORDER = [
  'starter-website',
  'business-website',
  'ecommerce-website',
];

export function PackagesPage({ lang, onNavigate, onNotify }: PackagesPageProps) {
  const t = getI18n(lang);

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Home</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">Packages</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto px-6 sm:px-8 py-12">
        <p className="text-sm text-[#8E8EA2] mb-10">
          Transparent one-time pricing. Three simple packages. No hidden fees.
        </p>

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
                    onClick={() => {
                      onNavigate('studio');
                      onNotify(`Selected ${detail.nameEn}. Review details and proceed to checkout.`);
                    }}
                    className="w-full py-3 rounded-lg text-sm font-semibold border border-[#2A2A38] bg-[#0A0A0F] text-[#E8E8ED] hover:border-[#D4AF37]/60 transition-colors"
                  >
                    Choose {detail.nameEn}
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
