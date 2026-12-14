// ============================================================================
// TEST ONLY Razorpay packages (₹1–₹10) — Preview isolation verification
// - Server-side registry only; no D1 package rows are created by these tests.
// - All external HTTP (Supabase auth, Razorpay order creation) is stubbed
//   locally. No real Razorpay Test orders, payments, or webhooks are created.
// ============================================================================

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const WEBHOOK_SECRET = 'whsec_test_local';
const PREVIEW_BRANCH = 'preview/vijay-visuals-p0-safe-2026-11-26';
const PREVIEW_HOST = 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
const PRODUCTION_HOST = 'https://vijay-visuals-site.pages.dev';

let razorpayOrderSeq = 0;
const razorpayOrderBodies: any[] = [];

const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = String(input);
  const auth = new Headers(init?.headers || {}).get('Authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (url.includes('/auth/v1/user')) {
    if (token !== 'token-owner') return new Response('{}', { status: 401 });
    return new Response(
      JSON.stringify({ id: 'auth-owner', email: 'owner@example.invalid', email_confirmed_at: '2026-01-01T00:00:00Z' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (url.includes('/rest/v1/profiles')) {
    return new Response(JSON.stringify([{ id: 'auth-owner', role: 'super_admin', full_name: 'Test Owner' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (url.includes('api.razorpay.com/v1/orders')) {
    const body = JSON.parse(String(init?.body || '{}'));
    razorpayOrderBodies.push(body);
    razorpayOrderSeq += 1;
    return new Response(
      JSON.stringify({
        id: `order_test_${razorpayOrderSeq}`,
        amount: body.amount,
        currency: body.currency || 'INR',
        receipt: body.receipt,
        status: 'created',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  throw new Error(`Unexpected external fetch in test: ${url}`);
}) as typeof fetch;

function createD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'schema.sql'), 'utf8'));
  const migrationsDir = path.join(root, 'cloudflare', 'd1', 'migrations');
  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'migrations', file), 'utf8'));
  }
  const d1: any = {
    prepare(sql: string) {
      let values: any[] = [];
      return {
        bind(...bound: any[]) {
          values = bound.map((v) => (v === undefined ? null : v));
          return this;
        },
        async first(colName?: string): Promise<any> {
          const row = db.prepare(sql).get(...values) as any;
          if (!row) return null;
          return colName ? row[colName] : row;
        },
        async all(): Promise<{ results: any[]; success: boolean }> {
          return { results: db.prepare(sql).all(...values) as any[], success: true };
        },
        async run(): Promise<{ success: boolean; meta: any }> {
          const info = db.prepare(sql).run(...values);
          return { success: true, meta: { last_row_id: info.lastInsertRowid, changes: info.changes } };
        },
      };
    },
  };
  return { db, d1 };
}

function makeEnv(d1: any, overrides: Record<string, string> = {}): any {
  return {
    DB: d1,
    SUPABASE_URL: 'https://test-auth.supabase.co',
    SUPABASE_ANON_KEY: 'test_anon_key',
    RAZORPAY_KEY_ID: 'rzp_test_mocktest0000000',
    RAZORPAY_KEY_SECRET: 'mock-test-secret',
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    CF_PAGES_BRANCH: PREVIEW_BRANCH,
    ...overrides,
  };
}

function makeCreateOrderContext(env: any, url: string, body: any, token = 'token-owner'): any {
  return {
    request: new Request(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    }),
    env,
    params: {},
    waitUntil: (p: Promise<any>) => p,
    next: () => new Response(),
    data: new Map(),
  };
}

function signWebhook(body: string): string {
  return createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex');
}

function makeWebhookContext(env: any, eventType: string, eventId: string, orderId: string, paymentId: string, amountPaise: number): any {
  const payload = {
    event: eventType,
    payload: {
      payment: {
        entity: { id: paymentId, order_id: orderId, amount: amountPaise, currency: 'INR', status: 'captured' },
      },
      order: { entity: { id: orderId, amount: amountPaise, currency: 'INR', status: 'created' } },
    },
  };
  const body = JSON.stringify(payload);
  const headers = new Headers({
    'content-type': 'application/json',
    'x-razorpay-signature': signWebhook(body),
    'x-razorpay-event-id': eventId,
  });
  return {
    request: new Request(`${PREVIEW_HOST}/api/webhooks/razorpay`, { method: 'POST', headers, body }),
    env,
    params: {},
    waitUntil: (p: Promise<any>) => p,
    next: () => new Response(),
    data: new Map(),
  };
}

let passed = 0;
let failed = 0;
async function it(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`✓ PASS: ${name}`);
  } catch (error) {
    failed++;
    console.log(`✗ FAIL: ${name} :: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function main(): Promise<void> {
  const tiers = await import('../functions/api/_planTiers');
  const createOrderModule = await import('../functions/api/razorpay/create-order');
  const webhookModule = await import('../functions/api/webhooks/razorpay');
  const packagesModule = await import('../functions/api/platform/pricing/packages');

  await it('registry holds exactly 10 TEST ONLY packages priced ₹1–₹10', async () => {
    assert.equal(tiers.RAZORPAY_TEST_PACKAGES.length, 10);
    tiers.RAZORPAY_TEST_PACKAGES.forEach((pkg: any, index: number) => {
      assert.equal(pkg.code, `razorpay-test-${String(index + 1).padStart(2, '0')}`);
      assert.equal(pkg.priceInr, index + 1);
      assert.ok(pkg.name.startsWith('TEST ONLY'));
      assert.equal(tiers.isRazorpayTestPackageCode(pkg.code), true);
      assert.equal(tiers.isAuthorizedWebsitePackageCode(pkg.code), false, 'test codes must never be authorized website packages');
      assert.equal(tiers.isTemplatePlanCode(pkg.code), false);
      assert.equal(tiers.getRazorpayTestPackage(pkg.code)?.priceInr, index + 1);
    });
    assert.equal(tiers.getRazorpayTestPackage('razorpay-test-99'), null);
    assert.equal(tiers.isRazorpayTestPackageCode('portal-cinebharat-premium'), false);
  });

  for (let n = 1; n <= 10; n++) {
    const code = `razorpay-test-${String(n).padStart(2, '0')}`;
    await it(`${code} creates a Preview Test order at exactly ₹${n} base (server-side)`, async () => {
      const { db, d1 } = createD1();
      const env = makeEnv(d1);
      razorpayOrderBodies.length = 0;
      const response = await createOrderModule.onRequestPost(
        makeCreateOrderContext(env, `${PREVIEW_HOST}/api/razorpay/create-order`, {
          planCode: code,
          purpose: 'addon',
          amountInr: 999999, // browser-supplied amount must be ignored
        })
      );
      assert.equal(response.status, 201);
      const body: any = await response.json();
      assert.equal(body.mode, 'test');
      assert.equal(body.invoiceBreakdown.planCode, code);
      assert.equal(body.invoiceBreakdown.baseAmountInr, n);
      assert.equal(body.invoiceBreakdown.billingCycle, 'one_time');
      assert.equal(body.amountInr, body.invoiceBreakdown.baseAmountInr + body.invoiceBreakdown.gstAmountInr);
      assert.equal(razorpayOrderBodies.length, 1);
      assert.equal(razorpayOrderBodies[0].amount, body.amountInr * 100);
      const row = db
        .prepare(`SELECT purpose, billing_cycle, base_amount_inr, amount_inr, status, razorpay_mode, notes_json FROM platform_payments WHERE plan_code = ?`)
        .get(code) as any;
      assert.ok(row, 'ledger row persisted');
      assert.equal(row.purpose, 'addon');
      assert.equal(row.billing_cycle, 'one_time');
      assert.equal(row.base_amount_inr, n);
      assert.equal(row.status, 'created');
      assert.equal(row.razorpay_mode, 'test');
      const notes = JSON.parse(row.notes_json);
      assert.equal(notes.test_only, 'true');
      assert.equal(notes.test_package, code);
    });
  }

  await it('TEST ONLY codes are blocked on the Production host even with the test-on-production allowance', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1, { CF_PAGES_BRANCH: '', RAZORPAY_ALLOW_TEST_ON_PRODUCTION: 'true' });
    const response = await createOrderModule.onRequestPost(
      makeCreateOrderContext(env, `${PRODUCTION_HOST}/api/razorpay/create-order`, { planCode: 'razorpay-test-01', purpose: 'addon' })
    );
    assert.equal(response.status, 403);
    const body: any = await response.json();
    assert.equal(body.status, 'test_package_preview_only');
    const count = db.prepare('SELECT COUNT(*) AS c FROM platform_payments').get() as any;
    assert.equal(count.c, 0);
  });

  await it('TEST ONLY codes are blocked when runtime mode is not test (live key)', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1, {
      RAZORPAY_KEY_ID: 'rzp_live_mocklive000000',
      PAYMENT_REFUND_POLICY_APPROVED: 'true',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
    });
    const response = await createOrderModule.onRequestPost(
      makeCreateOrderContext(env, `${PRODUCTION_HOST}/api/razorpay/create-order`, { planCode: 'razorpay-test-02', purpose: 'addon' })
    );
    assert.notEqual(response.status, 201);
    const count = db.prepare('SELECT COUNT(*) AS c FROM platform_payments').get() as any;
    assert.equal(count.c, 0);
  });

  await it('TEST ONLY codes reject website_purchase purpose and any websiteId', async () => {
    const { d1 } = createD1();
    const env = makeEnv(d1);
    const badPurpose = await createOrderModule.onRequestPost(
      makeCreateOrderContext(env, `${PREVIEW_HOST}/api/razorpay/create-order`, { planCode: 'razorpay-test-03', purpose: 'website_purchase' })
    );
    assert.equal(badPurpose.status, 400);
    const badWebsite = await createOrderModule.onRequestPost(
      makeCreateOrderContext(env, `${PREVIEW_HOST}/api/razorpay/create-order`, { planCode: 'razorpay-test-03', purpose: 'addon', websiteId: 'web_anything' })
    );
    assert.equal(badWebsite.status, 400);
  });

  await it('unknown razorpay-test-99 does not resolve (404, no fallback to real plans)', async () => {
    const { d1 } = createD1();
    const env = makeEnv(d1);
    const response = await createOrderModule.onRequestPost(
      makeCreateOrderContext(env, `${PREVIEW_HOST}/api/razorpay/create-order`, { planCode: 'razorpay-test-99', purpose: 'addon' })
    );
    assert.equal(response.status, 404);
  });

  await it('CineBharat Premium remains exactly ₹8,999 base', async () => {
    const { d1 } = createD1();
    const env = makeEnv(d1);
    const response = await createOrderModule.onRequestPost(
      makeCreateOrderContext(env, `${PREVIEW_HOST}/api/razorpay/create-order`, { planCode: 'portal-cinebharat-premium', purpose: 'website_purchase' })
    );
    assert.equal(response.status, 201);
    const body: any = await response.json();
    assert.equal(body.invoiceBreakdown.baseAmountInr, 8999);
  });

  await it('webhook payment.captured activates TEST ONLY payment (paid + audit) with zero website entitlements', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    const created = await createOrderModule.onRequestPost(
      makeCreateOrderContext(env, `${PREVIEW_HOST}/api/razorpay/create-order`, { planCode: 'razorpay-test-03', purpose: 'addon' })
    );
    assert.equal(created.status, 201);
    const createdBody: any = await created.json();
    const orderId = createdBody.order.id;
    const response = await webhookModule.onRequestPost(
      makeWebhookContext(env, 'payment.captured', 'evt_test_1', orderId, 'pay_test_1', createdBody.amountInr * 100)
    );
    assert.equal(response.status, 200);
    const row = db.prepare('SELECT status, signature_verified, razorpay_payment_id FROM platform_payments WHERE razorpay_order_id = ?').get(orderId) as any;
    assert.equal(row.status, 'paid');
    assert.equal(row.signature_verified, 1);
    assert.equal(row.razorpay_payment_id, 'pay_test_1');
    const audit = db
      .prepare(`SELECT action FROM vv_audit_log WHERE action = 'razorpay_test_package_activated'`)
      .all() as any[];
    assert.equal(audit.length, 1);
    const entitlements = db.prepare('SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements').get() as any;
    assert.equal(entitlements.c, 0);
    const subscriptions = db.prepare('SELECT COUNT(*) AS c FROM tenant_subscriptions').get() as any;
    assert.equal(subscriptions.c, 0);

    // Duplicate delivery of the same event remains idempotent (no second activation audit).
    const replay = await webhookModule.onRequestPost(
      makeWebhookContext(env, 'payment.captured', 'evt_test_1', orderId, 'pay_test_1', createdBody.amountInr * 100)
    );
    assert.equal(replay.status, 200);
    const auditAfter = db
      .prepare(`SELECT action FROM vv_audit_log WHERE action = 'razorpay_test_package_activated'`)
      .all() as any[];
    assert.equal(auditAfter.length, 1);
  });

  await it('webhook payment.failed marks TEST ONLY order failed with no activation', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    const created = await createOrderModule.onRequestPost(
      makeCreateOrderContext(env, `${PREVIEW_HOST}/api/razorpay/create-order`, { planCode: 'razorpay-test-04', purpose: 'addon' })
    );
    assert.equal(created.status, 201);
    const createdBody: any = await created.json();
    const response = await webhookModule.onRequestPost(
      makeWebhookContext(env, 'payment.failed', 'evt_test_fail_1', createdBody.order.id, 'pay_test_fail', createdBody.amountInr * 100)
    );
    assert.equal(response.status, 200);
    const row = db.prepare('SELECT status FROM platform_payments WHERE razorpay_order_id = ?').get(createdBody.order.id) as any;
    assert.equal(row.status, 'failed');
    const audit = db
      .prepare(`SELECT action FROM vv_audit_log WHERE action = 'razorpay_test_package_activated'`)
      .all() as any[];
    assert.equal(audit.length, 0);
  });

  await it('public pricing endpoint never surfaces TEST ONLY codes', async () => {
    const { db, d1 } = createD1();
    db.prepare(
      `INSERT INTO subscription_plans (code, name, monthly_price_inr, yearly_price_inr, setup_fee_inr, gst_percent, is_active)
       VALUES ('zz-real-plan-check', 'Real Plan Check', 249, 2999, 0, 18, 1)`
    ).run();
    const env = makeEnv(d1);
    const response = await packagesModule.onRequestGet({
      request: new Request(`${PREVIEW_HOST}/api/platform/pricing/packages`),
      env,
      params: {},
      waitUntil: (p: Promise<any>) => p,
      next: () => new Response(),
      data: new Map(),
    } as any);
    assert.equal(response.status, 200);
    const body: any = await response.json();
    const codes = (body.packages || []).map((p: any) => p.code);
    assert.ok(codes.includes('zz-real-plan-check'));
    assert.equal(codes.some((c: string) => c.startsWith('razorpay-test-')), false);
    const stored = db.prepare(`SELECT COUNT(*) AS c FROM subscription_plans WHERE code LIKE 'razorpay-test-%'`).get() as any;
    assert.equal(stored.c, 0, 'TEST ONLY packages must not exist as D1 plan rows');
  });

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  globalThis.fetch = originalFetch;
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error('FATAL', error);
  process.exit(1);
});
