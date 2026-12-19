// ============================================================================
// VIJAY VISUALS — SAAS PRICE CONFIG ADMIN TESTS
// Tests Owner/Admin price configuration API: list, set, withdraw, auth,
// validation, and that configuring prices never creates payments/entitlements.
// Uses isolated in-memory SQLite mocks — no real customer data, no D1 mutations.
// ============================================================================

import { describe, it, assert, beforeEach, afterEach, vi, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// Mock requireOwner BEFORE importing the admin price endpoint
const mockRequireOwner = vi.hoisted(() => vi.fn());

vi.mock('../functions/api/_auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../functions/api/_auth')>();
  return {
    ...actual,
    requireOwner: mockRequireOwner,
  };
});

// Import the admin price endpoint
import {
  onRequestGet as pricesGet,
  onRequestPost as pricesPost,
} from '../functions/api/saas/admin/prices';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MockEnv {
  DB: any;
  [key: string]: any;
}

interface MockRequest {
  method: string;
  url: string;
  headers: Headers;
  body: string | null;
  json(): Promise<any>;
  text(): Promise<string>;
  clone(): MockRequest;
}

interface AuthUser {
  id: string;
  authSubject: string;
  email: string;
  fullName: string;
  platformRole: string;
  isOwner: boolean;
  isSuperAdmin: boolean;
}

// ---------------------------------------------------------------------------
// Mock D1 (SQLite in-memory)
// ---------------------------------------------------------------------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(projectRoot, 'cloudflare', 'd1', 'migrations');

function createMockD1(): any {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const migrationFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const m of migrationFiles) {
    try { db.exec(fs.readFileSync(path.join(migrationsDir, m), 'utf-8')); } catch {}
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS vv_audit_log (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  return {
    prepare(sql: string) {
      let values: any[] = [];
      return {
        bind(...bound: any[]) {
          values = bound.map((v) => (v === undefined ? null : v));
          return this;
        },
        async first(colName?: string): Promise<any> {
          try {
            const row = db.prepare(sql).get(...values) as any;
            if (!row) return null;
            return colName ? row[colName] : row;
          } catch { return null; }
        },
        async all(): Promise<{ results: any[]; success: boolean }> {
          try { return { results: db.prepare(sql).all(...values) as any[], success: true }; }
          catch { return { results: [], success: false }; }
        },
        async run(): Promise<{ success: boolean; meta: any }> {
          try {
            const info = db.prepare(sql).run(...values);
            return { success: true, meta: { last_row_id: info.lastInsertRowid, changes: info.changes } };
          } catch (err: any) { return { success: false, meta: { changes: 0 }, error: err.message }; }
        },
      };
    },
  };
}

let mockDb: any;

function createMockRequest(
  method: string,
  url: string,
  body: any = null,
  token: string | null = 'valid-token'
): MockRequest {
  const headers = new Headers();
  headers.set('content-type', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);
  const jsonBody = body !== null ? JSON.stringify(body) : '';
  return {
    method, url, headers, body: jsonBody,
    json: async () => JSON.parse(jsonBody || '{}'),
    text: async () => jsonBody,
    clone() { return createMockRequest(method, url, body, token); },
  } as MockRequest;
}

function createMockEnv(db: any): MockEnv {
  return {
    DB: db,
    VITE_SUPABASE_URL: 'https://test.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
  } as MockEnv;
}

function authOk(userId: string, role: string = 'platform_owner'): AuthUser {
  return {
    id: userId,
    authSubject: `supabase-${userId}`,
    email: 'owner@test.com',
    fullName: 'Test Owner',
    platformRole: role as any,
    isOwner: role === 'platform_owner',
    isSuperAdmin: role === 'super_admin',
  };
}

function authFailure(status: number): { ok: false; response: Response } {
  return { ok: false, response: new Response(JSON.stringify({ error: 'test error' }), { status }) } as any;
}

beforeAll(() => { mockDb = createMockD1(); });

beforeEach(() => {
  mockRequireOwner.mockReset();
  mockDb = createMockD1();
});

afterEach(() => { vi.restoreAllMocks(); });

async function callGetPrices(userId = '1', token: string | null = 'valid-token'): Promise<Response> {
  mockRequireOwner.mockResolvedValue({ ok: true, user: authOk(userId) } as any);
  const req = createMockRequest('GET', 'https://test/api/saas/admin/prices', null, token);
  const env = createMockEnv(mockDb);
  return pricesGet({ request: req, env, params: {} } as any);
}

async function callPostPrices(body: any, userId = '1', token: string | null = 'valid-token'): Promise<Response> {
  mockRequireOwner.mockResolvedValue({ ok: true, user: authOk(userId) } as any);
  const req = createMockRequest('POST', 'https://test/api/saas/admin/prices', body, token);
  const env = createMockEnv(mockDb);
  return pricesPost({ request: req, env, params: {} } as any);
}

async function jsonBody(res: Response): Promise<any> {
  const text = await res.text();
  return text ? JSON.parse(text) : {};
}

// ============================================================================
// TEST SUITES
// ============================================================================

describe('SaaS Price Config — Authentication', () => {
  it('GET prices returns 401 without auth', async () => {
    mockRequireOwner.mockResolvedValue(authFailure(401) as any);
    const req = createMockRequest('GET', 'https://test/api/saas/admin/prices', null, null);
    const env = createMockEnv(mockDb);
    const res = await pricesGet({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 401);
  });

  it('POST prices returns 401 without auth', async () => {
    mockRequireOwner.mockResolvedValue(authFailure(401) as any);
    const req = createMockRequest('POST', 'https://test/api/saas/admin/prices', { moduleCode: 'vcard', billingCycle: 'monthly', priceInr: 300 }, null);
    const env = createMockEnv(mockDb);
    const res = await pricesPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 401);
  });
});

describe('SaaS Price Config — List', () => {
  it('GET returns catalog with defaults and seeded published prices', async () => {
    const res = await callGetPrices();
    assert.strictEqual(res.status, 200);
    const body = await jsonBody(res);
    assert.ok(Array.isArray(body.catalog));
    assert.ok(body.catalog.length >= 5);
    const vcard = body.catalog.find((c: any) => c.moduleCode === 'vcard');
    assert.ok(vcard);
    assert.strictEqual(vcard.monthly.priceInr, 299);
    assert.strictEqual(vcard.monthly.published, true);
    assert.strictEqual(vcard.yearly.priceInr, 2999);
    assert.strictEqual(vcard.yearly.published, true);
  });

  it('GET includes config rows', async () => {
    const res = await callGetPrices();
    const body = await jsonBody(res);
    assert.ok(Array.isArray(body.config));
    assert.ok(body.config.length >= 10, 'Should have 10 seeded price rows (5 modules x 2 cycles)');
  });
});

describe('SaaS Price Config — Set/Update', () => {
  it('POST sets a new price and persists', async () => {
    const res = await callPostPrices({ moduleCode: 'vcard', billingCycle: 'monthly', priceInr: 350 });
    assert.strictEqual(res.status, 201);
    const body = await jsonBody(res);
    assert.strictEqual(body.ok, true);
    assert.strictEqual(body.priceInr, 350);
    assert.strictEqual(body.published, true);

    // Verify persisted via GET
    const getRes = await callGetPrices();
    const getBody = await jsonBody(getRes);
    const vcard = getBody.catalog.find((c: any) => c.moduleCode === 'vcard');
    assert.strictEqual(vcard.monthly.priceInr, 350);
  });

  it('POST withdraws a price with published=false', async () => {
    const res = await callPostPrices({ moduleCode: 'vcard', billingCycle: 'monthly', priceInr: 1, published: false });
    assert.strictEqual(res.status, 201);
    const body = await jsonBody(res);
    assert.strictEqual(body.published, false);

    const getRes = await callGetPrices();
    const getBody = await jsonBody(getRes);
    const vcard = getBody.catalog.find((c: any) => c.moduleCode === 'vcard');
    assert.strictEqual(vcard.monthly.published, false);
  });

  it('POST validates moduleCode (rejects unknown)', async () => {
    const res = await callPostPrices({ moduleCode: 'website-builder', billingCycle: 'monthly', priceInr: 100 });
    assert.strictEqual(res.status, 400);
  });

  it('POST validates billingCycle', async () => {
    const res = await callPostPrices({ moduleCode: 'vcard', billingCycle: 'weekly', priceInr: 100 });
    assert.strictEqual(res.status, 400);
  });

  it('POST rejects negative price', async () => {
    const res = await callPostPrices({ moduleCode: 'vcard', billingCycle: 'monthly', priceInr: -100 });
    assert.strictEqual(res.status, 400);
  });

  it('POST rejects zero price when publishing', async () => {
    const res = await callPostPrices({ moduleCode: 'vcard', billingCycle: 'monthly', priceInr: 0 });
    assert.strictEqual(res.status, 400);
  });
});

describe('SaaS Price Config — No Payment/Entitlement Fabrication', () => {
  it('configuring a price does not create payments or subscriptions', async () => {
    await callPostPrices({ moduleCode: 'vcard', billingCycle: 'monthly', priceInr: 400 });

    const paymentCount = await mockDb.prepare('SELECT COUNT(*) as c FROM platform_payments').first('c') as number;
    const subCount = await mockDb.prepare('SELECT COUNT(*) as c FROM saas_module_subscriptions').first('c') as number;
    assert.strictEqual(paymentCount, 0, 'Configuring a price must not create payments');
    assert.strictEqual(subCount, 0, 'Configuring a price must not create subscriptions');
  });

  it('configuring a price does not create trial grants', async () => {
    await callPostPrices({ moduleCode: 'vcard', billingCycle: 'monthly', priceInr: 400 });
    const trialCount = await mockDb.prepare('SELECT COUNT(*) as c FROM saas_trial_grants').first('c') as number;
    assert.strictEqual(trialCount, 0, 'Configuring a price must not create trial grants');
  });
});
