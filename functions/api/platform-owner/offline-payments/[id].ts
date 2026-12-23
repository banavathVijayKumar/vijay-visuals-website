import { requireOwner } from '../../_auth';
import { PagesContext, errorJson, handleOptions, jsonResponse, parseJsonBody, sanitizeText, writeAuditLog } from '../../_shared';
import { provisionLifetimeEntitlement } from '../../_tenantAccess';
import { isAuthorizedWebsitePackageCode } from '../../_planTiers';

type Action = 'verify' | 'reject';
interface OfflinePaymentRow { id:number; website_id:string; owner_id:string; customer_email:string; plan_code:string; plan_name:string; expected_amount_inr:number; amount_inr:number; currency:string; method:string; payment_date:string; reference_number:string; receipt_note:string; notes:string; payment_kind:string; status:string; entitlement_id:number|null; entitlement_activated_at:string|null; }
function mapRow(row: OfflinePaymentRow) { return { id:Number(row.id), websiteId:String(row.website_id), ownerId:String(row.owner_id), customerEmail:String(row.customer_email||''), planCode:String(row.plan_code||''), planName:String(row.plan_name||''), expectedAmountInr:Number(row.expected_amount_inr||0), amountInr:Number(row.amount_inr||0), currency:String(row.currency||'INR'), method:String(row.method), paymentDate:String(row.payment_date), referenceNumber:String(row.reference_number||''), receiptNote:String(row.receipt_note||''), notes:String(row.notes||''), paymentKind:String(row.payment_kind), status:String(row.status), entitlementId:row.entitlement_id?Number(row.entitlement_id):null, entitlementActivatedAt:row.entitlement_activated_at?String(row.entitlement_activated_at):null }; }
export async function onRequestOptions(): Promise<Response> { return handleOptions(); }
async function loadPayment(env: PagesContext['env'], id: number): Promise<OfflinePaymentRow | null> { return env.DB!.prepare(`SELECT * FROM offline_payment_records WHERE id = ? LIMIT 1`).bind(id).first<OfflinePaymentRow>(); }

export async function onRequestGet(context: PagesContext<{ id: string }>): Promise<Response> {
  const { request, env, params } = context; const auth = await requireOwner(request, env); if (!auth.ok) return auth.response; if (!env.DB) return errorJson('Database binding is not configured.', 503);
  const id = Number(String(params?.id || '')); if (!Number.isInteger(id) || id <= 0) return errorJson('Invalid payment id.', 400);
  try {
    const row = await loadPayment(env, id); if (!row) return errorJson('Offline payment record not found.', 404);
    const history = await env.DB.prepare(`SELECT id, payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json, created_at FROM offline_payment_audit WHERE payment_id = ? ORDER BY created_at DESC LIMIT 100`).bind(id).all<Record<string, unknown>>();
    return jsonResponse({ ok:true, payment: mapRow(row), history: (history.results||[]).map((h:any)=>({ id:Number(h.id), paymentId:Number(h.payment_id), action:String(h.action), previousStatus:h.previous_status?String(h.previous_status):null, newStatus:h.new_status?String(h.new_status):null, performedByOwnerId:String(h.performed_by_owner_id||''), performedByOwnerEmail:String(h.performed_by_owner_email||''), details:(()=>{try{return JSON.parse(String(h.details_json||'{}'));}catch{return {};}})(), createdAt:String(h.created_at||'') })) });
  } catch (err) { console.error('Failed to load offline payment:', err); return errorJson('Unable to load offline payment record.', 500); }
}

export async function onRequestPatch(context: PagesContext<{ id: string }>): Promise<Response> {
  const { request, env, params } = context; const auth = await requireOwner(request, env); if (!auth.ok) return auth.response; if (!env.DB) return errorJson('Database binding is not configured.', 503);
  const id = Number(String(params?.id || '')); if (!Number.isInteger(id) || id <= 0) return errorJson('Invalid payment id.', 400);
  const body = await parseJsonBody<Record<string, unknown>>(request); const action = sanitizeText(String(body?.action ?? ''), 30).toLowerCase() as Action; if (action !== 'verify' && action !== 'reject') return errorJson('action must be "verify" or "reject".', 400); const reason = sanitizeText(String(body?.reason ?? ''), 500);
  try {
    const row = await loadPayment(env, id); if (!row) return errorJson('Offline payment record not found.', 404);
    if (action === 'reject') {
      if (row.status === 'rejected') return jsonResponse({ ok:true, payment: mapRow(row), alreadyRejected:true });
      if (row.status === 'verified') return errorJson('A verified offline payment cannot be rejected here. Use a correction/refund flow with audit.', 409);
      await env.DB.prepare(`UPDATE offline_payment_records SET status='rejected', rejected_by_owner_id=?, rejected_by_owner_email=?, rejected_at=datetime('now'), updated_at=datetime('now') WHERE id=? AND status='recorded'`).bind(auth.user.id, auth.user.email || '', id).run();
      await env.DB.prepare(`INSERT INTO offline_payment_audit (payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json) VALUES (?, 'rejected', ?, 'rejected', ?, ?, ?)`).bind(id, row.status, auth.user.id, auth.user.email || '', JSON.stringify({ reason, amountInr: row.amount_inr, referenceNumber: row.reference_number || '' })).run();
      await writeAuditLog(env, { actorId: auth.user.id, actorRole:'owner', action:'offline_payment_rejected', targetType:'offline_payment_record', targetId:String(id), details:{ reason } });
      const updated = await loadPayment(env, id); return jsonResponse({ ok:true, payment: updated ? mapRow(updated) : null });
    }
    if (row.status === 'verified') return jsonResponse({ ok:true, payment: mapRow(row), alreadyVerified:true });
    if (row.status !== 'recorded') return errorJson('Only a recorded offline payment can be verified.', 409);
    const site = await env.DB.prepare(`SELECT website_id, owner_id FROM customer_website_publications WHERE website_id = ? LIMIT 1`).bind(row.website_id).first<{website_id:string;owner_id:string}>();
    if (!site) return errorJson('Website for this payment record no longer exists.', 404);
    if (String(site.owner_id) !== String(row.owner_id)) return errorJson('Payment record owner does not match the website owner. Verification blocked.', 409);
    const planCode = sanitizeText(String(row.plan_code || ''), 80).toLowerCase();
    if (!planCode || !isAuthorizedWebsitePackageCode(planCode)) return errorJson('A valid plan code is required before verifying/activating this offline payment.', 400);
    if (!Number.isInteger(Number(row.amount_inr)) || Number(row.amount_inr) <= 0) return errorJson('Invalid offline payment amount.', 400);
    if (row.payment_kind === 'partial') return errorJson('Partial payment is recorded but cannot activate entitlement until full verified settlement is recorded.', 409);
    if (row.expected_amount_inr > 0 && Number(row.amount_inr) < Number(row.expected_amount_inr)) return errorJson('Received amount is less than expected amount; cannot verify as full entitlement-activating payment.', 409);
    await env.DB.prepare(`UPDATE offline_payment_records SET status='verified', verified_by_owner_id=?, verified_by_owner_email=?, verified_at=datetime('now'), updated_at=datetime('now') WHERE id=? AND status='recorded'`).bind(auth.user.id, auth.user.email || '', id).run();
    await env.DB.prepare(`INSERT INTO offline_payment_audit (payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json) VALUES (?, 'verified', 'recorded', 'verified', ?, ?, ?)`).bind(id, auth.user.id, auth.user.email || '', JSON.stringify({ reason, amountInr: row.amount_inr, method: row.method, referenceNumber: row.reference_number || '' })).run();
    const sourceReference = `offline_payment:${id}`;
    const provision = await provisionLifetimeEntitlement(env, { websiteId: row.website_id, ownerId: row.owner_id, planCode, entitlementType: 'one_time_purchase', source: 'owner_verified_offline_payment', sourceReference, paymentReference: sourceReference });
    if (!provision.ok || !provision.entitlementId) {
      await env.DB.prepare(`INSERT INTO offline_payment_audit (payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json) VALUES (?, 'corrected', 'verified', 'verified', ?, ?, ?)`).bind(id, auth.user.id, auth.user.email || '', JSON.stringify({ error:'entitlement_activation_failed' })).run();
      return errorJson('Payment was verified but entitlement activation failed. No fake entitlement was created.', 500);
    }
    await env.DB.prepare(`UPDATE offline_payment_records SET entitlement_id=?, entitlement_activated_at=datetime('now'), updated_at=datetime('now') WHERE id=?`).bind(provision.entitlementId, id).run();
    await env.DB.prepare(`INSERT INTO offline_payment_audit (payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json) VALUES (?, 'entitlement_activated', 'verified', 'verified', ?, ?, ?)`).bind(id, auth.user.id, auth.user.email || '', JSON.stringify({ entitlementId: provision.entitlementId, planCode, websiteId: row.website_id, ownerId: row.owner_id, sourceReference })).run();
    await writeAuditLog(env, { actorId: auth.user.id, actorRole:'owner', action:'offline_payment_verified', targetType:'offline_payment_record', targetId:String(id), details:{ websiteId: row.website_id, ownerId: row.owner_id, planCode, amountInr: row.amount_inr, entitlementId: provision.entitlementId } });
    const updated = await loadPayment(env, id); return jsonResponse({ ok:true, payment: updated ? mapRow(updated) : null, entitlementId: provision.entitlementId });
  } catch (err) { console.error('Failed to verify/reject offline payment:', err); return errorJson('Unable to update offline payment record.', 500); }
}
