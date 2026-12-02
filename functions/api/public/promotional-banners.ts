// ============================================================================
// GET /api/public/promotional-banners — PUBLIC ACTIVE BANNERS
// Returns only active, non-expired promotional banners for the homepage slider.
// No authentication required. Used by BannerSlider component.
// ============================================================================

import {
  PagesContext,
  handleOptions,
  jsonResponse,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';

interface PublicBanner {
  id: number;
  title: string;
  subtitle?: string;
  imageUrl: string;
  ctaLabel: string;
  ctaHref: string;
  isDraft: boolean;
}

function isBannerActive(b: { start_date?: string | null; end_date?: string | null; active: number | boolean; is_draft?: number | boolean }): boolean {
  if (!b.active) return false;
  if (b.is_draft) return false;
  const now = new Date();
  if (b.start_date && new Date(b.start_date) > now) return false;
  if (b.end_date && new Date(b.end_date) < now) return false;
  return true;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  if (!context.env.DB) return jsonResponse({ banners: [] });

  try {
    const res = await context.env.DB.prepare(
      `SELECT id, title, subtitle, image_url, cta_label, cta_href,
              start_date, end_date, active, is_draft, display_order
       FROM platform_promotional_banners
       ORDER BY display_order ASC, created_at DESC`
    ).all<{
      id: number;
      title: string;
      subtitle?: string | null;
      image_url: string;
      cta_label: string;
      cta_href: string;
      start_date?: string | null;
      end_date?: string | null;
      active: number | boolean;
      is_draft?: number | boolean;
      display_order: number;
    }>();

    const banners: PublicBanner[] = (res.results || [])
      .filter(isBannerActive)
      .map((r) => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle || undefined,
        imageUrl: r.image_url,
        ctaLabel: r.cta_label,
        ctaHref: r.cta_href,
        isDraft: Boolean(r.is_draft),
      }));

    return jsonResponse({ banners });
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ banners: [] });
    return jsonResponse({ banners: [] });
  }
}
