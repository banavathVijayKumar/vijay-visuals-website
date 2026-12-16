// ============================================================================
// VIJAY VISUALS — WEBSITE-PACKAGE ENTITLEMENT REGRESSION SUITE
// Applies the real numbered migrations to a clean in-memory SQLite database and
// exercises the shared, production-facing provisioning helpers. No network,
// no remote D1, no secrets, no payments.
// ============================================================================

import assert from 'node:assert';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hasDurableWebsitePackageEntitlement,
  isPaidOneTimeWebsitePackage,
  provisionPaidWebsitePackage,
  provisionRecurringSubscription,
  resolveWebhookFlowForOrder,
} from '../functions/api/payments/_websitePackageProvisioning';
import {
  checkDurablePackageEntitlement,
  provisionLifetimeEntitlement,
} from '../functions/api/_tenantAccess';
import { deriveDisplayPackageStatus } from '../functions/api/customer/package-status';
import {
  buildPackageActivationIdempotencyKey,
  sendPackageActivationEmail,
} from '../functions/api/payments/_packageActivationEmail';
import { onRequestPost as razorpayWebhook } from '../functions/api/webhooks/razorpay';
import { onRequestPost as razorpayVerify } from '../functions/api/razorpay/verify';
import { onRequestPost as customerPackageActivation } from '../functions/api/customer/package-activation';
import { onRequestGet as customerPackageStatus } from '../functions/api/customer/package-status';
import { RAZORPAY_PREVIEW_BRANCH, RAZORPAY_PREVIEW_HOST } from '../functions/api/razorpay/_shared';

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
    console.error(`    ${err?.stack || err?.message || err}`);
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
          all<T = any>() {
            return Promise.resolve({
              results: db.prepare(sql).all(...params) as T[],
              success: true,
            });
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
  razorpayPaymentId: string,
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
    .bind(websiteId, ownerId, billingCycle, `rzp_${orderId}`, razorpayPaymentId)
    .run();
  return Number(
    (db.prepare('SELECT id FROM platform_payments WHERE razorpay_order_id = ?')
      .bind(`rzp_${orderId}`)
      .get() as any)?.id || 0
  );
}

function seedCreatedPlatformPayment(
  websiteId: string,
  ownerId: string,
  orderId: string
): number {
  db.prepare(
    `INSERT INTO platform_payments
      (website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
       base_amount_inr, setup_fee_inr, gst_amount_inr, amount_inr, currency,
       razorpay_order_id, signature_verified, status, notes_json, created_at, updated_at)
     VALUES (?, ?, 'website_purchase', 'starter-website', 'Starter Website Package', 'one_time',
             2999, 0, 540, 3539, 'INR', ?, 0, 'created', '{}', datetime('now'), datetime('now'))`
  )
    .bind(websiteId, ownerId, `rzp_${orderId}`)
    .run();
  return Number(
    (db.prepare('SELECT id FROM platform_payments WHERE razorpay_order_id = ?')
      .bind(`rzp_${orderId}`)
      .get() as any)?.id || 0
  );
}

function seedUser(userId: string, email: string, fullName = 'Regression Customer'): void {
  db.prepare(
    `INSERT INTO vv_users
      (id, auth_provider, auth_subject, email, full_name, role, status, created_at, updated_at)
     VALUES (?, 'supabase', ?, ?, ?, 'customer', 'active', datetime('now'), datetime('now'))`
  )
    .bind(userId, userId, email, fullName)
    .run();
}

const TEST_KEY_ID = 'rzp_test_local_mock_only';
const TEST_KEY_SECRET = 'local_mock_key_secret_not_real';
const TEST_WEBHOOK_SECRET = 'local_mock_webhook_secret_not_real';

function hmacHex(secret: string, message: string): string {
  return createHmac('sha256', secret).update(message).digest('hex');
}

function packageWebhookBody(eventId: string, orderKey: string, paymentId: string): string {
  return JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: orderKey,
          amount: 353900,
          currency: 'INR',
          status: 'captured',
        },
      },
    },
    event_id: eventId,
  });
}

async function postPackageWebhook(
  webhookEnv: any,
  eventId: string,
  orderKey: string,
  paymentId: string
): Promise<Response> {
  const raw = packageWebhookBody(eventId, orderKey, paymentId);
  return razorpayWebhook({
    request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': hmacHex(TEST_WEBHOOK_SECRET, raw),
        'x-razorpay-event-id': eventId,
      },
      body: raw,
    }),
    env: webhookEnv,
    params: {},
    next: async () => new Response(null, { status: 204 }),
  } as any);
}

console.log('--- WEBSITE PACKAGE ENTITLEMENT REGRESSIONS ---');

const ORDER = 'vv_cf_regression_001';
const CF_PAYMENT = '1480204118562838016';
const OWNER = 'owner_regression';
const WEBSITE = 'web_regression';

seedWebsite(WEBSITE, OWNER, 'regression-site');
const paymentId = seedPaidPlatformPayment(WEBSITE, OWNER, ORDER, CF_PAYMENT);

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
  assert.equal(await resolveWebhookFlowForOrder(env, 'rzp_' + ORDER), 'platform_subscription');
});

await it('one verified payment creates exactly one durable lifetime entitlement and no subscription', async () => {
  const result = await provisionPaidWebsitePackage(env, {
    websiteId: WEBSITE,
    ownerId: OWNER,
    orderId: ORDER,
    razorpayPaymentId: CF_PAYMENT,
    platformPaymentId: paymentId,
    planCode: 'starter-website',
    entityType: 'platform_package',
    purpose: 'website_purchase',
    billingCycle: 'one_time',
    source: 'razorpay_webhook',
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
  assert.equal(entitlement.source, 'razorpay_webhook');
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
    razorpayPaymentId: CF_PAYMENT,
    platformPaymentId: paymentId,
    planCode: 'starter-website',
    entityType: 'platform_package',
    purpose: 'website_purchase',
    billingCycle: 'one_time',
    source: 'razorpay_checkout_verify',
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
    razorpayPaymentId: CF_PAYMENT,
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

  await assert.rejects(
    provisionPaidWebsitePackage(env, {
      websiteId: failWebsite,
      ownerId: OWNER,
      orderId: failOrder,
      razorpayPaymentId: failPayment,
      platformPaymentId: 0,
      planCode: 'starter-website',
      entityType: 'platform_package',
      purpose: 'website_purchase',
      billingCycle: 'one_time',
      source: 'razorpay_webhook',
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
    razorpayPaymentId: CF_PAYMENT,
    rawBody: '{"type":"PAYMENT_SUCCESS_WEBHOOK"}',
  };
  const { insertWebhookEvent, findWebhookEvent } = await import(
    '../functions/api/payments/_websitePackageProvisioning'
  );
  const first = await insertWebhookEvent(env, {
    ...input,
    flowType: await resolveWebhookFlowForOrder(env, 'rzp_' + ORDER),
  });
  assert.equal(first.inserted, true);
  assert.equal(
    await findWebhookEvent(env, {
      eventId,
      eventType: input.eventType,
      paymentIdentity: CF_PAYMENT,
    }),
    true
  );

  const second = await insertWebhookEvent(env, {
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
    source: 'razorpay_checkout_verify',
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

  assert.equal(await resolveWebhookFlowForOrder(env, storeOrder), 'seller_order');
  const result = await provisionPaidWebsitePackage(env, {
    websiteId: storeWebsite,
    ownerId: OWNER,
    orderId: storeOrder,
    razorpayPaymentId: storePayment,
    platformPaymentId: 0,
    planCode: 'starter-website',
    entityType: 'storefront_order',
    purpose: 'platform_subscription',
    billingCycle: 'monthly',
    source: 'razorpay_webhook',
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
    razorpayPaymentId: recurringPayment,
    baseAmountInr: 1499,
    gstAmountInr: 270,
    amountInr: 1769,
  };
  const first = await provisionRecurringSubscription(env, input);
  const second = await provisionRecurringSubscription(env, input);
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
  assert.equal(row.idempotency_key, `rzp_sub:${input.orderId}:${recurringPayment}`);
});

// ----------------------------------------------------------------------------
// PACKAGE ACTIVATION EMAIL REGRESSIONS
// No real provider, Supabase, OTP or payment request is made. Resend and
// Supabase auth are mocked locally so the tests stay deterministic.
// ----------------------------------------------------------------------------

const originalFetch = globalThis.fetch;
let resendMode: 'success' | 'failure' = 'success';
let resendCalls = 0;
let authUserId = '';

globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : (input as Request).url;

  if (url === 'https://api.resend.com/emails') {
    resendCalls += 1;
    if (resendMode === 'failure') {
      return new Response(JSON.stringify({ message: 'mock resend failure' }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ id: `resend_mock_${resendCalls}` }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }

  if (url.includes('/auth/v1/user')) {
    return new Response(
      JSON.stringify({
        id: authUserId,
        email: `${authUserId}@example.invalid`,
        email_confirmed_at: '2026-01-01T00:00:00.000Z',
        user_metadata: { full_name: 'Regression Customer' },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }

  if (url.includes('/rest/v1/profiles')) {
    return new Response(
      JSON.stringify([{ id: authUserId, role: 'customer', full_name: 'Regression Customer' }]),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }

  throw new Error(`Unexpected fetch in package activation regression: ${url}`);
}) as typeof fetch;

const emailEnv: any = {
  ...env,
  RAZORPAY_KEY_ID: TEST_KEY_ID,
  RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
  CF_PAGES_BRANCH: RAZORPAY_PREVIEW_BRANCH,
  APP_BASE_URL: `https://${RAZORPAY_PREVIEW_HOST}`,
  RESEND_API_KEY: 'resend_mock_key_not_real',
  VITE_SUPABASE_URL: 'https://mock-preview-supabase.invalid',
  VITE_SUPABASE_ANON_KEY: 'mock_anon_key_not_real',
};

try {
  seedUser(OWNER, 'owner_regression@example.invalid');

  await it('package activation email sends exactly one message per payment', async () => {
    resendMode = 'success';
    resendCalls = 0;
    const input = {
      ownerId: OWNER,
      websiteId: WEBSITE,
      platformPaymentId: paymentId,
      orderId: ORDER,
      paymentId: CF_PAYMENT,
      planCode: 'starter-website',
      planName: 'Starter Website Package',
      amountInr: 3539,
      gstAmountInr: 540,
      entitlementId: 1,
      appBaseUrl: emailEnv.APP_BASE_URL,
    };
    const first = await sendPackageActivationEmail(emailEnv, input);
    const second = await sendPackageActivationEmail(emailEnv, input);
    assert.equal(first.status, 'sent');
    assert.equal(second.status, 'sent');
    assert.equal(resendCalls, 1, 'Only one provider delivery is attempted');
    assert.equal(
      count(
        'SELECT COUNT(*) AS c FROM notification_logs WHERE idempotency_key = ?',
        buildPackageActivationIdempotencyKey(input)
      ),
      1
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM notification_logs
         WHERE idempotency_key = ? AND delivery_status = 'sent'`,
        buildPackageActivationIdempotencyKey(input)
      ),
      1
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM vv_audit_log
         WHERE action = 'package_activation_email_sent' AND entity_id = ?`,
        String(paymentId)
      ),
      1
    );
  });

  await it('concurrent activation email attempts are serialized by an atomic claim', async () => {
    const raceUser = 'owner_email_race';
    const raceWebsite = 'web_email_race';
    const raceOrder = 'rzp_vv_email_race_order';
    const racePayment = 'pay_email_race';
    seedUser(raceUser, 'owner_email_race@example.invalid');
    seedWebsite(raceWebsite, raceUser, 'email-race-site');
    const raceLedgerId = seedPaidPlatformPayment(
      raceWebsite,
      raceUser,
      'vv_email_race_order',
      racePayment
    );

    resendMode = 'success';
    resendCalls = 0;

    const input = {
      ownerId: raceUser,
      websiteId: raceWebsite,
      platformPaymentId: raceLedgerId,
      orderId: raceOrder,
      paymentId: racePayment,
      planCode: 'starter-website',
      planName: 'Starter Website Package',
      amountInr: 3539,
      gstAmountInr: 540,
      entitlementId: null,
      appBaseUrl: emailEnv.APP_BASE_URL,
    };
    const key = buildPackageActivationIdempotencyKey(input);

    const [left, right] = await Promise.all([
      sendPackageActivationEmail(emailEnv, input),
      sendPackageActivationEmail(emailEnv, input),
    ]);

    assert.equal(resendCalls, 1, 'Exactly one concurrent attempt reaches the provider');
    assert.equal(
      [left.status, right.status].filter((status) => status === 'sent').length,
      1,
      'At least one concurrent attempt reports a successful send'
    );
    assert.equal(
      [left.status, right.status].filter(
        (status) => status === 'skipped' || status === 'sent'
      ).length,
      2,
      'The losing concurrent attempt is never a provider failure'
    );
    assert.equal(
      count('SELECT COUNT(*) AS c FROM email_delivery_claims WHERE idempotency_key = ?', key),
      1,
      'Only one durable delivery claim exists'
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM email_delivery_claims
         WHERE idempotency_key = ? AND status = 'sent'`,
        key
      ),
      1,
      'The winning delivery claim is recorded as sent'
    );
    assert.equal(
      count('SELECT COUNT(*) AS c FROM notification_logs WHERE idempotency_key = ?', key),
      1,
      'Only one notification log row exists'
    );
  });

  await it('concurrent distinct webhook events activate and email exactly once', async () => {
    const raceUser = 'owner_webhook_race';
    const raceWebsite = 'web_webhook_race';
    const raceOrderKey = 'rzp_vv_webhook_race_order';
    const racePayment = 'pay_webhook_race';
    seedUser(raceUser, 'owner_webhook_race@example.invalid');
    seedWebsite(raceWebsite, raceUser, 'webhook-race-site');
    const raceLedgerId = seedCreatedPlatformPayment(
      raceWebsite,
      raceUser,
      'vv_webhook_race_order'
    );

    resendMode = 'success';
    resendCalls = 0;

    const [left, right] = await Promise.all([
      postPackageWebhook(emailEnv, 'evt_webhook_race_a', raceOrderKey, racePayment),
      postPackageWebhook(emailEnv, 'evt_webhook_race_b', raceOrderKey, racePayment),
    ]);
    const leftBody = (await left.json()) as Record<string, any>;
    const rightBody = (await right.json()) as Record<string, any>;

    assert.equal(left.status, 200);
    assert.equal(right.status, 200);
    assert.equal(
      [leftBody, rightBody].filter((body) => body.entitlementApplied === true).length,
      1,
      'Exactly one concurrent webhook applies the entitlement'
    );
    assert.equal(resendCalls, 1, 'Concurrent webhooks send exactly one activation email');
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements
         WHERE website_id = ? AND status = 'active'`,
        raceWebsite
      ),
      1
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM vv_audit_log
         WHERE action = 'package_activation_email_sent' AND entity_id = ?`,
        String(raceLedgerId)
      ),
      1
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM notification_logs
         WHERE event_type = 'package_activation' AND idempotency_key LIKE ?`,
        `package_activation:${raceLedgerId}:%`
      ),
      1
    );
  });

  await it('email failure is audited separately and never reverses payment or entitlement', async () => {
    const failUser = 'owner_email_fail';
    const failWebsite = 'web_email_fail';
    const failOrderKey = 'rzp_vv_email_fail_order';
    const failPayment = 'pay_email_fail';
    seedUser(failUser, 'owner_email_fail@example.invalid');
    seedWebsite(failWebsite, failUser, 'email-fail-site');
    const failLedgerId = seedCreatedPlatformPayment(failWebsite, failUser, 'vv_email_fail_order');

    resendMode = 'failure';
    resendCalls = 0;
    const response = await postPackageWebhook(emailEnv, 'evt_email_fail', failOrderKey, failPayment);
    const body = (await response.json()) as Record<string, any>;

    assert.equal(response.status, 200);
    assert.equal(body.entitlementApplied, true);
    assert.equal(body.activationEmail, 'failed');
    assert.equal(resendCalls, 1);
    assert.equal(
      (db.prepare('SELECT status FROM platform_payments WHERE razorpay_order_id = ?')
        .bind(failOrderKey)
        .get() as any)?.status,
      'paid',
      'Email failure must not undo the paid ledger transition'
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements
         WHERE website_id = ? AND owner_id = ? AND status = 'active'`,
        failWebsite,
        failUser
      ),
      1,
      'Email failure must not undo the durable entitlement'
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM notification_logs
         WHERE event_type = 'package_activation' AND delivery_status = 'failed'`,
      ),
      1
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM vv_audit_log
         WHERE action = 'package_activation_email_failed' AND entity_id = ?`,
        String(
          (db.prepare('SELECT id FROM platform_payments WHERE razorpay_order_id = ?')
            .bind(failOrderKey)
            .get() as any)?.id
        )
      ),
      1
    );

    // The SAME Razorpay event id must retry a failed activation email. No new
    // event id is required, and the stable idempotency key updates the same log
    // row without duplicating the ledger or the durable entitlement.
    resendMode = 'success';
    const retry = await postPackageWebhook(
      emailEnv,
      'evt_email_fail',
      failOrderKey,
      failPayment
    );
    const retryBody = (await retry.json()) as Record<string, any>;
    assert.equal(retry.status, 200);
    assert.equal(retryBody.duplicate, true);
    assert.equal(retryBody.activationEmail, 'sent');
    assert.equal(resendCalls, 2, 'One failed attempt plus one successful retry');
    assert.equal(
      (db.prepare('SELECT status FROM platform_payments WHERE razorpay_order_id = ?')
        .bind(failOrderKey)
        .get() as any)?.status,
      'paid'
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements
         WHERE website_id = ? AND owner_id = ? AND status = 'active'`,
        failWebsite,
        failUser
      ),
      1
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM notification_logs
         WHERE event_type = 'package_activation'
           AND idempotency_key = ? AND delivery_status = 'sent'`,
        buildPackageActivationIdempotencyKey({
          platformPaymentId: failLedgerId,
          orderId: failOrderKey,
          paymentId: failPayment,
        })
      ),
      1,
      'A retry reuses the same notification row and marks it sent'
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM notification_logs
         WHERE event_type = 'package_activation' AND idempotency_key = ?`,
        buildPackageActivationIdempotencyKey({
          platformPaymentId: failLedgerId,
          orderId: failOrderKey,
          paymentId: failPayment,
        })
      ),
      1,
      'A retry never creates a second notification row'
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM vv_audit_log
         WHERE action = 'package_activation_email_sent' AND entity_id = ?`,
        String(failLedgerId)
      ),
      1
    );

    // Once the same-event retry succeeds, any later distinct event stays
    // idempotent and never resends the successful email.
    const afterSuccess = await postPackageWebhook(
      emailEnv,
      'evt_email_fail_other',
      failOrderKey,
      failPayment
    );
    const afterSuccessBody = (await afterSuccess.json()) as Record<string, any>;
    assert.equal(afterSuccess.status, 200);
    assert.equal(afterSuccessBody.duplicate, true);
    assert.equal(afterSuccessBody.activationEmail, 'sent');
    assert.equal(resendCalls, 2, 'A later distinct event does not resend a successful email');
  });

  await it('verify/webhook race sends no email on verify and exactly one on webhook', async () => {
    const okUser = 'owner_email_ok';
    const okWebsite = 'web_email_ok';
    const okOrderKey = 'rzp_vv_email_ok_order';
    const okPayment = 'pay_email_ok';
    seedUser(okUser, 'owner_email_ok@example.invalid');
    seedWebsite(okWebsite, okUser, 'email-ok-site');
    const okLedgerId = seedCreatedPlatformPayment(okWebsite, okUser, 'vv_email_ok_order');

    resendMode = 'success';
    resendCalls = 0;
    authUserId = okUser;

    const verifyResponse = await razorpayVerify({
      request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: 'Bearer mock_preview_session',
        },
        body: JSON.stringify({
          razorpay_order_id: okOrderKey,
          razorpay_payment_id: okPayment,
          razorpay_signature: hmacHex(TEST_KEY_SECRET, `${okOrderKey}|${okPayment}`),
        }),
      }),
      env: emailEnv,
      params: {},
      next: async () => new Response(null, { status: 204 }),
    } as any);
    const verifyBody = (await verifyResponse.json()) as Record<string, any>;
    assert.equal(verifyResponse.status, 200);
    assert.equal(verifyBody.entitlement, 'unchanged');
    assert.equal(resendCalls, 0, 'Verify must never send the activation email');
    assert.equal(
      (db.prepare('SELECT status FROM platform_payments WHERE razorpay_order_id = ?')
        .bind(okOrderKey)
        .get() as any)?.status,
      'created',
      'Verify must never mark the order PAID'
    );

    const webhookResponse = await postPackageWebhook(emailEnv, 'evt_email_ok_1', okOrderKey, okPayment);
    const webhookBody = (await webhookResponse.json()) as Record<string, any>;
    assert.equal(webhookResponse.status, 200);
    assert.equal(webhookBody.entitlementApplied, true);
    assert.equal(webhookBody.activationEmail, 'sent');
    assert.equal(resendCalls, 1, 'Webhook sends exactly one activation email');
    assert.equal(
      (db.prepare('SELECT status FROM platform_payments WHERE razorpay_order_id = ?')
        .bind(okOrderKey)
        .get() as any)?.status,
      'paid'
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements
         WHERE website_id = ? AND status = 'active'`,
        okWebsite
      ),
      1
    );

    const duplicateEvent = await postPackageWebhook(emailEnv, 'evt_email_ok_1', okOrderKey, okPayment);
    const duplicateEventBody = (await duplicateEvent.json()) as Record<string, any>;
    assert.equal(duplicateEventBody.duplicate, true);
    assert.equal(resendCalls, 1, 'Duplicate event id does not resend the email');

    const duplicatePayment = await postPackageWebhook(emailEnv, 'evt_email_ok_2', okOrderKey, okPayment);
    const duplicatePaymentBody = (await duplicatePayment.json()) as Record<string, any>;
    assert.equal(duplicatePaymentBody.duplicate, true);
    assert.equal(resendCalls, 1, 'Same payment under a new event id does not resend the email');
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM notification_logs
         WHERE event_type = 'package_activation' AND idempotency_key LIKE ?`,
        `package_activation:${String(okLedgerId)}:%`
      ),
      1
    );
  });

  await it('pre-website tpl-* order rejects mismatched webhook amount/currency/order and never activates from frontend', async () => {
    const tplUser = 'owner_tpl_preweb_reject';
    const tplOrder = 'order_tpl_reject_1';
    const tplPayment = 'pay_tpl_reject_1';
    seedUser(tplUser, 'owner_tpl_reject@example.invalid');
    db.prepare(
      `INSERT INTO platform_payments (
        website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
        base_amount_inr, setup_fee_inr, gst_amount_inr, amount_inr, currency,
        razorpay_mode, razorpay_order_id, signature_verified, status, notes_json,
        created_at, updated_at
      ) VALUES (
        NULL, ?, 'website_purchase', 'tpl-photography-studio', 'Starter Package — photography-studio',
        'one_time', 2999, 0, 0, 2999, 'INR', 'test', ?, 0, 'created', ?,
        datetime('now'), datetime('now')
      )`
    )
      .bind(
        tplUser,
        tplOrder,
        JSON.stringify({
          templateId: 'photography-studio',
          customization: JSON.stringify({
            templateId: 'photography-studio',
            businessName: 'Reject Photo Co',
            packageCode: 'starter-website',
            planCode: 'tpl-photography-studio',
          }),
        })
      )
      .run();

    authUserId = tplUser;

    // 1. Frontend signature verify never activates or creates a website.
    const verifyRes = await razorpayVerify({
      request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: 'Bearer mock_preview_session',
        },
        body: JSON.stringify({
          razorpay_order_id: tplOrder,
          razorpay_payment_id: tplPayment,
          razorpay_signature: hmacHex(TEST_KEY_SECRET, `${tplOrder}|${tplPayment}`),
        }),
      }),
      env: emailEnv,
      params: {},
      next: async () => new Response(null, { status: 204 }),
    } as any);
    assert.equal(verifyRes.status, 200);
    assert.equal(((await verifyRes.json()) as any).entitlement, 'unchanged');

    // 2. Activation check before webhook stays pending.
    const preActRes = await customerPackageActivation({
      request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/customer/package-activation`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: 'Bearer mock_preview_session',
        },
        body: JSON.stringify({ razorpayOrderId: tplOrder, razorpayPaymentId: tplPayment }),
      }),
      env: emailEnv,
      params: {},
      next: async () => new Response(null, { status: 204 }),
    } as any);
    const preActBody = (await preActRes.json()) as any;
    assert.equal(preActBody.activated, false);
    assert.equal(preActBody.activationStatus, 'payment_pending_verification');

    // 3. Package status before webhook reports pending, never active.
    const preStatusRes = await customerPackageStatus({
      request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/customer/package-status`, {
        method: 'GET',
        headers: { Authorization: 'Bearer mock_preview_session' },
      }),
      env: emailEnv,
      params: {},
      next: async () => new Response(null, { status: 204 }),
    } as any);
    const preStatusBody = (await preStatusRes.json()) as any;
    assert.equal(preStatusBody.packageStatus, 'pending');
    assert.equal(preStatusBody.canPublish, false);

    // 4. Signed webhook with wrong amount, currency, or mismatched order id is rejected (409).
    const postRawWebhook = async (evtId: string, payloadObj: Record<string, unknown>) => {
      const raw = JSON.stringify(payloadObj);
      return razorpayWebhook({
        request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/webhooks/razorpay`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': hmacHex(TEST_WEBHOOK_SECRET, raw),
            'x-razorpay-event-id': evtId,
          },
          body: raw,
        }),
        env: emailEnv,
        params: {},
        next: async () => new Response(null, { status: 204 }),
      } as any);
    };

    const badAmountRes = await postRawWebhook('evt_tpl_bad_amt', {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: tplPayment, order_id: tplOrder, amount: 100, currency: 'INR', status: 'captured' },
        },
      },
    });
    assert.equal(badAmountRes.status, 409);
    assert.equal(((await badAmountRes.json()) as any).reason, 'amount_mismatch');

    const badCurrencyRes = await postRawWebhook('evt_tpl_bad_cur', {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: tplPayment, order_id: tplOrder, amount: 299900, currency: 'USD', status: 'captured' },
        },
      },
    });
    assert.equal(badCurrencyRes.status, 409);
    assert.equal(((await badCurrencyRes.json()) as any).reason, 'currency_mismatch');

    const badOrderRes = await postRawWebhook('evt_tpl_bad_ord', {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: tplPayment, order_id: tplOrder, amount: 299900, currency: 'INR', status: 'captured' },
        },
        order: { entity: { id: 'order_different_mismatch', amount: 299900, currency: 'INR' } },
      },
    });
    assert.equal(badOrderRes.status, 409);
    assert.equal(((await badOrderRes.json()) as any).reason, 'order_payload_mismatch');

    assert.equal(
      count('SELECT COUNT(*) AS c FROM customer_website_publications WHERE owner_id = ?', tplUser),
      0
    );
    assert.equal(
      count('SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements WHERE owner_id = ?', tplUser),
      0
    );
  });

  await it('signed payment.captured webhook for pre-website tpl-* creates draft website, provisions entitlement, updates dashboard, and stays idempotent on replay', async () => {
    const tplUser = 'owner_tpl_preweb_ok';
    const tplOrder = 'order_tpl_ok_1';
    const tplPayment = 'pay_tpl_ok_1';
    seedUser(tplUser, 'owner_tpl_ok@example.invalid');
    const insertRes = db.prepare(
      `INSERT INTO platform_payments (
        website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
        base_amount_inr, setup_fee_inr, gst_amount_inr, amount_inr, currency,
        razorpay_mode, razorpay_order_id, signature_verified, status, notes_json,
        created_at, updated_at
      ) VALUES (
        NULL, ?, 'website_purchase', 'tpl-hospital-clinic', 'Gold Package — hospital-clinic',
        'one_time', 7999, 0, 0, 7999, 'INR', 'test', ?, 0, 'created', ?,
        datetime('now'), datetime('now')
      )`
    )
      .bind(
        tplUser,
        tplOrder,
        JSON.stringify({
          gateway: 'razorpay_test',
          plan_code: 'tpl-hospital-clinic',
          customization: JSON.stringify({
            templateId: 'hospital-clinic',
            businessName: 'Prana Preview Clinic',
            packageCode: 'business-website',
            planCode: 'tpl-hospital-clinic',
          }),
        })
      )
      .run();
    const tplLedgerId = Number(insertRes.meta?.last_row_id || 0);

    resendMode = 'success';
    resendCalls = 0;
    authUserId = tplUser;

    const sendSignedWebhook = async (evtId: string, eventName: 'payment.captured' | 'order.paid') => {
      const raw = JSON.stringify({
        event: eventName,
        payload: {
          payment: {
            entity: { id: tplPayment, order_id: tplOrder, amount: 799900, currency: 'INR', status: 'captured' },
          },
          ...(eventName === 'order.paid'
            ? { order: { entity: { id: tplOrder, amount: 799900, currency: 'INR', status: 'paid' } } }
            : {}),
        },
        event_id: evtId,
      });
      return razorpayWebhook({
        request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/webhooks/razorpay`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-razorpay-signature': hmacHex(TEST_WEBHOOK_SECRET, raw),
            'x-razorpay-event-id': evtId,
          },
          body: raw,
        }),
        env: emailEnv,
        params: {},
        next: async () => new Response(null, { status: 204 }),
      } as any);
    };

    const webhookRes = await sendSignedWebhook('evt_tpl_capture_1', 'payment.captured');
    const webhookBody = (await webhookRes.json()) as Record<string, any>;
    assert.equal(webhookRes.status, 200);
    assert.equal(webhookBody.entitlementApplied, true);
    assert.equal(webhookBody.activationEmail, 'sent');
    assert.equal(resendCalls, 1);

    const ledgerRow = db
      .prepare('SELECT website_id, status, signature_verified FROM platform_payments WHERE id = ?')
      .bind(tplLedgerId)
      .get() as any;
    assert.equal(ledgerRow?.status, 'paid');
    assert.equal(Number(ledgerRow?.signature_verified), 1);
    assert.ok(String(ledgerRow?.website_id || '').startsWith(`tpl_${tplLedgerId}_`));

    const provisionedSiteId = String(ledgerRow.website_id);
    assert.equal(
      count('SELECT COUNT(*) AS c FROM customer_website_publications WHERE website_id = ? AND owner_id = ?', provisionedSiteId, tplUser),
      1
    );
    assert.equal(
      count(
        `SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements
         WHERE website_id = ? AND owner_id = ? AND plan_code = 'tpl-hospital-clinic' AND entitlement_type = 'one_time_purchase' AND status = 'active'`,
        provisionedSiteId,
        tplUser
      ),
      1
    );

    // Package activation check confirms webhook-backed activation cleanly.
    const actRes = await customerPackageActivation({
      request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/customer/package-activation`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: 'Bearer mock_preview_session',
        },
        body: JSON.stringify({ razorpayOrderId: tplOrder, razorpayPaymentId: tplPayment }),
      }),
      env: emailEnv,
      params: {},
      next: async () => new Response(null, { status: 204 }),
    } as any);
    const actBody = (await actRes.json()) as any;
    assert.equal(actRes.status, 200);
    assert.equal(actBody.activated, true);
    assert.equal(actBody.activationStatus, 'active');
    assert.equal(actBody.websiteId, provisionedSiteId);

    // Dashboard package status reports active durable entitlement & package details.
    const statusRes = await customerPackageStatus({
      request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/customer/package-status`, {
        method: 'GET',
        headers: { Authorization: 'Bearer mock_preview_session' },
      }),
      env: emailEnv,
      params: {},
      next: async () => new Response(null, { status: 204 }),
    } as any);
    const statusBody = (await statusRes.json()) as any;
    assert.equal(statusRes.status, 200);
    assert.equal(statusBody.packageStatus, 'active');
    assert.equal(statusBody.canPublish, true);
    assert.equal(statusBody.planCode, 'tpl-hospital-clinic');
    assert.equal(statusBody.websiteId, provisionedSiteId);
    assert.equal(statusBody.billingCycle, 'one_time');

    // Duplicate webhook replay (same event_id + distinct order.paid event_id) is strictly idempotent.
    const replaySame = await sendSignedWebhook('evt_tpl_capture_1', 'payment.captured');
    const replaySameBody = (await replaySame.json()) as any;
    assert.equal(replaySameBody.duplicate, true);

    const replayOrderPaid = await sendSignedWebhook('evt_tpl_order_paid_2', 'order.paid');
    const replayOrderPaidBody = (await replayOrderPaid.json()) as any;
    assert.equal(replayOrderPaidBody.duplicate, true);
    assert.equal(replayOrderPaidBody.reason, 'payment_already_entitled');
    assert.equal(resendCalls, 1);

    assert.equal(
      count('SELECT COUNT(*) AS c FROM customer_website_publications WHERE owner_id = ?', tplUser),
      1
    );
    assert.equal(
      count('SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements WHERE owner_id = ?', tplUser),
      1
    );
  });

  await it('already-paid order with zero webhook history records once and stays concurrency-safe and idempotent', async () => {
    const recUser = 'owner_recovered_paid';
    const recWebsite = 'web_recovered_paid';
    const recOrderSlug = 'recovered_paid_only';
    const recOrder = `rzp_${recOrderSlug}`;
    const recPayment = 'pay_recovered_paid_only';
    const paidAtOriginal = '2026-12-14 18:43:04';

    seedUser(recUser, 'recovered_owner@example.invalid');
    seedWebsite(recWebsite, recUser, 'recovered-paid-site');
    const recLedgerId = seedPaidPlatformPayment(recWebsite, recUser, recOrderSlug, recPayment);
    db.prepare('UPDATE platform_payments SET paid_at = ? WHERE id = ?')
      .bind(paidAtOriginal, recLedgerId)
      .run();
    await provisionPaidWebsitePackage(emailEnv, {
      entityType: 'platform_package',
      purpose: 'website_purchase',
      billingCycle: 'one_time',
      planCode: 'starter-website',
      referenceId: 'starter-website',
      websiteId: recWebsite,
      ownerId: recUser,
      orderId: recOrder,
      razorpayPaymentId: recPayment,
      platformPaymentId: recLedgerId,
      source: 'test_recovery_seed',
      publishWebsite: false,
    });

    const postPaidWebhook = async (
      evtId: string,
      eventName: 'payment.captured' | 'order.paid',
      opts: { sig?: string | null; amount?: number } = {}
    ) => {
      const raw = JSON.stringify({
        event: eventName,
        payload: {
          payment: {
            entity: {
              id: recPayment,
              order_id: recOrder,
              amount: opts.amount ?? 353900,
              currency: 'INR',
              status: 'captured',
            },
          },
          ...(eventName === 'order.paid'
            ? { order: { entity: { id: recOrder, amount: opts.amount ?? 353900, currency: 'INR', status: 'paid' } } }
            : {}),
        },
        event_id: evtId,
      });
      const headers = new Headers({
        'content-type': 'application/json',
        'x-razorpay-event-id': evtId,
      });
      if (opts.sig !== null) {
        headers.set('x-razorpay-signature', opts.sig ?? hmacHex(TEST_WEBHOOK_SECRET, raw));
      }
      return razorpayWebhook({
        request: new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/webhooks/razorpay`, {
          method: 'POST',
          headers,
          body: raw,
        }),
        env: emailEnv,
        params: {},
        next: async () => new Response(null, { status: 204 }),
      } as any);
    };

    // 1. Unsigned, invalid HMAC, and tampered-amount payloads never record events or mutate state.
    const unsignedRes = await postPaidWebhook('evt_rec_unsigned', 'payment.captured', { sig: null });
    assert.equal(unsignedRes.status, 401);
    const invalidSigRes = await postPaidWebhook('evt_rec_bad_sig', 'payment.captured', { sig: '00'.repeat(32) });
    assert.equal(invalidSigRes.status, 401);
    const badAmountRes = await postPaidWebhook('evt_rec_bad_amt', 'payment.captured', { amount: 100 });
    assert.equal(badAmountRes.status, 409);
    assert.equal(((await badAmountRes.json()) as any).reason, 'amount_mismatch');
    assert.equal(count('SELECT COUNT(*) AS c FROM payment_webhook_events WHERE reference_id = ?', recOrder), 0);

    // 2. Concurrent duplicate deliveries (distinct event IDs) on an already-paid ledger
    //    with no prior webhook event record exactly once atomically without double entitlement/email.
    resendMode = 'success';
    resendCalls = 0;
    const [raceCapture, raceOrderPaid] = await Promise.all([
      postPaidWebhook('evt_rec_race_capture_1', 'payment.captured'),
      postPaidWebhook('evt_rec_race_order_2', 'order.paid'),
    ]);
    assert.equal(raceCapture.status, 200);
    assert.equal(raceOrderPaid.status, 200);
    const raceCaptureBody = (await raceCapture.json()) as any;
    const raceOrderPaidBody = (await raceOrderPaid.json()) as any;
    assert.equal(raceCaptureBody.duplicate, true);
    assert.equal(raceOrderPaidBody.duplicate, true);
    assert.equal(raceCaptureBody.reason, 'payment_already_entitled');
    assert.equal(raceOrderPaidBody.reason, 'payment_already_entitled');
    assert.equal(
      [raceCaptureBody, raceOrderPaidBody].filter((b) => b.webhookRecorded === true).length,
      1,
      'Exactly one concurrent delivery records the webhook row atomically'
    );
    assert.equal(count('SELECT COUNT(*) AS c FROM payment_webhook_events WHERE reference_id = ?', recOrder), 1);

    const recordedRow = db
      .prepare('SELECT event_id, signature_verified, payment_id_normalized FROM payment_webhook_events WHERE reference_id = ?')
      .bind(recOrder)
      .get() as any;
    assert.equal(Number(recordedRow?.signature_verified), 1);
    assert.equal(recordedRow?.payment_id_normalized, recPayment);
    assert.equal(resendCalls, 1, 'At most one activation email sent');

    // 3. Same event ID replay returns duplicate and adds no row or email.
    const replaySameRes = await postPaidWebhook(String(recordedRow.event_id), 'payment.captured');
    const replaySameBody = (await replaySameRes.json()) as any;
    assert.equal(replaySameRes.status, 200);
    assert.equal(replaySameBody.duplicate, true);
    assert.equal(replaySameBody.reason, 'event_already_processed');
    assert.equal(count('SELECT COUNT(*) AS c FROM payment_webhook_events WHERE reference_id = ?', recOrder), 1);

    // 4. Different event ID for the same order adds no second webhook row or entitlement.
    const diffEventRes = await postPaidWebhook('evt_rec_distinct_3', 'order.paid');
    const diffEventBody = (await diffEventRes.json()) as any;
    assert.equal(diffEventRes.status, 200);
    assert.equal(diffEventBody.duplicate, true);
    assert.equal(diffEventBody.reason, 'payment_already_entitled');
    assert.equal(diffEventBody.webhookRecorded, undefined);
    assert.equal(count('SELECT COUNT(*) AS c FROM payment_webhook_events WHERE reference_id = ?', recOrder), 1);
    assert.equal(
      count('SELECT COUNT(*) AS c FROM tenant_lifetime_entitlements WHERE website_id = ?', recWebsite),
      1
    );
    assert.equal(resendCalls, 1, 'Replay never duplicates activation emails');

    // 5. Original paid ledger status and timestamp remain unchanged.
    const ledgerAfter = db
      .prepare('SELECT status, razorpay_payment_id, paid_at FROM platform_payments WHERE id = ?')
      .bind(recLedgerId)
      .get() as any;
    assert.equal(ledgerAfter?.status, 'paid');
    assert.equal(ledgerAfter?.razorpay_payment_id, recPayment);
    assert.equal(ledgerAfter?.paid_at, paidAtOriginal);
  });
} finally {
  globalThis.fetch = originalFetch;
}

console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
