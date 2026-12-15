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
}

export type RazorpayCheckoutConstructor = new (
  options: RazorpayJsOptions
) => RazorpayJsInstance;

type RazorpayWindow = Window & { Razorpay?: RazorpayCheckoutConstructor };

export type JsonRequest = <T>(
  url: string,
  options?: { method?: string; body?: string; headers?: Record<string, string> }
) => Promise<T>;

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
  prefill?: { name?: string; email?: string; contact?: string };
  /** Optional customer customization JSON string, stored server-side with the payment record. */
  customization?: string;
  hostname?: string;
  request?: JsonRequest;
  loadCheckout?: () => Promise<void>;
  getCheckout?: () => RazorpayCheckoutConstructor | undefined;
  onDismiss?: () => void;
  onSignatureSubmitted?: () => void;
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
  const config = await fetchRazorpayCheckoutConfig(request, options.hostname);
  const order = await createRazorpayCheckoutOrder(
    {
      planCode: options.planCode,
      billingCycle: options.billingCycle,
      purpose: options.purpose,
      websiteId: options.websiteId,
      customization: options.customization,
      hostname: options.hostname,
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
            gateway: order.mode === 'live' ? 'razorpay_live_production' : 'razorpay_test_preview',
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
