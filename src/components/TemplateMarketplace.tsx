import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  Filter,
  Search,
  Settings,
  Sparkles,
  X,
  Tag,
} from 'lucide-react';
import {
  BUSINESS_CATEGORIES,
  CONTACT_INFO,
  getI18n,
  type Lang,
} from '../data/content';
import { categoryForTemplate } from '../data/demoBuilder';
import { getDemoStorefront } from '../data/demo';
import { PackagePurchaseGuide } from './PackagePurchaseGuide';
import { DEMO_STORE_TEMPLATE_MAP } from '../lib/templateTransfer';
import { TEMPLATE_CLAIM_DISCLOSURE, TEMPLATES_DATA, type BusinessTemplate } from '../lib/templatesData';
import { getTemplateVisual, TEMPLATE_VISUAL_DISCLOSURE } from '../lib/templateVisuals';
import { apiFetch, getAuthAccessToken } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import {
  TEMPLATE_PURCHASE_DETAILS,
  TEMPLATE_PURCHASE_EXCLUSIONS,
  TEMPLATE_PURCHASE_INCLUSIONS,
  TEMPLATE_UPDATE_TERMS,
  type TemplatePriceView,
} from '../lib/templatePricing';
import { APPROVED_PACKAGE_CODES, TEMPLATE_PACKAGE_ASSIGNMENTS } from '../lib/templatePackageMapping';
import { catalogTemplateForFreePlan } from '../lib/freeTemplateCatalog';
import { formatInr } from '../lib/customerPricing';
import type { PlatformPlanRecord } from '../types/platform';

interface FreeTemplate {
  id: string;
  templateId: string;
  name: string;
  category: string;
  description: string;
  previewImageUrl: string;
  sections: string[];
  features: string[];
  included: boolean;
  active: boolean;
  priceInr: number;
}

interface PremiumTemplatePlan {
  code: string;
  templateId: string;
  name: string;
  priceInr: number;
  setupFeeInr: number;
  gstPercent: number;
  gstAmountInr: number;
  totalInr: number;
  currency: string;
  limits: {
    maxWebsites: number;
    maxCustomDomains: number;
    maxProducts: number;
    maxStaff: number;
    storageQuotaMb: number;
    monthlyAiCredits: number;
  };
  features: string[] | object;
  active: boolean;
}

interface TemplateMarketplaceProps {
  plans: PlatformPlanRecord[];
  lang?: Lang;
  onUseTemplate: (templateId: string) => void;
  onOpenStorefront: (slug: string) => void;
  onOpenCineBharat?: () => void;
  onOpenCineBharatDemo?: () => void;
  onCustomizeCineBharat?: () => void;
  onBuyCineBharat?: () => void;
  onNotify: (message: string) => void;
}

type SortMode = 'featured' | 'name';

// Only the three verified frontend-only demo fixtures may expose View Demo.
// Catalogue demo_slug values are legacy names and are not silently substituted.
const DEMO_BY_TEMPLATE = new Map<string, string>();
for (const [slug, templateId] of Object.entries(DEMO_STORE_TEMPLATE_MAP)) {
  if (getDemoStorefront(slug)) DEMO_BY_TEMPLATE.set(templateId, slug);
}

const templateThumbnail = (template: BusinessTemplate): string => getTemplateVisual(template.id).hero;

function getPackageName(templateId: string): string {
  const assignment = TEMPLATE_PACKAGE_ASSIGNMENTS.find((a) => a.templateId === templateId);
  if (!assignment) return '—';
  return APPROVED_PACKAGE_CODES[assignment.packageCode]?.name || '—';
}

function navigateToTemplateSales(templateId: string): void {
  window.history.pushState({}, '', `/template-sales/${templateId}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function templatePlanCode(templateId: string): string {
  const normalized = String(templateId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized ? `tpl-${normalized}` : '';
}

const FreeTemplateCard: React.FC<{
  template: FreeTemplate;
  isPlatformOwner?: boolean;
  onOpenStorefront: (slug: string) => void;
  onUseTemplate: (templateId: string) => void;
  onNotify: (message: string) => void;
}> = ({ template, isPlatformOwner = false, onOpenStorefront, onUseTemplate, onNotify }) => {
  const visual = getTemplateVisual(template.templateId);
  const demoSlug = DEMO_BY_TEMPLATE.get(template.templateId);
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-[#242433] bg-[#0D0D14] shadow-[0_16px_40px_rgba(0,0,0,0.25)]">
      <div className="relative h-48 overflow-hidden bg-[#151522]">
        <img
          src={templateThumbnail({ ...template, templateId: template.templateId } as unknown as BusinessTemplate)}
          alt={`${template.name} template preview`}
          width={640}
          height={360}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08080C] via-[#08080C]/45 to-[#08080C]/10" />
        <SampleBrowserChrome compact />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <div className="flex min-w-0 items-end gap-2">
            <img
              src={visual.logo}
              alt={`Sample logo for ${template.name}`}
              width={44}
              height={44}
              loading="lazy"
              decoding="async"
              className="h-9 w-9 shrink-0 rounded-lg border border-white/25 bg-black/45 object-cover"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-white">{visual.businessName}</span>
                <span className="rounded border border-[#D4AF37]/70 bg-[#08080C]/85 px-1.5 py-0.5 text-[8px] font-bold tracking-widest text-[#ECC86A]">
                  INCLUDED
                </span>
              </div>
              <p className="mt-0.5 truncate text-[9px] text-[#E8E8F2]">{visual.headline}</p>
              <span className="mt-1 inline-block rounded bg-black/65 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#E8E8F2]">
                Sample business · demo only
              </span>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-[#08080C]/85 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#F0F0F8]">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: template.category === 'wholesale' ? '#37474F' : '#D4AF37' }}
              aria-hidden="true"
            />
            {template.category}
          </span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h2 className="text-sm font-semibold text-white">{template.name}</h2>
          <p className="mt-1 text-[11px] uppercase tracking-wide text-[#D4AF37]">{template.category}</p>
          <p className="mt-1 text-[11px] font-medium text-[#E8E8F2]">{visual.headline}</p>
        </div>
        <p className="line-clamp-3 text-xs leading-relaxed text-[#A3A3B5]">{template.description}</p>
        <div className="flex flex-wrap gap-1.5">
          {template.sections.slice(0, 3).map((section) => (
            <span key={section} className="rounded border border-[#292938] bg-[#101018] px-2 py-1 text-[10px] text-[#C5C5D6]">
              {section}
            </span>
          ))}
        </div>
        <div className="mt-auto space-y-3 border-t border-[#20202E] pt-3">
          <div className="rounded-lg border border-[#242433] bg-[#101018] p-3">
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <span className="text-[10px] uppercase tracking-widest text-[#8E8EA2]">
                {isPlatformOwner ? 'Owner Access' : 'Included with Package'}
              </span>
              <span className="text-xs font-bold text-emerald-300">
                {isPlatformOwner ? 'Platform Owner Full Unlock' : 'Free'}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <span className="text-[10px] uppercase tracking-widest text-[#8E8EA2]">
                Price
              </span>
              <span className="text-sm font-bold text-emerald-300">₹0</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              disabled={!demoSlug}
              onClick={() => {
                if (!demoSlug) {
                  onNotify('No live demo is available for this template yet. You can still view full details.');
                  return;
                }
                onOpenStorefront(demoSlug);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#2B2B3C] bg-[#101018] px-2 py-2 text-[11px] font-semibold text-[#C5C5D6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Eye className="w-3.5 h-3.5" />
              {demoSlug ? 'View Demo' : 'No live demo yet'}
            </button>
            <button
              type="button"
              onClick={() => {
                onUseTemplate(template.templateId);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-500 px-2 py-2 text-[11px] font-bold text-[#08080A] hover:brightness-110"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              {isPlatformOwner ? 'Use Free' : 'Use Template'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

interface PremiumTemplateCardProps {
  template: {
    id: string;
    templateId: string;
    name: string;
    category: string;
    description: string;
    features: string[] | object;
    accent_color: string;
    preview_bg: string;
    demo_slug: string;
    priceInr: number;
    setupFeeInr: number;
    gstPercent: number;
    gstAmountInr: number;
    totalInr: number;
  };
  ownedTemplatePlanCodes: Set<string>;
  isPlatformOwner?: boolean;
  onOpenStorefront: (slug: string) => void;
  onUseTemplate: (templateId: string) => void;
  onNotify: (message: string) => void;
  setDetailTemplateId: (id: string | null) => void;
  setPurchaseTemplateId: (id: string | null) => void;
}

const PremiumTemplateCard: React.FC<PremiumTemplateCardProps> = ({
  template,
  ownedTemplatePlanCodes,
  isPlatformOwner = false,
  onOpenStorefront,
  onUseTemplate,
  onNotify,
  setDetailTemplateId,
  setPurchaseTemplateId,
}) => {
  const visual = getTemplateVisual(template.templateId);
  const demoSlug = DEMO_BY_TEMPLATE.get(template.templateId);
  const planCode = template.id;
  const isCustomerPurchased = !isPlatformOwner && ownedTemplatePlanCodes.has(planCode);
  const packageName = getPackageName(template.templateId);
  // Prices and tax come exclusively from the server pricing response. The UI
  // never invents a GST rate or a final payable total.
  const gstPercent = Number.isFinite(template.gstPercent) ? template.gstPercent : 0;
  const totalInr = Number.isFinite(template.totalInr)
    ? template.totalInr
    : template.priceInr + (Number.isFinite(template.gstAmountInr) ? template.gstAmountInr : 0);

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-[#242433] bg-[#0D0D14] shadow-[0_16px_40px_rgba(0,0,0,0.25)]">
      <div className="relative h-48 overflow-hidden bg-[#151522]">
        <img
          src={templateThumbnail({ ...template, templateId: template.templateId } as unknown as BusinessTemplate)}
          alt={`${template.name} template preview`}
          width={640}
          height={360}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08080C] via-[#08080C]/45 to-[#08080C]/10" />
        <SampleBrowserChrome compact />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <div className="flex min-w-0 items-end gap-2">
            <img
              src={visual.logo}
              alt={`Sample logo for ${template.name}`}
              width={44}
              height={44}
              loading="lazy"
              decoding="async"
              className="h-9 w-9 shrink-0 rounded-lg border border-white/25 bg-black/45 object-cover"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-white">{visual.businessName}</span>
                <span className="rounded border border-[#D4AF37]/70 bg-[#08080C]/85 px-1.5 py-0.5 text-[8px] font-bold tracking-widest text-[#ECC86A]">
                  PREMIUM
                </span>
              </div>
              <p className="mt-0.5 truncate text-[9px] text-[#E8E8F2]">{visual.headline}</p>
              <span className="mt-1 inline-block rounded bg-black/65 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#E8E8F2]">
                Sample business · demo only
              </span>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-[#08080C]/85 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#F0F0F8]">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: template.accent_color || '#D4AF37' }}
              aria-hidden="true"
            />
            {template.category}
          </span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h2 className="text-sm font-semibold text-white">{template.name}</h2>
          <p className="mt-1 text-[11px] uppercase tracking-wide text-[#D4AF37]">{template.category}</p>
          <p className="mt-1 text-[11px] font-medium text-[#E8E8F2]">{visual.headline}</p>
        </div>
        <p className="line-clamp-3 text-xs leading-relaxed text-[#A3A3B5]">{template.description}</p>
        <div className="flex flex-wrap gap-1.5">
          {(Array.isArray(template.features) ? template.features.slice(0, 3) : []).map((feature) => (
            <span key={feature} className="rounded border border-[#292938] bg-[#101018] px-2 py-1 text-[10px] text-[#C5C5D6]">
              {feature}
            </span>
          ))}
        </div>
        <div className="mt-auto space-y-3 border-t border-[#20202E] pt-3">
          <div className="rounded-lg border border-[#242433] bg-[#101018] p-3">
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <span className="text-[10px] uppercase tracking-widest text-[#8E8EA2]">
                Package
              </span>
              <span className="text-xs font-bold text-white">{packageName}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <span className="text-[10px] uppercase tracking-widest text-[#8E8EA2]">
                {isPlatformOwner ? 'Owner Access' : 'Price (one-time)'}
              </span>
              <span className="text-sm font-bold text-[#D4AF37]">
                {isPlatformOwner ? '₹0 (Free)' : formatInr(template.priceInr)}
              </span>
              <span className="text-[9px] text-[#8E8EA2] ml-1">
                {isPlatformOwner
                  ? 'Platform Owner Full Unlock'
                  : gstPercent > 0
                    ? `+ GST ${gstPercent}%`
                    : 'GST not applicable'}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 text-[9px] text-[#8E8EA2]">
              <span>Total payable</span>
              <span className="text-[#C5C5D6]">{isPlatformOwner ? '₹0 (Complimentary)' : formatInr(totalInr)}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              disabled={!demoSlug}
              onClick={() => {
                if (!demoSlug) {
                  onNotify('No live demo is available for this template yet. You can still view full details.');
                  return;
                }
                onOpenStorefront(demoSlug);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#2B2B3C] bg-[#101018] px-2 py-2 text-[11px] font-semibold text-[#C5C5D6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Eye className="w-3.5 h-3.5" />
              {demoSlug ? 'View Demo' : 'No live demo yet'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (isPlatformOwner) {
                  onUseTemplate(template.templateId);
                  return;
                }
                if (isCustomerPurchased) {
                  onUseTemplate(template.templateId);
                  return;
                }
                navigateToTemplateSales(template.templateId);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#D4AF37] px-2 py-2 text-[11px] font-bold text-[#08080A] hover:brightness-110"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              {isPlatformOwner ? 'Use Free' : isCustomerPurchased ? 'Open Owned' : 'Buy Now'}
            </button>
          </div>
          <button
            type="button"
            data-testid="template-detail-open"
            onClick={() => {
              if (isCustomerPurchased) {
                onNotify('You already own this template. It is available in your dashboard.');
                return;
              }
              setDetailTemplateId(template.templateId);
              setPurchaseTemplateId(template.templateId);
            }}
            className={`w-full text-center text-[11px] ${
              isCustomerPurchased
                ? 'text-[#8E8EA2] cursor-not-allowed opacity-60'
                : 'text-[#B8B8C8] hover:text-[#ECC86A] hover:underline'
            } mt-2`}
            disabled={isCustomerPurchased}
          >
            {isCustomerPurchased ? 'Already Owned' : 'See features & terms'}
          </button>
        </div>
      </div>
    </article>
  );
};

export const TemplateMarketplace: React.FC<TemplateMarketplaceProps> = ({
  plans,
  lang = 'en',
  onUseTemplate,
  onOpenStorefront,
  onOpenCineBharat,
  onOpenCineBharatDemo,
  onCustomizeCineBharat,
  onBuyCineBharat,
  onNotify,
}) => {
  const t = getI18n(lang);
  const { isPlatformOwner } = useAuth();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState<SortMode>('featured');
  const [demoOnly, setDemoOnly] = useState(false);
  const [detailTemplateId, setDetailTemplateId] = useState<string | null>(null);
  const [purchaseTemplateId, setPurchaseTemplateId] = useState<string | null>(null);
  const [preferredTemplateId, setPreferredTemplateId] = useState<string | null>(null);
  const [ownedTemplatePlanCodes, setOwnedTemplatePlanCodes] = useState<Set<string>>(new Set());
  const [ownedTemplatesLoaded, setOwnedTemplatesLoaded] = useState(false);
  const [freeTemplates, setFreeTemplates] = useState<FreeTemplate[]>([]);
  const [premiumTemplates, setPremiumTemplates] = useState<PremiumTemplatePlan[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [templatesError, setTemplatesError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // Restore homepage category/template intent stored in sessionStorage.
    try {
      const storedCategory = sessionStorage.getItem('vv_marketplace_category');
      if (storedCategory && storedCategory !== 'all') {
        setCategory(storedCategory);
      }
      const storedTemplate = sessionStorage.getItem('vv_marketplace_template');
      if (storedTemplate) {
        setDetailTemplateId(storedTemplate);
      }
      sessionStorage.removeItem('vv_marketplace_category');
      sessionStorage.removeItem('vv_marketplace_template');
    } catch {}
    // Only signed-in customers can own template purchases. Skip the call for
    // anonymous visitors so the public marketplace does not emit a 401.
    getAuthAccessToken()
      .then((token) => {
        if (!active || !token) {
          if (active) setOwnedTemplatesLoaded(true);
          return;
        }
        return apiFetch<{ ok: boolean; ownedPlanCodes: string[]; count: number }>(
          '/api/customer/template-purchases',
          { method: 'GET' }
        )
          .then((data) => {
            if (!active || !data.ok) return;
            setOwnedTemplatePlanCodes(new Set(data.ownedPlanCodes || []));
            setOwnedTemplatesLoaded(true);
          })
          .catch(() => {
            setOwnedTemplatesLoaded(true);
          });
      })
      .catch(() => {
        setOwnedTemplatesLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch free and premium templates from APIs
  useEffect(() => {
    let active = true;
    setTemplatesLoading(true);
    setTemplatesError(null);
    
    Promise.all([
      apiFetch<{ templates: FreeTemplate[] }>('/api/platform/pricing/templates', { method: 'GET' }),
      apiFetch<{ packages: PremiumTemplatePlan[] }>('/api/platform/pricing/packages', { method: 'GET' }),
    ])
      .then(([freeRes, premiumRes]) => {
        if (!active) return;
        if (freeRes?.templates) {
          // Transform free templates to include templateId and features
          const transformedFree = freeRes.templates
            .filter(t => t.active)
            .map(t => ({
              ...t,
              templateId: t.id,
              features: t.sections || [], // Use sections as features for search
            }));
          setFreeTemplates(transformedFree);
        }
        if (premiumRes?.packages) {
          // Filter for template plans only (codes starting with tpl-)
          const templatePlans = premiumRes.packages.filter(p => 
            p.code.startsWith('tpl-') && p.active && p.code !== 'tpl-premium-portfolio-37'
          );
          setPremiumTemplates(templatePlans);
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error('[TemplateMarketplace] fetch failed:', err?.message || err);
        setTemplatesError('Failed to load templates. Please try again.');
      })
      .finally(() => {
        if (active) setTemplatesLoading(false);
      });
    return () => { active = false; };
  }, []);

  // Deduplicate authoritative catalogue records (49 templates: 13 Free + 36 Premium).
  // Legacy D1 website_templates rows map via FREE_TEMPLATE_CATALOG_MAP onto
  // slugs already sold under tpl-* Premium plans; skip those overlapping
  // legacy aliases so no template appears duplicated across Free and Premium.
  const allTemplates = useMemo(() => {
    const catalogIndex = new Map(TEMPLATES_DATA.map((item, idx) => [item.id, idx]));
    const seenPremium = new Set<string>();
    const premium = premiumTemplates
      .map((p) => {
        const templateId = p.code.replace(/^tpl-/, '');
        const templateData = TEMPLATES_DATA.find((t) => t.id === templateId);
        return {
          ...p,
          id: p.code,
          templateId,
          type: 'premium' as const,
          name: templateData?.name || p.name,
          category: templateData?.category || 'Premium Template',
          description: templateData?.description || '',
          features: Array.isArray(p.features) ? p.features : [],
          accent_color: templateData?.accent_color || '#D4AF37',
          preview_bg: templateData?.preview_bg || 'from-amber-950/70 to-stone-950/40',
          demo_slug: templateData?.demo_slug || '',
        };
      })
      .filter((item) => {
        if (seenPremium.has(item.templateId)) return false;
        seenPremium.add(item.templateId);
        return true;
      })
      .sort((a, b) => {
        const ia = catalogIndex.get(a.templateId) ?? Number.MAX_SAFE_INTEGER;
        const ib = catalogIndex.get(b.templateId) ?? Number.MAX_SAFE_INTEGER;
        return ia - ib;
      });

    const premiumSlugs = new Set(premium.map((p) => p.templateId));
    const catalogExtras = TEMPLATES_DATA
      .filter((item) => !premiumSlugs.has(item.id))
      .map((item) => ({
        id: `catalog-${item.id}`,
        templateId: item.id,
        name: item.name,
        category: item.category,
        description: item.description,
        previewImageUrl: item.preview_bg,
        sections: item.features || [],
        features: item.features || [],
        included: true,
        active: true,
        priceInr: 0,
        type: 'free' as const,
      }));

    const coveredSlugs = new Set<string>([
      ...premiumSlugs,
      ...catalogExtras.map((t) => t.templateId),
    ]);

    const distinctApiFree = freeTemplates
      .map((t) => {
        const mapped = catalogTemplateForFreePlan(t.id);
        return { ...t, templateId: mapped || t.templateId, type: 'free' as const };
      })
      .filter((t) => {
        if (coveredSlugs.has(t.templateId)) return false;
        coveredSlugs.add(t.templateId);
        return true;
      });

    return [...catalogExtras, ...distinctApiFree, ...premium];
  }, [freeTemplates, premiumTemplates]);

  const filteredTemplates = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = allTemplates.filter((template) => {
      const broadCategory = categoryForTemplate(template.templateId || template.id);
      if (category !== 'all' && broadCategory !== category) return false;
      if (demoOnly && !DEMO_BY_TEMPLATE.has(template.templateId || '')) return false;
      if (!needle) return true;
      return (
        template.name.toLowerCase().includes(needle) ||
        template.category.toLowerCase().includes(needle) ||
        template.description.toLowerCase().includes(needle) ||
        (template.features || []).some((feature: string) => feature.toLowerCase().includes(needle))
      );
    });
    const sorted = [...rows].sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      // Keep free templates first, then premium by featured order
      if (a.type !== b.type) return a.type === 'free' ? -1 : 1;
      return allTemplates.indexOf(a) - allTemplates.indexOf(b);
    });
    return sorted;
  }, [query, category, sort, demoOnly, allTemplates]);

  const detailTemplate = detailTemplateId
    ? TEMPLATES_DATA.find((template) => template.id === detailTemplateId) || null
    : null;
  const detailVisual = detailTemplate ? getTemplateVisual(detailTemplate.id) : null;
  // Match the detail state against the template slug. Premium cards carry the
  // plan code in `id` (tpl-*) and the catalogue slug in `templateId`, so prefer
  // the premium entry before falling back to any catalogue entry.
  const detailIndex = detailTemplateId
    ? (() => {
        const premiumIndex = filteredTemplates.findIndex(
          (template) => template.type === 'premium' && template.templateId === detailTemplateId
        );
        if (premiumIndex >= 0) return premiumIndex;
        return filteredTemplates.findIndex((template) => (template.templateId || template.id) === detailTemplateId);
      })()
    : -1;
  const stepDetail = (step: number) => {
    if (detailIndex < 0) return;
    const nextTemplate = filteredTemplates[detailIndex + step];
    if (nextTemplate) setDetailTemplateId(nextTemplate.templateId || nextTemplate.id);
  };
  const purchaseTemplate = purchaseTemplateId
    ? TEMPLATES_DATA.find((template) => template.id === purchaseTemplateId) || null
    : null;

  const handleUseTemplate = (template: BusinessTemplate) => {
    onUseTemplate(template.id);
  };

  return (
    <main className="min-h-screen bg-[#08080C] text-white">
      <section className="border-b border-[#1D1D26] bg-[radial-gradient(circle_at_top_left,rgba(212,175,55,0.12),transparent_45%)]">
        <div className="max-w-7xl mx-auto px-4 py-12 sm:px-6 md:py-16">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <p className="text-xs font-medium tracking-wider text-[#D4AF37] mb-2">
                A · Website Templates · Template Marketplace · {allTemplates.filter(t => t.type === 'free').length} free + {allTemplates.filter(t => t.type === 'premium').length} premium industry templates
              </p>
              <h1 className="font-luxury text-3xl md:text-4xl font-bold text-white">
                {t.customerTemplateChoiceTitle}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#A9A9BC]">
                {t.customerTemplateChoiceSubtitle} A Website Template is a ready-made design you can
                edit with your own brand. It is not a complete package, hosting plan or payment
                gateway by itself.
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-[#8E8EA2]">
                Free templates are included with selected packages. Premium templates are one-time
                purchases at ₹2,999 / ₹7,999 / ₹14,999. Portfolio template requires Owner activation.
              </p>
            </div>
            <div className="rounded-xl border border-[#D4AF37]/30 bg-[#101017] px-5 py-4 text-xs text-[#B8B8C8]">
              <div className="flex items-center gap-2 text-[#ECC86A] font-semibold">
                <Sparkles className="w-4 h-4" />
                Preview-safe purchase guidance
              </div>
              <p className="mt-2 max-w-xs leading-relaxed">
                No template price is written, activated or charged from this page. Razorpay is the
                only intended platform gateway; success is shown only after server verification.
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-3 md:grid-cols-[1fr_220px_auto]">
            <label className="relative block">
              <span className="sr-only">Search templates</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 w-4 h-4 -translate-y-1/2 text-[#8E8EA2]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by industry, feature or template name"
                className="w-full rounded-lg border border-[#2A2A38] bg-[#0D0D14] py-3 pl-10 pr-3 text-sm text-white placeholder-[#77778B] focus:border-[#D4AF37] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="sr-only">Sort templates</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortMode)}
                className="w-full rounded-lg border border-[#2A2A38] bg-[#0D0D14] px-3 py-3 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="featured">Featured order</option>
                <option value="name">Name A–Z</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => setDemoOnly((value) => !value)}
              aria-pressed={demoOnly}
              className={`inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-semibold transition-colors ${
                demoOnly
                  ? 'border-[#D4AF37] bg-[#D4AF37] text-[#08080A]'
                  : 'border-[#2A2A38] bg-[#0D0D14] text-[#B8B8C8] hover:text-white'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Demo available only
            </button>
          </div>

           <div className="mt-4 flex flex-wrap gap-2" aria-label="Template categories">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`rounded-full border px-3 py-1.5 text-[11px] ${
                category === 'all'
                  ? 'border-[#D4AF37] bg-[#D4AF37] text-[#08080A] font-semibold'
                  : 'border-[#2A2A38] bg-[#101018] text-[#B8B8C8] hover:text-white'
              }`}
            >
              All ({allTemplates.length})
            </button>
            {BUSINESS_CATEGORIES.map((item) => {
              const count = allTemplates.filter((template) => categoryForTemplate(template.templateId || template.id) === item.id).length;
              if (count === 0) return null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] ${
                    category === item.id
                      ? 'border-[#D4AF37] bg-[#D4AF37] text-[#08080A] font-semibold'
                      : 'border-[#2A2A38] bg-[#101018] text-[#B8B8C8] hover:text-white'
                  }`}
                >
                  {item.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-10 sm:px-6">
        <div className="mb-4 rounded-lg border border-amber-500/25 bg-amber-950/10 px-4 py-3 text-[11px] leading-relaxed text-[#D8C99A]">
          <strong className="text-[#ECC86A]">Design scope:</strong> {TEMPLATE_CLAIM_DISCLOSURE}
        </div>
        <div className="mb-5">
          <PhotoAttribution />
        </div>

        {/* Standalone Flagship Portal Product — CineBharat (₹8,999 One-Time) — Approved template-price exception */}
        <div className="mb-8 rounded-2xl border border-[#D4AF37]/45 bg-gradient-to-br from-[#161013] via-[#101018] to-[#0D0D14] p-6 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[11px] font-semibold text-[#F5E2AC]">
                <Sparkles className="w-3.5 h-3.5" /> Standalone Flagship Cinema & Entertainment Portal
              </span>
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-white">
                CineBharat – Premium Movie & Entertainment Portal
              </h2>
              <p className="text-xs sm:text-sm text-[#B8B8C8] leading-relaxed">
                Complete Movie Database, 0–10 Reviews & Moderation, Source-Cited Box Office Tracker, Verified OTT Calendar,
                8-Category News CMS, 9 Regional Languages, 10-Step Guided Wizard & 7-Role Admin RBAC.
              </p>
              <div className="mt-3 rounded-lg border border-[#242433] bg-[#101018] p-3">
                <div className="flex justify-between gap-3 text-[11px]">
                  <dt className="text-[#8E8EA2]">Template price</dt>
                  <dd className="text-right font-bold text-[#ECC86A]">₹8,999</dd>
                </div>
                <div className="flex justify-between gap-3 text-[10px] text-[#8E8EA2]">
                  <dt>Applicable GST</dt>
                  <dd className="text-right">Calculated from platform tax settings at checkout</dd>
                </div>
                <div className="mt-2 text-[10px] text-[#858599]">
                  Standalone template purchase — does not include a website package, domain, hosting or ongoing maintenance.
                  Those are separate unless included in an approved package.
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
              <div className="text-left lg:text-right">
                <div className="text-2xl font-bold text-[#F5E2AC]">
                  {isPlatformOwner ? '₹0 · Free (Platform Owner)' : '₹8,999 One-Time'}
                </div>
                <div className="text-[11px] text-[#9E9EB5]">
                  {isPlatformOwner
                    ? 'Full Platform Owner Unlock · Zero Purchase Required'
                    : 'Standalone Portal SKU · Owner-managed approval'}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenCineBharatDemo?.()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D4AF37]/50 text-xs font-semibold text-[#F5E2AC] hover:bg-[#1E1A12]"
                >
                  <Eye className="w-3.5 h-3.5" /> View Live Demo
                </button>
                <button
                  type="button"
                  onClick={() => onCustomizeCineBharat?.()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D4AF37]/50 text-xs font-semibold text-[#D4AF37] hover:bg-[#161410]"
                >
                  <Settings className="w-3.5 h-3.5" /> Customize Template
                </button>
                {isPlatformOwner ? (
                  <button
                    type="button"
                    onClick={() => onCustomizeCineBharat?.()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#08080A] text-xs font-bold hover:brightness-110"
                  >
                    Launch Free (Owner) <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onBuyCineBharat?.()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#08080A] text-xs font-bold hover:brightness-110"
                  >
                    Buy This Template <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {templatesError && (
          <div role="alert" className="mb-5 rounded-xl border border-rose-500/35 bg-rose-950/20 px-4 py-3 text-xs text-rose-200">
            {templatesError}
          </div>
        )}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8E8EA2]">
          <span>
            Showing {filteredTemplates.length} of {allTemplates.length} templates (
            {filteredTemplates.filter((t) => t.type === 'free').length} free,{' '}
            {filteredTemplates.filter((t) => t.type === 'premium').length} premium)
          </span>
          <span>Demo availability is shown per template</span>
        </div>

        {templatesLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <article key={i} className="flex flex-col overflow-hidden rounded-xl border border-[#242433] bg-[#0D0D14] animate-pulse">
                <div className="h-48 bg-[#151522]" />
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="h-4 bg-[#1A1A28] rounded w-3/4" />
                  <div className="h-3 bg-[#1A1A28] rounded w-1/2" />
                  <div className="h-3 bg-[#1A1A28] rounded w-1/2" />
                  <div className="h-3 bg-[#1A1A28] rounded w-1/2" />
                  <div className="mt-auto space-y-3 border-t border-[#20202E] pt-3">
                    <div className="h-24 bg-[#1A1A28] rounded" />
                    <div className="grid grid-cols-2 gap-2">
                      <div className="h-10 bg-[#1A1A28] rounded" />
                      <div className="h-10 bg-[#1A1A28] rounded" />
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="rounded-xl border border-[#282838] bg-[#0D0D14] p-8 text-center text-sm text-[#B8B8C8]">
            No templates match those filters. Clear the search or choose another category.
          </div>
        ) : (
          <>
            {/* Free Templates Section */}
            {filteredTemplates.some(t => t.type === 'free') && (
              <section className="mb-10">
                <h2 className="flex items-center gap-2 text-lg font-semibold text-white mb-6">
                  <Tag className="w-5 h-5 text-[#D4AF37]" />
                  Free Templates (Included with Packages)
                  <span className="text-sm font-normal text-[#8E8EA2]">({filteredTemplates.filter(t => t.type === 'free').length})</span>
                </h2>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredTemplates.filter(t => t.type === 'free').map((template) => (
                    <FreeTemplateCard
                      key={template.id}
                      template={template}
                      isPlatformOwner={isPlatformOwner}
                      onOpenStorefront={onOpenStorefront}
                      onUseTemplate={onUseTemplate}
                      onNotify={onNotify}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Premium Templates Section */}
            {filteredTemplates.some(t => t.type === 'premium') && (
              <section>
                <h2 className="flex items-center gap-2 text-lg font-semibold text-white mb-6">
                  <Sparkles className="w-5 h-5 text-[#D4AF37]" />
                  Premium Templates (One-Time Purchase)
                  <span className="text-sm font-normal text-[#8E8EA2]">({filteredTemplates.filter(t => t.type === 'premium').length})</span>
                </h2>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredTemplates.filter(t => t.type === 'premium').map((template) => (
                    <PremiumTemplateCard
                      key={template.id}
                      template={template}
                      ownedTemplatePlanCodes={ownedTemplatePlanCodes}
                      isPlatformOwner={isPlatformOwner}
                      onOpenStorefront={onOpenStorefront}
                      onUseTemplate={onUseTemplate}
                      onNotify={onNotify}
                      setDetailTemplateId={setDetailTemplateId}
                      setPurchaseTemplateId={setPurchaseTemplateId}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </section>

      <PackagePurchaseGuide
        plans={plans}
        lang={lang}
        preferredTemplateId={preferredTemplateId}
        onUseTemplate={(templateId) => handleUseTemplate(TEMPLATES_DATA.find((item) => item.id === templateId) || TEMPLATES_DATA[0])}
        onNotify={onNotify}
      />

      {detailTemplate && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 px-4 py-8"
          role="dialog"
          aria-modal="true"
          aria-label={`${detailTemplate.name} template details`}
          data-template-id={detailTemplate.id}
        >
          <div className="max-h-full w-full max-w-3xl overflow-auto rounded-2xl border border-[#2A2A38] bg-[#0D0D14] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-[#D4AF37]">{detailTemplate.category}</p>
                <h2 className="mt-1 font-luxury text-2xl font-bold text-white">{detailTemplate.name}</h2>
                <p className="mt-2 text-xs text-[#A3A3B5]">{detailTemplate.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTemplateId(null)}
                aria-label="Close template details"
                className="rounded-md border border-[#2A2A38] p-2 text-[#B8B8C8] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#242433] bg-[#101018] px-3 py-2">
              <button
                type="button"
                onClick={() => stepDetail(-1)}
                disabled={detailIndex <= 0}
                aria-label="Previous template sample"
                data-testid="detail-prev"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2B2B3C] px-2.5 py-1.5 text-[11px] font-semibold text-[#D8D8E6] transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5 rotate-180" />
                <span className="hidden sm:inline">Previous sample</span>
                <span className="sm:hidden">Prev</span>
              </button>
              <span className="text-center text-[11px] text-[#A9A9BC]">
                {detailIndex >= 0 ? `Sample ${detailIndex + 1} of ${filteredTemplates.length}` : 'Outside current filters'} · {detailTemplate.name}
              </span>
              <button
                type="button"
                onClick={() => stepDetail(1)}
                disabled={detailIndex < 0 || detailIndex >= filteredTemplates.length - 1}
                aria-label="Next template sample"
                data-testid="detail-next"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2B2B3C] px-2.5 py-1.5 text-[11px] font-semibold text-[#D8D8E6] transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="hidden sm:inline">Next sample</span>
                <span className="sm:hidden">Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {detailVisual && (
              <SampleWebsitePreview
                key={detailTemplate.id}
                templateId={detailTemplate.id}
                templateName={detailTemplate.name}
                onNotify={onNotify}
              />
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <DetailCard title="Demo availability">
                <p className="text-sm font-semibold text-white">
                  {DEMO_BY_TEMPLATE.has(detailTemplate.id) ? 'Live demo available' : 'No live demo yet'}
                </p>
                <p className="mt-1 text-[10px] text-[#8E8EA2]">
                  Preview the design before requesting activation.
                </p>
              </DetailCard>
              <DetailCard title="Template features">
                <p className="text-xs text-[#C5C5D6]">{detailTemplate.features.length} listed capabilities</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {detailTemplate.features.slice(0, 4).map((feature) => (
                    <span key={feature} className="rounded bg-[#171725] px-1.5 py-1 text-[9px] text-[#B8B8C8]">
                      {feature}
                    </span>
                  ))}
                </div>
              </DetailCard>
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <DetailList title="Included" items={TEMPLATE_PURCHASE_INCLUSIONS} icon={<Check className="w-3.5 h-3.5 text-emerald-300" />} />
              <DetailList title="Not included / separately charged" items={TEMPLATE_PURCHASE_EXCLUSIONS} icon={<AlertCircle className="w-3.5 h-3.5 text-amber-300" />} />
              <DetailList title="Updates & support" items={TEMPLATE_UPDATE_TERMS} icon={<Sparkles className="w-3.5 h-3.5 text-[#ECC86A]" />} />
              <DetailCard title="Delivery details">
                <ul className="space-y-2">
                  {TEMPLATE_PURCHASE_DETAILS.map((row) => (
                    <li key={row.label} className="text-[11px] leading-relaxed text-[#A3A3B5]">
                      <strong className="text-white">{row.label}:</strong> {row.value}
                    </li>
                  ))}
                </ul>
              </DetailCard>
            </div>

            <div className="mt-6 flex flex-col gap-2 border-t border-[#20202E] pt-4 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  navigateToTemplateSales(detailTemplate.id);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#08080A] hover:brightness-110"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                Go to Sales Page
              </button>
              <button
                type="button"
                onClick={() => {
                  const demoSlug = DEMO_BY_TEMPLATE.get(detailTemplate.id);
                  if (demoSlug) onOpenStorefront(demoSlug);
                  else onNotify('No live demo is available for this template yet.');
                }}
                disabled={!DEMO_BY_TEMPLATE.has(detailTemplate.id)}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-[#2B2B3C] px-4 py-2.5 text-xs text-[#C5C5D6] disabled:opacity-50"
              >
                <Eye className="w-3.5 h-3.5" />
                {DEMO_BY_TEMPLATE.has(detailTemplate.id) ? 'Open Safe Demo' : 'No live demo yet'}
              </button>
              {isPlatformOwner ? (
                <button
                  type="button"
                  onClick={() => {
                    setDetailTemplateId(null);
                    onUseTemplate(detailTemplate.id);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  Use & Customize Free (Owner)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const planCode = templatePlanCode(detailTemplate.id);
                    if (ownedTemplatePlanCodes.has(planCode)) {
                      onNotify('You already own this template. It is available in your dashboard.');
                      setDetailTemplateId(null);
                      return;
                    }
                    setPreferredTemplateId(detailTemplate.id);
                    setDetailTemplateId(null);
                    document.getElementById('complete-packages')?.scrollIntoView({ behavior: 'smooth' });
                    onNotify('Activation request prepared. No purchase, price or charge was created.');
                  }}
                  className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-bold ${
                    ownedTemplatePlanCodes.has(templatePlanCode(detailTemplate.id))
                      ? 'border border-[#2B2B3C] bg-[#101018] text-[#8E8EA2] cursor-not-allowed opacity-60'
                      : 'border border-[#2B2B3C] bg-[#101018] text-[#C5C5D6]'
                  }`}
                >
                  {ownedTemplatePlanCodes.has(templatePlanCode(detailTemplate.id)) ? (
                    'Already Owned'
                  ) : (
                    'Request Activation / Owner Review'
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {purchaseTemplate && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 px-4 py-8"
          role="dialog"
          aria-modal="true"
          aria-label={`${purchaseTemplate.name} purchase summary`}
        >
          <div className="max-h-full w-full max-w-3xl overflow-auto rounded-2xl border border-[#2A2A38] bg-[#0D0D14] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-[#D4AF37]">Template summary</p>
                <h2 className="mt-1 font-luxury text-2xl font-bold text-white">{purchaseTemplate.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setPurchaseTemplateId(null)}
                aria-label="Close purchase summary"
                className="rounded-md border border-[#2A2A38] p-2 text-[#B8B8C8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <DetailList
                title="Included with template-only purchase"
                items={TEMPLATE_PURCHASE_INCLUSIONS}
                icon={<Check className="h-3.5 w-3.5 text-emerald-300" />}
              />
              <DetailList
                title="Not included unless separately purchased"
                items={TEMPLATE_PURCHASE_EXCLUSIONS}
                icon={<AlertCircle className="h-3.5 w-3.5 text-amber-300" />}
              />
            </div>
            <div className="mt-4">
              <DetailList
                title="Updates, support and delivery terms"
                items={[...TEMPLATE_UPDATE_TERMS, ...TEMPLATE_PURCHASE_DETAILS.map((row) => `${row.label}: ${row.value}`)]}
                icon={<Sparkles className="h-3.5 w-3.5 text-[#ECC86A]" />}
              />
            </div>

            <div className="mt-6 flex flex-col gap-2 border-t border-[#20202E] pt-4 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  navigateToTemplateSales(purchaseTemplate.id);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#08080A] hover:brightness-110"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                Go to Sales Page & Buy
              </button>
              <button
                type="button"
                onClick={() => {
                  setPurchaseTemplateId(null);
                  handleUseTemplate(purchaseTemplate);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-[#2B2B3C] px-4 py-2.5 text-xs font-bold text-[#C5C5D6]"
              >
                Preview Design in Builder
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreferredTemplateId(purchaseTemplate.id);
                  setPurchaseTemplateId(null);
                  document.getElementById('complete-packages')?.scrollIntoView({ behavior: 'smooth' });
                  onNotify('Activation request prepared. No purchase, price or charge was created.');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-[#2B2B3C] px-4 py-2.5 text-xs text-[#C5C5D6]"
              >
                Request Activation / Owner Review
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

const DetailCard: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="rounded-lg border border-[#242433] bg-[#101018] p-4">
    <h3 className="mb-2 text-xs font-semibold text-white">{title}</h3>
    {children}
  </div>
);

const DetailList: React.FC<{ title: string; items: readonly string[]; icon: React.ReactNode }> = ({
  title,
  items,
  icon,
}) => (
  <DetailCard title={title}>
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-2 text-[11px] leading-relaxed text-[#A3A3B5]">
          <span className="mt-0.5 shrink-0">{icon}</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  </DetailCard>
);

const SampleBrowserChrome: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div
    className={`pointer-events-none absolute inset-x-0 top-0 z-10 border-b border-white/10 bg-[#08080C]/70 backdrop-blur-[2px] ${
      compact ? 'px-2.5 py-1.5' : 'px-3 py-2 sm:px-4'
    }`}
    aria-hidden="true"
  >
    <div className="flex items-center gap-1.5">
      <span className="flex items-center gap-1">
        <span className={`rounded-full bg-[#F07B72] ${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'}`} />
        <span className={`rounded-full bg-[#F0C674] ${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'}`} />
        <span className={`rounded-full bg-[#74D99C] ${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'}`} />
      </span>
      <span
        className={`truncate rounded bg-white/10 text-[#E8E8F2] ${
          compact ? 'px-2 py-0.5 text-[8px]' : 'px-2.5 py-1 text-[9px]'
        }`}
      >
        sample-site.example
      </span>
      <span className={`ml-auto text-[#B8B8C8] ${compact ? 'text-[8px]' : 'text-[9px]'}`}>Sample site</span>
    </div>
    <div className={`flex items-center gap-2 text-[#E8E8F2] ${compact ? 'mt-1 text-[9px]' : 'mt-1.5 text-[10px]'}`}>
      <span className="font-semibold text-white">Home</span>
      <span>Categories</span>
      <span>About</span>
      <span>Contact</span>
      <span
        className={`ml-auto inline-flex items-center gap-1 rounded-full bg-[#D4AF37] font-bold text-[#08080A] ${
          compact ? 'px-2 py-0.5 text-[8px]' : 'px-2.5 py-1 text-[9px]'
        }`}
      >
        <Search className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
        Search
      </span>
    </div>
  </div>
);

const PhotoAttribution: React.FC = () => (
  <p className="text-[10px] leading-relaxed text-[#8E8EA2]">
    Sample photography is licensed under the{' '}
    <a
      href="https://www.pexels.com/license/"
      target="_blank"
      rel="noopener noreferrer"
      className="text-[#D8C99A] underline decoration-[#8E8EA2]/60 underline-offset-2 hover:text-[#ECC86A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
    >
      Pexels License
    </a>
    . Full credits: <span className="font-mono text-[#B8B8C8]">public/templates/photo-provenance.json</span>.
  </p>
);

const sampleChipClass = (active: boolean): string =>
  `rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
    active
      ? 'border-[#D4AF37] bg-[#D4AF37] text-[#08080A]'
      : 'border-[#2A2A38] bg-[#101018] text-[#C5C5D6] hover:text-white'
  }`;

const SampleWebsitePreview: React.FC<{
  templateId: string;
  templateName: string;
  onNotify: (message: string) => void;
}> = ({ templateId, templateName, onNotify }) => {
  const visual = getTemplateVisual(templateId);
  const [sampleQuery, setSampleQuery] = useState('');
  const [sampleCategory, setSampleCategory] = useState('all');

  const categories = useMemo(
    () => Array.from(new Set(visual.sampleItems.map((sample) => sample.category))),
    [visual]
  );
  const numberedItems = useMemo(
    () => visual.sampleItems.map((sample, index) => ({ sample, image: visual.gallery[index] })),
    [visual]
  );

  const needle = sampleQuery.trim().toLowerCase();
  const visibleItems = numberedItems.filter(
    ({ sample }) =>
      (sampleCategory === 'all' || sample.category === sampleCategory) &&
      (!needle ||
        sample.name.toLowerCase().includes(needle) ||
        sample.description.toLowerCase().includes(needle) ||
        sample.category.toLowerCase().includes(needle))
  );

  return (
    <section
      className="mt-5 overflow-hidden rounded-xl border border-[#2A2A38] bg-[#0B0B12]"
      aria-label="Sample website preview — demo content only"
      data-testid="template-detail-preview"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242433] bg-[#101018] px-3 py-2.5 sm:px-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#ECC86A]">Sample website preview</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-[#A9A9BC]">
            Design demo only — not a live business site. Names, copy, photos and prices are placeholders.
          </p>
        </div>
        <span className="rounded-full border border-[#D4AF37]/40 bg-[#15120A] px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#ECC86A]">
          Demo content
        </span>
      </div>

      <div className="relative h-56 sm:h-64">
        <img
          src={visual.hero}
          alt={`${templateName} category-specific hero sample`}
          width={1200}
          height={675}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08080C] via-[#08080C]/50 to-transparent" />
        <SampleBrowserChrome />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 sm:p-4">
          <div className="flex min-w-0 items-end gap-2.5">
            <img
              src={visual.logo}
              alt={`Sample logo for ${templateName}`}
              width={48}
              height={48}
              loading="lazy"
              decoding="async"
              className="h-11 w-11 shrink-0 rounded-lg border border-white/25 bg-black/50 object-cover"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-white">{visual.businessName}</span>
                <span className="rounded border border-[#D4AF37]/70 bg-[#08080C]/85 px-1.5 py-0.5 text-[8px] font-bold tracking-widest text-[#ECC86A]">
                  SAMPLE
                </span>
              </div>
              <p className="mt-0.5 text-xs font-medium text-white">{visual.headline}</p>
              <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-[#D8D8E6]">{visual.subheadline}</p>
            </div>
          </div>
          <span className="hidden shrink-0 rounded bg-[#08080C]/85 px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-[#E8E8F2] sm:inline-block">
            Sample business · demo only
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 p-3 sm:p-4">
        {visual.gallery.map((src, index) => (
          <img
            key={src}
            src={src}
            alt={`${templateName} sample gallery ${index + 1}`}
            width={900}
            height={700}
            loading="lazy"
            decoding="async"
            className="h-16 w-full rounded-md border border-[#242433] object-cover sm:h-24"
          />
        ))}
      </div>

      <div className="border-t border-[#242433] px-3 pb-4 pt-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-white">Products &amp; services (sample listings)</h4>
            <p className="mt-0.5 text-[10px] text-[#A9A9BC]">Example items, photos and prices only — no real offer or checkout.</p>
          </div>
          <span className="text-[10px] text-[#8E8EA2]">
            {visibleItems.length} of {visual.sampleItems.length} shown
          </span>
        </div>

        <label className="relative mt-3 block">
          <span className="sr-only">Search sample items by name, description or category</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8EA2]" />
          <input
            type="search"
            value={sampleQuery}
            onChange={(event) => setSampleQuery(event.target.value)}
            placeholder="Search sample items by name, description or category"
            data-testid="sample-search"
            className="w-full rounded-lg border border-[#2A2A38] bg-[#0D0D14] py-2.5 pl-10 pr-3 text-xs text-white placeholder-[#77778B] focus:border-[#D4AF37] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
          />
        </label>

        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Filter sample items by category">
          <button
            type="button"
            onClick={() => setSampleCategory('all')}
            aria-pressed={sampleCategory === 'all'}
            data-testid="sample-category-chip"
            className={sampleChipClass(sampleCategory === 'all')}
          >
            All
          </button>
          {categories.map((categoryOption) => (
            <button
              key={categoryOption}
              type="button"
              onClick={() => setSampleCategory(categoryOption)}
              aria-pressed={sampleCategory === categoryOption}
              data-testid="sample-category-chip"
              className={sampleChipClass(sampleCategory === categoryOption)}
            >
              {categoryOption}
            </button>
          ))}
        </div>

        {visibleItems.length === 0 ? (
          <p className="mt-3 rounded-md border border-[#2B2B3C] bg-[#101018] px-3 py-4 text-center text-[11px] text-[#B8B8C8]">
            No sample items match this search or category. Try another term or “All”.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {visibleItems.map(({ sample, image }) => (
              <article
                key={sample.name}
                className="flex h-full flex-col overflow-hidden rounded-lg border border-[#242433] bg-[#101018]"
                data-testid="sample-item-card"
              >
                <img
                  src={image}
                  alt={`Sample listing photo for ${sample.name}`}
                  width={900}
                  height={700}
                  loading="lazy"
                  decoding="async"
                  className="h-24 w-full object-cover sm:h-28"
                />
                <div className="flex flex-1 flex-col p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="rounded bg-[#171725] px-1.5 py-0.5 text-[9px] font-medium text-[#C5C5D6]">
                      {sample.category}
                    </span>
                    <span className="text-[8px] font-bold uppercase tracking-wide text-[#ECC86A]">Sample</span>
                  </div>
                  <h5 className="mt-1.5 text-[11px] font-semibold leading-snug text-white">{sample.name}</h5>
                  <p className="mt-1 text-[10px] leading-relaxed text-[#A9A9BC]">{sample.description}</p>
                  <p className="mt-auto pt-2 text-[11px] font-bold text-[#ECC86A]">{sample.price}</p>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-col gap-3 border-t border-[#20202E] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[10px] leading-relaxed text-amber-200/80">{TEMPLATE_VISUAL_DISCLOSURE}</p>
          <button
            type="button"
            onClick={() =>
              onNotify('Sample enquiry only — no message was sent. This is a design demo, not a live business enquiry.')
            }
            data-testid="sample-enquire"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#D4AF37]/50 bg-[#15120A] px-3 py-2 text-[11px] font-bold text-[#ECC86A] transition-colors hover:border-[#D4AF37] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
          >
            Enquire about this sample
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-2">
          <PhotoAttribution />
        </div>
      </div>
    </section>
  );
};

export default TemplateMarketplace;