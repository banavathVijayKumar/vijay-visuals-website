// ============================================================================
// Store Customer Order APIs
// GET /api/store-customer/orders?websiteId=  — List own orders for a tenant
// GET /api/store-customer/orders/:id?websiteId= — Get a specific own order
// Store Customers (end_customer) only. Business Owners and Platform Admins are
// explicitly denied. Never trusts client-supplied owner_id/tenant_id.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import {
  isMissingTableError,
  requireStoreCustomerAccess,
  requireStoreCustomerOrderAccess,
} from './_access';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext<{ id?: string }>): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const access = await requireStoreCustomerAccess(env, auth.user, websiteId);
  if (!access.ok) return access.response;

  // Specific order lookup — enforce order ownership (anti-IDOR)
  if (params.id) {
    const orderId = Number(params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return errorJson('Invalid order ID.', 400);
    }

    const orderAccess = await requireStoreCustomerOrderAccess(env, auth.user, websiteId, orderId);
    if (!orderAccess.ok) return orderAccess.response;

    return jsonResponse({
      ok: true,
      websiteId,
      order: orderAccess.order,
    });
  }

  // List orders — scoped to this customer and this tenant only
  try {
    const res = await env.DB.prepare(
      `SELECT * FROM store_orders
       WHERE website_id = ?
         AND (customer_user_id = ? OR LOWER(customer_email) = LOWER(?))
       ORDER BY created_at DESC LIMIT 100`
    )
      .bind(websiteId, auth.user.id, auth.user.email.toLowerCase())
      .all<Record<string, any>>();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'store_customer_orders_viewed',
      targetType: 'store_customer_orders',
      targetId: websiteId,
      details: { orderCount: (res.results || []).length },
    });

    return jsonResponse({
      ok: true,
      websiteId,
      orders: res.results || [],
    });
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ ok: true, websiteId, orders: [], migrationRequired: true });
    }
    return errorJson('Unable to load orders.', 500);
  }
}
