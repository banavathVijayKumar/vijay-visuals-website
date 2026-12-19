import { CloudflareEnv } from '../_shared';
import { isMissingTableError } from '../_tenantAccess';

export interface SaasModuleActivationResult {
  handled: boolean;
  activated: boolean;
  reason: string;
  subscriptionId?: number;
}

function addMonthsIso(start: Date, months: number): string {
  const d = new Date(start);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  // handle month overflow
  if (d.getUTCDate() < day) d.setUTCDate(0);
  return d.toISOString();
}

export async function activatePaidSaasModuleSubscription(
  env: CloudflareEnv,
  params: {
    ownerId: string;
    orderId: string;
    paymentId: string;
    platformPaymentId: number;
    planCode?: string;
    amountInr: number;
    currency?: string;
    notesJson?: string | null;
  }
): Promise<SaasModuleActivationResult> {
  if (!env.DB) return { handled: false, activated: false, reason: 'db_unavailable' };
  let notes: any = {};
  try { notes = params.notesJson ? JSON.parse(params.notesJson) : {}; } catch { notes = {}; }
  const planCode = String(params.planCode || notes.plan_code || '');
  if (!planCode.startsWith('saas:')) return { handled: false, activated: false, reason: 'not_saas_module' };

  const parts = planCode.split(':'); // saas:<module>:<cycle>
  const moduleCode = String(notes.module_code || parts[1] || '').toLowerCase();
  const billingCycle = (String(notes.billing_cycle || parts[2] || 'monthly').toLowerCase() === 'yearly' ? 'yearly' : 'monthly') as 'monthly'|'yearly';
  const tenantId = Number(notes.tenant_id || 0);
  if (!moduleCode || !tenantId || !params.ownerId) return { handled: true, activated: false, reason: 'invalid_saas_order_context' };

  // Ownership/tenant guard: pending record must match owner+tenant+module+order.
  const pending = await env.DB.prepare(
    `SELECT id, tenant_id, owner_user_id, module_code, status, razorpay_order_id
     FROM saas_module_subscriptions
     WHERE razorpay_order_id = ? AND module_code = ? AND owner_user_id = ? AND tenant_id = ?
     ORDER BY id DESC LIMIT 1`
  ).bind(params.orderId, moduleCode, params.ownerId, tenantId).first<any>().catch((err) => { if (isMissingTableError(err)) return null; throw err; });

  // Idempotency: if already active for this payment, no-op.
  const existingActive = await env.DB.prepare(
    `SELECT id FROM saas_module_subscriptions WHERE platform_payment_id = ? AND module_code = ? AND status = 'active' LIMIT 1`
  ).bind(params.platformPaymentId, moduleCode).first<any>().catch((err) => { if (isMissingTableError(err)) return null; throw err; });
  if (existingActive?.id) return { handled: true, activated: false, reason: 'already_active', subscriptionId: Number(existingActive.id) };

  const now = new Date();
  // Renewal/upgrade: extend from current active end if present (manual verified payment only).
  let base = now;
  try {
    const cur = await env.DB.prepare(
      `SELECT ends_at FROM saas_module_subscriptions WHERE tenant_id=? AND owner_user_id=? AND module_code=? AND status='active' AND (ends_at IS NULL OR ends_at > datetime('now')) ORDER BY ends_at DESC LIMIT 1`
    ).bind(tenantId, params.ownerId, moduleCode).first<any>();
    if (cur?.ends_at) {
      const curEnd = new Date(String(cur.ends_at));
      if (!Number.isNaN(curEnd.getTime()) && curEnd > now) base = curEnd;
    }
  } catch (err) { if (!isMissingTableError(err)) throw err; }
  const endsAt = billingCycle === 'yearly' ? addMonthsIso(base, 12) : addMonthsIso(base, 1);

  if (pending?.id) {
    // Activate only pending row matching verified payment/order context.
    const res = await env.DB.prepare(
      `UPDATE saas_module_subscriptions
       SET status='active', plan_code=?, billing_cycle=?, amount_inr=?, currency=?,
           platform_payment_id=?, razorpay_payment_id=?, starts_at=?, ends_at=?, activated_at=?, updated_at=datetime('now')
       WHERE id=? AND status IN ('pending','failed') AND owner_user_id=? AND tenant_id=? AND module_code=? AND razorpay_order_id=?`
    ).bind(planCode, billingCycle, Math.round(params.amountInr || 0), String(params.currency || 'INR'), params.platformPaymentId, params.paymentId, now.toISOString(), endsAt, now.toISOString(), pending.id, params.ownerId, tenantId, moduleCode, params.orderId).run();
    const changes = Number((res as any)?.meta?.changes || 0);
    if (changes > 0) return { handled: true, activated: true, reason: 'activated', subscriptionId: Number(pending.id) };
    // race: maybe activated concurrently
    const after = await env.DB.prepare(`SELECT id, status FROM saas_module_subscriptions WHERE id=? LIMIT 1`).bind(pending.id).first<any>();
    if (after?.status === 'active') return { handled: true, activated: false, reason: 'already_active', subscriptionId: Number(after.id) };
    return { handled: true, activated: false, reason: 'activation_conflict' };
  }

    // No matching pending row: fail closed (prevents wrong owner/tenant/module/order activation).
  return { handled: true, activated: false, reason: 'pending_subscription_not_found' };
}

