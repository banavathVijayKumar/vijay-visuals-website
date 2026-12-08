// ============================================================================
// POST /api/customer/package-activation
// Verify Razorpay payment and check if package entitlement was activated.
// This endpoint is called by the frontend after Razorpay checkout completes
// to confirm the webhook has processed the payment and granted entitlement.
// ============================================================================

import { requireUser } from '../_auth';
import { checkDurablePackageEntitlement } from '../_tenantAccess';
import { CloudflareEnv, PagesContext, errorJson, json, sanitizeText } from '../_shared';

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
    // Find the payment ledger entry by order ID (read-only status check; never activates here).
    const payment = await env.DB.prepare(
      `SELECT id, owner_id, website_id, plan_code, plan_name, status, signature_verified,
              base_amount_inr, gst_amount_inr, amount_inr, receipt, paid_at, created_at,
              razorpay_order_id, razorpay_payment_id
       FROM platform_payments
       WHERE razorpay_order_id = ?
       LIMIT 1`
    )
      .bind(razorpayOrderId)
      .first<{
        id: number;
        owner_id: string;
        website_id: string | null;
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
        razorpay_payment_id: string | null;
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

    if (
      payment.owner_id !== auth.user.id &&
      payment.owner_id !== auth.user.authSubject
    ) {
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'not_owner',
        status: 'You do not own this payment order.',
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

    // Check if payment is verified by webhook
    const isVerified =
      ['paid', 'captured', 'settled', 'success'].includes(String(payment.status || '').toLowerCase()) &&
      payment.signature_verified === 1 &&
      payment.razorpay_payment_id === razorpayPaymentId;

    if (!isVerified) {
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'payment_pending_verification',
        status: 'Payment is awaiting server-side Razorpay webhook verification.',
        ...(payment.website_id ? { websiteId: payment.website_id } : {}),
      });
    }

    if (!payment.website_id) {
      return json({
        ok: true,
        activated: false,
        alreadyActive: false,
        activationStatus: 'webhook_processing',
        status: 'Payment verified. Website draft and package entitlement are still being provisioned by the webhook.',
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

    // Check durable package entitlement
    const entitlement = await checkDurablePackageEntitlement(
      env,
      payment.website_id,
      payment.owner_id
    );

    if (entitlement.hasActiveSubscription && entitlement.canPublish) {
      // Get website details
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

    // Payment verified but no durable entitlement yet - webhook may still be processing
    return json({
      ok: true,
      activated: false,
      alreadyActive: false,
      activationStatus: 'webhook_processing',
      websiteId: payment.website_id,
      status: 'Payment verified. Webhook is processing the package activation. Please retry in a few seconds.',
    });
  } catch (error) {
    console.error('Package activation check failed:', error);
    return errorJson('Unable to check package activation status right now.', 500);
  }
}