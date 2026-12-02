// ============================================================================
// POST /api/reseller/orders/verify
// Verifies Razorpay signature + executes domain/hosting provider provisioning.
// - Never trusts client payment success without HMAC verification.
// - Never marks a service order completed before the provider confirms!
// - Records idempotent commission entries (domain / hosting / website package).
// ============================================================================

import { requireVerifiedEmail } from '../../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../../_shared';
import {
  getRazorpayPreviewStatus,
  isRazorpayPreviewRequest,
  razorpayPreviewBlockedResponse,
  verifyRazorpayPaymentSignature,
} from '../../razorpay/_shared';
import {
  resellerClubDomainProvider,
  type DomainRegistrantContact,
} from '../_domainProvider';
import { resellerClubHostingProvider } from '../_hostingProvider';
import { recordOwnerCommissionEntry } from '../_commission';
import { domainKind } from '../../domains/_helpers';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!isRazorpayPreviewRequest(env, request)) {
    return razorpayPreviewBlockedResponse();
  }

  const auth = await requireVerifiedEmail(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rzpStatus = getRazorpayPreviewStatus(env);
  if (!rzpStatus.configured || rzpStatus.mode !== 'test') {
    return errorJson(rzpStatus.message, 503);
  }

  const body = await parseJsonBody<{
    orderId?: number;
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    nameservers?: string[];
    authCode?: string;
  }>(request);

  const rzpOrderId = sanitizeText(body?.razorpay_order_id || '', 120);
  const rzpPaymentId = sanitizeText(body?.razorpay_payment_id || '', 120);
  const rzpSignature = sanitizeText(body?.razorpay_signature || '', 200);
  if (!rzpOrderId || !rzpPaymentId || !rzpSignature) {
    return errorJson('Missing Razorpay payment signature fields.', 400);
  }

  const sigValid = await verifyRazorpayPaymentSignature(
    env,
    rzpOrderId,
    rzpPaymentId,
    rzpSignature
  );
  if (!sigValid) {
    return errorJson('Invalid Razorpay signature. Order remains unpaid.', 400);
  }

  const order = await env.DB.prepare(
    'SELECT * FROM reseller_service_orders WHERE gateway_order_id = ? LIMIT 1'
  )
    .bind(rzpOrderId)
    .first<Record<string, unknown>>();
  if (!order) return errorJson('Reseller service order not found.', 404);

  if (order.owner_id !== auth.user.id && order.owner_id !== auth.user.authSubject) {
    return errorJson('Forbidden: cannot verify another customer’s reseller order.', 403);
  }

  if (order.service_status === 'completed' && Number(order.provider_confirmed) === 1) {
    return jsonResponse({
      ok: true,
      duplicate: true,
      orderId: order.id,
      serviceStatus: 'completed',
      providerConfirmed: true,
    });
  }

  // Record verified test payment status first
  await env.DB.prepare(
    `UPDATE reseller_service_orders
     SET gateway_payment_id = ?,
         payment_status = 'paid',
         service_status = 'provider_processing',
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(rzpPaymentId, order.id)
    .run();

  let providerConfirmed = false;
  let providerRef = '';
  let providerMessage = '';

  const orderType = String(order.order_type || '');
  const domainName = String(order.domain_name || '');
  const hostingPlanCode = String(order.hosting_plan_code || '');

  // Execute Domain Provider Call when domain requested
  if (
    domainName &&
    (orderType === 'domain_register' ||
      orderType === 'domain_renew' ||
      orderType === 'domain_transfer' ||
      orderType === 'combined_package')
  ) {
    const regProf = order.registrant_profile_id
      ? await env.DB.prepare('SELECT * FROM domain_registrant_profiles WHERE id = ? LIMIT 1')
          .bind(order.registrant_profile_id)
          .first<Record<string, unknown>>()
      : null;

    const fullName = String(regProf?.full_name || '').trim();
    const regEmail = String(regProf?.email || '').trim();
    const regPhone = String(regProf?.phone || '').trim();
    const regAddress1 = String(regProf?.address_line1 || '').trim();
    const regCity = String(regProf?.city || '').trim();
    const regState = String(regProf?.state || '').trim();
    const regZip = String(regProf?.zipcode || '').trim();

    if (!fullName || !regEmail || !regPhone || !regAddress1 || !regCity || !regState || !regZip) {
      return errorJson(
        'Verified domain registrant contact profile is missing required phone or address details. Domain provisioning aborted without calling the registrar.',
        400
      );
    }

    const registrant: DomainRegistrantContact = {
      fullName,
      company: String(regProf?.company || ''),
      email: regEmail,
      phoneCc: String(regProf?.phone_cc || '91'),
      phone: regPhone,
      addressLine1: regAddress1,
      city: regCity,
      state: regState,
      country: String(regProf?.country || 'IN'),
      zipcode: regZip,
    };

    const execResult =
      orderType === 'domain_transfer'
        ? await resellerClubDomainProvider.transferDomain(env, {
            domainName,
            authCode: sanitizeText(body?.authCode || '', 120),
            registrant,
          })
        : await resellerClubDomainProvider.registerDomain(env, {
            domainName,
            years: Number(order.billing_years || 1),
            nameservers: Array.isArray(body?.nameservers) ? body.nameservers : [],
            registrant,
          });

    providerConfirmed = execResult.confirmed;
    providerRef = execResult.providerTransactionRef || execResult.providerOrderId;
    providerMessage = execResult.message;

    if (providerConfirmed) {
      const { extension } = domainKind(domainName);
      const tldRule = await env.DB.prepare(
        'SELECT * FROM reseller_commission_rules WHERE item_code = ? LIMIT 1'
      )
        .bind(extension)
        .first<Record<string, unknown>>();

      const wholesale = Number(tldRule?.wholesale_initial_inr || 0);
      const selling = Number(tldRule?.customer_initial_price_inr || 0);

      await recordOwnerCommissionEntry(env.DB, {
        idempotencyKey: `comm:order:${order.id}:${orderType === 'domain_renew' ? 'domain_renewal' : orderType === 'domain_transfer' ? 'domain_transfer' : 'domain_registration'}`,
        providerTransactionRef: providerRef,
        serviceOrderId: Number(order.id),
        customerId: String(order.owner_id),
        customerName: String(order.customer_name || ''),
        revenueGroup: 'domain',
        serviceType:
          orderType === 'domain_renew'
            ? 'domain_renewal'
            : orderType === 'domain_transfer'
              ? 'domain_transfer'
              : 'domain_registration',
        planOrDomain: domainName,
        providerName: 'ResellerClub',
        revenueModel: 'reseller_margin',
        providerWholesaleCostInr: wholesale,
        customerSellingPriceInr: selling,
        paymentStatus: 'paid',
        settlementStatus: 'pending',
        environment: order.environment === 'live' ? 'live' : 'sandbox',
        notes: `Verified payment ${rzpPaymentId}; provider order ${execResult.providerOrderId}`,
      });
    }
  }

  // Execute Hosting Provider Call when external reseller hosting selected
  if (
    hostingPlanCode &&
    hostingPlanCode !== 'host-cf-edge-shared' &&
    (orderType === 'hosting_new' ||
      orderType === 'hosting_renew' ||
      orderType === 'hosting_upgrade' ||
      orderType === 'combined_package')
  ) {
    const planRow = await env.DB.prepare(
      'SELECT * FROM hosting_plans_catalog WHERE plan_code = ? LIMIT 1'
    )
      .bind(hostingPlanCode)
      .first<Record<string, unknown>>();

    if (planRow) {
      const provRes = await resellerClubHostingProvider.provisionAccount(env, {
        domainName: domainName || 'pending-domain.example',
        providerPlanId: String(planRow.provider_plan_id || ''),
        months: String(planRow.billing_cycle) === 'monthly' ? 1 : 12,
        customerId: String(order.owner_id),
      });
      if (provRes.confirmed) {
        providerConfirmed = true;
        providerRef = provRes.providerOrderId;
        await recordOwnerCommissionEntry(env.DB, {
          idempotencyKey: `comm:order:${order.id}:hosting`,
          providerTransactionRef: provRes.providerOrderId,
          serviceOrderId: Number(order.id),
          customerId: String(order.owner_id),
          customerName: String(order.customer_name || ''),
          revenueGroup: 'hosting',
          serviceType:
            orderType === 'hosting_renew'
              ? 'hosting_renewal'
              : orderType === 'hosting_upgrade'
                ? 'hosting_upgrade'
                : 'hosting_activation',
          planOrDomain: hostingPlanCode,
          providerName: 'ResellerClub Hosting',
          revenueModel: 'reseller_margin',
          providerWholesaleCostInr: Number(planRow.wholesale_initial_inr || 0),
          customerSellingPriceInr: Number(planRow.customer_initial_inr || 0),
          paymentStatus: 'paid',
          settlementStatus: 'pending',
          environment: order.environment === 'live' ? 'live' : 'sandbox',
        });
      } else {
        providerMessage = providerMessage || provRes.message;
      }
    }
  }

  // Website package only order completes once Razorpay signature is verified
  if (order.website_plan_code && !domainName && (!hostingPlanCode || hostingPlanCode === 'host-cf-edge-shared')) {
    providerConfirmed = true;
    providerRef = rzpPaymentId;
    providerMessage = 'Website package verified in Preview Test Mode.';
    await recordOwnerCommissionEntry(env.DB, {
      idempotencyKey: `comm:order:${order.id}:website_package`,
      providerTransactionRef: rzpPaymentId,
      serviceOrderId: Number(order.id),
      customerId: String(order.owner_id),
      customerName: String(order.customer_name || ''),
      revenueGroup: 'other',
      serviceType: 'website_package',
      planOrDomain: String(order.website_plan_code),
      providerName: 'Vijay Visuals',
      revenueModel: 'direct_service',
      providerWholesaleCostInr: 0,
      customerSellingPriceInr: Number(order.subtotal_inr || 0),
      paymentStatus: 'paid',
      settlementStatus: 'pending',
      environment: order.environment === 'live' ? 'live' : 'sandbox',
    });
  }

  // NEVER mark service_status completed before provider confirms!
  const finalServiceStatus = providerConfirmed ? 'completed' : 'provider_processing';
  await env.DB.prepare(
    `UPDATE reseller_service_orders
     SET provider_transaction_ref = ?,
         provider_confirmed = ?,
         service_status = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(providerRef, providerConfirmed ? 1 : 0, finalServiceStatus, order.id)
    .run();

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole,
    action: 'reseller_service_order_verified',
    targetType: 'reseller_service_orders',
    targetId: String(order.id),
    details: { providerConfirmed, finalServiceStatus },
  });

  return jsonResponse({
    ok: true,
    orderId: order.id,
    paymentStatus: 'paid',
    providerConfirmed,
    serviceStatus: finalServiceStatus,
    providerTransactionRef: providerRef,
    message:
      providerMessage ||
      (providerConfirmed
        ? 'Payment verified and provider confirmed.'
        : 'Payment verified, awaiting provider provisioning confirmation.'),
  });
}
