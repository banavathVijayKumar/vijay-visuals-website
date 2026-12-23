// ============================================================================
// VIJAY VISUALS — PREVIEW-ONLY RAZORPAY TEST CHECKOUT CLIENT
// - Checkout.js is loaded from the official HTTPS URL only.
// - The publishable test key ID comes from the server-created order response.
// - No amount is ever supplied by the browser; the server order amount is used.
// - API Secret / Webhook Secret are never requested, stored or exposed here.
// - A successful Checkout.js callback is signature-verified server-side and
//   never marks an order PAID or activates an entitlement by itself.
// ============================================================================

// `apiFetch` is imported lazily so Node-based regression tests can inject a
// mock request without loading browser-only modules from ./api.
async function defaultJsonRequest<T>(
  url: string,
  options?: { method?: string; body?: string; headers?: Record<string, string> }
): Promise<T> {
  const { apiFetch } = await import('./api');
  return apiFetch<T>(url, options);
}

export const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
export const RAZORPAY_EXPECTED_KEY_PREFIX = 'rzp_test_';
const PREVIEW_HOST = 'preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
const PRODUCTION_HOST = 'vijay-visuals-site.pages.dev';

export type RazorpayPurpose =
  | 'platform_subscription'
  | 'website_purchase'
  | 'domain_service'
  | 'addon';

export interface RazorPayPreviewConfig {
  gateway?: string;
  mode?: string;
  keyIdPrefix?: string;
  webhookConfigured?: boolean;
  available?: boolean;
  productionBlocked?: boolean;
  message?: string;
}

export interface RazorpayServerOrder {
  status?: string;
  gateway?: string;
  mode?: string;
  keyIdPrefix?: string;
  /** Publishable, test-prefixed key ID returned only by the server order API. */
  checkoutKeyId?: string;
  order?: {
    id?: string;
    amount?: number;
    currency?: string;
    receipt?: string;
    status?: string;
  };
  amountInr?: number;
  invoiceBreakdown?: {
    planCode?: string;
    planName?: string;
    billingCycle?: string;
    baseAmountInr?: number;
    setupFeeInr?: number;
    gstPercent?: number;
    gstAmountInr?: number;
  };
  message?: string;
}

export interface RazorpayVerifyResult {
  verified: boolean;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  entitlement: string;
  message?: string;
}

export interface RazorpayCheckoutCallback {
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
}

export interface RazorpayJsOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  modal?: { ondismiss?: () => void };
  handler: (response: RazorpayCheckoutCallback) => void | Promise<void>;
}

interface RazorpayJsInstance {
  open: () => void;
  on?: (event: 'payment.failed', handler: (payload: unknown) => void) => void;
}

export type RazorpayCheckoutConstructor = new (
  options: RazorpayJsOptions
) => RazorpayJsInstance;

type RazorpayWindow = Window & { Razorpay?: RazorpayCheckoutConstructor };

export type JsonRequest = <T>(
  url: string,
  options?: { method?: string; body?: string; headers?: Record<string, string> }
) => Promise<T>;

/** Sanitized payment-failure taxonomy fields only. Deliberately has no
 * description text and no Razorpay metadata (order/payment IDs). */
export interface RazorpayPaymentFailedDiagnostic {
  code?: string;
  step?: string;
  reason?: string;
  source?: string;
}

export function sanitizeRazorpayDiagnosticText(raw: unknown, maxLength = 180): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw)
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    // Redact emails, UPI VPAs, phone numbers, JWT/Bearer tokens, Razorpay IDs/keys, and card/numeric sequences.
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+(?:\.[A-Z]{2,})?/gi, '[redacted]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]+\b/gi, '[token]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[token]')
    .replace(/\b(?:rzp_(?:test|live)_[A-Za-z0-9]+|order_[A-Za-z0-9]+|pay_[A-Za-z0-9]+|rfnd_[A-Za-z0-9]+|tok_[A-Za-z0-9]+|cust_[A-Za-z0-9]+)\b/gi, '[redacted]')
    .replace(/(?:\+?\d[\d\s-]{7,}\d)/g, '[redacted]')
    .replace(/\b(?:cvv|cvc|pin|otp|secret|password|token)\s*[:=]\s*\S+/gi, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

const RAZORPAY_FAILURE_FIELD_PATTERN = /^[A-Za-z0-9_:-]{1,60}$/;

function asDiagnosticRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

/**
 * Extracts only the 4 allowlisted diagnostic fields (code, step, reason,
 * source) from a Razorpay `payment.failed` event. Description text,
 * metadata, card/contact details, IDs, and raw payloads are deliberately
 * never read; values failing the strict field allowlist are dropped.
 */
export function extractRazorpayPaymentFailedDiagnostic(
  payload: unknown
): RazorpayPaymentFailedDiagnostic {
  const root = asDiagnosticRecord(payload);
  const errorObj = asDiagnosticRecord(root?.error) || root;
  if (!errorObj) return {};

  const diagnostic: RazorpayPaymentFailedDiagnostic = {};
  for (const key of ['code', 'step', 'reason', 'source'] as const) {
    const safe = sanitizeRazorpayDiagnosticText(errorObj[key], 60);
    if (safe && RAZORPAY_FAILURE_FIELD_PATTERN.test(safe)) diagnostic[key] = safe;
  }
  return diagnostic;
}

export function formatRazorpayPaymentFailedMessage(
  diagnostic: RazorpayPaymentFailedDiagnostic | null | undefined
): string {
  if (!diagnostic) {
    return 'Razorpay Checkout failed. No payment was confirmed and entitlement remains unchanged.';
  }
  const meta: string[] = [];
  if (diagnostic.code) meta.push(`code: ${diagnostic.code}`);
  if (diagnostic.step) meta.push(`step: ${diagnostic.step}`);
  if (diagnostic.reason) meta.push(`reason: ${diagnostic.reason}`);
  if (diagnostic.source) meta.push(`source: ${diagnostic.source}`);

  const header = meta.length > 0
    ? `Razorpay Checkout failed (${meta.join(' · ')})`
    : 'Razorpay Checkout failed';
  return `${header}. No payment was confirmed and entitlement remains unchanged.`;
}

export class RazorpayPaymentFailedError extends Error {
  readonly diagnostic: RazorpayPaymentFailedDiagnostic;

  constructor(diagnostic: RazorpayPaymentFailedDiagnostic) {
    super(formatRazorpayPaymentFailedMessage(diagnostic));
    this.name = 'RazorpayPaymentFailedError';
    this.diagnostic = diagnostic;
  }
}

export class RazorpayCheckoutDismissedError extends Error {
  constructor() {
    super('Razorpay Test checkout was closed before completion.');
    this.name = 'RazorpayCheckoutDismissedError';
  }
}

export type RazorpayCheckoutHostEnvironment = 'preview' | 'production' | 'unsupported';

/** Client-side convenience gate only; the server always re-checks branch and host. */
export function isPreviewLikeHost(
  hostname: string = typeof window === 'undefined' ? '' : window.location.hostname
): boolean {
  const host = String(hostname || '').toLowerCase();
  if (!host) return false;
  if (host === PREVIEW_HOST) return true;
  return (
    host.endsWith('.pages.dev') &&
    host !== PRODUCTION_HOST &&
    !host.startsWith('master.')
  );
}

export function isProductionCheckoutHost(
  hostname: string = typeof window === 'undefined' ? '' : window.location.hostname
): boolean {
  return String(hostname || '').trim().toLowerCase() === PRODUCTION_HOST;
}

export function getRazorpayCheckoutHostEnvironment(
  hostname: string = typeof window === 'undefined' ? '' : window.location.hostname
): RazorpayCheckoutHostEnvironment {
  if (isProductionCheckoutHost(hostname)) return 'production';
  if (isPreviewLikeHost(hostname)) return 'preview';
  return 'unsupported';
}

export function isPreviewTestConfig(config: RazorPayPreviewConfig | null | undefined): boolean {
  return Boolean(
    config &&
      config.available === true &&
      config.mode === 'test' &&
      config.keyIdPrefix === RAZORPAY_EXPECTED_KEY_PREFIX &&
      config.webhookConfigured === true
  );
}

export function isValidRazorpayRuntimeConfig(
  config: RazorPayPreviewConfig | null | undefined,
  hostEnv: RazorpayCheckoutHostEnvironment = getRazorpayCheckoutHostEnvironment()
): boolean {
  if (hostEnv === 'preview') {
    return isPreviewTestConfig(config);
  }
  if (hostEnv === 'production') {
    return Boolean(
      config &&
        config.available === true &&
        config.mode === 'live' &&
        config.keyIdPrefix === 'rzp_live_' &&
        config.webhookConfigured === true &&
        config.productionBlocked !== true
    );
  }
  return false;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function positiveInt(value: unknown): boolean {
  return Number.isFinite(Number(value)) && Number(value) > 0 && Math.round(Number(value)) === Number(value);
}

function resolveEffectiveHostEnvironment(hostname?: string): RazorpayCheckoutHostEnvironment {
  if (typeof hostname === 'string') {
    return getRazorpayCheckoutHostEnvironment(hostname);
  }
  if (typeof window === 'undefined') {
    return 'preview';
  }
  return getRazorpayCheckoutHostEnvironment(window.location.hostname);
}

/** Rejects any response that does not agree with the server-created order. */
export function isUsableRazorpayServerOrder(
  value: unknown,
  hostEnv: RazorpayCheckoutHostEnvironment = 'preview'
): value is RazorpayServerOrder {
  const order = asRecord(value);
  if (!order) return false;
  const nested = asRecord(order.order);
  const breakdown = asRecord(order.invoiceBreakdown);

  const expectedMode = hostEnv === 'production' ? 'live' : hostEnv === 'preview' ? 'test' : '';
  const expectedPrefix =
    hostEnv === 'production' ? 'rzp_live_' : hostEnv === 'preview' ? RAZORPAY_EXPECTED_KEY_PREFIX : '';
  if (!expectedMode || !expectedPrefix) return false;

  if (!nested || !breakdown) return false;
  if (order.gateway !== 'razorpay' || order.mode !== expectedMode) return false;
  if (typeof order.checkoutKeyId !== 'string') return false;
  if (!order.checkoutKeyId.startsWith(expectedPrefix)) return false;
  if (typeof nested.id !== 'string' || nested.id.length === 0) return false;
  if (!positiveInt(nested.amount) || !positiveInt(order.amountInr)) return false;
  if (Number(nested.amount) !== Math.round(Number(order.amountInr) * 100)) return false;

  const base = Number(breakdown.baseAmountInr || 0);
  const setup = Number(breakdown.setupFeeInr || 0);
  const gst = Number(breakdown.gstAmountInr || 0);
  if (![base, setup, gst].every(Number.isFinite)) return false;
  if (base + setup + gst !== Number(order.amountInr)) return false;

  return true;
}

export async function fetchRazorpayCheckoutConfig(
  request?: JsonRequest,
  hostname?: string
): Promise<RazorPayPreviewConfig> {
  const send = request || defaultJsonRequest;
  const hostEnv = resolveEffectiveHostEnvironment(hostname);
  const config = await send<RazorPayPreviewConfig>('/api/razorpay/config', {
    method: 'GET',
  });
  if (!isValidRazorpayRuntimeConfig(config, hostEnv)) {
    throw new Error(config?.message || 'Razorpay checkout is unavailable in this environment.');
  }
  return config;
}

export async function fetchRazorpayPreviewConfig(
  request?: JsonRequest
): Promise<RazorPayPreviewConfig> {
  return fetchRazorpayCheckoutConfig(request, PREVIEW_HOST);
}

export async function createRazorpayCheckoutOrder(
  input: {
    planCode: string;
    billingCycle?: 'monthly' | 'yearly';
    purpose?: RazorpayPurpose;
    websiteId?: string;
    resellerDealId?: number;
    /** Optional customer customization JSON string, stored server-side with the payment record. */
    customization?: string;
    hostname?: string;
  },
  request?: JsonRequest
): Promise<RazorpayServerOrder> {
  const send = request || defaultJsonRequest;
  const hostEnv = resolveEffectiveHostEnvironment(input.hostname);
  const planCode = String(input.planCode || '').trim().toLowerCase();
  if (!planCode) {
    throw new Error('A server catalogue plan code is required.');
  }

  // Deliberately contains no amount, price, GST or currency from the browser.
  const body: Record<string, string | number> = {
    planCode,
    billingCycle: input.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    purpose: input.purpose || 'platform_subscription',
    ...(input.customization ? { customization: input.customization } : {}),
  };
  const websiteId = String(input.websiteId || '').trim();
  if (websiteId) body.websiteId = websiteId;
  if (typeof input.resellerDealId === 'number' && Number.isFinite(input.resellerDealId) && input.resellerDealId > 0) {
    body.resellerDealId = Math.floor(input.resellerDealId);
  }

  const order = await send<RazorpayServerOrder>('/api/razorpay/create-order', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
  if (!isUsableRazorpayServerOrder(order, hostEnv)) {
    throw new Error('The server returned an invalid Razorpay order. No payment was opened.');
  }
  return order;
}

export async function createRazorpayTestOrder(
  input: {
    planCode: string;
    billingCycle?: 'monthly' | 'yearly';
    purpose?: RazorpayPurpose;
    websiteId?: string;
    resellerDealId?: number;
    /** Optional customer customization JSON string, stored server-side with the payment record. */
    customization?: string;
  },
  request?: JsonRequest
): Promise<RazorpayServerOrder> {
  return createRazorpayCheckoutOrder({ ...input, hostname: PREVIEW_HOST }, request);
}

export async function verifyRazorpayTestPayment(
  callback: RazorpayCheckoutCallback,
  request?: JsonRequest
): Promise<RazorpayVerifyResult> {
  const send = request || defaultJsonRequest;
  const orderId = String(callback.razorpay_order_id || '').trim();
  const paymentId = String(callback.razorpay_payment_id || '').trim();
  const signature = String(callback.razorpay_signature || '').trim();
  if (!orderId || !paymentId || !signature) {
    throw new Error('Razorpay did not return a complete payment signature. No entitlement was activated.');
  }

  const result = await send<RazorpayVerifyResult>('/api/razorpay/verify', {
    method: 'POST',
    body: JSON.stringify({
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    }),
    headers: { 'Content-Type': 'application/json' },
  });
  if (result?.verified !== true || result?.entitlement !== 'unchanged') {
    throw new Error('Server signature verification did not complete. No entitlement was activated.');
  }
  return result;
}

function getBrowserCheckoutConstructor(): RazorpayCheckoutConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as RazorpayWindow).Razorpay;
}

export function loadRazorpayCheckoutScript(doc: Document | undefined = typeof document === 'undefined' ? undefined : document): Promise<void> {
  if (getBrowserCheckoutConstructor()) return Promise.resolve();
  if (!doc) {
    return Promise.reject(new Error('Razorpay Checkout.js can only be loaded in a browser.'));
  }

  const existing = Array.from(doc.querySelectorAll('script')).find(
    (script) => script.src === RAZORPAY_CHECKOUT_SCRIPT_URL
  ) as HTMLScriptElement | undefined;
  if (existing?.dataset.vvLoaded === 'true') return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    const script = existing || doc.createElement('script');
    const settle = (error?: Error) => {
      if (!error) script.dataset.vvLoaded = 'true';
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
      if (error) reject(error);
      else resolve();
    };
    const onLoad = () => settle();
    const onError = () => settle(new Error('Unable to load the official Razorpay Checkout.js script.'));

    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    if (!existing) {
      script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.referrerPolicy = 'no-referrer';
      script.dataset.vvRazorpayPreview = 'test';
      doc.head.appendChild(script);
    }
  });
}

export interface PreparedRazorpayTestCheckout {
  order: RazorpayServerOrder;
  config: RazorPayPreviewConfig;
  open: () => Promise<RazorpayVerifyResult>;
}

export interface PrepareRazorpayTestCheckoutOptions {
  planCode: string;
  itemName: string;
  billingCycle?: 'monthly' | 'yearly';
  purpose?: RazorpayPurpose;
  websiteId?: string;
  resellerDealId?: number;
  prefill?: { name?: string; email?: string; contact?: string };
  /** Optional customer customization JSON string, stored server-side with the payment record. */
  customization?: string;
  hostname?: string;
  request?: JsonRequest;
  /**
   * Optional server-order factory. When supplied, it replaces the default
   * /api/razorpay/create-order call. The SaaS module flow uses this to create
   * the order through /api/saas/subscriptions; the browser still never sends
   * an amount, key secret, tenant id or entitlement value.
   */
  createOrder?: (request: JsonRequest) => Promise<RazorpayServerOrder>;
  /** Optional Checkout.js notes; critical binding is still verified server-side. */
  notes?: Record<string, string>;
  loadCheckout?: () => Promise<void>;
  getCheckout?: () => RazorpayCheckoutConstructor | undefined;
  onDismiss?: () => void;
  onSignatureSubmitted?: () => void;
  onPaymentFailed?: (diagnostic: RazorpayPaymentFailedDiagnostic) => void;
}

/**
 * Environment-aware Razorpay checkout orchestrator: creates the authoritative
 * server order, verifies mode & key prefix against the host environment, and
 * loads official Checkout.js before the explicit continue button is clicked.
 */
export async function prepareRazorpayCheckout(
  options: PrepareRazorpayTestCheckoutOptions
): Promise<PreparedRazorpayTestCheckout> {
  const request = options.request || defaultJsonRequest;
  const hostEnv = resolveEffectiveHostEnvironment(options.hostname);
  const config = await fetchRazorpayCheckoutConfig(request, options.hostname);
  const order = options.createOrder
    ? await options.createOrder(request)
    : await createRazorpayCheckoutOrder(
        {
          planCode: options.planCode,
          billingCycle: options.billingCycle,
          purpose: options.purpose,
          websiteId: options.websiteId,
          resellerDealId: options.resellerDealId,
          customization: options.customization,
          hostname: options.hostname,
        },
        request
      );
  if (!isUsableRazorpayServerOrder(order, hostEnv)) {
    throw new Error('The server returned an invalid Razorpay order. No payment was opened.');
  }

  const loadCheckout = options.loadCheckout || (() => loadRazorpayCheckoutScript());
  await loadCheckout();
  const getCheckout = options.getCheckout || getBrowserCheckoutConstructor;
  const Checkout = getCheckout();
  if (!Checkout) {
    throw new Error('Official Razorpay Checkout.js did not become available.');
  }

  const open = (): Promise<RazorpayVerifyResult> =>
    new Promise<RazorpayVerifyResult>((resolve, reject) => {
      let settled = false;
      let lastPaymentFailure: RazorpayPaymentFailedDiagnostic | null = null;
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };

      try {
        const instance = new Checkout({
          key: String(order.checkoutKeyId),
          amount: Number(order.order?.amount),
          currency: String(order.order?.currency || 'INR'),
          name: options.itemName || String(order.invoiceBreakdown?.planName || 'Vijay Visuals'),
          description: `${order.invoiceBreakdown?.billingCycle || 'monthly'} · ${order.invoiceBreakdown?.planCode || options.planCode}`,
          order_id: String(order.order?.id),
          prefill: options.prefill,
          notes: {
            ...(options.notes || {}),
            gateway: order.mode === 'live' ? 'razorpay_live_production' : 'razorpay_test_preview',
            plan_code: String(order.invoiceBreakdown?.planCode || options.planCode),
            plan_name: String(order.invoiceBreakdown?.planName || options.itemName),
            purpose: String(options.notes?.purpose || options.purpose || 'platform_subscription'),
            ...(options.websiteId ? { website_id: String(options.websiteId) } : {}),
          },
          theme: { color: '#D4AF37' },
          modal: {
            ondismiss: () => {
              if (settled) return;
              settled = true;
              if (lastPaymentFailure) {
                reject(new RazorpayPaymentFailedError(lastPaymentFailure));
                return;
              }
              options.onDismiss?.();
              reject(new RazorpayCheckoutDismissedError());
            },
          },
          handler: async (callback: RazorpayCheckoutCallback) => {
            if (settled) return;
            options.onSignatureSubmitted?.();
            if (
              callback.razorpay_order_id &&
              callback.razorpay_order_id !== order.order?.id
            ) {
              fail(new Error('Razorpay callback order does not match the server order.'));
              return;
            }
            try {
              const verified = await verifyRazorpayTestPayment(callback, request);
              settled = true;
              resolve(verified);
            } catch (error) {
              fail(error instanceof Error ? error : new Error('Signature verification failed.'));
            }
          },
        });
        instance.on?.('payment.failed', (payload: unknown) => {
          if (settled) return;
          const diagnostic = extractRazorpayPaymentFailedDiagnostic(payload);
          lastPaymentFailure = diagnostic;
          options.onPaymentFailed?.(diagnostic);
        });
        instance.open();
      } catch (error) {
        fail(error instanceof Error ? error : new Error('Unable to open Razorpay checkout.'));
      }
    });

  return { order, config, open };
}

/**
 * Preview-only wrapper preserving the strict Preview Test checkout contract.
 */
export async function prepareRazorpayTestCheckout(
  options: PrepareRazorpayTestCheckoutOptions
): Promise<PreparedRazorpayTestCheckout> {
  return prepareRazorpayCheckout({ ...options, hostname: options.hostname ?? PREVIEW_HOST });
}

export interface RazorpayPreviewKeyIdMetadata {
  maskedKeyId?: string;
  configured?: boolean;
  length?: number;
  normalizedLength?: number;
  matchesExpectedTestKeyId?: boolean;
  matchesExpectedKeySuffix?: boolean;
  expectedKeySuffix?: string;
  hasWhitespace?: boolean;
  hasQuotes?: boolean;
  hasEquals?: boolean;
}

export interface RazorpayPreviewSecretMetadata {
  configured?: boolean;
  length?: number;
  normalizedLength?: number;
  alphanumericOnly?: boolean;
  hasWhitespace?: boolean;
  hasQuotes?: boolean;
  hasEquals?: boolean;
  equalsConfiguredKeyId?: boolean;
  startsWithRzpPrefix?: boolean;
}

export interface RazorpayPreviewAuthResult {
  status: 'PASS' | 'FAIL';
  authenticated: boolean;
  httpStatus: number | null;
  mode: string;
  testMode: boolean;
  keyIdPrefix: string;
  keyIdMetadata?: RazorpayPreviewKeyIdMetadata;
  secretMetadata?: RazorpayPreviewSecretMetadata;
  code: string;
  message: string;
  checkedAt: string;
}

export interface VerifyRazorpayPreviewAuthOptions {
  hostname?: string;
  getToken?: () => Promise<string | null>;
  fetchFn?: typeof fetch;
}

/**
 * Owner-only read-only verification helper for `GET /api/razorpay/verify-auth`.
 * Works cleanly on both Production (`rzp_live_`) and Preview (`rzp_test_`).
 * Uses the authenticated Owner session token in memory without logging/returning
 * it, and returns sanitized metadata only.
 */
export async function verifyRazorpayOwnerAuthConnection(
  options: VerifyRazorpayPreviewAuthOptions = {}
): Promise<RazorpayPreviewAuthResult> {

  const getToken =
    options.getToken ||
    (async () => {
      const { getAuthAccessToken } = await import('./api');
      return getAuthAccessToken();
    });
  const token = String((await getToken()) || '').trim();
  if (!token) {
    throw new Error('Sign in with the Platform Owner account to run this check.');
  }

  const send = options.fetchFn || fetch;
  const response = await send('/api/razorpay/verify-auth', {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      const candidate = JSON.parse(text);
      parsed = candidate && typeof candidate === 'object' ? (candidate as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }
  }
  if (!parsed) {
    throw new Error('Razorpay verification endpoint returned an unexpected non-JSON response.');
  }

  const upstreamStatus =
    typeof parsed.httpStatus === 'number'
      ? parsed.httpStatus
      : parsed.httpStatus === null
        ? null
        : response.status;

  return {
    status: parsed.status === 'PASS' && response.ok ? 'PASS' : 'FAIL',
    authenticated: parsed.authenticated === true && response.ok,
    httpStatus: upstreamStatus,
    mode: sanitizeRazorpayDiagnosticText(String(parsed.mode || ''), 40) || 'unknown',
    testMode: parsed.testMode === true,
    keyIdPrefix:
      parsed.keyIdPrefix === 'rzp_test_' || parsed.keyIdPrefix === 'rzp_live_'
        ? parsed.keyIdPrefix
        : sanitizeRazorpayDiagnosticText(String(parsed.keyIdPrefix || ''), 20),
    keyIdMetadata: parsed.keyIdMetadata
      ? (() => {
          const raw = parsed.keyIdMetadata as Record<string, unknown>;
          return {
            maskedKeyId:
              typeof raw.maskedKeyId === 'string'
                ? sanitizeRazorpayDiagnosticText(raw.maskedKeyId, 40)
                : undefined,
            configured: raw.configured === true,
            length: typeof raw.length === 'number' && Number.isFinite(raw.length) ? raw.length : undefined,
            normalizedLength:
              typeof raw.normalizedLength === 'number' && Number.isFinite(raw.normalizedLength)
                ? raw.normalizedLength
                : undefined,
            matchesExpectedTestKeyId: raw.matchesExpectedTestKeyId === true,
            matchesExpectedKeySuffix:
              typeof raw.matchesExpectedKeySuffix === 'boolean' ? raw.matchesExpectedKeySuffix : undefined,
            expectedKeySuffix:
              typeof raw.expectedKeySuffix === 'string'
                ? sanitizeRazorpayDiagnosticText(raw.expectedKeySuffix, 16)
                : undefined,
            hasWhitespace: raw.hasWhitespace === true,
            hasQuotes: raw.hasQuotes === true,
            hasEquals: raw.hasEquals === true,
          };
        })()
      : undefined,
    secretMetadata: parsed.secretMetadata
      ? (() => {
          const raw = parsed.secretMetadata as Record<string, unknown>;
          return {
            configured: raw.configured === true,
            length: typeof raw.length === 'number' && Number.isFinite(raw.length) ? raw.length : undefined,
            normalizedLength:
              typeof raw.normalizedLength === 'number' && Number.isFinite(raw.normalizedLength)
                ? raw.normalizedLength
                : undefined,
            alphanumericOnly: raw.alphanumericOnly === true,
            hasWhitespace: raw.hasWhitespace === true,
            hasQuotes: raw.hasQuotes === true,
            hasEquals: raw.hasEquals === true,
            equalsConfiguredKeyId: raw.equalsConfiguredKeyId === true,
            startsWithRzpPrefix: raw.startsWithRzpPrefix === true,
          };
        })()
      : undefined,
    code:
      sanitizeRazorpayDiagnosticText(
        String(parsed.code || (response.ok ? 'razorpay_test_auth_verified' : `http_${response.status}`)),
        64
      ) || `http_${response.status}`,
    message:
      sanitizeRazorpayDiagnosticText(
        String(parsed.message || parsed.error || `Request returned HTTP ${response.status}.`),
        200
      ) || `Request returned HTTP ${response.status}.`,
    checkedAt:
      sanitizeRazorpayDiagnosticText(String(parsed.checkedAt || new Date().toISOString()), 40) ||
      new Date().toISOString(),
  };
}

/**
 * Preview-only wrapper preserving the strict Preview Test Connection contract.
 */
export async function verifyRazorpayPreviewAuthConnection(
  options: VerifyRazorpayPreviewAuthOptions = {}
): Promise<RazorpayPreviewAuthResult> {
  if (!isPreviewLikeHost(options.hostname)) {
    throw new Error('Razorpay Test Connection check is available on Preview hosts only.');
  }
  return verifyRazorpayOwnerAuthConnection(options);
}