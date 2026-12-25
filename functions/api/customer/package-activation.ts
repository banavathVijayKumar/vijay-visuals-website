// ============================================================================
// POST /api/customer/package-activation
// Verify Razorpay payment and check if package entitlement was activated.
// This endpoint is called by the frontend after Razorpay checkout completes
// to confirm the webhook has processed the payment and granted entitlement.
// ============================================================================

import { isRazorpayTestPackageCode, isTemplatePlanCode } from '../_planTiers';
import { requireUser } from '../_auth';
import { checkDurablePackageEntitlement } from '../_tenantAccess';
import { CloudflareEnv, PagesContext, errorJson, json, sanitizeText, writeAuditLog } from '../_shared';
import {
  buildRazorpayBasicAuthHeader,
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
  resolveRazorpayRuntimeStatus,
} from '../razorpay/_shared';
import { resolvePaymentReadiness } from '../payments/_readiness';

interface ActivationRequest {
  razorpayOrderId: string;
  razorpayPaymentId: string;
}

interface ActivationResponse {
  ok: boolean;
  activated?: boolean;
  alreadyActive?: boolean;
  activationStatus?: string;
  websiteId?: string;
  publicSlug?: string;
  websiteUrl?: string;
  status?: string;
}

/**
 * Queries the Razorpay API for payment status by order ID and matches the
 * exact expected payment ID. Enforces strict Preview/Production host,
 * mode, and Live readiness boundaries.
 */
async function fetchRazorpayPaymentStatus(
  env: CloudflareEnv,
  request: Request,
  orderId: string,
  expectedPaymentId: string
): Promise<{ id: string; orderId: string; status: string; amount: number; currency: string } | null> {
  const status = await resolveRazorpayRuntimeStatus(env);
  const readiness = await resolvePaymentReadiness(env);
  const previewAllowed = isRazorpayPreviewRequest(env, request) && status.mode === 'test';
  const productionAllowed =
    isRazorpayProductionRequest(env, request) &&
    status.mode === 'live' &&
    readiness.readyForLivePayments;
  if (!status.configured || (!previewAllowed && !productionAllowed)) return null;

  const authorization = buildRazorpayBasicAuthHeader(env);
  if (!authorization) return null;

  try {
    const response = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
      {
        method: 'GET',
        headers: {
          Authorization: authorization,
          'Content-Type': 'application/json',
        },
      }
    );
    if (!response.ok) return null;
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const items = Array.isArray(data?.items) ? data.items : [];
    const matched = items.find(
      (entry) => String((entry as Record<string, unknown>)?.id || '').trim() === expectedPaymentId
    ) as Record<string, unknown> | undefined;
    if (!matched) return null;
    const itemOrderId = String(matched.order_id || '').trim();
    if (itemOrderId && itemOrderId !== orderId) return null;
    return {
      id: String(matched.id || ''),
      orderId: itemOrderId || orderId,
      status: String(matched.status || ''),
      amount: Number(matched.amount ?? NaN),
      currency: String(matched.currency || ''),
    };
  } catch {
    return null;
  }
}

/**
 * Applies webhook-equivalent entitlement provisioning inline when Razorpay
 * API confirms the exact captured payment matches server order amount/currency.
 */
async function applyVerifiedPaymentEntitlement(
  context: PagesContext,
  ownerId: string,
  payment: {
    id: number;
    website_id: string | null;
    plan_code: string;
    plan_name: string;
    amount_inr: number;
    gst_amount_inr: number;
    currency: string;
    razorpay_order_id: string;
    razorpay_payment_id: string | null;
    razorpay_mode?: string | null;
    purpose: string;
    billing_cycle: string;
    notes_json?: string | null;
  },
  paymentId: string,
  providerAmountPaise: number,
  providerCurrency: string
): Promise<{ entitlementApplied: boolean; activationStatus: string; status: string; websiteId?: string | null }> {
  const { env } = context;
  if (!env.DB) {
    return {
      entitlementApplied: false,
      activationStatus: 'webhook_processing',
      status: 'Database binding is not configured.',
    };
  }

  const runtimeStatus = await resolveRazorpayRuntimeStatus(env);
  const ledgerMode = String(payment.razorpay_mode || '').trim().toLowerCase();
  if (runtimeStatus.mode === 'live' && ledgerMode !== 'live') {
    return {
      entitlementApplied: false,
      activationStatus: 'test_ledger_blocked_in_live',
      status: 'Test-mode payment rows cannot activate Live entitlements.',
      websiteId: payment.website_id,
    };
  }

  if (isRazorpayTestPackageCode(payment.plan_code || '')) {
    return {
      entitlementApplied: false,
      activationStatus: 'test_package_blocked',
      status: 'TEST ONLY packages never activate website entitlements.',
      websiteId: payment.website_id,
    };
  }

  const expectedPaise = Number.isFinite(Number(payment.amount_inr))
    ? Math.round(Number(payment.amount_inr) * 100)
    : NaN;
  const expectedCurrency = sanitizeText(String(payment.currency || 'INR'), 12).toUpperCase();
  const actualCurrency = sanitizeText(String(providerCurrency || ''), 12).toUpperCase();
  if (
    !Number.isFinite(expectedPaise) ||
    expectedPaise <= 0 ||
    !Number.isFinite(providerAmountPaise) ||
    providerAmountPaise !== expectedPaise ||
    !actualCurrency ||
    actualCurrency !== expectedCurrency
  ) {
    await writeAuditLog(env, {
      actorId: ownerId,
      actorRole: 'system',
      action: 'razorpay_package_activation_rejected',
      targetType: 'platform_payments',
      targetId: String(payment.id),
      details: {
        orderId: payment.razorpay_order_id,
        paymentId,
        expectedPaise,
        providerAmountPaise,
        expectedCurrency,
        actualCurrency,
      },
    });
    return {
      entitlementApplied: false,
      activationStatus: 'amount_or_currency_mismatch',
      status: 'Payment amount or currency did not match the server order.',
      websiteId: payment.website_id,
    };
  }

  // Provision entitlement using the same path as the webhook
  const {
    ensureWebsiteForPaidTemplateOrder,
    provisionPaidWebsitePackage,
    isPaidOneTimeWebsitePackage,
  } = await import('../payments/_websitePackageProvisioning');

  // Update ledger to 'paid' atomically and persist the verified payment ID for refunds/audits.
  const update = await env.DB.prepare(
    `UPDATE platform_payments
     SET razorpay_payment_id = ?, status = 'paid', signature_verified = 1,
         paid_at = datetime('now'), updated_at = datetime('now')
     WHERE razorpay_order_id = ? AND status <> 'paid'`
  )
    .bind(paymentId, payment.razorpay_order_id)
    .run();
  const entitlementApplied = Number(update?.meta?.changes || 0) > 0;

  let resolvedWebsiteId = String(payment.website_id || '').trim();
  if (!resolvedWebsiteId && isTemplatePlanCode(payment.plan_code || '')) {
    resolvedWebsiteId =
      (await ensureWebsiteForPaidTemplateOrder(env, {
        platformPaymentId: payment.id,
        ownerId,
        planCode: payment.plan_code || '',
        planName: payment.plan_name,
        orderId: payment.razorpay_order_id,
        razorpayPaymentId: paymentId,
        notesJson: payment.notes_json,
        existingWebsiteId: payment.website_id,
      })) || '';
  }

  if (!entitlementApplied && resolvedWebsiteId) {
    // Already paid by a concurrent webhook
    const entitlement = await checkDurablePackageEntitlement(env, resolvedWebsiteId, ownerId);
    return {
      entitlementApplied: true,
      activationStatus: entitlement.canPublish ? 'active' : 'entitlement_pending',
      status: entitlement.canPublish ? 'Package is active and website is published.' : 'Entitlement exists but publishing is not yet enabled.',
      websiteId: resolvedWebsiteId,
    };
  }

  const isOneTime = isPaidOneTimeWebsitePackage({
    entityType: 'platform_package',
    purpose: payment.purpose,
    billingCycle: payment.billing_cycle,
    planCode: payment.plan_code,
  });

  if (isOneTime && resolvedWebsiteId) {
    try {
      const provisionResult = await provisionPaidWebsitePackage(env, {
        entityType: 'platform_package',
        purpose: payment.purpose,
        billingCycle: payment.billing_cycle,
        planCode: payment.plan_code,
        referenceId: payment.plan_code,
        websiteId: resolvedWebsiteId,
        ownerId,
        orderId: payment.razorpay_order_id,
        razorpayPaymentId: paymentId,
        platformPaymentId: payment.id,
        source: 'retry_verify',
        publishWebsite: false,
      });
      if (provisionResult.handled && provisionResult.oneTimePackage) {
        await writeAuditLog(env, {
          actorId: ownerId,
          actorRole: 'system',
          action: 'razorpay_package_activation_fallback',
          targetType: 'platform_payments',
          targetId: String(payment.id),
          details: {
            orderId: payment.razorpay_order_id,
            paymentId,
            websiteId: resolvedWebsiteId,
            planCode: payment.plan_code,
          },
        });
        return {
          entitlementApplied: true,
          activationStatus: 'active',
          status: 'Package is active and website is published.',
          websiteId: resolvedWebsiteId,
        };
      }
    } catch {
      // Provisioning failed; ledger is paid but entitlement not yet active
    }
  }

  return {
    entitlementApplied: true,
    activationStatus: 'webhook_processing',
    status: 'Payment verified. Webhook is processing the package activation. Please retry in a few seconds.',
    websiteId: resolvedWebsiteId || null,
  };
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  let body: ActivationRequest;
  try {
    const text = await request.text();
    if (!text.trim()) return errorJson('Request body is required.', 400);
    body = JSON.parse(text);
  } catch {
    return errorJson('Invalid JSON body.', 400);
  }

  const razorpayOrderId = sanitizeText(body?.razorpayOrderId || '', 100);
  const razorpayPaymentId = sanitizeText(body?.razorpayPaymentId || '', 100);

  if (!razorpayOrderId || !razorpayPaymentId) {
    return errorJson('Both razorpayOrderId and razorpayPaymentId are required.', 400);
  }

  try {
    // Find the payment ledger entry by order ID so pre-webhook created rows
    // (where razorpay_payment_id is not yet populated) still resolve cleanly.
    const payment = await env.DB.prepare(
      `SELECT id, website_id, owner_id, plan_code, plan_name, status, signature_verified,
              base_amount_inr, gst_amount_inr, amount_inr, receipt, paid_at, created_at,
              razorpay_mode, razorpay_order_id, razorpay_payment_id, currency, purpose, billing_cycle, notes_json
       FROM platform_payments
       WHERE razorpay_order_id = ?
       ORDER BY id DESC LIMIT 1`
    )
      .bind(razorpayOrderId)
      .first<{
        id: number;
        website_id: string | null;
        owner_id: string;
        plan_code: string;
        plan_name: string;
        status: string;
        signature_verified: number;
        base_amount_inr: number;
        gst_amount_inr: number;
        amount_inr: number;
        receipt: string;
        paid_at: string | null;
        created_at: string;
        razorpay_mode: string | null;
        razorpay_order_id: string;
        razorpay_payment_id: string | null;
        currency: string;
        purpose: string;
        billing_cycle: string;
        notes_json: string | null;
      }>();

    if (!payment) {
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'payment_not_found',
        status: 'Payment record not found. Please contact support.',
      });
    }

    // Check if the user owns this website (or the pre-website payment row itself)
    let isOwner =
      Boolean(payment.owner_id) &&
      (payment.owner_id === auth.user.id || payment.owner_id === auth.user.authSubject);
    if (payment.website_id) {
      const ownership = await env.DB.prepare(
        `SELECT 1 FROM customer_website_publications
         WHERE website_id = ? AND (owner_id = ? OR owner_id = ?)
         LIMIT 1`
      )
        .bind(payment.website_id, auth.user.id, auth.user.authSubject)
        .first();
      isOwner = Boolean(ownership);
    }

    if (!isOwner) {
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'not_owner',
        status: 'You do not own this website.',
        websiteId: payment.website_id,
      });
    }

    if (payment.razorpay_payment_id && payment.razorpay_payment_id !== razorpayPaymentId) {
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'payment_mismatch',
        status: 'Razorpay payment ID does not match the recorded order.',
      });
    }

    // Check if payment is verified (signature verified via verify endpoint)
    const signatureVerified = payment.signature_verified === 1;
    const paymentStatus = String(payment.status || '').toLowerCase();
    const isPaid = ['paid', 'captured', 'settled', 'success'].includes(paymentStatus);

    // Case 1: Already paid and entitlement active
    if (isPaid && signatureVerified) {
      const targetWebsiteId = String(payment.website_id || '').trim();
      const entitlement = targetWebsiteId
        ? await checkDurablePackageEntitlement(env, targetWebsiteId, auth.user.id)
        : { hasActiveSubscription: false, canPublish: false };
      if (targetWebsiteId && entitlement.hasActiveSubscription && entitlement.canPublish) {
        const website = await env.DB.prepare(
          `SELECT public_slug, business_name FROM customer_website_publications
           WHERE website_id = ? LIMIT 1`
        )
          .bind(targetWebsiteId)
          .first<{ public_slug: string; business_name: string }>();
        const appBaseUrl = String(env.APP_BASE_URL || '').trim() || new URL(request.url).origin;
        const websiteUrl = website ? `${appBaseUrl}/${website.public_slug}` : '';
        return json({
          ok: true,
          activated: true,
          alreadyActive: true,
          activationStatus: 'active',
          websiteId: targetWebsiteId,
          publicSlug: website?.public_slug || null,
          websiteUrl,
          status: 'Package is active and website is published.',
        });
      }
      if (entitlement.hasActiveSubscription && !entitlement.canPublish) {
        return json({
          ok: true,
          activated: false,
          alreadyActive: false,
          activationStatus: 'entitlement_pending',
          websiteId: payment.website_id,
          status: 'Entitlement exists but publishing is not yet enabled.',
        });
      }
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'webhook_processing',
        websiteId: payment.website_id,
        status: 'Payment verified. Webhook is processing the package activation. Please retry in a few seconds.',
      });
    }

    // Case 2: Signature verified but ledger still 'created' — webhook may have been missed.
    // Query Razorpay API directly to confirm payment capture before marking paid.
    if (signatureVerified && !isPaid) {
      const razorpayPayment = await fetchRazorpayPaymentStatus(
        env,
        request,
        payment.razorpay_order_id,
        razorpayPaymentId
      );
      if (razorpayPayment && String(razorpayPayment.status).toLowerCase() === 'captured') {
        const result = await applyVerifiedPaymentEntitlement(
          context,
          auth.user.id,
          payment,
          razorpayPayment.id,
          razorpayPayment.amount,
          razorpayPayment.currency
        );
        const resolvedWebsiteId = result.websiteId || payment.website_id;
        if (result.entitlementApplied && result.activationStatus === 'active' && resolvedWebsiteId) {
          const website = await env.DB.prepare(
            `SELECT public_slug, business_name FROM customer_website_publications
             WHERE website_id = ? LIMIT 1`
          )
            .bind(resolvedWebsiteId)
            .first<{ public_slug: string; business_name: string }>();
          const appBaseUrl = String(env.APP_BASE_URL || '').trim() || new URL(request.url).origin;
          const websiteUrl = website ? `${appBaseUrl}/${website.public_slug}` : '';
          return json({
            ok: true,
            activated: true,
            alreadyActive: false,
            activationStatus: 'active',
            websiteId: resolvedWebsiteId,
            publicSlug: website?.public_slug || null,
            websiteUrl,
            status: 'Payment verified and entitlement activated via server-side retry.',
          });
        }
        return json({
          ok: true,
          activated: false,
          alreadyActive: false,
          activationStatus: result.activationStatus,
          websiteId: resolvedWebsiteId,
          status: result.status,
        });
      }
      // Payment not yet captured by Razorpay — checkout may be abandoned
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'payment_not_captured',
        status: 'Payment not yet captured by Razorpay. Checkout may be incomplete.',
        websiteId: payment.website_id,
      });
    }

    // Case 3: Payment not verified at all
    return json({
      ok: true,
      activated: false,
      alreadyActive: false,
      activationStatus: 'payment_pending_verification',
      status: 'Payment is awaiting server-side Razorpay verification.',
      websiteId: payment.website_id,
    });
  } catch (error) {
    console.error('Package activation check failed:', error);
    return errorJson('Unable to check package activation status right now.', 500);
  }
}