// ============================================================================
// FREE TEMPLATE → CATALOGUE DESIGN MAPPING
// The free plan SKUs returned by /api/platform/pricing/templates use D1
// website_templates IDs (tpl-*). The builder and sales catalogue use
// TEMPLATES_DATA slugs. This explicit map is the only supported bridge, so an
// unknown free SKU always fails visibly instead of silently loading a
// different design.
// ============================================================================

export const FREE_TEMPLATE_CATALOG_MAP: Readonly<Record<string, string>> = {
  'tpl-b2b-wholesale': 'supermarket',
  'tpl-beauty-salon': 'beauty-salon',
  'tpl-cafe-bakery': 'bakery',
  'tpl-clothing-store': 'clothing-store',
  'tpl-grocery-mart': 'grocery-store',
  'tpl-gym-fitness': 'gym-fitness',
  'tpl-local-services': 'hospital-clinic',
  'tpl-photography': 'photography-studio',
  'tpl-real-estate': 'real-estate',
  'tpl-restaurant-cafe': 'cloud-kitchen',
  'tpl-restaurant': 'restaurant',
  'tpl-retail-boutique': 'fashion-boutique',
  'tpl-small-business': 'custom-business',
};

export const FREE_TEMPLATE_COUNT = Object.keys(FREE_TEMPLATE_CATALOG_MAP).length;

/** Returns the catalogue design slug for a free tpl-* SKU, or ''. */
export function catalogTemplateForFreePlan(planId: string): string {
  return FREE_TEMPLATE_CATALOG_MAP[String(planId || '').trim().toLowerCase()] || '';
}
