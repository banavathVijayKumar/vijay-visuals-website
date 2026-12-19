// ============================================================================
// API routes for Restaurant QR Menu & Ordering
// GET    /api/saas/restaurant           — List tenant's restaurants
// POST   /api/saas/restaurant           — Create a restaurant
// GET    /api/saas/restaurant/:id       — Get a restaurant with menu
// PATCH  /api/saas/restaurant/:id       — Update a restaurant
// DELETE /api/saas/restaurant/:id       — Delete a restaurant
// GET    /api/saas/restaurant/public/:qrUrl — Public menu data (no auth)
// POST   /api/saas/restaurant/orders    — Create an order (no auth — customer-facing)
// GET    /api/saas/restaurant/orders    — List orders (auth required)
// PATCH  /api/saas/restaurant/orders/:id/status — Update order status (auth required)
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  CloudflareEnv,
  checkRateLimit,
  getClientIp,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';
import { getSaasEntitlementStatus, saasEntitlementDeniedResponse } from '../_saasEntitlements';

async function resolveTenantId(env: CloudflareEnv, ownerUserId: string): Promise<number | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      `SELECT id FROM tenants WHERE owner_id = ? LIMIT 1`
    )
      .bind(ownerUserId)
      .first<{ id: number }>();
    return row?.id ?? null;
  } catch {
    return null;
  }
}

function noTenantResponse() {
  return jsonResponse({
    error: 'No tenant associated with this account. Complete onboarding before managing modules.',
    code: 'NO_TENANT',
  }, 403);
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

function mapRestaurantRow(row: Record<string, any>): Record<string, unknown> {
  let hours: Record<string, string> = {};
  try {
    hours = JSON.parse(row.operating_hours_json || '{}');
  } catch {
    hours = {};
  }
  return {
    id: row.id,
    tenantId: row.tenant_id,
    ownerUserId: row.owner_user_id,
    restaurantName: row.restaurant_name,
    tagline: row.tagline,
    description: row.description,
    phone: row.phone,
    email: row.email,
    address: row.address,
    city: row.city,
    cuisineType: row.cuisine_type,
    operatingHours: hours,
    tableCount: Number(row.table_count) || 1,
    brandPrimaryColor: row.brand_primary_color,
    brandAccentColor: row.brand_accent_color,
    logoUrl: row.logo_url,
    bannerUrl: row.banner_url,
    qrCodeUrl: row.qr_code_url,
    isActive: Boolean(row.is_active),
    allowOnlineOrdering: Boolean(row.allow_online_ordering),
    allowTableBooking: Boolean(row.allow_table_booking),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------- Restaurants ----------

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const publicMatch = url.pathname.match(/^\/api\/saas\/restaurant\/public\/([^/]+)$/);

  // Public QR menu lookup.
  if (publicMatch) {
    if (!env.DB) {
      return jsonResponse({ error: 'Database binding is not configured.' }, 503);
    }
    try {
      const segment = publicMatch[1];
      let row = await env.DB.prepare(
        `SELECT * FROM saas_restaurants WHERE qr_code_url = ? AND is_active = 1 LIMIT 1`
      )
        .bind(segment)
        .first<Record<string, any>>();
      if (!row) {
        row = await env.DB.prepare(
          `SELECT * FROM saas_restaurants WHERE id = ? AND is_active = 1 LIMIT 1`
        )
          .bind(segment)
          .first<Record<string, any>>();
      }
      if (!row) return jsonResponse({ error: 'Restaurant not found or inactive.' }, 404);

      // Fetch categories and items.
      const cats = await env.DB.prepare(
        `SELECT * FROM saas_restaurant_categories WHERE restaurant_id = ? AND is_active = 1 ORDER BY display_order ASC`
      )
        .bind(row.id)
        .all<Record<string, any>>();
      const categories = (cats.results || []).map((c: Record<string, any>) => ({
        id: c.id,
        name: c.category_name,
        categoryName: c.category_name,
        displayOrder: Number(c.display_order) || 0,
      }));

      const items = await env.DB.prepare(
        `SELECT * FROM saas_restaurant_menu_items WHERE restaurant_id = ? AND is_available = 1 ORDER BY display_order ASC, item_name ASC`
      )
        .bind(row.id)
        .all<Record<string, any>>();
      const menuItems = (items.results || []).map((i: Record<string, any>) => ({
        id: i.id,
        categoryId: i.category_id,
        itemName: i.item_name,
        itemDescription: i.item_description,
        price: Number(i.price) || 0,
        currency: i.currency || 'INR',
        imageUrl: i.image_url,
        isAvailable: Boolean(i.is_available),
        isVeg: Boolean(i.is_veg),
        isSpicy: Boolean(i.is_spicy),
        allergens: (() => {
          try {
            return JSON.parse(i.allergens_json || '[]');
          } catch {
            return [];
          }
        })(),
        preparationTimeMinutes: Number(i.preparation_time_minutes) || 15,
        displayOrder: Number(i.display_order) || 0,
        isFeatured: Boolean(i.is_featured),
      }));

      return jsonResponse({
        restaurant: mapRestaurantRow(row),
        categories,
        menuItems,
      }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'Restaurant storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to load public menu.' }, 500);
    }
  }

  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const tenantId = await resolveTenantId(env, auth.user.id);

  const id = url.pathname.split('/').pop();
  const sub = url.pathname.split('/').slice(-2)[0];

  // Orders sub-resource — tenant-scoped.
  if (id === 'orders' || (id && sub === 'orders')) {
    return handleRestaurantOrders(context, tenantId);
  }

  // Single restaurant.
  if (id) {
    try {
      const row = await env.DB.prepare(
        `SELECT * FROM saas_restaurants WHERE id = ? AND tenant_id = ? LIMIT 1`
      )
        .bind(id, tenantId)
        .first<Record<string, any>>();
      if (!row) return jsonResponse({ error: 'Restaurant not found.' }, 404);
      return jsonResponse({ restaurant: mapRestaurantRow(row) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'Restaurant storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to load restaurant.' }, 500);
    }
  }

  // List restaurants.
  try {
    const res = await env.DB.prepare(
      `SELECT * FROM saas_restaurants WHERE tenant_id = ? ORDER BY created_at DESC`
    )
      .bind(tenantId)
      .all<Record<string, any>>();
    return jsonResponse({ restaurants: (res.results || []).map(mapRestaurantRow) }, 200);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ restaurants: [] }, 200);
    }
    return jsonResponse({ error: 'Unable to load restaurants.' }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const clientIp = getClientIp(request);
  const rl = await checkRateLimit(env, `restaurant_create:${auth.user.id}:${clientIp || 'unknown'}`, 10, 3600);
  if (!rl.allowed) {
    return rateLimitResponse(rl, 'Too many restaurant creation requests. Please try again later.');
  }

  let body: {
    restaurantName?: string;
    tagline?: string;
    description?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    cuisineType?: string;
    operatingHours?: Record<string, string>;
    tableCount?: number;
    brandPrimaryColor?: string;
    brandAccentColor?: string;
    logoUrl?: string;
    bannerUrl?: string;
    allowOnlineOrdering?: boolean;
    allowTableBooking?: boolean;
  };
  try {
    const parsed = await parseJsonBody<{
      restaurantName?: string;
      tagline?: string;
      description?: string;
      phone?: string;
      email?: string;
      address?: string;
      city?: string;
      cuisineType?: string;
      operatingHours?: Record<string, string>;
      tableCount?: number;
      brandPrimaryColor?: string;
      brandAccentColor?: string;
      logoUrl?: string;
      bannerUrl?: string;
      allowOnlineOrdering?: boolean;
      allowTableBooking?: boolean;
    }>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);

  const restaurantName = sanitizeText(body.restaurantName || '', 120).trim();
  if (!restaurantName) return jsonResponse({ error: 'Restaurant name is required.' }, 400);
  const phone = sanitizeText(body.phone || '', 30).trim();
  if (!phone) return jsonResponse({ error: 'Phone number is required.' }, 400);

  const restaurantId = `rest_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const qrCodeUrl = `https://vijay-visuals-site.pages.dev/restaurant/${restaurantId}`;

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, 'restaurant-menu');
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'restaurant-menu');

  try {
    await env.DB.prepare(
      `INSERT INTO saas_restaurants (
        id, tenant_id, owner_user_id, restaurant_name, tagline, description,
        phone, email, address, city, cuisine_type, operating_hours_json,
        table_count, brand_primary_color, brand_accent_color, logo_url,
        banner_url, qr_code_url, is_active, allow_online_ordering,
        allow_table_booking, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        datetime('now'), datetime('now'))`
    )
      .bind(
        restaurantId,
        tenantId,
        tenantId,
        restaurantName,
        sanitizeText(body.tagline || '', 200),
        sanitizeText(body.description || '', 1000),
        phone,
        sanitizeText(body.email || '', 200),
        sanitizeText(body.address || '', 300),
        sanitizeText(body.city || '', 100),
        sanitizeText(body.cuisineType || '', 100),
        JSON.stringify(body.operatingHours || {}),
        Math.max(1, Number(body.tableCount) || 1),
        sanitizeText(body.brandPrimaryColor || '#0D0D13', 20),
        sanitizeText(body.brandAccentColor || '#D4AF37', 20),
        sanitizeText(body.logoUrl || '', 500),
        sanitizeText(body.bannerUrl || '', 500),
qrCodeUrl,
          0,
          Boolean(body.allowOnlineOrdering) ? 1 : 0,
        Boolean(body.allowTableBooking) ? 1 : 0
      )
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Restaurant storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to create restaurant.' }, 500);
  }

  try {
    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole || 'business_owner',
      action: 'saas_restaurant_created',
      targetType: 'saas_restaurant',
      targetId: restaurantId,
      details: { restaurantName, qrCodeUrl },
    });
  } catch {
    // Non-fatal.
  }

  return jsonResponse({
    restaurantId,
    qrCodeUrl,
    message: 'Restaurant created successfully.',
  }, 201);
}

export async function onRequestPut(context: PagesContext): Promise<Response> {
  return onRequestPatch(context);
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId);
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'restaurant-menu');

  const id = new URL(request.url).pathname.split('/').pop();
  if (!id) return jsonResponse({ error: 'Restaurant ID is required.' }, 400);

  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM saas_restaurants WHERE id = ? AND tenant_id = ? LIMIT 1`
    )
      .bind(id, tenantId)
      .first<{ id: string }>();
    if (!existing) return jsonResponse({ error: 'Restaurant not found.' }, 404);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Restaurant storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to verify restaurant ownership.' }, 500);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await parseJsonBody<Record<string, unknown>>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);

  const updates: string[] = [];
  const values: unknown[] = [];

  const setField = (dbCol: string, val: unknown) => {
    updates.push(`${dbCol} = ?`);
    values.push(val);
  };

  if (typeof body.restaurantName === 'string') setField('restaurant_name', sanitizeText(body.restaurantName, 120));
  if (typeof body.tagline === 'string') setField('tagline', sanitizeText(body.tagline, 200));
  if (typeof body.description === 'string') setField('description', sanitizeText(body.description, 1000));
  if (typeof body.phone === 'string') setField('phone', sanitizeText(body.phone, 30));
  if (typeof body.email === 'string') setField('email', sanitizeText(body.email, 200));
  if (typeof body.address === 'string') setField('address', sanitizeText(body.address, 300));
  if (typeof body.city === 'string') setField('city', sanitizeText(body.city, 100));
  if (typeof body.cuisineType === 'string') setField('cuisine_type', sanitizeText(body.cuisineType, 100));
  if (typeof body.operatingHours === 'object') setField('operating_hours_json', JSON.stringify(body.operatingHours));
  if (typeof body.tableCount === 'number') setField('table_count', Math.max(1, body.tableCount));
  if (typeof body.brandPrimaryColor === 'string') setField('brand_primary_color', sanitizeText(body.brandPrimaryColor, 20));
  if (typeof body.brandAccentColor === 'string') setField('brand_accent_color', sanitizeText(body.brandAccentColor, 20));
  if (typeof body.logoUrl === 'string') setField('logo_url', sanitizeText(body.logoUrl, 500));
  if (typeof body.bannerUrl === 'string') setField('banner_url', sanitizeText(body.bannerUrl, 500));
  if (typeof body.allowOnlineOrdering === 'boolean') setField('allow_online_ordering', body.allowOnlineOrdering ? 1 : 0);
  if (typeof body.allowTableBooking === 'boolean') setField('allow_table_booking', body.allowTableBooking ? 1 : 0);
  if (typeof body.isActive === 'boolean') setField('is_active', body.isActive ? 1 : 0);
  if (typeof body.is_active === 'boolean') setField('is_active', body.is_active ? 1 : 0);

  if (updates.length === 0) return jsonResponse({ error: 'No fields to update.' }, 400);

  updates.push('updated_at = datetime(\'now\')');
  values.push(id, tenantId);

  try {
    await env.DB.prepare(
      `UPDATE saas_restaurants SET ${updates.join(', ')} WHERE id = ? AND tenant_id = ?`
    )
      .bind(...values)
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Restaurant storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to update restaurant.' }, 500);
  }

  return jsonResponse({ restaurantId: id, message: 'Restaurant updated successfully.' }, 200);
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId);
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'restaurant-menu');

  const id = new URL(request.url).pathname.split('/').pop();
  if (!id) return jsonResponse({ error: 'Restaurant ID is required.' }, 400);

  try {
    const res = await env.DB.prepare(
      `DELETE FROM saas_restaurants WHERE id = ? AND tenant_id = ?`
    )
      .bind(id, tenantId)
      .run();
    if ((res?.meta?.changes || 0) === 0) {
      return jsonResponse({ error: 'Restaurant not found.' }, 404);
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Restaurant storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to delete restaurant.' }, 500);
  }

  return jsonResponse({ restaurantId: id, message: 'Restaurant deleted successfully.' }, 200);
}

// ---------- Restaurant Orders ----------

async function handleRestaurantOrders(context: PagesContext, tenantId: number | null): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  if (tenantId === null) {
    return noTenantResponse();
  }

  const url = new URL(request.url);
  const id = url.pathname.split('/').pop();
  const limit = Math.min(Number(url.searchParams.get('limit') || '50'), 200);
  const offset = Math.max(Number(url.searchParams.get('offset') || '0'), 0);

  if (request.method === 'GET') {
    // Verify the restaurant belongs to this tenant before listing its orders.
    try {
      const restaurant = await env.DB.prepare(
        `SELECT id FROM saas_restaurants WHERE id = ? AND tenant_id = ? LIMIT 1`
      )
        .bind(id, tenantId)
        .first<{ id: string }>();
      if (!restaurant) {
        return jsonResponse({ error: 'Restaurant not found.' }, 404);
      }
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ orders: [], count: 0 }, 200);
      }
      return jsonResponse({ error: 'Unable to verify restaurant ownership.' }, 500);
    }

    try {
      const res = await env.DB.prepare(
        `SELECT * FROM saas_restaurant_orders WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`
      )
        .bind(id, limit, offset)
        .all<Record<string, any>>();
      return jsonResponse({
        orders: (res.results || []).map((o: Record<string, any>) => ({
          id: o.id,
          restaurantId: o.restaurant_id,
          tableNumber: o.table_number,
          customerName: o.customer_name,
          customerPhone: o.customer_phone,
          items: (() => {
            try { return JSON.parse(o.items_json || '[]'); } catch { return []; }
          })(),
          subtotal: Number(o.subtotal) || 0,
          tax: Number(o.tax) || 0,
          total: Number(o.total) || 0,
          status: o.status,
          paymentStatus: o.payment_status,
          paymentReference: o.payment_reference,
          kitchenNotes: o.kitchen_notes,
          createdAt: o.created_at,
          updatedAt: o.updated_at,
        })),
        count: res.results?.length || 0,
      }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ orders: [], count: 0 }, 200);
      }
      return jsonResponse({ error: 'Unable to load orders.' }, 500);
    }
  }

  if (request.method === 'PATCH') {
    const id = new URL(request.url).pathname.split('/').pop();
    if (!id) return jsonResponse({ error: 'Order ID is required.' }, 400);

    let body: { status?: string };
    try {
    const parsed = await parseJsonBody<{ status?: string }>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
    } catch {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    if (!body || !body.status) return jsonResponse({ error: 'Status is required.' }, 400);

    const validStatuses = ['pending', 'confirmed', 'preparing', 'ready', 'served', 'cancelled'];
    if (!validStatuses.includes(body.status)) {
      return jsonResponse({ error: 'Invalid status.' }, 400);
    }

    // Verify the order belongs to a restaurant owned by this tenant.
    try {
      const order = await env.DB.prepare(
        `SELECT o.id FROM saas_restaurant_orders o
         JOIN saas_restaurants r ON r.id = o.restaurant_id
         WHERE o.id = ? AND r.tenant_id = ? LIMIT 1`
      )
        .bind(id, tenantId)
        .first<{ id: string }>();
      if (!order) {
        return jsonResponse({ error: 'Order not found.' }, 404);
      }
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'Order storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to verify order ownership.' }, 500);
    }

    try {
      const res = await env.DB.prepare(
        `UPDATE saas_restaurant_orders SET status = ?, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(body.status, id)
        .run();
      if ((res?.meta?.changes || 0) === 0) {
        return jsonResponse({ error: 'Order not found.' }, 404);
      }
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'Order storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to update order status.' }, 500);
    }

    return jsonResponse({ orderId: id, status: body.status, message: 'Order status updated.' }, 200);
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
