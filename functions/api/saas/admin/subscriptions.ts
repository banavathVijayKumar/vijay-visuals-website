import { requireOwner } from '../../_auth';
import { PagesContext, errorJson, handleOptions, jsonResponse, parseJsonBody, sanitizeText, writeAuditLog } from '../../_shared';
import { isMissingTableError } from '../../_tenantAccess';

// Owner-only admin view/update for SaaS module subscriptions (manual records). No entitlement granted without verified payment.
export async function onRequestOptions(): Promise<Response> { return handleOptions(); }

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);
  const url = new URL(request.url);
  const ownerId = sanitizeText(url.searchParams.get('ownerId') || '', 120);
  const tenantId = Number(url.searchParams.get('tenantId') || 0);
  try {
    let q = `SELECT sms.id, sms.tenant_id, sms.owner_user_id, sms.module_code, sms.plan_code, sms.billing_cycle, sms.status, sms.amount_inr, sms.currency, sms.platform_payment_id, sms.razorpay_order_id, sms.razorpay_payment_id, sms.starts_at, sms.ends_at, sms.activated_at, sms.created_at, sms.updated_at
             FROM saas_module_subscriptions sms WHERE 1=1`;
    const binds: any[] = [];
    if (ownerId) { q += ' AND sms.owner_user_id = ?'; binds.push(ownerId); }
    if (tenantId) { q += ' AND sms.tenant_id = ?'; binds.push(tenantId); }
    q += ' ORDER BY sms.created_at DESC LIMIT 200';
    const rows = await env.DB.prepare(q).bind(...binds).all();
    return jsonResponse({ subscriptions: rows.results || [] });
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ subscriptions: [], migrationRequired: true });
    throw err;
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  // Admin manual status correction (no activation grant path). Activation happens only via verified webhook.
  const { env, request } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);
  const body = await parseJsonBody<{ id?: number; status?: string; reason?: string }>(request);
  const id = Number(body?.id || 0);
  const status = sanitizeText(body?.status || '', 20).toLowerCase();
  const reason = sanitizeText(body?.reason || '', 200);
  if (!id) return errorJson('id is required.', 400);
  const allowed = new Set(['cancelled', 'expired', 'failed', 'pending']); // intentionally excludes 'active'
  if (!allowed.has(status)) return errorJson('Only non-activating status changes are allowed here.', 400);
  try {
    const before = await env.DB.prepare(`SELECT id, owner_user_id, tenant_id, module_code, status FROM saas_module_subscriptions WHERE id=? LIMIT 1`).bind(id).first<any>();
    if (!before) return errorJson('Subscription not found.', 404);
    if (before.status === 'active' && status !== 'expired' && status !== 'cancelled') return errorJson('Active subscription can only be expired/cancelled.', 400);
    await env.DB.prepare(`UPDATE saas_module_subscriptions SET status=?, updated_at=datetime('now') WHERE id=?`).bind(status, id).run();
    await writeAuditLog(env, { actorId: auth.user.id, actorRole: 'platform_owner', action: 'saas_module_subscription_status_changed', targetType: 'saas_module_subscriptions', targetId: String(id), details: { before: before.status, after: status, reason, moduleCode: before.module_code, ownerUserId: before.owner_user_id, tenantId: before.tenant_id } });
    return jsonResponse({ ok: true, id, status });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Subscription entitlement storage is not available on this deployment.', 503);
    throw err;
  }
}

