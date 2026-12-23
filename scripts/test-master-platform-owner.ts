// ============================================================================
// MASTER PLATFORM OWNER ACCOUNT & FULL ACCESS SECURITY REGRESSION TESTS
// Local mocks only. No network, no secrets, no remote database mutations.
// ============================================================================

import assert from 'node:assert/strict';

import {
  requireAdmin,
  requireOwner,
  requirePlatformStaff,
  requireUser,
  requireWebsiteAccess,
} from '../functions/api/_auth.ts';
import { requireTenantOwnerAccess } from '../functions/api/_tenantAccess.ts';
import { onRequestGet as adminOverviewGet } from '../functions/api/admin/overview.ts';
import { onRequestPatch as userRolePatch } from '../functions/api/admin/users/[id]/role.ts';
import { inspectD1RegistrationIdentity } from '../functions/api/auth/otp/verify.ts';
import { onRequestGet as meGet } from '../functions/api/me.ts';
import {
  onRequestGet as adminSubsGet,
  onRequestPost as adminSubsPost,
} from '../functions/api/saas/admin/subscriptions.ts';
import { getAllowedDashboardTabs, canAccessBusinessOwnerDashboard } from '../src/lib/dashboardAccess.ts';

const OWNER_UUID = '33d01166-324a-42ea-9744-077e26fe48d5';
const OWNER_EMAIL = 'vk66278@gmail.com';
const ADMIN_UUID = '552fe6da-1688-4e8e-aa07-13d9a6857966';
const ADMIN_EMAIL = 'kalyanibanavath6@gmail.com';

type Row = Record<string, any>;

class MockStatement {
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
  ownerRow: Row = {
    singleton_id: 1,
    user_id: OWNER_UUID,
    email: OWNER_EMAIL,
    full_name: 'Vijay kumar Banavath',
    status: 'active',
  };
  users: Row[] = [
    {
      id: OWNER_UUID,
      auth_provider: 'supabase',
      auth_subject: OWNER_UUID,
      email: OWNER_EMAIL,
      full_name: 'Vijay kumar Banavath',
      role: 'customer', // deliberate legacy drift to verify auto-heal
      status: 'active',
      created_at: '2026-11-17 17:27:21',
    },
    {
      id: ADMIN_UUID,
      auth_provider: 'supabase',
      auth_subject: ADMIN_UUID,
      email: ADMIN_EMAIL,
      full_name: 'Kalyani Banavath',
      role: 'admin',
      status: 'active',
      created_at: '2026-11-18 10:40:54',
    },
  ];
  publications: Row[] = [
    {
      rowid: 1,
      website_id: 'web-tenant-001',
      owner_id: 'customer-uid-999',
      public_slug: 'customer-store',
      business_name: 'Customer Store',
      website_json: '{}',
      status: 'published',
    },
  ];
  trialGrants: Row[] = [
    {
      id: 11,
      owner_user_id: 'customer-uid-999',
      tenant_id: 7,
      status: 'active',
      started_at: '2026-12-20 00:00:00',
      expires_at: '2026-12-27 00:00:00',
      consumed_at: '2026-12-20 00:00:00',
      source: 'self_service',
      created_at: '2026-12-20 00:00:00',
      updated_at: '2026-12-20 00:00:00',
    },
  ];
  moduleSubscriptions: Row[] = [];

  prepare(sql: string) {
    return new MockStatement(sql, this);
  }

  private norm(sql: string) {
    return sql.replace(/\s+/g, ' ').trim().toLowerCase();
  }

  select(sql: string, params: any[]): Row[] {
    const n = this.norm(sql);
    const p = params.map((v) => String(v ?? '').toLowerCase());

    if (n.includes('from platform_owner')) {
      return [this.ownerRow];
    }
    if (n.includes('from vv_users')) {
      if (n.includes('where id = ?') && params.length === 1) {
        return this.users.filter((u) => u.id === params[0]);
      }
      if (n.includes('where auth_subject = ?') || n.includes('lower(email) = lower(?)')) {
        return this.users.filter((u) =>
          p.some((val) => val && [u.id, u.auth_subject, u.email].some((c) => String(c || '').toLowerCase() === val))
        );
      }
      return [...this.users];
    }
    if (n.includes('from customer_website_publications')) {
      if (n.includes('where website_id = ?') || n.includes('where rowid = ?')) {
        return this.publications.filter((row) =>
          p.some((val) => val && [String(row.rowid), row.website_id, row.public_slug].some((c) => c.toLowerCase() === val))
        );
      }
      return [...this.publications];
    }
    if (n.includes('from saas_trial_grants')) {
      if (n.includes('where id=?')) return this.trialGrants.filter((t) => Number(t.id) === Number(params[0]));
      return [...this.trialGrants];
    }
    if (n.includes('from saas_module_subscriptions')) {
      return [...this.moduleSubscriptions];
    }
    if (n.includes('count(')) return [{ cnt: 0 }];
    return [];
  }

  mutate(sql: string, params: any[]) {
    const n = this.norm(sql);
    if (n.includes("update vv_users") && n.includes("role = 'admin'")) {
      const targetId = params[3];
      const u = this.users.find((x) => x.id === targetId);
      if (u) {
        u.role = 'admin';
        u.status = 'active';
      }
      return { success: true, meta: { changes: u ? 1 : 0, last_row_id: 0 } };
    }
    if (n.includes('update saas_trial_grants set status=?')) {
      const [status, id] = params;
      const g = this.trialGrants.find((t) => Number(t.id) === Number(id));
      if (g) g.status = status;
      return { success: true, meta: { changes: g ? 1 : 0, last_row_id: 0 } };
    }
    return { success: true, meta: { changes: 1, last_row_id: 0 } };
  }
}

const db = new MockD1();
const env: Record<string, any> = {
  DB: db,
  VITE_SUPABASE_URL: 'https://mock-supabase.local',
  VITE_SUPABASE_ANON_KEY: 'mock-anon-key',
};

const makeJwt = (payload: Record<string, any>) =>
  `mock.${Buffer.from(JSON.stringify(payload)).toString('base64')}.sig`;

const tokens = {
  owner: makeJwt({ sub: OWNER_UUID, email: OWNER_EMAIL, email_confirmed_at: '2026-11-17T00:00:00Z', role: 'customer', full_name: 'Vijay kumar Banavath' }),
  superAdmin: makeJwt({ sub: ADMIN_UUID, email: ADMIN_EMAIL, email_confirmed_at: '2026-11-18T00:00:00Z', role: 'super_admin', full_name: 'Kalyani Banavath' }),
  customer: makeJwt({ sub: 'cust-1', email: 'cust@example.com', email_confirmed_at: '2026-12-01T00:00:00Z', role: 'customer', full_name: 'Cust' }),
};

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = String(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  const h = init?.headers as Record<string, string> | Headers | undefined;
  const authz = h instanceof Headers ? h.get('Authorization') || '' : h?.Authorization || '';
  const match = authz.match(/^Bearer mock\.([A-Za-z0-9+/=]+)\.sig/);
  const payload = match ? JSON.parse(Buffer.from(match[1], 'base64').toString('utf8')) : {};
  if (url.includes('/auth/v1/user')) {
    return new Response(JSON.stringify({ id: payload.sub, email: payload.email, email_confirmed_at: payload.email_confirmed_at, user_metadata: { full_name: payload.full_name } }), { status: 200 });
  }
  if (url.includes('/rest/v1/profiles')) {
    return new Response(JSON.stringify([{ id: payload.sub, role: payload.role, full_name: payload.full_name }]), { status: 200 });
  }
  throw new Error(`Unexpected fetch: ${url}`);
};

const req = (url: string, token: string, method = 'GET', body?: unknown) =>
  new Request(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

let passed = 0;
const test = async (name: string, fn: () => Promise<void> | void) => {
  await fn();
  passed += 1;
  console.log(`PASS ${passed.toString().padStart(2, '0')} — ${name}`);
};

await test('Official Owner auto-heals accidental customer role in vv_users and unlocks full admin/tenant access', async () => {
  assert.equal(db.users[0].role, 'customer');
  const auth = await requireUser(req('https://vijay-visuals-site.pages.dev/api/me', tokens.owner), env as any);
  assert.equal(auth.ok, true);
  assert.equal(db.users[0].role, 'admin');
  if (auth.ok) {
    assert.equal(auth.user.isOwner, true);
    assert.equal(auth.user.platformRole, 'platform_owner');
    const siteAccess = await requireWebsiteAccess(env as any, auth.user, 'web-tenant-001');
    assert.equal(siteAccess.ok, true);
    if (siteAccess.ok) assert.equal(siteAccess.effectiveRole, 'platform_owner');

    const tenantAccess = await requireTenantOwnerAccess(env as any, auth.user, 'web-tenant-001');
    assert.equal(tenantAccess.ok, true);
    if (tenantAccess.ok) assert.equal(tenantAccess.effectiveRole, 'platform_owner');
  }

  const adminGate = await requireAdmin(req('https://vijay-visuals-site.pages.dev/api/admin/overview', tokens.owner), env as any);
  assert.equal(adminGate.ok, true);
  const staffGate = await requirePlatformStaff(req('https://vijay-visuals-site.pages.dev/api/admin/domains', tokens.owner), env as any);
  assert.equal(staffGate.ok, true);
  const ownerGate = await requireOwner(req('https://vijay-visuals-site.pages.dev/api/platform-owner/dashboard', tokens.owner), env as any);
  assert.equal(ownerGate.ok, true);

  const meRes = await meGet({ request: req('https://vijay-visuals-site.pages.dev/api/me', tokens.owner), env } as any);
  const meBody = (await meRes.json()) as any;
  assert.equal(meBody.isPlatformOwner, true);
  assert.equal(meBody.ownedTenants.length, 1);
  assert.equal(meBody.ownerWorkspaceTenantIds.length, 1);
  assert.equal(meBody.deliveryEligible, true);
});

await test('Super Admin cannot escalate to Platform Owner or modify Owner role; Owner cannot be claimed via OTP', async () => {
  const superAdminOwnerGate = await requireOwner(req('https://vijay-visuals-site.pages.dev/api/platform-owner/dashboard', tokens.superAdmin), env as any);
  assert.equal(superAdminOwnerGate.ok, false);
  assert.equal(superAdminOwnerGate.response?.status, 403);

  const roleChangeRes = await userRolePatch({
    request: req(`https://vijay-visuals-site.pages.dev/api/admin/users/${OWNER_UUID}/role`, tokens.superAdmin, 'PATCH', { role: 'customer' }),
    env,
    params: { id: OWNER_UUID },
  } as any);
  assert.equal(roleChangeRes.status, 403);

  const otpCheck = await inspectD1RegistrationIdentity(env as any, OWNER_EMAIL, OWNER_UUID);
  assert.equal(otpCheck.ok, false);
  if (!otpCheck.ok) assert.equal(otpCheck.status, 409);

  const overviewRes = await adminOverviewGet({ request: req('https://vijay-visuals-site.pages.dev/api/admin/overview', tokens.owner), env } as any);
  assert.equal(overviewRes.status, 200);
  const overview = (await overviewRes.json()) as any;
  const ownerEntry = overview.users.find((u: any) => u.id === OWNER_UUID);
  assert.equal(ownerEntry?.role, 'platform_owner');
  assert.equal(ownerEntry?.isProtectedOwner, true);
});

await test('SaaS Trial Administration lists trialGrants and enforces Owner-only mutations', async () => {
  const superAdminTrialDeny = await adminSubsGet({ request: req('https://vijay-visuals-site.pages.dev/api/saas/admin/subscriptions', tokens.superAdmin), env } as any);
  assert.equal(superAdminTrialDeny.status, 403);

  const ownerSubsRes = await adminSubsGet({ request: req('https://vijay-visuals-site.pages.dev/api/saas/admin/subscriptions', tokens.owner), env } as any);
  assert.equal(ownerSubsRes.status, 200);
  const ownerSubsBody = (await ownerSubsRes.json()) as any;
  assert.equal(ownerSubsBody.trialGrants.length, 1);

  const expireRes = await adminSubsPost({
    request: req('https://vijay-visuals-site.pages.dev/api/saas/admin/subscriptions', tokens.owner, 'POST', {
      id: 11,
      targetType: 'trial',
      status: 'expired',
      reason: 'owner_test',
    }),
    env,
  } as any);
  assert.equal(expireRes.status, 200);
  assert.equal(db.trialGrants[0].status, 'expired');
});

await test('Dashboard access helpers expose all admin tabs for platform_owner while locking BusinessOwnerDashboard exclusively to Owner', () => {
  assert.deepEqual(getAllowedDashboardTabs('platform_owner', 0, false), ['customer', 'owner', 'delivery', 'super_admin']);
  assert.equal(canAccessBusinessOwnerDashboard(true), true);
  assert.equal(canAccessBusinessOwnerDashboard(false), false);
});

globalThis.fetch = originalFetch;
console.log(`\nPASS — ${passed} Master Platform Owner checks.\n`);
