// ============================================================================
// Update / delete a single restaurant menu category
// PATCH  /api/saas/restaurant/:id/categories/:categoryId
// DELETE /api/saas/restaurant/:id/categories/:categoryId
// ============================================================================

import { requireUser } from '../../../../_auth';
import {
  PagesContext,
  CloudflareEnv,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
} from '../../../../_shared';
import { isMissingTableError } from '../../../../_tenantAccess';
import { getSaasEntitlementStatus, saasEntitlementDeniedResponse } from '../../../../_saasEntitlements';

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

export async function onRequestOptions(): Promise<Response> {
  const { handleOptions } = await import('../../../../_shared');
  return handleOptions();
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return jsonResponse({ error: 'Database binding is not configured.' }, 503);

  const segments = new URL(request.url).pathname.split('/').filter(Boolean);
  const restaurantId = segments[segments.indexOf('restaurant') + 1];
  const categoryId = segments[segments.indexOf('categories') + 1];
  if (!restaurantId || !categoryId) return jsonResponse({ error: 'Not found.' }, 404);

  const tenantId = await resolveTenantId(env, auth.user.id);
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId ?? -1, 'restaurant-menu');
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'restaurant-menu');

  if (request.method === 'DELETE') {
    try {
      const res = await env.DB.prepare(`DELETE FROM saas_restaurant_categories WHERE id = ? AND restaurant_id = ? AND tenant_id = ?`)
        .bind(categoryId, restaurantId, tenantId).run();
      if ((res?.meta?.changes || 0) === 0) return jsonResponse({ error: 'Category not found.' }, 404);
      return jsonResponse({ categoryId, message: 'Category deleted successfully.' }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Category storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to delete category.' }, 500);
    }
  }

  if (request.method === 'PATCH') {
    let body: Record<string, unknown>;
    try {
      const parsed = await parseJsonBody<Record<string, unknown>>(request);
      if (!parsed) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
      body = parsed;
    } catch {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    const updates: string[] = [];
    const values: unknown[] = [];
    const setField = (col: string, val: unknown) => { updates.push(`${col} = ?`); values.push(val); };

    if (typeof body.categoryName === 'string') setField('category_name', sanitizeText(body.categoryName, 120));
    if (typeof body.displayOrder === 'number') setField('display_order', Math.max(0, body.displayOrder));
    if (typeof body.isActive === 'boolean') setField('is_active', body.isActive ? 1 : 0);

    if (updates.length === 0) return jsonResponse({ error: 'No fields to update.' }, 400);
    updates.push("updated_at = datetime('now')");
    values.push(categoryId, restaurantId, tenantId);
    try {
      const res = await env.DB.prepare(`UPDATE saas_restaurant_categories SET ${updates.join(', ')} WHERE id = ? AND restaurant_id = ? AND tenant_id = ?`)
        .bind(...values).run();
      if ((res?.meta?.changes || 0) === 0) return jsonResponse({ error: 'Category not found.' }, 404);
      return jsonResponse({ categoryId, message: 'Category updated successfully.' }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Category storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to update category.' }, 500);
    }
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
