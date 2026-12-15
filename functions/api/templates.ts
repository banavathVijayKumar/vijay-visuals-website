// ============================================================================
// GET /api/templates — Public Template Catalogue
// Returns the full list of available website templates with metadata.
// ============================================================================

import { PagesContext, json } from './_shared';
import { TEMPLATES_DATA, type BusinessTemplate } from '../../src/lib/templatesData';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;

  // If D1 is available, try to fetch from database first
  if (env.DB) {
    try {
      const rows = await env.DB.prepare(
        `SELECT id, name, name_te, name_hi, category, description, badge, accent_color, preview_bg, features_json, demo_slug
         FROM website_templates WHERE is_active = 1 ORDER BY name ASC`
      ).all<{
        id: string;
        name: string;
        name_te: string;
        name_hi: string;
        category: string;
        description: string;
        badge: string;
        accent_color: string;
        preview_bg: string;
        features_json: string;
        demo_slug: string;
      }>();

      if (rows.results && rows.results.length > 0) {
        const templates = rows.results.map((row) => {
          let features: string[] = [];
          try {
            features = JSON.parse(row.features_json || '[]');
          } catch {
            features = [];
          }
          return {
            id: row.id,
            name: row.name,
            name_te: row.name_te,
            name_hi: row.name_hi,
            category: row.category,
            description: row.description,
            badge: row.badge,
            accent_color: row.accent_color,
            preview_bg: row.preview_bg,
            features,
            demo_slug: row.demo_slug,
          };
        });

        return json({ templates });
      }
    } catch {
      // Fall through to built-in data
    }
  }

  // Fallback to built-in template data
  const templates = TEMPLATES_DATA.map((t: BusinessTemplate) => ({
    id: t.id,
    name: t.name,
    name_te: t.name_te,
    name_hi: t.name_hi,
    category: t.category,
    description: t.description,
    badge: t.badge,
    accent_color: t.accent_color,
    preview_bg: t.preview_bg,
    features: t.features,
    demo_slug: t.demo_slug,
  }));

  return json({ templates });
}