// ============================================================================
// VIJAY VISUALS — SERVER-SIDE PAYMENT READINESS GATE
// - Default-false authorization facts only. No approval is inferred from keys,
//   environment mode, webhook registration, or a support ticket reply.
// - Sandbox/Preview flows remain testable; production-mode money movement
//   requires explicit verified flags supplied only after Owner/provider proof.
// - No secret value is read, logged or returned here.
// ============================================================================

import type { CloudflareEnv } from '../_shared';
import { envValue } from '../razorpay/_shared';

export interface PaymentReadinessStatus {
  refundPolicyApproved: boolean;
  merchantApprovalVerified: boolean;
  livePaymentAuthorizationVerified: boolean;
  readyForTestPayments: boolean;
  readyForLivePayments: boolean;
  message: string;
}

const TRUE_VALUES = new Set(['1', 'true', 'yes', 'approved', 'verified']);

function readBooleanFlag(env: CloudflareEnv | undefined | null, key: string): boolean {
  const value = envValue(env, key).toLowerCase();
  return TRUE_VALUES.has(value);
}

/**
 * Returns the current server-side payment authorization facts. Every flag is
 * default-false; a missing or misspelled environment variable never enables
 * payments. Callers must refuse production-mode orders and PAID transitions
 * when readyForLivePayments is false.
 */
export function getPaymentReadiness(env: CloudflareEnv | undefined): PaymentReadinessStatus {
  const refundPolicyApproved = readBooleanFlag(env, 'PAYMENT_REFUND_POLICY_APPROVED');
  const merchantApprovalVerified = readBooleanFlag(env, 'RAZORPAY_TEST_MODE_VERIFIED');
  const livePaymentAuthorizationVerified = readBooleanFlag(
    env,
    'RAZORPAY_LIVE_PAYMENT_AUTHORIZED'
  );

  // Test Mode readiness: Razorpay test keys configured (rzp_test_ prefix).
  // Does NOT require refund policy approval — Test Mode is sandbox-only.
  const testModeKeyId = envValue(env, 'RAZORPAY_KEY_ID');
  const testModeKeySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const readyForTestPayments =
    Boolean(testModeKeyId && testModeKeySecret && testModeKeyId.startsWith('rzp_test_'));

  return {
    refundPolicyApproved,
    merchantApprovalVerified,
    livePaymentAuthorizationVerified,
    readyForTestPayments,
    readyForLivePayments:
      refundPolicyApproved && merchantApprovalVerified && livePaymentAuthorizationVerified,
    message:
      'Live payments are blocked until an Owner-approved refund policy, Razorpay test-mode verification, and explicit Live payment authorization are all verified. No payment was created or marked paid.',
  };
}
