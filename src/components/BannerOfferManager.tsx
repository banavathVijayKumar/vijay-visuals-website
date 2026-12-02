import React, { useCallback } from 'react';
import { Clock, ShieldCheck, Zap, Calendar as CalendarIcon } from 'lucide-react';
import { BannerStudioBanner } from '../types/platform';

interface BannerOfferManagerProps {
  banner: BannerStudioBanner;
  onUpdate: (patch: Partial<BannerStudioBanner>) => void;
  lang?: 'en' | 'te';
}

export function BannerOfferManager({ banner, onUpdate, lang = 'en' }: BannerOfferManagerProps) {
  const update = useCallback((key: string, value: string | number | boolean | null) => {
    onUpdate({ [key]: value } as Partial<BannerStudioBanner>);
  }, [onUpdate]);

  const te = lang === 'te';

  const T = {
    offer: te ? 'ఆఫర్ నిర్వాహణ' : 'Offer Management',
    title: te ? 'బ్యానర్ శీర్షిక' : 'Banner Title',
    subtitle: te ? 'ఉపశీర్షిక' : 'Subtitle',
    ctaLabel: te ? 'CTA లేబుల్' : 'CTA Label',
    ctaHref: te ? 'CTA గమ్యస్థానం' : 'CTA Destination',
    startDate: te ? 'ప్రారంభ తేదీ' : 'Start Date',
    endDate: te ? 'ముగింత తేదీ' : 'End Date',
    active: te ? 'సక్రియం' : 'Active',
    displayOrder: te ? 'ప్రదర్శన క్రమం' : 'Display Order',
    rules: te ? 'బ్యానర్ నియమాలు' : 'Banner Rules',
    expired: te ? 'గత ముద్రింపొందిం battery' : 'Expired offers (past end date) automatically stop appearing.',
    future: te ? 'భవిష్యత్ తేదీ battery' : 'Future-dated banners (start date in the future) do not appear until the date arrives.',
    ownerOnly: te ? 'కేవలం యజమాని మాత్రమే' : 'Only Owner can create, edit, or delete banners.',
    displayOnly: te ? 'ప్రదర్శన మాత్రమే' : 'Promotions never alter actual package or template prices — they are display-only.',
  };

  return (
    <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
      <h3 className="text-sm font-bold text-white mb-6">{T.offer}</h3>

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{T.title}</label>
            <input
              type="text"
              value={banner.title}
              onChange={(e) => update('title', e.target.value)}
              className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{T.subtitle}</label>
            <input
              type="text"
              value={banner.subtitle || ''}
              onChange={(e) => update('subtitle', e.target.value || null)}
              className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{T.ctaLabel}</label>
            <input
              type="text"
              value={banner.ctaLabel}
              onChange={(e) => update('ctaLabel', e.target.value || 'Learn More')}
              className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{T.ctaHref}</label>
            <input
              type="text"
              value={banner.ctaHref}
              onChange={(e) => update('ctaHref', e.target.value || '/')}
              className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{T.startDate}</label>
            <input
              type="datetime-local"
              value={banner.startDate || ''}
              onChange={(e) => update('startDate', e.target.value || null)}
              className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{T.endDate}</label>
            <input
              type="datetime-local"
              value={banner.endDate || ''}
              onChange={(e) => update('endDate', e.target.value || null)}
              className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{T.displayOrder}</label>
            <input
              type="number"
              value={banner.displayOrder}
              onChange={(e) => update('displayOrder', parseInt(e.target.value, 10) || 0)}
              className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="flex items-center gap-2 text-[10px] font-semibold text-[#8E8EA2] block">
              <input
                type="checkbox"
                checked={banner.active}
                onChange={(e) => update('active', e.target.checked)}
                className="rounded border-[#242433] bg-[#060609] text-[#D4AF37] focus:ring-[#D4AF37]"
              />
              {T.active}
            </label>
          </div>
        </div>

        <div className="rounded-lg border border-[#242433] bg-[#060609]/50 p-4">
          <h4 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">{T.rules}</h4>
          <ul className="space-y-2 text-xs text-[#B8B8C8]">
            <li className="flex items-start gap-2">
              <Clock className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>{T.expired}</span>
            </li>
            <li className="flex items-start gap-2">
              <CalendarIcon className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>{T.future}</span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>{T.ownerOnly}</span>
            </li>
            <li className="flex items-start gap-2">
              <Zap className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>{T.displayOnly}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
