// ============================================================================
// Customer Order Management APIs
// GET    /api/customer/orders?websiteId= — List orders for owned websites
// PATCH  /api/customer/orders/:id        — Update order status (customer-facing)
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
} from '../_shared';
import {
  isMissingTableError,
  mapOrderRowToUi,
  requireTenantOwnerAccess,
} from '../_tenantAccess';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

// GET /api/customer/orders?websiteId=...
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_orders_get:${getClientIp(request)}`, 60, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Order list rate limit exceeded. Please slow down.');

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);

  const access = websiteId
    ? await requireTenantOwnerAccess(env, auth.user, websiteId, [
        'business_owner',
        'business_manager',
      ])
    : null;
  if (websiteId && access && !access.ok) return access.response;
  if (websiteId && !access) return errorJson('Access check failed.', 503);

  try {
    const baseSql = `
      SELECT o.*, p.rowid AS tenant_rowid
      FROM store_orders o
      LEFT JOIN customer_website_publications p ON p.website_id = o.website_id
      WHERE 1=1
    `;
    const bindValues: unknown[] = [];

    let scopeSql = '';
    if (websiteId) {
      scopeSql = ` AND o.website_id = ?`;
      bindValues.push(websiteId);
    } else {
      // End-customer view: strictly restrict to the authenticated buyer's own placed orders.
      scopeSql = ` AND (
        o.customer_user_id = ?
        OR (? = 1 AND (o.customer_user_id IS NULL OR o.customer_user_id = '') AND LOWER(o.customer_email) = LOWER(?))
      )`;
      bindValues.push(auth.user.id, auth.user.emailVerified ? 1 : 0, auth.user.email);
    }

    const sql = baseSql + scopeSql + ` ORDER BY o.created_at DESC LIMIT 200`;

    const res = await env.DB.prepare(sql).bind(...bindValues).all<Record<string, any>>();

    const orders = (res.results || []).map((row) =>
      mapOrderRowToUi(row, Number(row.tenant_rowid || 0))
    );

    return jsonResponse({ ok: true, orders, websiteId });
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ ok: true, orders: [], websiteId, migrationRequired: true });
    }
    return errorJson('Unable to load orders.', 500);
  }
}

// PATCH /api/customer/orders/:id — Update order status (customer-facing)
export async function onRequestPatch(context: PagesContext<{ id: string }>): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_orders_patch:${getClientIp(request)}`, 30, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Order update rate limit exceeded. Please slow down.');

  const orderId = Number(params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return errorJson('Invalid order ID.', 400);
  }

  let existing: Record<string, any> | null = null;
  try {
    existing = await env.DB.prepare('SELECT * FROM store_orders WHERE id = ? LIMIT 1')
      .bind(orderId)
      .first<Record<string, any>>();
  } catch (err) {
    if (isMissingTableError(err)) {
      return errorJson('Order storage requires D1 migration.', 503, { code: 'MIGRATION_REQUIRED' });
    }
    return errorJson('Unable to load order.', 500);
  }

  if (!existing) return errorJson('Order not found.', 404);

  const access = await requireTenantOwnerAccess(env, auth.user, String(existing.website_id), [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const body = await parseJsonBody<{ status?: string; notes?: string }>(request);
  if (!body) return errorJson('Invalid JSON body.', 400);

  const allowedStatuses = ['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled', 'return_requested', 'returned'];
  if (body.status !== undefined && !allowedStatuses.includes(String(body.status))) {
    return errorJson('Invalid order status.', 400);
  }
  const nextStatus = body.status ? String(body.status) : String(existing.order_status || 'placed');
  const nextNotes = body.notes !== undefined ? sanitizeText(body.notes, 500) : String(existing.return_reason || '');

  await env.DB.prepare(
    `UPDATE store_orders
     SET order_status = ?, return_reason = ?, updated_at = datetime('now')
     WHERE id = ? AND website_id = ?`
  )
    .bind(nextStatus, nextNotes, orderId, existing.website_id)
    .run();

  const updated = await env.DB.prepare('SELECT * FROM store_orders WHERE id = ? LIMIT 1')
    .bind(orderId)
    .first<Record<string, any>>();

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: access.effectiveRole,
    action: 'order_status_updated',
    targetType: 'order',
    targetId: String(orderId),
    details: { websiteId: existing.website_id, status: nextStatus, notes: nextNotes },
  });

  return jsonResponse({
    order: updated ? mapOrderRowToUi(updated, Number(access.row.rowid || 0)) : null,
  });
}
