// ============================================================================
// VIJAY VISUALS — READ-ONLY RAZORPAY PREVIEW AUTH VERIFICATION REGRESSION SUITE
// Tests `GET /api/razorpay/verify-auth` across:
//   - Successful Test credential verification (GET /v1/orders?count=1 -> PASS)
//   - Upstream HTTP 401 failure (FAIL without leaking credentials/orders)
//   - Missing credentials & Live key blocking in Preview
//   - Production blocking (HTTP 410 before reading secrets or calling APIs)
//   - Unauthorized access (401 unauthenticated, 403 non-owner)
//   - Zero D1 writes
// ============================================================================

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CloudflareEnv } from '../functions/api/_shared';
import { PLATFORM_OWNER_EMAIL } from '../functions/api/_ownerRole';
import {
  EXPECTED_PREVIEW_RAZORPAY_KEY_ID,
  RAZORPAY_PREVIEW_BRANCH,
  RAZORPAY_PREVIEW_HOST,
} from '../functions/api/razorpay/_shared';
import {
  onRequestGet as razorpayConfigGet,
} from '../functions/api/razorpay/config';
import {
  onRequestGet as verifyRazorpayAuthGet,
} from '../functions/api/razorpay/verify-auth';
import {
  verifyRazorpayPreviewAuthConnection,
} from '../src/lib/razorpayPreviewClient';

const TEST_KEY_ID = 'rzp_test_mockonly_verify_auth';
const TEST_KEY_SECRET = 'mock_test_secret_verify_auth_never_leak';
const OWNER_UID = 'owner_verify_auth_uid';
const OWNER_EMAIL = PLATFORM_OWNER_EMAIL;

let passed = 0;
let failed = 0;

async function it(label: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${label}`);
  } catch (err: any) {
    failed += 1;
    console.error(`  FAIL  ${label}: ${err?.message || err}`);
  }
}

class ReadOnlyVerifyD1 {
  writes = 0;

  prepare(sql: string) {
    const self = this;
    const normalized = sql.trim().toLowerCase();
    return {
      bind(..._params: unknown[]) {
        return this;
      },
      async first<T = any>(): Promise<T | null> {
        if (normalized.includes('from platform_owner')) {
          return {
            singleton_id: 1,
            user_id: OWNER_UID,
            email: OWNER_EMAIL,
            full_name: 'Platform Owner',
            status: 'active',
          } as T;
        }
        return null;
      },
      async all<T = any>() {
        return { results: [] as T[], success: true };
      },
      async run() {
        self.writes += 1;
        throw new Error(`Unexpected D1 write in read-only verify-auth: ${sql}`);
      },
    };
  }
}

function makeEnv(db: ReadOnlyVerifyD1, overrides: Record<string, unknown> = {}): CloudflareEnv {
  return {
    DB: db as any,
    RAZORPAY_KEY_ID: TEST_KEY_ID,
    RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
    CF_PAGES_BRANCH: RAZORPAY_PREVIEW_BRANCH,
    VITE_SUPABASE_URL: 'https://mock-preview-supabase.invalid',
    VITE_SUPABASE_ANON_KEY: 'mock_anon_key',
    ...overrides,
  } as CloudflareEnv;
}

function makeCtx(request: Request, env: CloudflareEnv): any {
  return {
    request,
    env,
    params: {},
    next: async () => new Response(null, { status: 204 }),
  };
}

let mockAuthUser: { id: string; email: string; role: string } | null = {
  id: OWNER_UID,
  email: OWNER_EMAIL,
  role: 'platform_owner',
};
let mockRazorpayStatus = 200;
let razorpayCalls: Array<{ url: string; method: string; auth: string }> = [];

const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : (input as Request).url;

  if (url.includes('/auth/v1/user')) {
    if (!mockAuthUser) return new Response('{}', { status: 401 });
    return new Response(
      JSON.stringify({
        id: mockAuthUser.id,
        email: mockAuthUser.email,
        email_confirmed_at: '2026-01-01T00:00:00.000Z',
        user_metadata: { full_name: 'Mock User' },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }

  if (url.includes('/rest/v1/profiles')) {
    if (!mockAuthUser) return new Response('[]', { status: 401 });
    return new Response(
      JSON.stringify([{ id: mockAuthUser.id, role: mockAuthUser.role, full_name: 'Mock User' }]),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }

  if (url.startsWith('https://api.razorpay.com/')) {
    const headers = new Headers(init?.headers || {});
    razorpayCalls.push({
      url,
      method: String(init?.method || 'GET').toUpperCase(),
      auth: headers.get('Authorization') || '',
    });
    const body =
      mockRazorpayStatus === 200
        ? {
            entity: 'collection',
            count: 1,
            items: [{ id: 'order_secret_should_never_appear', receipt: 'secret_rcpt', notes: { pii: 'hidden@example.com' } }],
          }
        : { error: { code: 'BAD_REQUEST_ERROR', description: 'Authentication failed secret_hint' } };
    return new Response(JSON.stringify(body), {
      status: mockRazorpayStatus,
      headers: { 'content-type': 'application/json' },
    });
  }

  throw new Error(`Unexpected URL in test-razorpay-verify-auth: ${url}`);
}) as typeof fetch;

async function run(): Promise<void> {
  console.log('====================================================================');
  console.log('READ-ONLY RAZORPAY PREVIEW AUTH VERIFICATION REGRESSIONS');
  console.log('====================================================================');

  try {
    await it('successful authentication returns PASS, HTTP 200, Test Mode, zero secrets/PII, zero D1 writes', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      mockRazorpayStatus = 200;
      razorpayCalls = [];

      const res = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db)
        )
      );

      assert.equal(res.status, 200);
      assert.equal(res.headers.get('Cache-Control'), 'no-store');
      const rawText = await res.text();
      assert.ok(!rawText.includes(TEST_KEY_ID), 'Must not expose full Key ID');
      assert.ok(!rawText.includes(TEST_KEY_SECRET), 'Must not expose Key Secret');
      assert.ok(!rawText.includes('Basic '), 'Must not expose Authorization header');
      assert.ok(!rawText.includes('order_secret_should_never_appear'), 'Must not leak upstream order items');
      assert.ok(!rawText.includes('hidden@example.com'), 'Must not leak upstream customer PII');

      const body = JSON.parse(rawText);
      assert.equal(body.status, 'PASS');
      assert.equal(body.authenticated, true);
      assert.equal(body.httpStatus, 200);
      assert.equal(body.mode, 'test');
      assert.equal(body.testMode, true);
      assert.equal(body.keyIdPrefix, 'rzp_test_');
      assert.ok(typeof body.checkedAt === 'string' && body.checkedAt.length > 10);

      assert.equal(razorpayCalls.length, 1);
      assert.equal(razorpayCalls[0].url, 'https://api.razorpay.com/v1/orders?count=1');
      assert.equal(razorpayCalls[0].method, 'GET');
      assert.equal(
        razorpayCalls[0].auth,
        'Basic ' + Buffer.from(`${TEST_KEY_ID}:${TEST_KEY_SECRET}`).toString('base64')
      );
      assert.equal(db.writes, 0);
    });

    await it('upstream HTTP 401 returns FAIL, upstream status 401, and never leaks credentials or upstream error body', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      mockRazorpayStatus = 401;
      razorpayCalls = [];

      const res = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db)
        )
      );

      assert.equal(res.status, 502);
      const rawText = await res.text();
      assert.ok(!rawText.includes(TEST_KEY_ID));
      assert.ok(!rawText.includes(TEST_KEY_SECRET));
      assert.ok(!rawText.includes('secret_hint'));

      const body = JSON.parse(rawText);
      assert.equal(body.status, 'FAIL');
      assert.equal(body.authenticated, false);
      assert.equal(body.httpStatus, 401);
      assert.equal(body.testMode, true);
      assert.equal(body.code, 'razorpay_gateway_auth_failed');
      assert.equal(db.writes, 0);
    });

    await it('missing Preview credentials fail closed with HTTP 503 and call neither Razorpay nor D1 writes', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      razorpayCalls = [];

      const res = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, { RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '' })
        )
      );

      assert.equal(res.status, 503);
      const body = (await res.json()) as Record<string, any>;
      assert.equal(body.status, 'FAIL');
      assert.equal(body.authenticated, false);
      assert.equal(body.httpStatus, null);
      assert.equal(body.code, 'razorpay_credentials_missing');
      assert.equal(razorpayCalls.length, 0);
      assert.equal(db.writes, 0);
    });

    await it('Live key in Preview is blocked with HTTP 403 and never calls api.razorpay.com', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      razorpayCalls = [];

      const res = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, { RAZORPAY_KEY_ID: 'rzp_live_blocked_in_preview' })
        )
      );

      assert.equal(res.status, 403);
      const body = (await res.json()) as Record<string, any>;
      assert.equal(body.status, 'FAIL');
      assert.equal(body.testMode, false);
      assert.equal(body.code, 'live_key_blocked_in_preview');
      assert.equal(razorpayCalls.length, 0);
    });

    await it('Production host and Production branch fail closed with HTTP 410 before auth or Razorpay calls', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      razorpayCalls = [];

      const prodHostRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request('https://vijay-visuals-site.pages.dev/api/razorpay/verify-auth', {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db)
        )
      );
      assert.equal(prodHostRes.status, 410);

      const prodBranchRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request('https://master.vijay-visuals-site.pages.dev/api/razorpay/verify-auth', {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, { CF_PAGES_BRANCH: 'master' })
        )
      );
      assert.equal(prodBranchRes.status, 410);
      assert.equal(razorpayCalls.length, 0);
      assert.equal(db.writes, 0);
    });

    await it('unauthenticated requests return HTTP 401 and non-owner users return HTTP 403', async () => {
      const db = new ReadOnlyVerifyD1();
      razorpayCalls = [];

      const unauthRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
          }),
          makeEnv(db)
        )
      );
      assert.equal(unauthRes.status, 401);

      mockAuthUser = { id: 'cust_1', email: 'customer@example.invalid', role: 'customer' };
      const customerRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer customer_session_token' },
          }),
          makeEnv(db)
        )
      );
      assert.equal(customerRes.status, 403);

      mockAuthUser = { id: 'admin_1', email: 'admin@example.invalid', role: 'super_admin' };
      const adminRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer admin_session_token' },
          }),
          makeEnv(db)
        )
      );
      assert.equal(adminRes.status, 403);
      assert.equal(razorpayCalls.length, 0);
    });

    await it('client helper attaches Owner session automatically, returns safe PASS/FAIL, and never exposes tokens', async () => {
      const seenHeaders: string[] = [];
      const passRes = await verifyRazorpayPreviewAuthConnection({
        hostname: RAZORPAY_PREVIEW_HOST,
        getToken: async () => 'owner_jwt_secret_never_expose',
        fetchFn: (async (_input: RequestInfo | URL, init?: RequestInit) => {
          const auth = new Headers(init?.headers || {}).get('Authorization') || '';
          seenHeaders.push(auth);
          return new Response(
            JSON.stringify({
              status: 'PASS',
              authenticated: true,
              httpStatus: 200,
              mode: 'test',
              testMode: true,
              keyIdPrefix: 'rzp_test_',
              keyIdMetadata: {
                configured: true,
                maskedKeyId: 'rzp_test_****xon6',
                expectedKeySuffix: 'xon6',
                matchesExpectedTestKeyId: true,
                matchesExpectedKeySuffix: true,
              },
              code: 'razorpay_test_auth_verified',
              message: 'Verified cleanly',
              checkedAt: '2026-12-08T08:30:00.000Z',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }) as typeof fetch,
      });

      assert.equal(seenHeaders[0], 'Bearer owner_jwt_secret_never_expose');
      assert.equal(passRes.status, 'PASS');
      assert.equal(passRes.authenticated, true);
      assert.equal(passRes.httpStatus, 200);
      assert.equal(passRes.testMode, true);
      assert.equal(passRes.keyIdPrefix, 'rzp_test_');
      assert.equal(passRes.keyIdMetadata?.maskedKeyId, 'rzp_test_****xon6');
      assert.equal(passRes.keyIdMetadata?.expectedKeySuffix, 'xon6');
      assert.equal(passRes.keyIdMetadata?.matchesExpectedKeySuffix, true);
      assert.ok(!JSON.stringify(passRes).includes('owner_jwt_secret_never_expose'));
      assert.ok(!JSON.stringify(passRes).includes(EXPECTED_PREVIEW_RAZORPAY_KEY_ID));

      const failRes = await verifyRazorpayPreviewAuthConnection({
        hostname: RAZORPAY_PREVIEW_HOST,
        getToken: async () => 'owner_jwt_secret_never_expose',
        fetchFn: (async () =>
          new Response(
            JSON.stringify({
              status: 'FAIL',
              authenticated: false,
              httpStatus: 401,
              mode: 'test',
              testMode: true,
              keyIdPrefix: 'rzp_test_',
              keyIdMetadata: {
                configured: true,
                maskedKeyId: 'rzp_test_****1234',
                expectedKeySuffix: 'xon6',
                matchesExpectedTestKeyId: false,
                matchesExpectedKeySuffix: false,
              },
              code: 'razorpay_gateway_auth_failed',
              message: 'Rejected',
              checkedAt: '2026-12-08T08:30:05.000Z',
            }),
            { status: 502, headers: { 'content-type': 'application/json' } }
          )) as typeof fetch,
      });
      assert.equal(failRes.status, 'FAIL');
      assert.equal(failRes.authenticated, false);
      assert.equal(failRes.httpStatus, 401);
      assert.equal(failRes.code, 'razorpay_gateway_auth_failed');
      assert.equal(failRes.keyIdMetadata?.maskedKeyId, 'rzp_test_****1234');
      assert.equal(failRes.keyIdMetadata?.expectedKeySuffix, 'xon6');
      assert.equal(failRes.keyIdMetadata?.matchesExpectedTestKeyId, false);
      assert.equal(failRes.keyIdMetadata?.matchesExpectedKeySuffix, false);
    });

    await it('client helper refuses Production host and missing Owner token before network fetch', async () => {
      let called = false;
      const noopFetch = (async () => {
        called = true;
        return new Response('{}', { status: 200 });
      }) as typeof fetch;

      await assert.rejects(
        () =>
          verifyRazorpayPreviewAuthConnection({
            hostname: 'vijay-visuals-site.pages.dev',
            getToken: async () => 'owner_jwt',
            fetchFn: noopFetch,
          }),
        /Preview hosts only/
      );

      await assert.rejects(
        () =>
          verifyRazorpayPreviewAuthConnection({
            hostname: RAZORPAY_PREVIEW_HOST,
            getToken: async () => null,
            fetchFn: noopFetch,
          }),
        /Platform Owner account/
      );
      assert.equal(called, false);
    });

    await it('Founder Workspace UI wires Verify Razorpay Test Connection behind Owner + Preview gates only', () => {
      const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
      const dashboardSource = fs.readFileSync(
        path.join(rootDir, 'src/components/BusinessOwnerDashboard.tsx'),
        'utf8'
      );
      assert.ok(dashboardSource.includes('Verify Razorpay Test Connection'));
      assert.ok(dashboardSource.includes('hasAccess && isPreviewLikeHost()'));
      assert.ok(dashboardSource.includes('verifyRazorpayPreviewAuthConnection'));
      assert.ok(dashboardSource.includes('Key ID Masked'));
      assert.ok(dashboardSource.includes('keyIdMetadata?.maskedKeyId'));
      assert.ok(dashboardSource.includes('Key Suffix Match'));
      assert.ok(dashboardSource.includes('matchesExpectedKeySuffix'));
      assert.ok(dashboardSource.includes('Expected suffix'));
      assert.ok(!dashboardSource.includes('RAZORPAY_KEY_SECRET'));
      assert.ok(!dashboardSource.includes('/api/razorpay/create-order'));
      assert.ok(!dashboardSource.includes('localStorage'));
    });

    await it('verify-auth returns masked Key ID, exact expected match, and Secret shape flags without leaking any secret characters or hashes', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      mockRazorpayStatus = 401;
      razorpayCalls = [];

      const distinctSecret = 'Zx9Qp4Lm8Rt2Wv6Yn3Kc7Bh5';
      const secretSha256 = crypto.createHash('sha256').update(distinctSecret).digest('hex');

      const res = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, {
            RAZORPAY_KEY_ID: EXPECTED_PREVIEW_RAZORPAY_KEY_ID,
            RAZORPAY_KEY_SECRET: distinctSecret,
          })
        )
      );

      assert.equal(res.status, 502);
      const rawText = await res.text();
      assert.ok(!rawText.includes(EXPECTED_PREVIEW_RAZORPAY_KEY_ID), 'Must not expose full expected Key ID');
      assert.ok(!rawText.includes('UAmFdXHSgvx'), 'Must mask middle characters of Key ID');
      assert.ok(!rawText.includes(distinctSecret), 'Must not expose secret');
      assert.ok(!rawText.includes(secretSha256), 'Must not expose secret hash');
      assert.ok(!rawText.includes(secretSha256.slice(0, 8)), 'Must not expose partial secret hash');
      for (let i = 0; i <= distinctSecret.length - 3; i += 1) {
        const chunk = distinctSecret.slice(i, i + 3);
        assert.ok(!rawText.includes(chunk), `Must not expose partial secret chunk "${chunk}"`);
      }

      const body = JSON.parse(rawText);
      assert.deepEqual(body.keyIdMetadata, {
        configured: true,
        maskedKeyId: 'rzp_test_****xon6',
        expectedKeySuffix: 'xon6',
        length: 23,
        normalizedLength: 23,
        matchesExpectedTestKeyId: true,
        matchesExpectedKeySuffix: true,
        hasWhitespace: false,
        hasQuotes: false,
        hasEquals: false,
      });
      assert.deepEqual(body.secretMetadata, {
        configured: true,
        length: 24,
        normalizedLength: 24,
        alphanumericOnly: true,
        hasWhitespace: false,
        hasQuotes: false,
        hasEquals: false,
        equalsConfiguredKeyId: false,
        startsWithRzpPrefix: false,
      });
    });

    await it('verify-auth detects Secret whitespace, quotes, equals-sign, and Key ID mismatch without leaking characters', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      mockRazorpayStatus = 401;

      const malformedSecret = ' "RAZORPAY_KEY_SECRET=Ab8Cd2Ef9Gh4Jk7Mn1Pq5Rs3"\n';
      const malformedRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, {
            RAZORPAY_KEY_ID: ` ${EXPECTED_PREVIEW_RAZORPAY_KEY_ID} `,
            RAZORPAY_KEY_SECRET: malformedSecret,
          })
        )
      );

      assert.equal(malformedRes.status, 502);
      const rawText = await malformedRes.text();
      assert.ok(!rawText.includes('Ab8Cd2Ef'));
      assert.ok(!rawText.includes('Mn1Pq5Rs3'));
      assert.ok(!rawText.includes('RAZORPAY_KEY_SECRET='));

      const body = JSON.parse(rawText);
      assert.equal(body.keyIdMetadata.maskedKeyId, 'rzp_test_****xon6');
      assert.equal(body.keyIdMetadata.length, 25);
      assert.equal(body.keyIdMetadata.normalizedLength, 23);
      assert.equal(body.keyIdMetadata.matchesExpectedTestKeyId, false);
      assert.equal(body.keyIdMetadata.matchesExpectedKeySuffix, true);
      assert.equal(body.keyIdMetadata.expectedKeySuffix, 'xon6');
      assert.equal(body.keyIdMetadata.hasWhitespace, true);
      assert.equal(body.secretMetadata.configured, true);
      assert.equal(body.secretMetadata.alphanumericOnly, false);
      assert.equal(body.secretMetadata.hasWhitespace, true);
      assert.equal(body.secretMetadata.hasQuotes, true);
      assert.equal(body.secretMetadata.hasEquals, true);
      assert.equal(body.secretMetadata.equalsConfiguredKeyId, false);
      assert.equal(body.secretMetadata.startsWithRzpPrefix, false);
    });

    await it('verify-auth reports a Key ID suffix mismatch with masked runtime suffix and no full key leak', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      mockRazorpayStatus = 401;

      const wrongSuffixKeyId = 'rzp_test_AbCdEfGh1234';
      const res = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, { RAZORPAY_KEY_ID: wrongSuffixKeyId })
        )
      );

      assert.equal(res.status, 502);
      const rawText = await res.text();
      assert.ok(!rawText.includes(wrongSuffixKeyId), 'Must not expose the full runtime Key ID');
      assert.ok(!rawText.includes('AbCdEfGh'), 'Must mask the middle of the runtime Key ID');
      assert.ok(!rawText.includes(TEST_KEY_SECRET), 'Must not expose the Secret');

      const body = JSON.parse(rawText);
      assert.equal(body.keyIdMetadata.maskedKeyId, 'rzp_test_****1234');
      assert.equal(body.keyIdMetadata.expectedKeySuffix, 'xon6');
      assert.equal(body.keyIdMetadata.matchesExpectedTestKeyId, false);
      assert.equal(body.keyIdMetadata.matchesExpectedKeySuffix, false);
      assert.equal(body.code, 'razorpay_gateway_auth_failed');
    });

    await it('verify-auth detects when Secret equals Key ID or starts with rzp_ without leaking Secret value', async () => {
      const db = new ReadOnlyVerifyD1();
      mockAuthUser = { id: OWNER_UID, email: OWNER_EMAIL, role: 'platform_owner' };
      mockRazorpayStatus = 401;

      const sameKeyIdRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, {
            RAZORPAY_KEY_ID: EXPECTED_PREVIEW_RAZORPAY_KEY_ID,
            RAZORPAY_KEY_SECRET: EXPECTED_PREVIEW_RAZORPAY_KEY_ID,
          })
        )
      );
      assert.equal(sameKeyIdRes.status, 502);
      const sameRawText = await sameKeyIdRes.text();
      assert.ok(!sameRawText.includes(EXPECTED_PREVIEW_RAZORPAY_KEY_ID), 'Must never leak Secret even if equal to Key ID');
      assert.ok(!sameRawText.includes('UAmFdXHSgvx'), 'Must mask middle characters');
      const sameBody = JSON.parse(sameRawText);
      assert.equal(sameBody.secretMetadata.equalsConfiguredKeyId, true);
      assert.equal(sameBody.secretMetadata.startsWithRzpPrefix, true);

      const otherRzpSecret = 'rzp_test_DifferentKey99';
      const otherRzpRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, {
            RAZORPAY_KEY_ID: EXPECTED_PREVIEW_RAZORPAY_KEY_ID,
            RAZORPAY_KEY_SECRET: otherRzpSecret,
          })
        )
      );
      assert.equal(otherRzpRes.status, 502);
      const otherRawText = await otherRzpRes.text();
      assert.ok(!otherRawText.includes(otherRzpSecret));
      assert.ok(!otherRawText.includes('DifferentKey99'));
      const otherBody = JSON.parse(otherRawText);
      assert.equal(otherBody.secretMetadata.equalsConfiguredKeyId, false);
      assert.equal(otherBody.secretMetadata.startsWithRzpPrefix, true);

      const emptySecretRes = await verifyRazorpayAuthGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/verify-auth`, {
            method: 'GET',
            headers: { Authorization: 'Bearer owner_session_token' },
          }),
          makeEnv(db, {
            RAZORPAY_KEY_ID: '',
            RAZORPAY_KEY_SECRET: '',
          })
        )
      );
      assert.equal(emptySecretRes.status, 503);
      const emptyBody = (await emptySecretRes.json()) as Record<string, any>;
      assert.equal(emptyBody.secretMetadata.equalsConfiguredKeyId, false);
      assert.equal(emptyBody.secretMetadata.startsWithRzpPrefix, false);
    });

    await it('public /api/razorpay/config endpoint never exposes keyIdMetadata or secretMetadata', async () => {
      const db = new ReadOnlyVerifyD1();
      const configRes = await razorpayConfigGet(
        makeCtx(
          new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/config`, {
            method: 'GET',
          }),
          makeEnv(db, {
            RAZORPAY_KEY_ID: EXPECTED_PREVIEW_RAZORPAY_KEY_ID,
            RAZORPAY_KEY_SECRET: 'Zx9Qp4Lm8Rt2Wv6Yn3Kc7Bh5',
            RAZORPAY_WEBHOOK_SECRET: 'whsec_test_only',
          })
        )
      );

      assert.equal(configRes.status, 200);
      const rawText = await configRes.text();
      assert.ok(!rawText.includes('keyIdMetadata'));
      assert.ok(!rawText.includes('secretMetadata'));
      assert.ok(!rawText.includes('maskedKeyId'));
      assert.ok(!rawText.includes('matchesExpectedTestKeyId'));
      assert.ok(!rawText.includes('xon6'));
      assert.ok(!rawText.includes('Zx9Qp4'));
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  console.log('--------------------------------------------------------------------');
  console.log(`RESULT: ${passed} passed, ${failed} failed`);
  console.log('====================================================================');
  if (failed > 0) process.exitCode = 1;
}

void run();
