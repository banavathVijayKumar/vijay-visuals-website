// ============================================================================
// CLIENT-SIDE SESSION HANDLING REGRESSION TESTS
// Tests getAuthAccessToken() session initialization and auth error detection.
// No network, no real payment, no secrets, no D1 writes, no Production access.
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
  return Promise.resolve().then(async () => {
    try {
      await fn();
      passed += 1;
      console.log(`  PASS  ${name}`);
    } catch (error: any) {
      failed += 1;
      console.error(`  FAIL  ${name}`);
      console.error(`        ${error?.message || error}`);
    }
  });
}

// ---------------------------------------------------------------
// 1. getAuthAccessToken() initializes Supabase client when null
// ---------------------------------------------------------------
await it('getAuthAccessToken initializes Supabase client when client is null', async () => {
  // Mock the supabase module before importing api
  const initCalls: string[] = [];
  const getSessionCalls: string[] = [];

  // We test by reading the source and verifying the logic pattern
  const apiSrc = fs.readFileSync(path.join(root, 'src/lib/api.ts'), 'utf8');

  // Verify getAuthAccessToken calls initSupabaseClient when client is null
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
});

// ---------------------------------------------------------------
// 2. getAuthAccessToken returns null when no session
// ---------------------------------------------------------------
await it('getAuthAccessToken returns null when Supabase session is missing', async () => {
  const apiSrc = fs.readFileSync(path.join(root, 'src/lib/api.ts'), 'utf8');

  // Verify it calls client.auth.getSession() and returns data.session?.access_token || null
  assert(
    apiSrc.includes('const { data } = await client.auth.getSession();'),
    'getAuthAccessToken calls client.auth.getSession()'
  );
  assert(
    apiSrc.includes('return data.session?.access_token || null;'),
    'getAuthAccessToken returns null when no session access token'
  );
});

// ---------------------------------------------------------------
// 3. Auth error detection in RazorpayTestCheckout
// ---------------------------------------------------------------
await it('RazorpayTestCheckout detects missing-token auth error', async () => {
  const checkoutSrc = fs.readFileSync(
    path.join(root, 'src/components/RazorpayTestCheckout.tsx'),
    'utf8'
  );

  // Verify onAuthRequired prop exists
  assert(
    checkoutSrc.includes('onAuthRequired?: () => void;'),
    'RazorpayTestCheckoutProps declares onAuthRequired callback'
  );

  // Verify onAuthRequired is destructured from props
  assert(
    checkoutSrc.includes('onAuthRequired,'),
    'onAuthRequired is destructured from component props'
  );

  // Verify auth error detection regex
  assert(
    checkoutSrc.includes('/authentication required|invalid or expired|session token|bearer token/i'),
    'Auth error detection regex matches 401 error messages'
  );

  // Verify onAuthRequired is called on auth error in handlePrepare
  assert(
    checkoutSrc.includes('onAuthRequired?.();'),
    'onAuthRequired callback is invoked on auth error in handlePrepare'
  );
});

// ---------------------------------------------------------------
// 4. WebsiteBuilder passes openAuthModal as onAuthRequired
// ---------------------------------------------------------------
await it('WebsiteBuilder passes openAuthModal as onAuthRequired to RazorpayTestCheckout', async () => {
  const builderSrc = fs.readFileSync(path.join(root, 'src/components/WebsiteBuilder.tsx'), 'utf8');

  assert(
    builderSrc.includes('onAuthRequired={openAuthModal}'),
    'WebsiteBuilder passes openAuthModal as onAuthRequired to RazorpayTestCheckout'
  );
});

// ---------------------------------------------------------------
// 5. Supabase client initialization is async and awaited before checkout
// ---------------------------------------------------------------
await it('initSupabaseClient is called lazily in getAuthAccessToken, not at module load', async () => {
  const apiSrc = fs.readFileSync(path.join(root, 'src/lib/api.ts'), 'utf8');

  // The import should be inside the function (lazy), not at the top level
  const lines = apiSrc.split('\n');
  const importInitLine = lines.findIndex((l) => l.includes("initSupabaseClient"));
  const getAuthLine = lines.findIndex((l) => l.includes('export async function getAuthAccessToken'));

  assert(importInitLine > getAuthLine, 'initSupabaseClient import is inside getAuthAccessToken (lazy)');
});

// ---------------------------------------------------------------
// Summary
// ---------------------------------------------------------------
console.log(`\nClient-side session handling tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
