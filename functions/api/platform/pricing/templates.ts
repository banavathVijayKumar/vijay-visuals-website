// ============================================================================
// GET /api/platform/pricing/templates — Available Website Templates with Prices
// ============================================================================

import { PagesContext, errorJson, json } from '../../_shared';
import { TEMPLATES_DATA } from '../../../../src/lib/templatesData';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) {
    return json({
      templates: TEMPLATES_DATA.map((t) => templateToResponse(t)),
      notice: 'Database binding is not configured. Showing built-in templates at no extra charge.',
    });
  }

  let templates: Array<{
    id: string;
    name: string;
    category: string;
    description: string;
    previewImageUrl: string;
    sections: string[];
    included: boolean;
    active: boolean;
    priceInr: number;
  }>;

  try {
    const rows = await env.DB.prepare(
      `SELECT id, name, category, description, preview_image_url, default_sections_json, is_active
       FROM website_templates WHERE is_active = 1 ORDER BY name ASC`
    ).all<{
      id: string;
      name: string;
      category: string;
      description: string;
      preview_image_url: string;
      default_sections_json: string;
      is_active: number;
    }>();

    templates = (rows.results || []).map((row) => {
      let sections: string[] = [];
      try {
        sections = JSON.parse(row.default_sections_json || '[]');
      } catch {
        sections = [];
      }
      return {
        id: row.id,
        name: row.name,
        category: row.category,
        description: row.description,
        previewImageUrl: row.preview_image_url,
        sections,
        included: true,
        active: Boolean(row.is_active),
        priceInr: 0,
      };
    });
  } catch {
    templates = TEMPLATES_DATA.map((t) => templateToResponse(t));
  }

  return json({
    templates,
    notice: 'Templates shown are included at no extra charge with selected packages. Premium templates may carry additional one-time pricing.',
  });
}

function templateToResponse(t: { id: string; name: string; category: string; description: string; preview_bg: string; features: string[] }) {
  return {
    id: t.id,
    name: t.name,
    category: t.category,
    description: t.description,
    previewImageUrl: t.preview_bg,
    sections: t.features,
    included: true,
    active: true,
    priceInr: 0,
  };
}