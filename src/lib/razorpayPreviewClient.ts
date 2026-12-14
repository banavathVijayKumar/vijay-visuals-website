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

/**
 * Extracts only the 4 allowlisted diagnostic fields (code, step, reason,
 * source) from a Razorpay `payment.failed` event. Description text,
 * metadata, card/contact details, IDs, and raw payloads are deliberately
 * never read; values failing the strict field allowlist are dropped.
 */
export function extractRazorpayPaymentFailedDiagnostic(
  payload: unknown
): RazorpayPaymentFailedDiagnostic {
  const root = asRecord(payload);
  const errorObj = asRecord(root?.error) || root;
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

export function isPreviewTestConfig(config: RazorPayPreviewConfig | null | undefined): boolean {
  return Boolean(
    config &&
      config.available === true &&
      config.mode === 'test' &&
      config.keyIdPrefix === RAZORPAY_EXPECTED_KEY_PREFIX &&
      config.webhookConfigured === true
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function positiveInt(value: unknown): boolean {
  return Number.isFinite(Number(value)) && Number(value) > 0 && Math.round(Number(value)) === Number(value);
}

/** Rejects any response that does not agree with the server-created order. */
export function isUsableRazorpayServerOrder(value: unknown): value is RazorpayServerOrder {
  const order = asRecord(value);
  if (!order) return false;
  const nested = asRecord(order.order);
  const breakdown = asRecord(order.invoiceBreakdown);

  if (!nested || !breakdown) return false;
  if (order.gateway !== 'razorpay' || order.mode !== 'test') return false;
  if (typeof order.checkoutKeyId !== 'string') return false;
  if (!order.checkoutKeyId.startsWith(RAZORPAY_EXPECTED_KEY_PREFIX)) return false;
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

export async function fetchRazorpayPreviewConfig(
  request?: JsonRequest
): Promise<RazorPayPreviewConfig> {
  const send = request || defaultJsonRequest;
  const config = await send<RazorPayPreviewConfig>('/api/razorpay/config', {
    method: 'GET',
  });
  if (!isPreviewTestConfig(config)) {
    throw new Error(config?.message || 'Razorpay Test Mode is unavailable in this environment.');
  }
  return config;
}

export async function createRazorpayTestOrder(
  input: {
    planCode: string;
    billingCycle?: 'monthly' | 'yearly';
    purpose?: RazorpayPurpose;
    websiteId?: string;
    /** Optional customer customization JSON string, stored server-side with the payment record. */
    customization?: string;
  },
  request?: JsonRequest
): Promise<RazorpayServerOrder> {
  const send = request || defaultJsonRequest;
  const planCode = String(input.planCode || '').trim().toLowerCase();
  if (!planCode) {
    throw new Error('A server catalogue plan code is required.');
  }

  // Deliberately contains no amount, price, GST or currency from the browser.
  const body: Record<string, string> = {
    planCode,
    billingCycle: input.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    purpose: input.purpose || 'platform_subscription',
    ...(input.customization ? { customization: input.customization } : {}),
  };
  const websiteId = String(input.websiteId || '').trim();
  if (websiteId) body.websiteId = websiteId;

  const order = await send<RazorpayServerOrder>('/api/razorpay/create-order', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
  if (!isUsableRazorpayServerOrder(order)) {
    throw new Error('The server returned an invalid Razorpay Test order. No payment was opened.');
  }
  return order;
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

const DEFAULT_CHECKOUT_SCRIPT_TIMEOUT_MS = 15000;
const inFlightCheckoutScriptLoads = new WeakMap<Document, Promise<void>>();

export interface LoadRazorpayCheckoutScriptOptions {
  timeoutMs?: number;
}

/**
 * Loads the official Razorpay Checkout.js script with timeout, deduplicated
 * in-flight promise, and cleanup on failure so retries never reuse a failed
 * script tag or cached rejected promise.
 */
export function loadRazorpayCheckoutScript(
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
  options?: LoadRazorpayCheckoutScriptOptions
): Promise<void> {
  if (getBrowserCheckoutConstructor()) return Promise.resolve();
  if (!doc) {
    return Promise.reject(new Error('Razorpay Checkout.js can only be loaded in a browser.'));
  }

  const activeLoad = inFlightCheckoutScriptLoads.get(doc);
  if (activeLoad) return activeLoad;

  const existing = Array.from(doc.querySelectorAll('script')).find(
    (script) => script.src === RAZORPAY_CHECKOUT_SCRIPT_URL
  ) as HTMLScriptElement | undefined;
  if (
    existing?.dataset.vvLoaded === 'true' &&
    (typeof window === 'undefined' || Boolean(getBrowserCheckoutConstructor()))
  ) {
    return Promise.resolve();
  }
  if (existing) {
    // Never reuse a failed or incomplete script element across retries.
    existing.remove?.();
  }

  const timeoutMs =
    typeof options?.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_CHECKOUT_SCRIPT_TIMEOUT_MS;

  const loadPromise = new Promise<void>((resolve, reject) => {
    const script = doc.createElement('script');
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
      if (inFlightCheckoutScriptLoads.get(doc) === loadPromise) {
        inFlightCheckoutScriptLoads.delete(doc);
      }
    };

    const settle = (error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) {
        script.dataset.vvFailed = 'true';
        script.remove?.();
        reject(error);
        return;
      }
      script.dataset.vvLoaded = 'true';
      resolve();
    };

    const onLoad = () => settle();
    const onError = () => settle(new Error('Unable to load the official Razorpay Checkout.js script.'));

    timer = setTimeout(() => {
      settle(new Error('Timed out while loading the official Razorpay Checkout.js script.'));
    }, timeoutMs);

    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.referrerPolicy = 'no-referrer';
    script.dataset.vvRazorpayPreview = 'test';
    doc.head.appendChild(script);
  });

  inFlightCheckoutScriptLoads.set(doc, loadPromise);
  return loadPromise;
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
  prefill?: { name?: string; email?: string; contact?: string };
  /** Optional customer customization JSON string, stored server-side with the payment record. */
  customization?: string;
  request?: JsonRequest;
  loadCheckout?: () => Promise<void>;
  getCheckout?: () => RazorpayCheckoutConstructor | undefined;
  onDismiss?: () => void;
  onSignatureSubmitted?: () => void;
  onPaymentFailed?: (diagnostic: RazorpayPaymentFailedDiagnostic) => void;
}

/**
 * Creates the authoritative server order first and loads Checkout.js before the
 * caller displays the final payable amount and the explicit continue button.
 */
export async function prepareRazorpayTestCheckout(
  options: PrepareRazorpayTestCheckoutOptions
): Promise<PreparedRazorpayTestCheckout> {
  const request = options.request || defaultJsonRequest;
  const config = await fetchRazorpayPreviewConfig(request);
  const order = await createRazorpayTestOrder(
    {
      planCode: options.planCode,
      billingCycle: options.billingCycle,
      purpose: options.purpose,
      websiteId: options.websiteId,
      customization: options.customization,
    },
    request
  );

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
            gateway: 'razorpay_test_preview',
            plan_code: String(order.invoiceBreakdown?.planCode || options.planCode),
            plan_name: String(order.invoiceBreakdown?.planName || options.itemName),
            purpose: String(options.purpose || 'platform_subscription'),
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
        fail(error instanceof Error ? error : new Error('Unable to open Razorpay Test checkout.'));
      }
    });

  return { order, config, open };
}

export interface RazorpayPreviewKeyIdMetadata {
  maskedKeyId?: string;
  configured?: boolean;
  expectedKeySuffix?: string;
  matchesExpectedTestKeyId?: boolean;
  matchesExpectedKeySuffix?: boolean;
}

export interface RazorpayPreviewAuthResult {
  status: 'PASS' | 'FAIL';
  authenticated: boolean;
  httpStatus: number | null;
  mode: string;
  testMode: boolean;
  keyIdPrefix: string;
  keyIdMetadata?: RazorpayPreviewKeyIdMetadata;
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
 * Owner-only, Preview-only read-only verification helper for
 * `GET /api/razorpay/verify-auth`. Uses the authenticated Owner session token
 * in memory without logging/returning it, and returns sanitized metadata only.
 */
export async function verifyRazorpayPreviewAuthConnection(
  options: VerifyRazorpayPreviewAuthOptions = {}
): Promise<RazorpayPreviewAuthResult> {
  if (!isPreviewLikeHost(options.hostname)) {
    throw new Error('Razorpay Test Connection check is available on Preview hosts only.');
  }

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
      parsed = asRecord(candidate);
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
      parsed.keyIdPrefix === 'rzp_test_'
        ? 'rzp_test_'
        : sanitizeRazorpayDiagnosticText(String(parsed.keyIdPrefix || ''), 20),
    keyIdMetadata: parsed.keyIdMetadata
      ? (() => {
          const rawMetadata = asRecord(parsed.keyIdMetadata);
          if (!rawMetadata) return undefined;
          return {
            maskedKeyId: sanitizeRazorpayDiagnosticText(String(rawMetadata.maskedKeyId || ''), 40),
            configured: rawMetadata.configured === true,
            expectedKeySuffix: sanitizeRazorpayDiagnosticText(
              String(rawMetadata.expectedKeySuffix || ''),
              8
            ),
            matchesExpectedTestKeyId:
              typeof rawMetadata.matchesExpectedTestKeyId === 'boolean'
                ? rawMetadata.matchesExpectedTestKeyId
                : undefined,
            matchesExpectedKeySuffix:
              typeof rawMetadata.matchesExpectedKeySuffix === 'boolean'
                ? rawMetadata.matchesExpectedKeySuffix
                : undefined,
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
