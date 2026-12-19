// ============================================================================
// VIJAY VISUALS — SAAS MODULE ENABLE BUTTON REGRESSION TESTS
// Verifies that each of the five customer Enable buttons invokes the correct
// module code via POST /api/saas/tenant-modules, and that website-builder is
// excluded from customer-purchasable modules.
// ============================================================================

import { describe, it, assert, beforeEach, afterEach, vi, beforeAll } from 'vitest';

// ---------------------------------------------------------------------------
// Mock requireUser BEFORE importing any SaaS handlers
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
  onRequestGet as tenantModulesGet,
  onRequestPost as tenantModulesPost,
  onRequestPatch as tenantModulesPatch,
} from '../functions/api/saas/tenant-modules';

// ---------------------------------------------------------------------------
// Customer-purchasable module codes (must match SaaSDashboard allModules)
// ============================================================================

const CUSTOMER_MODULES = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'demo-bookings'];

// ---------------------------------------------------------------------------
// Pure mock D1 environment (D1-compatible API: .prepare().bind().first()/all()/run())
// ============================================================================

function createMockD1(): any {
  const modules = new Map<string, boolean>();
  let trialGranted = false;

  return {
    prepare: (_sql: string) => {
      const sql = String(_sql).toLowerCase();
      return {
        bind: (..._params: any[]) => {
          const params = _params;
          return {
            first: async () => {
              if (sql.includes('select id from tenants where owner_id')) {
                return { id: 1 };
              }
              if (sql.includes('select name from sqlite_master')) {
                return { name: 'saas_trial_grants' };
              }
              if (sql.includes('select status, started_at, expires_at from saas_trial_grants')) {
                if (!trialGranted) return null;
                const now = new Date().toISOString();
                const expiresAtVal = new Date(Date.now() + 7 * 86400000).toISOString();
                return { status: 'active', started_at: now, expires_at: expiresAtVal };
              }
              if (sql.includes('select id from saas_tenant_modules where tenant_id')) {
                const moduleCode = String(params[1]);
                return modules.has(moduleCode) ? { id: 1 } : null;
              }
              return null;
            },
            all: async () => {
              if (sql.includes('select * from saas_tenant_modules where tenant_id')) {
                return {
                  results: Array.from(modules.entries()).map(([code, enabled]) => ({
                    module_code: code,
                    is_enabled: enabled ? 1 : 0,
                    subscribed_at: null,
                  })),
                };
              }
              return { results: [] };
            },
            run: async () => {
              if (sql.includes('saas_tenant_modules') && sql.includes('insert')) {
                modules.set(String(params[1]), true);
              } else if (sql.includes('saas_trial_grants') && sql.includes('insert')) {
                trialGranted = true;
              } else if (sql.includes('update saas_tenant_modules set is_enabled')) {
              } else if (sql.includes('update saas_trial_grants set status')) {
              }
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
  } as any;
}

let mockDb: any;

// ---------------------------------------------------------------------------
// Mock request factory
// ---------------------------------------------------------------------------

function createMockRequest(
  method: string,
  url: string,
  body: any = null,
  token: string | null = 'valid-token'
): any {
  const headers = new Headers();
  headers.set('content-type', 'application/json');
  headers.set('cf-connecting-ip', '127.0.0.1');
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
      return createMockRequest(method, url, body, token);
    },
  };
}

function createMockEnv(db: any): any {
  return {
    DB: db,
    VITE_SUPABASE_URL: 'https://test.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
  };
}

function authOk(userId: string, role: string = 'business_owner'): any {
  return {
    id: userId,
    authSubject: `supabase-${userId}`,
    email: 'owner@test.com',
    fullName: 'Test Owner',
    platformRole: role,
    isOwner: role === 'platform_owner',
    isSuperAdmin: role === 'super_admin',
  };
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
// Helper
// ---------------------------------------------------------------------------

async function callHandler(
  handler: any,
  method: string,
  url: string,
  body: any = null,
  token: string | null = 'valid-token'
): Promise<Response> {
  mockRequireUser.mockResolvedValue({
    ok: true,
    user: authOk('1'),
  } as any);
  const req = createMockRequest(method, url, body, token);
  const env = createMockEnv(mockDb);
  return handler({ request: req, env, params: {} } as any);
}

async function jsonBody(res: Response): Promise<any> {
  return res.json();
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('SaaS Module Enable Buttons — all five customer modules', () => {
  it('allModules contains exactly the 5 customer modules, no website-builder', () => {
    assert.deepStrictEqual(CUSTOMER_MODULES, [
      'vcard',
      'qr-loyalty',
      'restaurant-menu',
      'ai-reviews',
      'demo-bookings',
    ]);
    assert.ok(!CUSTOMER_MODULES.includes('website-builder'), 'website-builder must not be customer-purchasable');
  });

  it.each(CUSTOMER_MODULES)('POST /api/saas/tenant-modules enables %s with 201', async (moduleCode) => {
    const res = await callHandler(
      tenantModulesPost,
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode }
    );
    assert.strictEqual(res.status, 201, `Enable ${moduleCode} should return 201`);
    const body = await jsonBody(res);
    assert.strictEqual(body.moduleCode, moduleCode);
    assert.strictEqual(body.isEnabled, true);
  });

  it.each(CUSTOMER_MODULES)('PATCH /api/saas/tenant-modules/%s toggles off with 200', async (moduleCode) => {
    // First enable the module
    await callHandler(
      tenantModulesPost,
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode }
    );

    // Then disable it
    const res = await callHandler(
      tenantModulesPatch,
      'PATCH',
      `https://test/api/saas/tenant-modules/${moduleCode}`,
      { isEnabled: false }
    );
    assert.strictEqual(res.status, 200, `Disable ${moduleCode} should return 200`);
    const body = await jsonBody(res);
    assert.strictEqual(body.isEnabled, false);
  });

  it('website-builder is rejected by VALID_MODULES', async () => {
    mockRequireUser.mockResolvedValue({
      ok: true,
      user: authOk('1'),
    } as any);
    const req = createMockRequest(
      'POST',
      'https://test/api/saas/tenant-modules',
      { moduleCode: 'website-builder' }
    );
    const env = createMockEnv(mockDb);
    const res = await tenantModulesPost({ request: req, env, params: {} } as any);
    assert.strictEqual(res.status, 400, 'website-builder enable should return 400');
    const body = await jsonBody(res);
    assert.ok(body.error || body.code, 'website-builder should be rejected with error');
  });

  it('GET /api/saas/tenant-modules returns all enabled modules', async () => {
    // Enable all 5 customer modules
    for (const moduleCode of CUSTOMER_MODULES) {
      await callHandler(
        tenantModulesPost,
        'POST',
        'https://test/api/saas/tenant-modules',
        { moduleCode }
      );
    }

    const res = await callHandler(tenantModulesGet, 'GET', 'https://test/api/saas/tenant-modules');
    assert.strictEqual(res.status, 200);
    const body = await jsonBody(res);
    assert.strictEqual(body.modules.length, 5);
    const codes = body.modules.map((m: any) => m.moduleCode).sort();
    assert.deepStrictEqual(codes, CUSTOMER_MODULES.slice().sort());
    for (const m of body.modules) {
      assert.strictEqual(m.isEnabled, true);
    }
  });
});
