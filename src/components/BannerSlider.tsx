import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Pause, Clock } from 'lucide-react';
import { apiFetch } from '../lib/api';

export interface PromoBanner {
  id: string | number;
  title: string;
  subtitle?: string;
  imageUrl: string;
  ctaLabel: string;
  ctaHref: string;
  startDate?: string;
  endDate?: string;
  active: boolean;
  isDraft?: boolean;
}

function isBannerActive(banner: PromoBanner): boolean {
  if (!banner.active) return false;
  if (banner.isDraft) return false;
  const now = new Date();
  if (banner.startDate && new Date(banner.startDate) > now) return false;
  if (banner.endDate && new Date(banner.endDate) < now) return false;
  return true;
}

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

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    return () => media.removeEventListener('change', () => setReducedMotion(media.matches));
  }, []);

  useEffect(() => {
    if (!fetchFromApi) return;
    let cancelled = false;
    setApiLoading(true);
    apiFetch<{ banners: PromoBanner[] }>('/api/public/promotional-banners')
      .then((res) => {
        if (cancelled) return;
        const banners = (res.banners || []).filter(isBannerActive);
        setApiBanners(banners);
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

  const effectiveBanners = providedBanners || (apiLoading ? [] : apiBanners.length > 0 ? apiBanners : []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const startTimer = useCallback(() => {
    if (isPaused || isHovered || reducedMotion || effectiveBanners.length < 2) return;
    clearTimer();
    timerRef.current = setTimeout(() => {
      setActiveIndex((i) => (i + 1) % effectiveBanners.length);
    }, 5000);
  }, [isPaused, isHovered, reducedMotion, effectiveBanners.length, clearTimer]);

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

  if (effectiveBanners.length === 0) return null;

  const banner = effectiveBanners[activeIndex];
  const t = lang === 'te' ? { prev: 'ముందు', next: 'తరువాత', play: 'ప్లే', pause: 'స్థ القهوة' } : { prev: 'Previous', next: 'Next', play: 'Play', pause: 'Pause' };

  return (
    <section
      ref={slideRef}
      className="relative w-full overflow-hidden bg-[#0A0A0F] border-y border-[#1A1A26]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onPointerDown={() => setIsPaused(true)}
      onPointerUp={() => setIsPaused(false)}
    >
      <div
        className="relative h-64 sm:h-80 lg:h-96 w-full overflow-hidden"
        style={{ transform: `translateX(-${activeIndex * 100}%)`, transition: reducedMotion ? 'none' : 'transform 0.6s ease-in-out' }}
      >
        {effectiveBanners.map((b, i) => (
          <div
            key={String(b.id)}
            className="flex shrink-0 w-full h-full items-center justify-center relative"
          >
            <div className="absolute inset-0 w-full h-full">
              <img
                src={b.imageUrl}
                alt={b.title}
                width={1920}
                height={600}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover opacity-70"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#05050A] via-[#05050A]/60 to-transparent" />
            </div>
            <div className="relative z-10 max-w-5xl mx-auto px-6 sm:px-8 lg:px-12 h-full flex flex-col justify-center pointer-events-none">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#0A0A0F]/80 backdrop-blur text-[10px] font-semibold text-[#ECC86A] mb-3">
                <Clock className="w-3 h-3" />
                {b.startDate && b.endDate && (
                  <span>Limited offer · {new Date(b.startDate).toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN')} to {new Date(b.endDate).toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN')}</span>
                )}
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-serif font-bold text-white mb-2 tracking-tight">{b.title}</h2>
              {b.subtitle && (
                <p className="text-sm sm:text-base text-[#B8B8C8] mb-6 max-w-md leading-relaxed">{b.subtitle}</p>
              )}
              <a href={b.ctaHref} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-sm hover:bg-[#ECC86A] transition-colors pointer-events-auto">
                {b.ctaLabel} <ChevronRight className="w-4 h-4 ml-1" />
              </a>
            </div>
          </div>
        ))}
      </div>

      {effectiveBanners.length > 1 && (
        <div className="absolute inset-0 flex items-center justify-between px-4 sm:px-6 py-4 pointer-events-none">
          <button
            type="button"
            onClick={prev}
            className="relative z-20 pointer-events-auto p-2 rounded-full bg-[#0A0A0F]/80 backdrop-blur text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label={t.prev}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={next}
            className="relative z-20 pointer-events-auto p-2 rounded-full bg-[#0A0A0F]/80 backdrop-blur text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label={t.next}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {effectiveBanners.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-20 pointer-events-auto">
          {effectiveBanners.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              className={`w-2 h-2 rounded-full transition-all ${
                i === activeIndex ? 'bg-[#D4AF37] w-6' : 'bg-[#D4AF37]/30 hover:bg-[#D4AF37]/60'
              }`}
              aria-label={`Slide ${i + 1}`}
            />
          ))}
        </div>
      )}

      <div className="absolute top-4 left-6 z-20 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0A0A0F]/80 backdrop-blur border border-[#1A1A26]">
        {isPaused ? (
          <button type="button" onClick={() => setIsPaused(false)} className="flex items-center gap-1 text-[10px] text-[#B8B8C8] hover:text-white" aria-label="Resume autoplay">
            <Play className="w-3 h-3" />
            <span>Resume</span>
          </button>
        ) : (
          <button type="button" onClick={() => setIsPaused(true)} className="flex items-center gap-1 text-[10px] text-[#B8B8C8] hover:text-white" aria-label="Pause autoplay">
            <Pause className="w-3 h-3" />
            <span>Pause</span>
          </button>
        )}
      </div>
    </section>
  );
}

export { isBannerActive };
