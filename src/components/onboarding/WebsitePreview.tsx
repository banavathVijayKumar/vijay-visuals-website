// ============================================================================
// src/components/onboarding/WebsitePreview.tsx
// Mobile and desktop preview of the selected template during onboarding.
// ============================================================================

import React, { useCallback, useState } from 'react';
import { Monitor, Smartphone, Tablet, Eye, Maximize, Check } from 'lucide-react';
import type { BusinessTemplate } from '../../lib/templatesData';
import type { Lang } from '../../data/content';

interface WebsitePreviewProps {
  template: BusinessTemplate | null;
  businessName: string;
  category: string;
  lang?: Lang;
}

const DEVICE_LABELS: Record<string, string> = {
  desktop: 'Desktop',
  tablet: 'Tablet',
  mobile: 'Mobile',
};

export function WebsitePreview({
  template,
  businessName,
  category,
  lang = 'en',
}: WebsitePreviewProps) {
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [zoomed, setZoomed] = useState(false);

  const accentColor = template?.accent_color || '#D4AF37';
  const previewBg = template?.preview_bg || 'from-emerald-950/60 to-green-950/30';
  const displayName = lang === 'te' ? template?.name_te : lang === 'hi' ? template?.name_hi : template?.name || businessName;
  const displayCategory = category || template?.category || 'Business';

  const handleDevice = useCallback((next: 'desktop' | 'tablet' | 'mobile') => {
    setDevice(next);
  }, []);

  const previewContent = (
    <div className="relative w-full h-[420px] rounded-xl border border-[#252534] bg-[#08080A] overflow-hidden shadow-2xl">
      <div className="absolute inset-0 bg-gradient-to-br {previewBg} opacity-90" />
      <div className="absolute inset-0 bg-black/20" />

      <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center text-[#E8E8ED]">
        <div className="w-24 h-24 rounded-full bg-white/10 flex items-center justify-center mb-6 border border-white/20">
          <div className="w-12 h-12 rounded-full bg-[#D4AF37]/20 flex items-center justify-center">
            <span className="text-[#D4AF37] font-bold text-lg">{businessName.charAt(0).toUpperCase()}</span>
          </div>
        </div>
        <h1 className="text-2xl font-bold mb-2 leading-tight">{displayName}</h1>
        <p className="text-[#D4AF37]/90 text-sm font-medium uppercase tracking-wider">{displayCategory}</p>
        <div className="mt-8 flex gap-4">
          <button className="px-6 py-2 rounded-lg bg-white text-[#08080A] font-semibold text-sm hover:bg-[#D4AF37] transition-colors">
            Shop Now
          </button>
          <button className="px-6 py-2 rounded-lg border border-white/30 bg-white/10 text-white font-semibold text-sm hover:bg-white/20 transition-colors">
            Contact
          </button>
        </div>
        <div className="mt-8 flex gap-2 text-xs text-white/70">
          <span>•</span>
          <span>WhatsApp Enquiry</span>
          <span>•</span>
          <span>Product Catalogue</span>
          <span>•</span>
          <span>Branch Map</span>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-[#08080A] to-transparent">
        <div className="flex items-center justify-between text-xs text-[#8E8EA2]">
          <span>Vijay Visuals · Auto-generated preview</span>
          <span>Template: {template?.name || 'Selected'}</span>
        </div>
      </div>
    </div>
  );

  const getDeviceDimensions = () => {
    switch (device) {
      case 'mobile':
        return { className: 'w-[375px] h-[812px]', inner: 'w-full h-full', deviceLabel: 'Mobile' };
      case 'tablet':
        return { className: 'w-[768px] h-[1024px]', inner: 'w-full h-full', deviceLabel: 'Tablet' };
      default:
        return { className: 'w-full h-full', inner: 'w-full h-full', deviceLabel: 'Desktop' };
    }
  };

  const { className: deviceClass, inner: innerClass, deviceLabel } = getDeviceDimensions();

  const DEVICE_OPTIONS = ['desktop', 'tablet', 'mobile'] as const;

  return (
    <section className="w-full space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#E8E8ED]">Live Preview</h2>
        <div className="flex gap-2">
          {DEVICE_OPTIONS.map((d) => {
            const isActive = device === d;
            return (
              <button
                key={d}
                onClick={() => handleDevice(d)}
                className={`px-3 py-1.5 rounded border text-[10px] font-medium transition-colors ${
                  isActive
                    ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                    : 'border-[#252534] bg-[#0E0E15] text-[#8E8EA2] hover:border-[#3A3A4E]'
                }`}
              >
                {isActive ? (
                  <>
                    <Check className="w-3 h-3 mr-1" />
                    {DEVICE_LABELS[d]}
                  </>
                ) : (
                  <>
                    {d === 'desktop' ? <Monitor className="w-3 h-3 mr-1" /> : d === 'tablet' ? <Tablet className="w-3 h-3 mr-1" /> : <Smartphone className="w-3 h-3 mr-1" />}
                    {DEVICE_LABELS[d]}
                  </>
                )}
              </button>
            );
          })}
          <button
            onClick={() => setZoomed(!zoomed)}
            className="px-3 py-1.5 rounded border border-[#252534] text-[10px] font-medium text-[#8E8EA2] hover:border-[#3A3A4E]"
          >
            <Maximize className="w-3 h-3 mr-1" />
            {zoomed ? 'Exit' : 'Expand'}
          </button>
        </div>
      </div>

      <div className={`flex items-center justify-center ${zoomed ? 'h-[600px]' : ''}`}>
        <div
          className={`relative rounded-xl border border-[#252534] shadow-2xl overflow-hidden ${deviceClass} bg-[#0E0E15]`}
        >
          <div className="absolute inset-0 {innerClass}">
            {previewContent}
          </div>
        </div>
      </div>

      {!template && (
        <div className="rounded-xl border border-[#252534] bg-[#0E0E15] p-12 text-center text-[#8E8EA2]">
          <Eye className="w-8 h-8 mx-auto mb-3 opacity-50" />
          <p className="text-sm">Select a template to see the preview</p>
        </div>
      )}
    </section>
  );
}
