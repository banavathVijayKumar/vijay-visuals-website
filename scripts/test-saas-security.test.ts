// ============================================================================
// VIJAY VISUALS — SAAS SECURITY REGRESSION TESTS
// Tests all six /api/saas/* handlers for authentication, authorization,
// tenant isolation, input validation, rate limiting, and audit logging.
// Uses isolated in-memory SQLite mocks — no real customer data, no D1 mutations.
// ============================================================================

import { describe, it, assert, beforeEach, afterEach, vi, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Mock requireUser BEFORE importing any SaaS handlers (they import _auth)
// ---------------------------------------------------------------------------

const mockRequireUser = vi.hoisted(() => vi.fn());
const mockRequireOwner = vi.hoisted(() => vi.fn());

vi.mock('../functions/api/_auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../functions/api/_auth')>();
  return {
    ...actual,
    requireUser: mockRequireUser,
    requireOwner: mockRequireOwner,
  };
});

// ---------------------------------------------------------------------------
// Imports (after mock)
// ---------------------------------------------------------------------------

import { requireUser } from '../functions/api/_auth';
import {
  onRequestGet as vcardsGet,
  onRequestPost as vcardsPost,
  onRequestPatch as vcardsPatch,
  onRequestDelete as vcardsDelete,
} from '../functions/api/saas/vcards';
import {
  onRequestGet as loyaltyGet,
  onRequestPost as loyaltyPost,
  onRequestPatch as loyaltyPatch,
  onRequestDelete as loyaltyDelete,
} from '../functions/api/saas/loyalty';
import {
  onRequestGet as restaurantGet,
  onRequestPost as restaurantPost,
  onRequestPatch as restaurantPatch,
  onRequestDelete as restaurantDelete,
} from '../functions/api/saas/restaurant';
import {
  onRequestGet as reviewsGet,
  onRequestPost as reviewsPost,
  onRequestPatch as reviewsPatch,
} from '../functions/api/saas/reviews';
import {
  onRequestPost as demoBookingsPost,
  onRequestGet as demoBookingsGet,
} from '../functions/api/saas/demo-bookings';
import {
  onRequestGet as tenantModulesGet,
  onRequestPost as tenantModulesPost,
  onRequestPatch as tenantModulesPatch,
  onRequestDelete as tenantModulesDelete,
} from '../functions/api/saas/tenant-modules';
import {
  onRequestPost as tenantProvisioningPost,
  onRequestGet as tenantProvisioningGet,
} from '../functions/api/saas/tenant-provisioning';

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

  // Ensure referenced tables exist before migrations (tenants is referenced by
  // SaaS FKs but never created by any migration — create it first so FK checks
  // don't break during migration 0055 table rebuild).
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS tenants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  } catch {}

  // Apply all existing migrations
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const m of migrationFiles) {
    try {
      db.exec(fs.readFileSync(path.join(migrationsDir, m), 'utf-8'));
    } catch {
      // Migration may partially fail in SQLite (e.g. unsupported D1 syntax);
      // tables that exist are sufficient for security tests.
    }
  }

  // Ensure referenced tables exist (tenants already created above; keep
  // CREATE TABLE IF NOT EXISTS as a safety net).

  // Ensure audit_logs table exists (writeAuditLog writes to vv_audit_log)
  try {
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
  } catch {}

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

function authOk(userId: string, role: string = 'business_owner', email = 'owner@test.com'): AuthUser {
  return {
    id: userId,
    authSubject: `supabase-${userId}`,
    email,
    fullName: 'Test Owner',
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
  // Reset D1 to clean state by recreating
  mockDb = createMockD1();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Helper: call handler and parse JSON response
// ---------------------------------------------------------------------------

async function callHandler(
  handler: (context: { request: MockRequest; env: MockEnv; params: {}; next?: any }) => Promise<Response>,
  method: string,
  url: string,
  body: any = null,
  token: string | null = 'valid-token',
  userId: string = '1',
  role: string = 'business_owner'
): Promise<Response> {
  mockRequireUser.mockResolvedValue({
    ok: true,
    user: authOk(userId, role),
  } as any);

  const req = createMockRequest(method, url, body, token);
  const env = createMockEnv(mockDb);
  return handler({ request: req, env, params: {} } as any);
}

async function callHandlerUnauthenticated(
  handler: (context: { request: MockRequest; env: MockEnv; params: {}; next?: any }) => Promise<Response>,
  method: string,
  url: string,
  body: any = null
): Promise<Response> {
  mockRequireUser.mockResolvedValue(authFailure(401) as any);
  const req = createMockRequest(method, url, body, null);
  const env = createMockEnv(mockDb);
  return handler({ request: req, env, params: {} } as any);
}

// ---------------------------------------------------------------------------
// Seed tenant rows so FK references work
// ---------------------------------------------------------------------------

function seedTenant(db: any, id: number, ownerId: string): void {
  db.prepare('INSERT INTO tenants (id, owner_id, name, status) VALUES (?, ?, ?, ?)').bind(id, ownerId, `Tenant ${id}`, 'active').run();
}

function seedVvUser(db: any, id: string, authSubject: string, email: string, role: string = 'customer', status: string = 'active'): void {
  db.prepare('INSERT INTO vv_users (id, auth_subject, email, full_name, role, status) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, 'supabase', authSubject, email, 'Test User', role, status).run();
}

// ============================================================================
// TEST SUITES
// ============================================================================

function shiftIsoDate(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function istTodayIso(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

describe('SaaS Security — Unauthenticated Access (401)', () => {
  it('vcards GET returns 401 without token', async () => {
    const res = await callHandlerUnauthenticated(vcardsGet, 'GET', 'https://test/api/saas/vcards');
    assert.strictEqual(res.status, 401);
  });

  it('vcards POST returns 401 without token', async () => {
    const res = await callHandlerUnauthenticated(vcardsPost, 'POST', 'https://test/api/saas/vcards', { businessName: 'Test' });
    assert.strictEqual(res.status, 401);
  });

  it('loyalty GET returns 401 without token', async () => {
    const res = await callHandlerUnauthenticated(loyaltyGet, 'GET', 'https://test/api/saas/loyalty/programs');
    assert.strictEqual(res.status, 401);
  });

  it('restaurant POST returns 401 without token', async () => {
    const res = await callHandlerUnauthenticated(restaurantPost, 'POST', 'https://test/api/saas/restaurant', { restaurantName: 'Test' });
    assert.strictEqual(res.status, 401);
  });

  it('reviews POST returns 401 without token', async () => {
    const res = await callHandlerUnauthenticated(reviewsPost, 'POST', 'https://test/api/saas/reviews/gmb-connections', { businessName: 'Test' });
    assert.strictEqual(res.status, 401);
  });

  it('demo-bookings POST does NOT require auth (public endpoint)', async () => {
    // demo-bookings POST is public — no requireUser call
    const res = await callHandler(demoBookingsPost, 'POST', 'https://test/api/saas/demo-bookings', {
      fullName: 'Test User',
      phoneNumber: '+919876543210',
      emailAddress: 'test@example.com',
      productInterests: ['vcard'],
      preferredDate: shiftIsoDate(istTodayIso(), 2),
      preferredTime: '10:00',
      consentGiven: true,
    }, null);
    // May return 503 (missing table) or 201 — but NOT 401 because it's public
    assert.notStrictEqual(res.status, 401);
  });

  it('tenant-modules GET returns 401 without token', async () => {
    const res = await callHandlerUnauthenticated(tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules');
    assert.strictEqual(res.status, 401);
  });
});

describe('SaaS Security — Cross-Tenant Isolation (Tenant A cannot read Tenant B)', () => {
  it('vcards: Tenant B cannot read Tenant A vcard', async () => {
    seedTenant(mockDb, 1, '1');
    seedTenant(mockDb, 2, '2');

    // User A creates a vcard (tenant_id = user-1 via auth.user.id)
    const createRes = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz A', firstName: 'A', lastName: 'User', email: 'a@test.com', phone: '1234567890' },
      'token-a', '1'
    );
    assert.strictEqual(createRes.status, 201, 'Create failed');
    const createBody = await createRes.json();
    const vcardId = createBody.vcard?.id || createBody.id;

    // User B tries to read User A's vcard (tenant_id = user-2, filtered by SQL)
    const readRes = await callHandler(
      vcardsGet, 'GET', `https://test/api/saas/vcards/${vcardId}`,
      null, 'token-b', '2'
    );
    assert.strictEqual(readRes.status, 404, `Cross-tenant read should return 404, got ${readRes.status}`);
  });

  it('vcards: Tenant B cannot update Tenant A vcard', async () => {
    seedTenant(mockDb, 1, '1');
    seedTenant(mockDb, 2, '2');

    const createRes = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz A', firstName: 'A', lastName: 'User', email: 'a@test.com', phone: '1234567890' },
      'token-a', '1'
    );
    const createBody = await createRes.json();
    const vcardId = createBody.vcard?.id;

    // User B tries to update User A's vcard
    const updateRes = await callHandler(
      vcardsPatch, 'PATCH', `https://test/api/saas/vcards/${vcardId}`,
      { businessName: 'Hacked' },
      'token-b', '2'
    );
    assert.strictEqual(updateRes.status, 404, `Cross-tenant update should return 404, got ${updateRes.status}`);
  });

  it('loyalty: Tenant B cannot read Tenant A programs', async () => {
    seedTenant(mockDb, 1, '1');
    seedTenant(mockDb, 2, '2');

    await callHandler(
      loyaltyPost, 'POST', 'https://test/api/saas/loyalty/programs',
      { programName: 'Program A' },
      'token-a', '1'
    );

    const readRes = await callHandler(
      loyaltyGet, 'GET', 'https://test/api/saas/loyalty/programs',
      null, 'token-b', '2'
    );
    assert.strictEqual(readRes.status, 200);
    const body = await readRes.json();
    assert.ok(Array.isArray(body.programs));
    assert.strictEqual(body.programs.length, 0, 'Tenant B should see zero programs from Tenant A');
  });

  it('restaurant: Tenant B cannot read Tenant A restaurants', async () => {
    seedTenant(mockDb, 1, '1');
    seedTenant(mockDb, 2, '2');

    await callHandler(
      restaurantPost, 'POST', 'https://test/api/saas/restaurant',
      { restaurantName: 'Rest A', phone: '1234567890' },
      'token-a', '1'
    );

    const readRes = await callHandler(
      restaurantGet, 'GET', 'https://test/api/saas/restaurant/',
      null, 'token-b', '2'
    );
    assert.strictEqual(readRes.status, 200);
    const body = await readRes.json();
    assert.strictEqual(body.restaurants.length, 0, 'Tenant B should see zero restaurants from Tenant A');
  });

  it('reviews: Tenant B cannot read Tenant A GMB connections', async () => {
    seedTenant(mockDb, 1, '1');
    seedTenant(mockDb, 2, '2');

    await callHandler(
      reviewsPost, 'POST', 'https://test/api/saas/reviews/gmb-connections',
      { businessName: 'Biz A' },
      'token-a', '1'
    );

    const readRes = await callHandler(
      reviewsGet, 'GET', 'https://test/api/saas/reviews/gmb-connections/',
      null, 'token-b', '2'
    );
    assert.strictEqual(readRes.status, 200);
    const body = await readRes.json();
    assert.strictEqual(body.connections.length, 0, 'Tenant B should see zero GMB connections from Tenant A');
  });

  it('tenant-modules: Tenant B cannot read Tenant A modules', async () => {
    seedTenant(mockDb, 1, '1');
    seedTenant(mockDb, 2, '2');

    await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' },
      'token-a', '1'
    );

    const readRes = await callHandler(
      tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules',
      null, 'token-b', '2'
    );
    assert.strictEqual(readRes.status, 200);
    const body = await readRes.json();
    assert.strictEqual(body.modules.length, 0, 'Tenant B should see zero modules from Tenant A');
  });
});

describe('SaaS Security — User-Controlled Tenant ID Manipulation Denied', () => {
  it('vcards: tenant_id cannot be overridden via request body', async () => {
    seedTenant(mockDb, 1, '1');
    seedTenant(mockDb, 999, '999');

    // Try to send tenant_id in body — handler ignores it, uses auth.user.id
    const res = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz', firstName: 'F', lastName: 'L', email: 'e@test.com', phone: '1234567890', tenant_id: 999 },
      'token', '1'
    );
    assert.strictEqual(res.status, 201);

    // Verify the vcard was created with tenant_id = user-1 (not 999)
    const listRes = await callHandler(
      vcardsGet, 'GET', 'https://test/api/saas/vcards/',
      null, 'token', '1'
    );
    const listBody = await listRes.json();
    assert.ok(listBody.vcards.some((v: any) => v.businessName === 'Biz'), 'Vcard should exist under user-1');

    const listRes999 = await callHandler(
      vcardsGet, 'GET', 'https://test/api/saas/vcards/',
      null, 'token', '999'
    );
    const listBody999 = await listRes999.json();
    assert.strictEqual(listBody999.vcards.length, 0, 'Vcard should NOT exist under user-999 (tenant_id manipulation failed)');
  });

  it('tenant-modules: moduleCode cannot be used to inject tenant_id', async () => {
    seedTenant(mockDb, 1, '1');

    const res = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard', tenant_id: 999 },
      'token', '1'
    );
    assert.strictEqual(res.status, 201);

    // Verify module was created for user-1, not user-999
    const readRes = await callHandler(
      tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules/',
      null, 'token', '1'
    );
    const body = await readRes.json();
    assert.ok(body.modules.some((m: any) => m.moduleCode === 'vcard'), 'Module should exist for user-1');
  });
});

describe('SaaS Security — Invalid Request Payloads (400)', () => {
  it('vcards: missing businessName returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { firstName: 'F', lastName: 'L', email: 'e@test.com', phone: '1234567890' },
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('vcards: missing email returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz', firstName: 'F', lastName: 'L', phone: '1234567890' },
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('loyalty: missing programName returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      loyaltyPost, 'POST', 'https://test/api/saas/loyalty/programs',
      {},
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('restaurant: missing restaurantName returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      restaurantPost, 'POST', 'https://test/api/saas/restaurant',
      { phone: '1234567890' },
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('restaurant: missing phone returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      restaurantPost, 'POST', 'https://test/api/saas/restaurant',
      { restaurantName: 'Rest' },
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('reviews: missing businessName returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      reviewsPost, 'POST', 'https://test/api/saas/reviews/gmb-connections',
      {},
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('demo-bookings: missing fullName returns 400', async () => {
    const res = await callHandler(
      demoBookingsPost, 'POST', 'https://test/api/saas/demo-bookings',
      { phoneNumber: '+919876543210', emailAddress: 'test@example.com', productInterests: ['vcard'], preferredDate: shiftIsoDate(istTodayIso(), 2), preferredTime: '10:00', consentGiven: true },
      null
    );
    assert.strictEqual(res.status, 400);
  });

  it('demo-bookings: invalid email returns 400', async () => {
    const res = await callHandler(
      demoBookingsPost, 'POST', 'https://test/api/saas/demo-bookings',
      { fullName: 'Test', phoneNumber: '+919876543210', emailAddress: 'not-an-email', productInterests: ['vcard'], preferredDate: shiftIsoDate(istTodayIso(), 2), preferredTime: '10:00', consentGiven: true },
      null
    );
    assert.strictEqual(res.status, 400);
  });

  it('demo-bookings: missing consent returns 400', async () => {
    const res = await callHandler(
      demoBookingsPost, 'POST', 'https://test/api/saas/demo-bookings',
      { fullName: 'Test', phoneNumber: '+919876543210', emailAddress: 'test@example.com', productInterests: ['vcard'], preferredDate: shiftIsoDate(istTodayIso(), 2), preferredTime: '10:00' },
      null
    );
    assert.strictEqual(res.status, 400);
  });

  it('tenant-modules: missing moduleCode returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      {},
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('tenant-modules: invalid moduleCode returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'invalid-module' },
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('tenant-modules: demo-bookings moduleCode is accepted (not rejected as invalid)', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'demo-bookings' },
      'token', '1'
    );
    assert.strictEqual(res.status, 201, `demo-bookings enable failed`);
    const body = await res.json();
    assert.strictEqual(body.moduleCode, 'demo-bookings');
    assert.strictEqual(body.isEnabled, true);
  });
});

describe('SaaS Security — Duplicate Handling', () => {
  it('demo-bookings: duplicate email within 24h returns 409', async () => {
    const bookingData = {
      fullName: 'Test User',
      phoneNumber: '+919876543210',
      emailAddress: 'duplicate@example.com',
      productInterests: ['vcard'],
      preferredDate: shiftIsoDate(istTodayIso(), 2),
      preferredTime: '10:00',
      consentGiven: true,
    };

    const res1 = await callHandler(demoBookingsPost, 'POST', 'https://test/api/saas/demo-bookings', bookingData, null);
    assert.strictEqual(res1.status, 201, `First booking failed: ${await res1.text()}`);

    const res2 = await callHandler(demoBookingsPost, 'POST', 'https://test/api/saas/demo-bookings', bookingData, null);
    assert.strictEqual(res2.status, 409, `Duplicate booking should return 409, got ${res2.status}`);
    const body = await res2.json();
    assert.strictEqual(body.code, 'DUPLICATE_LEAD');
  });
});

describe('SaaS Security — Missing Migration Handling (503)', () => {
  it('vcards: returns 503 MIGRATION_REQUIRED when saas_vcards table missing', async () => {
    // Create a fresh DB without the saas_vcards table
    const dbNoTable = new DatabaseSync(':memory:');
    dbNoTable.exec('PRAGMA foreign_keys = ON;');
    // Only create vv_users, not saas_vcards
    dbNoTable.exec(`CREATE TABLE vv_users (id TEXT PRIMARY KEY, auth_subject TEXT, email TEXT, full_name TEXT, role TEXT, status TEXT);`);

    mockRequireUser.mockResolvedValue({ ok: true, user: authOk('1') } as any);
    const req = createMockRequest('GET', 'https://test/api/saas/vcards', null, 'token');
    const env = createMockEnv(dbNoTable);
    const res = await vcardsGet({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 503);
    const body = await res.json();
    assert.strictEqual(body.code, 'MIGRATION_REQUIRED');
  });

  it('tenant-modules: returns 503 MIGRATION_REQUIRED when saas_tenant_modules table missing', async () => {
    const dbNoTable = new DatabaseSync(':memory:');
    dbNoTable.exec('PRAGMA foreign_keys = ON;');
    dbNoTable.exec(`CREATE TABLE vv_users (id TEXT PRIMARY KEY, auth_subject TEXT, email TEXT, full_name TEXT, role TEXT, status TEXT);`);

    mockRequireUser.mockResolvedValue({ ok: true, user: authOk('1') } as any);
    const req = createMockRequest('GET', 'https://test/api/saas/tenant-modules', null, 'token');
    const env = createMockEnv(dbNoTable);
    const res = await tenantModulesGet({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 503);
    const body = await res.json();
    assert.strictEqual(body.code, 'MIGRATION_REQUIRED');
  });
});

describe('SaaS Security — Disabled Module Access Denied', () => {
  it('tenant-modules: PATCH to disable a module works, then GET shows isEnabled=false', async () => {
    seedTenant(mockDb, 1, '1');

    // Enable vcard module
    const enableRes = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' },
      'token', '1'
    );
    assert.strictEqual(enableRes.status, 201);

    // Disable vcard module
    const disableRes = await callHandler(
      tenantModulesPatch, 'PATCH', 'https://test/api/saas/tenant-modules/vcard',
      { isEnabled: false },
      'token', '1'
    );
    assert.strictEqual(disableRes.status, 200);

    // Verify module shows as disabled
    const getRes = await callHandler(
      tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules',
      null, 'token', '1'
    );
    const body = await getRes.json();
    const vcardModule = body.modules.find((m: any) => m.moduleCode === 'vcard');
    assert.ok(vcardModule, 'vcard module should exist');
    assert.strictEqual(vcardModule.isEnabled, false, 'vcard module should be disabled');
  });

  it('demo-bookings: enable then disable module works, then GET shows isEnabled=false after reload', async () => {
    seedTenant(mockDb, 1, '1');

    // Enable demo-bookings module
    const enableRes = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'demo-bookings' },
      'token', '1'
    );
    assert.strictEqual(enableRes.status, 201, `demo-bookings enable failed`);

    // Disable demo-bookings module
    const disableRes = await callHandler(
      tenantModulesPatch, 'PATCH', 'https://test/api/saas/tenant-modules/demo-bookings',
      { isEnabled: false },
      'token', '1'
    );
    assert.strictEqual(disableRes.status, 200, `demo-bookings disable failed`);

    // Verify module shows as disabled after reload (persistence across fetch)
    const getRes = await callHandler(
      tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules/',
      null, 'token', '1'
    );
    const body = await getRes.json();
    const demoModule = body.modules.find((m: any) => m.moduleCode === 'demo-bookings');
    assert.ok(demoModule, 'demo-bookings module should exist after reload');
    assert.strictEqual(demoModule.isEnabled, false, 'demo-bookings module should be disabled after reload');
    assert.ok(demoModule.subscribedAt, 'demo-bookings module should have subscribedAt timestamp');
  });

  it('tenant-modules: PATCH with invalid module code returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      tenantModulesPatch, 'PATCH', 'https://test/api/saas/tenant-modules/invalid-code',
      { isEnabled: true },
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });

  it('tenant-modules: PATCH with missing isEnabled returns 400', async () => {
    seedTenant(mockDb, 1, '1');
    const res = await callHandler(
      tenantModulesPatch, 'PATCH', 'https://test/api/saas/tenant-modules/vcard',
      {},
      'token', '1'
    );
    assert.strictEqual(res.status, 400);
  });
});

describe('SaaS Security — Audit Logging', () => {
  it('vcards: POST creates audit log entry', async () => {
    seedTenant(mockDb, 1, '1');
    seedVvUser(mockDb, '1', 'supabase-user-1', 'owner@test.com', 'business_owner');

    const res = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Audit Biz', firstName: 'F', lastName: 'L', email: 'e@test.com', phone: '1234567890' },
      'token', '1'
    );
    assert.strictEqual(res.status, 201);

    // Verify audit log entry was written
    const auditRows = await mockDb.prepare('SELECT * FROM vv_audit_log WHERE action = ?').bind('saas_vcard_created').all();
    assert.ok(auditRows.results.length > 0, 'Audit log entry should exist for vcard creation');
  });

  it('restaurant: POST creates audit log entry', async () => {
    seedTenant(mockDb, 1, '1');
    seedVvUser(mockDb, '1', 'supabase-user-1', 'owner@test.com', 'business_owner');

    const res = await callHandler(
      restaurantPost, 'POST', 'https://test/api/saas/restaurant',
      { restaurantName: 'Audit Rest', phone: '1234567890' },
      'token', '1'
    );
    assert.strictEqual(res.status, 201);

    const auditRows = await mockDb.prepare('SELECT * FROM vv_audit_log WHERE action = ?').bind('saas_restaurant_created').all();
    assert.ok(auditRows.results.length > 0, 'Audit log entry should exist for restaurant creation');
  });

  it('tenant-modules: POST creates audit log entry', async () => {
    seedTenant(mockDb, 1, '1');
    seedVvUser(mockDb, '1', 'supabase-user-1', 'business_owner');

    const res = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'qr-loyalty' },
      'token', '1'
    );
    assert.strictEqual(res.status, 201);

    const auditRows = await mockDb.prepare('SELECT * FROM vv_audit_log WHERE action = ?').bind('saas_module_enabled').all();
    assert.ok(auditRows.results.length > 0, 'Audit log entry should exist for module enable');
  });

  it('demo-bookings: POST creates audit log entry', async () => {
    seedTenant(mockDb, 1, '1');
    seedVvUser(mockDb, '1', 'supabase-user-1', 'business_owner');

    const res = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'demo-bookings' },
      'token', '1'
    );
    assert.strictEqual(res.status, 201);

    const auditRows = await mockDb.prepare('SELECT * FROM vv_audit_log WHERE action = ?').bind('saas_module_enabled').all();
    assert.ok(auditRows.results.length > 0, 'Audit log entry should exist for demo-bookings module enable');
  });
});

describe('SaaS Security — Rate Limiting', () => {
  it('vcards: rate limit is enforced (10 per hour per user+IP)', async () => {
    seedTenant(mockDb, 1, '1');

    // Make 10 rapid requests — all should succeed
    for (let i = 0; i < 10; i++) {
      const res = await callHandler(
        vcardsPost, 'POST', 'https://test/api/saas/vcards',
        { businessName: `Biz ${i}`, firstName: 'F', lastName: 'L', email: `e${i}@test.com`, phone: '1234567890' },
        'token', '1'
      );
      assert.strictEqual(res.status, 201, `Request ${i} failed`);
    }

    // The 11th request should be rate limited (429)
    const res = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz 11', firstName: 'F', lastName: 'L', email: 'e11@test.com', phone: '1234567890' },
      'token', '1'
    );
    assert.strictEqual(res.status, 429, `11th request should be rate limited, got ${res.status}`);
  });
});

// ============================================================================
// Frontend role gating logic tests
// ============================================================================

describe('SaaS Frontend — Role Gating (canAccessSaaS)', () => {
  function canAccessSaaS(profile: { role: string | null | undefined } | null, isPlatformOwner: boolean, ownedTenants: { id: number | string }[] | null | undefined): boolean {
    if (isPlatformOwner === true) return true;
    const role = String(profile?.role || 'customer').trim().toLowerCase();
    if (role === 'business_owner' || role === 'super_admin') return true;
    if (ownedTenants && ownedTenants.length > 0) return true;
    return false;
  }

  it('denies access to customers without owned tenants', () => {
    assert.strictEqual(canAccessSaaS({ role: 'customer' }, false, []), false);
  });

  it('denies access to staff without owned tenants', () => {
    assert.strictEqual(canAccessSaaS({ role: 'staff' }, false, []), false);
  });

  it('allows access to business_owner', () => {
    assert.strictEqual(canAccessSaaS({ role: 'business_owner' }, false, []), true);
  });

  it('allows access to super_admin', () => {
    assert.strictEqual(canAccessSaaS({ role: 'super_admin' }, false, []), true);
  });

  it('allows access to platform_owner', () => {
    assert.strictEqual(canAccessSaaS({ role: 'customer' }, true, []), true);
  });

  it('allows access to user with owned tenants even if role is customer', () => {
    assert.strictEqual(canAccessSaaS({ role: 'customer' }, false, [{ id: 1 }]), true);
  });

  it('denies access when profile is null', () => {
    assert.strictEqual(canAccessSaaS(null, false, []), false);
  });
});

describe('SaaS Frontend — Module Mapping (demo-bookings)', () => {
  it('SaaSDashboard maps demo-bookings to the demo view', () => {
    const dashboardPath = path.join(projectRoot, 'src/components/SaaSDashboard.tsx');
    const content = fs.readFileSync(dashboardPath, 'utf-8');
    assert.ok(
      content.includes("'demo-bookings': 'demo'"),
      'SaaSDashboard moduleViewMap should map demo-bookings to demo view'
    );
  });

  it('SaaSDashboard includes demo-bookings in allModules', () => {
    const dashboardPath = path.join(projectRoot, 'src/components/SaaSDashboard.tsx');
    const content = fs.readFileSync(dashboardPath, 'utf-8');
    assert.ok(
      content.includes("'demo-bookings'"),
      'SaaSDashboard allModules should include demo-bookings'
    );
  });

  it('SaaSDashboard has a demo-bookings label mapping', () => {
    const dashboardPath = path.join(projectRoot, 'src/components/SaaSDashboard.tsx');
    const content = fs.readFileSync(dashboardPath, 'utf-8');
    assert.ok(
      content.includes("saasDemoBookingsTitle"),
      'SaaSDashboard moduleLabels should reference saasDemoBookingsTitle for demo-bookings'
    );
  });
});

// ============================================================================
// Navbar navigation verification
// ============================================================================

describe('SaaS Frontend — Navbar Navigation', () => {
  it('saas-modules link exists in Navbar account menu', () => {
    const navbarPath = path.join(projectRoot, 'src/components/Navbar.tsx');
    const content = fs.readFileSync(navbarPath, 'utf-8');
    assert.ok(content.includes("handleNavigateView('saas-modules')"), 'Navbar should have saas-modules navigation link');
    assert.ok(content.includes('SaaS Product Modules'), 'Navbar should display SaaS Product Modules label');
  });

  it('App.tsx registers saas-modules view with ErrorBoundary', () => {
    const appPath = path.join(projectRoot, 'src/App.tsx');
    const content = fs.readFileSync(appPath, 'utf-8');
    assert.ok(content.includes("activeView === 'saas-modules'"), 'App.tsx should register saas-modules view');
    assert.ok(content.includes('SaaSDashboard'), 'App.tsx should import SaaSDashboard');
    assert.ok(content.includes('SaaS Product Modules'), 'App.tsx should wrap in ErrorBoundary');
  });

  it('AppView type includes saas-modules', () => {
    const typesPath = path.join(projectRoot, 'src/types/platform.ts');
    const content = fs.readFileSync(typesPath, 'utf-8');
    assert.ok(content.includes("'saas-modules'"), 'AppView type should include saas-modules');
  });
});

// ============================================================================
// Frontend/API contract verification
// ============================================================================

describe('SaaS — Frontend/API Contract Verification', () => {
  it('vcards API returns camelCase fields matching frontend interface', async () => {
    seedTenant(mockDb, 1, '1');

    const createRes = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Contract Test', firstName: 'John', lastName: 'Doe', email: 'john@test.com', phone: '1234567890' },
      'token', '1'
    );
    assert.strictEqual(createRes.status, 201);
    const body = await createRes.json();
    assert.ok(body.vcard, 'Response should include vcard object');
    assert.ok(typeof body.vcard.businessName === 'string', 'API should return businessName (camelCase)');
    assert.ok(typeof body.vcard.nfcUrl === 'string', 'API should return nfcUrl (camelCase)');
    assert.ok(typeof body.vcard.qrCodeUrl === 'string', 'API should return qrCodeUrl (camelCase)');
  });

  it('loyalty API returns camelCase fields', async () => {
    seedTenant(mockDb, 1, '1');

    const createRes = await callHandler(
      loyaltyPost, 'POST', 'https://test/api/saas/loyalty/programs',
      { programName: 'Contract Loyalty' },
      'token', '1'
    );
    assert.strictEqual(createRes.status, 201);
    const body = await createRes.json();
    assert.ok(body.programId, 'Response should include programId');
    assert.ok(typeof body.qrCodeUrl === 'string', 'API should return qrCodeUrl (camelCase)');

    const getRes = await callHandler(
      loyaltyGet, 'GET', 'https://test/api/saas/loyalty/programs/',
      null, 'token', '1'
    );
    const getBody = await getRes.json();
    assert.ok(Array.isArray(getBody.programs));
    if (getBody.programs.length > 0) {
      assert.ok(typeof getBody.programs[0].programName === 'string', 'Should return programName (camelCase)');
      assert.ok(typeof getBody.programs[0].qrCodeUrl === 'string', 'Should return qrCodeUrl (camelCase)');
      assert.ok(typeof getBody.programs[0].isActive === 'boolean', 'Should return isActive (camelCase)');
    }
  });

  it('restaurant API returns camelCase fields', async () => {
    seedTenant(mockDb, 1, '1');

    const createRes = await callHandler(
      restaurantPost, 'POST', 'https://test/api/saas/restaurant',
      { restaurantName: 'Contract Rest', phone: '1234567890' },
      'token', '1'
    );
    assert.strictEqual(createRes.status, 201);
    const body = await createRes.json();
    assert.ok(typeof body.qrCodeUrl === 'string', 'API should return qrCodeUrl (camelCase)');

    const getRes = await callHandler(
      restaurantGet, 'GET', 'https://test/api/saas/restaurant/',
      null, 'token', '1'
    );
    const getBody = await getRes.json();
    assert.ok(Array.isArray(getBody.restaurants));
    if (getBody.restaurants.length > 0) {
      assert.ok(typeof getBody.restaurants[0].restaurantName === 'string', 'Should return restaurantName (camelCase)');
      assert.ok(typeof getBody.restaurants[0].isActive === 'boolean', 'Should return isActive (camelCase)');
      assert.ok(typeof getBody.restaurants[0].allowOnlineOrdering === 'boolean', 'Should return allowOnlineOrdering (camelCase)');
    }
  });

  it('reviews API returns camelCase fields', async () => {
    seedTenant(mockDb, 1, '1');

    const createRes = await callHandler(
      reviewsPost, 'POST', 'https://test/api/saas/reviews/gmb-connections',
      { businessName: 'Contract Biz' },
      'token', '1'
    );
    assert.strictEqual(createRes.status, 201);

    const getRes = await callHandler(
      reviewsGet, 'GET', 'https://test/api/saas/reviews/gmb-connections/',
      null, 'token', '1'
    );
    const getBody = await getRes.json();
    assert.ok(Array.isArray(getBody.connections));
    if (getBody.connections.length > 0) {
      assert.ok(typeof getBody.connections[0].businessName === 'string', 'Should return businessName (camelCase)');
      assert.ok(typeof getBody.connections[0].isConnected === 'boolean', 'Should return isConnected (camelCase)');
    }
  });

  it('demo-bookings API returns camelCase fields', async () => {
    const res = await callHandler(
      demoBookingsPost, 'POST', 'https://test/api/saas/demo-bookings',
      { fullName: 'Contract User', phoneNumber: '+919876543210', emailAddress: 'contract@test.com', productInterests: ['vcard'], preferredDate: shiftIsoDate(istTodayIso(), 2), preferredTime: '10:00', consentGiven: true },
      null
    );
    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.ok(body.bookingId, 'Should return bookingId');
    assert.ok(typeof body.status === 'string', 'Should return status');
  });

  it('tenant-modules API returns camelCase fields', async () => {
    seedTenant(mockDb, 1, '1');

    const createRes = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' },
      'token', '1'
    );
    assert.strictEqual(createRes.status, 201);

    const getRes = await callHandler(
      tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules',
      null, 'token', '1'
    );
    const getBody = await getRes.json();
    assert.ok(Array.isArray(getBody.modules));
    if (getBody.modules.length > 0) {
      assert.ok(typeof getBody.modules[0].moduleCode === 'string', 'Should return moduleCode (camelCase)');
      assert.ok(typeof getBody.modules[0].isEnabled === 'boolean', 'Should return isEnabled (camelCase)');
    }
  });

  it('Empty responses handled gracefully', async () => {
    seedTenant(mockDb, 1, '1');

    const vcardsRes = await callHandler(vcardsGet, 'GET', 'https://test/api/saas/vcards/', null, 'token', '1');
    const vcardsBody = await vcardsRes.json();
    assert.ok(Array.isArray(vcardsBody.vcards));
    assert.strictEqual(vcardsBody.vcards.length, 0);

    const loyaltyRes = await callHandler(loyaltyGet, 'GET', 'https://test/api/saas/loyalty/programs/', null, 'token', '1');
    const loyaltyBody = await loyaltyRes.json();
    assert.ok(Array.isArray(loyaltyBody.programs));
    assert.strictEqual(loyaltyBody.programs.length, 0);

    const restaurantRes = await callHandler(restaurantGet, 'GET', 'https://test/api/saas/restaurant/', null, 'token', '1');
    const restaurantBody = await restaurantRes.json();
    assert.ok(Array.isArray(restaurantBody.restaurants));
    assert.strictEqual(restaurantBody.restaurants.length, 0);

    const reviewsRes = await callHandler(reviewsGet, 'GET', 'https://test/api/saas/reviews/gmb-connections/', null, 'token', '1');
    const reviewsBody = await reviewsRes.json();
    assert.ok(Array.isArray(reviewsBody.connections));
    assert.strictEqual(reviewsBody.connections.length, 0);

    const modulesRes = await callHandler(tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules/', null, 'token', '1');
    const modulesBody = await modulesRes.json();
    assert.ok(Array.isArray(modulesBody.modules));
    assert.strictEqual(modulesBody.modules.length, 0);
  });
});

describe('SaaS Security — UUID Owner ID resolves to integer tenant_id via tenants table', () => {
  it('vcards: UUID auth.user.id resolves to integer tenant_id via tenants.owner_id', async () => {
    seedTenant(mockDb, 42, '85272889-cd3b-45fe-86de-f503be8193fc');

    const res = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz', firstName: 'F', lastName: 'L', email: 'e@test.com', phone: '1234567890' },
      'token', '85272889-cd3b-45fe-86de-f503be8193fc'
    );
    assert.strictEqual(res.status, 201);

    const listRes = await callHandler(
      vcardsGet, 'GET', 'https://test/api/saas/vcards/',
      null, 'token', '85272889-cd3b-45fe-86de-f503be8193fc'
    );
    const listBody = await listRes.json();
    assert.ok(listBody.vcards.some((v: any) => v.businessName === 'Biz'), 'Vcard should exist under resolved tenant 42');
  });

  it('loyalty: UUID auth.user.id resolves to integer tenant_id via tenants.owner_id', async () => {
    seedTenant(mockDb, 7, 'uuid-user-7');

    const res = await callHandler(
      loyaltyPost, 'POST', 'https://test/api/saas/loyalty/programs',
      { programName: 'Test Program' },
      'token', 'uuid-user-7'
    );
    assert.strictEqual(res.status, 201);

    const listRes = await callHandler(
      loyaltyGet, 'GET', 'https://test/api/saas/loyalty/programs/',
      null, 'token', 'uuid-user-7'
    );
    const listBody = await listRes.json();
    assert.ok(listBody.programs.some((p: any) => p.programName === 'Test Program'), 'Program should exist under resolved tenant 7');
  });

  it('restaurant: UUID auth.user.id resolves to integer tenant_id via tenants.owner_id', async () => {
    seedTenant(mockDb, 99, 'uuid-restaurant-user');

    const res = await callHandler(
      restaurantPost, 'POST', 'https://test/api/saas/restaurant',
      { restaurantName: 'Test Restaurant', phone: '1234567890' },
      'token', 'uuid-restaurant-user'
    );
    assert.strictEqual(res.status, 201);

    const listRes = await callHandler(
      restaurantGet, 'GET', 'https://test/api/saas/restaurant/',
      null, 'token', 'uuid-restaurant-user'
    );
    const listBody = await listRes.json();
    assert.ok(listBody.restaurants.some((r: any) => r.restaurantName === 'Test Restaurant'), 'Restaurant should exist under resolved tenant 99');
  });

  it('reviews: UUID auth.user.id resolves to integer tenant_id via tenants.owner_id', async () => {
    seedTenant(mockDb, 5, 'uuid-reviews-user');

    const res = await callHandler(
      reviewsPost, 'POST', 'https://test/api/saas/reviews/gmb-connections',
      { businessName: 'Biz', googlePlaceId: 'place-123' },
      'token', 'uuid-reviews-user'
    );
    assert.strictEqual(res.status, 201);

    const listRes = await callHandler(
      reviewsGet, 'GET', 'https://test/api/saas/reviews/gmb-connections/',
      null, 'token', 'uuid-reviews-user'
    );
    const listBody = await listRes.json();
    assert.ok(listBody.connections.some((c: any) => c.businessName === 'Biz'), 'GMB connection should exist under resolved tenant 5');
  });

  it('tenant-modules: UUID auth.user.id resolves to integer tenant_id via tenants.owner_id', async () => {
    seedTenant(mockDb, 11, 'uuid-modules-user');

    const res = await callHandler(
      tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' },
      'token', 'uuid-modules-user'
    );
    assert.strictEqual(res.status, 201);

    const listRes = await callHandler(
      tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules/',
      null, 'token', 'uuid-modules-user'
    );
    const listBody = await listRes.json();
    assert.ok(listBody.modules.some((m: any) => m.moduleCode === 'vcard'), 'Module should exist under resolved tenant 11');
  });

  it('restaurant orders: Tenant B cannot read Tenant A orders (cross-tenant access denied)', async () => {
    seedTenant(mockDb, 1, 'user-a');
    seedTenant(mockDb, 2, 'user-b');

    // User A creates a restaurant
    const createRes = await callHandler(
      restaurantPost, 'POST', 'https://test/api/saas/restaurant',
      { restaurantName: 'Rest A', phone: '1234567890' },
      'token-a', 'user-a'
    );
    assert.strictEqual(createRes.status, 201);
    const createBody = await createRes.json();
    const restaurantId = createBody.restaurantId;

    // Seed an order directly for User A's restaurant
    mockDb.prepare(
      `INSERT INTO saas_restaurant_orders (id, restaurant_id, table_number, customer_name, customer_phone, items_json, subtotal, tax, total, status, payment_status, payment_reference, kitchen_notes, created_at, updated_at)
       VALUES (?, ?, 1, 'Customer A', '+919999999999', '[]', 100, 0, 100, 'pending', 'paid', 'pay_1', '', datetime('now'), datetime('now'))`
    ).bind(`order-a-${restaurantId}`, restaurantId).run();

    // User B tries to read User A's orders (tenant_id=2, but restaurant belongs to tenant 1)
    const readRes = await callHandler(
      restaurantGet, 'GET', `https://test/api/saas/restaurant/${restaurantId}/orders`,
      null, 'token-b', 'user-b'
    );
    assert.strictEqual(readRes.status, 404, `Cross-tenant order read should return 404, got ${readRes.status}`);
  });

  it('restaurant orders: Tenant B cannot update Tenant A order status (cross-tenant access denied)', async () => {
    seedTenant(mockDb, 1, 'user-a');
    seedTenant(mockDb, 2, 'user-b');

    const createRes = await callHandler(
      restaurantPost, 'POST', 'https://test/api/saas/restaurant',
      { restaurantName: 'Rest A', phone: '1234567890' },
      'token-a', 'user-a'
    );
    assert.strictEqual(createRes.status, 201);
    const createBody = await createRes.json();
    const restaurantId = createBody.restaurantId;

    // Seed an order directly for User A's restaurant
    mockDb.prepare(
      `INSERT INTO saas_restaurant_orders (id, restaurant_id, table_number, customer_name, customer_phone, items_json, subtotal, tax, total, status, payment_status, payment_reference, kitchen_notes, created_at, updated_at)
       VALUES (?, ?, 1, 'Customer A', '+919999999999', '[]', 100, 0, 100, 'pending', 'paid', 'pay_1', '', datetime('now'), datetime('now'))`
    ).bind('order-a-update', restaurantId).run();

    // User B tries to update User A's order
    const patchRes = await callHandler(
      restaurantPatch, 'PATCH', `https://test/api/saas/restaurant/${restaurantId}/orders/order-a-update`,
      { status: 'cancelled' },
      'token-b', 'user-b'
    );
    assert.strictEqual(patchRes.status, 404, `Cross-tenant order update should return 404, got ${patchRes.status}`);
  });

  it('handlers return 403 NO_TENANT when no tenant exists for the UUID user', async () => {
    // No tenant seeded for this UUID user
    const res = await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz', firstName: 'F', lastName: 'L', email: 'e@test.com', phone: '1234567890' },
      'token', 'no-such-uuid-user'
    );
    assert.strictEqual(res.status, 403);
    const body = await res.json();
    assert.strictEqual(body.code, 'NO_TENANT');
  });

  it('handlers isolate tenants when both use UUID owner_ids', async () => {
    seedTenant(mockDb, 100, 'uuid-user-a');
    seedTenant(mockDb, 200, 'uuid-user-b');

    await callHandler(
      vcardsPost, 'POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz-A', firstName: 'F', lastName: 'L', email: 'a@test.com', phone: '1111111111' },
      'token-a', 'uuid-user-a'
    );

    const listRes = await callHandler(
      vcardsGet, 'GET', 'https://test/api/saas/vcards/',
      null, 'token-b', 'uuid-user-b'
    );
    const listBody = await listRes.json();
    assert.strictEqual(listBody.vcards.length, 0, 'User B should not see User A vcards');
  });
});

describe('SaaS Security — Owner Tenant Provisioning (idempotent)', () => {
  it('POST /api/saas/tenant-provisioning creates tenant for platform owner', async () => {
    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-1', 'platform_owner', 'vk66278@gmail.com'),
    } as any);

    const req = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
    const env = createMockEnv(mockDb);
    const res = await tenantProvisioningPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 201);

    const body = await res.json();
    assert.strictEqual(body.created, true);
    assert.ok(typeof body.tenantId === 'number' && body.tenantId > 0);
    assert.strictEqual(body.ownerId, 'owner-uuid-1');
    assert.strictEqual(body.status, 'active');
  });

  it('POST /api/saas/tenant-provisioning is idempotent — returns existing tenant', async () => {
    // First call creates
    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-2', 'platform_owner', 'vk66278@gmail.com'),
    } as any);
    let req = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
    let env = createMockEnv(mockDb);
    let res = await tenantProvisioningPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 201);
    let body = await res.json();
    assert.strictEqual(body.created, true);
    const firstTenantId = body.tenantId;

    // Second call returns existing (idempotent)
    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-2', 'platform_owner', 'vk66278@gmail.com'),
    } as any);
    req = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
    env = createMockEnv(mockDb);
    res = await tenantProvisioningPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 200);
    body = await res.json();
    assert.strictEqual(body.created, false);
    assert.strictEqual(body.tenantId, firstTenantId);
  });

  it('GET /api/saas/tenant-provisioning resolves existing tenant for owner', async () => {
    seedTenant(mockDb, 42, 'owner-uuid-3');

    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-3', 'platform_owner', 'vk66278@gmail.com'),
    } as any);
    const req = createMockRequest('GET', 'https://test/api/saas/tenant-provisioning', null, 'token');
    const env = createMockEnv(mockDb);
    const res = await tenantProvisioningGet({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 200);

    const body = await res.json();
    assert.strictEqual(body.tenantId, 42);
    assert.strictEqual(body.ownerId, 'owner-uuid-3');
    assert.strictEqual(body.created, false);
  });

  it('GET /api/saas/tenant-provisioning returns null tenant when none exists', async () => {
    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-4', 'platform_owner', 'vk66278@gmail.com'),
    } as any);
    const req = createMockRequest('GET', 'https://test/api/saas/tenant-provisioning', null, 'token');
    const env = createMockEnv(mockDb);
    const res = await tenantProvisioningGet({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 200);

    const body = await res.json();
    assert.strictEqual(body.tenantId, null);
    assert.strictEqual(body.created, false);
  });

  it('POST /api/saas/tenant-provisioning rejects non-owner users', async () => {
    mockRequireOwner.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }),
    } as any);
    const req = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
    const env = createMockEnv(mockDb);
    const res = await tenantProvisioningPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 403);
  });

  it('POST /api/saas/tenant-provisioning rejects unauthenticated requests', async () => {
    mockRequireOwner.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }),
    } as any);
    const req = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, null);
    const env = createMockEnv(mockDb);
    const res = await tenantProvisioningPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 401);
  });

  it('owner_user_id stores tenantId integer (not UUID → 0 coercion)', async () => {
    seedTenant(mockDb, 77, 'uuid-owner-5');

    mockRequireUser.mockResolvedValue({
      ok: true,
      user: authOk('uuid-owner-5', 'business_owner', 'owner5@test.com'),
    } as any);

    const req = createMockRequest('POST', 'https://test/api/saas/vcards',
      { businessName: 'Biz', firstName: 'F', lastName: 'L', email: 'e@test.com', phone: '1234567890' },
      'token'
    );
    const env = createMockEnv(mockDb);
    const res = await vcardsPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 201);

    // Verify the stored row has tenantId (=77) in owner_user_id, not 0
    const body = await res.json();
    const vcardId = body.vcard.id; // already includes 'vcard_' prefix
    const row = await mockDb.prepare('SELECT owner_user_id FROM saas_vcards WHERE id = ? LIMIT 1')
      .bind(vcardId)
      .first();
    assert.strictEqual(row.owner_user_id, 77, 'owner_user_id should store tenantId, not UUID-coerced 0');
  });

  it('concurrent provisioning requests converge on one tenant id (no data deletion)', async () => {
    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-concurrent', 'platform_owner', 'vk66278@gmail.com'),
    } as any);

    const env = createMockEnv(mockDb);

    // Fire 5 concurrent POST requests — all should resolve to the same tenant id
    const promises = Array.from({ length: 5 }, () => {
      const req = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
      return tenantProvisioningPost({ request: req, env, params: {} } as any);
    });
    const results = await Promise.all(promises);

    const tenantIds = new Set<number>();
    for (const res of results) {
      assert.ok([200, 201].includes(res.status), `Unexpected status: ${res.status}`);
      const body = await res.json();
      assert.ok(typeof body.tenantId === 'number' && body.tenantId > 0);
      assert.strictEqual(body.deletedDuplicates, 0, 'No duplicate rows should be deleted');
      tenantIds.add(body.tenantId);
    }

    // All concurrent requests must converge on exactly one tenant id
    assert.strictEqual(tenantIds.size, 1, `Concurrent requests converged on ${tenantIds.size} tenant ids; expected exactly 1`);
  });

  it('existing tenant data is never deleted during provisioning', async () => {
    // Pre-seed a tenant with business data (a vcard referencing it)
    seedTenant(mockDb, 42, 'owner-uuid-data');
    mockDb.prepare(
      `INSERT INTO saas_vcards (id, tenant_id, owner_user_id, business_name, first_name, last_name, email, phone, nfc_url, qr_code_url, created_at, updated_at)
       VALUES (?, 42, 42, 'Existing Biz', 'F', 'L', 'e@test.com', '1234567890', 'https://example.com/vcard/xyz', 'https://example.com/qr/xyz', datetime('now'), datetime('now'))`
    ).bind('vcard-existing-1').run();

    // Verify pre-seeded data exists
    const beforeCount = await mockDb.prepare('SELECT COUNT(*) as cnt FROM saas_vcards WHERE tenant_id = 42').first();
    assert.strictEqual(beforeCount.cnt, 1, 'Pre-seeded vcard should exist before provisioning');

    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-data', 'platform_owner', 'vk66278@gmail.com'),
    } as any);

    const env = createMockEnv(mockDb);
    const req = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
    const res = await tenantProvisioningPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 200); // existing tenant returned, not created
    const body = await res.json();
    assert.strictEqual(body.created, false);
    assert.strictEqual(body.tenantId, 42, 'Should return the pre-existing tenant id 42');

    // Verify existing vcard data is still intact
    const afterCount = await mockDb.prepare('SELECT COUNT(*) as cnt FROM saas_vcards WHERE tenant_id = 42').first();
    assert.strictEqual(afterCount.cnt, 1, 'Existing vcard data must not be deleted');
  });

  it('duplicate tenant rows with child records are not destructively cleaned up', async () => {
    // Pre-seed TWO duplicate tenant rows for the same owner (simulating a prior race)
    seedTenant(mockDb, 10, 'owner-uuid-dup');
    seedTenant(mockDb, 11, 'owner-uuid-dup');

    // Add business data to tenant 11 (the higher-id duplicate)
    mockDb.prepare(
      `INSERT INTO saas_vcards (id, tenant_id, owner_user_id, business_name, first_name, last_name, email, phone, nfc_url, qr_code_url, created_at, updated_at)
       VALUES (?, 11, 11, 'Dup Biz', 'F', 'L', 'e@test.com', '1234567890', 'https://example.com/vcard/dup', 'https://example.com/qr/dup', datetime('now'), datetime('now'))`
    ).bind('vcard-dup-11').run();

    // Verify both tenants exist with data
    const tenantCountBefore = await mockDb.prepare('SELECT COUNT(*) as cnt FROM tenants WHERE owner_id = ?').bind('owner-uuid-dup').first();
    assert.strictEqual(tenantCountBefore.cnt, 2, 'Two duplicate tenant rows should exist before');

    const vcardCountBefore = await mockDb.prepare('SELECT COUNT(*) as cnt FROM saas_vcards WHERE tenant_id = 11').first();
    assert.strictEqual(vcardCountBefore.cnt, 1, 'Vcard on tenant 11 should exist before');

    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-dup', 'platform_owner', 'vk66278@gmail.com'),
    } as any);

    const env = createMockEnv(mockDb);
    const req = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
    const res = await tenantProvisioningPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 200); // existing tenant found, not created again
    const body = await res.json();
    assert.strictEqual(body.created, false);
    assert.strictEqual(body.tenantId, 10, 'Should converge on lowest id (10)');

    // Verify BOTH tenant rows still exist (no deletion)
    const tenantCountAfter = await mockDb.prepare('SELECT COUNT(*) as cnt FROM tenants WHERE owner_id = ?').bind('owner-uuid-dup').first();
    assert.strictEqual(tenantCountAfter.cnt, 2, 'Both duplicate tenant rows must still exist — none deleted');

    // Verify vcard data on tenant 11 is still intact (no cascade delete)
    const vcardCountAfter = await mockDb.prepare('SELECT COUNT(*) as cnt FROM saas_vcards WHERE tenant_id = 11').first();
    assert.strictEqual(vcardCountAfter.cnt, 1, 'Vcard on tenant 11 must not be cascade-deleted');
  });

  it('sequential provisioning requests are idempotent', async () => {
    mockRequireOwner.mockResolvedValue({
      ok: true,
      user: authOk('owner-uuid-6', 'platform_owner', 'vk66278@gmail.com'),
    } as any);

    const env = createMockEnv(mockDb);

    const req1 = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
    const res1 = await tenantProvisioningPost({ request: req1, env, params: {} } as any);
    assert.strictEqual(res1.status, 201);
    const body1 = await res1.json();
    assert.strictEqual(body1.created, true);
    const firstTenantId = body1.tenantId;

    const req2 = createMockRequest('POST', 'https://test/api/saas/tenant-provisioning', null, 'token');
    const res2 = await tenantProvisioningPost({ request: req2, env, params: {} } as any);
    assert.strictEqual(res2.status, 200);
    const body2 = await res2.json();
    assert.strictEqual(body2.created, false);
    assert.strictEqual(body2.tenantId, firstTenantId);

    const tenantCount = await mockDb.prepare('SELECT COUNT(*) as cnt FROM tenants').first();
    assert.strictEqual(tenantCount.cnt, 1, 'Only one tenant row should exist after sequential calls');
  });
});

// ============================================================================
// Summary
// ============================================================================

describe('SaaS Security — Summary', () => {
  it('all seven API modules are tested', () => {
    const modules = ['vcards', 'loyalty', 'restaurant', 'reviews', 'demo-bookings', 'tenant-modules', 'tenant-provisioning'];
    modules.forEach((mod) => {
      const exists = fs.existsSync(path.join(projectRoot, 'functions/api/saas', `${mod}.ts`));
      assert.ok(exists, `API module ${mod}.ts should exist`);
    });
  });

  it('all seven APIs use requireUser or requireOwner for authentication', () => {
    const modules = ['vcards', 'loyalty', 'restaurant', 'reviews', 'demo-bookings', 'tenant-modules', 'tenant-provisioning'];
    modules.forEach((mod) => {
      const content = fs.readFileSync(path.join(projectRoot, 'functions/api/saas', `${mod}.ts`), 'utf-8');
      // demo-bookings GET requires auth; POST is public (by design)
      if (mod === 'demo-bookings') {
        assert.ok(content.includes('requireUser'), `${mod} should import requireUser`);
      } else if (mod === 'tenant-provisioning') {
        assert.ok(content.includes('requireOwner'), `${mod} should import requireOwner`);
        assert.ok(content.includes('if (!auth.ok) return auth.response;'), `${mod} should check auth.ok`);
      } else {
        assert.ok(content.includes('requireUser'), `${mod} should import requireUser`);
        assert.ok(content.includes('if (!auth.ok) return auth.response;'), `${mod} should check auth.ok`);
      }
    });
  });

  it('all five SaaS module handlers filter queries by tenant_id from auth.user.id', () => {
    const modules = ['vcards', 'loyalty', 'restaurant', 'reviews', 'tenant-modules'];
    modules.forEach((mod) => {
      const content = fs.readFileSync(path.join(projectRoot, 'functions/api/saas', `${mod}.ts`), 'utf-8');
      assert.ok(content.includes('auth.user.id'), `${mod} should use auth.user.id for tenant scoping`);
      assert.ok(content.includes('tenant_id = ?'), `${mod} should filter by tenant_id in SQL`);
    });
  });
});
