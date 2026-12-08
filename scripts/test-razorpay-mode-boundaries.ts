// ============================================================================
// VIJAY VISUALS — RAZORPAY MODE & HOST BOUNDARY REGRESSION SUITE
// Pure unit tests for Test/Live environment isolation and readiness gates.
// No network, no real keys, no D1 writes, no Production calls.
// ============================================================================

import assert from 'node:assert/strict';
import type { CloudflareEnv } from '../functions/api/_shared';
import {
  RAZORPAY_PREVIEW_BRANCH,
  RAZORPAY_PREVIEW_HOST,
  getRazorpayPreviewStatus,
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
  isRazorpayRequest,
} from '../functions/api/razorpay/_shared';
import { getPaymentReadiness } from '../functions/api/payments/_readiness';

const RAZORPAY_PRODUCTION_HOST = 'vijay-visuals-site.pages.dev';

let passed = 0;
let failed = 0;

function check(label: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${label}`);
  } catch (err: any) {
    failed += 1;
    console.error(`  FAIL  ${label}: ${err?.message || err}`);
  }
}

console.log('====================================================================');
console.log('RAZORPAY MODE & HOST BOUNDARY REGRESSIONS (LOCAL, MOCKED)');
console.log('====================================================================');

check('Preview host + branch allows Razorpay Test requests', () => {
  const env = { CF_PAGES_BRANCH: RAZORPAY_PREVIEW_BRANCH } as CloudflareEnv;
  const req = new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/config`);
  assert.equal(isRazorpayPreviewRequest(env, req), true);
  assert.equal(isRazorpayProductionRequest(env, req), false);
  assert.equal(isRazorpayRequest(env, req), true);
});

check('Production host rejects Preview flag and isolates Production requests', () => {
  const env = { CF_PAGES_BRANCH: 'main' } as CloudflareEnv;
  const req = new Request(`https://${RAZORPAY_PRODUCTION_HOST}/api/razorpay/config`);
  assert.equal(isRazorpayPreviewRequest(env, req), false);
  assert.equal(isRazorpayProductionRequest(env, req), true);
  assert.equal(isRazorpayRequest(env, req), true);
});

check('Preview status blocks Live keys when Live approvals are unset', () => {
  const status = getRazorpayPreviewStatus({
    RAZORPAY_KEY_ID: 'rzp_live_mockonly000000',
    RAZORPAY_KEY_SECRET: 'mock_secret',
    RAZORPAY_WEBHOOK_SECRET: 'mock_whsec',
  } as CloudflareEnv);
  assert.equal(status.configured, false);
  assert.equal(status.mode, 'live_locked');
  assert.equal(status.keyIdPrefix, 'rzp_live_');
});

check('Preview status requires RAZORPAY_WEBHOOK_SECRET for Test keys', () => {
  const status = getRazorpayPreviewStatus({
    RAZORPAY_KEY_ID: 'rzp_test_mockonly000000',
    RAZORPAY_KEY_SECRET: 'mock_secret',
  } as CloudflareEnv);
  assert.equal(status.configured, false);
  assert.equal(status.mode, 'webhook_setup_required');
  assert.equal(status.webhookConfigured, false);
});

check('Test Mode readiness requires rzp_test_ keys while Live readiness stays closed', () => {
  const readiness = getPaymentReadiness({
    RAZORPAY_KEY_ID: 'rzp_test_mockonly000000',
    RAZORPAY_KEY_SECRET: 'mock_secret',
    RAZORPAY_WEBHOOK_SECRET: 'mock_whsec',
  } as CloudflareEnv);
  assert.equal(readiness.readyForTestPayments, true);
  assert.equal(readiness.readyForLivePayments, false);
});

check('Whitespace and matching outer quotes normalize cleanly for keys', () => {
  const status = getRazorpayPreviewStatus({
    RAZORPAY_KEY_ID: '  "rzp_test_mockonly000000"  ',
    RAZORPAY_KEY_SECRET: "  'mock_secret'  ",
    RAZORPAY_WEBHOOK_SECRET: '  "mock_whsec"  ',
  } as CloudflareEnv);
  assert.equal(status.configured, true);
  assert.equal(status.mode, 'test');
  assert.equal(status.keyIdPrefix, 'rzp_test_');
});

console.log('--------------------------------------------------------------------');
console.log(`RESULT: ${passed} passed, ${failed} failed`);
console.log('====================================================================');

if (failed > 0) process.exit(1);
