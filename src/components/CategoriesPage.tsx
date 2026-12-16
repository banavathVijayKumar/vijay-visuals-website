import React from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { Lang, getI18n, BUSINESS_CATEGORIES } from '../data/content';
import { categoryForTemplate } from '../data/demoBuilder';
import { TEMPLATES_DATA } from '../lib/templatesData';

interface CategoriesPageProps {
  lang: Lang;
  onNavigate: (view: string) => void;
}

export function CategoriesPage({ lang, onNavigate }: CategoriesPageProps) {
  const t = getI18n(lang);
  const categoriesWithCounts = BUSINESS_CATEGORIES.map((cat) => ({
    ...cat,
    count: TEMPLATES_DATA.filter((tpl) => categoryForTemplate(tpl.id) === cat.id).length,
  }));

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
          <h1 className="text-lg sm:text-2xl font-serif font-bold text-white">Business Categories</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-12">
        <p className="text-sm text-[#8E8EA2] mb-10">
          Browse {BUSINESS_CATEGORIES.length} business categories across {TEMPLATES_DATA.length} ready-to-use templates.
        </p>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {categoriesWithCounts.map((cat, idx) => {
            const localizedName = lang === 'te' ? cat.te : lang === 'hi' ? cat.hi : cat.label;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigate('marketplace')}
                className="group relative h-48 rounded-xl overflow-hidden border border-[#242433] bg-[#0A0A0F] hover:border-[#D4AF37]/50 transition-colors text-left"
              >
                <div className="absolute inset-0 w-full h-full">
                  <img
                    src={cat.defaultBanner}
                    alt={localizedName}
                    width={500}
                    height={375}
                    loading={idx < 8 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="w-full h-full object-cover opacity-60 group-hover:opacity-75 transition-opacity duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#060609]/90 to-transparent" />
                </div>
                <div className="absolute bottom-0 left-0 right-0 p-5 bg-gradient-to-t from-[#060609]/95 to-transparent">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#060609]/80 backdrop-blur text-[9px] font-semibold text-[#ECC86A]">
                    {cat.count} {t.templatesStatSuffix || 'templates'}
                  </span>
                  <h3 className="text-base font-bold text-white mt-1">{localizedName}</h3>
                  {lang === 'en' && <p className="text-xs text-[#8E8EA2] mt-1">{cat.te}</p>}
                  <div className="mt-4 flex items-center gap-2 text-[#D4AF37]">
                    <ChevronRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                    <span className="group-hover:text-[#ECC86A] transition-colors">{t.ctaExploreStores || 'Browse category'}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
