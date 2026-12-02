// ============================================================================
// DIRECT SELLER PAYMENT ARCHITECTURE — LOCAL SOURCE REGRESSION GUARDS
// No deploy, no provider call, no Production data, no secret value, no payment.
// ============================================================================

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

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

function pending(name: string, evidence: string): void {
  console.log(`  PENDING  ${name}`);
  console.log(`           ${evidence}`);
}

console.log('====================================================================');
console.log('DIRECT SELLER PAYMENT ARCHITECTURE — LOCAL SOURCE GUARDS');
console.log('====================================================================');

const storefront = read('src/components/StorefrontView.tsx');
const orders = read('functions/api/orders.ts');
const legacySellerCreate = read('functions/api/payments/seller/create-order.ts');
const legacySellerVerify = read('functions/api/payments/seller/verify.ts');
const ownerOrderPatch = read('functions/api/owner/orders/[id].ts');
const customerOrders = read('functions/api/customer/orders.ts');
const tenantSlug = read('functions/api/tenants/[slug].ts');

check('storefront checkout never sends amount, currency, seller ID or gateway account from the browser', () => {
  const orderCall = storefront.indexOf("'/api/orders'");
  assert.ok(orderCall >= 0, 'Storefront order endpoint not found');
  const bodyStart = storefront.indexOf('body: JSON.stringify({', orderCall);
  assert.ok(bodyStart >= 0, 'Storefront order body not found');
  const body = storefront.slice(bodyStart, bodyStart + 1800);
  for (const forbidden of [
    'amountInr',
    'currency',
    'sellerId',
    'ownerId',
    'gatewayAccountId',
    'beneficiary',
    'payoutAccount',
  ]) {
    assert.ok(!body.includes(forbidden), `Browser checkout must not send ${forbidden}`);
  }
  assert.ok(body.includes('tenantId: tenant.id'));
  assert.ok(body.includes('items: cart.map('));
});

check('order ownership, pricing and tenant identity are resolved server-side from a published tenant', () => {
  assert.ok(orders.includes("body.tenantId ?? body.tenantSlug ?? body.websiteId"));
  assert.ok(orders.includes('findPublicationByIdentifier(env, String(tenantIdentifier))'));
  assert.ok(orders.includes("pub.status !== 'published'"));
  assert.ok(orders.includes('getTenantGstConfig(env, pub.website_id)'));
  assert.ok(orders.includes('INSERT INTO store_orders'));
  assert.ok(orders.includes('pub.owner_id'));
  assert.ok(!orders.includes('body.amountInr'));
  assert.ok(!orders.includes('body.currency'));
  assert.ok(!orders.includes('body.sellerId'));
});

check('storefront online gateway creation is removed; server-derived order identity remains', () => {
  assert.ok(orders.includes('SELLER_GATEWAY_NOT_READY'));
  assert.ok(!orders.includes('createEdgeCashfreeOrder'));
  assert.ok(!orders.includes('amountInr: total'));
  assert.ok(!orders.includes("currency: 'INR'"));
  assert.ok(orders.includes('INSERT INTO store_orders'));
  assert.ok(orders.includes('pub.website_id'));
  assert.ok(orders.includes('(order_number, website_id, owner_id'));
});

check('storefront tax authority is tenant-scoped and never reads platform GST', () => {
  assert.ok(orders.includes('getTenantGstConfig(env, pub.website_id)'));
  assert.ok(!orders.includes('getPlatformGstConfig'));
  assert.ok(orders.includes('tax_snapshot_json'));
});

check('legacy seller gateway endpoints stay fail-closed with HTTP 410', () => {
  assert.ok(legacySellerCreate.includes('Seller online checkout is disabled'));
  assert.ok(/,\s*410\s*\)/.test(legacySellerCreate));
  assert.ok(legacySellerVerify.includes('Seller Route verification is disabled'));
  assert.ok(/,\s*410\s*\)/.test(legacySellerVerify));
});

check('manual owner order edits cannot record a refund without provider verification', () => {
  assert.ok(!ownerOrderPatch.includes("refunded: 'refunded'"));
  assert.ok(ownerOrderPatch.includes('VERIFIED_REFUND_REQUIRED'));
  assert.ok(ownerOrderPatch.includes('replacementAction: \'request_cancel_or_return\''));
  assert.ok(ownerOrderPatch.includes("requireTenantOwnerAccess(env, auth.user, String(existing.website_id)"));
  assert.ok(ownerOrderPatch.includes('WHERE id = ? AND website_id = ?'));
});

check('customer order reads remain customer-scoped', () => {
  assert.ok(customerOrders.includes('customer_user_id'));
  assert.ok(customerOrders.includes('WHERE'));
});

pending(
  'registered-seller tax disclosure',
  'Storefront displays an amount excluding server-added tenant GST while the gateway order uses the GST-inclusive total. CA/Owner decision required before changing tax display.'
);
pending(
  'Section 24 / Section 52 TCS determination',
  'No TCS field, rate, base, GSTR-8 workflow or reconciliation exists. Direct seller routing must not be assumed to remove operator obligations.'
);

console.log('--------------------------------------------------------------------');
console.log(`DIRECT SELLER ARCHITECTURE GUARDS: ${passed} PASS / ${failed} FAIL`);
if (failed > 0) process.exitCode = 1;
