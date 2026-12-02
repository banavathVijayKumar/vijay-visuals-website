// ============================================================================
// VIJAY VISUALS — RAZORPAY EDGE MODULE (ACTIVE PLATFORM GATEWAY)
// Razorpay is the sole platform payment gateway.
// Preview Test Mode only. Live payments remain disabled.
// ============================================================================

import { CloudflareEnv } from '../_shared';

export interface EdgeRazorpayStatus {
  configured: boolean;
  mode: 'unconfigured' | 'test' | 'live_locked';
  webhookConfigured: boolean;
  routeEnabled: boolean;
  message: string;
}

function envValue(env: CloudflareEnv | undefined | null, key: string): string {
  return String((env as unknown as Record<string, unknown> | undefined | null)?.[key] ?? '').trim();
}

export function getEdgeRazorpayStatus(env: CloudflareEnv | undefined): EdgeRazorpayStatus {
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const webhookSecret = envValue(env, 'RAZORPAY_WEBHOOK_SECRET');

  if (!keyId || !keySecret) {
    return {
      configured: false,
      mode: 'unconfigured',
      webhookConfigured: Boolean(webhookSecret),
      routeEnabled: false,
      message:
        'Razorpay Test Mode keys (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured. No payments are accepted.',
    };
  }

  if (keyId.startsWith('rzp_live_')) {
    return {
      configured: false,
      mode: 'live_locked',
      webhookConfigured: Boolean(webhookSecret),
      routeEnabled: false,
      message:
        'Live Razorpay key detected, but Live Mode is disabled. Use rzp_test_ keys for Preview Test Mode only.',
    };
  }

  if (!keyId.startsWith('rzp_test_')) {
    return {
      configured: false,
      mode: 'unconfigured',
      webhookConfigured: Boolean(webhookSecret),
      routeEnabled: false,
      message: 'RAZORPAY_KEY_ID must start with rzp_test_ in Preview Test Mode.',
    };
  }

  return {
    configured: true,
    mode: 'test',
    webhookConfigured: Boolean(webhookSecret),
    routeEnabled: Boolean(webhookSecret),
    message: 'Razorpay Test Mode is the sole platform payment gateway. Live payments are disabled.',
  };
}
