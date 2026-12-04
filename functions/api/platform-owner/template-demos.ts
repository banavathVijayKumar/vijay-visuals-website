// ============================================================================
// GET /api/platform-owner/template-demos — OWNER LIST ALL TEMPLATE DEMOS
// Returns demo configuration for all 36 templates.
// Server-side authorization: requireOwner (singleton platform_owner D1 row).
// ============================================================================

import { requireOwner } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
} from '../_shared';

// Canonical demo_slug mapping from TEMPLATES_DATA (src/lib/templatesData.ts)
const CANONICAL_DEMO_SLUGS: Record<string, string> = {
  'grocery-store': 'krishna-grocery',
  'supermarket': 'megamart-super',
  'clothing-store': 'vastra-clothing',
  'fashion-boutique': 'vogue-couture',
  'mobile-store': 'apex-mobiles',
  'electronics-store': 'electrovision',
  'medical-store': 'sanjeevani-medico',
  'pharmacy': 'auracare-pharmacy',
  'hospital-clinic': 'prana-hospital',
  'restaurant': 'royal-feast',
  'cloud-kitchen': 'spiceroute-kitchen',
  'hotel': 'grand-heritage',
  'bakery': 'velvet-bakery',
  'jewellery-store': 'kalyan-jewelry',
  'photography-studio': 'portrait-business',
  'video-editing-studio': 'creator-portfolio',
  'wedding-photography': 'wedding-photography-business',
  'event-management': 'shree-utsav',
  'real-estate': 'apex-properties',
  'automobile-showroom': 'speedcraft-cars',
  'bike-garage': 'motofix-garage',
  'beauty-salon': 'luxe-salon',
  'spa-wellness': 'ananda-spa',
  'gym-fitness': 'spartan-fitness',
  'education-coaching': 'chanakya-academy',
  'travel-agency': 'wanderlust-travel',
  'furniture-store': 'teakwood-furniture',
  'interior-design': 'sylvan-interiors',
  'hardware-store': 'buildtech-hardware',
  'pet-store': 'happypaws-pets',
  'organic-farming': 'dharti-organic',
  'dairy-business': 'prakriti-dairy',
  'florist-gift-store': 'blossom-petals',
  'legal-financial': 'nyaya-legal',
  'digital-marketing': 'elevate-marketing',
  'custom-business': 'custom-portal',
};

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    // Fetch all demo configs from DB
    const rows = await env.DB.prepare(
      `SELECT template_id, demo_active, demo_slug, demo_website_id, updated_at
       FROM template_demo_config`
    ).all<{
      template_id: string;
      demo_active: number;
      demo_slug: string;
      demo_website_id?: string;
      updated_at?: string;
    }>();

    const dbConfigs = new Map(
      (rows.results || []).map((r) => [r.template_id, r])
    );

    // Build response for all 36 canonical templates
    const demos = Object.entries(CANONICAL_DEMO_SLUGS).map(([templateId, canonicalSlug]) => {
      const dbRow = dbConfigs.get(templateId);
      const demoActive = dbRow ? Boolean(dbRow.demo_active) : false;
      const demoSlug = dbRow?.demo_slug || canonicalSlug;
      const demoUrl = demoActive && demoSlug ? `/demo/${demoSlug}` : null;

      return {
        templateId,
        demoActive,
        demoSlug,
        demoWebsiteId: dbRow?.demo_website_id || null,
        demoUrl,
        updatedAt: dbRow?.updated_at || null,
      };
    });

    return jsonResponse({
      ok: true,
      demos,
    });
  } catch {
    return errorJson('Unable to load template demos.', 500);
  }
}