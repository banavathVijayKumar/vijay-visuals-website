// ============================================================================
// VIJAY VISUALS — SAAS 7-DAY FREE TRIAL REGRESSION TESTS
// Tests the POST /api/saas/trial grant endpoint for authentication,
// idempotency (one trial per customer), no automatic module enablement,
// and website-builder exclusion from the customer trial catalog.
// Uses isolated in-memory SQLite mocks — no real customer data, no D1 mutations.
// ============================================================================

import { describe, it, assert, beforeEach, afterEach, vi, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Mock requireUser BEFORE importing the trial handler (it imports _auth)
// ---------------------------------------------------------------------------

const mockRequireUser = vi.hoisted(() => vi.fn());

vi.mock('../functions/api/_auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../functions/api/_auth')>();
  return {
    ...actual,
    requireUser: mockRequireUser,
  };
});

// ---------------------------------------------------------------------------
// Imports (after mock)
// ---------------------------------------------------------------------------

import {
  onRequestPost as trialPost,
} from '../functions/api/saas/trial';
import { SAAS_MODULE_PLANS } from '../functions/api/_saasPlans';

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
// Mock D1 (SQLite in-memory, mirrors D1Statement interface)
// ---------------------------------------------------------------------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(projectRoot, 'cloudflare', 'd1', 'migrations');

function createMockD1(): any {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');

  // tenants must exist before migrations (0054/0055 reference tenants.id)
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Apply all migrations (includes 0056 saas_trial_grants + saas_module_subscriptions)
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const m of migrationFiles) {
    try {
      db.exec(fs.readFileSync(path.join(migrationsDir, m), 'utf-8'));
    } catch {
      // Migration may partially fail in SQLite; tables that exist are sufficient.
    }
  }

  // Ensure vv_audit_log exists (writeAuditLog writes to it)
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
          } catch {
            return null;
          }
        },
        async all(): Promise<{ results: any[]; success: boolean }> {
          try {
            return {
              results: db.prepare(sql).all(...values) as any[],
              success: true,
            };
          } catch {
            return { results: [], success: false };
          }
        },
        async run(): Promise<{ success: boolean; meta: any }> {
          try {
            const info = db.prepare(sql).run(...values);
            return {
              success: true,
              meta: { last_row_id: info.lastInsertRowid, changes: info.changes },
            };
          } catch (err: any) {
            return { success: false, meta: { changes: 0 }, error: err.message };
          }
        },
      };
    },
  };
}

let mockDb: any;

// ---------------------------------------------------------------------------
// Mock request factory
// ---------------------------------------------------------------------------

function createMockRequest(
  method: string,
  url: string,
  body: any = null,
  token: string | null = 'valid-token',
  ip = '127.0.0.1'
): MockRequest {
  const headers = new Headers();
  headers.set('content-type', 'application/json');
  headers.set('cf-connecting-ip', ip);
  if (token) headers.set('authorization', `Bearer ${token}`);
  const jsonBody = body !== null ? JSON.stringify(body) : '';
  return {
    method,
    url,
    headers,
    body: jsonBody,
    json: async () => JSON.parse(jsonBody || '{}'),
    text: async () => jsonBody,
    clone() {
      return createMockRequest(method, url, body, token, ip);
    },
  } as MockRequest;
}

function createMockEnv(db: any): MockEnv {
  return {
    DB: db,
    VITE_SUPABASE_URL: 'https://test.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
  } as MockEnv;
}

// ---------------------------------------------------------------------------
// Auth result helpers
// ---------------------------------------------------------------------------

function authOk(userId: string, role: string = 'customer', email = 'customer@test.com'): AuthUser {
  return {
    id: userId,
    authSubject: `supabase-${userId}`,
    email,
    fullName: 'Test Customer',
    platformRole: role as any,
    isOwner: role === 'platform_owner',
    isSuperAdmin: role === 'super_admin',
  };
}

function authFailure(status: number): { ok: false; response: Response } {
  return {
    ok: false,
    response: new Response(JSON.stringify({ error: 'test error' }), { status }),
  } as { ok: false; response: Response };
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeAll(() => {
  mockDb = createMockD1();
});

beforeEach(() => {
  mockRequireUser.mockReset();
  mockDb = createMockD1();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Helper: call trial handler and parse JSON response
// ---------------------------------------------------------------------------

async function callTrialHandler(
  body: any = null,
  token: string | null = 'valid-token',
  userId: string = '1'
): Promise<Response> {
  mockRequireUser.mockResolvedValue({
    ok: true,
    user: authOk(userId),
  } as any);

  const req = createMockRequest('POST', 'https://test/api/saas/trial', body, token);
  const env = createMockEnv(mockDb);
  return trialPost({ request: req, env, params: {} } as any);
}

async function callTrialHandlerUnauthenticated(): Promise<Response> {
  mockRequireUser.mockResolvedValue(authFailure(401) as any);
  const req = createMockRequest('POST', 'https://test/api/saas/trial', null, null);
  const env = createMockEnv(mockDb);
  return trialPost({ request: req, env, params: {} } as any);
}

// ---------------------------------------------------------------------------
// Seed helpers
// ---------------------------------------------------------------------------

function seedTenant(db: any, id: number, ownerId: string): void {
  db.prepare('INSERT INTO tenants (id, owner_id, name, status) VALUES (?, ?, ?, ?)')
    .bind(id, ownerId, `Tenant ${id}`, 'active')
    .run();
}

// ============================================================================
// TEST SUITES
// ============================================================================

describe('SaaS Trial — Authentication Required', () => {
  it('POST /api/saas/trial returns 401 without valid token', async () => {
    const res = await callTrialHandlerUnauthenticated();
    assert.strictEqual(res.status, 401);
    const body = await res.json();
    assert.ok(body.error);
  });
});

describe('SaaS Trial — Grant Creation', () => {
  const ownerId = 'customer-uuid-1';

  beforeEach(() => {
    seedTenant(mockDb, 10, ownerId);
  });

  it('first POST creates trial grant and returns 201', async () => {
    const res = await callTrialHandler({}, 'valid-token', ownerId);
    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.ok, true);
    assert.strictEqual(body.trialGranted, true);
    assert.strictEqual(body.trial.status, 'active');
    assert.ok(body.trial.startedAt, 'startedAt should be set');
    assert.ok(body.trial.expiresAt, 'expiresAt should be set');
    assert.ok(typeof body.trial.remainingDays === 'number' && body.trial.remainingDays > 0);
    assert.strictEqual(body.trial.consumed, true);
    assert.strictEqual(body.trial.eligible, false);
    assert.ok(body.message.includes('7-day free trial has started'));
  });

  it('trial expiry is approximately 7 days from start', async () => {
    const res = await callTrialHandler({}, 'valid-token', ownerId);
    const body = await res.json();
    const started = new Date(body.trial.startedAt).getTime();
    const expires = new Date(body.trial.expiresAt).getTime();
    const diffDays = (expires - started) / 86400000;
    assert.ok(diffDays >= 6.9 && diffDays <= 7.1, `Expected ~7 days, got ${diffDays}`);
  });
});

describe('SaaS Trial — Idempotency (One Trial Per Customer)', () => {
  const ownerId = 'customer-uuid-2';

  beforeEach(() => {
    seedTenant(mockDb, 11, ownerId);
  });

  it('second POST returns 200 with trialGranted: false (already exists)', async () => {
    const res1 = await callTrialHandler({}, 'valid-token', ownerId);
    assert.strictEqual(res1.status, 201);
    const body1 = await res1.json();
    assert.strictEqual(body1.trialGranted, true);

    const res2 = await callTrialHandler({}, 'valid-token', ownerId);
    assert.strictEqual(res2.status, 200);
    const body2 = await res2.json();
    assert.strictEqual(body2.trialGranted, false);
    assert.strictEqual(body2.trial.status, 'active');
    assert.strictEqual(body2.trial.consumed, true);
    assert.ok(body2.message.includes('already have a 7-day free trial'));
  });

  it('repeated calls do not create duplicate trial rows', async () => {
    await callTrialHandler({}, 'valid-token', ownerId);
    await callTrialHandler({}, 'valid-token', ownerId);
    await callTrialHandler({}, 'valid-token', ownerId);

    const count = await mockDb.prepare(
      `SELECT COUNT(*) as c FROM saas_trial_grants WHERE owner_user_id = ?`
    ).bind(ownerId).first('c') as number;
    assert.strictEqual(count, 1, 'Only one trial row should exist per owner');
  });
});

describe('SaaS Trial — No Automatic Module Enablement', () => {
  const ownerId = 'customer-uuid-3';

  beforeEach(() => {
    seedTenant(mockDb, 12, ownerId);
  });

  it('trial grant does not auto-enable any saas_tenant_modules rows', async () => {
    const res = await callTrialHandler({}, 'valid-token', ownerId);
    assert.strictEqual(res.status, 201);

    const modules = await mockDb.prepare(
      `SELECT module_code FROM saas_tenant_modules WHERE tenant_id = 12`
    ).all();
    assert.strictEqual(modules.results.length, 0, 'No modules should be auto-enabled by trial grant');
  });
});

describe('SaaS Trial — website-builder Excluded from Customer Catalog', () => {
  it('SAAS_MODULE_PLANS does not include website-builder', () => {
    assert.ok(!('website-builder' in SAAS_MODULE_PLANS), 'website-builder must not be in customer plan catalog');
    assert.ok('vcard' in SAAS_MODULE_PLANS, 'vcard must be in customer plan catalog');
    assert.ok('qr-loyalty' in SAAS_MODULE_PLANS, 'qr-loyalty must be in customer plan catalog');
    assert.ok('restaurant-menu' in SAAS_MODULE_PLANS, 'restaurant-menu must be in customer plan catalog');
    assert.ok('ai-reviews' in SAAS_MODULE_PLANS, 'ai-reviews must be in customer plan catalog');
    assert.ok('demo-bookings' in SAAS_MODULE_PLANS, 'demo-bookings must be in customer plan catalog');
    assert.strictEqual(Object.keys(SAAS_MODULE_PLANS).length, 5, 'Exactly five customer modules');
  });
});

describe('SaaS Trial — Tenant Isolation', () => {
  const ownerId = 'customer-uuid-4';
  const otherOwnerId = 'customer-uuid-5';

  beforeEach(() => {
    seedTenant(mockDb, 13, ownerId);
    seedTenant(mockDb, 14, otherOwnerId);
  });

  it('customer A cannot start a trial under customer B tenant', async () => {
    // This test verifies tenant isolation: trial grant uses auth.user.id,
    // not a user-supplied tenant_id. The resolveTenantId function only looks
    // up tenants where owner_id = auth.user.id.
    const res = await callTrialHandler({}, 'valid-token', ownerId);
    assert.strictEqual(res.status, 201);

    // Verify the trial row is linked to ownerId's tenant (13), not otherOwnerId's tenant (14)
    const trialRow = await mockDb.prepare(
      `SELECT owner_user_id, tenant_id FROM saas_trial_grants WHERE owner_user_id = ?`
    ).bind(ownerId).first() as any;

    assert.ok(trialRow, 'Trial row should exist');
    assert.strictEqual(trialRow.owner_user_id, ownerId);
    assert.strictEqual(trialRow.tenant_id, 13);
  });
});
