// ============================================================================
// POST /api/razorpay/create-order — Preview-only server-side Test order creation
// - Price is resolved from D1 subscription_plans; browser never supplies amount.
// - Requires a verified Supabase session.
// - Records the order in platform_payments with razorpay_mode='test'.
// ============================================================================

import { requireVerifiedEmail, requireWebsiteAccess } from '../_auth';
import { getPlatformGstConfig } from '../_gst';
import {
  AUTHORIZED_WEBSITE_PACKAGE_CODES,
  getRazorpayTestPackage,
  isAuthorizedWebsitePackageCode,
  isRazorpayTestPackageCode,
  isTemplatePlanCode,
  TEMPLATE_PLAN_CODE_PREFIX,
  CINEBHARAT_PLAN_CODE,
  isPremiumPortalPlanCode,
} from '../_planTiers';
import { APPROVED_PACKAGE_CODES, getTemplatePackage } from '../../../src/lib/templatePackageMapping';
import { CINEBHARAT_BASE_PRICE_INR } from '../../../src/data/cinebharatData';
import type { PagesContext } from '../_shared';
import {
  checkRateLimit,
  errorJson,
  getClientIp,
  json,
  parseJsonBody,
  randomHex,
  rateLimitResponse,
  sanitizeText,
} from '../_shared';
import { getPaymentReadiness, resolveRefundPolicyApproval } from '../payments/_readiness';
import { resolveEffectiveGstPercent } from '../../../src/lib/gstConfig';
import { PACKAGE_CHECKOUT_BLOCKED_NOTICE } from '../../../src/lib/packageCheckoutDisclosure';
import {
  RazorpayGatewayError,
  buildRazorpayCredentialMetadata,
  createRazorpayOrder,
  envValue,
  getRazorpayCheckoutKeyId,
  getRazorpayPreviewStatus,
  isRazorpayProductionRequest,
  isRazorpayRequest,
  isRazorpayPreviewRequest,
} from './_shared';

function razorpayCreateOrderErrorResponse(error: unknown, context: PagesContext): Response {
  if (error instanceof RazorpayGatewayError) {
    const status = getRazorpayPreviewStatus(context.env);
    const { keyIdMetadata, secretMetadata } = buildRazorpayCredentialMetadata(context.env);
    let deploymentHost = '';
    try {
      deploymentHost = new URL(context.request.url).hostname.toLowerCase();
    } catch {
      deploymentHost = '';
    }
    return json(
      {
        error: error.message,
        code: error.code,
        upstreamStatus: error.upstreamStatus,
        mode: status.mode,
        keyIdPrefix: status.keyIdPrefix,
        maskedKeyId: keyIdMetadata.maskedKeyId,
        secretConfigured: secretMetadata.configured,
        secretStartsWithRzpPrefix: secretMetadata.startsWithRzpPrefix,
        deploymentHost,
        cfPagesBranch: envValue(context.env, 'CF_PAGES_BRANCH') || 'unset',
      },
      502
    );
  }
  const message = error instanceof Error ? error.message : 'Unable to create Razorpay Test order.';
  return errorJson(message, 502);
}

interface PlanRow {
  code: string;
  name: string;
  monthly_price_inr: number;
  yearly_price_inr: number;
  setup_fee_inr: number;
  gst_percent: number;
}

const ALLOWED_PURPOSES = new Set([
  'platform_subscription',
  'website_purchase',
  'domain_service',
  'addon',
]);

// Legacy SaaS plan codes cannot be attached to a business website package.
const LEGACY_SAAS_PLAN_CODES = new Set([
  'starter',
  'business',
  'ecommerce',
  'premium',
  'enterprise',
]);

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isRazorpayRequest(context.env, context.request)) {
    return errorJson('Razorpay is unavailable on this host.', 410);
  }

  const status = getRazorpayPreviewStatus(context.env);
  const isPreviewRequest = isRazorpayPreviewRequest(context.env, context.request);
  const isProductionRequest = isRazorpayProductionRequest(context.env, context.request);

  if (!isPreviewRequest && status.mode === 'test') {
    return json({ status: 'test_key_blocked', mode: 'test_blocked', message: 'Test keys are blocked in Production.' }, 410);
  }
  if (status.mode === 'live' && !isProductionRequest) {
    return json(
      {
        status: 'live_host_blocked',
        mode: 'live_blocked',
        message: 'Razorpay Live Mode is authorized only on the Production host.',
      },
      410
    );
  }

  const dbRefundApproved = await resolveRefundPolicyApproval(context.env);
  const readiness = getPaymentReadiness(context.env);
  const readinessWithDb = {
    ...readiness,
    refundPolicyApproved: dbRefundApproved,
    readyForLivePayments:
      dbRefundApproved &&
      readiness.merchantApprovalVerified &&
      readiness.livePaymentAuthorizationVerified,
  };

  // Test Mode: gated by test key configuration only, NOT by refund policy approval.
  // Test Mode is sandbox-only and never moves real money.
  if (status.mode === 'test') {
    if (!getPaymentReadiness(context.env).readyForTestPayments) {
      return json(
        {
          status: 'checkout_blocked_test_mode',
          error: 'Razorpay Test Mode is not configured. Test keys (rzp_test_) are required.',
        },
        403
      );
    }
  }
  // Live Mode: requires full readiness including Owner-approved refund policy.
  if (status.mode === 'live') {
    if (!readinessWithDb.readyForLivePayments) {
      return json(
        {
          status: 'checkout_blocked_refund_policy',
          error: PACKAGE_CHECKOUT_BLOCKED_NOTICE,
        },
        403
      );
    }
  }

  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    return json(
      {
        status: status.mode === 'live_locked' ? 'live_key_blocked' : 'setup_required',
        mode: status.mode,
        keyIdPrefix: status.keyIdPrefix,
        message: status.message,
      },
      status.mode === 'live_locked' ? 403 : 503
    );
  }

  // Checkout.js needs the publishable key ID. Its prefix must match the active
  // runtime mode (rzp_test_ in Preview, rzp_live_ in Production) and no secret
  // is ever returned.
  const checkoutKeyId = getRazorpayCheckoutKeyId(context.env);
  const expectedKeyPrefix = status.mode === 'live' ? 'rzp_live_' : 'rzp_test_';
  if (!checkoutKeyId || !checkoutKeyId.startsWith(expectedKeyPrefix)) {
    return errorJson(
      status.mode === 'live'
        ? 'Razorpay Live checkout key is unavailable.'
        : 'Razorpay Test checkout key is unavailable.',
      503
    );
  }

  const auth = await requireVerifiedEmail(context.request, context.env);
  if (!auth.ok) return auth.response;
  if (!context.env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(
    context.env,
    `razorpay_create:${auth.user.id}:${getClientIp(context.request)}`,
    10,
    3600
  );
  if (!rl.allowed) {
    return rateLimitResponse(rl, 'Too many Razorpay order attempts. Please wait and try again.');
  }

  const body = await parseJsonBody<{
    planCode?: string;
    billingCycle?: 'monthly' | 'yearly';
    websiteId?: string;
    tenantId?: string | number;
    purpose?: string;
    proposalId?: string;
    resellerDealId?: number;
    secureToken?: string;
    customization?: string;
  }>(context.request);

  const planCode = sanitizeText(body?.planCode || '', 40).toLowerCase();
  const proposalId = body?.proposalId ? Number(body.proposalId) : null;
  const resellerDealId = body?.resellerDealId ? Number(body.resellerDealId) : null;
  const secureToken = typeof body?.secureToken === 'string' ? body.secureToken.trim() : '';
  const customization = typeof body?.customization === 'string' ? body.customization.trim() : '';

  // Proposal-based order: amount is derived from price snapshot, never from client
  if (proposalId) {
    if (!context.env.DB) return errorJson('Database binding is not configured.', 503);

    const proposal = await context.env.DB.prepare(
      'SELECT * FROM platform_proposals WHERE id = ? LIMIT 1'
    )
      .bind(proposalId)
      .first<Record<string, any>>();

    if (!proposal) {
      return errorJson('Proposal not found.', 404);
    }

    // Verify secure token if provided (for unauthenticated proposal access)
    if (secureToken) {
      if (!proposal.secure_token || proposal.secure_token !== secureToken) {
        return errorJson('Invalid proposal access token.', 403);
      }
      // Token-based access: use proposal owner_id for payment record
    } else {
      // Auth already verified above; check ownership
      const isOwner =
        proposal.owner_id === auth.user.id ||
        proposal.owner_id === auth.user.authSubject ||
        (proposal.customer_email && proposal.customer_email.toLowerCase() === auth.user.email.toLowerCase());
      if (!isOwner && !auth.user.isOwner && !auth.user.isSuperAdmin) {
        return errorJson('Forbidden: you cannot create an order for this proposal.', 403);
      }
    }

    // Require accepted_locked status before checkout
    if (proposal.status !== 'accepted_locked' && proposal.delivery_status !== 'approved') {
      return errorJson('Proposal must be accepted and price-locked before checkout.', 409);
    }

    // Check expiry
    if (proposal.expires_at && new Date(proposal.expires_at).getTime() < Date.now()) {
      return errorJson('Proposal has expired. Please request a new proposal.', 410);
    }

    // Amount is authoritative from the proposal record (price snapshot already frozen)
    const totalAmountInr = Number(proposal.grand_total_inr) || Number(proposal.development_fee_inr) || 0;
    if (totalAmountInr <= 0) {
      return errorJson('Invalid proposal pricing — total is zero.', 400);
    }

    const baseAmountInr = Number(proposal.development_fee_inr || 0);
    const gstAmountInr = Number(proposal.gst_inr || 0);
    const setupFeeInr = 0;
    const planName = proposal.package_name || 'Proposal-based Website';
    const planCodeFinal = proposal.package_code || 'proposal';
    const effectivePurpose = 'website_purchase';
    const effectiveBillingCycle = 'one_time';
    const websiteId = proposal.website_id || null;

    const receipt = `rzp_prop_${Date.now().toString(36)}_${randomHex(3)}`.slice(0, 40);
    const notes = {
      gateway: `razorpay_${status.mode}`,
      plan_code: planCodeFinal,
      plan_name: planName,
      user_id: auth.user.id,
      website_id: websiteId || '',
      purpose: effectivePurpose,
      proposal_id: String(proposalId),
      proposal_number: proposal.proposal_number,
    };

    try {
      const order = await createRazorpayOrder(context.env, {
        amountInr: totalAmountInr,
        currency: 'INR',
        receipt,
        notes,
      });
      if (!order.id) {
        return errorJson('Razorpay did not return an order id.', 502);
      }

      await context.env.DB.prepare(
        `INSERT INTO platform_payments (
          website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
          base_amount_inr, setup_fee_inr, gst_amount_inr, amount_inr, currency,
          razorpay_mode, razorpay_order_id, signature_verified, status,
          subscription_id, notes_json, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, 'INR',
          ?, ?, 0, 'created',
          NULL, ?, datetime('now'), datetime('now')
        )`
      )
        .bind(
          websiteId,
          auth.user.id,
          effectivePurpose,
          planCodeFinal,
          planName,
          effectiveBillingCycle,
          baseAmountInr,
          setupFeeInr,
          gstAmountInr,
          totalAmountInr,
          status.mode,
          order.id,
          JSON.stringify(notes)
        )
        .run();

      return json(
        {
          status: 'created',
          gateway: 'razorpay',
          mode: status.mode,
          keyIdPrefix: status.keyIdPrefix,
          checkoutKeyId: getRazorpayCheckoutKeyId(context.env),
          order: {
            id: order.id,
            amount: order.amount,
            currency: order.currency,
            receipt: order.receipt,
            status: order.status,
          },
          amountInr: totalAmountInr,
          proposalId,
          proposalNumber: proposal.proposal_number,
          invoiceBreakdown: {
            planCode: planCodeFinal,
            planName,
            billingCycle: effectiveBillingCycle,
            baseAmountInr,
            setupFeeInr,
            gstPercent: Number(proposal.gst_percent || 0),
            gstAmountInr,
          },
          message: 'Verify the payment signature server-side. PAID status is set only by a verified Razorpay webhook.',
        },
        201
      );
    } catch (error) {
      return razorpayCreateOrderErrorResponse(error, context);
    }
  }

  // Owner-priced customer reseller deal checkout: amount comes strictly from D1 owner_reseller_deals
  if (resellerDealId && Number.isInteger(resellerDealId) && resellerDealId > 0) {
    const deal = await context.env.DB.prepare(
      `SELECT * FROM owner_reseller_deals WHERE id = ? LIMIT 1`
    )
      .bind(resellerDealId)
      .first<Record<string, any>>();

    if (!deal) {
      return errorJson('Reseller deal not found.', 404);
    }
    const ownsDeal =
      deal.customer_user_id === auth.user.id ||
      deal.customer_user_id === auth.user.authSubject ||
      (deal.customer_email && String(deal.customer_email).toLowerCase() === (auth.user.email || '').toLowerCase());
    if (!ownsDeal && !auth.user.isOwner) {
      return errorJson('Forbidden: you cannot pay for another customer deal.', 403);
    }
    if (deal.deal_status === 'revoked' || deal.deal_status === 'suspended') {
      return errorJson('This website deal is suspended or revoked.', 409);
    }
    if (deal.payment_mode !== 'razorpay') {
      return errorJson('Online Razorpay payment is not enabled for this package.', 400);
    }
    if (deal.payment_status === 'paid') {
      return errorJson('This website package has already been paid.', 409);
    }

    const baseAmountInr = Math.round(Number(deal.selling_price_inr || 0));
    if (!Number.isFinite(baseAmountInr) || baseAmountInr <= 0) {
      return errorJson('Reseller deal selling price must be greater than ₹0 for Razorpay checkout.', 400);
    }

    const gstConfig = await getPlatformGstConfig(context.env);
    const gstPercent = resolveEffectiveGstPercent(
      gstConfig.registrationStatus,
      gstConfig.taxRatePercent ?? 18
    );
    const gstAmountInr = Math.round((baseAmountInr * gstPercent) / 100);
    const totalAmountInr = baseAmountInr + gstAmountInr;
    const effectiveCycle =
      deal.billing_cycle === 'monthly' || deal.billing_cycle === 'yearly'
        ? String(deal.billing_cycle)
        : 'one_time';
    const planCodeFinal = 'business-website';
    const planNameFinal = sanitizeText(String(deal.package_name || 'Custom Website Package'), 120);
    const receipt = `rzp_res_${Date.now().toString(36)}_${randomHex(3)}`.slice(0, 40);
    const notes = {
      gateway: `razorpay_${status.mode}`,
      plan_code: planCodeFinal,
      plan_name: planNameFinal,
      user_id: auth.user.id,
      website_id: String(deal.website_id || ''),
      purpose: 'website_purchase',
      reseller_deal_id: String(deal.id),
      deal_number: String(deal.deal_number || ''),
      base_amount_inr: String(baseAmountInr),
      discount_inr: String(Number(deal.discount_inr || 0)),
      gst_percent: String(gstPercent),
      gst_amount_inr: String(gstAmountInr),
    };

    try {
      const order = await createRazorpayOrder(context.env, {
        amountInr: totalAmountInr,
        currency: 'INR',
        receipt,
        notes,
      });
      if (!order.id) {
        return errorJson('Razorpay did not return an order id.', 502);
      }

      await context.env.DB.prepare(
        `INSERT INTO platform_payments (
          website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
          base_amount_inr, setup_fee_inr, gst_amount_inr, amount_inr, currency,
          razorpay_mode, razorpay_order_id, signature_verified, status,
          subscription_id, notes_json, created_at, updated_at
        ) VALUES (
          ?, ?, 'website_purchase', ?, ?, ?,
          ?, 0, ?, ?, 'INR',
          ?, ?, 0, 'created',
          NULL, ?, datetime('now'), datetime('now')
        )`
      )
        .bind(
          deal.website_id,
          auth.user.id,
          planCodeFinal,
          planNameFinal,
          effectiveCycle,
          baseAmountInr,
          gstAmountInr,
          totalAmountInr,
          status.mode,
          order.id,
          JSON.stringify(notes)
        )
        .run();

      await context.env.DB.prepare(
        `UPDATE owner_reseller_deals
         SET razorpay_order_id = ?, payment_status = 'order_created', updated_at = datetime('now')
         WHERE id = ? AND payment_status <> 'paid'`
      )
        .bind(order.id, deal.id)
        .run();

      return json(
        {
          status: 'created',
          gateway: 'razorpay',
          mode: status.mode,
          keyIdPrefix: status.keyIdPrefix,
          checkoutKeyId: getRazorpayCheckoutKeyId(context.env),
          order: {
            id: order.id,
            amount: order.amount,
            currency: order.currency,
            receipt: order.receipt,
            status: order.status,
          },
          amountInr: totalAmountInr,
          resellerDealId: Number(deal.id),
          dealNumber: deal.deal_number,
          invoiceBreakdown: {
            planCode: planCodeFinal,
            planName: planNameFinal,
            billingCycle: effectiveCycle,
            baseAmountInr,
            setupFeeInr: 0,
            gstPercent,
            gstAmountInr,
          },
          message: 'Verify payment signature server-side. Genuine invoice and PAID status activate after verified Razorpay webhook.',
        },
        201
      );
    } catch (error) {
      return razorpayCreateOrderErrorResponse(error, context);
    }
  }

  if (!planCode) {
    return errorJson('planCode is required to create a Razorpay Test order.', 400);
  }
  let billingCycle: 'monthly' | 'yearly' | 'one_time' =
    body?.billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const purpose =
    body?.purpose && ALLOWED_PURPOSES.has(body.purpose) ? body.purpose : 'platform_subscription';

  // TEST ONLY packages (razorpay-test-01..10): server-side registry above —
  // never D1, never public pricing. Strictly Preview + Razorpay Test Mode;
  // the production test-mode allowance flag is deliberately NOT honored here.
  const razorpayTestPackage = getRazorpayTestPackage(planCode);
  if (isRazorpayTestPackageCode(planCode)) {
    if (!razorpayTestPackage) {
      return errorJson(`Unknown TEST ONLY packageCode "${planCode}".`, 404);
    }
    if (!auth.user.isOwner && !auth.user.isSuperAdmin) {
      return errorJson('TEST ONLY packages are restricted to authorized Owner/Admin accounts.', 403);
    }
    if (!isPreviewRequest || status.mode !== 'test') {
      return json(
        {
          status: 'test_package_preview_only',
          error: 'TEST ONLY packages are available only on the Preview deployment in Razorpay Test Mode.',
        },
        403
      );
    }
    if (body?.purpose && body.purpose !== 'addon') {
      return errorJson('TEST ONLY packages must use purpose "addon".', 400);
    }
    const testWebsiteRef = sanitizeText(body?.websiteId || (body?.tenantId ? String(body.tenantId) : ''), 120);
    if (testWebsiteRef) {
      return errorJson('TEST ONLY packages cannot be attached to a website.', 400);
    }
  }

  let plan: PlanRow | null = null;
  if (razorpayTestPackage) {
    const gstConfig = await getPlatformGstConfig(context.env);
    const gstPercent = resolveEffectiveGstPercent(
      gstConfig.registrationStatus,
      gstConfig.taxRatePercent ?? 18
    );
    plan = {
      code: razorpayTestPackage.code,
      name: razorpayTestPackage.name,
      monthly_price_inr: razorpayTestPackage.priceInr,
      yearly_price_inr: razorpayTestPackage.priceInr,
      setup_fee_inr: 0,
      gst_percent: gstPercent,
    } as PlanRow;
  } else {
    plan = await context.env.DB.prepare(
      'SELECT code, name, monthly_price_inr, yearly_price_inr, setup_fee_inr, gst_percent FROM subscription_plans WHERE code = ? AND is_active = 1 LIMIT 1'
    )
      .bind(planCode)
      .first<PlanRow>();
  }

  // Per-template SKUs (tpl-*) resolve pricing from the approved package
  // mapping instead of D1 subscription_plans. All 36 tpl-* rows are seeded
  // inactive/zero-price until the Owner activates them; this fallback charges
  // the mapped package price (Starter ₹2,999 / Gold ₹7,999 / Premium ₹14,999)
  // without any D1 write or price activation.
  if (!plan && isTemplatePlanCode(planCode)) {
    const templateId = planCode.slice(TEMPLATE_PLAN_CODE_PREFIX.length);
    const assignment = getTemplatePackage(templateId);
    if (assignment) {
      const pkg = APPROVED_PACKAGE_CODES[assignment.packageCode];
      const gstConfig = await getPlatformGstConfig(context.env);
      const gstPercent = resolveEffectiveGstPercent(
        gstConfig.registrationStatus,
        gstConfig.taxRatePercent ?? 18
      );
      plan = {
        code: planCode,
        name: `${pkg.name} Package — ${templateId}`,
        monthly_price_inr: pkg.price,
        yearly_price_inr: pkg.price,
        setup_fee_inr: 0,
        gst_percent: gstPercent,
      } as PlanRow;
    }
  }

  // CineBharat standalone portal SKU (portal-cinebharat-premium) — fixed ₹8,999
  // one-time price. Not in subscription_plans; resolve from catalog constant.
  if (!plan && isPremiumPortalPlanCode(planCode)) {
    const gstConfig = await getPlatformGstConfig(context.env);
    const gstPercent = resolveEffectiveGstPercent(
      gstConfig.registrationStatus,
      gstConfig.taxRatePercent ?? 18
    );
    plan = {
      code: planCode,
      name: 'CineBharat – Premium Movie & Entertainment Portal',
      monthly_price_inr: CINEBHARAT_BASE_PRICE_INR,
      yearly_price_inr: CINEBHARAT_BASE_PRICE_INR,
      setup_fee_inr: 0,
      gst_percent: gstPercent,
    } as PlanRow;
  }

  if (!plan) {
    return errorJson(`Unknown or inactive planCode "${planCode}".`, 404);
  }

  const isWebsitePackage = isAuthorizedWebsitePackageCode(plan.code);
  // Catalog website packages must be bound to a real, owned website. Template
  // and CineBharat SKUs may still be purchased before a business website exists.
  const isCatalogWebsitePackage = AUTHORIZED_WEBSITE_PACKAGE_CODES.has(plan.code);
  const isLegacySaas = LEGACY_SAAS_PLAN_CODES.has(plan.code);
  if (purpose === 'website_purchase' && !isWebsitePackage) {
    return errorJson(
      `Plan "${plan.code}" cannot be purchased as a website package. Please select an authorized website package.`,
      400
    );
  }

  // Ownership is always resolved from D1. The browser can identify a website but
  // can never assert that it owns one.
  let websiteId: string | null = null;
  const rawWebsiteId = sanitizeText(
    body?.websiteId || (body?.tenantId ? String(body.tenantId) : ''),
    120
  );
  if (!rawWebsiteId && isCatalogWebsitePackage) {
    return errorJson(
      'A valid websiteId is required before purchasing a website package.',
      400
    );
  }
  if (rawWebsiteId) {
    const access = await requireWebsiteAccess(context.env, auth.user, rawWebsiteId, [
      'business_owner',
      'business_manager',
    ]);
    if (!access.ok) return access.response;
    websiteId = access.website.website_id;
  }

  if (isLegacySaas && (websiteId || purpose === 'website_purchase')) {
    return errorJson(
      `Legacy plan "${plan.code}" cannot be attached to a business website purchase.`,
      400
    );
  }

  const effectivePurpose = isRazorpayTestPackageCode(plan.code)
    ? 'addon'
    : isWebsitePackage
      ? 'website_purchase'
      : purpose;
  // Website packages, per-template SKUs, and TEST ONLY packages are one-time purchases.
  if (isWebsitePackage || isTemplatePlanCode(plan.code) || isRazorpayTestPackageCode(plan.code)) {
    billingCycle = 'one_time';
  }
  const effectiveBillingCycle = billingCycle;

  // The platform GST status is authoritative for every plan. When the platform
  // is not GST-registered, the listed price is the final price; no tax is added
  // even if a legacy catalog row still carries an 18% value.
  const gstConfig = await getPlatformGstConfig(context.env);
  const effectiveGstPercent = resolveEffectiveGstPercent(
    gstConfig.registrationStatus,
    plan.gst_percent
  );
  const baseAmountInr =
    effectiveBillingCycle === 'yearly' ? plan.yearly_price_inr : plan.monthly_price_inr;
  const setupFeeInr = plan.setup_fee_inr;
  const gstAmountInr = Math.round(((baseAmountInr + setupFeeInr) * effectiveGstPercent) / 100);
  const totalAmountInr = baseAmountInr + setupFeeInr + gstAmountInr;
  if (totalAmountInr <= 0) {
    return errorJson('Invalid package pricing calculated.', 400);
  }

  // Server-side duplicate purchase guard for standalone template SKUs & CineBharat portal.
  if (isTemplatePlanCode(plan.code) || isPremiumPortalPlanCode(plan.code)) {
    const existingPaid = await context.env.DB.prepare(
      `SELECT razorpay_order_id FROM platform_payments
       WHERE owner_id = ? AND plan_code = ? AND status = 'paid' AND signature_verified = 1
       LIMIT 1`
    )
      .bind(auth.user.id, plan.code)
      .first<{ razorpay_order_id: string }>();
    if (existingPaid?.razorpay_order_id) {
      return errorJson(
        'You have already purchased this template SKU. Duplicate order creation is blocked.',
        409
      );
    }
  }

  const receipt = `rzp_${status.mode}_${Date.now().toString(36)}_${randomHex(3)}`.slice(0, 40);
  const notes = {
    gateway: `razorpay_${status.mode}`,
    plan_code: plan.code,
    plan_name: plan.name,
    user_id: auth.user.id,
    website_id: websiteId || '',
    purpose: effectivePurpose,
    ...(isRazorpayTestPackageCode(plan.code) ? { test_only: 'true', test_package: plan.code } : {}),
    ...(customization ? { customization } : {}),
  };

  try {
    const order = await createRazorpayOrder(context.env, {
      amountInr: totalAmountInr,
      currency: 'INR',
      receipt,
      notes,
    });
    if (!order.id) {
      return errorJson('Razorpay did not return an order id.', 502);
    }

    await context.env.DB.prepare(
      `INSERT INTO platform_payments (
        website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
        base_amount_inr, setup_fee_inr, gst_amount_inr, amount_inr, currency,
        razorpay_mode, razorpay_order_id, signature_verified, status,
        subscription_id, notes_json, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, 'INR',
        ?, ?, 0, 'created',
        NULL, ?, datetime('now'), datetime('now')
      )`
    )
      .bind(
        websiteId,
        auth.user.id,
        effectivePurpose,
        plan.code,
        plan.name,
        effectiveBillingCycle,
        baseAmountInr,
        setupFeeInr,
        gstAmountInr,
        totalAmountInr,
        status.mode,
        order.id,
        JSON.stringify(notes)
      )
      .run();

    return json(
      {
        status: 'created',
        gateway: 'razorpay',
        mode: status.mode,
        keyIdPrefix: status.keyIdPrefix,
        checkoutKeyId,
        order: {
          id: order.id,
          amount: order.amount,
          currency: order.currency,
          receipt: order.receipt,
          status: order.status,
        },
        amountInr: totalAmountInr,
        invoiceBreakdown: {
          planCode: plan.code,
          planName: plan.name,
          billingCycle: effectiveBillingCycle,
          baseAmountInr,
          setupFeeInr,
          gstPercent: effectiveGstPercent,
          gstAmountInr,
        },
        message:
          'Verify the payment signature server-side. PAID status is set only by a verified Razorpay webhook.',
      },
      201
    );
  } catch (error) {
    return razorpayCreateOrderErrorResponse(error, context);
  }
}
