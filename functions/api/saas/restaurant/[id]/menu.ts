// ============================================================================
// Restaurant menu items — list / create (tenant-scoped, owner-editable)
// GET  /api/saas/restaurant/:id/menu
// POST /api/saas/restaurant/:id/menu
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
function mapItem(row: Record<string, any>) {
  let allergens: string[] = [];
  try { allergens = JSON.parse(row.allergens_json || '[]'); } catch { allergens = []; }
  return {
    id: row.id, categoryId: row.category_id, itemName: row.item_name,
    itemDescription: row.item_description, price: Number(row.price) || 0,
    currency: row.currency || 'INR', imageUrl: row.image_url,
    isAvailable: Boolean(row.is_available), isVeg: Boolean(row.is_veg), isSpicy: Boolean(row.is_spicy),
    allergens, preparationTimeMinutes: Number(row.preparation_time_minutes) || 15,
    displayOrder: Number(row.display_order) || 0, isFeatured: Boolean(row.is_featured),
  };
}

export async function onRequestOptions(): Promise<Response> {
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
  if (tenantId === null) return jsonResponse({ error: 'No tenant associated with this account.', code: 'NO_TENANT' }, 403);

  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, 'restaurant-menu');
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'restaurant-menu');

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
      const cats = await env.DB.prepare(`SELECT * FROM saas_restaurant_categories WHERE restaurant_id = ? ORDER BY display_order ASC, category_name ASC`)
        .bind(restaurantId).all<Record<string, any>>();
      const items = await env.DB.prepare(`SELECT * FROM saas_restaurant_menu_items WHERE restaurant_id = ? ORDER BY display_order ASC, item_name ASC`)
        .bind(restaurantId).all<Record<string, any>>();
      return jsonResponse({
        categories: (cats.results || []).map(mapCategory),
        items: (items.results || []).map(mapItem),
      }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Menu storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to load menu.' }, 500);
    }
  }

  if (request.method === 'POST') {
    let body: Record<string, unknown>;
    try {
      const parsed = await parseJsonBody<Record<string, unknown>>(request);
      if (!parsed) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
      body = parsed;
    } catch {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    const categoryId = sanitizeText(String(body.categoryId || ''), 60);
    const itemName = sanitizeText(String(body.itemName || ''), 120).trim();
    if (!categoryId) return jsonResponse({ error: 'Category is required.' }, 400);
    if (!itemName) return jsonResponse({ error: 'Item name is required.' }, 400);

    try {
      const cat = await env.DB.prepare(`SELECT id FROM saas_restaurant_categories WHERE id = ? AND restaurant_id = ? AND tenant_id = ? LIMIT 1`)
        .bind(categoryId, restaurantId, tenantId).first<{ id: string }>();
      if (!cat) return jsonResponse({ error: 'Category not found in this restaurant.' }, 400);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Menu storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to verify category.' }, 500);
    }

    const id = `mi_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    let allergens: string[] = [];
    if (Array.isArray(body.allergens)) allergens = body.allergens.map((a) => String(a));
    try {
      await env.DB.prepare(
        `INSERT INTO saas_restaurant_menu_items (
          id, tenant_id, restaurant_id, category_id, item_name, item_description, price, currency,
          image_url, is_available, is_veg, is_spicy, allergens_json, preparation_time_minutes, display_order, is_featured,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, ?, 15, 0, 0, datetime('now'), datetime('now'))`
      ).bind(
        id, tenantId, restaurantId, categoryId, itemName,
        sanitizeText(String(body.itemDescription || ''), 1000),
        Math.max(0, Number(body.price) || 0),
        sanitizeText(String(body.currency || 'INR'), 10),
        sanitizeText(String(body.imageUrl || ''), 500),
        JSON.stringify(allergens)
      ).run();
      return jsonResponse({ item: { id, categoryId, itemName, price: Math.max(0, Number(body.price) || 0) }, message: 'Menu item added successfully.' }, 201);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Menu storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to add menu item.' }, 500);
    }
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
