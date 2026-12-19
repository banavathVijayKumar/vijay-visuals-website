// ============================================================================
// CLOUDFLARE WORKER ERROR 1101 — MIDDLEWARE SAFETY NET REGRESSION TESTS
// Local source only: no network, no real payment, no keys, no secrets, no D1
// writes, no Production access, no deploy.
// Tests that the Pages Functions middleware wraps await next() in try/catch
// to prevent unhandled exceptions from propagating as Worker Error 1101.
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
// 1. Middleware onRequest wraps entire body in try/catch
// ---------------------------------------------------------------
it('middleware onRequest wraps entire body in try/catch', () => {
  const middlewareSrc = fs.readFileSync(
    path.join(root, 'functions/_middleware.ts'),
    'utf8'
  );

  // Verify try block starts after pathname initialization in onRequest
  const onRequestIndex = middlewareSrc.indexOf('export async function onRequest');
  const pathnameIndex = middlewareSrc.indexOf('const pathname = normalizePathname(url.pathname);', onRequestIndex);
  const tryIndex = middlewareSrc.indexOf('  try {', pathnameIndex);
  assert(tryIndex > -1, 'try block exists in onRequest after pathname initialization');
  assert(tryIndex > pathnameIndex, 'try block starts after pathname initialization');

  // Verify catch block exists at the end
  const catchIndex = middlewareSrc.indexOf('} catch (err: any) {');
  assert(catchIndex > tryIndex, 'catch block exists after try block');

  // Verify catch block returns JSON error for API routes
  assert(
    middlewareSrc.includes('pathname.startsWith(\'/api/\')'),
    'catch block checks for API routes'
  );
  assert(
    middlewareSrc.includes("error: 'Internal server error'"),
    'catch block returns Internal server error for API routes'
  );
  assert(
    middlewareSrc.includes("code: 'INTERNAL_ERROR'"),
    'catch block returns INTERNAL_ERROR code'
  );
  assert(
    middlewareSrc.includes('status: 500'),
    'catch block returns HTTP 500'
  );
});

// ---------------------------------------------------------------
// 2. Catch block applies CORS headers for API routes
// ---------------------------------------------------------------
it('middleware catch block applies CORS headers for API errors', () => {
  const middlewareSrc = fs.readFileSync(
    path.join(root, 'functions/_middleware.ts'),
    'utf8'
  );

  assert(
    middlewareSrc.includes('return applyCorsHeaders('),
    'catch block calls applyCorsHeaders for API errors'
  );
  assert(
    middlewareSrc.includes("'Content-Type': 'application/json; charset=utf-8'"),
    'catch block sets JSON content type'
  );
  assert(
    middlewareSrc.includes("'Cache-Control': 'no-store'"),
    'catch block sets no-store cache control'
  );
});

// ---------------------------------------------------------------
// 3. Catch block returns HTML error for non-API routes
// ---------------------------------------------------------------
it('middleware catch block returns HTML error for non-API routes', () => {
  const middlewareSrc = fs.readFileSync(
    path.join(root, 'functions/_middleware.ts'),
    'utf8'
  );

  assert(
    middlewareSrc.includes('text/html; charset=utf-8'),
    'catch block returns HTML content type for non-API routes'
  );
});

// ---------------------------------------------------------------
// 4. Dashboard D1 queries are wrapped in try/catch
// ---------------------------------------------------------------
it('dashboard.ts wraps all D1 queries in try/catch', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(root, 'functions/api/customer/dashboard.ts'),
    'utf8'
  );

  // Count try/catch blocks around D1 queries
  const tryCount = (dashboardSrc.match(/try \{/g) || []).length;
  const catchCount = (dashboardSrc.match(/} catch \{/g) || []).length;
  assert(tryCount >= 3, 'dashboard.ts has at least 3 try/catch blocks for D1 queries');
  assert(catchCount >= 3, 'dashboard.ts has at least 3 catch blocks for D1 queries');
});

// ---------------------------------------------------------------
// 5. Website-draft create.ts read-back is wrapped in try/catch
// ---------------------------------------------------------------
it('website-draft create.ts read-back query is wrapped in try/catch', () => {
  const createSrc = fs.readFileSync(
    path.join(root, 'functions/api/customer/website-draft/create.ts'),
    'utf8'
  );

  assert(
    createSrc.includes('let createdRow: {'),
    'create.ts uses let for createdRow (reassigned in catch)'
  );
  assert(
    createSrc.includes('} catch {'),
    'create.ts has catch block for read-back query'
  );
  assert(
    createSrc.includes('createdRow = null;'),
    'create.ts sets createdRow to null on catch'
  );
});

// ---------------------------------------------------------------
// 6. Auth functions wrap all D1 queries in try/catch
// ---------------------------------------------------------------
it('auth.ts wraps D1 queries in try/catch', () => {
  const authSrc = fs.readFileSync(
    path.join(root, 'functions/api/_auth.ts'),
    'utf8'
  );

  // Count try/catch blocks
  const tryCount = (authSrc.match(/try \{/g) || []).length;
  const catchCount = (authSrc.match(/} catch \{/g) || []).length;
  assert(tryCount >= 5, 'auth.ts has at least 5 try/catch blocks');
  assert(catchCount >= 5, 'auth.ts has at least 5 catch blocks');
});

// ---------------------------------------------------------------
// Summary
// ---------------------------------------------------------------
console.log(`\nWorker Error 1101 regression tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
