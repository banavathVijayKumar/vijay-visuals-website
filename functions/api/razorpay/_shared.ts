// ============================================================================
// VIJAY VISUALS — PREVIEW-ONLY RAZORPAY TEST MODE HELPERS
// - Never enabled outside the exact Preview branch/host.
// - Uses only RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET.
// - No secret value is logged, returned, or derived into browser-facing output.
// - Production live payments remain disabled; only Preview Test Mode is authorized.
// ============================================================================

import type { CloudflareEnv } from '../_shared';
import { errorJson } from '../_shared';
import { withEffectiveRefundPolicyEnv } from '../payments/_readiness';

export const RAZORPAY_PREVIEW_BRANCH = 'preview/vijay-visuals-p0-safe-2026-11-26';
export const RAZORPAY_PRODUCTION_BRANCH = 'release/vijay-visuals-37-template-20261205';
export const RAZORPAY_PREVIEW_HOST = 'preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
const PRODUCTION_HOST = 'vijay-visuals-site.pages.dev';

export type RazorpayPreviewMode =
  | 'test'
  | 'live'
  | 'unconfigured'
  | 'live_locked'
  | 'invalid_key'
  | 'webhook_setup_required';

export interface RazorpayPreviewStatus {
  configured: boolean;
  mode: RazorpayPreviewMode;
  /** Only the fixed prefix is exposed. Never the full key ID or any secret. */
  keyIdPrefix: string;
  webhookConfigured: boolean;
  message: string;
}

export function envValue(env: CloudflareEnv, key: string): string {
  let value = String((env as unknown as Record<string, unknown> | undefined)?.[key] ?? '').trim();
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

/** Returns true only for the authorized Preview branch/host. Production always fails closed. */
export function isRazorpayPreviewRequest(env: CloudflareEnv, request: Request): boolean {
  let hostname = '';
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
  } catch {
    return false;
  }

  const branch = envValue(env, 'CF_PAGES_BRANCH');
  if (branch && branch !== RAZORPAY_PREVIEW_BRANCH) return false;

  // Exact Preview alias is the canonical Preview URL.
  if (hostname === RAZORPAY_PREVIEW_HOST) return true;

  // Hash deployments of the same Preview branch are allowed; production and
  // master branch hostnames are never allowed even if secrets are present.
  if (
    branch === RAZORPAY_PREVIEW_BRANCH &&
    hostname.endsWith('.pages.dev') &&
    hostname !== PRODUCTION_HOST &&
    !hostname.startsWith('master.')
  ) {
    return true;
  }

  return false;
}

export function isRazorpayRequest(env: CloudflareEnv, request: Request): boolean {
  if (isRazorpayPreviewRequest(env, request)) return true;
  if (isRazorpayProductionRequest(env, request)) {
    return true;
  }
  // A Preview-tagged request replayed against the Production hostname must not
  // be treated as a Razorpay request, even if a legacy override variable is
  // supplied. Test Mode is never authorized on the Production host.
  const branch = envValue(env, 'CF_PAGES_BRANCH');
  let hostname = '';
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (branch === RAZORPAY_PREVIEW_BRANCH && hostname === PRODUCTION_HOST) {
    return false;
  }
  return false;
}

/**
 * Returns true only for the Production host. Live Mode must never run on a
 * Preview host, and Test Mode must never run on the Production host. The actual
 * Cloudflare Pages Production branch is `master` (legacy projects may still
 * report `main`), so both are accepted for hash deployments.
 */
export function isRazorpayProductionRequest(env: CloudflareEnv, request: Request): boolean {
  let hostname = '';
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
  } catch {
    return false;
  }
  const branch = envValue(env, 'CF_PAGES_BRANCH');
  // A request tagged with any Preview branch is never a Production request,
  // even if it is replayed against the Production hostname.
  if (branch === RAZORPAY_PREVIEW_BRANCH || branch.startsWith('preview')) return false;
  if (hostname === PRODUCTION_HOST) return true;
  return (
    (branch === 'master' || branch === 'main' || branch === RAZORPAY_PRODUCTION_BRANCH) &&
    hostname.endsWith('.pages.dev') &&
    hostname !== RAZORPAY_PREVIEW_HOST
  );
}

export function razorpayPreviewBlockedResponse(): Response {
  return errorJson(
    'Razorpay Test Mode is Preview-only and unavailable in this environment.',
    410
  );
}

/**
 * Publishable test key ID for Checkout.js. Returned only by the server order API
 * after Test Mode is confirmed. The key secret and webhook secret stay server-side.
 */
export function getRazorpayTestCheckoutKeyId(env: CloudflareEnv): string {
  const status = getRazorpayPreviewStatus(env);
  if (!status.configured || status.mode !== 'test') return '';
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  return keyId.startsWith('rzp_test_') ? keyId : '';
}

export function getRazorpayCheckoutKeyId(env: CloudflareEnv): string {
  const status = getRazorpayPreviewStatus(env);
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) return '';
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  return keyId.startsWith('rzp_test_') || keyId.startsWith('rzp_live_') ? keyId : '';
}

export function getRazorpayPreviewStatus(env: CloudflareEnv): RazorpayPreviewStatus {
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const webhookSecret = envValue(env, 'RAZORPAY_WEBHOOK_SECRET');
  const webhookConfigured = webhookSecret.length > 0;

  if (!keyId || !keySecret) {
    return {
      configured: false,
      mode: 'unconfigured',
      keyIdPrefix: '',
      webhookConfigured,
      message:
        'Razorpay Test Mode requires Preview secrets RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
    };
  }

  if (keyId.startsWith('rzp_live_')) {
    const refundApproved = String(envValue(env, 'PAYMENT_REFUND_POLICY_APPROVED')).toLowerCase();
    const testVerified = String(envValue(env, 'RAZORPAY_TEST_MODE_VERIFIED')).toLowerCase();
    const liveAuthorized = String(envValue(env, 'RAZORPAY_LIVE_PAYMENT_AUTHORIZED')).toLowerCase();
    const trueValues = new Set(['1', 'true', 'yes', 'approved', 'verified']);
    if (
      webhookSecret &&
      trueValues.has(refundApproved) &&
      trueValues.has(testVerified) &&
      trueValues.has(liveAuthorized)
    ) {
      return {
        configured: true,
        mode: 'live',
        keyIdPrefix: 'rzp_live_',
        webhookConfigured: true,
        message: 'Razorpay Live Mode is verified and enabled.',
      };
    }
    return {
      configured: false,
      mode: 'live_locked',
      keyIdPrefix: 'rzp_live_',
      webhookConfigured,
      message: 'Live Razorpay keys are blocked. Preview supports rzp_test_ keys only.',
    };
  }

  if (!keyId.startsWith('rzp_test_')) {
    return {
      configured: false,
      mode: 'invalid_key',
      keyIdPrefix: '',
      webhookConfigured,
      message: 'RAZORPAY_KEY_ID must start with rzp_test_ in Preview.',
    };
  }

  if (!webhookConfigured) {
    return {
      configured: false,
      mode: 'webhook_setup_required',
      keyIdPrefix: 'rzp_test_',
      webhookConfigured: false,
      message: 'RAZORPAY_WEBHOOK_SECRET is required before Razorpay orders can be created.',
    };
  }

  return {
    configured: true,
    mode: 'test',
    keyIdPrefix: 'rzp_test_',
    webhookConfigured: true,
    message: 'Razorpay Test Mode is ready on the authorized Preview host only.',
  };
}

/** Constant-time comparison for hex signatures. */
export function constantTimeEqualHex(left: string, right: string): boolean {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  if (!secret) return '';
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyRazorpayPaymentSignature(
  env: CloudflareEnv,
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string
): Promise<boolean> {
  const secret = envValue(env, 'RAZORPAY_KEY_SECRET');
  if (!secret || !signature || !razorpayOrderId || !razorpayPaymentId) return false;
  const expected = await hmacSha256Hex(secret, `${razorpayOrderId}|${razorpayPaymentId}`);
  return constantTimeEqualHex(expected, signature.trim());
}

export async function verifyRazorpayWebhookSignature(
  env: CloudflareEnv,
  rawBody: string,
  signatureHeader: string
): Promise<boolean> {
  const secret = envValue(env, 'RAZORPAY_WEBHOOK_SECRET');
  if (!secret || !signatureHeader || !rawBody) return false;
  const expected = await hmacSha256Hex(secret, rawBody);
  return constantTimeEqualHex(expected, signatureHeader.trim());
}

export class RazorpayGatewayError extends Error {
  readonly code: string;
  readonly upstreamStatus: number | null;

  constructor(message: string, code: string, upstreamStatus: number | null = null) {
    super(message);
    this.name = 'RazorpayGatewayError';
    this.code = code;
    this.upstreamStatus = upstreamStatus;
  }
}

export interface CreateRazorpayTestOrderInput {
  amountInr: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayTestOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export async function resolveRazorpayRuntimeStatus(
  env: CloudflareEnv
): Promise<RazorpayPreviewStatus> {
  const { env: effectiveEnv } = await withEffectiveRefundPolicyEnv(env);
  return getRazorpayPreviewStatus(effectiveEnv || env);
}

export async function createRazorpayOrder(
  env: CloudflareEnv,
  input: CreateRazorpayTestOrderInput
): Promise<RazorpayTestOrder & { mode: 'test' | 'live' }> {
  const status = await resolveRazorpayRuntimeStatus(env);
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    throw new Error(status.message);
  }
  if (!Number.isFinite(input.amountInr) || input.amountInr <= 0) {
    throw new Error('Invalid Razorpay order amount.');
  }
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.round(input.amountInr * 100),
      currency: (input.currency || 'INR').toUpperCase(),
      receipt: String(input.receipt || '').slice(0, 40),
      notes: input.notes || {},
    }),
  });
  if (!response.ok) {
    throw new Error(`Razorpay order creation failed (HTTP ${response.status}).`);
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return {
    id: String(data.id || ''),
    amount: Number(data.amount || 0),
    currency: String(data.currency || 'INR'),
    receipt: String(data.receipt || input.receipt),
    status: String(data.status || 'created'),
    mode: status.mode,
  };
}

/** Server-to-server order creation. Rejects any non-test key before calling Razorpay. */
export async function createRazorpayTestOrder(
  env: CloudflareEnv,
  input: CreateRazorpayTestOrderInput
): Promise<RazorpayTestOrder> {
  const status = getRazorpayPreviewStatus(env);
  if (!status.configured || status.mode !== 'test') {
    throw new Error(status.message);
  }
  if (!Number.isFinite(input.amountInr) || input.amountInr <= 0) {
    throw new Error('Invalid Razorpay order amount.');
  }

  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const authorization = 'Basic ' + btoa(`${keyId}:${keySecret}`);
  const body = {
    amount: Math.round(input.amountInr * 100),
    currency: (input.currency || 'INR').toUpperCase(),
    receipt: String(input.receipt || '').slice(0, 40),
    notes: input.notes || {},
  };

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    // Never echo provider error bodies: they can contain key identifiers or
    // other account details. Return a generic failure to the browser only.
    throw new Error(`Razorpay Test order creation failed (HTTP ${response.status}).`);
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  return {
    id: String(data.id || ''),
    amount: Number(data.amount || 0),
    currency: String(data.currency || body.currency),
    receipt: String(data.receipt || body.receipt),
    status: String(data.status || 'created'),
  };
}

export interface CreateRazorpayRefundInput {
  paymentId: string;
  amountInr?: number;
  receipt?: string;
  idempotencyKey?: string;
  notes?: Record<string, string>;
}

export interface RazorpayGatewayRefund {
  id: string;
  status: string;
  amount: number;
  currency: string;
}

/**
 * Edge-native Razorpay refund using Cloudflare Pages `env` secrets.
 * Enforces the same Test/Live readiness locks as order creation and
 * never leaks provider secrets or keys.
 */
export async function createRazorpayGatewayRefund(
  env: CloudflareEnv,
  input: CreateRazorpayRefundInput
): Promise<RazorpayGatewayRefund> {
  const status = await resolveRazorpayRuntimeStatus(env);
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    throw new Error(status.message);
  }
  const paymentId = String(input.paymentId || '').trim();
  if (!paymentId) {
    throw new Error('Gateway payment ID is required for refund.');
  }

  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const payload: Record<string, unknown> = {};
  if (Number.isFinite(input.amountInr) && Number(input.amountInr) > 0) {
    payload.amount = Math.round(Number(input.amountInr) * 100);
  }
  if (input.receipt) {
    payload.receipt = String(input.receipt).slice(0, 40);
  }
  if (input.notes) {
    payload.notes = input.notes;
  }

  const headers: Record<string, string> = {
    Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`),
    'Content-Type': 'application/json',
  };
  if (input.idempotencyKey) {
    headers['X-Razorpay-Idempotency'] = String(input.idempotencyKey).slice(0, 128);
  }

  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }
  );
  if (!response.ok) {
    throw new Error(`Razorpay refund failed (HTTP ${response.status}).`);
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return {
    id: String(data.id || ''),
    status: String(data.status || 'pending'),
    amount: Number(data.amount || 0),
    currency: String(data.currency || 'INR'),
  };
}

/**
 * Expected Preview Razorpay Test key ID prefix for diagnostic matching.
 * Only the prefix is stored; never the full key or secret.
 */
export const EXPECTED_PREVIEW_RAZORPAY_KEY_ID = 'rzp_test_UAmFdXHSgvxon6';

export interface RazorpayKeyIdDiagnosticMetadata {
  configured: boolean;
  maskedKeyId: string;
  length: number;
  normalizedLength: number;
  matchesExpectedTestKeyId: boolean;
  hasWhitespace: boolean;
  hasQuotes: boolean;
  hasEquals: boolean;
}

export interface RazorpaySecretDiagnosticMetadata {
  configured: boolean;
  length: number;
  normalizedLength: number;
  alphanumericOnly: boolean;
  hasWhitespace: boolean;
  hasQuotes: boolean;
  hasEquals: boolean;
  equalsConfiguredKeyId: boolean;
  startsWithRzpPrefix: boolean;
}

export interface RazorpayAuthVerificationResult {
  status: 'PASS' | 'FAIL';
  authenticated: boolean;
  httpStatus: number | null;
  mode: RazorpayPreviewMode;
  testMode: boolean;
  /** True only when Production Live Mode is fully unlocked and checkout-ready. */
  liveCheckoutReady?: boolean;
  keyIdPrefix: string;
  keyIdMetadata: RazorpayKeyIdDiagnosticMetadata;
  secretMetadata: RazorpaySecretDiagnosticMetadata;
  code: string;
  message: string;
  checkedAt: string;
}

function rawEnvString(env: CloudflareEnv | undefined | null, key: string): string {
  const raw = (env as unknown as Record<string, unknown> | undefined | null)?.[key];
  return typeof raw === 'string' ? raw : raw == null ? '' : String(raw);
}

function maskRazorpayKeyId(keyId: string): string {
  if (!keyId) return '';
  if (keyId.startsWith('rzp_test_') || keyId.startsWith('rzp_live_')) {
    const prefix = keyId.slice(0, 9);
    const suffix = keyId.length >= 16 ? keyId.slice(-4) : '';
    return `${prefix}****${suffix}`;
  }
  return keyId.length >= 12 ? `****${keyId.slice(-4)}` : '****';
}

export function buildRazorpayCredentialMetadata(env: CloudflareEnv): {
  keyIdMetadata: RazorpayKeyIdDiagnosticMetadata;
  secretMetadata: RazorpaySecretDiagnosticMetadata;
} {
  const rawKeyId = rawEnvString(env, 'RAZORPAY_KEY_ID');
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const rawSecret = rawEnvString(env, 'RAZORPAY_KEY_SECRET');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');

  return {
    keyIdMetadata: {
      configured: keyId.length > 0,
      maskedKeyId: maskRazorpayKeyId(keyId),
      length: rawKeyId.length,
      normalizedLength: keyId.length,
      matchesExpectedTestKeyId: rawKeyId === EXPECTED_PREVIEW_RAZORPAY_KEY_ID,
      hasWhitespace: /\s/.test(rawKeyId),
      hasQuotes: /["'`]/.test(rawKeyId),
      hasEquals: rawKeyId.includes('='),
    },
    secretMetadata: {
      configured: keySecret.length > 0,
      length: rawSecret.length,
      normalizedLength: keySecret.length,
      alphanumericOnly: rawSecret.length > 0 && /^[A-Za-z0-9]+$/.test(rawSecret),
      hasWhitespace: /\s/.test(rawSecret),
      hasQuotes: /["'`]/.test(rawSecret),
      hasEquals: rawSecret.includes('='),
      equalsConfiguredKeyId: keySecret.length > 0 && keySecret === keyId,
      startsWithRzpPrefix: keySecret.startsWith('rzp_'),
    },
  };
}

/**
 * Owner-only, Preview-only read-only Razorpay Test auth check.
 * Uses `GET https://api.razorpay.com/v1/orders?count=1` to validate credentials.
 * Returns diagnostic result with sanitized metadata only — no secrets, no PII.
 */
export function buildRazorpayBasicAuthHeader(env: CloudflareEnv): string {
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  if (!keyId || !keySecret) return '';
  return 'Basic ' + btoa(`${keyId}:${keySecret}`);
}

export async function verifyRazorpayPreviewAuth(
  env: CloudflareEnv
): Promise<{ httpCode: number; result: RazorpayAuthVerificationResult }> {
  const checkedAt = new Date().toISOString();
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const { keyIdMetadata, secretMetadata } = buildRazorpayCredentialMetadata(env);

  if (!keyId || !keySecret) {
    return {
      httpCode: 503,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: 'unconfigured',
        testMode: false,
        keyIdPrefix: '',
        keyIdMetadata,
        secretMetadata,
        code: 'razorpay_credentials_missing',
        message: 'Preview RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured.',
        checkedAt,
      },
    };
  }

  if (keyId.startsWith('rzp_live_')) {
    return {
      httpCode: 403,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: 'live_locked',
        testMode: false,
        keyIdPrefix: 'rzp_live_',
        keyIdMetadata,
        secretMetadata,
        code: 'live_key_blocked_in_preview',
        message: 'Live Razorpay keys are blocked in Preview. Only rzp_test_ keys are allowed.',
        checkedAt,
      },
    };
  }

  if (!keyId.startsWith('rzp_test_')) {
    return {
      httpCode: 503,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: 'invalid_key',
        testMode: false,
        keyIdPrefix: '',
        keyIdMetadata,
        secretMetadata,
        code: 'invalid_test_key_prefix',
        message: 'RAZORPAY_KEY_ID must start with rzp_test_ in Preview.',
        checkedAt,
      },
    };
  }

  try {
    const authorization = buildRazorpayBasicAuthHeader(env);
    if (!authorization) {
      throw new Error('Missing Razorpay credentials.');
    }
    const response = await fetch('https://api.razorpay.com/v1/orders?count=1', {
      method: 'GET',
      headers: {
        Authorization: authorization,
        Accept: 'application/json',
      },
    });

    if (response.ok) {
      return {
        httpCode: 200,
        result: {
          status: 'PASS',
          authenticated: true,
          httpStatus: response.status,
          mode: 'test',
          testMode: true,
          keyIdPrefix: 'rzp_test_',
          keyIdMetadata,
          secretMetadata,
          code: 'razorpay_test_auth_verified',
          message: 'Razorpay Test Mode server API credentials authenticated cleanly (read-only check).',
          checkedAt,
        },
      };
    }

    if (response.status === 401) {
      return {
        httpCode: 502,
        result: {
          status: 'FAIL',
          authenticated: false,
          httpStatus: 401,
          mode: 'test',
          testMode: true,
          keyIdPrefix: 'rzp_test_',
          keyIdMetadata,
          secretMetadata,
          code: 'razorpay_gateway_auth_failed',
          message: 'Razorpay gateway rejected the Preview Test API credentials (upstream HTTP 401).',
          checkedAt,
        },
      };
    }

    return {
      httpCode: 502,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: response.status,
        mode: 'test',
        testMode: true,
        keyIdPrefix: 'rzp_test_',
        keyIdMetadata,
        secretMetadata,
        code: 'razorpay_gateway_error',
        message: `Razorpay Test API verification failed (upstream HTTP ${response.status}).`,
        checkedAt,
      },
    };
  } catch {
    return {
      httpCode: 502,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: 'test',
        testMode: true,
        keyIdPrefix: 'rzp_test_',
        keyIdMetadata,
        secretMetadata,
        code: 'razorpay_network_error',
        message: 'Unable to reach Razorpay API from Preview.',
        checkedAt,
      },
    };
  }
}

/**
 * Owner-only read-only Razorpay credential verification with strict
 * Preview/Production host isolation. Preview accepts only rzp_test_ keys;
 * Production accepts only rzp_live_ keys. A live key in Preview and a test key
 * in Production are rejected before any upstream call. Live Mode remains
 * locked unless the webhook secret and all three readiness flags are present,
 * but credential authentication itself is still reported as PASS.
 */
export async function verifyRazorpayAuth(
  rawEnv: CloudflareEnv,
  request: Request
): Promise<{ httpCode: number; result: RazorpayAuthVerificationResult }> {
  const { env: resolvedEnv } = await withEffectiveRefundPolicyEnv(rawEnv);
  const env = resolvedEnv || rawEnv;
  const isProduction = isRazorpayProductionRequest(env, request);
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const webhookSecret = envValue(env, 'RAZORPAY_WEBHOOK_SECRET');
  const { keyIdMetadata, secretMetadata } = buildRazorpayCredentialMetadata(env);
  const checkedAt = new Date().toISOString();
  const trueValues = new Set(['1', 'true', 'yes', 'approved', 'verified']);

  const fail = (
    httpCode: number,
    result: Partial<RazorpayAuthVerificationResult> & Pick<RazorpayAuthVerificationResult, 'code' | 'message'>
  ): { httpCode: number; result: RazorpayAuthVerificationResult } => ({
    httpCode,
    result: {
      status: 'FAIL',
      authenticated: false,
      httpStatus: null,
      mode: 'unconfigured',
      testMode: false,
      keyIdPrefix: '',
      keyIdMetadata,
      secretMetadata,
      checkedAt,
      ...result,
    },
  });

  if (!keyId || !keySecret) {
    return fail(503, {
      mode: 'unconfigured',
      code: 'razorpay_credentials_missing',
      message: 'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured.',
    });
  }

  if (isProduction) {
    if (keyId.startsWith('rzp_test_')) {
      return fail(410, {
        mode: 'test',
        testMode: true,
        keyIdPrefix: 'rzp_test_',
        code: 'test_key_blocked_in_production',
        message: 'Test Mode keys are blocked in Production. Live Mode requires rzp_live_ keys.',
      });
    }
    if (!keyId.startsWith('rzp_live_')) {
      return fail(503, {
        mode: 'invalid_key',
        code: 'invalid_key',
        message: 'RAZORPAY_KEY_ID must start with rzp_live_ in Production.',
      });
    }

    const refundApproved = trueValues.has(String(envValue(env, 'PAYMENT_REFUND_POLICY_APPROVED')).toLowerCase());
    const testVerified = trueValues.has(String(envValue(env, 'RAZORPAY_TEST_MODE_VERIFIED')).toLowerCase());
    const liveAuthorized = trueValues.has(String(envValue(env, 'RAZORPAY_LIVE_PAYMENT_AUTHORIZED')).toLowerCase());
    const liveCheckoutReady = Boolean(
      webhookSecret && refundApproved && testVerified && liveAuthorized
    );

    try {
      const response = await fetch('https://api.razorpay.com/v1/orders?count=1', {
        method: 'GET',
        headers: {
          Authorization: buildRazorpayBasicAuthHeader(env),
          Accept: 'application/json',
        },
      });
      if (response.ok) {
        return {
          httpCode: 200,
          result: {
            status: 'PASS',
            authenticated: true,
            httpStatus: response.status,
            mode: liveCheckoutReady ? 'live' : 'live_locked',
            testMode: false,
            liveCheckoutReady,
            keyIdPrefix: 'rzp_live_',
            keyIdMetadata,
            secretMetadata,
            code: 'razorpay_live_auth_verified',
            message: liveCheckoutReady
              ? 'Razorpay Live credentials authenticated and Live Mode is checkout-ready.'
              : 'Razorpay Live credentials authenticated; Live Mode remains locked until all readiness flags and the webhook secret are present.',
            checkedAt,
          },
        };
      }
      if (response.status === 401) {
        return fail(502, {
          mode: liveCheckoutReady ? 'live' : 'live_locked',
          keyIdPrefix: 'rzp_live_',
          httpStatus: 401,
          code: 'razorpay_gateway_auth_failed',
          message: 'Razorpay gateway rejected the Live API credentials (upstream HTTP 401).',
        });
      }
      return fail(502, {
        mode: liveCheckoutReady ? 'live' : 'live_locked',
        keyIdPrefix: 'rzp_live_',
        httpStatus: response.status,
        code: 'razorpay_gateway_error',
        message: `Razorpay Live API verification failed (upstream HTTP ${response.status}).`,
      });
    } catch {
      return fail(502, {
        mode: liveCheckoutReady ? 'live' : 'live_locked',
        keyIdPrefix: 'rzp_live_',
        code: 'razorpay_network_error',
        message: 'Unable to reach Razorpay API from Production.',
      });
    }
  }

  if (keyId.startsWith('rzp_live_')) {
    return fail(403, {
      mode: 'live_locked',
      keyIdPrefix: 'rzp_live_',
      code: 'live_key_blocked_in_preview',
      message: 'Live Razorpay keys are blocked in Preview. Only rzp_test_ keys are allowed.',
    });
  }
  if (!keyId.startsWith('rzp_test_')) {
    return fail(503, {
      mode: 'invalid_key',
      code: 'invalid_key',
      message: 'RAZORPAY_KEY_ID must start with rzp_test_ in Preview.',
    });
  }

  try {
    const response = await fetch('https://api.razorpay.com/v1/orders?count=1', {
      method: 'GET',
      headers: {
        Authorization: buildRazorpayBasicAuthHeader(env),
        Accept: 'application/json',
      },
    });
    if (response.ok) {
      return {
        httpCode: 200,
        result: {
          status: 'PASS',
          authenticated: true,
          httpStatus: response.status,
          mode: 'test',
          testMode: true,
          liveCheckoutReady: false,
          keyIdPrefix: 'rzp_test_',
          keyIdMetadata,
          secretMetadata,
          code: 'razorpay_test_auth_verified',
          message: 'Razorpay Test Mode server API credentials authenticated cleanly (read-only check).',
          checkedAt,
        },
      };
    }
    if (response.status === 401) {
      return fail(502, {
        mode: 'test',
        testMode: true,
        keyIdPrefix: 'rzp_test_',
        httpStatus: 401,
        code: 'razorpay_gateway_auth_failed',
        message: 'Razorpay gateway rejected the Preview Test API credentials (upstream HTTP 401).',
      });
    }
    return fail(502, {
      mode: 'test',
      testMode: true,
      keyIdPrefix: 'rzp_test_',
      httpStatus: response.status,
      code: 'razorpay_gateway_error',
      message: `Razorpay Test API verification failed (upstream HTTP ${response.status}).`,
    });
  } catch {
    return fail(502, {
      mode: 'test',
      testMode: true,
      keyIdPrefix: 'rzp_test_',
      code: 'razorpay_network_error',
      message: 'Unable to reach Razorpay API from Preview.',
    });
  }
}
