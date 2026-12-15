// ============================================================================
// PREVIEW-ONLY RAZORPAY TEST PACKAGE CHECKOUT PAGE REGRESSIONS
// Local source only: no network, no order creation, no payment, no keys,
// no secrets, no D1 writes, no Production access, no deploy.
// ============================================================================

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  getRazorpayTestPackage,
  RAZORPAY_TEST_PACKAGES,
} from '../functions/api/_planTiers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (relative: string): string => fs.readFileSync(path.join(root, relative), 'utf8');

let passed = 0;
let failed = 0;

async function it(name: string, fn: () => void | Promise<void>): Promise<void> {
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

const page = read('src/components/RazorpayTestPackagesPage.tsx');
const appTsx = read('src/App.tsx');
const typesPlatform = read('src/types/platform.ts');
const middleware = read('functions/_middleware.ts');
const seo = read('shared/seo.ts');
const createOrder = read('functions/api/razorpay/create-order.ts');

await it('registry holds exactly razorpay-test-01..10 at ₹1..₹10', () => {
  assert.equal(RAZORPAY_TEST_PACKAGES.length, 10);
  RAZORPAY_TEST_PACKAGES.forEach((pkg, index) => {
    assert.equal(pkg.code, `razorpay-test-${String(index + 1).padStart(2, '0')}`);
    assert.equal(pkg.priceInr, index + 1);
  });
  assert.equal(getRazorpayTestPackage('razorpay-test-10')?.priceInr, 10);
});

await it('page lists all 10 packages from the shared registry', () => {
  assert.ok(page.includes('RAZORPAY_TEST_PACKAGES.map'), 'page must render the registry list');
  assert.ok(page.includes("from '../../functions/api/_planTiers'"), 'page must import the shared registry');
  assert.ok(page.includes('razorpay-test-package-'), 'each row carries a package test id');
});

await it('page has a clear ₹10 TEST PACKAGE button for razorpay-test-10', () => {
  assert.ok(page.includes("'₹10 TEST PACKAGE'"), '₹10 button label missing');
  assert.ok(page.includes("pkg.code === 'razorpay-test-10'"), '₹10 emphasis must target razorpay-test-10');
  assert.ok(page.includes('razorpay-test-10-button'), '₹10 button test id missing');
});

await it('clicking a package posts the exact server body {planCode, purpose:"addon"}', () => {
  assert.ok(page.includes("'/api/razorpay/create-order'"), 'must call the existing create-order endpoint');
  assert.ok(
    page.includes("JSON.stringify({ planCode: pkg.code, purpose: 'addon' })"),
    'body must be exactly planCode + purpose addon (no browser amount/GST/currency)'
  );
  const bodyLine = page.split('\n').find((line) => line.includes('JSON.stringify({ planCode:'));
  assert.ok(bodyLine && !/amount|price|gst|currency|total/i.test(bodyLine), 'create-order body must not carry money fields');
});

await it('checkout uses only the server order id, amount and publishable key', () => {
  assert.ok(page.includes('isUsableRazorpayServerOrder(order)'), 'server order must be validated before opening');
  assert.ok(page.includes('key: String(order.checkoutKeyId)'), 'Checkout key must come from the server order');
  assert.ok(page.includes('amount: Number(order.order?.amount)'), 'Checkout amount must come from the server order');
  assert.ok(page.includes('order_id: String(order.order?.id)'), 'Checkout order_id must come from the server order');
  assert.ok(page.includes('loadRazorpayCheckoutScript()'), 'official Checkout.js loader must be used');
});

await it('success is shown only after server signature verification', () => {
  assert.ok(page.includes('verifyRazorpayTestPayment(callback)'), 'callback must be verified server-side');
  assert.ok(page.includes('Payment signature verified on the server'), 'verified message missing');
  assert.ok(page.includes('grants no entitlement'), 'page must state test packages grant no entitlement');
  assert.ok(!page.includes("status: 'verified'") || page.indexOf('verifyRazorpayTestPayment') < page.indexOf("setStatus('verified')"), 'verified state must follow verification');
});

await it('failure, dismissal and retry are all handled', () => {
  assert.ok(page.includes('RazorpayPaymentFailedError'), 'payment.failed path missing');
  assert.ok(page.includes('formatRazorpayPaymentFailedMessage(err.diagnostic)'), 'allowlisted failure diagnostic missing');
  assert.ok(page.includes('RazorpayCheckoutDismissedError'), 'dismissal path missing');
  assert.ok(page.includes('checkout was closed'), 'dismissal message missing');
  assert.ok(page.includes('retrying always creates a new server order'), 'retry semantics must be stated');
  assert.ok(page.includes("instance.on?.('payment.failed'"), 'payment.failed listener missing');
});

await it('page is gated to Preview hosts and authenticated sessions', () => {
  assert.ok(page.includes('isPreviewLikeHost()'), 'preview host gate missing');
  assert.ok(page.includes('Boolean(supabaseUser && profile)'), 'authenticated session gate missing');
  assert.ok(page.includes("openAuthModal('signin')"), 'sign-in prompt missing');
  assert.ok(page.includes('fetchRazorpayPreviewConfig()'), 'server Test Mode config check missing');
  assert.ok(page.includes('signed-out or non-Preview visitors never create orders'), 'handler guard comment missing');
});

await it('no secret or hardcoded key material exists in browser page code', () => {
  assert.ok(!/KEY_SECRET|WEBHOOK_SECRET|rzp_live_/.test(page), 'secret/live-key material found in page');
  assert.ok(!/rzp_test_[A-Za-z0-9]{8,}/.test(page), 'hardcoded test key id found in page');
  assert.ok(!/cinebharat/i.test(page), 'page must stay isolated from the CineBharat package');
});

await it('route is registered in the SPA router, edge shell and known routes', () => {
  assert.ok(typesPlatform.includes("'razorpay-test-checkout'"), 'AppView missing');
  assert.ok(appTsx.includes("normalizedPath === '/razorpay-test-checkout'"), 'parseRoute branch missing');
  assert.ok(appTsx.includes('<RazorpayTestPackagesPage />'), 'render branch missing');
  assert.ok(middleware.includes("'/razorpay-test-checkout'"), 'SPA shell exact route missing');
  assert.ok(seo.includes("'/razorpay-test-checkout'"), 'known platform route missing');
});

await it('server-side Preview/Test gate for test packages is unchanged', () => {
  assert.ok(createOrder.includes('test_package_preview_only'), 'server preview-only gate missing');
  assert.ok(createOrder.includes('isRazorpayTestPackageCode'), 'server registry resolution missing');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
