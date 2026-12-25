import { requireOwner, requireVerifiedEmail } from '../_auth';
import { getPlatformGstConfig } from '../_gst';
import {
  PagesContext,
  checkRateLimit,
  errorJson,
  getClientIp,
  handleOptions,
  json,
  jsonResponse,
  parseJsonBody,
  randomHex,
  rateLimitResponse,
  sanitizeText,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';
import { getSaasEntitlementStatus } from '../_saasEntitlements';
import { resolveSaasModulePrice, getSaasModulePlan, isSaasModuleCode, SAAS_MODULE_PLANS } from '../_saasPlans';
import { resolveEffectiveGstPercent } from '../../../src/lib/gstConfig';
import { getPaymentReadiness, resolveRefundPolicyApproval } from '../payments/_readiness';
import { PACKAGE_CHECKOUT_BLOCKED_NOTICE } from '../../../src/lib/packageCheckoutDisclosure';
import {
  RazorpayGatewayError,
  createRazorpayOrder,
  getRazorpayCheckoutKeyId,
  getRazorpayPreviewStatus,
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
  isRazorpayRequest,
} from '../razorpay/_shared';

async function resolveTenantId(env: any, ownerUserId: string, allowOwnerAutoProvision = false): Promise<number | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(`SELECT id FROM tenants WHERE owner_id = ? ORDER BY id ASC LIMIT 1`).bind(ownerUserId).first() as { id: number } | null;
    if (row?.id) return Number(row.id);
    if (!allowOwnerAutoProvision) return null;
    const inserted = await env.DB.prepare(
      `INSERT INTO tenants (owner_id, name, status, created_at) VALUES (?, 'Vijay Visuals Official Workspace', 'active', datetime('now'))`
    ).bind(ownerUserId).run();
    if (inserted?.meta?.last_row_id) return Number(inserted.meta.last_row_id);
    const retry = await env.DB.prepare(`SELECT id FROM tenants WHERE owner_id = ? ORDER BY id ASC LIMIT 1`).bind(ownerUserId).first() as { id: number } | null;
    return retry?.id ?? null;
  } catch { return null; }
}

function noTenant() { return jsonResponse({ error: 'No tenant associated with this account.', code: 'NO_TENANT' }, 400); }

export async function onRequestOptions(): Promise<Response> { return handleOptions(); }

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const auth = await requireVerifiedEmail(context.request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);
  const tenantId = await resolveTenantId(env, auth.user.id, Boolean(auth.user.isOwner));
  if (tenantId === null) return noTenant();

  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, undefined, Boolean(auth.user.isOwner));
  let subscriptions: any[] = [];
  try {
    const rows = await env.DB.prepare(
      `SELECT id, module_code, plan_code, billing_cycle, status, amount_inr, currency, razorpay_order_id, razorpay_payment_id, starts_at, ends_at, activated_at, created_at, updated_at
       FROM saas_module_subscriptions WHERE tenant_id = ? AND owner_user_id = ? ORDER BY created_at DESC LIMIT 100`
    ).bind(tenantId, auth.user.id).all();
    subscriptions = rows.results || [];
  } catch (err) {
    if (!isMissingTableError(err)) throw err;
  }

  let payments: any[] = [];
  try {
    const rows = await env.DB.prepare(
      `SELECT id, plan_code, plan_name, billing_cycle, amount_inr, gst_amount_inr, currency, status, razorpay_order_id, razorpay_payment_id, created_at, paid_at
       FROM platform_payments WHERE owner_id = ? AND purpose = 'addon' AND plan_code LIKE 'saas:%' ORDER BY created_at DESC LIMIT 100`
    ).bind(auth.user.id).all();
    payments = rows.results || [];
  } catch (err) {
    if (!isMissingTableError(err)) throw err;
  }

  return jsonResponse({ entitlement, subscriptions, payments, plans: Object.values(SAAS_MODULE_PLANS) });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  // Customer creates a Razorpay order for a SaaS module (manual recharge/renew/upgrade). No auto-charge.
  const { env, request } = context;
  if (!isRazorpayRequest(env, request)) return errorJson('Razorpay is unavailable on this host.', 410);
  const dbRefundApproved = await resolveRefundPolicyApproval(env);
  const effectiveEnv = dbRefundApproved
    ? ({ ...env, PAYMENT_REFUND_POLICY_APPROVED: 'true' } as typeof env)
    : env;
  const status = getRazorpayPreviewStatus(effectiveEnv);
  const isPreviewRequest = isRazorpayPreviewRequest(env, request);
  const isProductionRequest = isRazorpayProductionRequest(env, request);
  if (!isPreviewRequest && status.mode === 'test') return json({ status: 'test_key_blocked', mode: 'test_blocked', message: 'Test keys are blocked in Production.' }, 410);
  if (status.mode === 'live' && !isProductionRequest) return json({ status: 'live_host_blocked', mode: 'live_blocked', message: 'Razorpay Live Mode is authorized only on the Production host.' }, 410);
  const readiness = getPaymentReadiness(effectiveEnv);
  const readinessWithDb = {
    ...readiness,
    refundPolicyApproved: dbRefundApproved,
    readyForLivePayments:
      readiness.readyForLivePayments ||
      (dbRefundApproved && readiness.merchantApprovalVerified && readiness.livePaymentAuthorizationVerified && status.mode === 'live'),
  };
  if (status.mode === 'test') {
    if (!readiness.readyForTestPayments) return json({ status: 'checkout_blocked_test_mode', error: 'Razorpay Test Mode is not configured. Test keys (rzp_test_) are required.' }, 403);
  }
  if (status.mode === 'live') {
    if (!readinessWithDb.readyForLivePayments) return json({ status: 'checkout_blocked_refund_policy', error: PACKAGE_CHECKOUT_BLOCKED_NOTICE }, 403);
  }
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) return json({ status: 'setup_required', mode: status.mode, message: status.message }, status.mode === 'live_locked' ? 403 : 503);
  const checkoutKeyId = getRazorpayCheckoutKeyId(effectiveEnv);
  const expectedKeyPrefix = status.mode === 'live' ? 'rzp_live_' : 'rzp_test_';
  if (!checkoutKeyId || !checkoutKeyId.startsWith(expectedKeyPrefix)) return errorJson('Razorpay checkout key is unavailable.', 503);

  const auth = await requireVerifiedEmail(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);
  const rl = await checkRateLimit(env, `saas_sub_create:${auth.user.id}:${getClientIp(request)}`, 10, 3600);
  if (!rl.allowed) return rateLimitResponse(rl, 'Too many order attempts. Please wait and try again.');

  const tenantId = await resolveTenantId(env, auth.user.id, false);
  if (tenantId === null) return noTenant();

  const body = await parseJsonBody<{ moduleCode?: string; billingCycle?: 'monthly'|'yearly'; action?: 'renew'|'upgrade'|'recharge' }>(request);
  const moduleCode = sanitizeText(body?.moduleCode || '', 40).toLowerCase();
  const billingCycle = body?.billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const action = (body?.action === 'renew' || body?.action === 'upgrade' || body?.action === 'recharge') ? body.action : 'recharge';
  if (!isSaasModuleCode(moduleCode)) return errorJson('Invalid moduleCode.', 400);
  const resolved = await resolveSaasModulePrice(env, moduleCode, billingCycle);
  if (!resolved || !resolved.published) return errorJson('This module is not available for checkout at the moment.', 404);
  const plan = getSaasModulePlan(moduleCode);
  if (!plan) return errorJson('Module plan is unavailable.', 404);
  const effectivePriceInr = resolved.priceInr;

  const gstConfig = await getPlatformGstConfig(env);
  const effectiveGstPercent = resolveEffectiveGstPercent(gstConfig.registrationStatus, gstConfig.taxRatePercent ?? 18);
  const baseAmountInr = effectivePriceInr;
  const gstAmountInr = Math.round((baseAmountInr * effectiveGstPercent) / 100);
  const totalAmountInr = baseAmountInr + gstAmountInr;
  if (totalAmountInr <= 0) return errorJson('Invalid module pricing.', 400);

  const planCode = `saas:${moduleCode}:${billingCycle}`;
  const receipt = `rzp_saas_${Date.now().toString(36)}_${randomHex(3)}`.slice(0, 40);
  const notes = { gateway: `razorpay_${status.mode}`, purpose: 'saas_module', module_code: moduleCode, plan_code: planCode, user_id: auth.user.id, tenant_id: String(tenantId), billing_cycle: billingCycle, action };

  try {
    const order = await createRazorpayOrder(effectiveEnv, { amountInr: totalAmountInr, currency: 'INR', receipt, notes });
    if (!order.id) return errorJson('Razorpay did not return an order id.', 502);
    await env.DB.prepare(
      `INSERT INTO platform_payments (
        website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
        base_amount_inr, setup_fee_inr, gst_amount_inr, amount_inr, currency,
        razorpay_mode, razorpay_order_id, signature_verified, status,
        subscription_id, notes_json, created_at, updated_at
      ) VALUES (NULL, ?, 'addon', ?, ?, ?, ?, 0, ?, ?, 'INR', ?, ?, 0, 'created', NULL, ?, datetime('now'), datetime('now'))`
    ).bind(auth.user.id, planCode, `SaaS Module: ${plan.name}`, billingCycle, baseAmountInr, gstAmountInr, totalAmountInr, status.mode, order.id, JSON.stringify(notes)).run();

    // Pre-create a pending subscription record (activated only by verified webhook).
    try {
      await env.DB.prepare(
        `INSERT INTO saas_module_subscriptions (tenant_id, owner_user_id, module_code, plan_code, billing_cycle, status, amount_inr, currency, razorpay_order_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?, 'INR', ?, datetime('now'), datetime('now'))`
      ).bind(tenantId, auth.user.id, moduleCode, planCode, billingCycle, totalAmountInr, order.id).run();
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
      // migration missing is handled by entitlement check; but do not block order record? safer to fail.
      return errorJson('Subscription entitlement storage is not available on this deployment.', 503);
    }

    return json({ status: 'created', gateway: 'razorpay', mode: status.mode, checkoutKeyId, order: { id: order.id, amount: order.amount, currency: order.currency, receipt: order.receipt, status: order.status }, moduleCode, billingCycle, action, amountInr: totalAmountInr, invoiceBreakdown: { planCode, planName: plan.name, billingCycle, baseAmountInr, setupFeeInr: 0, gstPercent: effectiveGstPercent, gstAmountInr }, message: 'Verify payment server-side. Entitlement activates only after verified Razorpay webhook.' }, 201);
  } catch (error) {
    if (error instanceof RazorpayGatewayError) return json({ error: error.message, code: error.code, upstreamStatus: error.upstreamStatus, mode: status.mode }, 502);
    const msg = error instanceof Error ? error.message : 'Unable to create order.'; return errorJson(msg, 502);
  }
}








