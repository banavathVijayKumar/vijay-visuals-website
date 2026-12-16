// ============================================================================
// GET /api/customer/template-demo/[demoSlug] — PUBLIC TEMPLATE DEMO CONFIG
// Resolves demo configuration by canonical demo_slug from TEMPLATES_DATA.
// No authentication required. Demos are client-side rendered from TEMPLATES_DATA.
// No customer prices are activated just to make demos visible.
// ============================================================================

import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
} from '../../_shared';

// Reverse mapping: demo_slug -> template_id (from TEMPLATES_DATA)
const VALID_DEMO_SLUGS: Record<string, string> = {
  'krishna-grocery': 'grocery-store',
  'megamart-super': 'supermarket',
  'vastra-clothing': 'clothing-store',
  'vogue-couture': 'fashion-boutique',
  'apex-mobiles': 'mobile-store',
  'electrovision': 'electronics-store',
  'sanjeevani-medico': 'medical-store',
  'auracare-pharmacy': 'pharmacy',
  'prana-hospital': 'hospital-clinic',
  'royal-feast': 'restaurant',
  'spiceroute-kitchen': 'cloud-kitchen',
  'grand-heritage': 'hotel',
  'velvet-bakery': 'bakery',
  'kalyan-jewelry': 'jewellery-store',
  'portrait-business': 'photography-studio',
  'creator-portfolio': 'video-editing-studio',
  'wedding-photography-business': 'wedding-photography',
  'shree-utsav': 'event-management',
  'apex-properties': 'real-estate',
  'speedcraft-cars': 'automobile-showroom',
  'motofix-garage': 'bike-garage',
  'luxe-salon': 'beauty-salon',
  'ananda-spa': 'spa-wellness',
  'spartan-fitness': 'gym-fitness',
  'chanakya-academy': 'education-coaching',
  'wanderlust-travel': 'travel-agency',
  'teakwood-furniture': 'furniture-store',
  'sylvan-interiors': 'interior-design',
  'buildtech-hardware': 'hardware-store',
  'happypaws-pets': 'pet-store',
  'dharti-organic': 'organic-farming',
  'prakriti-dairy': 'dairy-business',
  'blossom-petals': 'florist-gift-store',
  'nyaya-legal': 'legal-financial',
  'elevate-marketing': 'digital-marketing',
  'custom-portal': 'custom-business',
  'dhobi-laundry': 'laundry-dry-cleaning',
  'paws-tails-grooming': 'pet-grooming',
  'shine-auto-care': 'car-wash-detailing',
  'sylvan-spaces': 'interior-design-studio',
  'apex-architects': 'architecture-firm',
  'royal-events': 'event-planning',
  'spicetrail-catering': 'catering-service',
  'streetbite-truck': 'food-truck',
  'frosty-spoon': 'ice-cream-parlour',
  'mishti-hub': 'sweet-shop',
  'chai-point': 'tea-stall',
  'fresh-squeeze': 'juice-bar',
  'bean-brew-cafe': 'coffee-shop',
};

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const pathParts = url.pathname.split('/');
  const demoSlug = pathParts[pathParts.length - 1] || '';

  if (!demoSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(demoSlug)) {
    return errorJson('Invalid demo slug.', 400);
  }

  const templateId = VALID_DEMO_SLUGS[demoSlug];
  if (!templateId) {
    return errorJson('Template demo configuration not found.', 404);
  }

  try {
    const row = await env.DB.prepare(
      `SELECT template_id, demo_active, demo_slug, demo_website_id, updated_at
       FROM template_demo_config
       WHERE template_id = ? LIMIT 1`
    )
      .bind(templateId)
      .first<{
        template_id: string;
        demo_active: number;
        demo_slug: string;
        demo_website_id?: string;
        updated_at?: string;
      }>();

    if (!row) {
      return errorJson('Template demo configuration not found.', 404);
    }

    return jsonResponse({
      ok: true,
      templateId: row.template_id,
      demoActive: Boolean(row.demo_active),
      demoSlug: row.demo_slug || null,
      demoWebsiteId: row.demo_website_id || null,
      demoUrl: row.demo_active && row.demo_slug
        ? `/demo/${row.demo_slug}`
        : null,
      updatedAt: row.updated_at || null,
      message: row.demo_active
        ? 'Live demo is available for this template.'
        : 'Demo is not yet activated by the Platform Owner.',
    });
  } catch {
    return errorJson('Unable to load demo configuration.', 500);
  }
}