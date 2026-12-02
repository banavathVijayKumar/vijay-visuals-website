// ============================================================================
// GET /api/payments/config — Razorpay Payment Architecture & Readiness Status
// Razorpay Payments is the sole payment gateway across Vijay Visuals.
// Never exposes RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, or raw keys.
// ============================================================================

import { PagesContext, json } from '../_shared';
import { getEdgeRazorpayStatus } from './_razorpay';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const rzpStatus = getEdgeRazorpayStatus(context.env);

  return json({
    gateway: 'Razorpay Payments',
    razorpay: {
      configured: rzpStatus.configured,
      mode: rzpStatus.mode,
      webhookConfigured: rzpStatus.webhookConfigured,
      message: rzpStatus.message,
    },
    settlementPolicy: {
      platformPaymentsRecipient: 'Vijay Visuals Official Accounts',
      sellerCustomerPaymentsPolicy:
        'Customer store payments are strictly segregated. Seller split settlement is pending merchant Razorpay Easy Split activation.',
    },
    // RiskShield is not integrated or activated. Report the absence honestly
    // instead of implying fraud protection that does not exist. Activation
    // requires official terms and a separate explicit Owner decision.
    riskShield: {
      enabled: false,
      terms: 'UNKNOWN',
      activation: 'not_activated',
      ownerDecisionRequired: true,
      message:
        'RiskShield is not activated; no RiskShield fraud protection is claimed. Official terms and an explicit Owner decision are required before any activation.',
    },
  });
}
