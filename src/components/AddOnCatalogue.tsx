import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CreditCard,
  ExternalLink,
  Lock,
  ShoppingCart,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { apiFetch } from '../lib/api';
import { calculatePriceWithConfiguredTax, formatInr } from '../lib/customerPricing';
import { formatConfiguredGstLabel, useAuthoritativeGst } from '../lib/platformGstClient';

export interface AddOnRecord {
  code: string;
  name: string;
  category: string;
  priceInr: number;
  billingCycle?: string;
  includesPwa?: boolean;
  aiCreditsIncluded?: number;
  storageGb?: number;
  features?: string[];
  description?: string;
  thirdPartyDisclosure?: string;
  active: boolean;
}

interface AddOnCatalogueProps {
  lang?: Lang;
  selectedTemplateId?: string;
  onAddOnSelect?: (addOn: AddOnRecord) => void;
  onNotify?: (msg: string) => void;
  showGst?: boolean;
}

const ADD_ON_CATEGORIES = [
  { id: 'addon', label: 'Feature Add-Ons', icon: Sparkles },
  { id: 'addon_ai', label: 'AI & Automation', icon: Star },
  { id: 'addon_storage', label: 'Storage & Media', icon: Truck },
] as const;

function translate(lang: Lang, en: string, te: string): string {
  return lang === 'te' ? te : en;
}

function billingCycleLabel(lang: Lang, cycle: string): string {
  if (cycle === 'one_time') return translate(lang, 'One-time', 'ఒకసారి');
  if (cycle === 'monthly') return translate(lang, 'Monthly', 'మాసిక');
  if (cycle === 'yearly') return translate(lang, 'Yearly', 'వార్షిక');
  return cycle;
}

export function AddOnCatalogue({
  lang = 'en',
  selectedTemplateId,
  onAddOnSelect,
  onNotify,
  showGst = true,
}: AddOnCatalogueProps) {
  const t = getI18n(lang);
  const gst = useAuthoritativeGst();
  const [addOns, setAddOns] = useState<AddOnRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('addon');
  const [selectedAddOns, setSelectedAddOns] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    apiFetch<{ ok?: boolean; addOns?: AddOnRecord[] }>('/api/platform/pricing/addons')
      .then((data) => {
        if (!active) return;
        if (data && data.ok !== false && Array.isArray(data.addOns)) {
          setAddOns(data.addOns.filter((a) => Boolean(a?.active)));
          setError(null);
        } else {
          setError('Unable to load add-ons right now.');
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError('Unable to load add-ons right now.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredAddOns = useMemo(
    () => addOns.filter((a) => a.category === activeCategory),
    [addOns, activeCategory]
  );

  const templateRelevantAddOns = useMemo(() => {
    if (!selectedTemplateId) return filteredAddOns;
    const template = selectedTemplateId;
    return filteredAddOns.filter((addon) => {
      if (addon.code === 'addon-premium-template') return true;
      if (addon.code === 'addon-branded-pwa') return true;
      if (addon.code === 'addon-booking') {
        return ['beauty-salon', 'spa-wellness', 'hospital-clinic', 'hotel', 'gym-fitness', 'education-coaching'].includes(template);
      }
      if (addon.code === 'addon-delivery') {
        return ['restaurant', 'cloud-kitchen', 'grocery-store', 'supermarket', 'bakery', 'pet-store', 'organic-farming', 'dairy-business', 'florist-gift-store'].includes(template);
      }
      if (addon.code === 'addon-whatsapp-setup') {
        return ['clothing-store', 'fashion-boutique', 'medical-store', 'pharmacy', 'restaurant', 'cloud-kitchen', 'bakery', 'pet-store', 'dairy-business', 'florist-gift-store'].includes(template);
      }
      if (addon.code === 'addon-multilang') return true;
      if (addon.code === 'addon-advanced-seo') return true;
      if (addon.code === 'addon-ai-content') return true;
      if (addon.code === 'addon-crm') return true;
      if (addon.code === 'addon-analytics') return true;
      if (addon.code === 'addon-ai-credits') return true;
      if (addon.code === 'addon-storage-50gb') return true;
      return true;
    });
  }, [filteredAddOns, selectedTemplateId]);

  const handleToggleAddOn = (addOn: AddOnRecord) => {
    setSelectedAddOns((prev) => {
      const next = new Set(prev);
      if (next.has(addOn.code)) {
        next.delete(addOn.code);
      } else {
        next.add(addOn.code);
      }
      return next;
    });
    onAddOnSelect?.(addOn);
  };

  const handleAddToCheckout = (addOn: AddOnRecord) => {
    onNotify?.(`${addOn.name} added to checkout.`);
    onAddOnSelect?.(addOn);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="w-8 h-8 border-4 border-[#D4AF37]/30 border-t-[#D4AF37] rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-[#2E1A1A] bg-[#1A0D0D] p-4 text-center">
        <p className="text-[#F8AFAF] text-sm">{error}</p>
      </div>
    );
  }

  if (addOns.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#D4AF37]" />
          <h3 className="text-lg font-bold text-white">
            {translate(lang, 'Available Add-Ons', 'లభ్యమైన యాడ్-ఆన్లు')}
          </h3>
        </div>
        <div
          data-testid="addons-empty-state"
          className="rounded-lg border border-[#242433] bg-[#0D0D14] p-6 text-center"
        >
          <p className="text-[#A3A3B5] text-sm">
            {translate(
              lang,
              'No add-ons currently available.',
              'ప్రస్తుతం ఎటువంటి యాడ్-ఆన్లు అందుబాటులో లేవు.'
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#D4AF37]" />
          <h3 className="text-lg font-bold text-white">{translate(lang, 'Available Add-Ons', 'లಭ్యమైన యాడ్-ఆన్లు')}</h3>
        </div>
        <span className="text-xs text-[#8E8EA2]">{translate(lang, 'Optional enhancements for your website', 'మీ వెబ్‌సైట్‌కుఎంపిక సవరింపులు')}</span>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Add-on categories">
        {ADD_ON_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            role="tab"
            aria-selected={activeCategory === cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              activeCategory === cat.id
                ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5E2AC]'
                : 'bg-[#0D0D14] border border-[#242433] text-[#A3A3B5] hover:text-white hover:border-[#D4AF37]/40'
            }`}
          >
            <cat.icon className="w-3.5 h-3.5" />
            {translate(lang, cat.label, cat.label)}
          </button>
        ))}
      </div>

      {templateRelevantAddOns.length === 0 ? (
        <div className="rounded-lg border border-[#242433] bg-[#0D0D14] p-8 text-center">
          <p className="text-[#8E8EA2] text-sm">
            {translate(lang, 'No add-ons available for this category', 'ఈ వర్గానికి యాడ్-ఆన్లు అందుబాటులో లేవు')}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templateRelevantAddOns.map((addon) => (
            <AddOnCard
              key={addon.code}
              addon={addon}
              lang={lang}
              selected={selectedAddOns.has(addon.code)}
              onToggle={() => handleToggleAddOn(addon)}
              onAddToCheckout={() => handleAddToCheckout(addon)}
              showGst={showGst}
              configuredGstPercent={gst.effectiveGstPercent}
              gstLoading={gst.loading}
              gstError={gst.error}
            />
          ))}
        </div>
      )}

      {selectedAddOns.size > 0 && (
        <div className="rounded-xl border border-[#D4AF37]/30 bg-[#12100C] p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-bold text-[#F5E2AC]">
              {translate(lang, 'Selected Add-Ons', 'ఎంపిక చేయబడిన యాడ్-ఆన్లు')} ({selectedAddOns.size})
            </h4>
            <button
              type="button"
              onClick={() => setSelectedAddOns(new Set())}
              className="text-[10px] text-[#8E8EA2] hover:text-[#D4AF37]"
            >
              {translate(lang, 'Clear all', 'అన్ని తొలగించు')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {Array.from(selectedAddOns).map((code) => {
              const addon = addOns.find((a) => a.code === code);
              if (!addon) return null;
              return (
                <span
                  key={code}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#08080A] border border-[#D4AF37]/30 text-[10px] font-medium text-[#ECC86A]"
                >
                  {addon.name}
                  <button
                    type="button"
                    onClick={() => setSelectedAddOns((prev) => { const n = new Set(prev); n.delete(code); return n; })}
                    className="text-[#8E8EA2] hover:text-[#F8AFAF]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function AddOnCard({
  addon,
  lang,
  selected,
  onToggle,
  onAddToCheckout,
  showGst,
  configuredGstPercent,
  gstLoading,
  gstError,
}: {
  addon: AddOnRecord;
  lang: Lang;
  selected: boolean;
  onToggle: () => void;
  onAddToCheckout: () => void;
  showGst: boolean;
  configuredGstPercent: number;
  gstLoading: boolean;
  gstError: string | null;
}) {
  const t = getI18n(lang);
  const basePrice = addon.priceInr;
  const effectiveGstPercent = showGst ? configuredGstPercent : 0;
  const { gstAmountInr: gstAmount, finalPayableInr: totalPrice } = calculatePriceWithConfiguredTax({
    basePriceInr: basePrice,
    gstPercent: effectiveGstPercent,
  });

  return (
    <article
      className={`flex flex-col rounded-xl border p-5 transition-all ${
        selected
          ? 'border-[#D4AF37] bg-[#12100C] shadow-[0_0_0_1px_#D4AF37]'
          : 'border-[#242433] bg-[#0D0D14] hover:border-[#D4AF37]/40'
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#1A1A24] flex items-center justify-center text-[#D4AF37]">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-semibold text-white text-sm">{addon.name}</h4>
            <span className="text-[10px] text-[#8E8EA2] uppercase tracking-wider">{addon.category.replace('addon_', '').replace('addon', 'Feature')}</span>
          </div>
        </div>
        {selected && (
          <div className="w-5 h-5 rounded-full border-2 border-[#D4AF37] bg-[#D4AF37] flex items-center justify-center text-[#08080A]">
            <Check className="w-3 h-3" />
          </div>
        )}
      </div>

      <p className="text-xs text-[#A3A3B5] leading-relaxed mb-4 flex-1">
        {(addon.features || []).length > 0
          ? `${(addon.features || []).slice(0, 2).join(' · ')}${(addon.features || []).length > 2 ? ` +${(addon.features || []).length - 2} more` : ''}`
          : addon.description || ''}
      </p>

      <div className="flex flex-wrap gap-1.5 mb-4">
        {(addon.features || []).slice(0, 3).map((feature, i) => (
          <span key={i} className="px-2 py-0.5 rounded bg-[#1A1A24] border border-[#242433] text-[9px] text-[#C5C5D6]">
            {feature}
          </span>
        ))}
        {(addon.features || []).length > 3 && (
          <span className="px-2 py-0.5 rounded bg-[#1A1A24] border border-[#242433] text-[9px] text-[#8E8EA2]">
            +{(addon.features || []).length - 3} more
          </span>
        )}
      </div>

      <div className="border-t border-[#242433] pt-4">
        <div className="flex items-baseline justify-between gap-2 mb-2">
          <span className="text-[10px] uppercase tracking-widest text-[#8E8EA2]">
            {translate(lang, 'Price', 'ధర')} ({billingCycleLabel(lang, addon.billingCycle || 'one_time')})
          </span>
          <span className="text-lg font-bold text-[#D4AF37]">{formatInr(basePrice)}</span>
        </div>
        {showGst && (
          <div className="flex items-baseline justify-between gap-2 text-[10px] text-[#8E8EA2] mb-2">
            <span>{formatConfiguredGstLabel(effectiveGstPercent, gstLoading)}</span>
            <span className="text-[#C5C5D6]">
              {effectiveGstPercent > 0 ? `+${formatInr(gstAmount)}` : formatInr(0)}
            </span>
          </div>
        )}
        {showGst && gstError && (
          <p className="text-[10px] text-amber-300 mb-2">{gstError}</p>
        )}
        <div className="flex items-baseline justify-between gap-2 text-sm font-bold text-white">
          <span>{translate(lang, 'Total', 'మొత్తం')}</span>
          <span className="text-[#D4AF37]">{formatInr(totalPrice)}</span>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onToggle}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              selected
                ? 'bg-[#D4AF37] text-[#08080A] hover:brightness-110'
                : 'border border-[#2B2B3C] bg-[#101018] text-[#C5C5D6] hover:text-white hover:border-[#D4AF37]/40'
            }`}
          >
            {selected ? (
              <>
                <Check className="w-3.5 h-3.5" />
                {translate(lang, 'Selected', 'ఎంపిక చేయబడింది')}
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5" />
                {translate(lang, 'Add', 'కూട്ടు')}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onAddToCheckout}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-bold text-[#08080A] hover:brightness-110"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            {translate(lang, 'Checkout', 'చెకౌట్')}
          </button>
        </div>

        {addon.thirdPartyDisclosure && (
          <p className="mt-3 text-[9px] text-[#6B6B80] leading-relaxed">
            {addon.thirdPartyDisclosure}
          </p>
        )}
      </div>
    </article>
  );
}

export default AddOnCatalogue;