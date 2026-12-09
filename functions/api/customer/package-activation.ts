// ============================================================================
// POST /api/customer/package-activation
// Verify Razorpay payment and check if package entitlement was activated.
// This endpoint is called by the frontend after Razorpay checkout completes
// to confirm the webhook has processed the payment and granted entitlement.
// ============================================================================

import { requireUser } from '../_auth';
import { checkDurablePackageEntitlement } from '../_tenantAccess';
import { CloudflareEnv, PagesContext, errorJson, json, sanitizeText } from '../_shared';
import {
  envValue,
  getRazorpayPreviewStatus,
  isRazorpayPreviewRequest,
  constantTimeEqualHex,
} from '../razorpay/_shared';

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
 * Queries the Razorpay API for payment status by order ID. Returns the latest
 * payment object if one exists, otherwise null.
 */
async function fetchRazorpayPaymentStatus(
  env: CloudflareEnv,
  orderId: string
): Promise<{ id: string; status: string; amount: number; currency: string } | null> {
  const status = getRazorpayPreviewStatus(env);
  if (!status.configured || status.mode !== 'test') return null;

  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  if (!keyId || !keySecret) return null;

  try {
    const response = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
      {
        method: 'GET',
        headers: {
          Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`),
          'Content-Type': 'application/json',
        },
      }
    );
    if (!response.ok) return null;
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const items = Array.isArray(data?.items) ? data.items : [];
    if (items.length === 0) return null;
    const latest = items[items.length - 1];
    return {
      id: String(latest.id || ''),
      status: String(latest.status || ''),
      amount: Number(latest.amount || 0),
      currency: String(latest.currency || 'INR'),
    };
  } catch {
    return null;
  }
}

/**
 * Applies webhook-equivalent entitlement provisioning inline when Razorpay
 * API confirms the payment was captured but the webhook was missed.
 */
async function applyVerifiedPaymentEntitlement(
  context: PagesContext,
  ownerId: string,
  payment: {
    id: number;
    website_id: string;
    plan_code: string;
    plan_name: string;
    amount_inr: number;
    gst_amount_inr: number;
    currency: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    purpose: string;
    billing_cycle: string;
  },
  paymentId: string,
  amountInr: number,
  currency: string
): Promise<{ entitlementApplied: boolean; activationStatus: string; status: string }> {
  const { env } = context;
  if (!env.DB) {
    return {
      entitlementApplied: false,
      activationStatus: 'webhook_processing',
      status: 'Database binding is not configured.',
    };
  }

  // Update ledger to 'paid' (idempotent)
  const update = await env.DB.prepare(
    `UPDATE platform_payments
     SET status = 'paid', signature_verified = 1, paid_at = datetime('now'), updated_at = datetime('now')
     WHERE razorpay_order_id = ? AND status <> 'paid'`
  )
    .bind(payment.razorpay_order_id)
    .run();
  const entitlementApplied = Number(update?.meta?.changes || 0) > 0;

  if (!entitlementApplied) {
    // Already paid by a concurrent webhook
    const entitlement = await checkDurablePackageEntitlement(env, payment.website_id, ownerId);
    return {
      entitlementApplied: true,
      activationStatus: entitlement.canPublish ? 'active' : 'entitlement_pending',
      status: entitlement.canPublish ? 'Package is active and website is published.' : 'Entitlement exists but publishing is not yet enabled.',
    };
  }

  // Provision entitlement using the same path as the webhook
  const { provisionPaidWebsitePackage, isPaidOneTimeWebsitePackage } = await import(
    '../payments/_websitePackageProvisioning'
  );
  const isOneTime = isPaidOneTimeWebsitePackage({
    entityType: 'platform_package',
    purpose: payment.purpose,
    billingCycle: payment.billing_cycle,
    planCode: payment.plan_code,
  });

  if (isOneTime && payment.website_id) {
    try {
      const provisionResult = await provisionPaidWebsitePackage(env, {
        entityType: 'platform_package',
        purpose: payment.purpose,
        billingCycle: payment.billing_cycle,
        planCode: payment.plan_code,
        referenceId: payment.plan_code,
        websiteId: payment.website_id,
        ownerId,
        orderId: payment.razorpay_order_id,
        razorpayPaymentId: paymentId,
        platformPaymentId: payment.id,
        source: 'retry_verify',
        publishWebsite: false,
      });
      if (provisionResult.handled && provisionResult.oneTimePackage) {
        return {
          entitlementApplied: true,
          activationStatus: 'active',
          status: 'Package is active and website is published.',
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
    // Find the payment ledger entry
    const payment = await env.DB.prepare(
      `SELECT id, website_id, plan_code, plan_name, status, signature_verified,
              base_amount_inr, gst_amount_inr, amount_inr, receipt, paid_at, created_at,
              razorpay_order_id, razorpay_payment_id, currency, purpose, billing_cycle
       FROM platform_payments
       WHERE razorpay_order_id = ? AND razorpay_payment_id = ?
       LIMIT 1`
    )
      .bind(razorpayOrderId, razorpayPaymentId)
      .first<{
        id: number;
        website_id: string;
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
        razorpay_order_id: string;
        razorpay_payment_id: string;
        currency: string;
        purpose: string;
        billing_cycle: string;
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

    // Check if the user owns this website
    const ownership = await env.DB.prepare(
      `SELECT 1 FROM customer_website_publications
       WHERE website_id = ? AND (owner_id = ? OR owner_id = ?)
       LIMIT 1`
    )
      .bind(payment.website_id, auth.user.id, auth.user.authSubject)
      .first();

    if (!ownership) {
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'not_owner',
        status: 'You do not own this website.',
        websiteId: payment.website_id,
      });
    }

    // Check if payment is verified (signature verified via verify endpoint)
    const signatureVerified = payment.signature_verified === 1;
    const paymentStatus = String(payment.status || '').toLowerCase();
    const isPaid = ['paid', 'captured', 'settled', 'success'].includes(paymentStatus);

    // Case 1: Already paid and entitlement active
    if (isPaid && signatureVerified) {
      const entitlement = await checkDurablePackageEntitlement(env, payment.website_id, auth.user.id);
      if (entitlement.hasActiveSubscription && entitlement.canPublish) {
        const website = await env.DB.prepare(
          `SELECT public_slug, business_name FROM customer_website_publications
           WHERE website_id = ? LIMIT 1`
        )
          .bind(payment.website_id)
          .first<{ public_slug: string; business_name: string }>();
        const appBaseUrl = String(env.APP_BASE_URL || '').trim() || new URL(request.url).origin;
        const websiteUrl = website ? `${appBaseUrl}/${website.public_slug}` : '';
        return json({
          ok: true,
          activated: true,
          alreadyActive: true,
          activationStatus: 'active',
          websiteId: payment.website_id,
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
      const razorpayPayment = await fetchRazorpayPaymentStatus(env, payment.razorpay_order_id);
      if (razorpayPayment && razorpayPayment.status === 'captured') {
        const result = await applyVerifiedPaymentEntitlement(context, auth.user.id, payment as {
          id: number;
          website_id: string;
          plan_code: string;
          plan_name: string;
          amount_inr: number;
          gst_amount_inr: number;
          currency: string;
          razorpay_order_id: string;
          razorpay_payment_id: string;
          purpose: string;
          billing_cycle: string;
        }, razorpayPayment.id, razorpayPayment.amount, razorpayPayment.currency);
        if (result.entitlementApplied && result.activationStatus === 'active') {
          const website = await env.DB.prepare(
            `SELECT public_slug, business_name FROM customer_website_publications
             WHERE website_id = ? LIMIT 1`
          )
            .bind(payment.website_id)
            .first<{ public_slug: string; business_name: string }>();
          const appBaseUrl = String(env.APP_BASE_URL || '').trim() || new URL(request.url).origin;
          const websiteUrl = website ? `${appBaseUrl}/${website.public_slug}` : '';
          return json({
            ok: true,
            activated: true,
            alreadyActive: false,
            activationStatus: 'active',
            websiteId: payment.website_id,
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
          websiteId: payment.website_id,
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