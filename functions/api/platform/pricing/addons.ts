// ============================================================================
// GET /api/platform/pricing/addons — Available Add-on Services
// ============================================================================

import { PagesContext, errorJson, json } from '../../_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  let rows: { results: Array<{ code: string; name: string; category: string; price_inr: number; is_active: number; description: string }>; success: boolean } = { results: [], success: true };

  try {
    const res = await env.DB.prepare(
      `SELECT code, name, category, price_inr, is_active, description
       FROM service_addons WHERE is_active = 1 ORDER BY price_inr ASC`
    ).all<{
      code: string;
      name: string;
      category: string;
      price_inr: number;
      is_active: number;
      description: string;
    }>();
    rows = res;
  } catch {
    // service_addons may not exist yet if migration 0040 not applied
  }

  const addOns = (rows.results || []).map((row) => ({
    code: row.code,
    name: row.name,
    category: row.category,
    priceInr: row.price_inr,
    active: Boolean(row.is_active),
    description: row.description,
  }));

  return json({
    ok: true,
    addOns,
    notice: 'Add-ons are optional and billed as one-time charges unless stated otherwise.',
  });
}