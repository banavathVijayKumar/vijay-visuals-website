import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as razorpayCreateOrder } from '../functions/api/razorpay/create-order';
import { envValue } from '../functions/api/razorpay/_shared';
import { getPaymentReadiness } from '../functions/api/payments/_readiness';
import type { CloudflareEnv } from '../functions/api/_shared';

const PREVIEW_HOST = 'preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
const PREVIEW_BRANCH = 'preview/vijay-visuals-p0-safe-2026-11-26';
const TEST_KEY_ID = 'rzp_test_localmockonly1234';
const TEST_KEY_SECRET = 'rzp_test_secret_localmockonly5678';
const TEST_WEBHOOK_SECRET = 'whsec_localmockonly9999';

const CUSTOMER_UID = 'aebbf638-5a1b-44f8-99d4-849a8cf85ef8';
const DELIVERY_UID = 'delivery-uid-mock-1';
const SUSPENDED_UID = 'suspended-uid-mock-1';
const OTHER_OWNER_SITE_ID = 'site-other-owner-999';

interface MockPaymentRow {
  plan_code: string;
  owner_id: string;
  amount_inr: number;
  gst_amount_inr: number;
  razorpay_order_id: string;
}

class MockD1 {
  payments: MockPaymentRow[] = [];

  prepare(query: string) {
    const normalized = query.replace(/\s+/g, ' ').trim().toLowerCase();
    const self = this;
    let params: unknown[] = [];

    const statement = {
      bind(...args: unknown[]) {
        params = args;
        return statement;
      },
      async first<T = any>(): Promise<T | null> {
        if (normalized.includes('from platform_owner')) return null;
        if (normalized.includes('from vv_users')) {
          const subject = String(params[0] || '');
          if (subject === SUSPENDED_UID) {
            return {
              id: SUSPENDED_UID,
              auth_subject: SUSPENDED_UID,
              role: 'customer',
              status: 'suspended',
              full_name: 'Suspended User',
            } as unknown as T;
          }
          if (subject === DELIVERY_UID) {
            return {
              id: DELIVERY_UID,
              auth_subject: DELIVERY_UID,
              role: 'customer',
              status: 'active',
              full_name: 'Delivery Partner User',
            } as unknown as T;
          }
          return {
            id: CUSTOMER_UID,
            auth_subject: CUSTOMER_UID,
            role: 'customer',
            status: 'active',
            full_name: 'Preview Test Customer',
          } as unknown as T;
        }
        if (normalized.includes('from platform_tax_settings')) {
          return {
            id: 1,
            registration_status: 'NOT_REGISTERED',
            tax_rate_percent: 0,
            gstin: null,
            updated_by: 'owner',
            updated_at: '2026-12-07T00:00:00.000Z',
          } as unknown as T;
        }
        if (normalized.includes('from customer_website_publications')) {
          return {
            website_id: OTHER_OWNER_SITE_ID,
            owner_id: 'someone-else-uid',
            public_slug: 'other-store',
            business_name: 'Other Store',
            website_json: '{}',
            status: 'published',
          } as unknown as T;
        }
        if (normalized.includes('from tenant_memberships')) {
          return null;
        }
        if (normalized.includes('from platform_proposals')) {
          return {
            id: 42,
            proposal_number: 'PROP-0042',
            owner_id: 'someone-else-uid',
            customer_email: 'other@example.invalid',
            status: 'accepted_locked',
            delivery_status: 'approved',
            grand_total_inr: 8999,
            development_fee_inr: 8999,
            gst_inr: 0,
          } as unknown as T;
        }
        return null;
      },
      async run() {
        if (normalized.startsWith('insert into platform_payments')) {
          self.payments.push({
            plan_code: String(params[3]),
            owner_id: String(params[1]),
            amount_inr: Number(params[9]),
            gst_amount_inr: Number(params[8]),
            razorpay_order_id: String(params[11]),
          });
        }
        return { meta: { changes: 1 } };
      },
      async all() {
        return { results: [] };
      },
    };
    return statement;
  }
}

function makeEnv(db: MockD1, overrides: Record<string, unknown> = {}): CloudflareEnv {
  return {
    DB: db as any,
    RAZORPAY_KEY_ID: TEST_KEY_ID,
    RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    VITE_SUPABASE_URL: 'https://mock-preview-supabase.invalid',
    VITE_SUPABASE_ANON_KEY: 'mock_anon_key',
    CF_PAGES_BRANCH: PREVIEW_BRANCH,
    ...overrides,
  } as CloudflareEnv;
}

function makeReq(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`https://${PREVIEW_HOST}/api/razorpay/create-order`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function ctx(request: Request, env: CloudflareEnv): any {
  return { request, env, params: {}, next: async () => new Response(null, { status: 204 }) };
}

let razorpayMode: 'ok' | 'upstream_401' = 'ok';
let razorpayAuthHeaders: string[] = [];
let razorpayBodies: Record<string, unknown>[] = [];
const originalFetch = globalThis.fetch;

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const reqHeaders = new Headers(init?.headers || {});

  if (url.includes('/auth/v1/user')) {
    const auth = reqHeaders.get('Authorization') || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (token === 'token_customer') {
      return new Response(
        JSON.stringify({
          id: CUSTOMER_UID,
          email: 'preview.customer@example.invalid',
          email_confirmed_at: '2026-12-01T00:00:00.000Z',
          user_metadata: { full_name: 'Preview Test Customer' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (token === 'token_unverified') {
      return new Response(
        JSON.stringify({
          id: CUSTOMER_UID,
          email: 'preview.customer@example.invalid',
          email_confirmed_at: null,
          user_metadata: { full_name: 'Unverified Customer' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (token === 'token_delivery') {
      return new Response(
        JSON.stringify({
          id: DELIVERY_UID,
          email: 'rider@example.invalid',
          email_confirmed_at: '2026-12-01T00:00:00.000Z',
          user_metadata: { full_name: 'Delivery Partner' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (token === 'token_suspended') {
      return new Response(
        JSON.stringify({
          id: SUSPENDED_UID,
          email: 'suspended@example.invalid',
          email_confirmed_at: '2026-12-01T00:00:00.000Z',
          user_metadata: { full_name: 'Suspended User' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ error: 'invalid_jwt' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }

  if (url.includes('/rest/v1/profiles')) {
    const isDelivery = url.includes(DELIVERY_UID);
    return new Response(
      JSON.stringify([
        {
          id: isDelivery ? DELIVERY_UID : CUSTOMER_UID,
          role: isDelivery ? 'delivery_partner' : 'customer',
          full_name: isDelivery ? 'Delivery Partner' : 'Preview Test Customer',
        },
      ]),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }

  if (url === 'https://api.razorpay.com/v1/orders') {
    razorpayAuthHeaders.push(reqHeaders.get('Authorization') || '');
    const parsedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    razorpayBodies.push(parsedBody);
    if (razorpayMode === 'upstream_401') {
      return new Response(
        JSON.stringify({
          error: {
            code: 'BAD_REQUEST_ERROR',
            description: `Authentication failed for key ${TEST_KEY_ID}`,
          },
        }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        id: 'order_cine_mock_001',
        amount: parsedBody.amount,
        currency: parsedBody.currency,
        receipt: parsedBody.receipt,
        status: 'created',
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }

  throw new Error(`Unexpected fetch URL in CineBharat test: ${url}`);
}) as typeof fetch;

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

try {
  // 1. Authenticated customer CineBharat checkout -> ₹8,999, GST 0%, Test Mode.
  await check('authenticated email-verified customer creates CineBharat ₹8,999 0% GST Test order', async () => {
    razorpayMode = 'ok';
    razorpayAuthHeaders = [];
    razorpayBodies = [];
    const db = new MockD1();
    const res = await razorpayCreateOrder(
      ctx(
        makeReq(
          { planCode: 'portal-cinebharat-premium', billingCycle: 'monthly', purpose: 'website_purchase' },
          { Authorization: 'Bearer token_customer' }
        ),
        makeEnv(db)
      )
    );
    const body = (await res.json()) as Record<string, any>;
    assert.equal(res.status, 201);
    assert.equal(body.mode, 'test');
    assert.equal(body.amountInr, 8999);
    assert.equal(body.invoiceBreakdown?.gstPercent, 0);
    assert.equal(body.invoiceBreakdown?.gstAmountInr, 0);
    assert.equal(body.invoiceBreakdown?.billingCycle, 'one_time');
    assert.equal(razorpayBodies.length, 1);
    assert.equal(razorpayBodies[0]?.amount, 899900);
    assert.equal(db.payments.length, 1);
    assert.equal(db.payments[0]?.plan_code, 'portal-cinebharat-premium');
    assert.equal(db.payments[0]?.amount_inr, 8999);
  });

  // 2. Unauthenticated customer -> HTTP 401 and zero Razorpay/D1 calls.
  await check('unauthenticated CineBharat checkout fails closed with HTTP 401', async () => {
    razorpayBodies = [];
    const db = new MockD1();
    const res = await razorpayCreateOrder(
      ctx(
        makeReq({ planCode: 'portal-cinebharat-premium', billingCycle: 'monthly', purpose: 'website_purchase' }),
        makeEnv(db)
      )
    );
    const body = (await res.json()) as Record<string, any>;
    assert.equal(res.status, 401);
    assert.match(String(body.error), /Authentication required/i);
    assert.equal(razorpayBodies.length, 0);
    assert.equal(db.payments.length, 0);
  });

  // 3. Expired/invalid Supabase JWT -> HTTP 401 and zero Razorpay/D1 calls.
  await check('expired or invalid Bearer token fails closed with HTTP 401', async () => {
    razorpayBodies = [];
    const db = new MockD1();
    const res = await razorpayCreateOrder(
      ctx(
        makeReq(
          { planCode: 'portal-cinebharat-premium', billingCycle: 'monthly', purpose: 'website_purchase' },
          { Authorization: 'Bearer invalid_or_expired' }
        ),
        makeEnv(db)
      )
    );
    const body = (await res.json()) as Record<string, any>;
    assert.equal(res.status, 401);
    assert.match(String(body.error), /Invalid or expired session token/i);
    assert.equal(razorpayBodies.length, 0);
    assert.equal(db.payments.length, 0);
  });

  // 4. Unverified email and unauthorized role / wrong-owner requests -> HTTP 403.
  await check('unverified email, suspended user, and unauthorized role/ownership fail closed with HTTP 403', async () => {
    razorpayBodies = [];
    const db = new MockD1();

    const unverifiedRes = await razorpayCreateOrder(
      ctx(
        makeReq(
          { planCode: 'portal-cinebharat-premium', billingCycle: 'monthly', purpose: 'website_purchase' },
          { Authorization: 'Bearer token_unverified' }
        ),
        makeEnv(db)
      )
    );
    assert.equal(unverifiedRes.status, 403);

    const suspendedRes = await razorpayCreateOrder(
      ctx(
        makeReq(
          { planCode: 'portal-cinebharat-premium', billingCycle: 'monthly', purpose: 'website_purchase' },
          { Authorization: 'Bearer token_suspended' }
        ),
        makeEnv(db)
      )
    );
    assert.equal(suspendedRes.status, 403);

    const deliveryWrongSiteRes = await razorpayCreateOrder(
      ctx(
        makeReq(
          {
            planCode: 'portal-cinebharat-premium',
            billingCycle: 'monthly',
            purpose: 'website_purchase',
            websiteId: OTHER_OWNER_SITE_ID,
          },
          { Authorization: 'Bearer token_delivery' }
        ),
        makeEnv(db)
      )
    );
    assert.equal(deliveryWrongSiteRes.status, 403);

    const deliveryWrongProposalRes = await razorpayCreateOrder(
      ctx(
        makeReq({ proposalId: '42' }, { Authorization: 'Bearer token_delivery' }),
        makeEnv(db)
      )
    );
    assert.equal(deliveryWrongProposalRes.status, 403);
    assert.equal(razorpayBodies.length, 0);
    assert.equal(db.payments.length, 0);
  });

  // 5. Quote-wrapped Preview secrets are normalized cleanly without failing auth.
  await check('quote-wrapped RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET normalize cleanly', async () => {
    razorpayMode = 'ok';
    razorpayAuthHeaders = [];
    const db = new MockD1();
    const quotedEnv = makeEnv(db, {
      RAZORPAY_KEY_ID: `"${TEST_KEY_ID}"`,
      RAZORPAY_KEY_SECRET: `'${TEST_KEY_SECRET}'`,
    });
    assert.equal(envValue(quotedEnv, 'RAZORPAY_KEY_ID'), TEST_KEY_ID);
    assert.equal(envValue(quotedEnv, 'RAZORPAY_KEY_SECRET'), TEST_KEY_SECRET);
    assert.equal(getPaymentReadiness(quotedEnv).readyForTestPayments, true);

    const res = await razorpayCreateOrder(
      ctx(
        makeReq(
          { planCode: 'portal-cinebharat-premium', billingCycle: 'monthly', purpose: 'website_purchase' },
          { Authorization: 'Bearer token_customer' }
        ),
        quotedEnv
      )
    );
    assert.equal(res.status, 201);
    const expectedBasic = 'Basic ' + Buffer.from(`${TEST_KEY_ID}:${TEST_KEY_SECRET}`).toString('base64');
    assert.equal(razorpayAuthHeaders[0], expectedBasic);
  });

  // 6. Upstream Razorpay 401 returns HTTP 502 razorpay_gateway_auth_failed without leaking keys/provider body.
  await check('upstream Razorpay HTTP 401 classifies as HTTP 502 gateway credential failure with zero secret leaks', async () => {
    razorpayMode = 'upstream_401';
    const db = new MockD1();
    const res = await razorpayCreateOrder(
      ctx(
        makeReq(
          { planCode: 'portal-cinebharat-premium', billingCycle: 'monthly', purpose: 'website_purchase' },
          { Authorization: 'Bearer token_customer' }
        ),
        makeEnv(db)
      )
    );
    const bodyText = await res.text();
    const body = JSON.parse(bodyText) as Record<string, any>;
    assert.equal(res.status, 502);
    assert.equal(body.code, 'razorpay_gateway_auth_failed');
    assert.equal(body.upstreamStatus, 401);
    assert.match(String(body.error), /Customer sign-in succeeded/i);
    assert.doesNotMatch(bodyText, new RegExp(TEST_KEY_ID));
    assert.doesNotMatch(bodyText, new RegExp(TEST_KEY_SECRET));
    assert.equal(db.payments.length, 0);
  });

  // 7. Browser ApiError & useAuth 401/403 session clearing guards stay intact.
  await check('ApiError attaches HTTP status and useAuth invalidates rejected /api/me 401/403 sessions', () => {
    const apiSource = readFileSync('src/lib/api.ts', 'utf8');
    const useAuthSource = readFileSync('src/hooks/useAuth.tsx', 'utf8');
    assert.match(apiSource, /export class ApiError extends Error/);
    assert.match(apiSource, /readonly status: number/);
    assert.match(useAuthSource, /if \(status === 401 \|\| status === 403\)/);
    assert.match(useAuthSource, /authService\.logout\(\)/);
    assert.match(useAuthSource, /client\.auth\.signOut\(\)/);
  });

  console.log(`PASS cinebharat checkout & auth regression tests: ${passed}/7`);
} finally {
  globalThis.fetch = originalFetch;
}
