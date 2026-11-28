// ============================================================================
// VIJAY VISUALS — WEBSITE-PACKAGE ENTITLEMENT REGRESSION SUITE
// Applies the real numbered migrations to a clean in-memory SQLite database and
// exercises the shared, production-facing provisioning helpers. No network,
// no remote D1, no secrets, no payments.
// ============================================================================

import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hasDurableWebsitePackageEntitlement,
  isPaidOneTimeWebsitePackage,
  provisionPaidWebsitePackage,
  provisionRecurringCashfreeSubscription,
  resolveCashfreeWebhookFlowForOrder,
} from '../functions/api/payments/_websitePackageProvisioning';
import {
  checkDurablePackageEntitlement,
  provisionLifetimeEntitlement,
} from '../functions/api/_tenantAccess';
import { deriveDisplayPackageStatus } from '../functions/api/customer/package-status';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(projectRoot, 'cloudflare', 'd1', 'migrations');

let passed = 0;
let failed = 0;

async function it(desc: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    console.log(`  ✓ PASS: ${desc}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${desc}`);
    console.error(`    ${err?.message || err}`);
    failed++;
  }
}

class LocalD1Adapter {
  private db: DatabaseSync;

  constructor() {
    this.db = new DatabaseSync(':memory:');
    this.db.exec('PRAGMA foreign_keys = ON;');
    const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      this.db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
    }
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }

  prepare(sql: string) {
    const db = this.db;
    return {
      bind(...params: any[]) {
        return {
          get<T = any>(): T | undefined {
            return db.prepare(sql).get(...params) as T | undefined;
          },
          all<T = any>(): T[] {
            return db.prepare(sql).all(...params) as T[];
          },
          run(): { success: boolean; meta?: { changes?: number; last_row_id?: number } } {
            const info = db.prepare(sql).run(...params) as any;
            return {
              success: true,
              meta: {
                changes: Number(info?.changes || 0),
                last_row_id: Number(info?.lastInsertRowid || 0),
              },
            };
          },
          async first<T = any>(): Promise<T | null> {
            return (db.prepare(sql).get(...params) as T) || null;
          },
        };
      },
    };
  }
}

const db = new LocalD1Adapter();
const env: any = { DB: db };

function count(sql: string, ...params: any[]): number {
  return Number((db.prepare(sql).bind(...params).get() as any)?.c || 0);
}

function seedWebsite(websiteId: string, ownerId: string, slug: string): void {
  db.prepare(
    `INSERT INTO customer_website_publications
      (website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, '{}', 'unpublished', '', datetime('now'), datetime('now'))`
  )
    .bind(websiteId, ownerId, slug, `Test ${slug}`)
    .run();
}

function seedPaidPlatformPayment(
  websiteId: string,
  ownerId: string,
  orderId: string,
  cfPaymentId: string,
  billingCycle = 'one_time'
): number {
  db.prepare(
    `INSERT INTO platform_payments
      (website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
       base_amount_inr, gst_amount_inr, amount_inr, currency, razorpay_order_id,
       razorpay_payment_id, signature_verified, status, paid_at, created_at, updated_at)
     VALUES (?, ?, 'website_purchase', 'starter-website', 'Starter Website Package', ?,
             2999, 540, 3539, 'INR', ?, ?, 1, 'paid', datetime('now'), datetime('now'), datetime('now'))`
  )
    .bind(websiteId, ownerId, billingCycle, `cf_${orderId}`, cfPaymentId)
    .run();
  return Number(
    (db.prepare('SELECT id FROM platform_payments WHERE razorpay_order_id = ?')
      .bind(`cf_${orderId}`)
      .get() as any)?.id || 0
  );
}

function seedCashfreePayment(
  orderId: string,
  entityType: string,
  websiteId: string,
  ownerId: string,
  cfPaymentId: string
): void {
  db.prepare(
    `INSERT INTO cashfree_payments
      (order_id, cf_order_id, entity_type, reference_id, website_id, user_id,
       base_amount_inr, gst_amount_inr, amount_inr, currency, environment, status,
       cf_payment_id, notes_json, created_at, updated_at)
     VALUES (?, ?, ?, 'starter-website', ?, ?, 2999, 540, 3539, 'INR', 'sandbox', 'PAID',
             ?, '{}', datetime('now'), datetime('now'))`
  )
    .bind(orderId, `cforder_${orderId}`, entityType, websiteId, ownerId, cfPaymentId)
    .run();
}

console.log('--- WEBSITE PACKAGE ENTITLEMENT REGRESSIONS ---');

const ORDER = 'vv_cf_regression_001';
const CF_PAYMENT = '1480204118562838016';
const OWNER = 'owner_regression';
const WEBSITE = 'web_regression';

seedWebsite(WEBSITE, OWNER, 'regression-site');
const paymentId = seedPaidPlatformPayment(WEBSITE, OWNER, ORDER, CF_PAYMENT);
seedCashfreePayment(ORDER, 'platform_package', WEBSITE, OWNER, CF_PAYMENT);

await it('one-time website package classifies correctly even with a corrupted billing cycle', () => {
  assert.equal(
    isPaidOneTimeWebsitePackage({
      entityType: 'platform_package',
      planCode: 'starter-website',
      purpose: 'website_purchase',
      billingCycle: 'monthly',
    }),
    true
  );
  assert.equal(
    isPaidOneTimeWebsitePackage({
      entityType: 'storefront_order',
      planCode: 'starter-website',
      purpose: 'platform_subscription',
      billingCycle: 'monthly',
    }),
    false
  );
});

await it('webhook flow resolves from the persisted platform payment, never seller_order', async () => {
  assert.equal(await resolveCashfreeWebhookFlowForOrder(env, ORDER), 'platform_subscription');
});

await it('one verified payment creates exactly one durable lifetime entitlement and no subscription', async () => {
  const result = await provisionPaidWebsitePackage(env, {
    websiteId: WEBSITE,
    ownerId: OWNER,
    orderId: ORDER,
    cfPaymentId: CF_PAYMENT,
    platformPaymentId: paymentId,
    planCode: 'starter-website',
    entityType: 'platform_package',
    purpose: 'website_purchase',
    billingCycle: 'one_time',
    source: 'cashfree_webhook',
    publishWebsite: false,
  });

  assert.equal(result.handled, true);
  assert.equal(result.oneTimePackage, true);
  assert.ok(result.entitlementId);
  assert.equal(result.published, false);

  assert.equal(
    count(
      `SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements
       WHERE website_id = ? AND owner_id = ? AND plan_code = 'starter-website'
         AND entitlement_type = 'one_time_purchase' AND status = 'active'`,
      WEBSITE,
      OWNER
    ),
    1
  );
  const entitlement = db.prepare(
    `SELECT payment_reference, source_reference, source FROM tenant_lifetime_entitlements WHERE id = ?`
  )
    .bind(result.entitlementId)
    .get() as any;
  assert.equal(entitlement.payment_reference, CF_PAYMENT);
  assert.equal(entitlement.source_reference, CF_PAYMENT);
  assert.equal(entitlement.source, 'cashfree_webhook');
  assert.equal(
    count('SELECT COUNT(*) AS c FROM platform_payment_entitlements WHERE payment_id = ?', paymentId),
    1
  );
  assert.equal(
    count(
      `SELECT COUNT(*) AS c FROM tenant_subscriptions WHERE gateway_subscription_id = ?`,
      CF_PAYMENT
    ),
    0
  );
  assert.equal(
    (db.prepare('SELECT status FROM customer_website_publications WHERE website_id = ?')
      .bind(WEBSITE)
      .get() as any)?.status,
    'unpublished'
  );
});

await it('duplicate webhook/verify replay reuses the same entitlement and publishes only after durability', async () => {
  const replay = await provisionPaidWebsitePackage(env, {
    websiteId: WEBSITE,
    ownerId: OWNER,
    orderId: ORDER,
    cfPaymentId: CF_PAYMENT,
    platformPaymentId: paymentId,
    planCode: 'starter-website',
    entityType: 'platform_package',
    purpose: 'website_purchase',
    billingCycle: 'one_time',
    source: 'cashfree_checkout_verify',
    publishWebsite: true,
  });
  assert.equal(replay.handled, true);
  assert.equal(replay.published, true);

  assert.equal(
    count(
      `SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements
       WHERE website_id = ? AND entitlement_type = 'one_time_purchase' AND status = 'active'`,
      WEBSITE
    ),
    1
  );
  assert.equal(
    count('SELECT COUNT(*) AS c FROM platform_payment_entitlements WHERE payment_id = ?', paymentId),
    1
  );
  assert.equal(
    count(
      'SELECT COUNT(*) AS c FROM tenant_subscriptions WHERE gateway_subscription_id = ?',
      CF_PAYMENT
    ),
    0
  );

  const ordering = db.prepare(
    `SELECT julianday(pub.published_at) >= julianday(le.created_at) AS ordered,
            pub.status, pub.published_at, le.created_at
     FROM customer_website_publications pub
     JOIN tenant_lifetime_entitlements le ON le.website_id = pub.website_id
     WHERE pub.website_id = ? AND le.status = 'active' LIMIT 1`
  )
    .bind(WEBSITE)
    .get() as any;
  assert.equal(ordering.status, 'published');
  assert.equal(ordering.ordered, 1, 'entitlement must exist no later than publication');

  assert.equal(
    await hasDurableWebsitePackageEntitlement(env, {
      websiteId: WEBSITE,
      ownerId: OWNER,
      planCode: 'starter-website',
      cfPaymentId: CF_PAYMENT,
      platformPaymentId: paymentId,
    }),
    true
  );
});

await it('failed provisioning never publishes the website', async () => {
  const failOrder = 'vv_cf_regression_fail';
  const failPayment = '1480204118562838017';
  const failWebsite = 'web_regression_fail';
  seedWebsite(failWebsite, OWNER, 'regression-fail-site');
  seedPaidPlatformPayment(failWebsite, OWNER, failOrder, failPayment);
  seedCashfreePayment(failOrder, 'platform_package', failWebsite, OWNER, failPayment);

  await assert.rejects(
    provisionPaidWebsitePackage(env, {
      websiteId: failWebsite,
      ownerId: OWNER,
      orderId: failOrder,
      cfPaymentId: failPayment,
      platformPaymentId: 0,
      planCode: 'starter-website',
      entityType: 'platform_package',
      purpose: 'website_purchase',
      billingCycle: 'one_time',
      source: 'cashfree_webhook',
      publishWebsite: true,
    }),
    /ledger row is required/
  );

  assert.equal(
    (db.prepare('SELECT status FROM customer_website_publications WHERE website_id = ?')
      .bind(failWebsite)
      .get() as any)?.status,
    'unpublished'
  );
  assert.equal(
    count(
      `SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements WHERE website_id = ?`,
      failWebsite
    ),
    0
  );
});

await it('duplicate webhook event recording is idempotent and keeps the platform flow', async () => {
  const eventId = `PAYMENT_SUCCESS_WEBHOOK:${CF_PAYMENT}`;
  const input = {
    eventId,
    eventType: 'PAYMENT_SUCCESS_WEBHOOK',
    orderId: ORDER,
    cfPaymentId: CF_PAYMENT,
    rawBody: '{"type":"PAYMENT_SUCCESS_WEBHOOK"}',
  };
  const { insertCashfreeWebhookEvent, findCashfreeWebhookEvent } = await import(
    '../functions/api/payments/_websitePackageProvisioning'
  );
  const first = await insertCashfreeWebhookEvent(env, {
    ...input,
    flowType: await resolveCashfreeWebhookFlowForOrder(env, ORDER),
  });
  assert.equal(first.inserted, true);
  assert.equal(
    await findCashfreeWebhookEvent(env, {
      eventId,
      eventType: input.eventType,
      paymentIdentity: CF_PAYMENT,
    }),
    true
  );

  const second = await insertCashfreeWebhookEvent(env, {
    ...input,
    flowType: 'platform_subscription',
  });
  assert.equal(second.inserted, false);
  const row = db.prepare(
    'SELECT flow_type, payment_id_normalized FROM payment_webhook_events WHERE event_id = ?'
  )
    .bind(eventId)
    .get() as any;
  assert.equal(row.flow_type, 'platform_subscription');
  assert.equal(row.payment_id_normalized, CF_PAYMENT);
  assert.equal(count('SELECT COUNT(*) AS c FROM payment_webhook_events'), 1);
});

await it('package status stays inactive with paid payment plus bogus subscription until durable entitlement exists', async () => {
  const pendingWebsite = 'web_regression_pending';
  const pendingPaymentId = '1480204118562838018';
  const pendingOrder = 'vv_cf_regression_pending';
  seedWebsite(pendingWebsite, OWNER, 'regression-pending-site');
  const pendingLedgerId = seedPaidPlatformPayment(pendingWebsite, OWNER, pendingOrder, pendingPaymentId);
  db.prepare(
    `INSERT INTO tenant_subscriptions
      (website_id, owner_id, plan_code, billing_cycle, status, base_amount_inr, gst_amount_inr,
       total_amount_inr, current_period_start, current_period_end, created_at, updated_at)
     VALUES (?, ?, 'starter-website', 'monthly', 'active', 2999, 540, 3539,
             datetime('now'), datetime('now', '+30 days'), datetime('now'), datetime('now'))`
  )
    .bind(pendingWebsite, OWNER)
    .run();

  const before = await checkDurablePackageEntitlement(env, pendingWebsite, OWNER);
  assert.equal(before.hasActiveSubscription, false);
  assert.equal(before.canPublish, false);
  assert.equal(
    deriveDisplayPackageStatus(before, 'paid', {
      plan_code: 'starter-website',
      status: 'active',
      current_period_end: '2999-01-01 00:00:00',
    }),
    'none'
  );

  const provision = await provisionLifetimeEntitlement(env, {
    websiteId: pendingWebsite,
    ownerId: OWNER,
    planCode: 'starter-website',
    entitlementType: 'one_time_purchase',
    source: 'cashfree_checkout_verify',
    sourceReference: pendingPaymentId,
    paymentId: pendingLedgerId,
    paymentReference: pendingPaymentId,
  });
  assert.equal(provision.ok, true);

  const after = await checkDurablePackageEntitlement(env, pendingWebsite, OWNER);
  assert.equal(after.hasActiveSubscription, true);
  assert.equal(after.canPublish, true);
  assert.equal(after.planCode, 'starter-website');
  assert.equal(
    deriveDisplayPackageStatus(after, 'paid', {
      plan_code: 'starter-website',
      status: 'active',
      current_period_end: '2999-01-01 00:00:00',
    }),
    'active'
  );
});

await it('storefront seller orders never enter the website entitlement path', async () => {
  const storeOrder = 'vv_cf_regression_store';
  const storePayment = '1480204118562838019';
  const storeWebsite = 'web_regression_store';
  seedWebsite(storeWebsite, OWNER, 'regression-store-site');
  seedCashfreePayment(storeOrder, 'storefront_order', storeWebsite, OWNER, storePayment);

  assert.equal(await resolveCashfreeWebhookFlowForOrder(env, storeOrder), 'seller_order');
  const result = await provisionPaidWebsitePackage(env, {
    websiteId: storeWebsite,
    ownerId: OWNER,
    orderId: storeOrder,
    cfPaymentId: storePayment,
    platformPaymentId: 0,
    planCode: 'starter-website',
    entityType: 'storefront_order',
    purpose: 'platform_subscription',
    billingCycle: 'monthly',
    source: 'cashfree_webhook',
    publishWebsite: true,
  });
  assert.equal(result.handled, false);
  assert.equal(count('SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements WHERE website_id = ?', storeWebsite), 0);
  assert.equal(count('SELECT COUNT(*) AS c FROM tenant_subscriptions WHERE website_id = ?', storeWebsite), 0);
});

await it('recurring subscriptions remain idempotent and never duplicate per payment', async () => {
  const recurringWebsite = 'web_regression_recurring';
  const recurringPayment = '1480204118562838020';
  seedWebsite(recurringWebsite, OWNER, 'regression-recurring-site');
  const input = {
    websiteId: recurringWebsite,
    ownerId: OWNER,
    planCode: 'business',
    orderId: 'vv_cf_regression_recurring',
    cfPaymentId: recurringPayment,
    baseAmountInr: 1499,
    gstAmountInr: 270,
    amountInr: 1769,
  };
  const first = await provisionRecurringCashfreeSubscription(env, input);
  const second = await provisionRecurringCashfreeSubscription(env, input);
  assert.ok(first.subscriptionId);
  assert.equal(second.subscriptionId, first.subscriptionId);
  assert.equal(
    count(
      'SELECT COUNT(*) AS c FROM tenant_subscriptions WHERE gateway_subscription_id = ?',
      recurringPayment
    ),
    1
  );
  const row = db.prepare('SELECT idempotency_key FROM tenant_subscriptions WHERE id = ?')
    .bind(first.subscriptionId)
    .get() as any;
  assert.equal(row.idempotency_key, `cf_sub:${input.orderId}:${recurringPayment}`);
});

console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
