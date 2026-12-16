import React from 'react';
import { ArrowRight, Check, Crown, Layers, Mail, Phone, Rocket, ShoppingCart, Smartphone, Sparkles, TrendingUp, User, Zap } from 'lucide-react';
import { Lang } from '../../data/content';
import { formatInr } from '../../lib/customerPricing';
import { getAllPackageCodes, getPackageDetail, PackageDetail } from '../../lib/packageDetails';
import { FREE_TEMPLATE_COUNT } from '../../lib/freeTemplateCatalog';
import { TEMPLATES_DATA } from '../../lib/templatesData';

interface PackageComparisonPageProps {
  lang: Lang;
  onBack?: () => void;
  onSelectPackage?: (code: string) => void;
}

const COMPARISON_PACKAGE_ORDER: string[] = [
  'starter-website',
  'business-website',
  'ecommerce-website',
];

const PREMIUM_TEMPLATE_COUNT = TEMPLATES_DATA.filter((template) => template.badge !== 'Free').length;
const TOTAL_TEMPLATE_COUNT = FREE_TEMPLATE_COUNT + PREMIUM_TEMPLATE_COUNT;

const FEATURE_ROWS: Array<{
  key: string;
  labelEn: string;
  labelTe: string;
  getValue: (detail: PackageDetail) => string | boolean;
}> = [
  {
    key: 'price',
    labelEn: 'One-Time Price',
    labelTe: 'ఒకసారి ధర',
    getValue: (d) => d.priceEn,
  },
  {
    key: 'pages',
    labelEn: 'Website Pages',
    labelTe: 'వెబ్‌సైట్ పేజీలు',
    getValue: (d) => {
      if (d.code === 'starter-website' || d.code === 'business-website') return 'Up to 7';
      return 'Up to 10';
    },
  },
  {
    key: 'templates',
    labelEn: 'Template Access',
    labelTe: 'టెంప్లేట్ యాక్సెస్',
    getValue: () => 'Free templates included · premium templates optional',
  },
  {
    key: 'catalogue',
    labelEn: 'Product Catalogue',
    labelTe: 'ఉತ్పత్తి కేటలాగ్',
    getValue: (d) => d.code !== 'free-start',
  },
  {
    key: 'whatsapp',
    labelEn: 'WhatsApp Enquiry',
    labelTe: 'WhatsApp ఎన్కవిరయీ',
    getValue: (d) => d.code !== 'free-start',
  },
  {
    key: 'seo',
    labelEn: 'Basic SEO Setup',
    labelTe: 'ప్రభావితమైన SEO సెటప్',
    getValue: (d) => d.code !== 'free-start',
  },
  {
    key: 'dashboard',
    labelEn: 'Customer Dashboard',
    labelTe: 'కస్టమర్ డాష్‌బోర్డ్',
    getValue: (d) => d.code !== 'free-start',
  },
  {
    key: 'pwa',
    labelEn: 'Installable PWA',
    labelTe: 'ఇన్‌స్టాల్ చేయగల PWA',
    getValue: () => false,
  },
  {
    key: 'revisions',
    labelEn: 'Revision Rounds',
    labelTe: 'రివిజన్ రౌండ్స్',
    getValue: () => '2 agreed rounds',
  },
  {
    key: 'support',
    labelEn: 'Support Period',
    labelTe: 'సపోర్ట్ కాలపరిమితి',
    getValue: () => '30 days',
  },
  {
    key: 'admin',
    labelEn: 'Admin Dashboard',
    labelTe: 'ఐస్ డాష్‌బోర్డ్',
    getValue: () => false,
  },
];

function translate(lang: Lang, en: string, te: string): string {
  return lang === 'te' ? te : en;
}

export function PackageComparisonPage({ lang, onBack, onSelectPackage }: PackageComparisonPageProps) {
  const details = COMPARISON_PACKAGE_ORDER.map((code) => getPackageDetail(code)).filter(Boolean) as PackageDetail[];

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
            {translate(lang, 'Back to Packages', 'ప్యాకేజీలకు వ.exit')}
          </button>
        </div>
      )}

      <div className="flex-1 max-w-7xl mx-auto px-6 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-luxury font-bold text-white">{translate(lang, 'Package Comparison', 'ప్యాకేజీల పోలిక')}</h1>
          <p className="mt-2 text-[#A3A3B5]">{translate(lang, 'Compare all website packages side by side and choose the right one for your business.', 'అన్ని వెబ్‌సైట్ ప్యాకేజీలను పక్కపక్కిగా పోల్చి మీ వ్యాపారానికి సరైనది న selectorsంచండి.')}</p>
        </header>

        <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#20202E] bg-[#0D0D14]">
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-widest text-[#8E8EA2] sticky left-0 bg-[#0D0D14] z-10">
                    {translate(lang, 'Feature', 'లక్షణం')}
                  </th>
                  {details.map((detail) => (
                    <th
                      key={detail.code}
                      className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-widest text-[#8E8EA2] border-l border-[#20202E]"
                    >
                      {detail.priceEn}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#20202E]">
                {FEATURE_ROWS.map((row) => (
                  <tr key={row.key} className="group">
                    <td className="px-6 py-4 text-sm text-[#C5C5D6] font-medium sticky left-0 bg-[#0D0D14] z-10 border-r border-[#20202E]">
                      {row.labelEn}
                      <br />
                      <span className="text-xs text-[#8E8EA2] block mt-0.5">{row.labelTe}</span>
                    </td>
                    {details.map((detail, idx) => {
                      const value = row.getValue(detail);
                      const isYes = typeof value === 'boolean' ? value : value !== 'None' && value !== '0';
                      return (
                        <td
                          key={detail.code}
                          className="px-6 py-4 text-sm border-l border-[#20202E] text-center"
                        >
                          {typeof value === 'boolean'
                            ? (
                              <span className={`inline-flex items-center justify-center w-full h-6 rounded-full ${isYes ? 'bg-[#166534]/20 text-[#4ADE80]' : 'bg-[#454555]/40 text-[#6B6B84]'}`}>
                                {isYes ? <Check className="w-3 h-3" /> : <span className="w-3 h-3 rounded-full bg-[#373745]" />}
                              </span>
                            )
                            : (
                              <span className="text-[#C5C5D6]">{value}</span>
                            )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#20202E] bg-[#0D0D14] p-6">
            <h2 className="text-lg font-bold text-white mb-4">{translate(lang, 'Quick Select', 'వేగవంతమైన ఎంపిక')}</h2>
            <p className="text-sm text-[#A3A3B5] mb-4">{translate(lang, 'Choose a package to view its detailed page with Telugu and English sections A–H.', 'ప్యాకేజీని ఎంచుకోండి, అది తెలుగు మరియు ఇంగ్లీష్ విభాగాలు A–H తో వివరణాత్మక పేజీని చూపిస్తుంది.')}</p>
            <div className="grid sm:grid-cols-3 gap-3">
              {details.map((detail) => (
                <button
                  key={detail.code}
                  type="button"
                  onClick={() => onSelectPackage?.(detail.code)}
                  className="flex flex-col items-start gap-2 rounded-xl border border-[#242433] bg-[#101018] p-4 hover:border-[#D4AF37]/50 transition-all"
                >
                  <div className="flex items-start justify-between w-full">
                    <h3 className="text-sm font-bold text-white">{detail.nameEn}</h3>
                    <span className="text-xs font-bold text-[#D4AF37]">{detail.priceEn.replace(/[^0-9]/g, '')}</span>
                  </div>
                  <p className="text-[10px] text-[#8E8EA2] leading-relaxed">{detail.shortDescEn}</p>
                  <div className="mt-3 w-full">
                    <button
                      type="button"
                      onClick={() => onSelectPackage?.(detail.code)}
                      className="w-full rounded border border-[#D4AF37]/40 bg-[#08080A]/60 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#08080A] transition-all"
                    >
                      {translate(lang, 'View Details', 'వివరాలు చూడండి')}
                    </button>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#20202E] bg-[#0D0D14] p-6">
            <h2 className="text-lg font-bold text-white mb-3">{translate(lang, 'Template Catalogue & Package Prices', 'టెంప్లేట్ కేటలాగ్ మరియు ప్యాకేజీ ధరలు')}</h2>
            <p className="text-sm text-[#A3A3B5] mb-4">
              {translate(
                lang,
                `${TOTAL_TEMPLATE_COUNT} industry templates: ${FREE_TEMPLATE_COUNT} free designs included with eligible packages and ${PREMIUM_TEMPLATE_COUNT} premium designs available as optional one-time additions. The three website packages above are the only packages shown; prices are one-time and exclude any tax calculated at checkout.`,
                `${TOTAL_TEMPLATE_COUNT} పరిశ్రమ టెంప్లేట్లు: అర్హత ఉన్న ప్యాకేజీలతో ${FREE_TEMPLATE_COUNT} ఉచిత డిజైన్లు మరియు ఐచ్ఛిక వన్-టైమ్ యాడ్-ఆన్లుగా ${PREMIUM_TEMPLATE_COUNT} ప్రీమియం డిజైన్లు. పైన చూపిన మూడు వెబ్‌సైట్ ప్యాకేజీలు మాత్రమే ఉన్నాయి; ధరలు వన్-టైమ్ మరియు చెక్అవుట్‌లో లెక్కించబడే పన్ను మినహా.`
              )}
            </p>
            <div className="grid sm:grid-cols-3 gap-3">
              {details.map((detail) => (
                <div key={detail.code} className="rounded-xl border border-[#242433] bg-[#101018] p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white">{detail.nameEn}</span>
                    <span className="text-xs font-bold text-[#D4AF37]">{detail.priceEn}</span>
                  </div>
                  <p className="text-xs text-[#8E8EA2]">{translate(lang, 'One-time website package', 'వన్-టైమ్ వెబ్‌సైట్ ప్యాకేజీ')}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export { PackageDetailPage } from './PackageDetailPage';
export { MiniPackageCard } from './PackageDetailPage';
