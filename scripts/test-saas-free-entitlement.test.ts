// ============================================================================
// VIJAY VISUALS — SAAS FREE ENTITLEMENT REGRESSION TESTS
// Tests genuine FREE core entitlement for 4 modules: vcard, qr-loyalty,
// restaurant-menu, ai-reviews. Demo Bookings is NOT free.
// Uses isolated in-memory SQLite mocks — no real customer data, no D1 mutations.
// ============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import * as fs from 'node:fs';
import * as path from 'node:path';

// ---------------------------------------------------------------------------
// Mock requireUser BEFORE importing any SaaS handlers (they import _auth)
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
// Imports
// ---------------------------------------------------------------------------

import {
  getSaasEntitlementStatus,
  saasEntitlementDeniedResponse,
  FREE_MODULE_CODES,
  isFreeModuleCode,
  type SaasEntitlementStatus,
} from '../functions/api/_saasEntitlements';
import {
  getModuleAccessState,
  getModuleEntitlementState,
  type ModuleAccessState,
  type ModuleEntitlementState,
  FREE_MODULE_CODES as FE_FREE_MODULE_CODES,
  isFreeModuleCode as feIsFreeModuleCode,
} from '../src/lib/saasSubscriptionDisplay';
import {
  onRequestGet as tenantModulesGet,
  onRequestPost as tenantModulesPost,
  onRequestPatch as tenantModulesPatch,
  onRequestDelete as tenantModulesDelete,
} from '../functions/api/saas/tenant-modules';
import {
  onRequestPost as vcardPost,
  onRequestPatch as vcardPatch,
  onRequestDelete as vcardDelete,
} from '../functions/api/saas/vcards';
import {
  onRequestPost as loyaltyPost,
  onRequestPatch as loyaltyPatch,
  onRequestDelete as loyaltyDelete,
} from '../functions/api/saas/loyalty';
import {
  onRequestPost as restaurantPost,
  onRequestPatch as restaurantPatch,
  onRequestDelete as restaurantDelete,
} from '../functions/api/saas/restaurant';
import {
  onRequestPost as reviewsPost,
  onRequestPatch as reviewsPatch,
} from '../functions/api/saas/reviews';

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

  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const m of migrationFiles) {
    try {
      db.exec(fs.readFileSync(path.join(migrationsDir, m), 'utf-8'));
    } catch {}
  }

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
            return { success: true, meta: { last_row_id: info.lastInsertRowid, changes: info.changes } };
          } catch (err: any) {
            return { success: false, meta: { changes: 0 }, error: err.message };
          }
        },
        async get(...args: any[]): Promise<any> {
          try {
            return db.prepare(sql).get(...args) as any;
          } catch {
            return undefined;
          }
        },
      };
    },
  };
}

let mockDb: any;

function authOk(userId: string, role: string = 'business_owner'): any {
  return {
    ok: true,
    user: {
      id: userId,
      authSubject: `supabase-${userId}`,
      email: `owner${userId}@test.com`,
      fullName: 'Test Owner',
      platformRole: role,
      isOwner: role === 'platform_owner',
      isSuperAdmin: role === 'super_admin',
    },
  };
}

function authFailure(status: number): { ok: false; response: Response } {
  return {
    ok: false,
    response: new Response(JSON.stringify({ error: 'test error' }), { status }),
  } as { ok: false; response: Response };
}

async function callHandler(
  handler: (context: { request: any; env: any; params: {}; next?: any }) => Promise<Response>,
  method: string,
  url: string,
  body: any = null,
  token: string | null = 'valid-token',
  userId: string = '1',
  role: string = 'business_owner'
): Promise<Response> {
  mockRequireUser.mockResolvedValue(authOk(userId, role) as any);

  const headers = new Headers();
  headers.set('content-type', 'application/json');
  headers.set('cf-connecting-ip', '127.0.0.1');
  if (token) headers.set('authorization', `Bearer ${token}`);
  const jsonBody = body !== null ? JSON.stringify(body) : '';
  const req = {
    method,
    url,
    headers,
    body: jsonBody,
    json: async () => JSON.parse(jsonBody || '{}'),
    text: async () => jsonBody,
    clone() { return req; },
  } as any;

  const env = { DB: mockDb, VITE_SUPABASE_URL: 'https://test.supabase.co', VITE_SUPABASE_ANON_KEY: 'test-anon-key' } as any;
  return handler({ request: req, env, params: {} } as any);
}

async function callHandlerUnauthenticated(
  handler: (context: { request: any; env: any; params: {}; next?: any }) => Promise<Response>,
  method: string,
  url: string,
  body: any = null
): Promise<Response> {
  mockRequireUser.mockResolvedValue(authFailure(401) as any);
  const headers = new Headers();
  headers.set('content-type', 'application/json');
  const jsonBody = body !== null ? JSON.stringify(body) : '';
  const req = {
    method, url, headers, body: jsonBody,
    json: async () => JSON.parse(jsonBody || '{}'),
    text: async () => jsonBody,
    clone() { return req; },
  } as any;
  const env = { DB: mockDb, VITE_SUPABASE_URL: 'https://test.supabase.co', VITE_SUPABASE_ANON_KEY: 'test-anon-key' } as any;
  return handler({ request: req, env, params: {} } as any);
}

function seedTenant(db: any, id: number, ownerId: string): void {
  db.prepare('INSERT INTO tenants (id, owner_id, name, status) VALUES (?, ?, ?, ?)').bind(id, ownerId, `Tenant ${id}`, 'active').run();
}

function seedExpiredTrial(db: any, ownerUserId: string, tenantId: number): void {
  db.prepare(
    `INSERT INTO saas_trial_grants (owner_user_id, tenant_id, status, started_at, expires_at, consumed_at, source, created_at, updated_at)
     VALUES (?, ?, 'expired', datetime('now', '-8 days'), datetime('now', '-1 day'), datetime('now', '-1 day'), 'self_service', datetime('now', '-8 days'), datetime('now', '-1 day'))`
  ).bind(ownerUserId, tenantId).run();
}

beforeEach(() => {
  mockRequireUser.mockReset();
  mockDb = createMockD1();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ============================================================================
// UNIT TESTS — getSaasEntitlementStatus (server-authoritative entitlement)
// ============================================================================

function makeDb(state: any) {
  const prep = (sql: string) => {
    const stmt: any = { _sql: sql, _bind: [] as any[] };
    stmt.bind = (...args: any[]) => { stmt._bind = args; return stmt; };
    stmt.first = async () => {
      if (sql.includes("sqlite_master")) return state.tables.includes(stmt._bind[0]) ? { name: stmt._bind[0] } : null;
      if (sql.includes('FROM saas_trial_grants')) return state.trial || null;
      return null;
    };
    stmt.all = async () => {
      if (sql.includes('FROM saas_module_subscriptions')) return { results: state.subs || [] };
      return { results: [] };
    };
    stmt.run = async () => {
      if (sql.includes('INSERT OR IGNORE INTO saas_trial_grants')) {
        if (!state.trial) {
          state.trial = { status:'active', started_at: stmt._bind[2], expires_at: stmt._bind[3] };
          state.insertCount = (state.insertCount||0)+1;
        }
        return { meta:{changes: state.trial ? 1:0} };
      }
      if (sql.includes("UPDATE saas_trial_grants SET status='expired'")) {
        if (state.trial && state.trial.status==='active') { state.trial.status='expired'; }
        return { meta:{changes:1} };
      }
      return { meta:{changes:0} };
    };
    return stmt;
  };
  return { prepare: prep } as any;
}

const env = (state:any) => ({ DB: makeDb(state) } as any);

// Helper: state with an expired trial so ensureSaasTrialGrant does NOT auto-grant a new one
function expiredTrialState(subs: any[] = []): any {
  return {
    tables: ['saas_trial_grants', 'saas_module_subscriptions'],
    trial: { status: 'expired', started_at: '2026-01-01T00:00:00Z', expires_at: '2026-01-01T00:00:00Z' },
    subs,
  };
}

describe('FREE entitlement — approved module codes', () => {
  for (const code of FREE_MODULE_CODES) {
    it(`grants FREE core entitlement for ${code} when no paid/trial`, async () => {
      const state = expiredTrialState([]);
      const r = await getSaasEntitlementStatus(env(state), 'user1', 10, code);
      expect(r.ok).toBe(true);
      expect(r.source).toBe('free');
      expect(r.reason).toBe('FREE_ACCESS');
      expect(r.paidActive).toBe(false);
      expect(r.trialActive).toBe(false);
    });
  }

  it('denies FREE entitlement for unsupported module codes', async () => {
    for (const code of ['demo-bookings', 'website-builder', 'invalid-module', '']) {
      const state = expiredTrialState([]);
      const r = await getSaasEntitlementStatus(env(state), 'user1', 10, code);
      expect(r.ok).toBe(false);
      expect(r.source).not.toBe('free');
    }
  });

  it('Demo Bookings does NOT receive FREE entitlement', async () => {
    const state = expiredTrialState([]);
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'demo-bookings');
    expect(r.ok).toBe(false);
    expect(r.source).toBe('none');
    expect(r.source).not.toBe('free');
    // Denied with TRIAL_EXPIRED (not FREE) since demo-bookings is not a free module
    expect(r.reason).toBe('TRIAL_EXPIRED');
  });

  it('paid subscription takes precedence over FREE', async () => {
    const state = expiredTrialState([{ module_code: 'vcard' }]);
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(r.ok).toBe(true);
    expect(r.source).toBe('paid_subscription');
    expect(r.paidActive).toBe(true);
    expect(r.source).not.toBe('free');
  });

  it('active trial takes precedence over FREE', async () => {
    const state: any = {
      tables: ['saas_trial_grants', 'saas_module_subscriptions'],
      trial: {
        status: 'active',
        started_at: new Date(Date.now() - 86400_000).toISOString(),
        expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
      },
      subs: [],
    };
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(r.ok).toBe(true);
    expect(r.source).toBe('trial');
    expect(r.source).not.toBe('free');
  });

  it('expired trial + FREE module => FREE access (not denial, not paid)', async () => {
    const state = expiredTrialState([]);
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(r.ok).toBe(true);
    expect(r.source).toBe('free');
    expect(r.source).not.toBe('paid_subscription');
    // trialConsumed stays true (expired trial was consumed)
    expect(r.trialConsumed).toBe(true);
  });

  it('fails closed when migration missing (no tables)', async () => {
    const state: any = { tables: [], trial: null, subs: [] };
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('MIGRATION_REQUIRED');
  });
});

describe('FREE entitlement — isFreeModuleCode helper', () => {
  for (const code of FREE_MODULE_CODES) {
    it(`recognizes ${code} as free module code`, () => {
      expect(isFreeModuleCode(code)).toBe(true);
    });
  }
  it('rejects demo-bookings as free module code', () => {
    expect(isFreeModuleCode('demo-bookings')).toBe(false);
    expect(isFreeModuleCode('website-builder')).toBe(false);
    expect(isFreeModuleCode(undefined)).toBe(false);
  });
});

// ============================================================================
// UNIT TESTS — frontend display state
// ============================================================================

describe('FREE entitlement — frontend display state', () => {
  const freeEntitlement: SaasEntitlementStatus = {
    ok: true, source: 'free', reason: 'FREE_ACCESS', trialEligible: false, trialActive: false,
    trialConsumed: false, trialStartedAt: null, trialExpiresAt: null,
    trialRemainingDays: null, paidActive: false, activeModuleCodes: [],
  };

  for (const code of FREE_MODULE_CODES) {
    it(`getModuleEntitlementState returns 'free' for ${code}`, () => {
      expect(getModuleEntitlementState(code, freeEntitlement)).toBe('free');
    });
  }

  it('getModuleEntitlementState returns none for demo-bookings even with free source', () => {
    expect(getModuleEntitlementState('demo-bookings', freeEntitlement)).toBe('none');
  });

  it('getModuleEntitlementState returns none for non-free module with free source', () => {
    expect(getModuleEntitlementState('website-builder', freeEntitlement)).toBe('none');
  });

  for (const code of FREE_MODULE_CODES) {
    it(`getModuleAccessState returns 'free-active' for ${code} when enabled`, () => {
      expect(getModuleAccessState(code, freeEntitlement, true)).toBe('free-active');
    });
    it(`getModuleAccessState returns 'free-active' for ${code} when disabled`, () => {
      expect(getModuleAccessState(code, freeEntitlement, false)).toBe('free-active');
    });
  }

  it('demo-bookings gets not-entitled even with free source', () => {
    expect(getModuleAccessState('demo-bookings', freeEntitlement, true)).toBe('not-entitled');
  });

  it('paid module codes take precedence over FREE in getModuleEntitlementState', () => {
    expect(getModuleEntitlementState('vcard', {
      ok: true, source: 'free', activeModuleCodes: ['vcard'],
    })).toBe('paid');
  });

  it('FE isFreeModuleCode matches backend', () => {
    for (const code of FREE_MODULE_CODES) {
      expect(feIsFreeModuleCode(code)).toBe(true);
      expect(FE_FREE_MODULE_CODES.includes(code)).toBe(true);
    }
    expect(feIsFreeModuleCode('demo-bookings')).toBe(false);
  });
});

// ============================================================================
// INTEGRATION TESTS — tenant-modules API with FREE entitlement
// ============================================================================

describe('FREE entitlement — tenant-modules API (POST/PATCH/DELETE)', () => {
  for (const code of FREE_MODULE_CODES) {
    it(`POST enable ${code} with FREE entitlement returns 201`, async () => {
      seedTenant(mockDb, 1, '1');
      seedExpiredTrial(mockDb, '1', 1);
      const res = await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
        { moduleCode: code }, 'token', '1');
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.moduleCode).toBe(code);
      expect(body.isEnabled).toBe(true);
    });
  }

  it('POST enable demo-bookings is DENIED without paid/trial (not free)', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);
    const res = await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'demo-bookings' }, 'token', '1');
    expect(res.status).toBe(403);
  });

  it('PATCH update vcard with FREE entitlement returns 200', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);
    await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' }, 'token', '1');
    const res = await callHandler(tenantModulesPatch, 'PATCH', 'https://test/api/saas/tenant-modules/vcard',
      { isEnabled: false }, 'token', '1');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.isEnabled).toBe(false);
  });

  it('PATCH disable then re-enable vcard with FREE entitlement', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);
    await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' }, 'token', '1');
    await callHandler(tenantModulesPatch, 'PATCH', 'https://test/api/saas/tenant-modules/vcard',
      { isEnabled: false }, 'token', '1');
    const res = await callHandler(tenantModulesPatch, 'PATCH', 'https://test/api/saas/tenant-modules/vcard',
      { isEnabled: true }, 'token', '1');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.isEnabled).toBe(true);
  });

  it('DELETE/disable vcard with FREE entitlement returns 200', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);
    await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' }, 'token', '1');
    const res = await callHandler(tenantModulesDelete, 'DELETE', 'https://test/api/saas/tenant-modules/vcard',
      { isEnabled: false }, 'token', '1');
    expect(res.status).toBe(200);
  });

  it('unauthenticated users are denied for tenant-modules POST', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);
    const res = await callHandlerUnauthenticated(tenantModulesPost, 'POST',
      'https://test/api/saas/tenant-modules', { moduleCode: 'vcard' });
    expect(res.status).toBe(401);
  });

  it('tenant ownership isolation — Tenant B cannot enable module for Tenant A', async () => {
    seedTenant(mockDb, 1, 'owner-a');
    seedTenant(mockDb, 2, 'owner-b');
    seedExpiredTrial(mockDb, 'owner-a', 1);
    seedExpiredTrial(mockDb, 'owner-b', 2);

    await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' }, 'token-a', '1');
    const readRes = await callHandler(tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules',
      null, 'token-b', '2');
    const body = await readRes.json();
    expect(body.modules.length).toBe(0);
  });

  it('customer cannot grant entitlement through request payload — tenant_id ignored', async () => {
    seedTenant(mockDb, 1, '1');
    seedTenant(mockDb, 999, '999');
    seedExpiredTrial(mockDb, '1', 1);
    const res = await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard', tenant_id: 999 }, 'token', '1');
    expect(res.status).toBe(201);
    const readRes = await callHandler(tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules',
      null, 'token', '999');
    const body = await readRes.json();
    expect(body.modules.length).toBe(0);
  });

  it('no Razorpay payment or fake transaction generated for FREE module enable', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);
    const res = await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' }, 'token', '1');
    expect(res.status).toBe(201);
    const paymentRows = await mockDb.prepare('SELECT COUNT(*) AS c FROM platform_payments').first();
    expect(paymentRows?.c ?? 0).toBe(0);
    const subRows = await mockDb.prepare('SELECT COUNT(*) AS c FROM saas_module_subscriptions WHERE module_code = ?').bind('vcard').first();
    expect(subRows?.c ?? 0).toBe(0);
  });

  it('platform-owner/super-admin permissions remain enforced', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);
    const res = await callHandler(tenantModulesPost, 'POST', 'https://test/api/saas/tenant-modules',
      { moduleCode: 'vcard' }, 'token', '1', 'platform_owner');
    expect(res.status).toBe(201);
  });
});

// ============================================================================
// EXISTING BEHAVIOR PRESERVATION — paid + trial unchanged
// ============================================================================

describe('FREE entitlement — preserves existing paid and trial behavior', () => {
  it('paid subscription for different module does not grant FREE for demo-bookings', async () => {
    const state = expiredTrialState([{ module_code: 'qr-loyalty' }]);
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'demo-bookings');
    expect(r.ok).toBe(false);
    expect(r.source).not.toBe('free');
    expect(r.source).not.toBe('paid_subscription');
  });

  it('trial consumed flag is preserved with FREE entitlement', async () => {
    const state = expiredTrialState([]);
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(r.ok).toBe(true);
    expect(r.source).toBe('free');
    expect(r.trialConsumed).toBe(true);
  });
});

// ============================================================================
// FREE ENTITLEMENT — module resource mutations (POST / PATCH / DELETE)
// Regression: PATCH/DELETE handlers must resolve entitlement with their own
// module code, otherwise FREE-only users can create but cannot edit/delete.
// ============================================================================

describe('FREE entitlement — module resource POST/PATCH/DELETE', () => {
  it('vcard: FREE owner can create, update and delete own V-Card', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);

    const created = await callHandler(vcardPost, 'POST', 'https://test/api/saas/vcards', {
      businessName: 'Test Business', firstName: 'Test', lastName: 'Owner',
      email: 'owner@test.com', phone: '9876543210',
    });
    expect(created.status).toBe(201);
    const { vcard } = await created.json() as any;

    const patched = await callHandler(vcardPatch, 'PATCH', `https://test/api/saas/vcards/${vcard.id}`, {
      businessName: 'Updated Business',
    });
    expect(patched.status).toBe(200);

    const deleted = await callHandler(vcardDelete, 'DELETE', `https://test/api/saas/vcards/${vcard.id}`);
    expect(deleted.status).toBe(200);
  });

  it('qr-loyalty: FREE owner can create, update and delete own program', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);

    const created = await callHandler(loyaltyPost, 'POST', 'https://test/api/saas/loyalty', {
      programName: 'Test Rewards',
    });
    expect(created.status).toBe(201);
    const { programId } = await created.json() as any;

    const patched = await callHandler(loyaltyPatch, 'PATCH', `https://test/api/saas/loyalty/${programId}`, {
      programName: 'Updated Rewards',
    });
    expect(patched.status).toBe(200);

    const deleted = await callHandler(loyaltyDelete, 'DELETE', `https://test/api/saas/loyalty/${programId}`);
    expect(deleted.status).toBe(200);
  });

  it('restaurant-menu: FREE owner can create, update and delete own restaurant', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);

    const created = await callHandler(restaurantPost, 'POST', 'https://test/api/saas/restaurant', {
      restaurantName: 'Test Cafe', phone: '9876543210',
    });
    expect(created.status).toBe(201);
    const { restaurantId } = await created.json() as any;

    const patched = await callHandler(restaurantPatch, 'PATCH', `https://test/api/saas/restaurant/${restaurantId}`, {
      restaurantName: 'Updated Cafe',
    });
    expect(patched.status).toBe(200);

    const deleted = await callHandler(restaurantDelete, 'DELETE', `https://test/api/saas/restaurant/${restaurantId}`);
    expect(deleted.status).toBe(200);
  });

  it('ai-reviews: FREE owner can create and update own GMB connection', async () => {
    seedTenant(mockDb, 1, '1');
    seedExpiredTrial(mockDb, '1', 1);

    const created = await callHandler(reviewsPost, 'POST', 'https://test/api/saas/reviews/gmb-connections', {
      businessName: 'Test GMB',
    });
    expect(created.status).toBe(201);
    const { connectionId } = await created.json() as any;

    const patched = await callHandler(
      reviewsPatch,
      'PATCH',
      `https://test/api/saas/reviews/gmb-connections/${connectionId}`,
      { aiReplyEnabled: true }
    );
    expect(patched.status).toBe(200);
  });
});
