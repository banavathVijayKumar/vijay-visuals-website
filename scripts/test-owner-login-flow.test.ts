// ============================================================================
// VIJAY VISUALS — PLATFORM OWNER LOGIN FLOW REGRESSIONS
// Covers the Owner sign-in path end-to-end at unit level:
//   classifyAuthError (invalid credentials → safe message)
//   isAuthorizedPlatformOwnerRow (singleton D1 row identity)
//   mapSupabaseRoleToPlatformRole (raw profile string never grants Owner)
//   requireUser (Server-side Owner recognition/denial via D1 singleton)
//   requireOwner (Owner-only guard rejects non-owners)
//   /api/me (maps verified Owner to platform_owner role)
//   canAccessBusinessOwnerDashboard (client-side role gating)
// Pure unit tests — no network, no OTP, no password, no remote database,
// no Production resource, and no secret is read or written by this test.
// ============================================================================

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { classifyAuthError } from '../src/lib/authError';
import {
  isAuthorizedPlatformOwnerRow,
  PLATFORM_OWNER_EMAIL,
  type PlatformOwnerRow,
} from '../functions/api/_ownerRole';
import {
  mapSupabaseRoleToPlatformRole,
  requireUser,
  requireOwner,
  type PlatformRole,
} from '../functions/api/_auth';
import { onRequestGet as meGet } from '../functions/api/me';
import {
  canAccessBusinessOwnerDashboard,
  getAllowedDashboardTabs,
} from '../src/lib/dashboardAccess';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

type Row = Record<string, any>;

const ownerRow: PlatformOwnerRow = {
  singleton_id: 1,
  user_id: 'owner-sub-1',
  email: PLATFORM_OWNER_EMAIL,
  full_name: 'Vijay Kumar',
  status: 'active',
};

class MockD1Statement {
  private params: any[] = [];
  constructor(private sql: string, private db: MockD1) {}
  bind(...params: any[]) {
    this.params = params;
    return this;
  }
  async first<T = Row>(): Promise<T | null> {
    return (this.db.select(this.sql, this.params)[0] as T) ?? null;
  }
  async all<T = Row>(): Promise<{ results: T[]; success: boolean }> {
    return { results: this.db.select(this.sql, this.params) as T[], success: true };
  }
  async run(): Promise<{ success: boolean; meta: { changes: number; last_row_id: number } }> {
    return this.db.mutate(this.sql, this.params);
  }
}

class MockD1 {
  ownerRow: PlatformOwnerRow | null = null;
  users: Row[] = [];
  publications: Row[] = [];
  memberships: Row[] = [];

  prepare(sql: string) {
    return new MockD1Statement(sql, this);
  }

  private norm(sql: string) {
    return sql.replace(/\s+/g, ' ').trim().toLowerCase();
  }

  select(sql: string, params: any[]): Row[] {
    const n = this.norm(sql);
    if (n.includes('from platform_owner')) {
      return this.ownerRow ? [{ ...this.ownerRow }] : [];
    }
    if (n.includes('from vv_users')) {
      const p = params.map((value) => String(value ?? '').toLowerCase());
      return this.users.filter((u) =>
        p.some(
          (value) =>
            value &&
            [u.id, u.auth_subject, u.email].some(
              (candidate) => String(candidate ?? '').toLowerCase() === value
            )
        )
      );
    }
    if (n.includes('from customer_website_publications')) {
      const p = params.map((value) => String(value ?? '').toLowerCase());
      return this.publications.filter((row) =>
        p.some(
          (value) =>
            value &&
            [String(row.rowid), row.website_id, row.owner_id, row.public_slug].some(
              (candidate) => String(candidate ?? '').toLowerCase() === value
            )
        )
      );
    }
    if (n.includes('from tenant_memberships')) {
      const p = params.map((value) => String(value ?? '').toLowerCase());
      return this.memberships.filter((m) =>
        p.some(
          (value) =>
            value &&
            [m.user_id, m.email, m.website_id].some(
              (candidate) => String(candidate ?? '').toLowerCase() === value
            )
        )
      );
    }
    return [];
  }

  mutate(sql: string, params: any[]): { success: boolean; meta: { changes: number; last_row_id: number } } {
    return { success: true, meta: { changes: 1, last_row_id: 0 } };
  }
}

const db = new MockD1();
const env: Record<string, any> = {
  DB: db,
  RAZORPAY_KEY_ID: 'rzp_test_localmockonly000000',
  VITE_SUPABASE_URL: 'https://mock-project.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'mock-anon-key',
  CF_PAGES_BRANCH: 'main',
};

function makeJwt(payload: Record<string, any>) {
  return `mock.${Buffer.from(JSON.stringify(payload)).toString('base64')}.sig`;
}

function decodeMockJwt(token: string): Record<string, any> | null {
  const match = token.match(/^mock\.([A-Za-z0-9+/=]+)\.sig$/);
  if (!match) return null;
  try {
    return JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

const tokens: Record<string, string> = {
  ownerCandidate: makeJwt({
    sub: 'owner-sub-1',
    email: PLATFORM_OWNER_EMAIL,
    email_confirmed_at: '2026-11-28T00:00:00Z',
    role: 'customer',
    full_name: 'Vijay Kumar',
  }),
  fakeOwnerProfile: makeJwt({
    sub: 'attacker-sub-1',
    email: 'attacker@example.com',
    email_confirmed_at: '2026-11-28T00:00:00Z',
    role: 'platform_owner',
  }),
  customer: makeJwt({
    sub: 'customer-sub-1',
    email: 'customer@example.com',
    email_confirmed_at: '2026-11-28T00:00:00Z',
    role: 'customer',
  }),
  expired: makeJwt({ sub: 'expired-sub', email: 'expired@example.com' }),
};

const supabaseUsers: Record<string, { id: string; email: string; email_confirmed_at: string | null; user_metadata: { full_name: string } }> = {
  'owner-sub-1': {
    id: 'owner-sub-1',
    email: PLATFORM_OWNER_EMAIL,
    email_confirmed_at: '2026-11-28T00:00:00Z',
    user_metadata: { full_name: 'Vijay Kumar' },
  },
  'customer-sub-1': {
    id: 'customer-sub-1',
    email: 'customer@example.com',
    email_confirmed_at: '2026-11-28T00:00:00Z',
    user_metadata: { full_name: 'Test Customer' },
  },
  'attacker-sub-1': {
    id: 'attacker-sub-1',
    email: 'attacker@example.com',
    email_confirmed_at: '2026-11-28T00:00:00Z',
    user_metadata: { full_name: 'Attacker' },
  },
  'expired-sub': {
    id: 'expired-sub',
    email: 'expired@example.com',
    email_confirmed_at: '2026-11-28T00:00:00Z',
    user_metadata: { full_name: 'Expired' },
  },
};

const originalFetch = globalThis.fetch;

beforeEach(() => {
  db.ownerRow = null;
  db.users = [];
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
});

function mockSupabase() {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(typeof input === 'string' ? input : (input as URL).href);
    const headers = init?.headers as Record<string, string> | Headers | undefined;
    const auth =
      headers instanceof Headers
        ? headers.get('Authorization') || ''
        : (headers?.Authorization || headers?.authorization || '');
    const m = auth.match(/^Bearer\s+(\S+)$/);
    const payload = m ? decodeMockJwt(m[1]) : null;

    if (url.includes('/auth/v1/user')) {
      if (!payload?.sub) {
        return new Response(JSON.stringify({ error: 'Invalid token' }), { status: 401 });
      }
      if (payload.sub === 'expired-sub') {
        return new Response(JSON.stringify({ error: 'Invalid token' }), { status: 401 });
      }
      const user = supabaseUsers[payload.sub] || supabaseUsers['customer-sub-1'];
      return new Response(
        JSON.stringify({
          id: user.id,
          email: user.email,
          email_confirmed_at: user.email_confirmed_at,
          user_metadata: user.user_metadata,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('/rest/v1/profiles')) {
      if (!payload?.sub) {
        return new Response(JSON.stringify({ error: 'Invalid token' }), { status: 401 });
      }
      const user = supabaseUsers[payload.sub] || supabaseUsers['customer-sub-1'];
      return new Response(
        JSON.stringify([{ id: user.id, role: 'customer', full_name: user.user_metadata.full_name }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected request: ${url}`);
  }) as any;
}

const ctx = (request: Request) =>
  ({ request, env, params: {}, next: async () => new Response() }) as any;
const req = (url: string, token: string, method = 'GET', body?: unknown) =>
  new Request(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const jsonOf = async (res: Response) => (await res.json()) as Row;

// ---------------------------------------------------------------------------
// classifyAuthError — invalid credentials
// ---------------------------------------------------------------------------

describe('classifyAuthError — invalid credentials (Owner login failure surface)', () => {
  it('maps invalid_credentials code to "Incorrect email or password."', () => {
    const r = classifyAuthError({ message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 });
    expect(r.message).toBe('Incorrect email or password.');
    expect(r.log).toBe('invalid_credentials');
  });

  it('maps message-based invalid credentials to "Incorrect email or password."', () => {
    const r = classifyAuthError({ message: 'Invalid credentials', status: 400 });
    expect(r.message).toBe('Incorrect email or password.');
  });

  it('maps nested Supabase error shape to "Incorrect email or password."', () => {
    const r = classifyAuthError({
      error: { message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 },
    });
    expect(r.message).toBe('Incorrect email or password.');
    expect(r.log).toBe('invalid_credentials');
  });

  it('maps status 400 fallback with no matching message/code to "Incorrect email or password."', () => {
    const r = classifyAuthError({ message: 'Something went wrong', status: 400 });
    expect(r.message).toBe('Incorrect email or password.');
  });

  it('never leaks the raw Supabase error or email to the user', () => {
    const r = classifyAuthError({ message: 'Invalid login credentials for user attacker@example.com', code: 'invalid_credentials', status: 400 });
    expect(r.message).toBe('Incorrect email or password.');
    expect(r.message).not.toContain('attacker@example.com');
    expect(r.message).not.toContain('Invalid login credentials');
  });
});

// ---------------------------------------------------------------------------
// isAuthorizedPlatformOwnerRow — singleton D1 row identity
// ---------------------------------------------------------------------------

describe('isAuthorizedPlatformOwnerRow', () => {
  it('accepts the exact active singleton row with matching subject and email', () => {
    expect(isAuthorizedPlatformOwnerRow(ownerRow, 'owner-sub-1', PLATFORM_OWNER_EMAIL)).toBe(true);
    expect(isAuthorizedPlatformOwnerRow(ownerRow, 'owner-sub-1', PLATFORM_OWNER_EMAIL.toUpperCase())).toBe(true);
  });

  it('rejects wrong singleton_id', () => {
    expect(isAuthorizedPlatformOwnerRow({ ...ownerRow, singleton_id: 2 }, 'owner-sub-1', PLATFORM_OWNER_EMAIL)).toBe(false);
  });

  it('rejects suspended status', () => {
    expect(isAuthorizedPlatformOwnerRow({ ...ownerRow, status: 'suspended' }, 'owner-sub-1', PLATFORM_OWNER_EMAIL)).toBe(false);
  });

  it('rejects mismatched auth subject (Supabase sub UUID)', () => {
    expect(isAuthorizedPlatformOwnerRow(ownerRow, 'different-sub', PLATFORM_OWNER_EMAIL)).toBe(false);
  });

  it('rejects mismatched email', () => {
    expect(isAuthorizedPlatformOwnerRow(ownerRow, 'owner-sub-1', 'attacker@example.com')).toBe(false);
  });

  it('rejects null/undefined row', () => {
    expect(isAuthorizedPlatformOwnerRow(null, 'owner-sub-1', PLATFORM_OWNER_EMAIL)).toBe(false);
    expect(isAuthorizedPlatformOwnerRow(undefined, 'owner-sub-1', PLATFORM_OWNER_EMAIL)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// mapSupabaseRoleToPlatformRole — raw profile string never grants Owner
// ---------------------------------------------------------------------------

describe('mapSupabaseRoleToPlatformRole', () => {
  it('maps raw "platform_owner" profile to end_customer (never Owner from profile)', () => {
    expect(mapSupabaseRoleToPlatformRole('platform_owner')).toBe('end_customer');
  });
  it('maps admin to super_admin', () => {
    expect(mapSupabaseRoleToPlatformRole('admin')).toBe('super_admin');
  });
  it('maps customer to end_customer', () => {
    expect(mapSupabaseRoleToPlatformRole('customer')).toBe('end_customer');
  });
  it('maps unknown role to end_customer', () => {
    expect(mapSupabaseRoleToPlatformRole('')).toBe('end_customer');
  });
});

// ---------------------------------------------------------------------------
// requireUser — server-side Owner recognition/denial via D1 singleton
// ---------------------------------------------------------------------------

describe('requireUser — Owner flow', () => {
  beforeEach(() => {
    mockSupabase();
  });

  it('recognizes verified Owner: platform_role platform_owner, isOwner true, supabaseRole customer', async () => {
    db.ownerRow = ownerRow;
    const auth = await requireUser(req('https://preview.local/api/me', tokens.ownerCandidate), env as any);
    expect(auth.ok).toBe(true);
    if (auth.ok) {
      expect(auth.user.platformRole).toBe('platform_owner');
      expect(auth.user.isOwner).toBe(true);
      expect(auth.user.isSuperAdmin).toBe(false);
      expect(auth.user.supabaseRole).toBe('customer');
      expect(auth.user.email).toBe(PLATFORM_OWNER_EMAIL.toLowerCase());
    }
  });

  it('denies Owner when D1 singleton row is missing (falls back to end_customer)', async () => {
    db.ownerRow = null;
    const auth = await requireUser(req('https://preview.local/api/me', tokens.ownerCandidate), env as any);
    expect(auth.ok).toBe(true);
    if (auth.ok) {
      expect(auth.user.platformRole).toBe('end_customer');
      expect(auth.user.isOwner).toBe(false);
    }
  });

  it('denies Owner when D1 row email does not match PLATFORM_OWNER_EMAIL', async () => {
    db.ownerRow = { ...ownerRow, email: 'attacker@example.com' };
    const auth = await requireUser(req('https://preview.local/api/me', tokens.ownerCandidate), env as any);
    expect(auth.ok).toBe(true);
    if (auth.ok) {
      expect(auth.user.isOwner).toBe(false);
      expect(auth.user.platformRole).toBe('end_customer');
    }
  });

  it('denies Owner when D1 row user_id does not match Supabase sub', async () => {
    db.ownerRow = { ...ownerRow, user_id: 'attacker-sub-1' };
    const auth = await requireUser(req('https://preview.local/api/me', tokens.ownerCandidate), env as any);
    expect(auth.ok).toBe(true);
    if (auth.ok) {
      expect(auth.user.isOwner).toBe(false);
    }
  });

  it('rejects invalid/expired session token with 401', async () => {
    const auth = await requireUser(req('https://preview.local/api/me', tokens.expired), env as any);
    expect(auth.ok).toBe(false);
    expect(auth.response?.status).toBe(401);
  });

  it('rejects missing token with 401', async () => {
    const auth = await requireUser(new Request('https://preview.local/api/me'), env as any);
    expect(auth.ok).toBe(false);
    expect(auth.response?.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// requireOwner — Owner-only guard
// ---------------------------------------------------------------------------

describe('requireOwner', () => {
  beforeEach(() => {
    mockSupabase();
  });

  it('grants verified Owner access to Owner-only route', async () => {
    db.ownerRow = ownerRow;
    const auth = await requireOwner(req('https://preview.local/api/platform-owner/dashboard', tokens.ownerCandidate), env as any);
    expect(auth.ok).toBe(true);
    if (auth.ok) expect(auth.user.isOwner).toBe(true);
  });

  it('denies non-owner customer with 403', async () => {
    db.ownerRow = ownerRow;
    const auth = await requireOwner(req('https://preview.local/api/platform-owner/dashboard', tokens.customer), env as any);
    expect(auth.ok).toBe(false);
    expect(auth.response?.status).toBe(403);
  });

  it('denies fake Owner profile string (Supabase role alone never escalates)', async () => {
    db.ownerRow = null;
    const auth = await requireOwner(req('https://preview.local/api/platform-owner/dashboard', tokens.fakeOwnerProfile), env as any);
    expect(auth.ok).toBe(false);
    expect(auth.response?.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// /api/me — Owner role mapping
// ---------------------------------------------------------------------------

describe('/api/me — Owner role mapping', () => {
  beforeEach(() => {
    mockSupabase();
  });

  it('returns platform_owner role and isPlatformOwner true for verified Owner', async () => {
    db.ownerRow = ownerRow;
    const body = await jsonOf(await meGet(ctx(req('https://preview.local/api/me', tokens.ownerCandidate))));
    expect(body.user.role).toBe('platform_owner');
    expect(body.user.isPlatformOwner).toBe(true);
    expect(body.isPlatformOwner).toBe(true);
    expect(body.user.supabaseRole).toBe('customer');
  });

  it('returns customer role and isPlatformOwner false when D1 row is missing', async () => {
    db.ownerRow = null;
    const body = await jsonOf(await meGet(ctx(req('https://preview.local/api/me', tokens.ownerCandidate))));
    expect(body.user.role).toBe('customer');
    expect(body.user.isPlatformOwner).toBe(false);
    expect(body.isPlatformOwner).toBe(false);
  });

  it('keeps customer as customer with no Owner grant', async () => {
    db.ownerRow = ownerRow;
    const body = await jsonOf(await meGet(ctx(req('https://preview.local/api/me', tokens.customer))));
    expect(body.user.role).toBe('customer');
    expect(body.user.isPlatformOwner).toBe(false);
    expect(body.isPlatformOwner).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// canAccessBusinessOwnerDashboard — client-side role gating
// ---------------------------------------------------------------------------

describe('canAccessBusinessOwnerDashboard', () => {
  it('denies when isPlatformOwner is false', () => {
    expect(canAccessBusinessOwnerDashboard(false)).toBe(false);
  });
  it('grants when isPlatformOwner is true', () => {
    expect(canAccessBusinessOwnerDashboard(true)).toBe(true);
  });
});

describe('getAllowedDashboardTabs', () => {
  it('exposes owner tab only for business_owner role with tenants', () => {
    expect(getAllowedDashboardTabs('business_owner', 1, false)).toEqual(['customer', 'owner']);
  });
  it('does not expose owner tab for business_staff', () => {
    expect(getAllowedDashboardTabs('business_staff', 0, false)).toEqual(['customer']);
  });
  it('does not expose owner tab for end_customer', () => {
    expect(getAllowedDashboardTabs('end_customer', 0, false)).toEqual(['customer']);
  });
});

// ---------------------------------------------------------------------------
// requireTenantOwnerAccess — server-side tenant isolation
// ---------------------------------------------------------------------------

describe('requireTenantOwnerAccess — tenant isolation', () => {
  const tenantRow = {
    rowid: 1,
    website_id: 'site-sri-lakshmi',
    owner_id: 'owner-sub-1',
    public_slug: 'sri-lakshmi-silks',
    business_name: 'Sri Lakshmi Silks & Boutique',
    website_json: '{}',
    status: 'published',
  };

  const staffToken = makeJwt({
    sub: 'staff-sub-1',
    email: 'staff@example.com',
    email_confirmed_at: '2026-11-28T00:00:00Z',
    role: 'business_staff',
  });

  const customerToken = makeJwt({
    sub: 'customer-sub-1',
    email: 'customer@example.com',
    email_confirmed_at: '2026-11-28T00:00:00Z',
    role: 'customer',
  });

  const superAdminToken = makeJwt({
    sub: 'admin-sub-1',
    email: 'kalyanibanavath6@gmail.com',
    email_confirmed_at: '2026-11-28T00:00:00Z',
    role: 'super_admin',
  });

  const originalSelect = db.select.bind(db);

  beforeEach(() => {
    mockSupabase();
    db.ownerRow = ownerRow;
    db.publications = [tenantRow];
    db.memberships = [];
    db.select = originalSelect;
    db.users = [
      { id: 'owner-sub-1', auth_subject: 'owner-sub-1', email: PLATFORM_OWNER_EMAIL, role: 'customer', status: 'active' },
      { id: 'staff-sub-1', auth_subject: 'staff-sub-1', email: 'staff@example.com', role: 'business_staff', status: 'active' },
      { id: 'customer-sub-1', auth_subject: 'customer-sub-1', email: 'customer@example.com', role: 'customer', status: 'active' },
      { id: 'admin-sub-1', auth_subject: 'admin-sub-1', email: 'kalyanibanavath6@gmail.com', role: 'admin', status: 'active' },
    ];
  });

  it('grants Platform Owner direct owner access to their owned tenant', async () => {
    const { requireTenantOwnerAccess } = await import('../functions/api/_tenantAccess');
    const access = await requireTenantOwnerAccess(
      env as any,
      { id: 'owner-sub-1', authSubject: 'owner-sub-1', email: PLATFORM_OWNER_EMAIL, isSuperAdmin: false, isPlatformStaff: false, isOwner: true, platformRole: 'platform_owner', supabaseRole: 'customer', fullName: 'Vijay Kumar', status: 'active' } as any,
      'site-sri-lakshmi',
      ['business_owner', 'business_manager']
    );
    expect(access.ok).toBe(true);
    if (access.ok) {
      expect(access.row.business_name).toBe('Sri Lakshmi Silks & Boutique');
      expect(access.effectiveRole).toBe('platform_owner');
    }
  });

  it('grants Platform Owner cross-tenant administrative access while keeping customer accounts isolated', async () => {
    const { requireTenantOwnerAccess } = await import('../functions/api/_tenantAccess');
    const otherTenant = { ...tenantRow, website_id: 'site-other', owner_id: 'other-owner-id', public_slug: 'other-shop' };
    db.select = (sql: string, params: any[]) => {
      const n = sql.toLowerCase();
      if (n.includes('from customer_website_publications')) {
        return [otherTenant];
      }
      return [];
    };
    const ownerAccess = await requireTenantOwnerAccess(
      env as any,
      { id: 'owner-sub-1', authSubject: 'owner-sub-1', email: PLATFORM_OWNER_EMAIL, isSuperAdmin: false, isPlatformStaff: false, isOwner: true, platformRole: 'platform_owner', supabaseRole: 'customer', fullName: 'Vijay Kumar', status: 'active' } as any,
      'site-other',
      ['business_owner', 'business_manager']
    );
    expect(ownerAccess.ok).toBe(true);
  });

  it('grants Super Admin access to any tenant', async () => {
    const { requireTenantOwnerAccess } = await import('../functions/api/_tenantAccess');
    const access = await requireTenantOwnerAccess(
      env as any,
      { id: 'admin-sub-1', authSubject: 'admin-sub-1', email: 'kalyanibanavath6@gmail.com', isSuperAdmin: true, isPlatformStaff: false, isOwner: false, platformRole: 'super_admin', supabaseRole: 'super_admin', fullName: 'Kalyani Banavath', status: 'active' } as any,
      'site-sri-lakshmi',
      ['business_owner', 'business_manager']
    );
    expect(access.ok).toBe(true);
    if (access.ok) expect(access.effectiveRole).toBe('super_admin');
  });

  it('denies customer access to a tenant they do not own', async () => {
    const { requireTenantOwnerAccess } = await import('../functions/api/_tenantAccess');
    const access = await requireTenantOwnerAccess(
      env as any,
      { id: 'customer-sub-1', authSubject: 'customer-sub-1', email: 'customer@example.com', isSuperAdmin: false, isPlatformStaff: false, isOwner: false, platformRole: 'end_customer', supabaseRole: 'customer', fullName: 'Test Customer', status: 'active' } as any,
      'site-sri-lakshmi',
      ['business_owner', 'business_manager']
    );
    expect(access.ok).toBe(false);
    expect(access.response?.status).toBe(403);
  });

  it('denies access to a non-existent tenant', async () => {
    const { requireTenantOwnerAccess } = await import('../functions/api/_tenantAccess');
    const access = await requireTenantOwnerAccess(
      env as any,
      { id: 'owner-sub-1', authSubject: 'owner-sub-1', email: PLATFORM_OWNER_EMAIL, isSuperAdmin: false, isPlatformStaff: false, isOwner: true, platformRole: 'platform_owner', supabaseRole: 'customer', fullName: 'Vijay Kumar', status: 'active' } as any,
      'site-nonexistent',
      ['business_owner', 'business_manager']
    );
    expect(access.ok).toBe(false);
    expect(access.response?.status).toBe(404);
  });

  it('grants staff membership access to an assigned tenant', async () => {
    const { requireTenantOwnerAccess } = await import('../functions/api/_tenantAccess');
    db.select = (sql: string, params: any[]) => {
      const n = sql.toLowerCase();
      if (n.includes('from customer_website_publications')) return [tenantRow];
      if (n.includes('from tenant_memberships')) return [{ role: 'business_staff', status: 'active' }];
      return [];
    };
    const access = await requireTenantOwnerAccess(
      env as any,
      { id: 'staff-sub-1', authSubject: 'staff-sub-1', email: 'staff@example.com', isSuperAdmin: false, isPlatformStaff: false, isOwner: false, platformRole: 'business_staff', supabaseRole: 'business_staff', fullName: 'Staff User', status: 'active' } as any,
      'site-sri-lakshmi',
      ['business_owner', 'business_manager', 'business_staff']
    );
    expect(access.ok).toBe(true);
    if (access.ok) expect(access.effectiveRole).toBe('business_staff');
  });
});
