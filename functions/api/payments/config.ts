// ============================================================================
// GET /api/payments/config - Razorpay Payment Architecture & Readiness Status
// Razorpay Payments is the sole payment gateway across Vijay Visuals.
// Never exposes RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, or raw keys.
// Reports only fail-closed booleans plus fixed key prefixes.
// ============================================================================

import { PagesContext, json } from '../_shared';
import { getEdgeRazorpayStatus } from './_razorpay';
import { isRazorpayProductionRequest } from '../razorpay/_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const rzpStatus = await getEdgeRazorpayStatus(context.env);
  const productionHost = isRazorpayProductionRequest(context.env, context.request);

  // Live keys are reported as live only when the request is on the Production
  // host. Anywhere else they remain locked, so a Preview response can never
  // imply that Live payments are active.
  const liveHostBlocked = rzpStatus.mode === 'live' && !productionHost;
  // Test keys are reported as test only outside Production. On the Production
  // host they are explicitly blocked so the status can never imply sandbox
  // payments are acceptable there.
  const testHostBlocked = rzpStatus.mode === 'test' && productionHost;
  const safeMode = liveHostBlocked
    ? 'live_locked'
    : testHostBlocked
      ? 'test_blocked'
      : rzpStatus.mode;
  const routeEnabled =
    rzpStatus.routeEnabled &&
    !testHostBlocked &&
    (rzpStatus.mode !== 'live' || productionHost);

  return json({
    gateway: 'Razorpay Payments',
    hostEnvironment: productionHost ? 'production' : 'non_production',
    razorpay: {
      configured: rzpStatus.configured && !liveHostBlocked && !testHostBlocked,
      mode: safeMode,
      keyIdPrefix: rzpStatus.keyIdPrefix,
      webhookConfigured: rzpStatus.webhookConfigured,
      routeEnabled,
      readiness: rzpStatus.readiness,
      message: liveHostBlocked
        ? 'Live Razorpay keys are present, but Live Mode is authorized only on the Production host.'
        : testHostBlocked
          ? 'Razorpay Test Mode is blocked in Production; no test payment is accepted here.'
          : rzpStatus.message,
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
