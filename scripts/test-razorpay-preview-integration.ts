// Preview-only Razorpay Test Mode regression suite.
// No network, no real keys, no real payment, no production access.
// All values named TEST/MOCK below are inert local fixtures, never credentials.

import { createHmac } from 'node:crypto';
import type { CloudflareEnv } from '../functions/api/_shared';
import {
  RAZORPAY_PREVIEW_BRANCH,
  RAZORPAY_PREVIEW_HOST,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../functions/api/razorpay/_shared';
import {
  VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  VERIFIED_PREVIEW_SUPABASE_URL,
} from '../shared/previewAuthConfig';
import { onRequestGet as razorpayConfig } from '../functions/api/razorpay/config';
import { onRequestPost as razorpayCreateOrder } from '../functions/api/razorpay/create-order';
import { onRequestPost as razorpayVerify } from '../functions/api/razorpay/verify';
import { onRequestPost as razorpayWebhook } from '../functions/api/webhooks/razorpay';

const TEST_KEY_ID = 'rzp_test_localmockonly000000';
const TEST_KEY_SECRET = 'local_mock_key_secret_not_real';
const TEST_WEBHOOK_SECRET = 'local_mock_webhook_secret_not_real';
const MOCK_SUPABASE_UID = 'user_mock_preview_buyer';
const MOCK_ORDER_ID = 'order_mock_preview_1';
const MOCK_PAYMENT_ID = 'pay_mock_preview_1';
const MOCK_WEBSITE_ID = 'web_mock_preview_site';
const MOCK_OTHER_OWNER_WEBSITE_ID = 'web_mock_other_owner_site';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string): void {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`FAIL: ${message}`);
  }
}

function hmacHex(secret: string, message: string): string {
  return createHmac('sha256', secret).update(message).digest('hex');
}

interface MockStatement {
  bind(...params: unknown[]): MockStatement;
  first(): Promise<any>;
  run(): Promise<any>;
  all(): Promise<any>;
}

interface PaymentRow {
  id: number;
  owner_id: string;
  website_id?: string | null;
  purpose: string;
  plan_code: string;
  status: string;
  razorpay_mode?: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  amount_inr: number;
  notes_json: string;
}

interface EventRow {
  event_id: string;
  event_type: string;
  reference_id: string;
  payload_json: string;
}

class MockD1 {
  payments: PaymentRow[] = [];
  events: EventRow[] = [];
  ledgerUpdates = 0;

  private planRow() {
    return {
      code: 'starter-website',
      name: 'Starter Website',
      monthly_price_inr: 1000,
      yearly_price_inr: 10000,
      setup_fee_inr: 0,
      gst_percent: 18,
    };
  }

  prepare(sql: string): MockStatement {
    const normalized = sql.toLowerCase();
    const self = this;
    let params: unknown[] = [];

    const statement: MockStatement = {
      bind(...next: unknown[]) {
        params = next;
        return statement;
      },
      async first() {
        if (normalized.includes('from subscription_plans')) return self.planRow();
        if (normalized.includes('from platform_payments') && normalized.includes('razorpay_order_id')) {
          return self.payments.find((row) => row.razorpay_order_id === params[0]) || null;
        }
        if (normalized.includes('from payment_webhook_events') && normalized.includes('event_id')) {
          return self.events.find((row) => row.event_id === params[0]) || null;
        }
        if (normalized.includes('from customer_website_publications')) {
          const requested = params.map((value) => String(value));
          const otherOwner = requested.includes(MOCK_OTHER_OWNER_WEBSITE_ID);
          return {
            website_id: otherOwner ? MOCK_OTHER_OWNER_WEBSITE_ID : MOCK_WEBSITE_ID,
            owner_id: otherOwner ? 'user_mock_different_owner' : MOCK_SUPABASE_UID,
            public_slug: otherOwner ? 'other-owner-site' : 'mock-preview-site',
            business_name: otherOwner ? 'Other Owner Site' : 'Mock Preview Site',
            website_json: '{}',
            status: 'unpublished',
          };
        }
        if (normalized.includes('from vv_users')) {
          return {
            id: MOCK_SUPABASE_UID,
            auth_subject: MOCK_SUPABASE_UID,
            email: 'mock.buyer@example.invalid',
            full_name: 'Mock Preview Buyer',
            role: 'customer',
            status: 'active',
          };
        }
        if (normalized.includes('from platform_tax_settings')) {
          return {
            id: 1,
            registration_status: 'REGISTERED',
            tax_rate_percent: 18,
            gstin: 'MOCK_GSTIN',
            updated_by: 'mock',
            updated_at: '2026-01-01T00:00:00.000Z',
          };
        }
        return null;
      },
      async run() {
        if (normalized.startsWith('insert into platform_payments')) {
          // Column order: website_id, owner_id, purpose, plan_code, plan_name,
          // billing_cycle, base, setup, gst, amount, currency, mode, order,
          // signature_verified, status, subscription, notes.
          self.payments.push({
            id: self.payments.length + 1,
            owner_id: String(params[1]),
            website_id: params[0] ? String(params[0]) : null,
            purpose: String(params[2]),
            plan_code: String(params[3]),
            status: 'created',
            razorpay_mode: String(params[10] || 'test'),
            razorpay_order_id: String(params[11]),
            razorpay_payment_id: null,
            amount_inr: Number(params[9]),
            notes_json: String(params[12]),
          });
          return { meta: { changes: 1 } };
        }
        if (normalized.startsWith('insert or ignore into payment_webhook_events')) {
          const eventId = String(params[0]);
          if (self.events.some((row) => row.event_id === eventId)) {
            return { meta: { changes: 0 } };
          }
          self.events.push({
            event_id: eventId,
            event_type: String(params[1]),
            reference_id: String(params[2]),
            payload_json: String(params[3]),
          });
          return { meta: { changes: 1 } };
        }
        if (normalized.includes('set razorpay_payment_id') && normalized.includes("status = 'paid'")) {
          const row = self.payments.find((item) => item.razorpay_order_id === params[1]);
          if (row && row.status !== 'paid') {
            row.status = 'paid';
            row.razorpay_payment_id = String(params[0]);
            self.ledgerUpdates += 1;
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        }
        if (normalized.includes("set status = 'failed'")) {
          const row = self.payments.find((item) => item.razorpay_order_id === params[0]);
          if (row && row.status === 'created') {
            row.status = 'failed';
            self.ledgerUpdates += 1;
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        }
        if (normalized.includes("set status = 'refunded'")) {
          const row = self.payments.find((item) => item.razorpay_order_id === params[0]);
          if (row && row.status === 'paid') {
            row.status = 'refunded';
            self.ledgerUpdates += 1;
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        }
        if (normalized.startsWith('update vv_users')) return { meta: { changes: 1 } };
        return { meta: { changes: 1 } };
      },
      async all() {
        return { results: [] };
      },
    };

    return statement;
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

interface FetchCall {
  url: string;
  init: RequestInit;
  body: Record<string, unknown>;
}

let originalFetch: typeof fetch;
let razorpayFetchCalls: FetchCall[] = [];

function installFetchMock(): void {
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : (input as Request).url;

    if (url.includes('/auth/v1/user')) {
      const rawHeaders = (init as RequestInit | undefined)?.headers as
        | Record<string, string>
        | undefined;
      const authHeader = rawHeaders
        ? String(rawHeaders.Authorization || rawHeaders.authorization || '')
        : '';
      if (authHeader.includes('tok_invalid')) {
        return new Response(JSON.stringify({ error: 'Invalid token' }), { status: 401 });
      }
      return jsonResponse({
        id: MOCK_SUPABASE_UID,
        email: 'mock.buyer@example.invalid',
        email_confirmed_at: '2026-01-01T00:00:00.000Z',
        user_metadata: { full_name: 'Mock Preview Buyer' },
      });
    }
    if (url.includes('/rest/v1/profiles')) {
      return jsonResponse([
        { id: MOCK_SUPABASE_UID, role: 'customer', full_name: 'Mock Preview Buyer' },
      ]);
    }
    if (url === 'https://api.razorpay.com/v1/orders') {
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      razorpayFetchCalls.push({ url, init: init || {}, body });
      return jsonResponse({
        id: MOCK_ORDER_ID,
        amount: body.amount,
        currency: body.currency,
        receipt: body.receipt,
        status: 'created',
      });
    }
    throw new Error(`Unexpected fetch in Razorpay Preview test: ${url}`);
  }) as typeof fetch;
}

function restoreFetch(): void {
  globalThis.fetch = originalFetch;
}

function previewEnv(db: MockD1, overrides: Record<string, unknown> = {}): CloudflareEnv {
  return {
    DB: db as any,
    RAZORPAY_KEY_ID: TEST_KEY_ID,
    RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    VITE_SUPABASE_URL: VERIFIED_PREVIEW_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
    CF_PAGES_BRANCH: RAZORPAY_PREVIEW_BRANCH,
    ...overrides,
  } as CloudflareEnv;
}

function previewRequest(
  path: string,
  method = 'GET',
  body?: unknown,
  headers: Record<string, string> = {}
): Request {
  const requestHeaders = new Headers(headers);
  if (body !== undefined) requestHeaders.set('content-type', 'application/json');
  return new Request(`https://${RAZORPAY_PREVIEW_HOST}${path}`, {
    method,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function productionRequest(path: string, method = 'GET', body?: unknown): Request {
  return new Request(`https://vijay-visuals-site.pages.dev${path}`, {
    method,
    headers: body !== undefined ? { 'content-type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function context(request: Request, env: CloudflareEnv): any {
  return {
    request,
    env,
    params: {},
    next: async () => new Response(null, { status: 204 }),
  };
}

function webhookBody(eventId = MOCK_PAYMENT_ID, eventType = 'payment.captured'): string {
  return JSON.stringify({
    event: eventType,
    payload: {
      payment: {
        entity: {
          id: MOCK_PAYMENT_ID,
          order_id: MOCK_ORDER_ID,
          amount: 118000,
          currency: 'INR',
          status: 'captured',
        },
      },
    },
    event_id: eventId,
  });
}

async function webhookRequest(db: MockD1, eventId = 'evt_mock_1', eventType = 'payment.captured') {
  const env = previewEnv(db);
  const raw = webhookBody(eventId, eventType);
  const signature = hmacHex(TEST_WEBHOOK_SECRET, raw);
  return {
    env,
    response: await razorpayWebhook(
      context(
        new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/webhooks/razorpay`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': signature,
            'x-razorpay-event-id': eventId,
          },
          body: raw,
        }),
        env
      )
    ),
  };
}

async function main(): Promise<void> {
  installFetchMock();
  try {
    // 1. Preview config: Test Mode prefix only, no key or secret exposure.
    const configDb = new MockD1();
    const configResponse = await razorpayConfig(
      context(previewRequest('/api/razorpay/config'), previewEnv(configDb))
    );
    const configBody = (await configResponse.json()) as Record<string, unknown>;
    assert(configResponse.status === 200, 'Preview Razorpay config endpoint returns HTTP 200');
    assert(configBody.keyIdPrefix === 'rzp_test_', 'Config exposes only the rzp_test_ prefix');
    assert(configBody.available === true, 'Config reports Test Mode available in Preview');
    assert(!JSON.stringify(configBody).includes(TEST_KEY_ID), 'Config body does not contain full key ID');
    assert(!JSON.stringify(configBody).includes(TEST_KEY_SECRET), 'Config body does not contain key secret');
    assert(!JSON.stringify(configBody).includes(TEST_WEBHOOK_SECRET), 'Config body does not contain webhook secret');

    // 2. Production blocking with identical secrets.
    const prodConfig = await razorpayConfig(
      context(productionRequest('/api/razorpay/config'), previewEnv(new MockD1()))
    );
    assert(prodConfig.status === 410, 'Production config request is blocked with HTTP 410');

    // 3. Live keys are blocked in Preview.
    const liveConfig = await razorpayConfig(
      context(
        previewRequest('/api/razorpay/config'),
        previewEnv(new MockD1(), { RAZORPAY_KEY_ID: 'rzp_live_mockonly' })
      )
    );
    const liveBody = (await liveConfig.json()) as Record<string, unknown>;
    assert(liveConfig.status === 403, 'Live key prefix is blocked with HTTP 403');
    assert(liveBody.mode === 'live_locked', 'Live key reports live_locked mode');

    // 4. Payment signature verification helpers.
    const signEnv = previewEnv(new MockD1());
    const validPaymentSignature = hmacHex(TEST_KEY_SECRET, 'order_mock|payment_mock');
    assert(
      await verifyRazorpayPaymentSignature(signEnv, 'order_mock', 'payment_mock', validPaymentSignature),
      'Valid payment signature verifies'
    );
    assert(
      !(await verifyRazorpayPaymentSignature(signEnv, 'order_mock', 'payment_mock', '00'.repeat(32))),
      'Tampered payment signature is rejected'
    );
    assert(
      !(await verifyRazorpayPaymentSignature(signEnv, 'order_mock', 'payment_mock', '')),
      'Missing payment signature is rejected'
    );

    // 5. Webhook signature helper.
    const rawForSignature = webhookBody('evt_signature_mock');
    const validWebhookSignature = hmacHex(TEST_WEBHOOK_SECRET, rawForSignature);
    assert(
      await verifyRazorpayWebhookSignature(signEnv, rawForSignature, validWebhookSignature),
      'Valid webhook signature verifies'
    );
    assert(
      !(await verifyRazorpayWebhookSignature(signEnv, rawForSignature, '11'.repeat(32))),
      'Tampered webhook signature is rejected'
    );

    // 5b. Test Mode checkout works WITHOUT Owner-approved refund policy.
    // Test Mode is sandbox-only and never moves real money; refund policy
    // approval is required only for Live Mode.
    razorpayFetchCalls = [];
    const unblockedDb = new MockD1();
    const unblockedRazorpay = await razorpayCreateOrder(
      context(
        previewRequest(
          '/api/razorpay/create-order',
          'POST',
          { planCode: 'starter-website', billingCycle: 'monthly', websiteId: MOCK_WEBSITE_ID },
          { Authorization: 'Bearer local_mock_session' }
        ),
        previewEnv(unblockedDb)
      )
    );
    const unblockedRazorpayBody = (await unblockedRazorpay.json()) as Record<string, any>;
    assert(
      unblockedRazorpay.status === 201,
      'Test Mode checkout succeeds without refund policy approval (HTTP 201)'
    );
    assert(
      unblockedRazorpayBody.status === 'created',
      'Test Mode order creation returns created status'
    );
    assert(razorpayFetchCalls.length === 1, 'Test Mode checkout makes exactly one Razorpay API call');
    assert(unblockedDb.payments.length === 1, 'Test Mode order creates ledger row');

    // 5c. Missing test keys block checkout even without refund policy requirement.
    const noKeyDb = new MockD1();
    const noKeyEnv = previewEnv(noKeyDb, { RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '' });
    const noKeyResponse = await razorpayCreateOrder(
      context(
        previewRequest(
          '/api/razorpay/create-order',
          'POST',
          { planCode: 'starter-website', billingCycle: 'monthly', websiteId: MOCK_WEBSITE_ID },
          { Authorization: 'Bearer local_mock_session' }
        ),
        noKeyEnv
      )
    );
    const noKeyBody = (await noKeyResponse.json()) as Record<string, any>;
    assert(
      noKeyResponse.status === 503,
      'Missing test keys blocks checkout with HTTP 503 (setup_required)'
    );
    assert(
      noKeyBody.status === 'setup_required',
      'Missing test keys returns setup_required status'
    );
    assert(noKeyDb.payments.length === 0, 'Blocked test-mode checkout writes no ledger row');

    // 6. Server-side order creation and D1 ledger insert.
    razorpayFetchCalls = [];
    const orderDb = new MockD1();
    const orderResponse = await razorpayCreateOrder(
      context(
        previewRequest(
          '/api/razorpay/create-order',
          'POST',
          {
            planCode: 'starter-website',
            billingCycle: 'monthly',
            websiteId: MOCK_WEBSITE_ID,
          },
          { Authorization: 'Bearer local_mock_session' }
        ),
        // Local mock override only; no real Owner approval is asserted.
        previewEnv(orderDb, { PAYMENT_REFUND_POLICY_APPROVED: 'true' })
      )
    );
    const orderBody = (await orderResponse.json()) as Record<string, any>;
    assert(orderResponse.status === 201, 'Preview Razorpay order creation returns HTTP 201');
    assert(orderBody.order?.id === MOCK_ORDER_ID, 'Created order id is returned');
    assert(orderBody.amountInr === 1180, 'Server-authoritative amount includes 18% GST');
    assert(razorpayFetchCalls.length === 1, 'Exactly one Razorpay API call was made');
    assert(razorpayFetchCalls[0]?.body?.amount === 118000, 'Razorpay amount is sent in paise');
    const providerHeaders = new Headers(razorpayFetchCalls[0]?.init?.headers || {});
    assert(
      (providerHeaders.get('Authorization') || '').startsWith('Basic '),
      'Razorpay API call uses server-side Basic authorization'
    );
    assert(orderDb.payments.length === 1, 'Order is recorded in platform_payments');
    assert(orderDb.payments[0]?.status === 'created', 'New order ledger status is created');
    assert(
      orderDb.payments[0]?.website_id === MOCK_WEBSITE_ID,
      'Order stores the server-verified website binding'
    );
    assert(!JSON.stringify(orderBody).includes(TEST_KEY_SECRET), 'Order response does not expose key secret');

    // 6a. A website package without a websiteId is rejected before any provider
    // call or ledger write.
    const missingWebsiteCallsBefore = razorpayFetchCalls.length;
    const missingWebsiteDb = new MockD1();
    const missingWebsite = await razorpayCreateOrder(
      context(
        previewRequest(
          '/api/razorpay/create-order',
          'POST',
          { planCode: 'starter-website', billingCycle: 'monthly' },
          { Authorization: 'Bearer local_mock_session' }
        ),
        previewEnv(missingWebsiteDb, { PAYMENT_REFUND_POLICY_APPROVED: 'true' })
      )
    );
    assert(missingWebsite.status === 400, 'Website package without websiteId returns HTTP 400');
    assert(
      razorpayFetchCalls.length === missingWebsiteCallsBefore,
      'Rejected website package makes no Razorpay API call'
    );
    assert(missingWebsiteDb.payments.length === 0, 'Rejected website package writes no ledger row');

    // 6b. A website owned by someone else is rejected server-side; the browser
    // cannot assert tenant ownership.
    const otherOwnerCallsBefore = razorpayFetchCalls.length;
    const otherOwnerDb = new MockD1();
    const otherOwner = await razorpayCreateOrder(
      context(
        previewRequest(
          '/api/razorpay/create-order',
          'POST',
          {
            planCode: 'starter-website',
            billingCycle: 'monthly',
            websiteId: MOCK_OTHER_OWNER_WEBSITE_ID,
          },
          { Authorization: 'Bearer local_mock_session' }
        ),
        previewEnv(otherOwnerDb, { PAYMENT_REFUND_POLICY_APPROVED: 'true' })
      )
    );
    assert(otherOwner.status === 403, 'Non-owned website package order returns HTTP 403');
    assert(
      razorpayFetchCalls.length === otherOwnerCallsBefore,
      'Non-owned website package makes no Razorpay API call'
    );
    assert(otherOwnerDb.payments.length === 0, 'Non-owned website package writes no ledger row');

    // 7. Verify endpoint validates signature but never marks PAID.
    const verifyDb = new MockD1();
    verifyDb.payments.push({
      id: 1,
      owner_id: MOCK_SUPABASE_UID,
      purpose: 'platform_subscription',
      plan_code: 'starter-website',
      status: 'created',
      razorpay_order_id: MOCK_ORDER_ID,
      razorpay_payment_id: null,
      amount_inr: 1180,
      notes_json: '{}',
    });
    const verifyResponse = await razorpayVerify(
      context(
        previewRequest(
          '/api/razorpay/verify',
          'POST',
          {
            razorpay_order_id: MOCK_ORDER_ID,
            razorpay_payment_id: MOCK_PAYMENT_ID,
            razorpay_signature: hmacHex(TEST_KEY_SECRET, `${MOCK_ORDER_ID}|${MOCK_PAYMENT_ID}`),
          },
          { Authorization: 'Bearer local_mock_session' }
        ),
        previewEnv(verifyDb)
      )
    );
    const verifyBody = (await verifyResponse.json()) as Record<string, unknown>;
    assert(verifyResponse.status === 200, 'Valid client signature verification returns HTTP 200');
    assert(verifyBody.verified === true, 'Valid client signature is reported as verified');
    assert(verifyBody.entitlement === 'unchanged', 'Verify endpoint does not activate entitlement');
    assert(verifyDb.payments[0]?.status === 'created', 'Verify endpoint does not mark order PAID');

    // 8. Signed webhook applies entitlement once.
    const webhookDb = new MockD1();
    webhookDb.payments.push({
      id: 1,
      owner_id: MOCK_SUPABASE_UID,
      purpose: 'platform_subscription',
      plan_code: 'starter-website',
      status: 'created',
      razorpay_order_id: MOCK_ORDER_ID,
      razorpay_payment_id: null,
      amount_inr: 1180,
      notes_json: '{}',
    });
    const firstWebhook = await webhookRequest(webhookDb, 'evt_mock_1');
    const firstWebhookBody = (await firstWebhook.response.json()) as Record<string, unknown>;
    assert(firstWebhook.response.status === 200, 'Valid signed webhook returns HTTP 200');
    assert(firstWebhookBody.duplicate === false, 'First webhook is not a duplicate');
    assert(firstWebhookBody.entitlementApplied === true, 'First webhook applies entitlement');
    assert(webhookDb.payments[0]?.status === 'paid', 'Signed webhook marks order PAID');
    assert(webhookDb.payments[0]?.razorpay_payment_id === MOCK_PAYMENT_ID, 'Payment id is recorded on ledger');
    assert(webhookDb.events.length === 1, 'Webhook event is recorded for idempotency');

    // 9. Duplicate event id is ignored.
    const duplicateEvent = await webhookRequest(webhookDb, 'evt_mock_1');
    const duplicateEventBody = (await duplicateEvent.response.json()) as Record<string, unknown>;
    assert(duplicateEventBody.duplicate === true, 'Duplicate event id is detected');
    assert(webhookDb.events.length === 1, 'Duplicate event does not add another event row');
    assert(webhookDb.ledgerUpdates === 1, 'Duplicate event does not apply a second entitlement');

    // 10. Same payment with a new event id cannot entitle twice.
    const duplicatePayment = await webhookRequest(webhookDb, 'evt_mock_2');
    const duplicatePaymentBody = (await duplicatePayment.response.json()) as Record<string, unknown>;
    assert(duplicatePaymentBody.duplicate === true, 'Duplicate payment identity is detected');
    assert(webhookDb.events.length === 1, 'Duplicate payment does not add another event row');
    assert(webhookDb.ledgerUpdates === 1, 'Duplicate payment does not apply a second entitlement');

    // 10b. order.paid may identify the order only in payload.order.entity.
    const fallbackDb = new MockD1();
    fallbackDb.payments.push({
      id: 1,
      owner_id: MOCK_SUPABASE_UID,
      purpose: 'platform_subscription',
      plan_code: 'starter-website',
      status: 'created',
      razorpay_order_id: MOCK_ORDER_ID,
      razorpay_payment_id: null,
      amount_inr: 1180,
      notes_json: '{}',
    });
    const fallbackRaw = JSON.stringify({
      event: 'order.paid',
      payload: {
        order: { entity: { id: MOCK_ORDER_ID, amount: 118000, currency: 'INR' } },
        payment: { entity: { id: MOCK_PAYMENT_ID, amount: 118000, currency: 'INR', status: 'captured' } },
      },
    });
    const fallbackEnv = previewEnv(fallbackDb);
    const fallbackResponse = await razorpayWebhook(
      context(
        new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/webhooks/razorpay`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': hmacHex(TEST_WEBHOOK_SECRET, fallbackRaw),
            'x-razorpay-event-id': 'evt_mock_order_paid',
          },
          body: fallbackRaw,
        }),
        fallbackEnv
      )
    );
    const fallbackBody = (await fallbackResponse.json()) as Record<string, unknown>;
    assert(fallbackBody.entitlementApplied === true, 'order.paid resolves order id from order entity');
    assert(fallbackDb.payments[0]?.status === 'paid', 'order entity fallback marks the correct ledger PAID');

    // 11. Invalid webhook signature fails closed.
    const badSigDb = new MockD1();
    const badSigEnv = previewEnv(badSigDb);
    const badSigResponse = await razorpayWebhook(
      context(
        new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/webhooks/razorpay`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': '22'.repeat(32),
            'x-razorpay-event-id': 'evt_mock_bad',
          },
          body: webhookBody('evt_mock_bad'),
        }),
        badSigEnv
      )
    );
    assert(badSigResponse.status === 401, 'Invalid webhook signature returns HTTP 401');
    assert(badSigDb.events.length === 0, 'Invalid webhook does not write an event row');

    // 12. Production blocks webhook and order creation even with Preview secrets present.
    const prodDb = new MockD1();
    const prodWebhookEnv = previewEnv(prodDb);
    const prodWebhook = await razorpayWebhook(
      context(
        new Request('https://vijay-visuals-site.pages.dev/api/webhooks/razorpay', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': hmacHex(
              TEST_WEBHOOK_SECRET,
              webhookBody('evt_mock_prod')
            ),
            'x-razorpay-event-id': 'evt_mock_prod',
          },
          body: webhookBody('evt_mock_prod'),
        }),
        prodWebhookEnv
      )
    );
    assert(prodWebhook.status === 410, 'Production webhook request is blocked with HTTP 410');
    assert(prodDb.events.length === 0, 'Production webhook performs no database write');

    const fetchCountBeforeProdOrder = razorpayFetchCalls.length;
    const prodOrder = await razorpayCreateOrder(
      context(
        new Request('https://vijay-visuals-site.pages.dev/api/razorpay/create-order', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            Authorization: 'Bearer local_mock_session',
          },
          body: JSON.stringify({ planCode: 'starter-website' }),
        }),
        previewEnv(new MockD1())
      )
    );
    assert(prodOrder.status === 410, 'Production order creation is blocked with HTTP 410');
    assert(
      razorpayFetchCalls.length === fetchCountBeforeProdOrder,
      'Production order creation makes no Razorpay API call'
    );

    // 13. Missing Bearer token is rejected with HTTP 401 (authentication required).
    const noTokenCallsBefore = razorpayFetchCalls.length;
    const noTokenDb = new MockD1();
    const noTokenResponse = await razorpayCreateOrder(
      context(
        previewRequest(
          '/api/razorpay/create-order',
          'POST',
          { planCode: 'starter-website', billingCycle: 'monthly', websiteId: MOCK_WEBSITE_ID }
          // No Authorization header — no Bearer token
        ),
        previewEnv(noTokenDb, { PAYMENT_REFUND_POLICY_APPROVED: 'true' })
      )
    );
    assert(noTokenResponse.status === 401, 'Missing Bearer token returns HTTP 401');
    const noTokenBody = (await noTokenResponse.json()) as Record<string, any>;
    assert(
      noTokenBody.error && String(noTokenBody.error).includes('Authentication required'),
      'Missing token reports authentication required'
    );
    assert(noTokenDb.payments.length === 0, 'Missing token writes no ledger row');
    assert(
      razorpayFetchCalls.length === noTokenCallsBefore,
      'Missing token makes no Razorpay API call'
    );

    // 14. Invalid/expired Bearer token is rejected with HTTP 401.
    // The fetch mock validates the token: 'tok_invalid' fails Supabase /auth/v1/user.
    const invalidTokenCallsBefore = razorpayFetchCalls.length;
    const invalidTokenDb = new MockD1();
    const invalidTokenResponse = await razorpayCreateOrder(
      context(
        previewRequest(
          '/api/razorpay/create-order',
          'POST',
          { planCode: 'starter-website', billingCycle: 'monthly', websiteId: MOCK_WEBSITE_ID },
          { Authorization: 'Bearer tok_invalid' }
        ),
        previewEnv(invalidTokenDb, { PAYMENT_REFUND_POLICY_APPROVED: 'true' })
      )
    );
    assert(invalidTokenResponse.status === 401, 'Invalid Bearer token returns HTTP 401');
    const invalidTokenBody = (await invalidTokenResponse.json()) as Record<string, any>;
    assert(
      invalidTokenBody.error && String(invalidTokenBody.error).includes('Invalid or expired'),
      'Invalid token reports session invalid or expired'
    );
    assert(invalidTokenDb.payments.length === 0, 'Invalid token writes no ledger row');
    assert(
      razorpayFetchCalls.length === invalidTokenCallsBefore,
      'Invalid token makes no Razorpay API call'
    );

    // 15. Production Live webhook rejects a test-mode ledger row before any PAID/entitlement update.
    const liveLeakDb = new MockD1();
    liveLeakDb.payments.push({
      id: 99,
      owner_id: MOCK_SUPABASE_UID,
      website_id: MOCK_WEBSITE_ID,
      purpose: 'website_purchase',
      plan_code: 'starter-website',
      status: 'created',
      razorpay_mode: 'test',
      razorpay_order_id: 'order_mock_test_leak_1',
      razorpay_payment_id: null,
      amount_inr: 1180,
      notes_json: '{}',
    });
    const leakPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_mock_test_leak_1',
            order_id: 'order_mock_test_leak_1',
            amount: 118000,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const leakSig = hmacHex(TEST_WEBHOOK_SECRET, leakPayload);
    const liveLeakRes = await razorpayWebhook(
      context(
        new Request('https://vijay-visuals-site.pages.dev/api/webhooks/razorpay', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': leakSig,
            'x-razorpay-event-id': 'evt_mock_test_leak_1',
          },
          body: leakPayload,
        }),
        {
          DB: liveLeakDb,
          CF_PAGES_BRANCH: 'master',
          RAZORPAY_KEY_ID: 'rzp_live_localmockonly000000',
          RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
          RAZORPAY_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
          PAYMENT_REFUND_POLICY_APPROVED: 'true',
          RAZORPAY_TEST_MODE_VERIFIED: 'true',
          RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
        }
      )
    );
    assert(liveLeakRes.status === 409, 'Live webhook rejects test-mode ledger row with HTTP 409');
    const liveLeakBody = (await liveLeakRes.json()) as Record<string, any>;
    assert(
      liveLeakBody.reason === 'mode_mismatch_test_ledger_in_live',
      'Rejection reason identifies test-ledger-in-live mismatch'
    );
    assert(liveLeakBody.entitlementApplied === false, 'No entitlement granted for mismatched test ledger');
    assert(liveLeakDb.ledgerUpdates === 0, 'Test ledger row remains unpaid when rejected in Live mode');
  } finally {
    restoreFetch();
  }

  console.log(`RESULT: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

void main();
