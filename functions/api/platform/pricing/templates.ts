// ============================================================================
// GET /api/platform/pricing/templates — Available Website Templates with Prices
// ============================================================================

import { PagesContext, errorJson, json } from '../../_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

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

  const templates = (rows.results || []).map((row: { id: string; name: string; category: string; description: string; preview_image_url: string; default_sections_json: string; is_active: number }) => {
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

  return json({
    templates,
    notice: 'Templates shown are included at no extra charge with selected packages. Premium templates may carry additional one-time pricing.',
  });
}