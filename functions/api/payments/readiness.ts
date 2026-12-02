// ============================================================================
// GET /api/payments/readiness — Razorpay Payment Readiness Status
// Returns server-side computed readiness flags. Never exposes RAZORPAY_KEY_SECRET,
// RAZORPAY_WEBHOOK_SECRET, or any raw credentials.
// Razorpay Test Mode readiness does NOT require refund policy approval — Test
// Mode is sandbox-only. Live Mode readiness requires full approval.
// ============================================================================

import { PagesContext, json } from '../_shared';
import { getPaymentReadiness } from './_readiness';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const readiness = getPaymentReadiness(context.env);

  return json({
    gateway: 'Razorpay Payments',
    refundPolicyApproved: readiness.refundPolicyApproved,
    testReady: readiness.readyForTestPayments,
    liveReady: readiness.readyForLivePayments,
    merchantApprovalVerified: readiness.merchantApprovalVerified,
    livePaymentAuthorizationVerified: readiness.livePaymentAuthorizationVerified,
    readyForLivePayments: readiness.readyForLivePayments,
    message: readiness.message,
  });
}
