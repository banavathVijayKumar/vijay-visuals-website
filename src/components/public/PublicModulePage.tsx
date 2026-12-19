// ============================================================================
// Generic public module page (/vcard/:id, /loyalty/:id, /restaurant/:id, /reviews/:id)
// Fetches the PUBLIC (unauthenticated) API and renders saved data only.
// ============================================================================

import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { VCardPreview, LoyaltyPreview, RestaurantPreview, ReviewsPreview, MissingData, type ReviewData, type GmbConnectionData, type RestaurantMenuCategory, type RestaurantMenuItem } from '../saas/previews';

export type PublicModuleType = 'vcard' | 'loyalty' | 'restaurant' | 'reviews';

export function PublicModulePage({ type, id }: { type: PublicModuleType; id: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setNotFound(false); setData(null);
    const run = async () => {
      try {
        let res: any;
        if (type === 'vcard') {
          res = await apiFetch<{ vcard: any }>(`/api/saas/vcards/public/${encodeURIComponent(id)}`);
        } else if (type === 'loyalty') {
          res = await apiFetch<{ program: any }>(`/api/saas/loyalty/programs/public/${encodeURIComponent(id)}`);
        } else if (type === 'restaurant') {
          res = await apiFetch<{ restaurant: any; categories: RestaurantMenuCategory[]; menuItems: RestaurantMenuItem[] }>(`/api/saas/restaurant/public/${encodeURIComponent(id)}`);
        } else {
          res = await apiFetch<{ reviews: ReviewData[] }>(`/api/saas/reviews/public/${encodeURIComponent(id)}`);
        }
        if (!cancelled) setData(res);
      } catch {
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [type, id]);

  const title = type === 'vcard' ? 'V-Card' : type === 'loyalty' ? 'Loyalty Program' : type === 'restaurant' ? 'Restaurant Menu' : 'Google Reviews';

  return (
    <div className="min-h-screen bg-neutral-100 px-4 py-10">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{title}</span>
          <a href="/saas-modules" className="text-xs font-medium text-neutral-600 hover:underline">← Back to dashboard</a>
        </div>
        {loading ? <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">Loading…</div> :
          notFound ? <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-700">This page is not available or has been unpublished.</div> :
          type === 'vcard' ? <VCardPreview vcard={data.vcard} /> :
          type === 'loyalty' ? <LoyaltyPreview program={data.program} /> :
          type === 'restaurant' ? <RestaurantPreview restaurant={data.restaurant} categories={data.categories} items={data.menuItems} /> :
          <ReviewsPreview connection={null} reviews={data.reviews} />}
      </div>
    </div>
  );
}
