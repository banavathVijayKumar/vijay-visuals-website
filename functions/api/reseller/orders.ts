// ============================================================================
// GET & POST /api/reseller/orders
// Unified, Idempotent Reseller Order Creation (Domain / Hosting / Combined).
// - Enforces Razorpay Test Mode policy ONLY.
// - Enforces Owner Refund Policy readiness before creating paid orders.
// - Never trusts browser-supplied amounts: computes initial, renewal, GST
//   & wholesale margins server-side.
// - Captures verified Domain Registrant Profile so customer owns their domain.
// ============================================================================

import { requireUser, requireVerifiedEmail } from '../_auth';
import {
  PagesContext,
  checkRateLimit,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  randomHex,
  rateLimitResponse,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { getPlatformGstConfig } from '../_gst';
import { getPaymentReadiness } from '../payments/_readiness';
import {
  createRazorpayTestOrder,
  getRazorpayPreviewStatus,
  getRazorpayTestCheckoutKeyId,
  isRazorpayPreviewRequest,
  razorpayPreviewBlockedResponse,
} from '../razorpay/_shared';
import { getResellerClubCredentialsStatus } from './_domainProvider';
import { domainKind, normalizeAndValidateDomain } from '../domains/_helpers';
import {
  buildClearCustomerPriceSummary,
} from '../../../src/lib/resellerCatalog';

interface HostingPlanSummaryInput {
  planCode: string;
  name: string;
  billingCycle: 'monthly' | 'yearly';
  initialPriceInr: number;
  renewalPriceInr: number;
  isSharedIncludedTier?: boolean;
}
import { describeGstTreatment, resolveEffectiveGstPercent } from '../../../src/lib/gstConfig';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    const ordersRes = await env.DB.prepare(
      `SELECT id, idempotency_key, owner_id, website_id, order_type, domain_name,
              hosting_plan_code, website_plan_code, template_id, billing_years,
              provider_key, provider_transaction_ref, provider_confirmed,
              payment_gateway, gateway_order_id, payment_status, service_status,
              subtotal_inr, tax_inr, total_payable_inr, renewal_price_inr,
              tax_snapshot_json, pricing_breakdown_json, environment, created_at
       FROM reseller_service_orders
       WHERE owner_id = ? OR owner_id = ?
       ORDER BY created_at DESC LIMIT 100`
    )
      .bind(auth.user.id, auth.user.authSubject)
      .all();

    return jsonResponse({ ok: true, orders: ordersRes.results || [] });
  } catch (err) {
    return errorJson(
      err instanceof Error ? err.message : 'Unable to fetch reseller service orders.',
      503
    );
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  // Payment Gateway Policy: Razorpay Preview Test ONLY.
  if (!isRazorpayPreviewRequest(env, request)) {
    return razorpayPreviewBlockedResponse();
  }

  const auth = await requireVerifiedEmail(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `reseller_order:${auth.user.id}`, 15, 3600);
  if (!rl.allowed) return rateLimitResponse(rl, 'Too many order attempts. Please wait a moment.');

  const body = await parseJsonBody<{
    idempotencyKey?: string;
    orderType?:
      | 'domain_register'
      | 'domain_renew'
      | 'domain_transfer'
      | 'hosting_new'
      | 'hosting_renew'
      | 'hosting_upgrade'
      | 'combined_package';
    websiteId?: string;
    websitePlanCode?: string;
    templateId?: string;
    domainName?: string;
    billingYears?: number;
    hostingPlanCode?: string;
    registrant?: {
      fullName: string;
      company?: string;
      email: string;
      phoneCc?: string;
      phone: string;
      addressLine1: string;
      city: string;
      state: string;
      country?: string;
      zipcode: string;
      ownershipTermsAccepted: boolean;
    };
  }>(request);
  if (!body) return errorJson('Invalid JSON payload.', 400);

  const orderType = body.orderType || 'combined_package';
  const idempotencyKey = sanitizeText(body.idempotencyKey || `rso_${auth.user.id}_${randomHex(8)}`, 100);

  // Check idempotency first: if this key already created an order for this customer, return it
  const existing = await env.DB.prepare(
    'SELECT * FROM reseller_service_orders WHERE idempotency_key = ? LIMIT 1'
  )
    .bind(idempotencyKey)
    .first<Record<string, unknown>>();
  if (existing) {
    if (existing.owner_id !== auth.user.id && existing.owner_id !== auth.user.authSubject) {
      return errorJson('Forbidden.', 403);
    }
    return jsonResponse({ ok: true, duplicate: true, order: existing });
  }

  // Validate payment readiness & Razorpay Test Mode BEFORE charging anything
  const readiness = getPaymentReadiness(env);
  if (!readiness.refundPolicyApproved) {
    return jsonResponse(
      {
        status: 'checkout_blocked_refund_policy',
        error:
          'Online purchases are disabled until the Owner publishes written refund & cancellation terms.',
      },
      403
    );
  }

  const rzpStatus = getRazorpayPreviewStatus(env);
  if (!rzpStatus.configured || rzpStatus.mode !== 'test') {
    return jsonResponse(
      {
        status: rzpStatus.mode === 'live_locked' ? 'live_key_blocked' : 'setup_required',
        error: rzpStatus.message,
      },
      rzpStatus.mode === 'live_locked' ? 403 : 503
    );
  }
  const checkoutKeyId = getRazorpayTestCheckoutKeyId(env);
  if (!checkoutKeyId) {
    return errorJson('Razorpay Test checkout key is unavailable.', 503);
  }

  // Validate domain & registrant when a domain service is included
  let cleanDomain = '';
  let domainSelection: {
    domainName: string;
    extension: string;
    initialPriceInr: number;
    renewalPriceInr: number;
    years: number;
  } | null = null;
  let registrantProfileId: number | null = null;

  const needsDomain =
    orderType === 'domain_register' ||
    orderType === 'domain_renew' ||
    orderType === 'domain_transfer' ||
    (orderType === 'combined_package' && Boolean(body.domainName?.trim()));

  if (needsDomain) {
    const parsedDom = normalizeAndValidateDomain(body.domainName || '', env);
    if (!parsedDom.valid) return errorJson(parsedDom.error, 400);
    cleanDomain = parsedDom.domain;

    const { extension } = domainKind(cleanDomain);
    const tldRule = await env.DB.prepare(
      `SELECT * FROM reseller_commission_rules WHERE rule_scope = 'domain_tld' AND item_code = ? AND is_active = 1 LIMIT 1`
    )
      .bind(extension)
      .first<Record<string, unknown>>();
    if (!tldRule) {
      return errorJson(`Extension "${extension}" is not active or supported for purchase.`, 400);
    }

    const rcStatus = getResellerClubCredentialsStatus(env);
    if (!rcStatus.configured) {
      return jsonResponse(
        {
          status: 'credentials_required',
          error:
            'ResellerClub registrar credentials are pending setup. Domain purchase cannot proceed until sandbox/live registrar credentials are configured.',
        },
        503
      );
    }

    if (orderType === 'domain_register' || orderType === 'domain_transfer' || orderType === 'combined_package') {
      const reg = body.registrant;
      if (
        !reg ||
        !reg.ownershipTermsAccepted ||
        !sanitizeText(reg.fullName, 120) ||
        !sanitizeText(reg.email, 160) ||
        !sanitizeText(reg.phone, 20) ||
        !sanitizeText(reg.addressLine1, 200) ||
        !sanitizeText(reg.city, 80) ||
        !sanitizeText(reg.state, 80) ||
        !sanitizeText(reg.zipcode, 20)
      ) {
        return errorJson(
          'Verified domain registrant contact details and ownership terms acceptance are required so you keep 100% domain ownership.',
          400
        );
      }

      const profInsert = await env.DB.prepare(
        `INSERT INTO domain_registrant_profiles (
          owner_id, full_name, company, email, phone_cc, phone,
          address_line1, city, state, country, zipcode, ownership_terms_accepted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
        .bind(
          auth.user.id,
          sanitizeText(reg.fullName, 120),
          sanitizeText(reg.company || '', 120),
          sanitizeText(reg.email, 160),
          sanitizeText(reg.phoneCc || '91', 6),
          sanitizeText(reg.phone, 20),
          sanitizeText(reg.addressLine1, 200),
          sanitizeText(reg.city, 80),
          sanitizeText(reg.state, 80),
          sanitizeText(reg.country || 'IN', 4),
          sanitizeText(reg.zipcode, 20)
        )
        .run();
      registrantProfileId = Number(
        (profInsert as { meta?: { last_row_id?: number } })?.meta?.last_row_id || 0
      );
    }

    domainSelection = {
      domainName: cleanDomain,
      extension,
      initialPriceInr:
        orderType === 'domain_renew'
          ? Number(tldRule.customer_renewal_price_inr || 0)
          : Number(tldRule.customer_initial_price_inr || 0),
      renewalPriceInr: Number(tldRule.customer_renewal_price_inr || 0),
      years: Math.max(1, Math.min(5, Math.round(Number(body.billingYears || 1)))),
    };
  }

  // Validate website package if requested
  let websitePkg: { code: string; name: string; priceInr: number } | null = null;
  if (body.websitePlanCode?.trim()) {
    const pkgRow = await env.DB.prepare(
      `SELECT code, name, monthly_price_inr FROM subscription_plans WHERE code = ? AND is_active = 1 LIMIT 1`
    )
      .bind(sanitizeText(body.websitePlanCode, 60).toLowerCase())
      .first<{ code: string; name: string; monthly_price_inr: number }>();
    if (!pkgRow) {
      return errorJson('Selected website package is inactive or not found.', 400);
    }
    websitePkg = {
      code: pkgRow.code,
      name: pkgRow.name,
      priceInr: Number(pkgRow.monthly_price_inr || 0),
    };
  }

  // Validate hosting plan if requested (never allow inactive plans as purchasable!)
  let hostingSelection: HostingPlanSummaryInput | null = null;
  if (body.hostingPlanCode?.trim()) {
    const hRow = await env.DB.prepare(
      `SELECT * FROM hosting_plans_catalog WHERE plan_code = ? AND is_active = 1 LIMIT 1`
    )
      .bind(sanitizeText(body.hostingPlanCode, 80).toLowerCase())
      .first<Record<string, unknown>>();
    if (!hRow) {
      return errorJson('Selected hosting plan is inactive or unavailable.', 400);
    }
    if (
      Number(hRow.requires_provider_credentials) === 1 &&
      !getResellerClubCredentialsStatus(env).configured
    ) {
      return jsonResponse(
        {
          status: 'credentials_required',
          error:
            'Hosting provider credentials are required before purchasing external reseller hosting.',
        },
        503
      );
    }
    hostingSelection = {
      planCode: String(hRow.plan_code),
      name: String(hRow.name),
      billingCycle: hRow.billing_cycle === 'monthly' ? 'monthly' : 'yearly',
      initialPriceInr:
        orderType === 'hosting_renew'
          ? Number(hRow.customer_renewal_inr || 0)
          : Number(hRow.customer_initial_inr || 0),
      renewalPriceInr: Number(hRow.customer_renewal_inr || 0),
      isSharedIncludedTier: String(hRow.provider_key) === 'cloudflare_pages_shared',
    };
  }

  if (!websitePkg && !domainSelection && !hostingSelection) {
    return errorJson('Select at least one website package, domain, or hosting plan.', 400);
  }

  const gstConfig = await getPlatformGstConfig(env);
  const priceSummary = buildClearCustomerPriceSummary({
    websitePackage: websitePkg,
    domain: domainSelection,
    hosting: hostingSelection,
    gstStatus: gstConfig.registrationStatus,
    gstPercent: resolveEffectiveGstPercent(gstConfig.registrationStatus, gstConfig.taxRatePercent),
  });

  if (priceSummary.finalPayableInr <= 0) {
    return errorJson('Zero-rupee combined orders do not require paid gateway checkout.', 400);
  }

  const receipt = `vv_res_${Date.now().toString(36)}_${randomHex(3)}`.slice(0, 40);
  const rzpOrder = await createRazorpayTestOrder(env, {
    amountInr: priceSummary.finalPayableInr,
    currency: 'INR',
    receipt,
    notes: {
      gateway: 'razorpay_test',
      purpose: 'domain_service',
      order_type: orderType,
      user_id: auth.user.id,
      domain_name: cleanDomain,
    },
  });

  const taxSnapshot = describeGstTreatment({
    registrationStatus: gstConfig.registrationStatus,
    taxRegistrationId: gstConfig.gstin,
    gstAmountInr: priceSummary.gstAmountInr,
    verifiedPaidAndReceipt: false,
  });

  const insertRes = await env.DB.prepare(
    `INSERT INTO reseller_service_orders (
      idempotency_key, owner_id, customer_name, website_id, order_type,
      domain_name, hosting_plan_code, website_plan_code, template_id,
      billing_years, registrant_profile_id, provider_key,
      payment_gateway, gateway_order_id, payment_status, service_status,
      subtotal_inr, tax_inr, total_payable_inr, renewal_price_inr,
      tax_snapshot_json, pricing_breakdown_json, environment,
      created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?,
      'razorpay', ?, 'created', 'pending_payment',
      ?, ?, ?, ?,
      ?, ?, 'sandbox',
      datetime('now'), datetime('now')
    )`
  )
    .bind(
      idempotencyKey,
      auth.user.id,
      auth.user.fullName || auth.user.email,
      body.websiteId ? sanitizeText(body.websiteId, 80) : null,
      orderType,
      cleanDomain,
      hostingSelection?.planCode || '',
      websitePkg?.code || '',
      sanitizeText(body.templateId || '', 60),
      domainSelection?.years || 1,
      registrantProfileId,
      domainSelection ? 'resellerclub_domains' : hostingSelection ? 'resellerclub_hosting' : 'vijay_visuals',
      rzpOrder.id,
      priceSummary.subtotalInr,
      priceSummary.gstAmountInr,
      priceSummary.finalPayableInr,
      priceSummary.totalRecurringRenewalInr,
      JSON.stringify(taxSnapshot),
      JSON.stringify(priceSummary)
    )
    .run();

  const orderId = Number((insertRes as { meta?: { last_row_id?: number } })?.meta?.last_row_id || 0);

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole,
    action: 'reseller_service_order_created',
    targetType: 'reseller_service_orders',
    targetId: String(orderId),
    details: { orderType, totalPayableInr: priceSummary.finalPayableInr },
  });

  return jsonResponse(
    {
      ok: true,
      orderId,
      idempotencyKey,
      gateway: 'razorpay',
      mode: 'test',
      checkoutKeyId,
      razorpayOrder: rzpOrder,
      priceSummary,
    },
    201
  );
}
