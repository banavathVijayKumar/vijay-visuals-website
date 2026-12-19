// ============================================================================
// PRICING API RESILIENCE REGRESSIONS — LOCAL, MOCKED, NO REMOTE WRITES
// Verifies templates and packages APIs handle missing D1 tables gracefully
// instead of throwing Error 1101.
// ============================================================================

import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

if (!globalThis.crypto) (globalThis as any).crypto = webcrypto;

import { onRequestGet as templatesGet } from '../functions/api/platform/pricing/templates';
import { onRequestGet as packagesGet } from '../functions/api/platform/pricing/packages';
import type { CloudflareEnv, D1Database, PagesContext } from '../functions/api/_shared';

function makeD1(shouldThrow: boolean): D1Database {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql: string) => {
    if (shouldThrow) throw new Error(`no such table: ${sql.split('FROM')[1]?.trim().split(' ')[0] ?? 'unknown'}`);
    return {
      bind(..._bound: unknown[]) { return this; },
      async all<T = any>() { return { results: [] as T[], success: true }; },
      async first<T = any>(_col?: string) { return null; },
      async run() { return { success: true, meta: { changes: 0, last_row_id: 0 } }; },
    };
  };
  return {
    prepare(sql: string) { return prepare(sql); },
    async exec(_sql: string) {},
  } as unknown as D1Database;
}

function context(env: CloudflareEnv): PagesContext {
  const request = new Request('https://preview.local/api/platform/pricing/templates', { method: 'GET' });
  return { request, env, params: {}, next: async () => new Response() } as PagesContext;
}

async function json<T = any>(res: Response): Promise<T> { return (await res.json()) as T; }

async function main() {
  // --- Test 1: templates API with missing table → fallback, no throw ---
  {
    const env: CloudflareEnv = { DB: makeD1(true) } as CloudflareEnv;
    const res = await templatesGet(context(env));
    assert.strictEqual(res.status, 200, 'templates API should return 200 with missing table');
    const body = await json<{ templates: unknown[]; notice: string }>(res);
    assert.ok(Array.isArray(body.templates), 'templates should be an array');
    assert.ok(body.templates.length > 0, 'should have fallback templates');
    assert.ok(body.notice.includes('no extra charge'), 'notice should mention templates included');
    console.log('PASS: templates API fallback on missing table');
  }

  // --- Test 2: packages API with missing table → fallback, no throw ---
  {
    const env: CloudflareEnv = { DB: makeD1(true) } as CloudflareEnv;
    const res = await packagesGet(context(env));
    assert.strictEqual(res.status, 200, 'packages API should return 200 with missing table');
    const body = await json<{ packages: unknown[]; notice: string }>(res);
    assert.ok(Array.isArray(body.packages), 'packages should be an array');
    assert.ok(body.packages.length > 0, 'should have fallback packages');
    assert.ok(body.notice.includes('Database table unavailable'), 'notice should mention table unavailable');
    console.log('PASS: packages API fallback on missing table');
  }

  // --- Test 3: templates API with null DB → fallback, no throw ---
  {
    const env: CloudflareEnv = {} as CloudflareEnv;
    const res = await templatesGet(context(env));
    assert.strictEqual(res.status, 200, 'templates API should return 200 with null DB');
    const body = await json<{ templates: unknown[] }>(res);
    assert.ok(Array.isArray(body.templates), 'templates should be an array');
    assert.ok(body.templates.length > 0, 'should have fallback templates');
    console.log('PASS: templates API fallback on null DB');
  }

  // --- Test 4: packages API with null DB → fallback, no throw ---
  {
    const env: CloudflareEnv = {} as CloudflareEnv;
    const res = await packagesGet(context(env));
    assert.strictEqual(res.status, 200, 'packages API should return 200 with null DB');
    const body = await json<{ packages: unknown[] }>(res);
    assert.ok(Array.isArray(body.packages), 'packages should be an array');
    assert.ok(body.packages.length > 0, 'should have fallback packages');
    console.log('PASS: packages API fallback on null DB');
  }

  // --- Test 5: templates API with empty DB results → returns empty array, no throw ---
  {
    const env: CloudflareEnv = { DB: makeD1(false) } as CloudflareEnv;
    const res = await templatesGet(context(env));
    assert.strictEqual(res.status, 200, 'templates API should return 200 with empty DB');
    const body = await json<{ templates: unknown[] }>(res);
    assert.ok(Array.isArray(body.templates), 'templates should be an array');
    console.log('PASS: templates API with empty DB results');
  }

  // --- Test 6: packages API with empty DB results → returns empty array, no throw ---
  {
    const env: CloudflareEnv = { DB: makeD1(false) } as CloudflareEnv;
    const res = await packagesGet(context(env));
    assert.strictEqual(res.status, 200, 'packages API should return 200 with empty DB');
    const body = await json<{ packages: unknown[] }>(res);
    assert.ok(Array.isArray(body.packages), 'packages should be an array');
    console.log('PASS: packages API with empty DB results');
  }

  console.log('\nAll 6 pricing API resilience tests passed.');
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
