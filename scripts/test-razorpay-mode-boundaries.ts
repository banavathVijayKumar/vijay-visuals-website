// ============================================================================
// RAZORPAY MODE BOUNDARY REGRESSION (LOCAL ONLY)
// - Test Mode must never be reported as available in Production.
// - Live Mode must never be reported as available on a Preview host.
// - Live keys stay locked until every readiness flag AND the webhook secret
//   are present.
// No network, no D1, no real secret, no payment.
// ============================================================================

import assert from 'node:assert/strict';

import type { CloudflareEnv } from '../functions/api/_shared';
import {
  getRazorpayPreviewStatus,
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
  isRazorpayRequest,
  RAZORPAY_PREVIEW_BRANCH,
  RAZORPAY_PREVIEW_HOST,
} from '../functions/api/razorpay/_shared';
import { getEdgeRazorpayStatus } from '../functions/api/payments/_razorpay';
import { onRequestGet as paymentsConfig } from '../functions/api/payments/config';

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

const TEST_KEY = 'rzp_test_localmockonly000000';
const LIVE_KEY = 'rzp_live_localmockonly000000';
const KEY_SECRET = 'local_mock_key_secret_not_real';
const WEBHOOK_SECRET = 'local_mock_webhook_secret_not_real';
const PRODUCTION_HOST = 'vijay-visuals-site.pages.dev';
const PREVIEW_URL = `https://${RAZORPAY_PREVIEW_HOST}`;
const PRODUCTION_URL = `https://${PRODUCTION_HOST}`;

function env(overrides: Record<string, unknown> = {}): CloudflareEnv {
  return {
    RAZORPAY_KEY_ID: TEST_KEY,
    RAZORPAY_KEY_SECRET: KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    CF_PAGES_BRANCH: RAZORPAY_PREVIEW_BRANCH,
    ...overrides,
  } as unknown as CloudflareEnv;
}

function request(url: string): Request {
  return new Request(`${url}/api/payments/config`);
}

console.log('====================================================================');
console.log('RAZORPAY MODE BOUNDARY REGRESSION');
console.log('====================================================================');

check('Preview Test Mode status is configured and reports only the fixed prefix', () => {
  const status = getRazorpayPreviewStatus(env());
  assert.equal(status.mode, 'test');
  assert.equal(status.configured, true);
  assert.equal(status.keyIdPrefix, 'rzp_test_');
  assert.equal(status.webhookConfigured, true);
});

check('Live keys stay locked without readiness flags even when the webhook exists', () => {
  const status = getRazorpayPreviewStatus(env({ RAZORPAY_KEY_ID: LIVE_KEY }));
  assert.equal(status.mode, 'live_locked');
  assert.equal(status.configured, false);
  assert.equal(status.keyIdPrefix, 'rzp_live_');
  assert.equal(status.webhookConfigured, true);
});

check('Live keys stay locked when the webhook secret is missing', () => {
  const status = getRazorpayPreviewStatus(
    env({
      RAZORPAY_KEY_ID: LIVE_KEY,
      RAZORPAY_WEBHOOK_SECRET: '',
      PAYMENT_REFUND_POLICY_APPROVED: 'true',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
    })
  );
  assert.equal(status.mode, 'live_locked');
  assert.equal(status.configured, false);
});

check('Live keys become live only with webhook + all three readiness flags', () => {
  const status = getRazorpayPreviewStatus(
    env({
      RAZORPAY_KEY_ID: LIVE_KEY,
      PAYMENT_REFUND_POLICY_APPROVED: 'true',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
    })
  );
  assert.equal(status.mode, 'live');
  assert.equal(status.configured, true);
  assert.equal(status.keyIdPrefix, 'rzp_live_');
});

check('Edge status mirrors readiness flags and never enables live while locked', () => {
  const locked = getEdgeRazorpayStatus(
    env({
      RAZORPAY_KEY_ID: LIVE_KEY,
      PAYMENT_REFUND_POLICY_APPROVED: 'true',
    }) as any
  );
  assert.equal(locked.mode, 'live_locked');
  assert.equal(locked.configured, false);
  assert.equal(locked.readiness.refundPolicyApproved, true);
  assert.equal(locked.readiness.testModeVerified, false);
  assert.equal(locked.readiness.livePaymentAuthorized, false);

  const live = getEdgeRazorpayStatus(
    env({
      RAZORPAY_KEY_ID: LIVE_KEY,
      PAYMENT_REFUND_POLICY_APPROVED: 'true',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
    }) as any
  );
  assert.equal(live.mode, 'live');
  assert.equal(live.configured, true);
  assert.equal(live.routeEnabled, true);
});

check('host classifiers separate Preview from Production', () => {
  const previewEnv = env();
  const productionEnv = env({ CF_PAGES_BRANCH: 'master' });

  assert.equal(isRazorpayPreviewRequest(previewEnv, request(PREVIEW_URL)), true);
  assert.equal(isRazorpayPreviewRequest(productionEnv, request(PRODUCTION_URL)), false);
  assert.equal(isRazorpayProductionRequest(productionEnv, request(PRODUCTION_URL)), true);
  assert.equal(isRazorpayProductionRequest(previewEnv, request(PREVIEW_URL)), false);
  // A Preview-tagged request replayed against the Production hostname must not
  // be treated as Production.
  assert.equal(isRazorpayProductionRequest(previewEnv, request(PRODUCTION_URL)), false);
  assert.equal(isRazorpayRequest(previewEnv, request(PREVIEW_URL)), true);
  assert.equal(isRazorpayRequest(productionEnv, request(PRODUCTION_URL)), true);
});

async function main(): Promise<void> {
  await checkAsync('Preview config masks Live Mode as locked', async () => {
    const liveEnv = env({
      RAZORPAY_KEY_ID: LIVE_KEY,
      PAYMENT_REFUND_POLICY_APPROVED: 'true',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
    });
    const response = await paymentsConfig({
      request: request(PREVIEW_URL),
      env: liveEnv,
    } as any);
    const body = (await response.json()) as any;
    assert.equal(body.hostEnvironment, 'non_production');
    assert.equal(body.razorpay.mode, 'live_locked');
    assert.equal(body.razorpay.configured, false);
    assert.equal(body.razorpay.routeEnabled, false);
    assert.equal(body.razorpay.keyIdPrefix, 'rzp_live_');
    assert.ok(!JSON.stringify(body).includes(KEY_SECRET));
    assert.ok(!JSON.stringify(body).includes(WEBHOOK_SECRET));
  });

  await checkAsync('Production config reports Live Mode only when fully ready', async () => {
    const liveEnv = env({
      RAZORPAY_KEY_ID: LIVE_KEY,
      CF_PAGES_BRANCH: 'master',
      PAYMENT_REFUND_POLICY_APPROVED: 'true',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
    });
    const response = await paymentsConfig({
      request: request(PRODUCTION_URL),
      env: liveEnv,
    } as any);
    const body = (await response.json()) as any;
    assert.equal(body.hostEnvironment, 'production');
    assert.equal(body.razorpay.mode, 'live');
    assert.equal(body.razorpay.configured, true);
    assert.equal(body.razorpay.routeEnabled, true);
    assert.equal(body.razorpay.keyIdPrefix, 'rzp_live_');
  });

  await checkAsync('Production config reports Test Mode as blocked', async () => {
    const response = await paymentsConfig({
      request: request(PRODUCTION_URL),
      env: env({ CF_PAGES_BRANCH: 'master' }),
    } as any);
    const body = (await response.json()) as any;
    assert.equal(body.hostEnvironment, 'production');
    // Test keys are present, so the endpoint must not claim a usable route.
    assert.equal(body.razorpay.mode, 'test_blocked');
    assert.equal(body.razorpay.configured, false);
    assert.equal(body.razorpay.routeEnabled, false);
  });

  console.log('--------------------------------------------------------------------');
  console.log(`RESULT: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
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

void main();
