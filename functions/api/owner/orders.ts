// ============================================================================
// GET /api/owner/orders — Platform Owner read-only order directory
// Enforces requireOwner. Anonymous callers receive 401 (never 404).
// Pure read: no writes, no payment or entitlement mutation.
// ============================================================================

import { requireOwner } from '../_auth';
import { PagesContext, handleOptions, jsonResponse } from '../_shared';
import { isMissingTableError } from '../_tenantAccess';

const UI_ORDER_STATUS: Record<string, string> = {
  placed: 'placed',
  confirmed: 'confirmed',
  packed: 'packed',
  out_for_delivery: 'out_for_delivery',
  delivered: 'delivered',
  cancelled: 'cancelled',
  return_requested: 'return_requested',
  returned: 'returned',
};

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) return jsonResponse({ orders: [] });

  try {
    const rows = await env.DB.prepare(
      `SELECT id, order_number, customer_name, customer_email, customer_phone,
              total_inr, payment_status, order_status, created_at
       FROM store_orders
       ORDER BY created_at DESC
       LIMIT 100`
    ).all<Record<string, any>>();

    const orders = (rows.results || []).map((row) => ({
      id: Number(row.id),
      orderNumber: String(row.order_number || ''),
      customerName: String(row.customer_name || ''),
      customerEmail: String(row.customer_email || ''),
      customerPhone: String(row.customer_phone || ''),
      total: Number(row.total_inr) || 0,
      paymentStatus: String(row.payment_status || 'pending'),
      status: UI_ORDER_STATUS[String(row.order_status || '')] || String(row.order_status || 'placed'),
      createdAt: String(row.created_at || ''),
    }));

    return jsonResponse({ orders });
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ orders: [] });
    return jsonResponse({ error: 'Unable to load orders.' }, 500);
  }
}
