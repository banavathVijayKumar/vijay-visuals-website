// ============================================================================
// PREVIEW-ONLY RAZORPAY TEST PAYMENT RECOVERY — verification
// - Owner-authenticated recovery re-verifies a captured TEST payment via a
//   stubbed server-side Razorpay Payments API lookup. No real Razorpay Test
//   orders/payments/webhooks are created; no secrets leave the process.
// ============================================================================

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const PREVIEW_BRANCH = 'preview/vijay-visuals-p0-safe-2026-11-26';
const PREVIEW_HOST = 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
const PRODUCTION_HOST = 'https://vijay-visuals-site.pages.dev';
const ENDPOINT_PATH = '/api/razorpay/recover-test-payment';

// Configurable stubbed Razorpay provider payments, keyed by payment ID.
const providerPayments = new Map<string, any>();

const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = String(input);
  const auth = new Headers(init?.headers || {}).get('Authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (url.includes('/auth/v1/user')) {
    if (token !== 'token-owner') return new Response('{}', { status: 401 });
    return new Response(
      JSON.stringify({ id: 'auth-owner', email: 'vk66278@gmail.com', email_confirmed_at: '2026-01-01T00:00:00Z' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (url.includes('/rest/v1/profiles')) {
    return new Response(JSON.stringify([{ id: 'auth-owner', role: 'super_admin', full_name: 'Test Owner' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const paymentMatch = url.match(/api\.razorpay\.com\/v1\/payments\/([^/?]+)/);
  if (paymentMatch) {
    const paymentId = decodeURIComponent(paymentMatch[1]);
    const provider = providerPayments.get(paymentId);
    if (!provider) return new Response(JSON.stringify({ error: 'not found' }), { status: 404 });
    return new Response(JSON.stringify(provider), { status: 200, headers: { 'Content-Type': 'application/json' } });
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
  // Platform Owner singleton matching the stubbed auth user (requireOwner).
  db.prepare(
    `INSERT INTO platform_owner (singleton_id, user_id, email, full_name, status)
     VALUES (1, 'auth-owner', 'vk66278@gmail.com', 'Test Owner', 'active')`
  ).run();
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
    RAZORPAY_WEBHOOK_SECRET: 'whsec_test_local',
    CF_PAGES_BRANCH: PREVIEW_BRANCH,
    ...overrides,
  };
}

function seedLedgerRow(db: any, overrides: Record<string, any> = {}): number {
  const row = {
    owner_id: 'customer-1',
    purpose: 'addon',
    plan_code: 'razorpay-test-10',
    plan_name: 'TEST ONLY ₹10',
    billing_cycle: 'one_time',
    base_amount_inr: 10,
    amount_inr: 10,
    currency: 'INR',
    razorpay_mode: 'test',
    razorpay_order_id: 'order_recovery_1',
    status: 'created',
    ...overrides,
  };
  const info = db
    .prepare(
      `INSERT INTO platform_payments
        (owner_id, purpose, plan_code, plan_name, billing_cycle, base_amount_inr, amount_inr, currency, razorpay_mode, razorpay_order_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      row.owner_id, row.purpose, row.plan_code, row.plan_name, row.billing_cycle,
      row.base_amount_inr, row.amount_inr, row.currency, row.razorpay_mode, row.razorpay_order_id, row.status
    );
  return Number(info.lastInsertRowid);
}

function makeContext(env: any, url: string, body: any, token: string | null = 'token-owner'): any {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return {
    request: new Request(url, { method: 'POST', headers, body: JSON.stringify(body) }),
    env,
    params: {},
    waitUntil: (p: Promise<any>) => p,
    next: () => new Response(),
    data: new Map(),
  };
}

function capturedProvider(overrides: Record<string, any> = {}): any {
  return {
    id: 'pay_recovery_1',
    order_id: 'order_recovery_1',
    amount: 1000,
    currency: 'INR',
    status: 'captured',
    ...overrides,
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
  const recovery = await import('../functions/api/razorpay/recover-test-payment');
  const source = fs.readFileSync(path.join(root, 'functions/api/razorpay/recover-test-payment.ts'), 'utf8');

  await it('source never provisions entitlements and never fabricates webhook events', async () => {
    assert.ok(!source.includes('provisionPaidWebsitePackage'), 'recovery must not provision packages');
    assert.ok(!source.includes('provisionCineBharatAfterPaidPayment'), 'recovery must not install CineBharat');
    assert.ok(!source.includes('payment_webhook_events'), 'recovery must not insert webhook events');
    assert.ok(source.includes("'razorpay_test_payment_recovered'"), 'recovery audit action missing');
    assert.ok(source.includes('isRazorpayTestPackageCode'), 'TEST package gate missing');
    assert.ok(source.includes('requireOwner'), 'Owner authorization missing');
  });

  await it('happy path: captured provider payment recovers ledger to paid with audit, zero entitlements/events', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    const id = seedLedgerRow(db);
    providerPayments.set('pay_recovery_1', capturedProvider());
    const response = await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_recovery_1' })
    );
    assert.equal(response.status, 200);
    const body: any = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.recovered, true);
    assert.equal(body.status, 'paid');
    assert.equal(body.entitlement, 'none');
    const row = db.prepare('SELECT * FROM platform_payments WHERE id = ?').get(id) as any;
    assert.equal(row.status, 'paid');
    assert.equal(row.razorpay_payment_id, 'pay_recovery_1');
    assert.equal(row.signature_verified, 1);
    assert.ok(row.paid_at, 'paid_at set');
    const audits = db.prepare(`SELECT * FROM vv_audit_log WHERE action = 'razorpay_test_payment_recovered'`).all() as any[];
    assert.equal(audits.length, 1);
    const entitlements = db.prepare('SELECT COUNT(*) AS c FROM platform_payment_entitlements').get() as any;
    assert.equal(entitlements.c, 0);
    const events = db.prepare('SELECT COUNT(*) AS c FROM payment_webhook_events').get() as any;
    assert.equal(events.c, 0);
  });

  await it('duplicate recovery is idempotent: alreadyRecovered, single audit, single transition', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    seedLedgerRow(db);
    providerPayments.set('pay_recovery_1', capturedProvider());
    const url = `${PREVIEW_HOST}${ENDPOINT_PATH}`;
    const payload = { orderId: 'order_recovery_1', paymentId: 'pay_recovery_1' };
    const first = await recovery.onRequestPost(makeContext(env, url, payload));
    assert.equal(first.status, 200);
    const second = await recovery.onRequestPost(makeContext(env, url, payload));
    assert.equal(second.status, 200);
    const body: any = await second.json();
    assert.equal(body.alreadyRecovered, true);
    assert.equal(body.recovered, false);
    const audits = db.prepare(`SELECT * FROM vv_audit_log WHERE action = 'razorpay_test_payment_recovered'`).all() as any[];
    assert.equal(audits.length, 1);
  });

  await it('different payment ID against an already-paid row is rejected (409, no change)', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    seedLedgerRow(db);
    providerPayments.set('pay_recovery_1', capturedProvider());
    await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_recovery_1' })
    );
    const response = await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_other_9' })
    );
    assert.equal(response.status, 409);
    const row = db.prepare(`SELECT razorpay_payment_id FROM platform_payments WHERE razorpay_order_id = 'order_recovery_1'`).get() as any;
    assert.equal(row.razorpay_payment_id, 'pay_recovery_1');
  });

  await it('amount mismatch rejects without ledger change and writes rejection audit', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    seedLedgerRow(db);
    providerPayments.set('pay_recovery_1', capturedProvider({ amount: 999 }));
    const response = await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_recovery_1' })
    );
    assert.equal(response.status, 409);
    const body: any = await response.json();
    assert.equal(body.reason, 'amount_mismatch');
    const row = db.prepare('SELECT status, razorpay_payment_id FROM platform_payments').get() as any;
    assert.equal(row.status, 'created');
    assert.equal(row.razorpay_payment_id, null);
    const audits = db.prepare(`SELECT * FROM vv_audit_log WHERE action = 'razorpay_test_recovery_rejected'`).all() as any[];
    assert.equal(audits.length, 1);
  });

  await it('order mismatch and non-captured status reject without ledger change', async () => {
    for (const [provider, reason] of [
      [capturedProvider({ order_id: 'order_someone_else' }), 'order_mismatch'],
      [capturedProvider({ status: 'authorized' }), 'payment_not_captured'],
      [capturedProvider({ currency: 'USD' }), 'currency_mismatch'],
      [capturedProvider({ id: 'pay_different' }), 'payment_id_mismatch'],
    ] as const) {
      const { db, d1 } = createD1();
      const env = makeEnv(d1);
      seedLedgerRow(db);
      providerPayments.set('pay_recovery_1', provider);
      const response = await recovery.onRequestPost(
        makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_recovery_1' })
      );
      assert.equal(response.status, 409, reason);
      const body: any = await response.json();
      assert.equal(body.reason, reason);
      const row = db.prepare('SELECT status FROM platform_payments').get() as any;
      assert.equal(row.status, 'created');
    }
  });

  await it('provider 404 rejects with 502 and no ledger change', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    seedLedgerRow(db);
    const response = await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_missing_404' })
    );
    assert.equal(response.status, 502);
    const row = db.prepare('SELECT status FROM platform_payments').get() as any;
    assert.equal(row.status, 'created');
  });

  await it('non-TEST plan codes are refused (403) even with a captured provider payment', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    seedLedgerRow(db, { plan_code: 'portal-cinebharat-premium', plan_name: 'CineBharat Premium', purpose: 'website_purchase', billing_cycle: 'one_time', base_amount_inr: 8999, amount_inr: 8999 });
    providerPayments.set('pay_recovery_1', capturedProvider({ amount: 899900 }));
    const response = await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_recovery_1' })
    );
    assert.equal(response.status, 403);
    const row = db.prepare('SELECT status FROM platform_payments').get() as any;
    assert.equal(row.status, 'created');
  });

  await it('unknown order returns 404 and missing fields return 400', async () => {
    const { d1 } = createD1();
    const env = makeEnv(d1);
    const missing = await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_nope', paymentId: 'pay_recovery_1' })
    );
    assert.equal(missing.status, 404);
    const badBody = await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { amountInr: 10, status: 'captured' })
    );
    assert.equal(badBody.status, 400);
  });

  await it('unauthenticated requests are rejected before any provider fetch or write', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    seedLedgerRow(db);
    providerPayments.set('pay_recovery_1', capturedProvider());
    const response = await recovery.onRequestPost(
      makeContext(env, `${PREVIEW_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_recovery_1' }, 'bad-token')
    );
    assert.ok(response.status === 401 || response.status === 403, `expected auth rejection, got ${response.status}`);
    const row = db.prepare('SELECT status FROM platform_payments').get() as any;
    assert.equal(row.status, 'created');
  });

  await it('Production host returns 410 before auth, fetch, or writes', async () => {
    const { db, d1 } = createD1();
    const env = makeEnv(d1);
    seedLedgerRow(db);
    providerPayments.set('pay_recovery_1', capturedProvider());
    const response = await recovery.onRequestPost(
      makeContext(env, `${PRODUCTION_HOST}${ENDPOINT_PATH}`, { orderId: 'order_recovery_1', paymentId: 'pay_recovery_1' })
    );
    assert.equal(response.status, 410);
    const row = db.prepare('SELECT status FROM platform_payments').get() as any;
    assert.equal(row.status, 'created');
  });

  await it('Owner dashboard recovery UI uses existing apiFetch POST with confirmation, preview gate, and disabled state', async () => {
    const dashboard = fs.readFileSync(path.join(root, 'src/components/BusinessOwnerDashboard.tsx'), 'utf8');
    assert.ok(dashboard.includes(ENDPOINT_PATH), 'recovery endpoint path missing from dashboard');
    assert.ok(dashboard.includes("apiFetch<RazorpayTestRecoveryResult>('/api/razorpay/recover-test-payment'"), 'dashboard must call recovery via existing apiFetch');
    assert.ok(dashboard.includes("method: 'POST'"), 'recovery call must be POST');
    assert.ok(dashboard.includes('order_UC0dq9makRJNhI'), 'prefilled recovery order ID missing');
    assert.ok(dashboard.includes('pay_UC0fa3XBYyI0kM'), 'prefilled recovery payment ID missing');
    assert.ok(dashboard.includes('aria-label="Preview Razorpay TEST Payment Recovery"'), 'recovery card missing');
    assert.ok(dashboard.includes('data-testid="razorpay-test-recovery-confirm-button"'), 'confirm button missing');
    assert.ok(dashboard.includes('testRecoveryConfirming'), 'confirmation state missing');
    assert.ok(dashboard.includes('disabled={testRecoveryBusy}'), 'busy/disabled state missing');
    assert.ok(dashboard.includes('showPreviewRazorpayCheck'), 'Preview gate missing');
    assert.ok(dashboard.includes('Confirm Recovery'), 'confirmation action missing');
  });

  await it('Owner dashboard recovery UI handles no tokens/secrets directly and grants no entitlement client-side', async () => {
    const dashboard = fs.readFileSync(path.join(root, 'src/components/BusinessOwnerDashboard.tsx'), 'utf8');
    const start = dashboard.indexOf('aria-label="Preview Razorpay TEST Payment Recovery"');
    assert.ok(start > 0, 'recovery card not found');
    const end = dashboard.indexOf('</section>', start);
    const section = dashboard.slice(start, end);
    assert.ok(!section.includes('localStorage'), 'recovery UI must not read localStorage');
    assert.ok(!section.includes('Authorization'), 'recovery UI must not build Authorization headers');
    assert.ok(!section.includes('Bearer'), 'recovery UI must not handle Bearer tokens');
    assert.ok(!section.includes('getAuthAccessToken'), 'recovery UI must rely on apiFetch session handling');
    assert.ok(!section.includes('RAZORPAY_KEY_SECRET'), 'recovery UI must not reference secrets');
    assert.ok(!dashboard.includes('provisionPaidWebsitePackage'), 'dashboard must not provision entitlements from recovery');
  });

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  globalThis.fetch = originalFetch;
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
