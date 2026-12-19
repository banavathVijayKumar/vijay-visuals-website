// ============================================================================
// GET /api/owner/customers — Platform Owner read-only customer directory
// Enforces requireOwner. Anonymous callers receive 401 (never 404).
// Derived from store_orders; no separate customers table exists. Pure read.
// ============================================================================

import { requireOwner } from '../_auth';
import { PagesContext, handleOptions, jsonResponse } from '../_shared';
import { isMissingTableError } from '../_tenantAccess';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) return jsonResponse({ customers: [] });

  try {
    const rows = await env.DB.prepare(
      `SELECT
         MIN(customer_name) AS name,
         customer_email AS email,
         customer_phone AS phone,
         COUNT(*) AS orders_count,
         SUM(total_inr) AS total_spent,
         MAX(created_at) AS last_order_at
       FROM store_orders
       GROUP BY LOWER(COALESCE(customer_email, '')), customer_phone
       ORDER BY last_order_at DESC
       LIMIT 200`
    ).all<Record<string, any>>();

    const customers = (rows.results || []).map((row, index) => ({
      id: index + 1,
      name: String(row.name || 'Customer'),
      email: String(row.email || ''),
      phone: String(row.phone || ''),
      ordersCount: Number(row.orders_count) || 0,
      totalSpent: Number(row.total_spent) || 0,
      lastOrderAt: String(row.last_order_at || ''),
      status: 'active',
    }));

    return jsonResponse({ customers });
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ customers: [] });
    return jsonResponse({ error: 'Unable to load customers.' }, 500);
  }
}
