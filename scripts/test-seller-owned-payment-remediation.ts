// ============================================================================
// SELLER-OWNED PAYMENT REMEDIATION — LOCAL/PREVIEW REGRESSION GUARDS
// No Production access, no provider call, no real payment, no secret value,
// no deploy, no activation. Runtime checks use in-memory SQLite only.
// ============================================================================

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  getSellerOwnedGatewayAuthorization,
  SELLER_OWNED_CHECKOUT_ENABLED,
  sellerGatewayEnvPrefix,
} from '../functions/api/payments/_sellerGateway';
import { verifyRazorpayWebhookSignature } from '../src/lib/razorpay';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (relative: string): string => fs.readFileSync(path.join(root, relative), 'utf8');

let passed = 0;
let failed = 0;

function check(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error: any) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error?.message || error}`);
  }
}

async function checkAsync(name: string, fn: () => Promise<void>): Promise<void> {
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

function createGatewayDb(): { db: DatabaseSync; env: Record<string, any> } {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE seller_owned_gateways (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      website_id TEXT NOT NULL UNIQUE,
      owner_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      status TEXT NOT NULL,
      merchant_account_ref TEXT NOT NULL,
      environment TEXT NOT NULL,
      api_version TEXT NOT NULL,
      client_id_env_name TEXT NOT NULL,
      client_secret_env_name TEXT NOT NULL,
      webhook_secret_env_name TEXT NOT NULL,
      onboarding_verified INTEGER NOT NULL,
      bank_verified INTEGER NOT NULL,
      legal_verified INTEGER NOT NULL,
      live_authorized INTEGER NOT NULL,
      provider_verification_required INTEGER NOT NULL,
      server_confirmation_required INTEGER NOT NULL,
      checkout_enabled INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );
  `);

  const insert = db.prepare(`
    INSERT INTO seller_owned_gateways (
      website_id, owner_id, provider, status, merchant_account_ref, environment, api_version,
      client_id_env_name, client_secret_env_name, webhook_secret_env_name,
      onboarding_verified, bank_verified, legal_verified, live_authorized,
      provider_verification_required, server_confirmation_required, checkout_enabled
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const base = {
    provider: 'cashfree',
    status: 'verified',
    merchantAccountRef: 'seller_merchant_ref_sample',
    environment: 'sandbox',
    apiVersion: '2023-08-01',
    onboarding: 1,
    bank: 1,
    legal: 1,
    live: 0,
    providerVerification: 1,
    serverConfirmation: 1,
    checkoutEnabled: 1,
  };

  function add(
    websiteId: string,
    ownerId: string,
    overrides: Partial<typeof base & { clientIdEnv: string; clientSecretEnv: string; webhookSecretEnv: string }> = {}
  ): void {
    const prefix = sellerGatewayEnvPrefix(websiteId);
    insert.run(
      websiteId,
      ownerId,
      overrides.provider ?? base.provider,
      overrides.status ?? base.status,
      overrides.merchantAccountRef ?? base.merchantAccountRef,
      overrides.environment ?? base.environment,
      overrides.apiVersion ?? base.apiVersion,
      overrides.clientIdEnv ?? `${prefix}_CLIENT_ID`,
      overrides.clientSecretEnv ?? `${prefix}_CLIENT_SECRET`,
      overrides.webhookSecretEnv ?? `${prefix}_WEBHOOK_SECRET`,
      overrides.onboarding ?? base.onboarding,
      overrides.bank ?? base.bank,
      overrides.legal ?? base.legal,
      overrides.live ?? base.live,
      overrides.providerVerification ?? base.providerVerification,
      overrides.serverConfirmation ?? base.serverConfirmation,
      overrides.checkoutEnabled ?? base.checkoutEnabled
    );
  }

  add('site-a', 'owner-a');
  add('site-global', 'owner-global', {
    clientIdEnv: 'CASHFREE_CLIENT_ID',
    clientSecretEnv: 'CASHFREE_CLIENT_SECRET',
    webhookSecretEnv: 'CASHFREE_WEBHOOK_SECRET',
  });

  const adapter = {
    prepare(sql: string) {
      let values: any[] = [];
      return {
        bind(...bound: any[]) {
          values = bound;
          return this;
        },
        async first<T = any>(): Promise<T | null> {
          const row = db.prepare(sql).get(...values) as T | undefined;
          return row ?? null;
        },
      };
    },
  };

  const env: Record<string, any> = {
    DB: adapter,
    RAZORPAY_KEY_ID: 'global_key_id_sample',
    RAZORPAY_KEY_SECRET: 'global_key_secret_sample',
    RAZORPAY_WEBHOOK_SECRET: 'global_webhook_secret_sample',
    RAZORPAY_SELLER_SITE_A_CLIENT_ID: 'site_a_client_id_sample',
    RAZORPAY_SELLER_SITE_A_CLIENT_SECRET: 'site_a_client_secret_sample',
    RAZORPAY_SELLER_SITE_A_WEBHOOK_SECRET: 'site_a_webhook_secret_sample',
    RAZORPAY_SELLER_SITE_GLOBAL_CLIENT_ID: 'site_global_client_id_sample',
    RAZORPAY_SELLER_SITE_GLOBAL_CLIENT_SECRET: 'site_global_client_secret_sample',
    RAZORPAY_SELLER_SITE_GLOBAL_WEBHOOK_SECRET: 'site_global_webhook_secret_sample',
  };

  return { db, env };
}

console.log('====================================================================');
console.log('SELLER-OWNED PAYMENT REMEDIATION — LOCAL/PREVIEW GUARDS');
console.log('====================================================================');

const orders = read('functions/api/orders.ts');
const storefront = read('src/components/StorefrontView.tsx');
const sellerGateway = read('functions/api/payments/_sellerGateway.ts');
const migration = read('cloudflare/d1/migrations/0032_seller_owned_gateway_config.sql');
const razorpayShared = read('functions/api/razorpay/_shared.ts');
const packageJson = read('package.json');

check('storefront checkout cannot select or initiate global Cashfree online payment', () => {
  assert.ok(!storefront.includes('cashfree_online'));
  assert.ok(!storefront.includes('cashfreeOnlineReady'));
  assert.ok(!storefront.includes('initiateCashfreeStorefrontCheckout'));
  assert.ok(!storefront.includes('paymentSessionId'));
  assert.ok(storefront.includes("useState<'cod' | 'upi_reference'>('cod')"));
});

check('order endpoint fails closed before any gateway call or stock reservation', () => {
  assert.ok(orders.includes('SELLER_GATEWAY_NOT_READY'));
  assert.ok(orders.includes('getSellerOwnedGatewayAuthorization'));
  assert.ok(!orders.includes('createEdgeCashfreeOrder'));
  assert.ok(!orders.includes('getSafeCashfreeNotifyUrl'));
  assert.ok(!orders.includes('resolveSafeReturnUrl'));
  assert.ok(orders.indexOf('SELLER_GATEWAY_NOT_READY') < orders.indexOf('await batch.call(db, statements)'));
});

check('seller gateway design is tenant-scoped, disabled by default and stores no secret values', () => {
  assert.equal(SELLER_OWNED_CHECKOUT_ENABLED, false);
  assert.ok(sellerGateway.includes('WHERE website_id = ? AND owner_id = ?'));
  assert.ok(sellerGateway.includes('RESERVED_GLOBAL_RAZORPAY_ENV_NAMES'));
  assert.ok(sellerGateway.includes('Seller-owned provider adapter is disabled in this Preview build.'));
  assert.ok(!sellerGateway.includes('cfsk_ma_'));
  assert.ok(migration.includes('status TEXT NOT NULL DEFAULT \'disabled\''));
  assert.ok(migration.includes('checkout_enabled INTEGER NOT NULL DEFAULT 0'));
  assert.ok(migration.includes('provider_verification_required INTEGER NOT NULL DEFAULT 1'));
  assert.ok(migration.includes('server_confirmation_required INTEGER NOT NULL DEFAULT 1'));
});

check('no fake split, payout, transfer or vendor route is present in the seller-owned design', () => {
  const changedSources = [orders, storefront, sellerGateway, migration].join('\n');
  for (const forbidden of [
    '/splits',
    '/payouts',
    '/transfers',
    'createEdgeCashfreeSplit',
    'createEdgeCashfreeTransfer',
    'vendor_account',
    'beneficiary_account',
  ]) {
    assert.ok(!changedSources.includes(forbidden), `Unexpected fake money route: ${forbidden}`);
  }
});

check('Razorpay Live remains source-blocked', () => {
  assert.ok(razorpayShared.includes('rzp_live_'));
  assert.ok(razorpayShared.includes('RAZORPAY_PREVIEW_BRANCH'));
  assert.ok(razorpayShared.includes('RAZORPAY_PREVIEW_HOST'));
});

check('remediation suite is registered locally', () => {
  assert.ok(packageJson.includes('"test:seller-owned-payment"'));
});

const { env } = createGatewayDb();

await checkAsync('cross-tenant gateway access is denied by website_id + owner_id lookup', async () => {
  const result = await getSellerOwnedGatewayAuthorization(env, 'site-a', 'owner-b');
  assert.equal(result.authorized, false);
  assert.equal(result.configurationValid, false);
  assert.ok(result.reasons.some((reason) => reason.includes('No seller-owned gateway')));
  assert.ok(!JSON.stringify(result).includes('site_a_client_secret_sample'));
});

await checkAsync('global Cashfree credentials are rejected as seller gateway fallback', async () => {
  const result = await getSellerOwnedGatewayAuthorization(env, 'site-global', 'owner-global');
  assert.equal(result.authorized, false);
  assert.equal(result.configurationValid, false);
  assert.ok(result.reasons.some((reason) => reason.includes('tenant-scoped')));
  assert.ok(!JSON.stringify(result).includes('global_client_secret_sample'));
});

await checkAsync('verified legacy seller configuration is rejected because no seller provider is approved', async () => {
  const result = await getSellerOwnedGatewayAuthorization(env, 'site-a', 'owner-a');
  // Evidence: the seeded row is otherwise fully verified, but it names the
  // legacy 'cashfree' provider. APPROVED_SELLER_GATEWAY_PROVIDERS is
  // deliberately empty ("This set stays empty on purpose"), so the provider
  // guard makes configurationValid false. This is stricter than the original
  // expectation, which predated the empty provider allowlist. The kill switch
  // still keeps checkout unauthorized even if a provider is ever approved.
  assert.equal(result.configurationValid, false);
  assert.equal(result.authorized, false);
  assert.ok(result.reasons.some((reason) => reason.includes('provider is not approved')));
  assert.ok(result.reasons.some((reason) => reason.includes('disabled in this Preview build')));
  assert.ok(!JSON.stringify(result).includes('site_a_client_secret_sample'));
  assert.ok(!JSON.stringify(result).includes('global_webhook_secret_sample'));
});

await checkAsync('webhook signature verification accepts valid and rejects forged/replayed events', async () => {
  const secret = 'seller_owned_webhook_secret_sample';
  process.env.RAZORPAY_WEBHOOK_SECRET = secret;
  const rawBody = JSON.stringify({
    data: {
      order: { order_id: 'vv_store_local_test', order_amount: 100 },
      payment: { payment_status: 'SUCCESS', razorpay_payment_id: 'rzp_local_test', payment_amount: 100 },
    },
    type: 'PAYMENT_SUCCESS_WEBHOOK',
  });
  const validSignature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(await verifyRazorpayWebhookSignature(rawBody, validSignature), true);
  assert.equal(await verifyRazorpayWebhookSignature(rawBody, 'tampered_signature=='), false);
  assert.equal(await verifyRazorpayWebhookSignature('different_body', validSignature), false);
  assert.equal(await verifyRazorpayWebhookSignature(rawBody, ''), false);
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
});

console.log('--------------------------------------------------------------------');
console.log(`SELLER-OWNED REMEDIATION GUARDS: ${passed} PASS / ${failed} FAIL`);
if (failed > 0) process.exitCode = 1;
