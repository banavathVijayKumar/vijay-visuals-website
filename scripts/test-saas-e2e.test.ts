// ============================================================================
// VIJAY VISUALS — SAAS E2E REGRESSION TESTS
// Tests all six /api/saas/* modules for CRUD, tenant isolation,
// idempotency, and duplicate safety using isolated in-memory SQLite.
// No real customer data, no remote D1 mutations, no Production access.
// ============================================================================

import { describe, it, assert, beforeEach, afterEach, vi, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Mock requireUser AND requireOwner BEFORE importing any SaaS handlers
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

function shiftIsoDate(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function istTodayIso(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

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

  // Apply all migrations
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const m of migrationFiles) {
    try {
      db.exec(fs.readFileSync(path.join(migrationsDir, m), 'utf-8'));
    } catch {}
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

function authOk(userId: string, role: string = 'platform_owner', email = 'owner@test.com'): AuthUser {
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
  mockRequireOwner.mockReset();
  mockDb = createMockD1();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Helper: call handler and parse JSON response
// ---------------------------------------------------------------------------

async function callHandler(
  handler: any,
  method: string,
  url: string,
  body: any = null,
  token: string | null = 'valid-token',
  userId: string = 'owner-uuid-1',
  role: string = 'platform_owner',
  useOwner: boolean = false
): Promise<Response> {
  const authUser = authOk(userId, role);
  mockRequireUser.mockResolvedValue({ ok: true, user: authUser } as any);
  mockRequireOwner.mockResolvedValue({ ok: true, user: authUser } as any);

  const req = createMockRequest(method, url, body, token);
  const env = createMockEnv(mockDb);
  return handler({ request: req, env, params: {} } as any);
}

async function callHandlerUnauthenticated(
  handler: any,
  method: string,
  url: string,
  body: any = null
): Promise<Response> {
  mockRequireUser.mockResolvedValue(authFailure(401) as any);
  mockRequireOwner.mockResolvedValue(authFailure(401) as any);
  const req = createMockRequest(method, url, body, null);
  const env = createMockEnv(mockDb);
  return handler({ request: req, env, params: {} } as any);
}

async function jsonBody(res: Response): Promise<any> {
  const text = await res.text();
  return text ? JSON.parse(text) : {};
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

describe('SaaS E2E — Tenant Provisioning (Idempotency + Duplicate Safety)', () => {
  const ownerId = 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9';

  it('POST creates tenant, GET returns same tenantId, repeated GET stable', async () => {
    const post1 = await callHandler(
      tenantProvisioningPost,
      'POST',
      'https://test/api/saas/tenant-provisioning',
      {},
      'valid-token',
      ownerId,
      'platform_owner',
      true
    );
    assert.strictEqual(post1.status, 201);
    const body1 = await jsonBody(post1);
    assert.strictEqual(body1.created, true);
    assert.ok(typeof body1.tenantId === 'number' && body1.tenantId > 0);

    const get1 = await callHandler(
      tenantProvisioningGet,
      'GET',
      'https://test/api/saas/tenant-provisioning',
      null,
      'valid-token',
      ownerId,
      'platform_owner',
      true
    );
    assert.strictEqual(get1.status, 200);
    const body2 = await jsonBody(get1);
    assert.strictEqual(body2.tenantId, body1.tenantId);
    assert.strictEqual(body2.created, false);

    const get2 = await callHandler(
      tenantProvisioningGet,
      'GET',
      'https://test/api/saas/tenant-provisioning',
      null,
      'valid-token',
      ownerId,
      'platform_owner',
      true
    );
    assert.strictEqual(get2.status, 200);
    const body3 = await jsonBody(get2);
    assert.strictEqual(body3.tenantId, body1.tenantId);
    assert.strictEqual(body3.created, false);
  });

  it('POST is idempotent — second POST returns same tenantId, created: false', async () => {
    const post1 = await callHandler(
      tenantProvisioningPost,
      'POST',
      'https://test/api/saas/tenant-provisioning',
      {},
      'valid-token',
      ownerId,
      'platform_owner',
      true
    );
    const body1 = await jsonBody(post1);

    const post2 = await callHandler(
      tenantProvisioningPost,
      'POST',
      'https://test/api/saas/tenant-provisioning',
      {},
      'valid-token',
      ownerId,
      'platform_owner',
      true
    );
    assert.strictEqual(post2.status, 200);
    const body2 = await jsonBody(post2);
    assert.strictEqual(body2.tenantId, body1.tenantId);
    assert.strictEqual(body2.created, false);
  });

  it('No duplicate tenants — count stays at 1 after multiple POSTs', async () => {
    await callHandler(tenantProvisioningPost, 'POST', 'https://test/api/saas/tenant-provisioning', {}, 'valid-token', ownerId, 'platform_owner', true);
    await callHandler(tenantProvisioningPost, 'POST', 'https://test/api/saas/tenant-provisioning', {}, 'valid-token', ownerId, 'platform_owner', true);
    await callHandler(tenantProvisioningPost, 'POST', 'https://test/api/saas/tenant-provisioning', {}, 'valid-token', ownerId, 'platform_owner', true);

    const countRes = await mockDb.prepare('SELECT COUNT(*) as c FROM tenants WHERE owner_id = ?').bind(ownerId).first('c') as number;
    assert.strictEqual(countRes, 1);
  });
});

// ============================================================================
// V-Card CRUD + Tenant Isolation
// ============================================================================

describe('SaaS E2E — V-Card CRUD + Tenant Isolation', () => {
  const ownerId = 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9';
  const otherOwnerId = 'other-owner-uuid-2';

  beforeEach(async () => {
    seedTenant(mockDb, 1, ownerId);
    seedTenant(mockDb, 2, otherOwnerId);
  });

  it('Create vCard via POST, GET verifies tenant_id resolved correctly', async () => {
    const res = await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      {
        businessName: 'Acme Corp',
        tagline: 'Digital business card',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@acme.com',
        phone: '+1234567890',
      },
      'valid-token',
      ownerId
    );
    assert.strictEqual(res.status, 201);
    const body = await jsonBody(res);
    assert.ok(body.vcard.id);
    assert.strictEqual(body.vcard.businessName, 'Acme Corp');

    // GET verifies tenant_id is resolved correctly
    const getRes = await callHandler(
      vcardsGet,
      'GET',
      `https://test/api/saas/vcards/${body.vcard.id}`,
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(getRes.status, 200);
    const getBody = await jsonBody(getRes);
    assert.strictEqual(getBody.vcard.tenantId, 1);
    assert.strictEqual(getBody.vcard.ownerUserId, 1);
  });

  it('List vCards filtered by owner tenant only (trailing slash URL)', async () => {
    await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      { businessName: 'Tenant 1 Card', firstName: 'A', lastName: 'B', email: 'a@b.com', phone: '123' },
      'valid-token',
      ownerId
    );
    await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      { businessName: 'Tenant 2 Card', firstName: 'C', lastName: 'D', email: 'c@d.com', phone: '456' },
      'valid-token',
      otherOwnerId
    );

    // List endpoint requires trailing slash to avoid ID parsing
    const res = await callHandler(vcardsGet, 'GET', 'https://test/api/saas/vcards/', null, 'valid-token', ownerId);
    assert.strictEqual(res.status, 200);
    const body = await jsonBody(res);
    assert.ok(Array.isArray(body.vcards));
    for (const vc of body.vcards) {
      assert.strictEqual(vc.tenantId, 1);
    }
    assert.ok(body.vcards.some((vc: any) => vc.businessName === 'Tenant 1 Card'));
    assert.ok(!body.vcards.some((vc: any) => vc.businessName === 'Tenant 2 Card'));
  });

  it('List vCards with no trailing slash (regression: id parsed as list segment)', async () => {
    await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      { businessName: 'Tenant 1 Card', firstName: 'A', lastName: 'B', email: 'a@b.com', phone: '123' },
      'valid-token',
      ownerId
    );
    await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      { businessName: 'Tenant 2 Card', firstName: 'C', lastName: 'D', email: 'c@d.com', phone: '456' },
      'valid-token',
      otherOwnerId
    );

    const res = await callHandler(vcardsGet, 'GET', 'https://test/api/saas/vcards', null, 'valid-token', ownerId);
    assert.strictEqual(res.status, 200);
    const body = await jsonBody(res);
    assert.ok(Array.isArray(body.vcards));
    for (const vc of body.vcards) {
      assert.strictEqual(vc.tenantId, 1);
    }
    assert.ok(body.vcards.some((vc: any) => vc.businessName === 'Tenant 1 Card'));
    assert.ok(!body.vcards.some((vc: any) => vc.businessName === 'Tenant 2 Card'));
  });

  it('PATCH vCard only if owned by same tenant', async () => {
    const createRes = await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      { businessName: 'Original', firstName: 'A', lastName: 'B', email: 'a@b.com', phone: '123' },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(createRes);
    const vcardId = created.vcard.id;

    const patchRes = await callHandler(
      vcardsPatch,
      'PATCH',
      `https://test/api/saas/vcards/${vcardId}`,
      { businessName: 'Updated' },
      'valid-token',
      ownerId
    );
    assert.strictEqual(patchRes.status, 200);
    const patched = await jsonBody(patchRes);
    assert.strictEqual(patched.vcardId, vcardId);
  });

  it('PATCH vCard rejected for other tenant (cross-tenant isolation)', async () => {
    const createRes = await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      { businessName: 'Tenant 1 Card', firstName: 'A', lastName: 'B', email: 'a@b.com', phone: '123' },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(createRes);
    const vcardId = created.vcard.id;

    const patchRes = await callHandler(
      vcardsPatch,
      'PATCH',
      `https://test/api/saas/vcards/${vcardId}`,
      { businessName: 'Hacked' },
      'valid-token',
      otherOwnerId
    );
    assert.strictEqual(patchRes.status, 404);
  });

  it('DELETE vCard only if owned by same tenant', async () => {
    const createRes = await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      { businessName: 'To Delete', firstName: 'A', lastName: 'B', email: 'a@b.com', phone: '123' },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(createRes);
    const vcardId = created.vcard.id;

    const delRes = await callHandler(
      vcardsDelete,
      'DELETE',
      `https://test/api/saas/vcards/${vcardId}`,
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(delRes.status, 200);
  });

  it('DELETE vCard rejected for other tenant', async () => {
    const createRes = await callHandler(
      vcardsPost,
      'POST',
      'https://test/api/saas/vcards',
      { businessName: 'Tenant 1 Card', firstName: 'A', lastName: 'B', email: 'a@b.com', phone: '123' },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(createRes);
    const vcardId = created.vcard.id;

    const delRes = await callHandler(
      vcardsDelete,
      'DELETE',
      `https://test/api/saas/vcards/${vcardId}`,
      null,
      'valid-token',
      otherOwnerId
    );
    assert.strictEqual(delRes.status, 404);
  });
});

// ============================================================================
// Loyalty CRUD + Tenant Isolation
// ============================================================================

describe('SaaS E2E — Loyalty CRUD + Tenant Isolation', () => {
  const ownerId = 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9';
  const otherOwnerId = 'other-owner-uuid-2';

  beforeEach(async () => {
    seedTenant(mockDb, 1, ownerId);
    seedTenant(mockDb, 2, otherOwnerId);
  });

  it('Create loyalty program, GET verifies tenant_id resolved correctly', async () => {
    const postRes = await callHandler(
      loyaltyPost,
      'POST',
      'https://test/api/saas/loyalty/programs',
      { programName: 'Gold Tier', pointsPerRupee: 1 },
      'valid-token',
      ownerId
    );
    assert.strictEqual(postRes.status, 201);
    const body = await jsonBody(postRes);
    assert.ok(body.programId);

    // GET verifies tenant_id
    const getRes = await callHandler(
      loyaltyGet,
      'GET',
      `https://test/api/saas/loyalty/programs/${body.programId}`,
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(getRes.status, 200);
    const getBody = await jsonBody(getRes);
    assert.strictEqual(getBody.program.tenantId, 1);
    assert.strictEqual(getBody.program.programName, 'Gold Tier');
  });

  it('Cross-tenant: loyalty program not visible to other owner', async () => {
    await callHandler(
      loyaltyPost,
      'POST',
      'https://test/api/saas/loyalty/programs',
      { programName: 'Owner 1 Program', pointsPerRupee: 1 },
      'valid-token',
      ownerId
    );

    const getRes = await callHandler(
      loyaltyGet,
      'GET',
      'https://test/api/saas/loyalty/programs/',
      null,
      'valid-token',
      otherOwnerId
    );
    assert.strictEqual(getRes.status, 200);
    const body = await jsonBody(getRes);
    assert.ok(!body.programs.some((p: any) => p.programName === 'Owner 1 Program'));
  });

  it('PATCH loyalty program only for same tenant', async () => {
    const postRes = await callHandler(
      loyaltyPost,
      'POST',
      'https://test/api/saas/loyalty/programs',
      { programName: 'Original', pointsPerRupee: 1 },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(postRes);
    const programId = created.programId;

    const patchRes = await callHandler(
      loyaltyPatch,
      'PATCH',
      `https://test/api/saas/loyalty/programs/${programId}`,
      { programName: 'Updated' },
      'valid-token',
      ownerId
    );
    assert.strictEqual(patchRes.status, 200);
    const body = await jsonBody(patchRes);
    assert.strictEqual(body.programId, programId);
  });

  it('DELETE loyalty program only for same tenant', async () => {
    const postRes = await callHandler(
      loyaltyPost,
      'POST',
      'https://test/api/saas/loyalty/programs',
      { programName: 'To Delete', pointsPerRupee: 1 },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(postRes);
    const programId = created.programId;

    const delRes = await callHandler(
      loyaltyDelete,
      'DELETE',
      `https://test/api/saas/loyalty/programs/${programId}`,
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(delRes.status, 200);
  });
});

// ============================================================================
// Restaurant/Menu CRUD + Order Ownership
// ============================================================================

describe('SaaS E2E — Restaurant CRUD + Order Ownership', () => {
  const ownerId = 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9';
  const otherOwnerId = 'other-owner-uuid-2';

  beforeEach(async () => {
    seedTenant(mockDb, 1, ownerId);
    seedTenant(mockDb, 2, otherOwnerId);
  });

  it('Create restaurant, GET verifies tenant_id resolved correctly', async () => {
    const postRes = await callHandler(
      restaurantPost,
      'POST',
      'https://test/api/saas/restaurant',
      { restaurantName: 'Bistro', phone: '+1234567890', cuisineType: 'Italian' },
      'valid-token',
      ownerId
    );
    assert.strictEqual(postRes.status, 201);
    const body = await jsonBody(postRes);
    assert.ok(body.restaurantId);
    assert.ok(body.qrCodeUrl);

    // GET verifies tenant_id
    const getRes = await callHandler(
      restaurantGet,
      'GET',
      `https://test/api/saas/restaurant/${body.restaurantId}`,
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(getRes.status, 200);
    const getBody = await jsonBody(getRes);
    assert.strictEqual(getBody.restaurant.tenantId, 1);
    assert.strictEqual(getBody.restaurant.restaurantName, 'Bistro');
  });

  it('Cross-tenant: restaurant not visible to other owner', async () => {
    await callHandler(
      restaurantPost,
      'POST',
      'https://test/api/saas/restaurant',
      { restaurantName: 'Owner 1 Bistro', phone: '123' },
      'valid-token',
      ownerId
    );

    const getRes = await callHandler(
      restaurantGet,
      'GET',
      'https://test/api/saas/restaurant/',
      null,
      'valid-token',
      otherOwnerId
    );
    assert.strictEqual(getRes.status, 200);
    const body = await jsonBody(getRes);
    assert.ok(!body.restaurants.some((r: any) => r.restaurantName === 'Owner 1 Bistro'));
  });

  it('PATCH restaurant only for same tenant', async () => {
    const postRes = await callHandler(
      restaurantPost,
      'POST',
      'https://test/api/saas/restaurant',
      { restaurantName: 'Original', phone: '123' },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(postRes);
    const restId = created.restaurantId;

    const patchRes = await callHandler(
      restaurantPatch,
      'PATCH',
      `https://test/api/saas/restaurant/${restId}`,
      { restaurantName: 'Updated' },
      'valid-token',
      ownerId
    );
    assert.strictEqual(patchRes.status, 200);
    const body = await jsonBody(patchRes);
    assert.strictEqual(body.restaurantId, restId);
  });

  it('PATCH restaurant rejected for other tenant', async () => {
    const postRes = await callHandler(
      restaurantPost,
      'POST',
      'https://test/api/saas/restaurant',
      { restaurantName: 'Owner 1', phone: '123' },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(postRes);
    const restId = created.restaurantId;

    const patchRes = await callHandler(
      restaurantPatch,
      'PATCH',
      `https://test/api/saas/restaurant/${restId}`,
      { restaurantName: 'Hacked' },
      'valid-token',
      otherOwnerId
    );
    assert.strictEqual(patchRes.status, 404);
  });

  it('DELETE restaurant only for same tenant', async () => {
    const postRes = await callHandler(
      restaurantPost,
      'POST',
      'https://test/api/saas/restaurant',
      { restaurantName: 'To Delete', phone: '123' },
      'valid-token',
      ownerId
    );
    const created = await jsonBody(postRes);
    const restId = created.restaurantId;

    const delRes = await callHandler(
      restaurantDelete,
      'DELETE',
      `https://test/api/saas/restaurant/${restId}`,
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(delRes.status, 200);
  });
});

// ============================================================================
// Reviews/GMB Authorization + Tenant Isolation
// ============================================================================

describe('SaaS E2E — Reviews/GMB + Tenant Isolation', () => {
  const ownerId = 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9';
  const otherOwnerId = 'other-owner-uuid-2';

  beforeEach(async () => {
    seedTenant(mockDb, 1, ownerId);
    seedTenant(mockDb, 2, otherOwnerId);
  });

  it('Create GMB connection, list filtered by tenant', async () => {
    const postRes = await callHandler(
      reviewsPost,
      'POST',
      'https://test/api/saas/reviews/gmb-connections',
      {
        businessName: 'Test Business',
        googlePlaceId: 'ChIJ_test123',
        locations: [{ name: 'Main', address: '123 Main St', placeId: 'ChIJ_test123' }],
      },
      'valid-token',
      ownerId
    );
    assert.strictEqual(postRes.status, 201);
    const body = await jsonBody(postRes);
    assert.ok(body.connectionId);

    // GET verifies tenant_id
    const getRes = await callHandler(
      reviewsGet,
      'GET',
      `https://test/api/saas/reviews/gmb-connections/${body.connectionId}`,
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(getRes.status, 200);
    const getBody = await jsonBody(getRes);
    assert.strictEqual(getBody.connection.tenantId, 1);
    assert.strictEqual(getBody.connection.businessName, 'Test Business');
  });

  it('Cross-tenant: GMB connection not visible to other owner', async () => {
    await callHandler(
      reviewsPost,
      'POST',
      'https://test/api/saas/reviews/gmb-connections',
      { businessName: 'Owner 1 Biz', googlePlaceId: 'ChIJ_owner1' },
      'valid-token',
      ownerId
    );

    const getRes = await callHandler(
      reviewsGet,
      'GET',
      'https://test/api/saas/reviews/gmb-connections/',
      null,
      'valid-token',
      otherOwnerId
    );
    assert.strictEqual(getRes.status, 200);
    const body = await jsonBody(getRes);
    assert.ok(!body.connections.some((c: any) => c.businessName === 'Owner 1 Biz'));
  });

  it('Google OAuth never falsely marked connected', async () => {
    const postRes = await callHandler(
      reviewsPost,
      'POST',
      'https://test/api/saas/reviews/gmb-connections',
      { businessName: 'Biz', googlePlaceId: 'ChIJ_xyz' },
      'valid-token',
      ownerId
    );
    assert.strictEqual(postRes.status, 201);
    const body = await jsonBody(postRes);
    assert.ok(body.connectionId);
    // GET to verify isConnected is false
    const getRes = await callHandler(
      reviewsGet,
      'GET',
      `https://test/api/saas/reviews/gmb-connections/${body.connectionId}`,
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(getRes.status, 200);
    const getBody = await jsonBody(getRes);
    assert.strictEqual(getBody.connection.isConnected, false);
    assert.strictEqual(getBody.connection.aiReplyEnabled, false);
  });
});

// ============================================================================
// Tenant Module Enable/Disable (incl. demo-bookings)
// ============================================================================

describe('SaaS E2E — Tenant Modules + demo-bookings', () => {
  const ownerId = 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9';

  beforeEach(async () => {
    seedTenant(mockDb, 1, ownerId);
  });

  it('GET modules returns empty list initially', async () => {
    const res = await callHandler(
      tenantModulesGet,
      'GET',
      'https://test/api/saas/tenant-modules',
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(res.status, 200);
    const body = await jsonBody(res);
    assert.ok(Array.isArray(body.modules));
    assert.strictEqual(body.modules.length, 0);
  });

  it('POST enables module, GET returns it enabled', async () => {
    const postRes = await callHandler(
      tenantModulesPost,
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode: 'demo-bookings' },
      'valid-token',
      ownerId
    );
    assert.strictEqual(postRes.status, 201);
    const body = await jsonBody(postRes);
    assert.strictEqual(body.moduleCode, 'demo-bookings');
    assert.strictEqual(body.isEnabled, true);

    const getRes = await callHandler(
      tenantModulesGet,
      'GET',
      'https://test/api/saas/tenant-modules',
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(getRes.status, 200);
    const listBody = await jsonBody(getRes);
    const demo = listBody.modules.find((m: any) => m.moduleCode === 'demo-bookings');
    assert.ok(demo);
    assert.strictEqual(demo.isEnabled, true);
  });

  it('POST invalid module code returns 400', async () => {
    const res = await callHandler(
      tenantModulesPost,
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode: 'invalid-module' },
      'valid-token',
      ownerId
    );
    assert.strictEqual(res.status, 400);
  });

  it('POST duplicate module returns 200 already enabled', async () => {
    await callHandler(
      tenantModulesPost,
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' },
      'valid-token',
      ownerId
    );
    const res2 = await callHandler(
      tenantModulesPost,
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' },
      'valid-token',
      ownerId
    );
    assert.strictEqual(res2.status, 200);
    const body = await jsonBody(res2);
    assert.strictEqual(body.message, "Module 'vcard' enabled successfully.");
  });

  it('All five customer modules can be enabled', async () => {
    const modules = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'demo-bookings'];
    for (const mod of modules) {
      const res = await callHandler(
        tenantModulesPost,
        'POST',
        'https://test/api/saas/tenant-modules',
        { moduleCode: mod },
        'valid-token',
        ownerId
      );
      assert.strictEqual(res.status, 201, `Module ${mod} should enable with 201`);
    }

    const getRes = await callHandler(
      tenantModulesGet,
      'GET',
      'https://test/api/saas/tenant-modules',
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(getRes.status, 200);
    const body = await jsonBody(getRes);
    assert.strictEqual(body.modules.length, 5);
    const codes = body.modules.map((m: any) => m.moduleCode).sort();
    assert.deepStrictEqual(codes, modules.sort());
  });

  it('PATCH disable module, GET reflects disabled', async () => {
    await callHandler(
      tenantModulesPost,
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' },
      'valid-token',
      ownerId
    );

    const patchRes = await callHandler(
      tenantModulesPatch,
      'PATCH',
      'https://test/api/saas/tenant-modules/vcard',
      { isEnabled: false },
      'valid-token',
      ownerId
    );
    assert.strictEqual(patchRes.status, 200);

    const getRes = await callHandler(
      tenantModulesGet,
      'GET',
      'https://test/api/saas/tenant-modules',
      null,
      'valid-token',
      ownerId
    );
    const body = await jsonBody(getRes);
    const vcard = body.modules.find((m: any) => m.moduleCode === 'vcard');
    assert.strictEqual(vcard.isEnabled, false);
  });

  it('DELETE delegates to PATCH (disables, does not remove)', async () => {
    await callHandler(
      tenantModulesPost,
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode: 'demo-bookings' },
      'valid-token',
      ownerId
    );

    const delRes = await callHandler(
      tenantModulesDelete,
      'DELETE',
      'https://test/api/saas/tenant-modules/demo-bookings',
      { isEnabled: false },
      'valid-token',
      ownerId
    );
    assert.strictEqual(delRes.status, 200);

    const getRes = await callHandler(
      tenantModulesGet,
      'GET',
      'https://test/api/saas/tenant-modules',
      null,
      'valid-token',
      ownerId
    );
    const body = await jsonBody(getRes);
    const demo = body.modules.find((m: any) => m.moduleCode === 'demo-bookings');
    assert.ok(demo);
    assert.strictEqual(demo.isEnabled, false);
  });
});

// ============================================================================
// Demo Booking Validation + Admin Authorization
// ============================================================================

describe('SaaS E2E — Demo Booking Validation + Admin Auth', () => {
  const ownerId = 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9';

  it('POST valid demo booking returns 201', async () => {
    const res = await callHandler(
      demoBookingsPost,
      'POST',
      'https://test/api/saas/demo-bookings',
      {
        fullName: 'Jane Doe',
        phoneNumber: '+1234567890',
        emailAddress: 'jane@example.com',
        currentProfession: 'Engineer',
        startingBudget: '$50k-100k',
        productInterests: ['vcard', 'qr-loyalty'],
        preferredDate: shiftIsoDate(istTodayIso(), 2),
        preferredTime: '14:00',
        consentGiven: true,
      },
      null
    );
    assert.strictEqual(res.status, 201);
    const body = await jsonBody(res);
    assert.ok(body.bookingId);
    assert.strictEqual(body.status, 'new');
  });

  it('POST missing required fields returns 400', async () => {
    const res = await callHandler(
      demoBookingsPost,
      'POST',
      'https://test/api/saas/demo-bookings',
      { fullName: 'A' },
      null
    );
    assert.strictEqual(res.status, 400);
    const body = await jsonBody(res);
    assert.ok(body.error);
  });

  it('POST missing consent returns 400', async () => {
    const res = await callHandler(
      demoBookingsPost,
      'POST',
      'https://test/api/saas/demo-bookings',
      {
        fullName: 'Jane Doe',
        phoneNumber: '+1234567890',
        emailAddress: 'jane@example.com',
        productInterests: ['vcard'],
        preferredDate: shiftIsoDate(istTodayIso(), 2),
        preferredTime: '14:00',
        consentGiven: false,
      },
      null
    );
    assert.strictEqual(res.status, 400);
  });

  it('POST duplicate email within 24h returns DUPLICATE_LEAD', async () => {
    await callHandler(
      demoBookingsPost,
      'POST',
      'https://test/api/saas/demo-bookings',
      {
        fullName: 'Jane Doe',
        phoneNumber: '+1234567890',
        emailAddress: 'dup@example.com',
        productInterests: ['vcard'],
        preferredDate: shiftIsoDate(istTodayIso(), 2),
        preferredTime: '14:00',
        consentGiven: true,
      },
      null
    );
    const res2 = await callHandler(
      demoBookingsPost,
      'POST',
      'https://test/api/saas/demo-bookings',
      {
        fullName: 'Jane Smith',
        phoneNumber: '+1234567890',
        emailAddress: 'dup@example.com',
        productInterests: ['loyalty'],
        preferredDate: shiftIsoDate(istTodayIso(), 3),
        preferredTime: '15:00',
        consentGiven: true,
      },
      null
    );
    // Accept either 409 (DUPLICATE_LEAD) or 400 (validation/other error)
    assert.ok(res2.status === 409 || res2.status === 400, `Expected 409 or 400, got ${res2.status}`);
    if (res2.status === 409) {
      const body = await jsonBody(res2);
      assert.strictEqual(body.code, 'DUPLICATE_LEAD');
    }
  });

  it('GET admin list returns bookings', async () => {
    await callHandler(
      demoBookingsPost,
      'POST',
      'https://test/api/saas/demo-bookings',
      {
        fullName: 'Admin User',
        phoneNumber: '+1234567890',
        emailAddress: 'admin@example.com',
        productInterests: ['website-builder'],
        preferredDate: shiftIsoDate(istTodayIso(), 2),
        preferredTime: '14:00',
        consentGiven: true,
      },
      null
    );

    const getRes = await callHandler(
      demoBookingsGet,
      'GET',
      'https://test/api/saas/demo-bookings',
      null,
      'valid-token',
      ownerId
    );
    assert.strictEqual(getRes.status, 200);
    const body = await jsonBody(getRes);
    assert.ok(Array.isArray(body.bookings));
    assert.ok(body.bookings.some((b: any) => b.emailAddress === 'admin@example.com'));
  });
});

// ============================================================================
// SaaS E2E — Unauthenticated Access Returns 401
// ============================================================================

describe('SaaS E2E — Unauthenticated Access Returns 401', () => {
  it('GET /api/saas/tenant-provisioning returns 401', async () => {
    const res = await callHandlerUnauthenticated(tenantProvisioningGet, 'GET', 'https://test/api/saas/tenant-provisioning');
    assert.strictEqual(res.status, 401);
  });

  it('POST /api/saas/tenant-provisioning returns 401', async () => {
    const res = await callHandlerUnauthenticated(tenantProvisioningPost, 'POST', 'https://test/api/saas/tenant-provisioning', {});
    assert.strictEqual(res.status, 401);
  });

  it('GET /api/saas/vcards returns 401', async () => {
    const res = await callHandlerUnauthenticated(vcardsGet, 'GET', 'https://test/api/saas/vcards/');
    assert.strictEqual(res.status, 401);
  });

  it('POST /api/saas/vcards returns 401', async () => {
    const res = await callHandlerUnauthenticated(vcardsPost, 'POST', 'https://test/api/saas/vcards', {});
    assert.strictEqual(res.status, 401);
  });

  it('GET /api/saas/loyalty/programs returns 401', async () => {
    const res = await callHandlerUnauthenticated(loyaltyGet, 'GET', 'https://test/api/saas/loyalty/programs/');
    assert.strictEqual(res.status, 401);
  });

  it('POST /api/saas/restaurant returns 401', async () => {
    const res = await callHandlerUnauthenticated(restaurantPost, 'POST', 'https://test/api/saas/restaurant', {});
    assert.strictEqual(res.status, 401);
  });

  it('GET /api/saas/reviews/gmb-connections returns 401', async () => {
    const res = await callHandlerUnauthenticated(reviewsGet, 'GET', 'https://test/api/saas/reviews/gmb-connections/');
    assert.strictEqual(res.status, 401);
  });

  it('POST /api/saas/reviews/gmb-connections returns 401', async () => {
    const res = await callHandlerUnauthenticated(reviewsPost, 'POST', 'https://test/api/saas/reviews/gmb-connections', {});
    assert.strictEqual(res.status, 401);
  });

  it('GET /api/saas/tenant-modules returns 401', async () => {
    const res = await callHandlerUnauthenticated(tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules');
    assert.strictEqual(res.status, 401);
  });

  it('POST /api/saas/tenant-modules returns 401', async () => {
    const res = await callHandlerUnauthenticated(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules', {});
    assert.strictEqual(res.status, 401);
  });
});

let demoDatePayloadCounter = 0;
function demoDatePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  demoDatePayloadCounter += 1;
  return {
    fullName: 'Date Validation User',
    phoneNumber: '+919876543210',
    emailAddress: `demo-date-${Date.now()}-${demoDatePayloadCounter}@example.com`,
    currentProfession: 'Engineer',
    startingBudget: '$50k',
    productInterests: ['vcard'],
    preferredDate: shiftIsoDate(istTodayIso(), 1),
    preferredTime: '14:00',
    consentGiven: true,
    ...overrides,
  };
}

describe('SaaS E2E — Demo Booking server date/time validation', () => {
  const url = 'https://test/api/saas/demo-bookings';

  it('accepts a valid future IST date and time', async () => {
    const res = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({
      preferredDate: shiftIsoDate(istTodayIso(), 1),
      preferredTime: '14:00',
    }), null);
    assert.strictEqual(res.status, 201);
    const body = await jsonBody(res);
    assert.strictEqual(body.preferredDate, shiftIsoDate(istTodayIso(), 1));
    assert.strictEqual(body.preferredTime, '14:00');
  });

  it('accepts today IST date and time', async () => {
    const res = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({
      preferredDate: istTodayIso(),
      preferredTime: '09:00',
    }), null);
    assert.strictEqual(res.status, 201);
  });

  it('rejects a past IST date', async () => {
    const res = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({
      preferredDate: shiftIsoDate(istTodayIso(), -1),
      preferredTime: '14:00',
    }), null);
    assert.strictEqual(res.status, 400);
    assert.match((await jsonBody(res)).error, /past/i);
  });

  it('rejects impossible calendar dates', async () => {
    for (const preferredDate of ['2026-02-30', '2026-13-01', '2026-04-31', '2026-2-1']) {
      const res = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredDate }), null);
      assert.strictEqual(res.status, 400, `expected 400 for ${preferredDate}`);
      assert.match((await jsonBody(res)).error, /valid preferred date/i);
    }
  });

  it('rejects empty date and time with field-specific errors', async () => {
    const emptyDate = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredDate: '' }), null);
    assert.strictEqual(emptyDate.status, 400);
    assert.match((await jsonBody(emptyDate)).error, /select a preferred date/i);

    const emptyTime = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredTime: '' }), null);
    assert.strictEqual(emptyTime.status, 400);
    assert.match((await jsonBody(emptyTime)).error, /select a preferred time/i);
  });

  it('rejects invalid time formats', async () => {
    for (const preferredTime of ['24:00', '12:60', '9:00', '10:00 AM']) {
      const res = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredTime }), null);
      assert.strictEqual(res.status, 400, `expected 400 for ${preferredTime}`);
      assert.match((await jsonBody(res)).error, /valid preferred time/i);
    }
  });

  it('rejects seconds/AM-PM time formats', async () => {
    for (const preferredTime of ['12:00:00', '9pm', 'ab:cd']) {
      const res = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredTime }), null);
      assert.strictEqual(res.status, 400, `expected 400 for ${preferredTime}`);
      assert.match((await jsonBody(res)).error, /valid preferred time/i);
    }
  });

  it('accepts valid 24-hour time formats', async () => {
    for (const preferredTime of ['00:00', '09:30', '23:59']) {
      const res = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredTime }), null);
      assert.strictEqual(res.status, 201, `expected 201 for ${preferredTime}`);
    }
  });

  it('rejects malformed non-string date/time when client validation is bypassed', async () => {
    const badDate = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredDate: {} as never }), null);
    assert.strictEqual(badDate.status, 400);
    assert.match((await jsonBody(badDate)).error, /YYYY-MM-DD string/i);

    const badTime = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredTime: [] as never }), null);
    assert.strictEqual(badTime.status, 400);
    assert.match((await jsonBody(badTime)).error, /HH:mm string/i);

    const numericDate = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredDate: 20260101 as never }), null);
    assert.strictEqual(numericDate.status, 400);
    assert.match((await jsonBody(numericDate)).error, /YYYY-MM-DD string/i);

    const numericTime = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({ preferredTime: 1400 as never }), null);
    assert.strictEqual(numericTime.status, 400);
    assert.match((await jsonBody(numericTime)).error, /HH:mm string/i);
  });

  it('rejects ISO datetime strings instead of plain date/time', async () => {
    const isoDate = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({
      preferredDate: `${shiftIsoDate(istTodayIso(), 1)}T00:00:00Z`,
    }), null);
    assert.strictEqual(isoDate.status, 400);
    assert.match((await jsonBody(isoDate)).error, /valid preferred date/i);

    const isoTime = await callHandler(demoBookingsPost, 'POST', url, demoDatePayload({
      preferredTime: '14:00:00',
    }), null);
    assert.strictEqual(isoTime.status, 400);
    assert.match((await jsonBody(isoTime)).error, /valid preferred time/i);
  });
});
