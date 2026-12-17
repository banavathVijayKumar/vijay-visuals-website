// ============================================================================
// VIJAY VISUALS - RAZORPAY EDGE MODULE (ACTIVE PLATFORM GATEWAY)
// Razorpay is the sole platform payment gateway.
// - Test Mode is authorized only on the Preview host.
// - Live Mode is fail-closed until every readiness flag AND the webhook secret
//   are present. It is authorized only on the Production host.
// - Only fixed key prefixes and booleans are reported. No secret is ever read
//   into output.
// ============================================================================

import type { CloudflareEnv } from '../_shared';
import { envValue } from '../razorpay/_shared';
import { getPaymentReadiness, resolveRefundPolicyApproval } from './_readiness';

export interface EdgeRazorpayLiveReadiness {
  refundPolicyApproved: boolean;
  testModeVerified: boolean;
  livePaymentAuthorized: boolean;
}

export interface EdgeRazorpayStatus {
  configured: boolean;
  mode: 'unconfigured' | 'test' | 'live' | 'live_locked' | 'invalid_key';
  keyIdPrefix: '' | 'rzp_test_' | 'rzp_live_';
  webhookConfigured: boolean;
  routeEnabled: boolean;
  readiness: EdgeRazorpayLiveReadiness;
  message: string;
}

export async function getEdgeRazorpayStatus(env: CloudflareEnv | undefined): Promise<EdgeRazorpayStatus> {
  if (!env) {
    return {
      configured: false,
      mode: 'unconfigured',
      keyIdPrefix: '',
      webhookConfigured: false,
      routeEnabled: false,
      readiness: {
        refundPolicyApproved: false,
        testModeVerified: false,
        livePaymentAuthorized: false,
      },
      message: 'Razorpay environment is not available.',
    };
  }

  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const webhookSecret = envValue(env, 'RAZORPAY_WEBHOOK_SECRET');
  const webhookConfigured = Boolean(webhookSecret);

  const dbRefundApproved = await resolveRefundPolicyApproval(env);
  const readiness = getPaymentReadiness(env);
  const liveReadiness: EdgeRazorpayLiveReadiness = {
    refundPolicyApproved: dbRefundApproved,
    testModeVerified: readiness.merchantApprovalVerified,
    livePaymentAuthorized: readiness.livePaymentAuthorizationVerified,
  };

  if (!keyId || !keySecret) {
    return {
      configured: false,
      mode: 'unconfigured',
      keyIdPrefix: '',
      webhookConfigured,
      routeEnabled: false,
      readiness: liveReadiness,
      message:
        'Razorpay API keys (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured. No payments are accepted.',
    };
  }

  if (keyId.startsWith('rzp_live_')) {
    const readyForLivePayments =
      dbRefundApproved &&
      readiness.merchantApprovalVerified &&
      readiness.livePaymentAuthorizationVerified &&
      Boolean(keyId && keySecret && webhookSecret && keyId.startsWith('rzp_live_'));
    if (webhookConfigured && readyForLivePayments) {
      return {
        configured: true,
        mode: 'live',
        keyIdPrefix: 'rzp_live_',
        webhookConfigured: true,
        routeEnabled: true,
        readiness: liveReadiness,
        message: 'Razorpay Live Mode is verified and enabled.',
      };
    }
    return {
      configured: false,
      mode: 'live_locked',
      keyIdPrefix: 'rzp_live_',
      webhookConfigured,
      routeEnabled: false,
      readiness: liveReadiness,
      message:
        'Live Razorpay keys detected, but Live Mode remains locked until the owner-approved refund policy, Razorpay test-mode verification, explicit Live payment authorization, and the webhook secret are all present.',
    };
  }

  if (!keyId.startsWith('rzp_test_')) {
    return {
      configured: false,
      mode: 'invalid_key',
      keyIdPrefix: '',
      webhookConfigured,
      routeEnabled: false,
      readiness: liveReadiness,
      message: 'RAZORPAY_KEY_ID must start with rzp_test_ or rzp_live_.',
    };
  }

  return {
    configured: true,
    mode: 'test',
    keyIdPrefix: 'rzp_test_',
    webhookConfigured,
    routeEnabled: webhookConfigured,
    readiness: liveReadiness,
    message: webhookConfigured
      ? 'Razorpay Test Mode is the sole platform payment gateway. Live payments are disabled.'
      : 'Razorpay Test keys are configured, but RAZORPAY_WEBHOOK_SECRET is missing, so orders cannot be created.',
  };
}
