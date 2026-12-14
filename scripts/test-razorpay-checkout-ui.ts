// ============================================================================
// PREVIEW RAZORPAY TEST CHECKOUT UI + INTEGRATION REGRESSIONS
// Local source only: no network, no real payment, no keys, no secrets, no D1
// writes, no Production access, no deploy.
// ============================================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  extractRazorpayPaymentFailedDiagnostic,
  formatRazorpayPaymentFailedMessage,
  isPreviewLikeHost,
  isPreviewTestConfig,
  isUsableRazorpayServerOrder,
  loadRazorpayCheckoutScript,
  prepareRazorpayTestCheckout,
  RAZORPAY_CHECKOUT_SCRIPT_URL,
  RazorpayCheckoutDismissedError,
  RazorpayPaymentFailedError,
  type JsonRequest,
  type RazorpayPaymentFailedDiagnostic,
  type RazorPayPreviewConfig,
  type RazorpayJsOptions,
  type RazorpayServerOrder,
} from '../src/lib/razorpayPreviewClient';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (relative: string): string => fs.readFileSync(path.join(root, relative), 'utf8');

let passed = 0;
let failed = 0;

async function it(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error: any) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error?.message || error}`);
  }
}

const TEST_KEY_ID = 'rzp_test_localmockonly000000';
const TEST_SECRET = 'local_mock_key_secret_not_real';
const TEST_WEBHOOK_SECRET = 'local_mock_webhook_secret_not_real';

const CONFIG: RazorPayPreviewConfig = {
  gateway: 'Razorpay',
  mode: 'test',
  keyIdPrefix: 'rzp_test_',
  webhookConfigured: true,
  available: true,
  productionBlocked: true,
  message: 'Razorpay Test Mode is ready on the authorized Preview host only.',
};

const SERVER_ORDER: RazorpayServerOrder = {
  status: 'created',
  gateway: 'razorpay',
  mode: 'test',
  keyIdPrefix: 'rzp_test_',
  checkoutKeyId: TEST_KEY_ID,
  order: {
    id: 'order_mock_checkout_1',
    amount: 118000,
    currency: 'INR',
    receipt: 'rzp_test_receipt',
    status: 'created',
  },
  amountInr: 1180,
  invoiceBreakdown: {
    planCode: 'business-website',
    planName: 'Business Website Package',
    billingCycle: 'monthly',
    baseAmountInr: 1000,
    setupFeeInr: 0,
    gstPercent: 18,
    gstAmountInr: 180,
  },
  message: 'Server-authoritative order.',
};

interface RequestCall {
  url: string;
  init?: { method?: string; body?: string; headers?: Record<string, string> };
  body: Record<string, unknown>;
}

function makeRequest(overrides: Partial<{
  config: RazorPayPreviewConfig;
  order: RazorpayServerOrder;
  verified: boolean;
}> = {}): { request: JsonRequest; calls: RequestCall[] } {
  const calls: RequestCall[] = [];
  const request: JsonRequest = (async <T>(url: string, init?: {
    method?: string;
    body?: string;
    headers?: Record<string, string>;
  }): Promise<T> => {
    const body = init?.body ? JSON.parse(init.body) : {};
    calls.push({ url, init, body });
    if (url === '/api/razorpay/config') return (overrides.config ?? CONFIG) as T;
    if (url === '/api/razorpay/create-order') return (overrides.order ?? SERVER_ORDER) as T;
    if (url === '/api/razorpay/verify') {
      return {
        verified: overrides.verified ?? true,
        razorpayOrderId: body.razorpay_order_id,
        razorpayPaymentId: body.razorpay_payment_id,
        entitlement: 'unchanged',
        message: 'Client callback verified. PAID status requires a verified Razorpay webhook.',
      } as T;
    }
    throw new Error(`Unexpected mocked request: ${url}`);
  }) as JsonRequest;
  return { request, calls };
}

class MockCheckout {
  static options: RazorpayJsOptions | null = null;
  static openCount = 0;
  static listeners: Record<string, Array<(payload: unknown) => void>> = {};

  constructor(options: RazorpayJsOptions) {
    MockCheckout.options = options;
  }

  on(event: 'payment.failed', handler: (payload: unknown) => void): void {
    (MockCheckout.listeners[event] ||= []).push(handler);
  }

  open(): void {
    MockCheckout.openCount += 1;
  }

  static emit(event: 'payment.failed', payload: unknown): void {
    for (const handler of MockCheckout.listeners[event] || []) {
      handler(payload);
    }
  }

  static reset(): void {
    MockCheckout.options = null;
    MockCheckout.openCount = 0;
    MockCheckout.listeners = {};
  }
}

const mockCheckout = (): (() => typeof MockCheckout | undefined) => () => MockCheckout;
const noopLoad = (): Promise<void> => Promise.resolve();

async function main(): Promise<void> {
  console.log('====================================================================');
  console.log('PREVIEW RAZORPAY TEST CHECKOUT UI + INTEGRATION');
  console.log('====================================================================');

  const clientSource = read('src/lib/razorpayPreviewClient.ts');
  const componentSource = read('src/components/RazorpayTestCheckout.tsx');
  const studio = read('src/components/StudioLanding.tsx');
  const builder = read('src/components/WebsiteBuilder.tsx');
  const dashboard = read('src/components/DashboardsHub.tsx');
  const marketplace = read('src/components/TemplateMarketplace.tsx');
  const packageGuide = read('src/components/PackagePurchaseGuide.tsx');
  const ownerSuite = read('src/components/OwnerOperationsSuite.tsx');
  const contentSource = read('src/data/content.ts');
  const customerProposal = read('src/components/CustomerProposalView.tsx');
  const deprecatedClient = read('src/lib/razorpayClient.ts');
  const edgeHeaders = read('functions/api/_shared.ts');
  const serverHeaders = read('server.ts');
  const createOrderApi = read('functions/api/razorpay/create-order.ts');
  const verifyOrderApi = read('functions/api/razorpay/verify.ts');
  const webhookApi = read('functions/api/webhooks/razorpay.ts');
  const sharedApi = read('functions/api/razorpay/_shared.ts');
  const packageJson = read('package.json');
  const disclosure = read('src/lib/packageCheckoutDisclosure.ts');

  await it('Preview-only config guard accepts only configured test mode', () => {
    assert.equal(isPreviewTestConfig(CONFIG), true);
    assert.equal(isPreviewTestConfig({ ...CONFIG, available: false }), false);
    assert.equal(isPreviewTestConfig({ ...CONFIG, mode: 'live' }), false);
    assert.equal(isPreviewTestConfig({ ...CONFIG, keyIdPrefix: 'rzp_live_' }), false);
    assert.equal(isPreviewTestConfig({ ...CONFIG, webhookConfigured: false }), false);
    assert.equal(isPreviewTestConfig({ ...CONFIG, productionBlocked: false }), true);
  });

  await it('client host hint allows Preview hosts and blocks Production/master', () => {
    assert.equal(isPreviewLikeHost('preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev'), true);
    assert.equal(isPreviewLikeHost('27cb390a.vijay-visuals-site.pages.dev'), true);
    assert.equal(isPreviewLikeHost('vijay-visuals-site.pages.dev'), false);
    assert.equal(isPreviewLikeHost('master.vijay-visuals-site.pages.dev'), false);
    assert.equal(isPreviewLikeHost('example.com'), false);
  });

  await it('server order validator rejects mismatched or non-test orders', () => {
    assert.equal(isUsableRazorpayServerOrder(SERVER_ORDER), true);
    assert.equal(isUsableRazorpayServerOrder({ ...SERVER_ORDER, checkoutKeyId: 'rzp_live_x' }), false);
    assert.equal(isUsableRazorpayServerOrder({ ...SERVER_ORDER, amountInr: 999 }), false);
    assert.equal(
      isUsableRazorpayServerOrder({
        ...SERVER_ORDER,
        order: { ...SERVER_ORDER.order, amount: 118000, id: '' },
      }),
      false
    );
    assert.equal(isUsableRazorpayServerOrder({ ...SERVER_ORDER, invoiceBreakdown: undefined }), false);
  });

  await it('create-order request contains plan identity only and never a browser amount', async () => {
    const { request, calls } = makeRequest();
    await prepareRazorpayTestCheckout({
      planCode: 'BUSINESS-WEBSITE',
      itemName: 'Business Website Package',
      purpose: 'website_purchase',
      request,
      loadCheckout: noopLoad,
      getCheckout: mockCheckout(),
    });
    const orderCall = calls.find((call) => call.url === '/api/razorpay/create-order');
    assert.ok(orderCall);
    assert.deepEqual(orderCall.body, {
      planCode: 'business-website',
      billingCycle: 'monthly',
      purpose: 'website_purchase',
    });
    assert.ok(!JSON.stringify(orderCall.body).includes('amount'));
    assert.ok(!JSON.stringify(orderCall.body).includes('gst'));
  });

  await it('Checkout.js opens with server order id, paise amount and test key only', async () => {
    MockCheckout.reset();
    const { request, calls } = makeRequest();
    const prepared = await prepareRazorpayTestCheckout({
      planCode: 'business-website',
      itemName: 'Business Website Package',
      request,
      loadCheckout: noopLoad,
      getCheckout: mockCheckout(),
    });
    const pending = prepared.open();
    assert.equal(MockCheckout.openCount, 1);
    const options = MockCheckout.options;
    assert.ok(options);
    assert.equal(options.key, TEST_KEY_ID);
    assert.equal(options.order_id, 'order_mock_checkout_1');
    assert.equal(options.amount, 118000);
    assert.equal(options.currency, 'INR');
    await options.handler({
      razorpay_order_id: 'order_mock_checkout_1',
      razorpay_payment_id: 'pay_mock_checkout_1',
      razorpay_signature: 'local_mock_signature',
    });
    const result = await pending;
    assert.equal(result.verified, true);
    assert.equal(result.entitlement, 'unchanged');
    const verifyCall = calls.find((call) => call.url === '/api/razorpay/verify');
    assert.ok(verifyCall);
    assert.deepEqual(verifyCall.body, {
      razorpay_order_id: 'order_mock_checkout_1',
      razorpay_payment_id: 'pay_mock_checkout_1',
      razorpay_signature: 'local_mock_signature',
    });
    assert.ok(!JSON.stringify(options).includes(TEST_SECRET));
    assert.ok(!JSON.stringify(options).includes(TEST_WEBHOOK_SECRET));
  });

  await it('dismissed checkout never calls verification', async () => {
    MockCheckout.reset();
    const { request, calls } = makeRequest();
    let dismissed = false;
    const prepared = await prepareRazorpayTestCheckout({
      planCode: 'business-website',
      itemName: 'Business Website Package',
      request,
      loadCheckout: noopLoad,
      getCheckout: mockCheckout(),
      onDismiss: () => {
        dismissed = true;
      },
    });
    const pending = prepared.open();
    MockCheckout.options?.modal?.ondismiss?.();
    await assert.rejects(pending, RazorpayCheckoutDismissedError);
    assert.equal(dismissed, true);
    assert.equal(calls.some((call) => call.url === '/api/razorpay/verify'), false);
  });

  await it('mismatched callback order is rejected before verification', async () => {
    MockCheckout.reset();
    const { request, calls } = makeRequest();
    const prepared = await prepareRazorpayTestCheckout({
      planCode: 'business-website',
      itemName: 'Business Website Package',
      request,
      loadCheckout: noopLoad,
      getCheckout: mockCheckout(),
    });
    const pending = prepared.open();
    await MockCheckout.options?.handler({
      razorpay_order_id: 'order_not_the_server_order',
      razorpay_payment_id: 'pay_mock_checkout_1',
      razorpay_signature: 'local_mock_signature',
    });
    await assert.rejects(pending, /does not match the server order/);
    assert.equal(calls.some((call) => call.url === '/api/razorpay/verify'), false);
  });

  await it('client helper never references secret names and uses official HTTPS script', () => {
    assert.equal(RAZORPAY_CHECKOUT_SCRIPT_URL, 'https://checkout.razorpay.com/v1/checkout.js');
    assert.ok(clientSource.includes("'https://checkout.razorpay.com/v1/checkout.js'"));
    assert.ok(!clientSource.includes('RAZORPAY_KEY_SECRET'));
    assert.ok(!clientSource.includes('RAZORPAY_WEBHOOK_SECRET'));
    assert.ok(clientSource.includes("script.referrerPolicy = 'no-referrer'"));
  });

  await it('verified pending state is explicit and does not claim activation', () => {
    assert.ok(componentSource.includes('Payment signature verified. Entitlement is still pending'));
    assert.ok(componentSource.includes('does not'));
    assert.ok(componentSource.includes('verified server webhook'));
    assert.ok(!componentSource.includes('Payment successful'));
    assert.ok(!componentSource.includes('package activated'));
  });

  await it('all customer package/template surfaces mount the Razorpay Test component', () => {
    for (const [name, source] of [
      ['StudioLanding', studio],
      ['WebsiteBuilder', builder],
      ['DashboardsHub', dashboard],
      ['OwnerOperationsSuite', ownerSuite],
    ] as const) {
      assert.ok(source.includes('RazorpayTestCheckout'), `${name} is missing the Test Mode component`);
    }
    // TemplateMarketplace intentionally does not mount RazorpayTestCheckout:
    // regular templates are Request Activation / Owner Review only, with no
    // public prices or direct checkout. CineBharat (₹8,999, the approved
    // standalone exception) routes through CineBharatOrderSummary /
    // CineBharatSalesPage, both of which mount RazorpayTestCheckout.
    assert.ok(studio.includes("purpose=\"platform_subscription\""));
    assert.ok(builder.includes("purpose=\"website_purchase\""));
    assert.ok(dashboard.includes("purpose=\"platform_subscription\""));
    assert.ok(ownerSuite.includes("purpose=\"platform_subscription\""));
  });

  await it('package Test Mode option inherits the existing checkout readiness gates', () => {
    const studioTag = studio.match(/<RazorpayTestCheckout[\s\S]*?\/>/)?.[0] || '';
    const builderTag = builder.match(/<RazorpayTestCheckout[\s\S]*?\/>/)?.[0] || '';
    assert.ok(
      studioTag.includes('!paymentReadiness.testReady') &&
        studioTag.includes('!checkoutPrice'),
      'StudioLanding Razorpay option uses test-readiness gate'
    );
    assert.ok(
      builderTag.includes('!paymentReadiness.testReady') &&
        builderTag.includes('!checkoutPrice'),
      'WebsiteBuilder Razorpay option uses test-readiness gate'
    );
    const dashboardTag = dashboard.match(/<RazorpayTestCheckout[\s\S]*?\/>/)?.[0] || '';
    assert.ok(
      dashboardTag.includes('!paymentReadiness.testReady') &&
        dashboardTag.includes('!option.priceInr'),
      'DashboardsHub renewal Razorpay option uses test-readiness gate'
    );
    const ownerTag = ownerSuite.match(/<RazorpayTestCheckout[\s\S]*?\/>/)?.[0] || '';
    assert.ok(
      ownerTag.includes('!paymentReadiness.testReady') && ownerTag.includes('!p.priceInr'),
      'OwnerOperationsSuite Razorpay option uses test-readiness gate'
    );
    assert.ok(studioTag.includes('websiteId='), 'StudioLanding Razorpay option passes websiteId');
    assert.ok(builderTag.includes('websiteId='), 'WebsiteBuilder Razorpay option passes websiteId');
    assert.ok(ownerTag.includes('websiteId='), 'OwnerOperationsSuite Razorpay option passes websiteId');
  });

  await it('no customer surface passes an amount into the Test Mode component', () => {
    for (const [name, source] of [
      ['StudioLanding', studio],
      ['WebsiteBuilder', builder],
      ['DashboardsHub', dashboard],
    ] as const) {
      const tags = source.match(/<RazorpayTestCheckout[\s\S]*?\/>/g) || [];
      assert.ok(tags.length > 0, `${name} has no RazorpayTestCheckout JSX tag to inspect`);
      for (const tag of tags) {
        assert.ok(
          !/\b(amountInr|amount|baseAmountInr|gstAmountInr|gstPercent)\s*=/.test(tag),
          `${name} passed a browser amount into RazorpayTestCheckout`
        );
      }
    }
  });

  await it('no new Preview platform checkout surface offers Cashfree', () => {
    const platformSources = [
      ['StudioLanding', studio],
      ['WebsiteBuilder', builder],
      ['DashboardsHub', dashboard],
      ['TemplateMarketplace', marketplace],
      ['PackagePurchaseGuide', packageGuide],
      ['OwnerOperationsSuite', ownerSuite],
      ['content', contentSource],
    ] as const;
    const forbiddenOfferMarkers = [
      'Pay via Cashfree',
      'Purchase via Cashfree',
      'Proceed to Cashfree Checkout',
      'Opening Cashfree',
      'Launching Cashfree',
      'Cashfree checkout is already opening',
      'Razorpay is not used',
      'onClick={handleConfirmPurchase}',
      'onClick={() => handleRenewPackage(',
      'onClick={() => handleBuyPlatformPlan(',
    ];
    for (const [name, source] of platformSources) {
      for (const marker of forbiddenOfferMarkers) {
        assert.ok(!source.includes(marker), `${name} still exposes Cashfree checkout marker: ${marker}`);
      }
    }
    assert.ok(!dashboard.includes('Renew / Upgrade Package'));
    assert.ok(builder.includes("{planTier === 'free_start' ? ("), 'Free-start publishing must remain separate from paid checkout');
    assert.ok(contentSource.includes("checkoutCta: 'Continue to Razorpay Test checkout'"));
    assert.ok(contentSource.includes("checkoutOfficialGateway: 'Preview Test Gateway'"));
  });

  await it('Razorpay Test remains the only Preview platform option under existing gates', () => {
    for (const [name, source] of [
      ['StudioLanding', studio],
      ['WebsiteBuilder', builder],
      ['DashboardsHub', dashboard],
      ['OwnerOperationsSuite', ownerSuite],
    ] as const) {
      assert.ok(source.includes('RazorpayTestCheckout'), `${name} has no Razorpay Test option`);
      assert.ok(
        source.includes('verified server webhook') || source.includes('verify'),
        `${name} does not preserve the server-authoritative entitlement warning`
      );
    }
    assert.ok(packageGuide.includes('Preview platform checkout starts only through Razorpay Test Mode'));
    assert.ok(!packageGuide.includes('Payment is started only through Cashfree'));
    assert.ok(studio.includes('Use Razorpay Test Mode above — the only Preview platform checkout option.'));
    assert.ok(builder.includes('Use Razorpay Test Mode above — the only Preview platform checkout option.'));
  });

  await it('Razorpay platform handlers are wired and CustomerProposalView exposes no legacy Cashfree UI', () => {
    assert.ok(createOrderApi.includes('export async function onRequestPost('));
    assert.ok(
      verifyOrderApi.includes('verifyRazorpayPaymentSignature('),
      'Razorpay verify handler lost its server-side HMAC signature check'
    );
    assert.ok(
      verifyOrderApi.includes("entitlement: 'unchanged'"),
      'Razorpay verify handler must not activate entitlements without a verified webhook'
    );
    assert.ok(
      webhookApi.includes('verifyRazorpayWebhookSignature('),
      'Razorpay webhook lost HMAC signature verification'
    );
    assert.ok(webhookApi.includes('Invalid Razorpay webhook signature.'));
    assert.ok(
      !customerProposal.includes('initiateCashfreeStorefrontCheckout'),
      'Customer proposal must not expose a new Cashfree checkout'
    );
    assert.ok(
      !customerProposal.includes('Pay via Cashfree'),
      'Customer proposal must not display Cashfree payment UI'
    );
  });

  await it('deprecated Razorpay adapter delegates to Preview checkout client', () => {
    assert.ok(deprecatedClient.includes('initiatePlatformCheckout'), 'Exports initiatePlatformCheckout');
    assert.ok(deprecatedClient.includes('prepareRazorpayTestCheckout'), 'Uses prepareRazorpayTestCheckout');
    assert.ok(deprecatedClient.includes('razorpayPreviewClient'), 'Delegates to razorpayPreviewClient');
    assert.ok(deprecatedClient.includes('options.onError?.(err)'), 'Preserves error callback pattern');
    assert.ok(deprecatedClient.includes('throw err;'), 'Preserves error rethrow pattern');
    assert.ok(!deprecatedClient.includes('PAYMENT CHECKOUT DISABLED'), 'No longer a dead stub');
    assert.ok(!deprecatedClient.includes('Online payments are currently unavailable.'), 'No longer blocks checkout');
    assert.ok(!deprecatedClient.includes('initiateCashfreePlatformCheckout'), 'No Cashfree integration');
    assert.ok(!deprecatedClient.includes('checkout.razorpay.com'), 'No direct checkout.js URL reference');
  });

  await it('server create-order supplies test key id and GST percent without secrets', () => {
    assert.ok(createOrderApi.includes('checkoutKeyId,'));
    assert.ok(createOrderApi.includes('gstPercent: effectiveGstPercent'));
    assert.ok(sharedApi.includes('keyId.startsWith(\'rzp_test_\')'));
    assert.ok(!createOrderApi.includes('RAZORPAY_KEY_SECRET,'));
    assert.ok(!createOrderApi.includes('RAZORPAY_WEBHOOK_SECRET,'));
  });

  await it('all runtimes including public/_headers allow official Razorpay Checkout and API origins', () => {
    const publicHeaders = read('public/_headers');
    for (const source of [serverHeaders, edgeHeaders, publicHeaders]) {
      assert.ok(source.includes('https://checkout.razorpay.com'));
      assert.ok(source.includes('https://api.razorpay.com'));
      assert.match(source, /frame-src[^;\r\n]*https:\/\/checkout\.razorpay\.com/);
      assert.match(source, /frame-src[^;\r\n]*https:\/\/api\.razorpay\.com/);
      assert.match(source, /frame-ancestors 'self'/);
    }
    assert.match(publicHeaders, /X-Frame-Options:\s*SAMEORIGIN/);
    assert.match(edgeHeaders, /'X-Frame-Options':\s*'SAMEORIGIN'/);
    assert.match(serverHeaders, /setHeader\('X-Frame-Options',\s*'SAMEORIGIN'\)/);
    const cspLine =
      publicHeaders
        .split(/\r?\n/)
        .find((line) => line.trim().startsWith('Content-Security-Policy:')) || '';
    assert.match(cspLine, /script-src[^;]*https:\/\/checkout\.razorpay\.com/);
    assert.match(cspLine, /connect-src[^;]*https:\/\/checkout\.razorpay\.com/);
    assert.match(cspLine, /connect-src[^;]*https:\/\/api\.razorpay\.com/);
    assert.match(cspLine, /frame-src[^;]*https:\/\/checkout\.razorpay\.com/);
    assert.match(cspLine, /frame-src[^;]*https:\/\/api\.razorpay\.com/);
    assert.ok(edgeHeaders.includes('Preview Razorpay Test'));
  });

  await it('Checkout.js script loader handles load, error without caching failure, timeout, and retry', async () => {
    class MockScriptEl {
      src = '';
      async = false;
      crossOrigin: string | null = null;
      referrerPolicy = '';
      dataset: Record<string, string> = {};
      listeners: Record<string, Array<() => void>> = {};
      removed = false;

      addEventListener(type: string, fn: () => void) {
        (this.listeners[type] ||= []).push(fn);
      }
      removeEventListener(type: string, fn: () => void) {
        this.listeners[type] = (this.listeners[type] || []).filter((cb) => cb !== fn);
      }
      dispatch(type: string) {
        for (const cb of [...(this.listeners[type] || [])]) cb();
      }
      remove() {
        this.removed = true;
        doc.scriptsList = doc.scriptsList.filter((s) => s !== this);
      }
    }

    const doc = {
      scriptsList: [] as MockScriptEl[],
      head: {
        appendChild(el: MockScriptEl) {
          doc.scriptsList.push(el);
          return el;
        },
      },
      createElement(_tag: string) {
        return new MockScriptEl();
      },
      querySelectorAll(_sel: string) {
        return doc.scriptsList;
      },
    };

    // 1. Error rejects cleanly, removes dead tag, and does NOT cache failure.
    const firstAttempt = loadRazorpayCheckoutScript(doc as unknown as Document, { timeoutMs: 200 });
    assert.equal(doc.scriptsList.length, 1);
    const failedEl = doc.scriptsList[0];
    assert.equal(failedEl.src, RAZORPAY_CHECKOUT_SCRIPT_URL);
    failedEl.dispatch('error');
    await assert.rejects(firstAttempt, /Unable to load the official Razorpay Checkout\.js script/);
    assert.equal(failedEl.removed, true);
    assert.equal(doc.scriptsList.length, 0);

    // 2. Timeout rejects cleanly, removes stalled tag, and does NOT cache timeout failure.
    const timeoutAttempt = loadRazorpayCheckoutScript(doc as unknown as Document, { timeoutMs: 15 });
    assert.equal(doc.scriptsList.length, 1);
    const timedOutEl = doc.scriptsList[0];
    await assert.rejects(timeoutAttempt, /Timed out while loading the official Razorpay Checkout\.js script/);
    assert.equal(timedOutEl.removed, true);
    assert.equal(doc.scriptsList.length, 0);

    // 3. Concurrent calls share in-flight load and retry succeeds after prior failures.
    const retryA = loadRazorpayCheckoutScript(doc as unknown as Document, { timeoutMs: 200 });
    const retryB = loadRazorpayCheckoutScript(doc as unknown as Document, { timeoutMs: 200 });
    assert.equal(doc.scriptsList.length, 1, 'concurrent callers share one script load');
    doc.scriptsList[0].dispatch('load');
    await Promise.all([retryA, retryB]);
    assert.equal(doc.scriptsList[0].dataset.vvLoaded, 'true');
  });

  await it('prepareRazorpayTestCheckout ensures Checkout.js loads before constructing Razorpay', async () => {
    MockCheckout.reset();
    const { request } = makeRequest();
    const events: string[] = [];
    const prepared = await prepareRazorpayTestCheckout({
      planCode: 'business-website',
      itemName: 'Business Website Package',
      request,
      loadCheckout: async () => {
        events.push('loaded');
      },
      getCheckout: () => {
        events.push('resolved_ctor');
        return MockCheckout;
      },
    });
    assert.deepEqual(events, ['loaded', 'resolved_ctor']);
    assert.equal(MockCheckout.openCount, 0);
    const pending = prepared.open();
    assert.equal(MockCheckout.openCount, 1);
    MockCheckout.options?.modal?.ondismiss?.();
    await assert.rejects(pending, RazorpayCheckoutDismissedError);
  });

  await it('payment.failed diagnostic captures only 4 allowlisted fields and redacts PII/secrets/IDs', () => {
    // Missing or empty fields fall back safely without throwing.
    assert.deepEqual(extractRazorpayPaymentFailedDiagnostic(undefined), {});
    assert.deepEqual(extractRazorpayPaymentFailedDiagnostic({ error: {} }), {});
    assert.equal(
      formatRazorpayPaymentFailedMessage({}),
      'Razorpay Checkout failed. No payment was confirmed and entitlement remains unchanged.'
    );

    const extracted = extractRazorpayPaymentFailedDiagnostic({
      error: {
        code: 'BAD_REQUEST_ERROR',
        description:
          'Auth failed for buyer.test@example.com phone +91 98765 43210 on order_U8Q794GwsS7Kby pay_ABC123456 card 4111111111111111 cvv=123 Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig',
        step: 'payment_authentication',
        reason: 'login_failed',
        source: 'customer',
        metadata: {
          order_id: 'order_SecretMeta123',
          payment_id: 'pay_SecretMeta456',
          phone: '9876543210',
        },
        secret: 'should_never_appear',
      },
    });

    assert.deepEqual(Object.keys(extracted).sort(), ['code', 'reason', 'source', 'step']);
    assert.equal('description' in extracted, false, 'failure diagnostic must never capture description text');
    assert.equal(extracted.code, 'BAD_REQUEST_ERROR');
    assert.equal(extracted.step, 'payment_authentication');
    assert.equal(extracted.reason, 'login_failed');
    assert.equal(extracted.source, 'customer');

    const rendered = formatRazorpayPaymentFailedMessage(extracted);
    for (const sensitive of [
      'buyer.test@example.com',
      '98765',
      '43210',
      'order_U8Q794GwsS7Kby',
      'pay_ABC123456',
      '4111111111111111',
      'cvv=123',
      'eyJhbGciOiJIUzI1NiJ9',
      'order_SecretMeta123',
      'pay_SecretMeta456',
      'should_never_appear',
    ]) {
      assert.equal(rendered.includes(sensitive), false, `Diagnostic leaked sensitive token: ${sensitive}`);
    }
    assert.ok(rendered.includes('code: BAD_REQUEST_ERROR'));
    assert.ok(rendered.includes('step: payment_authentication'));
    assert.ok(rendered.includes('reason: login_failed'));
    assert.ok(rendered.includes('source: customer'));
    assert.equal(rendered.includes('Auth failed for'), false, 'Rendered diagnostic must never show description text');
    assert.ok(rendered.endsWith('No payment was confirmed and entitlement remains unchanged.'));

    // Values failing the strict field allowlist are dropped, never captured.
    const polluted = extractRazorpayPaymentFailedDiagnostic({
      error: { code: 'BAD REQUEST someone@example.invalid', step: 'payment_authentication' },
    });
    assert.equal('code' in polluted, false);
    assert.equal(polluted.step, 'payment_authentication');
  });

  await it('payment.failed event updates diagnostic callback, surfaces on close, and still allows in-modal retry', async () => {
    MockCheckout.reset();
    const { request, calls } = makeRequest();
    const seen: RazorpayPaymentFailedDiagnostic[] = [];

    const prepared = await prepareRazorpayTestCheckout({
      planCode: 'business-website',
      itemName: 'Business Website Package',
      request,
      loadCheckout: noopLoad,
      getCheckout: mockCheckout(),
      onPaymentFailed: (diagnostic) => seen.push(diagnostic),
    });

    // Case A: payment.failed followed by modal close rejects with RazorpayPaymentFailedError (no verify call).
    const pendingFail = prepared.open();
    MockCheckout.emit('payment.failed', {
      error: {
        code: 'GATEWAY_ERROR',
        description: 'Login failed for user@example.com',
        step: 'payment_initiation',
        reason: 'login_failed',
        source: 'bank',
        metadata: { order_id: 'order_leak_999' },
      },
    });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].code, 'GATEWAY_ERROR');
    assert.equal('description' in seen[0], false, 'failure diagnostic must never capture description text');
    assert.ok(!JSON.stringify(seen[0]).includes('user@example.com'));
    assert.deepEqual(Object.keys(seen[0]).sort(), ['code', 'reason', 'source', 'step']);
    MockCheckout.options?.modal?.ondismiss?.();
    await assert.rejects(
      pendingFail,
      (err: unknown) =>
        err instanceof RazorpayPaymentFailedError &&
        err.message.includes('GATEWAY_ERROR') &&
        err.message.includes('payment_initiation') &&
        !err.message.includes('user@example.com') &&
        !err.message.includes('order_leak_999')
    );
    assert.equal(calls.some((c) => c.url === '/api/razorpay/verify'), false);

    // Case B: payment.failed followed by successful retry in the same modal still completes verification cleanly.
    MockCheckout.reset();
    const preparedRetry = await prepareRazorpayTestCheckout({
      planCode: 'business-website',
      itemName: 'Business Website Package',
      request,
      loadCheckout: noopLoad,
      getCheckout: mockCheckout(),
    });
    const pendingRetry = preparedRetry.open();
    MockCheckout.emit('payment.failed', {
      error: { code: 'BAD_REQUEST_ERROR', step: 'payment_authentication', reason: 'otp_expired', source: 'customer' },
    });
    await MockCheckout.options?.handler({
      razorpay_order_id: 'order_mock_checkout_1',
      razorpay_payment_id: 'pay_mock_retry_1',
      razorpay_signature: 'local_mock_signature',
    });
    const verified = await pendingRetry;
    assert.equal(verified.verified, true);
    assert.equal(verified.entitlement, 'unchanged');

    // Guard against full payload console logging in client/component source.
    assert.ok(!clientSource.includes('console.log'));
    assert.ok(!componentSource.includes('console.log'));
    assert.ok(componentSource.includes('onPaymentFailed'));
    assert.ok(componentSource.includes('formatRazorpayPaymentFailedMessage'));
  });

  await it('blocked package checkout shares one visible Owner-policy disclosure everywhere', () => {
    assert.ok(
      disclosure.includes('Checkout temporarily unavailable — final Owner-approved refund/cancellation policy pending'),
      'Shared blocked label is present'
    );
    assert.ok(
      disclosure.includes(
        'Checkout is temporarily unavailable pending the final Owner-approved refund/cancellation policy.'
      ),
      'Shared blocked notice is present'
    );
    for (const [name, source] of [
      ['StudioLanding', studio],
      ['WebsiteBuilder', builder],
      ['DashboardsHub', dashboard],
      ['OwnerOperationsSuite', ownerSuite],
      ['PackagePurchaseGuide', packageGuide],
    ] as const) {
      assert.ok(source.includes('PACKAGE_CHECKOUT_BLOCKED_NOTICE'), `${name} uses the shared notice`);
      assert.ok(!source.includes('PAYMENT_READINESS.note'), `${name} no longer shows the generic note`);
    }
    assert.ok(studio.includes('disabled={!paymentReadiness.testReady}'));
    assert.ok(builder.includes('!paymentReadiness.testReady'));
    assert.ok(dashboard.includes('!paymentReadiness.testReady'));
    assert.ok(ownerSuite.includes('!paymentReadiness.testReady'));
    assert.ok(packageGuide.includes('disabled={!paymentReadiness.testReady}'));
  });

  await it('server order creators refuse blocked package checkout before contacting a gateway', () => {
    assert.ok(createOrderApi.includes('getPaymentReadiness(context.env)'), 'create-order reads readiness');
    assert.ok(createOrderApi.includes('readyForTestPayments'), 'Test Mode uses readyForTestPayments');
    assert.ok(createOrderApi.includes('checkout_blocked_test_mode'), 'Blocked test mode returns test_mode status');
    assert.ok(createOrderApi.includes('readyForLivePayments'), 'Live Mode uses readyForLivePayments');
  });

  await it('local validation script is registered', () => {
    assert.ok(packageJson.includes('"test:razorpay-checkout"'));
  });

  console.log('--------------------------------------------------------------------');
  console.log(`RESULT: ${passed} PASS / ${failed} FAIL`);
  if (failed > 0) process.exitCode = 1;
}

void main();
