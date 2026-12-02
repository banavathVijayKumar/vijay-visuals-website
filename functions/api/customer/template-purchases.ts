// ============================================================================
// GET /api/customer/template-purchases — List customer's purchased template SKUs
// Used for duplicate prevention before initiating a template-only Razorpay
// purchase. Returns plan_code values the customer has already paid for.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  json,
  sanitizeText,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
} from '../_shared';

interface TemplatePurchaseRow {
  plan_code: string;
  plan_name: string;
  amount_inr: number;
  status: string;
  paid_at: string | null;
  razorpay_payment_id: string | null;
  razorpay_order_id: string;
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(
    env,
    `customer_template_purchases_get:${getClientIp(request)}`,
    60,
    60
  );
  if (!rl.allowed) return rateLimitResponse(rl, 'Template purchase list rate limit exceeded.');

  try {
    const res = await env.DB.prepare(
      `SELECT plan_code, plan_name, amount_inr, status, paid_at,
              razorpay_payment_id, razorpay_order_id
       FROM platform_payments
       WHERE owner_id = ?
         AND plan_code LIKE 'tpl-%'
         AND status = 'paid'
         AND signature_verified = 1
       ORDER BY paid_at DESC, created_at DESC
       LIMIT 100`
    )
      .bind(auth.user.id)
      .all<TemplatePurchaseRow>();

    const purchases = (res.results || []).map((row) => ({
      planCode: row.plan_code,
      planName: row.plan_name,
      amountInr: Number(row.amount_inr || 0),
      status: row.status,
      paidAt: row.paid_at || null,
      razorpayPaymentId: row.razorpay_payment_id || null,
      razorpayOrderId: row.razorpay_order_id,
    }));

    const ownedPlanCodes = new Set(purchases.map((p) => p.planCode));

    return json({
      ok: true,
      purchases,
      ownedPlanCodes: Array.from(ownedPlanCodes),
      count: purchases.length,
    });
  } catch {
    return errorJson('Unable to load template purchases right now.', 500);
  }
}
