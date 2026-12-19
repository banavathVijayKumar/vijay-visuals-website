// ============================================================================
// Update / delete a single restaurant menu item
// PATCH  /api/saas/restaurant/:id/menu/:itemId
// DELETE /api/saas/restaurant/:id/menu/:itemId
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
  const itemId = segments[segments.indexOf('menu') + 1];
  if (!restaurantId || !itemId) return jsonResponse({ error: 'Not found.' }, 404);

  const tenantId = await resolveTenantId(env, auth.user.id);
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId ?? -1, 'restaurant-menu');
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'restaurant-menu');

  if (request.method === 'DELETE') {
    try {
      const res = await env.DB.prepare(`DELETE FROM saas_restaurant_menu_items WHERE id = ? AND restaurant_id = ? AND tenant_id = ?`)
        .bind(itemId, restaurantId, tenantId).run();
      if ((res?.meta?.changes || 0) === 0) return jsonResponse({ error: 'Menu item not found.' }, 404);
      return jsonResponse({ itemId, message: 'Menu item deleted successfully.' }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Menu storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to delete menu item.' }, 500);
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

    if (typeof body.itemName === 'string') setField('item_name', sanitizeText(body.itemName, 120));
    if (typeof body.itemDescription === 'string') setField('item_description', sanitizeText(body.itemDescription, 1000));
    if (typeof body.price === 'number') setField('price', Math.max(0, body.price));
    if (typeof body.currency === 'string') setField('currency', sanitizeText(body.currency, 10));
    if (typeof body.imageUrl === 'string') setField('image_url', sanitizeText(body.imageUrl, 500));
    if (typeof body.isAvailable === 'boolean') setField('is_available', body.isAvailable ? 1 : 0);
    if (typeof body.isVeg === 'boolean') setField('is_veg', body.isVeg ? 1 : 0);
    if (typeof body.isSpicy === 'boolean') setField('is_spicy', body.isSpicy ? 1 : 0);
    if (Array.isArray(body.allergens)) setField('allergens_json', JSON.stringify(body.allergens.map((a) => String(a))));
    if (typeof body.preparationTimeMinutes === 'number') setField('preparation_time_minutes', Math.max(1, body.preparationTimeMinutes));
    if (typeof body.displayOrder === 'number') setField('display_order', Math.max(0, body.displayOrder));
    if (typeof body.isFeatured === 'boolean') setField('is_featured', body.isFeatured ? 1 : 0);
    if (typeof body.categoryId === 'string') setField('category_id', sanitizeText(body.categoryId, 60));

    if (updates.length === 0) return jsonResponse({ error: 'No fields to update.' }, 400);
    // Ensure category still belongs to this restaurant if moved.
    if (typeof body.categoryId === 'string') {
      try {
        const cat = await env.DB.prepare(`SELECT id FROM saas_restaurant_categories WHERE id = ? AND restaurant_id = ? AND tenant_id = ? LIMIT 1`)
          .bind(sanitizeText(body.categoryId, 60), restaurantId, tenantId).first<{ id: string }>();
        if (!cat) return jsonResponse({ error: 'Category not found in this restaurant.' }, 400);
      } catch (err) {
        if (isMissingTableError(err)) return jsonResponse({ error: 'Menu storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
        return jsonResponse({ error: 'Unable to verify category.' }, 500);
      }
    }

    updates.push("updated_at = datetime('now')");
    values.push(itemId, restaurantId, tenantId);
    try {
      const res = await env.DB.prepare(`UPDATE saas_restaurant_menu_items SET ${updates.join(', ')} WHERE id = ? AND restaurant_id = ? AND tenant_id = ?`)
        .bind(...values).run();
      if ((res?.meta?.changes || 0) === 0) return jsonResponse({ error: 'Menu item not found.' }, 404);
      return jsonResponse({ itemId, message: 'Menu item updated successfully.' }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Menu storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to update menu item.' }, 500);
    }
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
