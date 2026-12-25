// ============================================================================
// VIJAY VISUALS — SERVER-SIDE PAYMENT READINESS GATE
// - Default-false authorization facts only. No approval is inferred from keys,
//   environment mode, webhook registration, or a support ticket reply.
// - Sandbox/Preview flows remain testable; production-mode money movement
//   requires explicit verified flags supplied only after Owner/provider proof.
// - No secret value is read, logged or returned here.
// ============================================================================

import type { CloudflareEnv } from '../_shared';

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
  const value = String(
    (env as unknown as Record<string, unknown> | undefined | null)?.[key] ?? ''
  )
    .trim()
    .toLowerCase();
  return TRUE_VALUES.has(value);
}

function envValue(env: CloudflareEnv | undefined | null, key: string): string {
  return String((env as unknown as Record<string, unknown> | undefined | null)?.[key] ?? '').trim();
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
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const webhookSecret = envValue(env, 'RAZORPAY_WEBHOOK_SECRET');
  const readyForTestPayments = Boolean(keyId && keySecret && keyId.startsWith('rzp_test_'));
  const liveKeysConfigured = Boolean(
    keyId && keySecret && webhookSecret && keyId.startsWith('rzp_live_')
  );

  return {
    refundPolicyApproved,
    merchantApprovalVerified,
    livePaymentAuthorizationVerified,
    readyForTestPayments,
    readyForLivePayments:
      refundPolicyApproved &&
      merchantApprovalVerified &&
      livePaymentAuthorizationVerified &&
      liveKeysConfigured,
    message:
      'Live payments are blocked until an Owner-approved refund policy, Razorpay test-mode verification, and explicit Live payment authorization are all verified. No payment was created or marked paid.',
  };
}

/**
 * Resolves the refund policy approval flag from the genuine Owner approval
 * record in D1. Checks the database first; falls back to the environment
 * variable only when the database is unavailable (e.g. tests).
 * A missing table or query error never enables payments — it fails closed
 * to the env var, which is default-false.
 */
export async function resolveRefundPolicyApproval(
  env: CloudflareEnv | undefined
): Promise<boolean> {
  if (env?.DB) {
    try {
      const row = await env.DB.prepare(
        `SELECT id FROM refund_policy_approvals
         WHERE is_active = 1
         ORDER BY approved_at DESC
         LIMIT 1`
      ).first<{ id: string }>();
      if (row) return true;
    } catch {
      // Table may not exist yet; fall through to env var below.
    }
  }
  return readBooleanFlag(env, 'PAYMENT_REFUND_POLICY_APPROVED');
}

/**
 * Normalizes `env` so an active D1 `refund_policy_approvals` row is honored
 * uniformly by every Razorpay helper (even synchronous status checks) without
 * requiring a duplicate environment secret. Never bypasses any other gate.
 */
export async function withEffectiveRefundPolicyEnv(
  env: CloudflareEnv | undefined
): Promise<{ env: CloudflareEnv | undefined; refundPolicyApproved: boolean }> {
  const refundPolicyApproved = await resolveRefundPolicyApproval(env);
  if (!env || !refundPolicyApproved || readBooleanFlag(env, 'PAYMENT_REFUND_POLICY_APPROVED')) {
    return { env, refundPolicyApproved };
  }
  return {
    env: { ...env, PAYMENT_REFUND_POLICY_APPROVED: 'true' } as CloudflareEnv,
    refundPolicyApproved: true,
  };
}

/**
 * Authoritative async readiness resolver combining D1 refund-policy approval
 * with server-side Razorpay verification & authorization flags.
 */
export async function resolvePaymentReadiness(
  env: CloudflareEnv | undefined
): Promise<PaymentReadinessStatus> {
  const { env: effectiveEnv } = await withEffectiveRefundPolicyEnv(env);
  return getPaymentReadiness(effectiveEnv);
}
