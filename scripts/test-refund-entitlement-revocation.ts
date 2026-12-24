// ============================================================================
// Refund -> entitlement revocation wiring tests
// - Admin refund SUCCESS (provider processed) revokes the durable entitlement
//   and cancels the subscription via finalizeRazorpayPlatformRefund.
// - Webhook refund.created / refund.failed change nothing.
// - Webhook refund.processed marks refunded AND revokes.
// All provider HTTP is stubbed locally; no real payments/refunds are created.
// ============================================================================

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { RAZORPAY_PREVIEW_BRANCH, RAZORPAY_PREVIEW_HOST } from '../functions/api/razorpay/_shared';
import {
  VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  VERIFIED_PREVIEW_SUPABASE_URL,
} from '../shared/previewAuthConfig';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.RAZORPAY_KEY_ID = 'rzp_test_localtest';
process.env.RAZORPAY_KEY_SECRET = 'test-secret';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const refundStub: { id: string; status: string; amount: number } = { id: 'rfnd_test_1', status: 'processed', amount: 299900 };

const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = String(input);
  const auth = new Headers(init?.headers || {}).get('Authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (url.includes('/auth/v1/user')) {
    if (token !== 'token-admin') return new Response('{}', { status: 401 });
    return new Response(JSON.stringify({ id: 'auth-admin', email: 'admin@example.invalid' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (url.includes('/rest/v1/profiles')) {
    return new Response(JSON.stringify([{ id: 'auth-admin', role: 'super_admin', full_name: 'Test Admin' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (url.includes('api.razorpay.com/v1/payments/') && url.includes('/refund')) {
    return new Response(JSON.stringify({ ...refundStub }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return originalFetch(input, init);
}) as typeof fetch;

function createD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'schema.sql'), 'utf8'));
  const migrationsDir = path.join(root, 'cloudflare', 'd1', 'migrations');
  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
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

const WEBHOOK_SECRET = 'whsec_test_local';

function makeEnv(d1: any): any {
  return {
    DB: d1,
    SUPABASE_URL: VERIFIED_PREVIEW_SUPABASE_URL,
    SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
    CF_PAGES_BRANCH: RAZORPAY_PREVIEW_BRANCH,
    RAZORPAY_KEY_ID: 'rzp_test_localtest',
    RAZORPAY_KEY_SECRET: 'test-secret',
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    RAZORPAY_PREVIEW_TEST_MODE: 'true',
  };
}

function seedPaidWithEntitlement(db: DatabaseSync): { paymentId: number; subscriptionId: number; entitlementId: number } {
  db.prepare(
    `INSERT INTO customer_website_publications
       (website_id, owner_id, public_slug, business_name, website_json, status)
     VALUES ('web_refund_1', 'auth-owner', 'refund-store', 'Refund Store', ?, 'published')`
  ).run(JSON.stringify({ seoTitle: 'Refund Store' }));

  const sub = db.prepare(
    `INSERT INTO tenant_subscriptions
       (website_id, owner_id, plan_code, billing_cycle, status, current_period_end)
     VALUES ('web_refund_1', 'auth-owner', 'starter-website', 'monthly', 'active', datetime('now', '+30 days'))`
  ).run();
  const subscriptionId = Number(sub.lastInsertRowid);

  const payment = db.prepare(
    `INSERT INTO platform_payments
       (website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
        base_amount_inr, amount_inr, razorpay_order_id, razorpay_payment_id,
        status, signature_verified, subscription_id, notes_json)
     VALUES ('web_refund_1', 'auth-owner', 'website_purchase', 'starter-website', 'Starter Website Package',
        'one_time', 2999, 2999, 'order_123', 'pay_123', 'paid', 1, ?, '{}')`
  ).run(subscriptionId);
  const paymentId = Number(payment.lastInsertRowid);

  const entitlement = db.prepare(
    `INSERT INTO tenant_lifetime_entitlements
       (website_id, owner_id, plan_code, entitlement_type, status, source, source_reference)
     VALUES ('web_refund_1', 'auth-owner', 'starter-website', 'one_time_purchase', 'active', 'local_test', 'order_123')`
  ).run();
  const entitlementId = Number(entitlement.lastInsertRowid);

  db.prepare('INSERT INTO platform_payment_entitlements (payment_id, entitlement_id) VALUES (?, ?)').run(
    paymentId,
    entitlementId
  );
  return { paymentId, subscriptionId, entitlementId };
}

function seedSecondTenant(db: DatabaseSync): { paymentId: number; subscriptionId: number; entitlementId: number } {
  db.prepare(
    `INSERT INTO customer_website_publications
       (website_id, owner_id, public_slug, business_name, website_json, status)
     VALUES ('web_refund_2', 'auth-other', 'other-store', 'Other Store', ?, 'published')`
  ).run(JSON.stringify({ seoTitle: 'Other Store' }));

  const sub = db.prepare(
    `INSERT INTO tenant_subscriptions
       (website_id, owner_id, plan_code, billing_cycle, status, current_period_end)
     VALUES ('web_refund_2', 'auth-other', 'starter-website', 'monthly', 'active', datetime('now', '+30 days'))`
  ).run();
  const subscriptionId = Number(sub.lastInsertRowid);

  const payment = db.prepare(
    `INSERT INTO platform_payments
       (website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
        base_amount_inr, amount_inr, razorpay_order_id, razorpay_payment_id,
        status, signature_verified, subscription_id, notes_json)
     VALUES ('web_refund_2', 'auth-other', 'website_purchase', 'starter-website', 'Starter Website Package',
        'one_time', 2999, 2999, 'order_456', 'pay_456', 'paid', 1, ?, '{}')`
  ).run(subscriptionId);
  const paymentId = Number(payment.lastInsertRowid);

  const entitlement = db.prepare(
    `INSERT INTO tenant_lifetime_entitlements
       (website_id, owner_id, plan_code, entitlement_type, status, source, source_reference)
     VALUES ('web_refund_2', 'auth-other', 'starter-website', 'one_time_purchase', 'active', 'local_test', 'order_456')`
  ).run();
  const entitlementId = Number(entitlement.lastInsertRowid);

  db.prepare('INSERT INTO platform_payment_entitlements (payment_id, entitlement_id) VALUES (?, ?)').run(
    paymentId,
    entitlementId
  );
  return { paymentId, subscriptionId, entitlementId };
}

function makeContext(env: any, url: string, token: string | undefined, body: unknown, params: any = {}, method = 'POST'): any {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return {
    request: new Request(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    params,
    waitUntil: (p: Promise<any>) => p,
    next: () => new Response(),
    data: new Map(),
  };
}

function signWebhook(body: string): string {
  return createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex');
}

function makeWebhookContext(env: any, eventType: string, eventId: string, refundAmountPaise = 299900): any {
  const payload = {
    event: eventType,
    payload: {
      refund: {
        entity: {
          id: 'rfnd_test_1',
          payment_id: 'pay_123',
          amount: refundAmountPaise,
          currency: 'INR',
          status: eventType === 'refund.processed' ? 'processed' : 'pending',
        },
      },
      payment: { entity: { id: 'pay_123', order_id: 'order_123', amount: 299900, currency: 'INR', status: 'captured' } },
    },
  };
  const body = JSON.stringify(payload);
  const headers = new Headers({
    'content-type': 'application/json',
    'x-razorpay-signature': signWebhook(body),
    'x-razorpay-event-id': eventId,
  });
  return {
    request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/webhooks/razorpay', {
      method: 'POST',
      headers,
      body,
    }),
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
  const refundModule = await import('../functions/api/payments/platform/[id]/refund.ts');
  const webhookModule = await import('../functions/api/webhooks/razorpay.ts');

  await it('admin refund SUCCESS revokes entitlement and cancels subscription', async () => {
    const { db, d1 } = createD1();
    const ids = seedPaidWithEntitlement(db);
    const env = makeEnv(d1);
    const response = await refundModule.onRequestPost(
      makeContext(
        env,
        `https://${RAZORPAY_PREVIEW_HOST}/api/payments/platform/1/refund`,
        'token-admin',
        {},
        { id: String(ids.paymentId) }
      )
    );
    const body: any = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.refunded, true);
    const payment = db.prepare('SELECT status FROM platform_payments WHERE id = ?').get(ids.paymentId) as any;
    assert.equal(payment.status, 'refunded');
    const sub = db.prepare('SELECT status FROM tenant_subscriptions WHERE id = ?').get(ids.subscriptionId) as any;
    assert.equal(sub.status, 'cancelled');
    const ent = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(ids.entitlementId) as any;
    assert.equal(ent.status, 'revoked');
    const refund = db.prepare("SELECT status FROM refunds WHERE razorpay_refund_id = ?").get(`rv_${ids.paymentId}_2999_1`) as any;
    assert.equal(refund.status, 'processed');
  });

  await it('webhook refund.created does not mark refunded or revoke', async () => {
    const { db, d1 } = createD1();
    const ids = seedPaidWithEntitlement(db);
    const response = await webhookModule.onRequestPost(makeWebhookContext(makeEnv(d1), 'refund.created', 'evt_created_1'));
    assert.equal(response.status, 200);
    const payment = db.prepare('SELECT status FROM platform_payments WHERE id = ?').get(ids.paymentId) as any;
    assert.equal(payment.status, 'paid');
    const ent = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(ids.entitlementId) as any;
    assert.equal(ent.status, 'active');
    const sub = db.prepare('SELECT status FROM tenant_subscriptions WHERE id = ?').get(ids.subscriptionId) as any;
    assert.equal(sub.status, 'active');
  });

  await it('webhook refund.failed does not mark refunded or revoke', async () => {
    const { db, d1 } = createD1();
    const ids = seedPaidWithEntitlement(db);
    const response = await webhookModule.onRequestPost(makeWebhookContext(makeEnv(d1), 'refund.failed', 'evt_failed_1'));
    assert.equal(response.status, 200);
    const payment = db.prepare('SELECT status FROM platform_payments WHERE id = ?').get(ids.paymentId) as any;
    assert.equal(payment.status, 'paid');
    const ent = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(ids.entitlementId) as any;
    assert.equal(ent.status, 'active');
  });

  await it('webhook refund.processed marks refunded and revokes entitlement', async () => {
    const { db, d1 } = createD1();
    const ids = seedPaidWithEntitlement(db);
    const response = await webhookModule.onRequestPost(makeWebhookContext(makeEnv(d1), 'refund.processed', 'evt_processed_1'));
    const body: any = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.matched, true);
    const payment = db.prepare('SELECT status FROM platform_payments WHERE id = ?').get(ids.paymentId) as any;
    assert.equal(payment.status, 'refunded');
    const ent = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(ids.entitlementId) as any;
    assert.equal(ent.status, 'revoked');
    const sub = db.prepare('SELECT status FROM tenant_subscriptions WHERE id = ?').get(ids.subscriptionId) as any;
    assert.equal(sub.status, 'cancelled');
  });

  await it('webhook partial refund.processed does not revoke entitlement', async () => {
    const { db, d1 } = createD1();
    const ids = seedPaidWithEntitlement(db);
    const response = await webhookModule.onRequestPost(
      makeWebhookContext(makeEnv(d1), 'refund.processed', 'evt_partial_1', 100000)
    );
    assert.equal(response.status, 200);
    const ent = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(ids.entitlementId) as any;
    assert.equal(ent.status, 'active');
    const sub = db.prepare('SELECT status FROM tenant_subscriptions WHERE id = ?').get(ids.subscriptionId) as any;
    assert.equal(sub.status, 'active');
  });

  await it('duplicate refund.processed webhook replay is idempotent', async () => {
    const { db, d1 } = createD1();
    const ids = seedPaidWithEntitlement(db);
    const env = makeEnv(d1);
    const first = await webhookModule.onRequestPost(makeWebhookContext(env, 'refund.processed', 'evt_dup_1'));
    assert.equal(first.status, 200);
    const replay = await webhookModule.onRequestPost(makeWebhookContext(env, 'refund.processed', 'evt_dup_1'));
    assert.equal(replay.status, 200);
    const secondEvent = await webhookModule.onRequestPost(makeWebhookContext(env, 'refund.processed', 'evt_dup_2'));
    assert.equal(secondEvent.status, 200);
    const payment = db.prepare('SELECT status FROM platform_payments WHERE id = ?').get(ids.paymentId) as any;
    assert.equal(payment.status, 'refunded');
    const ent = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(ids.entitlementId) as any;
    assert.equal(ent.status, 'revoked');
    const sub = db.prepare('SELECT status FROM tenant_subscriptions WHERE id = ?').get(ids.subscriptionId) as any;
    assert.equal(sub.status, 'cancelled');
  });

  await it('admin refund with pending provider status does not revoke', async () => {
    const { db, d1 } = createD1();
    const ids = seedPaidWithEntitlement(db);
    refundStub.status = 'pending';
    try {
      const response = await refundModule.onRequestPost(
        makeContext(
          makeEnv(d1),
          `https://${RAZORPAY_PREVIEW_HOST}/api/payments/platform/1/refund`,
          'token-admin',
          {},
          { id: String(ids.paymentId) }
        )
      );
      assert.equal(response.status, 200);
      const body: any = await response.json();
      assert.equal(body.refunded, false);
    } finally {
      refundStub.status = 'processed';
    }
    const payment = db.prepare('SELECT status FROM platform_payments WHERE id = ?').get(ids.paymentId) as any;
    assert.equal(payment.status, 'paid');
    const ent = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(ids.entitlementId) as any;
    assert.equal(ent.status, 'active');
    const sub = db.prepare('SELECT status FROM tenant_subscriptions WHERE id = ?').get(ids.subscriptionId) as any;
    assert.equal(sub.status, 'active');
  });

  await it('refund of tenant A leaves tenant B entitlement untouched', async () => {
    const { db, d1 } = createD1();
    const a = seedPaidWithEntitlement(db);
    const b = seedSecondTenant(db);
    const response = await webhookModule.onRequestPost(makeWebhookContext(makeEnv(d1), 'refund.processed', 'evt_iso_1'));
    assert.equal(response.status, 200);
    const entA = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(a.entitlementId) as any;
    assert.equal(entA.status, 'revoked');
    const paymentB = db.prepare('SELECT status FROM platform_payments WHERE id = ?').get(b.paymentId) as any;
    assert.equal(paymentB.status, 'paid');
    const entB = db.prepare('SELECT status FROM tenant_lifetime_entitlements WHERE id = ?').get(b.entitlementId) as any;
    assert.equal(entB.status, 'active');
    const subB = db.prepare('SELECT status FROM tenant_subscriptions WHERE id = ?').get(b.subscriptionId) as any;
    assert.equal(subB.status, 'active');
  });

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
