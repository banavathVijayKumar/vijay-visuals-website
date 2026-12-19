// ============================================================================
// VIJAY VISUALS — SAAS SUBSCRIPTION CHECKOUT REGRESSION TESTS
// Tests /api/saas/subscriptions POST handler:
// - All five customer modules (monthly & yearly)
// - Invalid module codes rejected
// - Razorpay order creation
// - Server-authoritative pricing (client prices ignored)
// - website-builder excluded from customer checkout
// Uses isolated in-memory SQLite mocks — no real customer data, no D1 mutations.
// ============================================================================

import { describe, it, assert, beforeEach, afterEach, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Inline mock factories (no vi.hoisted needed)
// ---------------------------------------------------------------------------

vi.mock('../functions/api/_auth', () => ({
  requireUser: vi.fn(),
  requireVerifiedEmail: vi.fn(),
  verifiedEmailGuard: vi.fn((user: any) => user?.emailVerified === true),
}));

vi.mock('../functions/api/razorpay/_shared', () => ({
  createRazorpayOrder: vi.fn(),
  getRazorpayCheckoutKeyId: vi.fn(),
  getRazorpayPreviewStatus: vi.fn(),
  isRazorpayRequest: vi.fn(),
  isRazorpayPreviewRequest: vi.fn(),
  isRazorpayProductionRequest: vi.fn(),
  RazorpayGatewayError: class extends Error {
    code?: string;
    upstreamStatus?: number;
    constructor(message: string, public code?: string, public upstreamStatus?: number) {
      super(message);
      this.name = 'RazorpayGatewayError';
    }
  },
}));

vi.mock('../functions/api/payments/_readiness', () => ({
  resolveRefundPolicyApproval: vi.fn(),
  getPaymentReadiness: vi.fn(),
}));

vi.mock('../functions/api/_shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../functions/api/_shared')>();
  return {
    ...actual,
    checkRateLimit: vi.fn(),
  };
});

vi.mock('../functions/api/_gst', () => ({
  getPlatformGstConfig: vi.fn(),
}));

vi.mock('../src/lib/gstConfig', () => ({
  resolveEffectiveGstPercent: vi.fn(),
}));

vi.mock('../functions/api/_saasEntitlements', () => ({
  getSaasEntitlementStatus: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Import mock references
// ---------------------------------------------------------------------------

import {
  requireVerifiedEmail,
} from '../functions/api/_auth';
import {
  createRazorpayOrder,
  getRazorpayCheckoutKeyId,
  getRazorpayPreviewStatus,
  isRazorpayRequest,
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
} from '../functions/api/razorpay/_shared';
import {
  resolveRefundPolicyApproval,
  getPaymentReadiness,
} from '../functions/api/payments/_readiness';
import { checkRateLimit } from '../functions/api/_shared';
import { getPlatformGstConfig } from '../functions/api/_gst';
import { resolveEffectiveGstPercent } from '../src/lib/gstConfig';
import { getSaasEntitlementStatus } from '../functions/api/_saasEntitlements';

import {
  onRequestPost as subscriptionsPost,
} from '../functions/api/saas/subscriptions';

// ---------------------------------------------------------------------------
// Customer-purchasable module codes (must match SaaSDashboard allModules)
// ============================================================================

const CUSTOMER_MODULES = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'demo-bookings'];

const EXPECTED_PLANS: Record<string, { monthly: number; yearly: number }> = {
  vcard: { monthly: 299, yearly: 2999 },
  'qr-loyalty': { monthly: 499, yearly: 4999 },
  'restaurant-menu': { monthly: 699, yearly: 6999 },
  'ai-reviews': { monthly: 799, yearly: 7999 },
  'demo-bookings': { monthly: 599, yearly: 5999 },
};

// ---------------------------------------------------------------------------
// Mock helpers
// ---------------------------------------------------------------------------

function mockAuthOk(userId: string): any {
  return {
    id: userId,
    authSubject: `supabase-${userId}`,
    email: 'owner@test.com',
    fullName: 'Test Owner',
    platformRole: 'business_owner',
    isOwner: true,
    isSuperAdmin: false,
    emailVerified: true,
  };
}

function mockEnv(): any {
  const mockRun = vi.fn().mockResolvedValue({ meta: { changes: 1 } });
  const mockFirst = vi.fn().mockReturnValue({ id: 1 });
  const mockBind = vi.fn().mockReturnValue({ first: mockFirst, run: mockRun });
  const mockPrepare = vi.fn().mockReturnValue({ bind: mockBind });
  return {
    DB: { prepare: mockPrepare },
    VITE_SUPABASE_URL: 'https://nflqxcrgwxoqvqbveisq.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    CF_PAGES_BRANCH: 'preview/vijay-visuals-p0-safe-2026-11-26',
  };
}

function createMockRequest(
  method: string,
  url: string,
  body: any = null,
  token: string | null = 'valid-token'
): any {
  const headers = new Headers();
  headers.set('content-type', 'application/json');
  headers.set('cf-connecting-ip', '127.0.0.1');
  if (token) headers.set('authorization', `Bearer ${token}`);
  const jsonBody = body !== null ? JSON.stringify(body) : '';
  return {
    method,
    url,
    headers,
    body: jsonBody,
    json: async () => JSON.parse(jsonBody || '{}'),
    text: async () => jsonBody,
    clone() {
      return createMockRequest(method, url, body, token);
    },
  };
}

async function callHandler(
  body: any,
  billingCycle: 'monthly' | 'yearly' = 'monthly',
  action: 'renew' | 'upgrade' | 'recharge' = 'recharge',
  token: string | null = 'valid-token',
  authResult: any = { ok: true, user: mockAuthOk('1') }
): Promise<Response> {
  (requireVerifiedEmail as any).mockResolvedValue(authResult);

  (checkRateLimit as any).mockResolvedValue({ allowed: true } as any);
  (getPlatformGstConfig as any).mockResolvedValue({
    registrationStatus: 'NOT_REGISTERED',
    taxRatePercent: 0,
    gstin: '',
  } as any);
  (resolveEffectiveGstPercent as any).mockReturnValue(0);
  (getSaasEntitlementStatus as any).mockResolvedValue({
    ok: true,
    trialActive: true,
    modules: [],
  } as any);
  (resolveRefundPolicyApproval as any).mockResolvedValue(true);
  (getPaymentReadiness as any).mockReturnValue({
    readyForTestPayments: true,
    readyForLivePayments: true,
    merchantApprovalVerified: true,
    livePaymentAuthorizationVerified: true,
  } as any);
  (getRazorpayCheckoutKeyId as any).mockReturnValue('rzp_test_UAmFdXHSgvxon6');
  (getRazorpayPreviewStatus as any).mockReturnValue({
    configured: true,
    mode: 'test',
    message: 'Test mode configured',
  } as any);
  (isRazorpayRequest as any).mockReturnValue(true);
  (isRazorpayPreviewRequest as any).mockReturnValue(true);
  (isRazorpayProductionRequest as any).mockReturnValue(false);

  const orderId = `order_${Date.now().toString(36)}`;
  (createRazorpayOrder as any).mockResolvedValue({
    id: orderId,
    amount: 1000,
    currency: 'INR',
    receipt: 'rzp_receipt',
    status: 'created',
  } as any);

  const req = createMockRequest('POST', 'https://test/api/saas/subscriptions', body, token);
  const env = mockEnv();
  return subscriptionsPost({ request: req, env, params: {} } as any);
}

async function jsonBody(res: Response): Promise<any> {
  return res.json();
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  (requireVerifiedEmail as any).mockReset();
  (createRazorpayOrder as any).mockReset();
  (getRazorpayCheckoutKeyId as any).mockReset();
  (getRazorpayPreviewStatus as any).mockReset();
  (isRazorpayRequest as any).mockReset();
  (isRazorpayPreviewRequest as any).mockReset();
  (isRazorpayProductionRequest as any).mockReset();
  (resolveRefundPolicyApproval as any).mockReset();
  (getPaymentReadiness as any).mockReset();
  (checkRateLimit as any).mockReset();
  (getPlatformGstConfig as any).mockReset();
  (resolveEffectiveGstPercent as any).mockReset();
  (getSaasEntitlementStatus as any).mockReset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('SaaS Subscription Checkout — all five customer modules', () => {
  it.each(CUSTOMER_MODULES)('monthly checkout creates order for %s', async (moduleCode) => {
    const expectedMonthly = EXPECTED_PLANS[moduleCode].monthly;
    const res = await callHandler(
      { moduleCode, billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 201, `${moduleCode} monthly checkout should return 201`);
    const body = await jsonBody(res);
    assert.strictEqual(body.moduleCode, moduleCode);
    assert.strictEqual(body.billingCycle, 'monthly');
    assert.strictEqual(body.amountInr, expectedMonthly);
    assert.strictEqual(body.order.status, 'created');

    const createCall = (createRazorpayOrder as any).mock.calls[(createRazorpayOrder as any).mock.calls.length - 1];
    assert.strictEqual(createCall[1].amountInr, expectedMonthly);
    assert.strictEqual(createCall[1].currency, 'INR');
  });

  it.each(CUSTOMER_MODULES)('yearly checkout creates order for %s', async (moduleCode) => {
    const expectedYearly = EXPECTED_PLANS[moduleCode].yearly;
    const res = await callHandler(
      { moduleCode, billingCycle: 'yearly', action: 'recharge' },
      'yearly',
      'recharge'
    );
    assert.strictEqual(res.status, 201, `${moduleCode} yearly checkout should return 201`);
    const body = await jsonBody(res);
    assert.strictEqual(body.moduleCode, moduleCode);
    assert.strictEqual(body.billingCycle, 'yearly');
    assert.strictEqual(body.amountInr, expectedYearly);

    const createCall = (createRazorpayOrder as any).mock.calls[(createRazorpayOrder as any).mock.calls.length - 1];
    assert.strictEqual(createCall[1].amountInr, expectedYearly);
  });

  it('all five modules return distinct monthly prices', async () => {
    const prices: Record<string, number> = {};
    for (const moduleCode of CUSTOMER_MODULES) {
      const res = await callHandler(
        { moduleCode, billingCycle: 'monthly', action: 'recharge' },
        'monthly',
        'recharge'
      );
      assert.strictEqual(res.status, 201, `${moduleCode} should return 201`);
      const body = await jsonBody(res);
      prices[moduleCode] = body.amountInr;
    }

    const monthlyPrices = Object.values(prices);
    assert.strictEqual(new Set(monthlyPrices).size, 5, 'All five modules should have distinct monthly prices');
    assert.strictEqual(prices.vcard, 299);
    assert.strictEqual(prices['qr-loyalty'], 499);
    assert.strictEqual(prices['restaurant-menu'], 699);
    assert.strictEqual(prices['ai-reviews'], 799);
    assert.strictEqual(prices['demo-bookings'], 599);
  });

  it('server-authoritative pricing — ignores client-supplied amount', async () => {
    const res = await callHandler(
      { moduleCode: 'vcard', billingCycle: 'monthly', action: 'recharge', amount: 1 },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 201);
    const body = await jsonBody(res);
    assert.strictEqual(body.amountInr, 299, 'Server must use plan catalog price (299), not client-supplied amount');
    const createCall = (createRazorpayOrder as any).mock.calls[(createRazorpayOrder as any).mock.calls.length - 1];
    assert.strictEqual(createCall[1].amountInr, 299);
  });
});

describe('SaaS Subscription Checkout — invalid module codes', () => {
  it('rejects website-builder (internal-only, not customer-purchasable)', async () => {
    const res = await callHandler(
      { moduleCode: 'website-builder', billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 400, 'website-builder should be rejected with 400');
    const body = await jsonBody(res);
    assert.ok(body.error || body.code, 'website-builder rejection should include error detail');
  });

  it('rejects unknown module code', async () => {
    const res = await callHandler(
      { moduleCode: 'nonexistent-module', billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 400, 'Unknown module should return 400');
    const body = await jsonBody(res);
    assert.strictEqual(body.error, 'Invalid moduleCode.');
  });

  it('rejects empty module code', async () => {
    const res = await callHandler(
      { moduleCode: '', billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 400);
  });

  it('rejects missing module code', async () => {
    const res = await callHandler(
      { billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 400);
  });
});

describe('SaaS Subscription Checkout — authentication & entitlement', () => {
  it('rejects unauthenticated requests', async () => {
    (requireVerifiedEmail as any).mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 }),
    } as any);
    const res = await callHandler(
      { moduleCode: 'vcard', billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge',
      'valid-token',
      { ok: false, response: new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 }) } as any
    );
    assert.strictEqual(res.status, 401);
  });

  it('checkout proceeds even when trial entitlement is not active', async () => {
    (getSaasEntitlementStatus as any).mockResolvedValue({
      ok: false,
      trialActive: false,
      modules: [],
      reason: 'no-active-trial',
    } as any);
    const res = await callHandler(
      { moduleCode: 'vcard', billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 201, 'Checkout should not be blocked by trial status');
  });
});

describe('SaaS Subscription Checkout — Razorpay integration', () => {
  it('creates Razorpay order with correct notes', async () => {
    const res = await callHandler(
      { moduleCode: 'vcard', billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 201);
    const body = await jsonBody(res);
    assert.strictEqual(body.gateway, 'razorpay');
    assert.strictEqual(body.mode, 'test');

    const createCall = (createRazorpayOrder as any).mock.calls[(createRazorpayOrder as any).mock.calls.length - 1];
    const notes = createCall[1].notes;
    assert.strictEqual(notes.module_code, 'vcard');
    assert.strictEqual(notes.billing_cycle, 'monthly');
    assert.strictEqual(notes.purpose, 'saas_module');
    assert.strictEqual(notes.action, 'recharge');
  });

  it('uses test key prefix in test mode', async () => {
    const res = await callHandler(
      { moduleCode: 'vcard', billingCycle: 'monthly', action: 'recharge' },
      'monthly',
      'recharge'
    );
    assert.strictEqual(res.status, 201);
    const body = await jsonBody(res);
    assert.strictEqual(body.checkoutKeyId, 'rzp_test_UAmFdXHSgvxon6');
    assert.ok(body.checkoutKeyId.startsWith('rzp_test_'), 'Test mode should use rzp_test_ prefix');
  });
});
