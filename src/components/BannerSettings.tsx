import React, { useCallback } from 'react';
import { Layout, Palette, Type, AlignLeft, AlignCenter, AlignRight, Image as ImageIcon, Crop, RotateCw, ArrowLeftRight } from 'lucide-react';
import {
  BannerStudioBanner,
  BannerLayout,
  BannerTextAlignment,
  BannerFontSize,
  BannerCropMode,
  BannerTransitionStyle,
} from '../types/platform';

interface BannerSettingsProps {
  banner: BannerStudioBanner;
  onUpdate: (patch: Partial<BannerStudioBanner>) => void;
  lang?: 'en' | 'te';
}

const LAYOUT_OPTIONS: { value: BannerLayout; label: string; icon: React.ElementType }[] = [
  { value: 'hero', label: 'Hero', icon: Layout },
  { value: 'split', label: 'Split', icon: Layout },
  { value: 'center', label: 'Center', icon: Layout },
  { value: 'floating', label: 'Floating', icon: Layout },
];

const ALIGN_OPTIONS: { value: BannerTextAlignment; label: string; icon: React.ElementType }[] = [
  { value: 'left', label: 'Left', icon: AlignLeft },
  { value: 'center', label: 'Center', icon: AlignCenter },
  { value: 'right', label: 'Right', icon: AlignRight },
];

const FONT_OPTIONS: { value: BannerFontSize; label: string }[] = [
  { value: 'sm', label: 'Small' },
  { value: 'md', label: 'Medium' },
  { value: 'lg', label: 'Large' },
  { value: 'xl', label: 'Extra Large' },
];

const CROP_OPTIONS: { value: BannerCropMode; label: string }[] = [
  { value: 'cover', label: 'Cover' },
  { value: 'contain', label: 'Contain' },
  { value: 'fill', label: 'Fill' },
];

const TRANSITION_OPTIONS: { value: BannerTransitionStyle; label: string }[] = [
  { value: 'slide', label: 'Slide' },
  { value: 'fade', label: 'Fade' },
  { value: 'zoom', label: 'Zoom' },
];

export function BannerSettings({ banner, onUpdate, lang = 'en' }: BannerSettingsProps) {
  const update = useCallback((key: string, value: string | number | boolean | null) => {
    onUpdate({ [key]: value } as Partial<BannerStudioBanner>);
  }, [onUpdate]);

  const te = lang === 'te';

  const t = {
    design: te ? 'డిజైన్ సెట్టింగ్స్' : 'Design Settings',
    layout: te ? 'లేఅవుట్' : 'Layout',
    textAlignment: te ? 'టెక్స్ట్ అలైన్‌మెంట్' : 'Text Alignment',
    fontSize: te ? 'ఫాంట్ సైజు' : 'Font Size',
    colors: te ? 'రంగులు' : 'Colors',
    textColor: te ? 'టెక్స్ట్ రంగు' : 'Text Color',
    backgroundColor: te ? 'బ్యాక్‌గ్రౌండ్ రంగు' : 'Background Color',
    overlayOpacity: te ? 'ఓవర్‌లేయ్ ఆపేసిటీ' : 'Overlay Opacity',
    buttonTextColor: te ? 'బటన్ టెక్స్ట్ రంగు' : 'Button Text Color',
    buttonBgColor: te ? 'బటన్ బ్యాక్‌గ్రౌండ్ రంగు' : 'Button Background Color',
    focalPoint: te ? 'ఫోకల్ పాయింట్' : 'Focal Point',
    focalX: te ? 'ఫోకల్ X' : 'Focal X',
    focalY: te ? 'ఫోకల్ Y' : 'Focal Y',
    cropMode: te ? 'క్రాప్ మోడ్' : 'Crop Mode',
    slideDuration: te ? 'స్లైడ్ తీరువ徒' : 'Slide Duration (ms)',
    transitionStyle: te ? 'ట్రాన్సిషన్ స్టైల్' : 'Transition Style',
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
        <h3 className="text-sm font-bold text-white mb-6">{t.design}</h3>

        <div className="space-y-6">
          {/* Layout */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#8E8EA2] mb-3">
              <Layout className="w-3 h-3 text-[#D4AF37]" />
              {t.layout}
            </label>
            <div className="flex gap-2">
              {LAYOUT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('layout', opt.value)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    banner.layout === opt.value
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                      : 'border-[#242433] bg-[#060609] text-[#B8B8C8] hover:border-[#3A3A48]'
                  }`}
                >
                  <opt.icon className="w-3 h-3" />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Text Alignment */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#8E8EA2] mb-3">
              <AlignCenter className="w-3 h-3 text-[#D4AF37]" />
              {t.textAlignment}
            </label>
            <div className="flex gap-2">
              {ALIGN_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('textAlignment', opt.value)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    banner.textAlignment === opt.value
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                      : 'border-[#242433] bg-[#060609] text-[#B8B8C8] hover:border-[#3A3A48]'
                  }`}
                >
                  <opt.icon className="w-3 h-3" />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Font Size */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#8E8EA2] mb-3">
              <Type className="w-3 h-3 text-[#D4AF37]" />
              {t.fontSize}
            </label>
            <div className="flex gap-2">
              {FONT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('fontSize', opt.value)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    banner.fontSize === opt.value
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                      : 'border-[#242433] bg-[#060609] text-[#B8B8C8] hover:border-[#3A3A48]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Colors */}
          <div className="grid gap-4 sm:grid-cols-4">
            <ColorField label={t.textColor} value={banner.textColor} onChange={(v) => update('textColor', v)} />
            <ColorField label={t.backgroundColor} value={banner.backgroundColor} onChange={(v) => update('backgroundColor', v)} />
            <ColorField label={t.buttonTextColor} value={banner.buttonTextColor} onChange={(v) => update('buttonTextColor', v)} />
            <ColorField label={t.buttonBgColor} value={banner.buttonBgColor} onChange={(v) => update('buttonBgColor', v)} />
          </div>

          {/* Overlay Opacity */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#8E8EA2]">{t.overlayOpacity}</span>
              <span className="text-xs text-[#D4AF37] font-mono">{banner.overlayOpacity}</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={banner.overlayOpacity}
              onChange={(e) => update('overlayOpacity', parseFloat(e.target.value))}
              className="w-full accent-[#D4AF37]"
            />
          </div>

          {/* Focal Point */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#8E8EA2] mb-3">
              <Crop className="w-3 h-3 text-[#D4AF37]" />
              {t.focalPoint}
            </label>
            <div className="grid gap-3 grid-cols-2">
              <div>
                <label className="text-[10px] text-[#8E8EA2] block mb-1">{t.focalX}</label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={banner.focalX}
                  onChange={(e) => update('focalX', parseInt(e.target.value, 10))}
                  className="w-full accent-[#D4AF37]"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#8E8EA2] block mb-1">{t.focalY}</label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={banner.focalY}
                  onChange={(e) => update('focalY', parseInt(e.target.value, 10))}
                  className="w-full accent-[#D4AF37]"
                />
              </div>
            </div>
          </div>

          {/* Crop Mode */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#8E8EA2] mb-3">
              <ImageIcon className="w-3 h-3 text-[#D4AF37]" />
              {t.cropMode}
            </label>
            <div className="flex gap-2">
              {CROP_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('cropMode', opt.value)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    banner.cropMode === opt.value
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                      : 'border-[#242433] bg-[#060609] text-[#B8B8C8] hover:border-[#3A3A48]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Slide Duration */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#8E8EA2] mb-3">
              <RotateCw className="w-3 h-3 text-[#D4AF37]" />
              {t.slideDuration}
            </label>
            <input
              type="number"
              min="1000"
              max="15000"
              step="500"
              value={banner.slideDuration}
              onChange={(e) => update('slideDuration', parseInt(e.target.value, 10) || 5000)}
              className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          {/* Transition Style */}
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#8E8EA2] mb-3">
              <ArrowLeftRight className="w-3 h-3 text-[#D4AF37]" />
              {t.transitionStyle}
            </label>
            <div className="flex gap-2">
              {TRANSITION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('transitionStyle', opt.value)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    banner.transitionStyle === opt.value
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37]'
                      : 'border-[#242433] bg-[#060609] text-[#B8B8C8] hover:border-[#3A3A48]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-2">
      <label className="text-[10px] font-semibold text-[#8E8EA2] block">{label}</label>
      <div className="flex items-end gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer p-0"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-[10px] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
        />
      </div>
    </div>
  );
}
