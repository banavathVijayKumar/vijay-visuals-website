import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Pause } from 'lucide-react';

interface SecurityTrustSlide {
  id: string;
  imageUrl: string;
  imageAlt: string;
  headline: string;
  dialogueTe: string;
  supportingText: string;
}

interface SecurityTrustSliderProps {
  lang?: 'en' | 'te';
  autoAdvanceMs?: number;
}

const SLIDES: SecurityTrustSlide[] = [
  {
    id: 'business-control',
    imageUrl: '/templates/grocery-store/hero.jpg',
    imageAlt: 'A well-organized grocery storefront with neatly arranged products and clean signage',
    headline: 'Your Business. Your Control.',
    dialogueTe: '"మీ Business Website, Products, Orders — మీ నియంత్రణలోనే ఉంటాయి."',
    supportingText: 'మీ వ్యాపారం కోసం మీకంటూ ఒక ప్రత్యేకమైన డిజిటల్ గుర్తింపు.',
  },
  {
    id: 'security-privacy',
    imageUrl: '/templates/legal-financial/hero.jpg',
    imageAlt: 'A professional legal and financial services office with secure document handling',
    headline: 'Security & Privacy Matter',
    dialogueTe: '"మీ Business సమాచారాన్ని అనధికార యాక్సెస్ నుంచి రక్షించడానికి మేము భద్రతకు ప్రాధాన్యత ఇస్తాము."',
    supportingText: 'ప్రతి Customer Accountకు తగిన Access Control ఉండేలా మా లక్ష్యం.',
  },
  {
    id: 'honest-transparent',
    imageUrl: '/templates/automobile-showroom/hero.jpg',
    imageAlt: 'A clean premium automobile showroom with polished vehicles and bright lighting',
    headline: 'Honest. Reliable. Transparent.',
    dialogueTe: '"ఏ Online Platform‌కీ 100% Risk-Free అని హామీ ఉండదు. సమస్యలను తగ్గించడానికి, గుర్తించడానికి, పరిష్కరించడానికి మేము కృషి చేస్తాము."',
    supportingText: 'నిజాయితీ, పారదర్శకత, కస్టమర్ నమ్మకం — మా ప్రాధాన్యత.',
  },
];

export function SecurityTrustSlider({
  lang = 'en',
  autoAdvanceMs = 5500,
}: SecurityTrustSliderProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [touchStartX, setTouchStartX] = useState(0);
  const [touchEndX, setTouchEndX] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    return () => media.removeEventListener('change', () => setReducedMotion(media.matches));
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const startTimer = useCallback(() => {
    if (isPaused || isHovered || reducedMotion || SLIDES.length < 2) return;
    clearTimer();
    timerRef.current = setTimeout(() => {
      setActiveIndex((i) => (i + 1) % SLIDES.length);
    }, autoAdvanceMs);
  }, [isPaused, isHovered, reducedMotion, autoAdvanceMs, clearTimer]);

  useEffect(() => {
    startTimer();
    return clearTimer;
  }, [activeIndex, startTimer, clearTimer]);

  const next = useCallback(() => {
    setActiveIndex((i) => (i + 1) % SLIDES.length);
    setIsPaused(true);
    clearTimer();
  }, [clearTimer]);

  const prev = useCallback(() => {
    setActiveIndex((i) => (i - 1 + SLIDES.length) % SLIDES.length);
    setIsPaused(true);
    clearTimer();
  }, [clearTimer]);

  const goTo = useCallback((index: number) => {
    setActiveIndex(index);
    setIsPaused(true);
    clearTimer();
  }, [clearTimer]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      }
    },
    [prev, next]
  );

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    setTouchEndX(0);
    setTouchStartX(e.touches[0].clientX);
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    setTouchEndX(e.changedTouches[0].clientX);
  }, []);

  useEffect(() => {
    const threshold = 50;
    const diff = touchStartX - touchEndX;
    if (Math.abs(diff) > threshold) {
      if (diff > 0) next();
      else prev();
    }
  }, [touchStartX, touchEndX, next, prev]);

  const slide = SLIDES[activeIndex];
  const t =
    lang === 'te'
      ? { prev: 'ముందు', next: 'తరువాత', play: 'ప్లే', pause: 'స్థం', pauseAria: 'ఆపేయండి', playAria: 'చलించండి' }
      : { prev: 'Previous', next: 'Next', play: 'Play', pause: 'Pause', pauseAria: 'Pause autoplay', playAria: 'Resume autoplay' };

  return (
    <section
      ref={containerRef}
      id="security-trust"
      aria-label="Security and customer trust carousel"
      className="relative w-full overflow-hidden bg-[#050507] border-y border-[#14141e]/60"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onPointerDown={() => setIsPaused(true)}
      onPointerUp={() => setIsPaused(false)}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className="relative h-[500px] sm:h-[600px] lg:h-[700px] w-full overflow-hidden"
        style={{
          transform: `translateX(-${activeIndex * 100}%)`,
          transition: reducedMotion ? 'none' : 'transform 0.7s cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      >
        {SLIDES.map((s, i) => (
          <div
            key={s.id}
            className="flex shrink-0 w-full h-full items-center justify-center relative"
          >
            <div className="absolute inset-0 w-full h-full">
              <img
                src={s.imageUrl}
                alt={s.imageAlt}
                width={1920}
                height={700}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-center opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050507] via-[#050507]/50 to-[#050507]/10" />
            </div>
            <div className="relative z-10 max-w-5xl mx-auto px-6 sm:px-8 lg:px-12 h-full flex flex-col justify-center text-center pointer-events-none">
              <span
                className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border border-[#D4AF37]/30 bg-[#0A0A0F]/80 backdrop-blur-sm text-[10px] sm:text-xs font-semibold tracking-wider text-[#ECC86A] mb-4 block"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37]" />
                VIJAY VISUALS · Security & Trust
              </span>
              <h2
                className="text-3xl sm:text-4xl lg:text-5xl font-serif font-bold text-white mb-4 tracking-tight leading-tight"
              >
                {s.headline}
              </h2>
              <p
                className="text-xl sm:text-2xl italic text-[#D4AF37] mb-4 leading-relaxed max-w-2xl mx-auto"
                lang="te"
              >
                {s.dialogueTe}
              </p>
              <p className="text-sm sm:text-base text-[#B8B8C8] max-w-lg mx-auto leading-relaxed">
                {s.supportingText}
              </p>
            </div>
          </div>
        ))}
      </div>

      {SLIDES.length > 1 && (
        <div
          className="absolute inset-0 flex items-center justify-between px-4 sm:px-6 py-6 pointer-events-none"
          aria-hidden="true"
        >
          <button
            type="button"
            onClick={prev}
            className="relative z-20 pointer-events-auto p-3 sm:p-4 rounded-full bg-[#0A0A0F]/80 backdrop-blur-md border border-[#242433]/60 text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A] transition-all focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 focus:ring-offset-[#050507] disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label={t.prev}
            aria-controls="security-trust"
          >
            <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
          <button
            type="button"
            onClick={next}
            className="relative z-20 pointer-events-auto p-3 sm:p-4 rounded-full bg-[#0A0A0F]/80 backdrop-blur-md border border-[#242433]/60 text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A] transition-all focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 focus:ring-offset-[#050507] disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label={t.next}
            aria-controls="security-trust"
          >
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>
      )}

      {SLIDES.length > 1 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2.5 sm:gap-3 z-20 pointer-events-auto">
          {SLIDES.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              className="group inline-flex h-11 w-11 items-center justify-center rounded-full focus:outline-none focus:ring-2 focus-ring focus:ring-[#D4AF37] focus:ring-offset-1 focus:ring-offset-[#050507]"
              aria-label={`Slide ${i + 1}`}
              aria-current={i === activeIndex ? 'true' : 'false'}
            >
              <span
                className={`block h-2 rounded-full transition-all sm:h-2.5 ${
                  i === activeIndex ? 'w-6 bg-[#D4AF37] sm:w-8' : 'w-2 bg-[#D4AF37]/30 group-hover:bg-[#D4AF37]/60 sm:w-2.5'
                }`}
              />
            </button>
          ))}
        </div>
      )}

      <div
        className="absolute top-6 left-6 z-20 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0A0A0F]/80 backdrop-blur-md border border-[#1A1A26]"
      >
        {isPaused ? (
          <button
            type="button"
            onClick={() => setIsPaused(false)}
            className="inline-flex min-h-11 items-center gap-1.5 text-[10px] sm:text-xs text-[#B8B8C8] hover:text-white focus:outline-none focus:ring-1 focus:ring-[#D4AF37] rounded"
            aria-label={t.playAria}
          >
            <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>{t.play}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsPaused(true)}
            className="inline-flex min-h-11 items-center gap-1.5 text-[10px] sm:text-xs text-[#B8B8C8] hover:text-white focus:outline-none focus:ring-1 focus:ring-[#D4AF37] rounded"
            aria-label={t.pauseAria}
          >
            <Pause className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>{t.pause}</span>
          </button>
        )}
      </div>

      <style>{`
        @media (prefers-reduced-motion: reduce) {
          #security-trust [style*="transform"] {
            transition: none !important;
            animation: none !important;
          }
        }
      `}</style>
    </section>
  );
}
