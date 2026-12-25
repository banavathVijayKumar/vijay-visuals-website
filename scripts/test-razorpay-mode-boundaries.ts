// ============================================================================
// RAZORPAY MODE BOUNDARY REGRESSION (LOCAL ONLY)
// - Test Mode must never be reported as available in Production.
// - Live Mode must never be reported as available on a Preview host.
// - Live keys stay locked until every readiness flag AND the webhook secret
//   are present.
// No network, no D1, no real secret, no payment.
// ============================================================================

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { CloudflareEnv } from '../functions/api/_shared';
import {
  envValue,
  getRazorpayPreviewStatus,
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
  isRazorpayRequest,
  RAZORPAY_PREVIEW_BRANCH,
  RAZORPAY_PREVIEW_HOST,
  RAZORPAY_PRODUCTION_BRANCH,
  resolveRazorpayRuntimeStatus,
  verifyRazorpayAuth,
} from '../functions/api/razorpay/_shared';
import { getPaymentReadiness, resolvePaymentReadiness } from '../functions/api/payments/_readiness';
import { onRequestGet as getPaymentsReadiness } from '../functions/api/payments/readiness';
import { getEdgeRazorpayStatus } from '../functions/api/payments/_razorpay';
import { onRequestGet as paymentsConfig } from '../functions/api/payments/config';
import { onRequestGet as razorpayConfig } from '../functions/api/razorpay/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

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

await checkAsync('Edge status mirrors readiness flags and never enables live while locked', async () => {
  const locked = await getEdgeRazorpayStatus(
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

  const live = await getEdgeRazorpayStatus(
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
  // be treated as Production, even if a legacy override variable is supplied.
  const spoofedOverrideEnv = env({ RAZORPAY_ALLOW_TEST_ON_PRODUCTION: 'true' });
  assert.equal(isRazorpayProductionRequest(previewEnv, request(PRODUCTION_URL)), false);
  assert.equal(isRazorpayPreviewRequest(spoofedOverrideEnv, request(PRODUCTION_URL)), false);
  assert.equal(isRazorpayRequest(spoofedOverrideEnv, request(PRODUCTION_URL)), false);
  assert.equal(isRazorpayRequest(previewEnv, request(PREVIEW_URL)), true);
  assert.equal(isRazorpayRequest(productionEnv, request(PRODUCTION_URL)), true);
});

check('Whitespace and matching outer quotes normalize cleanly for keys', () => {
  const quoted = env({
    RAZORPAY_KEY_ID: ` "${TEST_KEY}" `,
    RAZORPAY_KEY_SECRET: ` '${KEY_SECRET}' `,
  });
  assert.equal(envValue(quoted, 'RAZORPAY_KEY_ID'), TEST_KEY);
  assert.equal(envValue(quoted, 'RAZORPAY_KEY_SECRET'), KEY_SECRET);
  const status = getRazorpayPreviewStatus(quoted);
  assert.equal(status.mode, 'test');
  assert.equal(status.configured, true);
  assert.equal(status.keyIdPrefix, 'rzp_test_');
});

check('Live readiness stays false if Test keys or missing webhook secret accompany approval flags', () => {
  const withTestKey = getPaymentReadiness({
    RAZORPAY_KEY_ID: TEST_KEY,
    RAZORPAY_KEY_SECRET: KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    PAYMENT_REFUND_POLICY_APPROVED: 'true',
    RAZORPAY_TEST_MODE_VERIFIED: 'true',
    RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
  } as CloudflareEnv);
  assert.equal(withTestKey.readyForLivePayments, false);

  const withoutWebhook = getPaymentReadiness({
    RAZORPAY_KEY_ID: LIVE_KEY,
    RAZORPAY_KEY_SECRET: KEY_SECRET,
    PAYMENT_REFUND_POLICY_APPROVED: 'true',
    RAZORPAY_TEST_MODE_VERIFIED: 'true',
    RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
  } as CloudflareEnv);
  assert.equal(withoutWebhook.readyForLivePayments, false);
});

check('Live readiness turns true only when all 3 approvals, rzp_live_ key, secret, and webhook secret are set', () => {
  const ready = getPaymentReadiness({
    RAZORPAY_KEY_ID: LIVE_KEY,
    RAZORPAY_KEY_SECRET: KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    PAYMENT_REFUND_POLICY_APPROVED: 'true',
    RAZORPAY_TEST_MODE_VERIFIED: 'true',
    RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
  } as CloudflareEnv);
  assert.equal(ready.readyForLivePayments, true);
  assert.equal(ready.readyForTestPayments, false);
});

check('public/_headers CSP permits official Razorpay Checkout and API origins', () => {
  const headers = fs.readFileSync(path.join(root, 'public/_headers'), 'utf8');
  assert.ok(headers.includes('https://checkout.razorpay.com'));
  assert.ok(headers.includes('https://api.razorpay.com'));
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

  await checkAsync('Production config reports Test Mode as blocked even with legacy override variable', async () => {
    const response = await paymentsConfig({
      request: request(PRODUCTION_URL),
      env: env({ CF_PAGES_BRANCH: 'master', RAZORPAY_ALLOW_TEST_ON_PRODUCTION: 'true' }),
    } as any);
    const body = (await response.json()) as any;
    assert.equal(body.hostEnvironment, 'production');
    // Test keys are present, so the endpoint must not claim a usable route.
    assert.equal(body.razorpay.mode, 'test_blocked');
    assert.equal(body.razorpay.configured, false);
    assert.equal(body.razorpay.routeEnabled, false);
  });

  await checkAsync('Payments readiness endpoint isolates testReady to Preview and liveReady to Production', async () => {
    const liveEnv = {
      RAZORPAY_KEY_ID: LIVE_KEY,
      RAZORPAY_KEY_SECRET: KEY_SECRET,
      RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
      PAYMENT_REFUND_POLICY_APPROVED: 'true',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
    } as CloudflareEnv;

    const prodRes = await getPaymentsReadiness({
      request: new Request(`${PRODUCTION_URL}/api/payments/readiness`),
      env: liveEnv,
    } as any);
    const prodBody: any = await prodRes.json();
    assert.equal(prodBody.testReady, false);
    assert.equal(prodBody.liveReady, true);

    const previewLeakRes = await getPaymentsReadiness({
      request: new Request(`${PREVIEW_URL}/api/payments/readiness`),
      env: { ...liveEnv, CF_PAGES_BRANCH: RAZORPAY_PREVIEW_BRANCH } as CloudflareEnv,
    } as any);
    const previewLeakBody: any = await previewLeakRes.json();
    assert.equal(previewLeakBody.liveReady, false);
    assert.equal(previewLeakBody.testReady, false);
  });

  await checkAsync('verifyRazorpayAuth enforces Preview/Production host isolation and safe HTTP status mapping', async () => {
    const origFetch = globalThis.fetch;
    try {
      const fetchRequests: Array<{ url: string; method: string; auth: string }> = [];
      let upstreamStatus = 200;
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const headers = new Headers(init?.headers);
        fetchRequests.push({
          url,
          method: String(init?.method || 'GET'),
          auth: headers.get('Authorization') || '',
        });
        return new Response(JSON.stringify({ items: [] }), { status: upstreamStatus });
      }) as typeof fetch;

      // 1. Preview Test Mode read-only auth -> 200
      const previewAuth = await verifyRazorpayAuth(
        env(),
        new Request(`${PREVIEW_URL}/api/razorpay/verify-auth`)
      );
      assert.equal(previewAuth.httpCode, 200);
      assert.equal(previewAuth.result.status, 'PASS');
      assert.equal(previewAuth.result.mode, 'test');
      assert.equal(previewAuth.result.liveCheckoutReady, false);
      assert.equal(previewAuth.result.code, 'razorpay_test_auth_verified');
      assert.equal(fetchRequests[0]?.method, 'GET');
      assert.equal(fetchRequests[0]?.url, 'https://api.razorpay.com/v1/orders?count=1');
      assert.ok(fetchRequests[0]?.auth.startsWith('Basic '));

      // 2. Production Live credentials before approvals -> 200 read-only auth, mode stays live_locked
      const prodLockedEnv = env({ RAZORPAY_KEY_ID: LIVE_KEY, CF_PAGES_BRANCH: 'master' });
      const prodLockedAuth = await verifyRazorpayAuth(
        prodLockedEnv,
        new Request(`${PRODUCTION_URL}/api/razorpay/verify-auth`)
      );
      assert.equal(prodLockedAuth.httpCode, 200);
      assert.equal(prodLockedAuth.result.status, 'PASS');
      assert.equal(prodLockedAuth.result.mode, 'live_locked');
      assert.equal(prodLockedAuth.result.liveCheckoutReady, false);
      assert.equal(prodLockedAuth.result.code, 'razorpay_live_auth_verified');

      // 3. Production Live credentials with all approvals -> 200, liveCheckoutReady=true
      const prodLiveEnv = env({
        RAZORPAY_KEY_ID: LIVE_KEY,
        CF_PAGES_BRANCH: 'master',
        PAYMENT_REFUND_POLICY_APPROVED: 'true',
        RAZORPAY_TEST_MODE_VERIFIED: 'true',
        RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
      });
      const prodLiveAuth = await verifyRazorpayAuth(
        prodLiveEnv,
        new Request(`${PRODUCTION_URL}/api/razorpay/verify-auth`)
      );
      assert.equal(prodLiveAuth.httpCode, 200);
      assert.equal(prodLiveAuth.result.mode, 'live');
      assert.equal(prodLiveAuth.result.liveCheckoutReady, true);

      // 4. Production rejecting rzp_test_ -> 410 without upstream fetch
      const countBeforeReject = fetchRequests.length;
      const prodTestReject = await verifyRazorpayAuth(
        env({ CF_PAGES_BRANCH: 'master' }),
        new Request(`${PRODUCTION_URL}/api/razorpay/verify-auth`)
      );
      assert.equal(prodTestReject.httpCode, 410);
      assert.equal(prodTestReject.result.code, 'test_key_blocked_in_production');
      assert.equal(fetchRequests.length, countBeforeReject);

      // 5. Preview rejecting rzp_live_ -> 403 without upstream fetch
      const previewLiveReject = await verifyRazorpayAuth(
        env({ RAZORPAY_KEY_ID: LIVE_KEY }),
        new Request(`${PREVIEW_URL}/api/razorpay/verify-auth`)
      );
      assert.equal(previewLiveReject.httpCode, 403);
      assert.equal(previewLiveReject.result.code, 'live_key_blocked_in_preview');
      assert.equal(fetchRequests.length, countBeforeReject);

      // 6. Upstream HTTP 401 -> 502 with secret-free diagnostics
      upstreamStatus = 401;
      const prodAuthFail = await verifyRazorpayAuth(
        prodLockedEnv,
        new Request(`${PRODUCTION_URL}/api/razorpay/verify-auth`)
      );
      assert.equal(prodAuthFail.httpCode, 502);
      assert.equal(prodAuthFail.result.status, 'FAIL');
      assert.equal(prodAuthFail.result.httpStatus, 401);
      assert.equal(prodAuthFail.result.code, 'razorpay_gateway_auth_failed');
      assert.ok(!JSON.stringify(prodAuthFail.result).includes(KEY_SECRET));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  check('Actual Production branch classifies hash pages.dev URLs as Production and rejects preview branches', () => {
    const prodHashUrl = 'https://6a7484ec.vijay-visuals-site.pages.dev';
    const releaseProdEnv = env({ CF_PAGES_BRANCH: RAZORPAY_PRODUCTION_BRANCH });
    assert.equal(isRazorpayProductionRequest(releaseProdEnv, request(prodHashUrl)), true);

    const previewUnifiedEnv = env({ CF_PAGES_BRANCH: 'preview-unified-completion' });
    assert.equal(isRazorpayProductionRequest(previewUnifiedEnv, request(PRODUCTION_URL)), false);
  });

  await checkAsync('D1 refund_policy_approvals row synchronizes readiness and runtime Live status without env duplication', async () => {
    const d1ApprovedDb = {
      prepare(sql: string) {
        return {
          first: async () =>
            sql.toLowerCase().includes('from refund_policy_approvals')
              ? { id: 'rpa_active_1' }
              : null,
        };
      },
    };
    const syncedEnv = env({
      DB: d1ApprovedDb,
      RAZORPAY_KEY_ID: LIVE_KEY,
      CF_PAGES_BRANCH: RAZORPAY_PRODUCTION_BRANCH,
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
      // Intentionally omit PAYMENT_REFUND_POLICY_APPROVED env var; D1 holds approval.
    });

    const readiness = await resolvePaymentReadiness(syncedEnv);
    assert.equal(readiness.refundPolicyApproved, true);
    assert.equal(readiness.readyForLivePayments, true);

    const runtimeStatus = await resolveRazorpayRuntimeStatus(syncedEnv);
    assert.equal(runtimeStatus.mode, 'live');
    assert.equal(runtimeStatus.configured, true);

    const readinessRes = await getPaymentsReadiness({
      request: new Request(`${PRODUCTION_URL}/api/payments/readiness`),
      env: syncedEnv,
    } as any);
    const readinessBody = (await readinessRes.json()) as any;
    assert.equal(readinessRes.status, 200);
    assert.equal(readinessBody.refundPolicyApproved, true);
    assert.equal(readinessBody.liveReady, true);
    assert.equal(readinessBody.readyForLivePayments, true);

    const configRes = await razorpayConfig({
      request: new Request(`${PRODUCTION_URL}/api/razorpay/config`),
      env: syncedEnv,
    } as any);
    const configBody = (await configRes.json()) as any;
    assert.equal(configRes.status, 200);
    assert.equal(configBody.mode, 'live');
    assert.equal(configBody.available, true);

    // Without RAZORPAY_TEST_MODE_VERIFIED + RAZORPAY_LIVE_PAYMENT_AUTHORIZED, D1 approval alone still locks Live.
    const partialSyncedEnv = env({
      DB: d1ApprovedDb,
      RAZORPAY_KEY_ID: LIVE_KEY,
      CF_PAGES_BRANCH: RAZORPAY_PRODUCTION_BRANCH,
    });
    const partialRuntime = await resolveRazorpayRuntimeStatus(partialSyncedEnv);
    assert.equal(partialRuntime.mode, 'live_locked');
    assert.equal(partialRuntime.configured, false);
  });

  check('Frontend customer checkout uses host-aware config and explicit Live consent', () => {
    const templateSales = fs.readFileSync(path.join(root, 'src/components/TemplateSalesPage.tsx'), 'utf8');
    assert.ok(templateSales.includes('fetchRazorpayCheckoutConfig()'));
    assert.ok(!templateSales.includes('fetchRazorpayPreviewConfig()'));

    const checkoutWidget = fs.readFileSync(path.join(root, 'src/components/RazorpayTestCheckout.tsx'), 'utf8');
    assert.ok(checkoutWidget.includes('razorpay-live-terms-checkbox'));
    assert.ok(checkoutWidget.includes('isLiveMode && !termsAccepted'));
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
