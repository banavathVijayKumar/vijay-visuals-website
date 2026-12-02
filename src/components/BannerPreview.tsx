import React, { useMemo } from 'react';
import { Clock, Play, Pause, RefreshCw } from 'lucide-react';
import {
  BannerStudioBanner,
  BannerLayout,
  BannerTextAlignment,
  BannerFontSize,
  BannerCropMode,
  BannerTransitionStyle,
} from '../types/platform';

interface BannerPreviewProps {
  banner: BannerStudioBanner;
  lang?: 'en' | 'te';
}

const LAYOUT_CLASSES: Record<BannerLayout, string> = {
  hero: 'flex flex-col items-center justify-center text-center',
  split: 'flex flex-col lg:flex-row items-center justify-between text-left lg:text-left',
  center: 'flex flex-col items-center justify-center text-center',
  floating: 'flex flex-col items-start justify-center text-left',
};

const ALIGN_CLASSES: Record<BannerTextAlignment, string> = {
  left: 'text-left items-start',
  center: 'text-center items-center',
  right: 'text-right items-end',
};

const FONT_CLASSES: Record<BannerFontSize, string> = {
  sm: 'text-lg sm:text-xl lg:text-2xl',
  md: 'text-xl sm:text-2xl lg:text-3xl',
  lg: 'text-2xl sm:text-3xl lg:text-4xl',
  xl: 'text-3xl sm:text-4xl lg:text-5xl',
};

const CROP_CLASSES: Record<BannerCropMode, string> = {
  cover: 'object-cover',
  contain: 'object-contain',
  fill: 'object-fill',
};

export function BannerPreview({ banner, lang = 'en' }: BannerPreviewProps) {
  const overlayStyle = useMemo(() => ({
    backgroundColor: banner.backgroundColor,
    opacity: banner.overlayOpacity,
  }), [banner.backgroundColor, banner.overlayOpacity]);

  const textStyle = useMemo(() => ({
    color: banner.textColor,
  }), [banner.textColor]);

  const buttonStyle = useMemo(() => ({
    backgroundColor: banner.buttonBgColor,
    color: banner.buttonTextColor,
  }), [banner.buttonBgColor, banner.buttonTextColor]);

  const isActive = banner.active && !banner.isDraft;
  const now = new Date();
  const started = !banner.startDate || new Date(banner.startDate) <= now;
  const ended = !banner.endDate || new Date(banner.endDate) >= now;
  const visible = isActive && started && ended;

  const focalStyle = useMemo(() => ({
    transform: `translate(-${banner.focalX}%, -${banner.focalY}%)`,
  }), [banner.focalX, banner.focalY]);

  return (
    <div className="relative w-full h-64 sm:h-80 lg:h-96 rounded-xl border border-[#1A1A26] bg-[#05050A] overflow-hidden">
      {visible && (
        <div
          className={`absolute inset-0 w-full h-full relative ${LAYOUT_CLASSES[banner.layout]}`}
          style={{ position: 'relative' as const }}
        >
          <div className="absolute inset-0 w-full h-full">
            <img
              src={banner.imageUrl}
              alt={banner.title}
              width={1200}
              height={400}
              loading="lazy"
              decoding="async"
              className={`w-full h-full ${CROP_CLASSES[banner.cropMode]}`}
              style={focalStyle}
            />
            <div className="absolute inset-0" style={overlayStyle} />
          </div>
          <div className={`relative z-10 w-full p-6 sm:p-8 ${ALIGN_CLASSES[banner.textAlignment]}`}>
            {banner.startDate && banner.endDate && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#05050A]/80 backdrop-blur text-[10px] font-semibold text-[#ECC86A] mb-3">
                <Clock className="w-3 h-3 shrink-0" />
                <span>
                  Limited offer · {new Date(banner.startDate).toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN')} to{' '}
                  {new Date(banner.endDate).toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN')}
                </span>
              </div>
            )}
            <h2
              className={`font-serif font-bold text-white mb-2 tracking-tight ${FONT_CLASSES[banner.fontSize]}`}
              style={textStyle}
            >
              {banner.title}
            </h2>
            {banner.subtitle && (
              <p className={`text-sm sm:text-base text-[#B8B8C8] mb-6 max-w-md leading-relaxed ${ALIGN_CLASSES[banner.textAlignment]}`} style={textStyle}>
                {banner.subtitle}
              </p>
            )}
            <a
              href={banner.ctaHref}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-sm hover:opacity-90 transition-colors ${banner.buttonBgColor !== '#D4AF37' ? '' : 'bg-[#D4AF37] text-[#08080A] hover:bg-[#ECC86A]'}`}
              style={buttonStyle}
            >
              {banner.ctaLabel}
            </a>
          </div>
        </div>
      )}
      {!visible && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8">
          <div className="w-10 h-10 rounded-full border-2 border-[#D4AF37]/40 flex items-center justify-center mb-3">
            {!banner.isDraft ? (
              <Clock className="w-5 h-5 text-[#6B6B84]" />
            ) : (
              <RefreshCw className="w-5 h-5 text-[#D4AF37]" />
            )}
          </div>
          <p className="text-xs font-medium text-[#B8B8C8]">
            {banner.isDraft ? 'Draft — not published' : 'Inactive or expired'}
          </p>
        </div>
      )}
    </div>
  );
}
