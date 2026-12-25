// ============================================================================
// RAZORPAY PREVIEW VERIFY-AUTH — AUTHENTICATED / UNAUTHENTICATED REGRESSIONS
// Local source only: no network, no real payment, no keys, no secrets, no D1
// writes, no Production access, no deploy.
// Tests that verifyRazorpayPreviewAuthConnection sends the Bearer token and
// that verify-auth.ts requires Owner authentication.
// ============================================================================

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

function it(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    void fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error: any) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error?.message || error}`);
  }
}

// ---------------------------------------------------------------
// 1. getAuthAccessToken lazily initializes Supabase client
// ---------------------------------------------------------------
it('getAuthAccessToken initializes Supabase client lazily when null', () => {
  const apiSrc = fs.readFileSync(path.join(root, 'src/lib/api.ts'), 'utf8');

  assert(
    apiSrc.includes("const { initSupabaseClient } = await import('./supabase');"),
    'getAuthAccessToken imports initSupabaseClient lazily'
  );
  assert(
    apiSrc.includes('client = await initSupabaseClient();'),
    'getAuthAccessToken awaits initSupabaseClient when client is null'
  );
  assert(
    apiSrc.includes('if (!client) return null;'),
    'getAuthAccessToken returns null if client still unavailable after init'
  );
  assert(
    apiSrc.includes('const { data } = await client.auth.getSession();'),
    'getAuthAccessToken calls client.auth.getSession()'
  );
  assert(
    apiSrc.includes('return data.session?.access_token || null;'),
    'getAuthAccessToken returns session access token or null'
  );
});

// ---------------------------------------------------------------
// 2. verifyRazorpayPreviewAuthConnection sends Bearer token header
// ---------------------------------------------------------------
it('verifyRazorpayPreviewAuthConnection sends Authorization Bearer header', () => {
  const clientSrc = fs.readFileSync(path.join(root, 'src/lib/razorpayPreviewClient.ts'), 'utf8');

  assert(
    clientSrc.includes("Authorization: `Bearer ${token}`"),
    'verifyRazorpayPreviewAuthConnection sets Authorization Bearer header'
  );
  assert(
    clientSrc.includes("const token = String((await getToken()) || '').trim();"),
    'verifyRazorpayPreviewAuthConnection obtains token from getAuthAccessToken'
  );
  assert(
    clientSrc.includes("const { getAuthAccessToken } = await import('./api');"),
    'verifyRazorpayPreviewAuthConnection imports getAuthAccessToken from api module'
  );
});

// ---------------------------------------------------------------
// 3. verifyRazorpayPreviewAuthConnection throws when no token (unauthenticated)
// ---------------------------------------------------------------
it('verifyRazorpayPreviewAuthConnection throws when no access token available', () => {
  const clientSrc = fs.readFileSync(path.join(root, 'src/lib/razorpayPreviewClient.ts'), 'utf8');

  assert(
    clientSrc.includes("if (!token) {"),
    'verifyRazorpayPreviewAuthConnection checks for missing token'
  );
  assert(
    clientSrc.includes("throw new Error('Sign in with the Platform Owner account to run this check.')"),
    'verifyRazorpayPreviewAuthConnection throws sign-in error when no token'
  );
});

// ---------------------------------------------------------------
// 4. verify-auth.ts requires Owner authentication via requireOwner
// ---------------------------------------------------------------
it('verify-auth.ts calls requireOwner before proceeding', () => {
  const endpointSrc = fs.readFileSync(
    path.join(root, 'functions/api/razorpay/verify-auth.ts'),
    'utf8'
  );

  assert(
    endpointSrc.includes('const auth = await requireOwner(context.request, context.env);'),
    'verify-auth.ts calls requireOwner'
  );
  assert(
    endpointSrc.includes('if (!auth.ok) return auth.response;'),
    'verify-auth.ts returns auth response when not ok'
  );
  assert(
    endpointSrc.includes('Owner-only read-only Razorpay auth check'),
    'verify-auth.ts documents Owner-only requirement'
  );
  assert(
    endpointSrc.includes("import { verifyRazorpayAuth } from './_shared';"),
    'verify-auth.ts delegates Razorpay verification to _shared'
  );
  assert(
    endpointSrc.includes('const verification = await verifyRazorpayAuth(context.env, context.request);'),
    'verify-auth.ts calls verifyRazorpayAuth'
  );
});

  // ---------------------------------------------------------------
  // 5. verify-auth.ts enforces strict host/mode isolation via _shared
  // ---------------------------------------------------------------
  it('verify-auth.ts blocks mismatched host requests via verifyRazorpayAuth', () => {
    const endpointSrc = fs.readFileSync(
      path.join(root, 'functions/api/razorpay/verify-auth.ts'),
      'utf8'
    );

    assert(
      endpointSrc.includes('verifyRazorpayAuth(context.env, context.request)'),
      'verify-auth.ts delegates Production/Preview host checks to _shared'
    );
    assert(
      endpointSrc.includes('Enforces strict Preview (rzp_test_) vs Production (rzp_live_) isolation.'),
      'verify-auth.ts documents Preview/Production isolation'
    );
    assert(
      endpointSrc.includes('return json(verification.result, verification.httpCode);'),
      'verify-auth.ts returns sanitized verification result'
    );
  });

// ---------------------------------------------------------------
// 6. verify-auth.ts reads only Razorpay Preview env vars, no secrets exposed
// ---------------------------------------------------------------
it('verify-auth.ts does not expose secrets in response', () => {
  const endpointSrc = fs.readFileSync(
    path.join(root, 'functions/api/razorpay/verify-auth.ts'),
    'utf8'
  );

  assert(
    endpointSrc.includes('return json(verification.result, verification.httpCode);'),
    'verify-auth.ts returns only sanitized result, no secrets'
  );
  assert(
    !endpointSrc.includes('RAZORPAY_KEY_SECRET') &&
    !endpointSrc.includes('RAZORPAY_KEY_ID'),
    'verify-auth.ts does not reference secret names directly (delegates to _shared)'
  );
});

// ---------------------------------------------------------------
// 7. RazorpayPreviewAuthResult exposes sanitized keyIdMetadata and secretMetadata
// ---------------------------------------------------------------
it('RazorpayPreviewAuthResult extends with keyIdMetadata and secretMetadata', () => {
  const clientSrc = fs.readFileSync(path.join(root, 'src/lib/razorpayPreviewClient.ts'), 'utf8');

  assert(clientSrc.includes('export interface RazorpayPreviewKeyIdMetadata'), 'keyIdMetadata interface exported');
  assert(clientSrc.includes('export interface RazorpayPreviewSecretMetadata'), 'secretMetadata interface exported');
  assert(clientSrc.includes('keyIdMetadata?: RazorpayPreviewKeyIdMetadata;'), 'RazorpayPreviewAuthResult includes keyIdMetadata');
  assert(clientSrc.includes('secretMetadata?: RazorpayPreviewSecretMetadata;'), 'RazorpayPreviewAuthResult includes secretMetadata');
  assert(clientSrc.includes('parsed.keyIdMetadata'), 'client parses keyIdMetadata');
  assert(clientSrc.includes('parsed.secretMetadata'), 'client parses secretMetadata');
  assert(clientSrc.includes('typeof raw.maskedKeyId === \'string\''), 'maskedKeyId parsed only when string');
  assert(clientSrc.includes('Number.isFinite'), 'length/normalizedLength guarded by Number.isFinite');
});

it('Owner Dashboard displays all sanitized credential metadata fields', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(root, 'src/components/BusinessOwnerDashboard.tsx'),
    'utf8'
  );

  for (const label of [
    'Key ID Configured',
    'Key ID Length',
    'Key ID Normalized Length',
    'Key ID matches expected test ID',
    'Key ID has whitespace',
    'Key ID has quotes',
    'Key ID has equals sign',
    'Secret Configured',
    'Secret Length',
    'Secret Normalized Length',
    'Secret alphanumeric-only',
    'Secret has whitespace',
    'Secret has quotes',
    'Secret has equals sign',
    'Secret equals Key ID',
    'Secret starts with rzp_ Prefix',
  ]) {
    assert(dashboardSrc.includes(label), `dashboard must display ${label}`);
  }
  assert(dashboardSrc.includes('Unavailable'), 'dashboard handles missing metadata as Unavailable');
  assert(!dashboardSrc.includes('RAZORPAY_KEY_SECRET'));
  assert(!dashboardSrc.includes('/api/razorpay/create-order'));
  assert(!dashboardSrc.includes('RAZORPAY_KEY_SECRET'));
  assert(!dashboardSrc.includes('/api/razorpay/create-order'));
  assert(!dashboardSrc.includes('localStorage'));
});

// ---------------------------------------------------------------
console.log(`\nRazorpay verify-auth regression tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
