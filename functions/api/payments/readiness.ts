// ============================================================================
// GET /api/payments/readiness — Razorpay Payment Readiness Status
// Returns server-side computed readiness flags. Never exposes RAZORPAY_KEY_SECRET,
// RAZORPAY_WEBHOOK_SECRET, or any raw credentials.
// Razorpay Test Mode readiness does NOT require refund policy approval — Test
// Mode is sandbox-only. Live Mode readiness requires full approval.
// ============================================================================

import { PagesContext, json } from '../_shared';
import { isRazorpayProductionRequest } from '../razorpay/_shared';
import { getPaymentReadiness, resolveRefundPolicyApproval } from './_readiness';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const dbRefundApproved = await resolveRefundPolicyApproval(context.env);
  const readiness = getPaymentReadiness(context.env);
  const productionHost = isRazorpayProductionRequest(context.env, context.request);
  const testReady = !productionHost && readiness.readyForTestPayments;
  const liveReady = productionHost && readiness.readyForLivePayments;

  return json({
    gateway: 'Razorpay Payments',
    hostEnvironment: productionHost ? 'production' : 'non_production',
    refundPolicyApproved: dbRefundApproved,
    testReady,
    liveReady,
    merchantApprovalVerified: readiness.merchantApprovalVerified,
    livePaymentAuthorizationVerified: readiness.livePaymentAuthorizationVerified,
    readyForLivePayments: liveReady,
    message: readiness.message,
  });
}
