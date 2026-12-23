// ============================================================================
// GET /api/templates — Public Template Catalogue
// Returns the verified frontend template catalogue (src/lib/templatesData.ts)
// enriched with visual asset paths and approved package metadata.
// ============================================================================

import { handleOptions, json } from './_shared';
import {
  getTemplateEffectivePackage,
} from '../../src/lib/templatePackageMapping';
import {
  TEMPLATES_DATA,
  TEMPLATE_CLAIM_DISCLOSURE,
  type BusinessTemplate,
} from '../../src/lib/templatesData';
import { getTemplateVisual } from '../../src/lib/templateVisuals';

export function onRequestOptions(): Promise<Response> {
  return Promise.resolve(handleOptions());
}

export async function onRequestGet(): Promise<Response> {
  const sourceTemplates = Array.isArray(TEMPLATES_DATA) ? TEMPLATES_DATA : [];
  const templates = sourceTemplates
    .map((t: BusinessTemplate) => {
      const id = String(t.id || '').trim();
      const name = String(t.name || '').trim();
      const demoSlug = String(t.demo_slug || '').trim();
      if (!id || !name || !demoSlug) return null;

      const visual = getTemplateVisual(id);
      const effectivePkg = getTemplateEffectivePackage(id);

      return {
        id,
        name,
        name_te: String(t.name_te || ''),
        name_hi: String(t.name_hi || ''),
        category: String(t.category || ''),
        description: String(t.description || ''),
        badge: String(t.badge || ''),
        accent_color: String(t.accent_color || ''),
        preview_bg: String(t.preview_bg || ''),
        features: Array.isArray(t.features) ? t.features.map((f) => String(f)) : [],
        demo_slug: demoSlug,
        package_code: effectivePkg?.packageCode ?? null,
        package_name: effectivePkg?.packageName ?? null,
        recommended_upgrade_code: effectivePkg?.recommendedUpgradeCode ?? null,
        assets: {
          hero: visual.hero,
          gallery: [...visual.gallery],
          logo: visual.logo,
        },
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (templates.length === 0) {
    return json(
      {
        ok: false,
        error: 'Template catalogue is unavailable.',
      },
      503
    );
  }

  return json(
    {
      ok: true,
      count: templates.length,
      templates,
      disclosure: TEMPLATE_CLAIM_DISCLOSURE,
      source: 'src/lib/templatesData.ts',
    },
    200
  );
}
