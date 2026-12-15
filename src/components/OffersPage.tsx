import React from 'react';
import { ArrowRight, ChevronRight, Clock, Sparkles, Tag } from 'lucide-react';
import { Lang, getI18n } from '../data/content';

interface OffersPageProps {
  lang: Lang;
  onNavigate: (view: string) => void;
}

const OFFERS = [
  {
    id: 'offer-starter-preview',
    title: 'Starter Preview Package — ₹50',
    subtitle: 'Preview one Basic template website before upgrading to a full published website.',
    imageUrl: '/assets/images/store_fashion_royal_1795055802960.jpg',
    ctaLabel: 'Choose a Template',
    ctaHref: '/#templates',
    startDate: '2026-12-01',
    endDate: '2027-03-31',
    active: true,
  },
  {
    id: 'offer-starter-website',
    title: 'Starter Website — ₹2,999',
    subtitle: 'Mobile-responsive business website across 49 templates — 13 Free + 36 Premium.',
    imageUrl: '/assets/images/store_grocery_organic_1795055803860.jpg',
    ctaLabel: 'View Packages',
    ctaHref: '/#packages',
    startDate: '2026-12-01',
    endDate: '2027-06-30',
    active: true,
  },
];

function isOfferActive(offer: typeof OFFERS[number]): boolean {
  if (!offer.active) return false;
  const now = new Date();
  if (offer.startDate && new Date(offer.startDate) > now) return false;
  if (offer.endDate && new Date(offer.endDate) < now) return false;
  return true;
}

export function OffersPage({ lang, onNavigate }: OffersPageProps) {
  const t = getI18n(lang);
  const activeOffers = OFFERS.filter(isOfferActive);

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Home</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">Offers</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto px-6 sm:px-8 py-12">
        <p className="text-sm text-[#8E8EA2] mb-10">
          Real, time-bound promotions. No fake countdowns, fake discounts or misleading claims. Expired offers are automatically removed.
        </p>

        {activeOffers.length === 0 ? (
          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-12 text-center text-[#B8B8C8]">
            <Clock className="w-8 h-8 mx-auto mb-3 text-[#6B6B84]" />
            <h3 className="text-white font-medium mb-2">No active offers</h3>
            <p>Check back soon for new promotions.</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {activeOffers.map((offer) => (
              <article
                key={offer.id}
                className="relative h-64 rounded-xl overflow-hidden border border-[#242433] bg-[#0A0A0F] group"
              >
                <div className="absolute inset-0 w-full h-full">
                  <img
                    src={offer.imageUrl}
                    alt={offer.title}
                    width={600}
                    height={400}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover opacity-60 group-hover:opacity-70 transition-opacity duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#060609] via-[#060609]/60 to-transparent" />
                </div>
                <div className="absolute bottom-0 left-0 right-0 p-5 bg-gradient-to-t from-[#060609]/95 to-transparent">
                  <div className="flex items-center gap-2 mb-3">
                    <Tag className="w-3.5 h-3.5 text-[#ECC86A]" />
                    <span className="text-[10px] font-semibold text-[#ECC86A]">Active Offer</span>
                  </div>
                  <h3 className="text-base font-bold text-white mb-1">{offer.title}</h3>
                  <p className="text-xs text-[#8E8EA2] mb-4 line-clamp-2">{offer.subtitle}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#6B6B84]">
                      {new Date(offer.startDate!).toLocaleDateString()} — {new Date(offer.endDate!).toLocaleDateString()}
                    </span>
                    <a
                      href={offer.ctaHref}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#08080A] text-xs font-bold hover:bg-[#ECC86A] transition-colors"
                    >
                      {offer.ctaLabel} <ChevronRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
