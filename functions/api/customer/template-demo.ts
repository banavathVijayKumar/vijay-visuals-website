// ============================================================================
// GET /api/customer/template-demo/:templateId — PUBLIC TEMPLATE DEMO CONFIG
// Returns demo configuration for a template: whether the demo is active,
// the demo slug, and the demo website id (if linked to a published site).
// No authentication required. Demos are client-side rendered from TEMPLATES_DATA.
// No customer prices are activated just to make demos visible.
// ============================================================================

import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
} from '../_shared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const templateId = url.pathname.split('/').pop() || '';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(templateId)) {
    return errorJson('Invalid template identifier.', 400);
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
