// ============================================================================
// Restaurant menu categories — list / create (tenant-scoped, owner-editable)
// GET  /api/saas/restaurant/:id/categories
// POST /api/saas/restaurant/:id/categories
// ============================================================================

import { requireUser } from '../../../_auth';
import {
  PagesContext,
  CloudflareEnv,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
} from '../../../_shared';
import { isMissingTableError } from '../../../_tenantAccess';
import { getSaasEntitlementStatus, saasEntitlementDeniedResponse } from '../../../_saasEntitlements';

async function resolveTenantId(env: CloudflareEnv, ownerUserId: string): Promise<number | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(`SELECT id FROM tenants WHERE owner_id = ? LIMIT 1`)
      .bind(ownerUserId).first<{ id: number }>();
    return row?.id ?? null;
  } catch {
    return null;
  }
}

function mapCategory(row: Record<string, any>) {
  return { id: row.id, name: row.category_name, displayOrder: Number(row.display_order) || 0, isActive: Boolean(row.is_active) };
}

export async function onRequestOptions(): Promise<Response> {
  const { handleOptions } = await import('../../../_shared');
  return handleOptions();
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return jsonResponse({ error: 'Database binding is not configured.' }, 503);

  const segments = new URL(request.url).pathname.split('/').filter(Boolean);
  const restaurantId = segments[segments.indexOf('restaurant') + 1];
  if (!restaurantId) return jsonResponse({ error: 'Not found.' }, 404);

  const tenantId = await resolveTenantId(env, auth.user.id);
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId ?? -1, 'restaurant-menu');
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'restaurant-menu');

  if (tenantId === null) return jsonResponse({ error: 'No tenant associated with this account.', code: 'NO_TENANT' }, 403);

  try {
    const restaurant = await env.DB.prepare(`SELECT id FROM saas_restaurants WHERE id = ? AND tenant_id = ? LIMIT 1`)
      .bind(restaurantId, tenantId).first<{ id: string }>();
    if (!restaurant) return jsonResponse({ error: 'Restaurant not found.' }, 404);
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ error: 'Restaurant storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    return jsonResponse({ error: 'Unable to load restaurant.' }, 500);
  }

  if (request.method === 'GET') {
    try {
      const res = await env.DB.prepare(`SELECT * FROM saas_restaurant_categories WHERE restaurant_id = ? ORDER BY display_order ASC, category_name ASC`)
        .bind(restaurantId).all<Record<string, any>>();
      return jsonResponse({ categories: (res.results || []).map(mapCategory) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ categories: [] }, 200);
      return jsonResponse({ error: 'Unable to load categories.' }, 500);
    }
  }

  if (request.method === 'POST') {
    let body: { categoryName?: string; displayOrder?: number; isActive?: boolean };
    try {
      const parsed = await parseJsonBody<typeof body>(request);
      if (!parsed) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
      body = parsed;
    } catch {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    const name = sanitizeText(body.categoryName || '', 120).trim();
    if (!name) return jsonResponse({ error: 'Category name is required.' }, 400);
    const id = `cat_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    try {
      const max = await env.DB.prepare(`SELECT COALESCE(MAX(display_order), 0) AS m FROM saas_restaurant_categories WHERE restaurant_id = ?`)
        .bind(restaurantId).first<{ m: number }>();
      const order = Math.max(0, Number(body.displayOrder ?? (max?.m ?? 0)) + 1);
      await env.DB.prepare(
        `INSERT INTO saas_restaurant_categories (id, tenant_id, restaurant_id, category_name, display_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))`
      ).bind(id, tenantId, restaurantId, name, order).run();
      return jsonResponse({ category: { id, name, displayOrder: order, isActive: true }, message: 'Category added successfully.' }, 201);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Category storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to add category.' }, 500);
    }
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
