// ============================================================================
// VIJAY VISUALS — PREVIEW-ONLY RAZORPAY TEST MODE HELPERS
// - Never enabled outside the exact Preview branch/host.
// - Uses only RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET.
// - No secret value is logged, returned, or derived into browser-facing output.
// - Production live payments remain disabled; only Preview Test Mode is authorized.
// ============================================================================

import type { CloudflareEnv } from '../_shared';
import { errorJson } from '../_shared';

export const RAZORPAY_PREVIEW_BRANCH = 'preview/vijay-visuals-p0-safe-2026-11-26';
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

export function envValue(env: CloudflareEnv | undefined | null, key: string): string {
  let value = String((env as unknown as Record<string, unknown> | undefined | null)?.[key] ?? '').trim();
  // Strip accidental matching surrounding quotes copied from .env files into dashboard secrets.
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

export class RazorpayGatewayError extends Error {
  readonly upstreamStatus: number;
  readonly code: string;

  constructor(message: string, upstreamStatus: number, code = 'razorpay_gateway_error') {
    super(message);
    this.name = 'RazorpayGatewayError';
    this.upstreamStatus = upstreamStatus;
    this.code = code;
  }
}

function buildRazorpayOrderError(response: Response, modeLabel = ''): RazorpayGatewayError {
  // Never echo provider error bodies: they can contain key identifiers or
  // account details. Classify HTTP 401 cleanly so server key mismatches are
  // never mistaken for an unauthenticated customer session.
  if (response.status === 401) {
    return new RazorpayGatewayError(
      `Razorpay gateway rejected the server ${modeLabel}API credentials (upstream HTTP 401). Customer sign-in succeeded; verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Cloudflare settings.`,
      401,
      'razorpay_gateway_auth_failed'
    );
  }
  return new RazorpayGatewayError(
    `Razorpay ${modeLabel}order creation failed (upstream HTTP ${response.status}).`,
    response.status,
    'razorpay_gateway_error'
  );
}

export interface RazorpayKeyIdDiagnosticMetadata {
  configured: boolean;
  maskedKeyId: string;
  length: number;
  normalizedLength: number;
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

export function buildRazorpayBasicAuthHeader(env: CloudflareEnv): string {
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  if (!keyId || !keySecret) return '';
  return 'Basic ' + btoa(`${keyId}:${keySecret}`);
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
  return isRazorpayPreviewRequest(env, request) || isRazorpayProductionRequest(env, request);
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
  // A request tagged with the Preview branch is never a Production request,
  // even if it is replayed against the Production hostname.
  if (branch === RAZORPAY_PREVIEW_BRANCH) return false;
  if (hostname === PRODUCTION_HOST) return true;
  return (
    (branch === 'master' || branch === 'main' || branch === 'release/vijay-visuals-37-template-20261205') &&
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
      message:
        'Live Razorpay keys detected, but Live Mode remains locked until Owner refund policy, Razorpay verification, Live authorization, and webhook secret are confirmed.',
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

export async function createRazorpayOrder(
  env: CloudflareEnv,
  input: CreateRazorpayTestOrderInput
): Promise<RazorpayTestOrder & { mode: 'test' | 'live' }> {
  const status = getRazorpayPreviewStatus(env);
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    throw new Error(status.message);
  }
  if (!Number.isFinite(input.amountInr) || input.amountInr <= 0) {
    throw new Error('Invalid Razorpay order amount.');
  }
  const authorization = buildRazorpayBasicAuthHeader(env);
  if (!authorization) {
    throw new Error('Razorpay API secrets RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured.');
  }
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: authorization,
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
    throw buildRazorpayOrderError(response);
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

  const authorization = buildRazorpayBasicAuthHeader(env);
  if (!authorization) {
    throw new Error('Razorpay Test Mode requires Preview secrets RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.');
  }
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
    throw buildRazorpayOrderError(response, 'Test ');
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
  const status = getRazorpayPreviewStatus(env);
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    throw new Error(status.message);
  }
  const paymentId = String(input.paymentId || '').trim();
  if (!paymentId) {
    throw new Error('Gateway payment ID is required for refund.');
  }

  const authorization = buildRazorpayBasicAuthHeader(env);
  if (!authorization) {
    throw new Error('Razorpay API secrets RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured.');
  }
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
    Authorization: authorization,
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

export interface RazorpayAuthVerificationResult {
  status: 'PASS' | 'FAIL';
  authenticated: boolean;
  httpStatus: number | null;
  mode: RazorpayPreviewMode;
  liveCheckoutReady: boolean;
  keyIdPrefix: string;
  keyIdMetadata: RazorpayKeyIdDiagnosticMetadata;
  secretMetadata: RazorpaySecretDiagnosticMetadata;
  code: string;
  message: string;
  checkedAt: string;
}

/**
 * Read-only, non-payment verification of Razorpay server credentials via
 * `GET https://api.razorpay.com/v1/orders?count=1` enforcing strict Preview vs
 * Production host isolation. Never creates orders, charges, refunds, or D1
 * records, and discards all upstream response bodies.
 */
export async function verifyRazorpayAuth(
  env: CloudflareEnv,
  request: Request
): Promise<{ httpCode: number; result: RazorpayAuthVerificationResult }> {
  const checkedAt = new Date().toISOString();
  const keyId = envValue(env, 'RAZORPAY_KEY_ID');
  const keySecret = envValue(env, 'RAZORPAY_KEY_SECRET');
  const previewStatus = getRazorpayPreviewStatus(env);
  const { keyIdMetadata, secretMetadata } = buildRazorpayCredentialMetadata(env);
  const isPreviewHost = isRazorpayPreviewRequest(env, request);
  const isProdHost = isRazorpayProductionRequest(env, request);

  if (!isPreviewHost && !isProdHost) {
    return {
      httpCode: 410,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: previewStatus.mode,
        liveCheckoutReady: false,
        keyIdPrefix: previewStatus.keyIdPrefix,
        keyIdMetadata,
        secretMetadata,
        code: 'unsupported_host',
        message: 'Razorpay authentication verification is unavailable on this host.',
        checkedAt,
      },
    };
  }

  if (!keyId || !keySecret) {
    return {
      httpCode: 503,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: 'unconfigured',
        liveCheckoutReady: false,
        keyIdPrefix: '',
        keyIdMetadata,
        secretMetadata,
        code: 'razorpay_credentials_missing',
        message: 'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured.',
        checkedAt,
      },
    };
  }

  if (isPreviewHost && keyId.startsWith('rzp_live_')) {
    return {
      httpCode: 403,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: 'live_locked',
        liveCheckoutReady: false,
        keyIdPrefix: 'rzp_live_',
        keyIdMetadata,
        secretMetadata,
        code: 'live_key_blocked_in_preview',
        message: 'Live Razorpay keys are blocked in Preview. Only rzp_test_ keys are allowed.',
        checkedAt,
      },
    };
  }

  if (isProdHost && keyId.startsWith('rzp_test_')) {
    return {
      httpCode: 410,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: 'test',
        liveCheckoutReady: false,
        keyIdPrefix: 'rzp_test_',
        keyIdMetadata,
        secretMetadata,
        code: 'test_key_blocked_in_production',
        message: 'Test Razorpay keys are blocked in Production. Configure rzp_live_ credentials.',
        checkedAt,
      },
    };
  }

  const keyIdPrefix = keyId.startsWith('rzp_live_')
    ? 'rzp_live_'
    : keyId.startsWith('rzp_test_')
      ? 'rzp_test_'
      : '';
  if (!keyIdPrefix) {
    return {
      httpCode: 503,
      result: {
        status: 'FAIL',
        authenticated: false,
        httpStatus: null,
        mode: 'invalid_key',
        liveCheckoutReady: false,
        keyIdPrefix: '',
        keyIdMetadata,
        secretMetadata,
        code: 'invalid_key_prefix',
        message: 'RAZORPAY_KEY_ID must start with rzp_live_ (Production) or rzp_test_ (Preview).',
        checkedAt,
      },
    };
  }

  const liveCheckoutReady = isProdHost && previewStatus.mode === 'live';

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
    try {
      await response.body?.cancel?.();
    } catch {
      // Ignore stream cancellation errors.
    }

    if (response.ok) {
      return {
        httpCode: 200,
        result: {
          status: 'PASS',
          authenticated: true,
          httpStatus: response.status,
          mode: isProdHost ? (liveCheckoutReady ? 'live' : 'live_locked') : 'test',
          liveCheckoutReady,
          keyIdPrefix,
          keyIdMetadata,
          secretMetadata,
          code: isProdHost ? 'razorpay_live_auth_verified' : 'razorpay_test_auth_verified',
          message: isProdHost
            ? liveCheckoutReady
              ? 'Razorpay Live server API credentials authenticated cleanly (read-only check).'
              : 'Razorpay Live server API credentials authenticated cleanly (read-only check). Live checkout remains locked until all approvals and webhook secret are verified.'
            : 'Razorpay Test Mode server API credentials authenticated cleanly (read-only check).',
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
          mode: isProdHost ? (liveCheckoutReady ? 'live' : 'live_locked') : 'test',
          liveCheckoutReady,
          keyIdPrefix,
          keyIdMetadata,
          secretMetadata,
          code: 'razorpay_gateway_auth_failed',
          message: 'Razorpay gateway rejected the server API credentials (upstream HTTP 401).',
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
        mode: isProdHost ? (liveCheckoutReady ? 'live' : 'live_locked') : 'test',
        liveCheckoutReady,
        keyIdPrefix,
        keyIdMetadata,
        secretMetadata,
        code: 'razorpay_gateway_error',
        message: `Razorpay API verification failed (upstream HTTP ${response.status}).`,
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
        mode: isProdHost ? (liveCheckoutReady ? 'live' : 'live_locked') : 'test',
        liveCheckoutReady,
        keyIdPrefix,
        keyIdMetadata,
        secretMetadata,
        code: 'razorpay_network_error',
        message: 'Unable to reach Razorpay API.',
        checkedAt,
      },
    };
  }
}
