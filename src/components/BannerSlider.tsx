import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Pause, Clock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { isBannerActive } from '../lib/bannerVisibility';

export type PromoLayout = 'hero' | 'split' | 'center' | 'floating';
export type PromoAlignment = 'left' | 'center' | 'right';
export type PromoFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type PromoCropMode = 'cover' | 'contain' | 'fill';
export type PromoTransition = 'slide' | 'fade' | 'zoom';

export interface PromoBanner {
  id: string | number;
  title: string;
  subtitle?: string;
  imageUrl: string;
  ctaLabel: string;
  ctaHref: string;
  startDate?: string;
  endDate?: string;
  active?: boolean;
  isDraft?: boolean;
  layout?: PromoLayout;
  textAlignment?: PromoAlignment;
  fontSize?: PromoFontSize;
  textColor?: string;
  backgroundColor?: string;
  overlayOpacity?: number;
  buttonTextColor?: string;
  buttonBgColor?: string;
  focalX?: number;
  focalY?: number;
  cropMode?: PromoCropMode;
  slideDuration?: number;
  transitionStyle?: PromoTransition;
}

/**
 * Tolerant client-side guard. The public API already filters inactive, draft,
 * future and expired banners, but it intentionally omits `isDraft`. Treat a
 * missing `active` flag as active so older/cached responses do not blank the
 * slider.
 */
/**
 * Kept as a re-export for existing imports. The implementation lives in
 * src/lib/bannerVisibility.ts so it can be unit-tested without a browser.
 */
export { isBannerActive };

const LAYOUT_CLASSES: Record<PromoLayout, string> = {
  hero: 'items-center justify-center text-center',
  split: 'items-start justify-center text-left',
  center: 'items-center justify-center text-center',
  floating: 'items-start justify-center text-left',
};

const ALIGN_CLASSES: Record<PromoAlignment, string> = {
  left: 'text-left items-start',
  center: 'text-center items-center',
  right: 'text-right items-end',
};

const FONT_CLASSES: Record<PromoFontSize, string> = {
  sm: 'text-lg sm:text-xl lg:text-2xl',
  md: 'text-xl sm:text-2xl lg:text-3xl',
  lg: 'text-2xl sm:text-3xl lg:text-4xl',
  xl: 'text-3xl sm:text-4xl lg:text-5xl',
};

const CROP_CLASSES: Record<PromoCropMode, string> = {
  cover: 'object-cover',
  contain: 'object-contain',
  fill: 'object-fill',
};

const SWIPE_THRESHOLD_PX = 40;

interface BannerSliderProps {
  banners?: PromoBanner[];
  lang?: 'en' | 'te';
  fetchFromApi?: boolean;
}

export function BannerSlider({
  banners: providedBanners,
  lang = 'en',
  fetchFromApi = true,
}: BannerSliderProps) {
  const [apiBanners, setApiBanners] = useState<PromoBanner[]>([]);
  const [apiLoading, setApiLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const pointerStartRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const swipedRef = useRef(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(media.matches);
    setReducedMotion(media.matches);
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    // Older Safari
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, []);

  useEffect(() => {
    if (!fetchFromApi) return;
    let cancelled = false;
    setApiLoading(true);
    apiFetch<{ banners: PromoBanner[] }>('/api/public/promotional-banners')
      .then((res) => {
        if (cancelled) return;
        setApiBanners((res.banners || []).filter((banner) => isBannerActive(banner)));
        setApiLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setApiLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchFromApi]);

  const effectiveBanners = providedBanners || (apiLoading ? [] : apiBanners);
  const activeBanner = effectiveBanners[activeIndex];

  useEffect(() => {
    setActiveIndex((current) =>
      effectiveBanners.length === 0 ? 0 : Math.min(current, effectiveBanners.length - 1)
    );
  }, [effectiveBanners.length]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const startTimer = useCallback(() => {
    if (isPaused || isHovered || reducedMotion || effectiveBanners.length < 2) return;
    const rawDuration = Number(activeBanner?.slideDuration);
    const duration = Number.isFinite(rawDuration)
      ? Math.min(15000, Math.max(1000, rawDuration))
      : 5000;
    clearTimer();
    timerRef.current = setTimeout(() => {
      setActiveIndex((i) => (i + 1) % effectiveBanners.length);
    }, duration);
  }, [isPaused, isHovered, reducedMotion, effectiveBanners.length, activeBanner?.slideDuration, clearTimer]);

  useEffect(() => {
    startTimer();
    return clearTimer;
  }, [activeIndex, startTimer, clearTimer]);

  const next = useCallback(() => {
    setActiveIndex((i) => (i + 1) % effectiveBanners.length);
    setIsPaused(true);
    clearTimer();
  }, [effectiveBanners.length, clearTimer]);

  const prev = useCallback(() => {
    setActiveIndex((i) => (i - 1 + effectiveBanners.length) % effectiveBanners.length);
    setIsPaused(true);
    clearTimer();
  }, [effectiveBanners.length, clearTimer]);

  const goTo = useCallback((index: number) => {
    setActiveIndex(index);
    setIsPaused(true);
    clearTimer();
  }, [clearTimer]);

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
    // Let links and controls handle their own clicks.
    const target = event.target as HTMLElement | null;
    if (target && target.closest('a,button')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerStartRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    swipedRef.current = false;
    setIsPaused(true);
  }, []);

  const handlePointerUp = useCallback((event: React.PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    setIsPaused(false);
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    // Ignore tiny movements and mostly-vertical gestures so page scrolling wins.
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    swipedRef.current = true;
    if (dx < 0) next();
    else prev();
  }, [next, prev]);

  const handlePointerCancel = useCallback(() => {
    pointerStartRef.current = null;
    setIsPaused(false);
  }, []);

  const handleClickCapture = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (!swipedRef.current) return;
    swipedRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  if (effectiveBanners.length === 0) return null;

  const banner = activeBanner || effectiveBanners[0];
  const t = lang === 'te' ? { prev: 'ముందు', next: 'తరువాత', play: 'ప్లే', pause: 'పాజ్' } : { prev: 'Previous', next: 'Next', play: 'Play', pause: 'Pause' };
  const transition = reducedMotion ? 'none' : (banner.transitionStyle || 'slide');
  const showControls = effectiveBanners.length > 1;

  const renderSlide = (b: PromoBanner) => {
    const bLayout = b.layout || 'hero';
    const bAlignment = b.textAlignment || 'center';
    const bFont = b.fontSize || 'lg';
    const bCrop = b.cropMode || 'cover';
    const bFocalX = Number.isFinite(Number(b.focalX)) ? Number(b.focalX) : 50;
    const bFocalY = Number.isFinite(Number(b.focalY)) ? Number(b.focalY) : 50;
    const bOverlayOpacity = Number.isFinite(Number(b.overlayOpacity)) ? Number(b.overlayOpacity) : 0.5;
    const bTextColor = b.textColor || '#FFFFFF';
    const hasSchedule = Boolean(b.startDate || b.endDate);
    return (
      <div className={`relative flex h-full w-full flex-col ${LAYOUT_CLASSES[bLayout]}`}>
        <div className="absolute inset-0 h-full w-full">
          <img
            src={b.imageUrl}
            alt={b.title}
            width={1920}
            height={600}
            loading="lazy"
            decoding="async"
            className={`h-full w-full ${CROP_CLASSES[bCrop]}`}
            style={{ objectPosition: `${bFocalX}% ${bFocalY}%` }}
          />
          <div
            className="absolute inset-0"
            style={{ backgroundColor: b.backgroundColor || '#05050A', opacity: bOverlayOpacity }}
          />
        </div>
        <div className={`relative z-10 mx-auto flex h-full w-full max-w-5xl flex-col justify-center px-6 sm:px-8 lg:px-12 pointer-events-none ${ALIGN_CLASSES[bAlignment]}`}>
          {hasSchedule && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#0A0A0F]/80 backdrop-blur text-[10px] font-semibold text-[#ECC86A] mb-3">
              <Clock className="w-3 h-3" />
              {b.startDate && b.endDate ? (
                <span>Limited offer · {new Date(b.startDate).toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN')} to {new Date(b.endDate).toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN')}</span>
              ) : (
                <span>{b.endDate ? `Offer ends ${new Date(b.endDate).toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN')}` : `Starts ${new Date(b.startDate as string).toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN')}`}</span>
              )}
            </div>
          )}
          <h2 className={`font-serif font-bold mb-2 tracking-tight ${FONT_CLASSES[bFont]}`} style={{ color: bTextColor }}>{b.title}</h2>
          {b.subtitle && (
            <p className={`mb-6 max-w-md text-sm leading-relaxed sm:text-base ${ALIGN_CLASSES[bAlignment]}`} style={{ color: bTextColor }}>{b.subtitle}</p>
          )}
          <a
            href={b.ctaHref}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-sm transition-opacity hover:opacity-90 pointer-events-auto"
            style={{ backgroundColor: b.buttonBgColor || '#D4AF37', color: b.buttonTextColor || '#08080A' }}
          >
            {b.ctaLabel} <ChevronRight className="w-4 h-4 ml-1" />
          </a>
        </div>
      </div>
    );
  };

  return (
    <section
      ref={slideRef}
      className="relative w-full overflow-hidden bg-[#0A0A0F] border-y border-[#1A1A26]"
      style={{ touchAction: 'pan-y' }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerCancel}
      onClickCapture={handleClickCapture}
      role="region"
      aria-roledescription="carousel"
      aria-label="Promotional banners"
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {effectiveBanners.length > 1
          ? `Slide ${activeIndex + 1} of ${effectiveBanners.length}: ${banner.title}`
          : ''}
      </div>

      {transition === 'slide' ? (
        <div className="relative h-64 sm:h-80 lg:h-96 w-full overflow-hidden">
          <div
            className="flex h-full"
            style={{
              transform: `translateX(-${activeIndex * 100}%)`,
              transition: reducedMotion ? 'none' : 'transform 0.6s ease-in-out',
            }}
          >
            {effectiveBanners.map((b) => (
              <div key={String(b.id)} className="h-full w-full shrink-0">
                {renderSlide(b)}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="relative h-64 sm:h-80 lg:h-96 w-full overflow-hidden">
          {effectiveBanners.map((b, i) => {
            const isActive = i === activeIndex;
            const zoomStyle: React.CSSProperties =
              transition === 'zoom'
                ? {
                    opacity: isActive ? 1 : 0,
                    transform: isActive ? 'scale(1)' : 'scale(1.06)',
                    transition: 'transform 0.6s ease-in-out, opacity 0.6s ease-in-out',
                  }
                : {
                    opacity: isActive ? 1 : 0,
                    transition: 'opacity 0.6s ease-in-out',
                  };
            return (
              <div
                key={String(b.id)}
                className="absolute inset-0 h-full w-full"
                style={{ ...zoomStyle, pointerEvents: isActive ? 'auto' : 'none', zIndex: isActive ? 1 : 0 }}
                aria-hidden={isActive ? undefined : true}
              >
                {renderSlide(b)}
              </div>
            );
          })}
        </div>
      )}

      {showControls && (
        <div className="absolute inset-0 flex items-center justify-between px-4 sm:px-6 py-4 pointer-events-none">
          <button
            type="button"
            onClick={prev}
            className="relative z-20 pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#0A0A0F]/80 backdrop-blur text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A] transition-colors"
            aria-label={t.prev}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={next}
            className="relative z-20 pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#0A0A0F]/80 backdrop-blur text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A] transition-colors"
            aria-label={t.next}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {showControls && (
        <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex gap-1 z-20 pointer-events-auto">
          {effectiveBanners.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              className="group inline-flex h-11 w-11 items-center justify-center rounded-full"
              aria-label={`Slide ${i + 1}`}
              aria-current={i === activeIndex ? 'true' : undefined}
            >
              <span
                className={`block h-2 rounded-full transition-all ${
                  i === activeIndex ? 'bg-[#D4AF37] w-6' : 'bg-[#D4AF37]/30 group-hover:bg-[#D4AF37]/60 w-2'
                }`}
              />
            </button>
          ))}
        </div>
      )}

      {showControls && !reducedMotion && (
        <div className="absolute top-4 left-6 z-20 flex min-h-11 items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0A0A0F]/80 backdrop-blur border border-[#1A1A26]">
          {isPaused ? (
            <button type="button" onClick={() => setIsPaused(false)} className="inline-flex min-h-11 items-center gap-1 text-[10px] text-[#B8B8C8] hover:text-white" aria-label="Resume autoplay">
              <Play className="w-3 h-3" />
              <span>Resume</span>
            </button>
          ) : (
            <button type="button" onClick={() => setIsPaused(true)} className="inline-flex min-h-11 items-center gap-1 text-[10px] text-[#B8B8C8] hover:text-white" aria-label="Pause autoplay">
              <Pause className="w-3 h-3" />
              <span>Pause</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export { isBannerActive as default_isBannerActive };
