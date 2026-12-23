// ============================================================================
// PLATFORM OWNER FULL UNLOCK & ACCESS MANAGEMENT — REGRESSION TESTS
// Uses real in-memory SQLite + all D1 migrations (0001..0060) and real Pages
// Functions handlers. No network calls, no remote DB mutations, no secrets.
// ============================================================================

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  onRequestGet as accessMgmtGet,
  onRequestPost as accessMgmtPost,
  onRequestPatch as accessMgmtPatch,
} from '../functions/api/platform-owner/access-management.ts';
import {
  onRequestGet as specialCustomersGet,
  onRequestPost as specialCustomersPost,
  onRequestPatch as specialCustomersPatch,
} from '../functions/api/platform-owner/special-customers.ts';
import { onRequestGet as packageStatusGet } from '../functions/api/customer/package-status.ts';
import { onRequestPost as draftCreatePost } from '../functions/api/customer/website-draft/create.ts';
import { onRequestPost as publishSitePost } from '../functions/api/sites/publish.ts';
import {
  onRequestGet as tenantModulesGet,
  onRequestPost as tenantModulesPost,
} from '../functions/api/saas/tenant-modules.ts';
import { onRequestGet as saasSubscriptionsGet } from '../functions/api/saas/subscriptions.ts';
import { onRequestPost as saasTrialPost } from '../functions/api/saas/trial.ts';
import { checkTenantSubscriptionEntitlement } from '../functions/api/_tenantAccess.ts';
import { getSaasEntitlementStatus } from '../functions/api/_saasEntitlements.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(projectRoot, 'cloudflare', 'd1', 'migrations');

const OWNER_UUID = '33d01166-324a-42ea-9744-077e26fe48d5';
const OWNER_EMAIL = 'vk66278@gmail.com';
const ADMIN_UUID = '552fe6da-1688-4e8e-aa07-13d9a6857966';
const ADMIN_EMAIL = 'kalyanibanavath6@gmail.com';
const CUST_A_UUID = 'a1b2c3d4-1111-4111-8111-a1b2c3d4e5f6';
const CUST_A_EMAIL = 'customer.alpha@example.com';
const CUST_B_UUID = 'b2c3d4e5-2222-4222-8222-b2c3d4e5f6a7';
const CUST_B_EMAIL = 'customer.beta@example.com';

class SqliteD1Statement {
  private params: unknown[] = [];
  constructor(private sqlite: DatabaseSync, private sql: string) {}
  bind(...params: unknown[]) {
    this.params = params.map((v) => (v === undefined ? null : v));
    return this;
  }
  async first<T = Record<string, unknown>>(col?: string): Promise<T | null> {
    const stmt = this.sqlite.prepare(this.sql);
    const row = stmt.get(...(this.params as any[])) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (col) return (row[col] as T) ?? null;
    return row as T;
  }
  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> {
    const stmt = this.sqlite.prepare(this.sql);
    const rows = stmt.all(...(this.params as any[])) as T[];
    return { results: rows, success: true };
  }
  async run(): Promise<{ success: boolean; meta: { changes: number; last_row_id: number } }> {
    const stmt = this.sqlite.prepare(this.sql);
    const info = stmt.run(...(this.params as any[]));
    return {
      success: true,
      meta: {
        changes: Number(info.changes || 0),
        last_row_id: Number(info.lastInsertRowid || 0),
      },
    };
  }
}

class SqliteD1Wrapper {
  constructor(public sqlite: DatabaseSync) {}
  prepare(sql: string) {
    return new SqliteD1Statement(this.sqlite, sql);
  }
  async batch(statements: SqliteD1Statement[]) {
    const out = [];
    for (const s of statements) {
      out.push(await s.run());
    }
    return out;
  }
  async exec(sql: string) {
    this.sqlite.exec(sql);
  }
}

function buildFreshDatabase(): { sqlite: DatabaseSync; d1: any } {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    sqlite.exec(sql);
  }

  sqlite
    .prepare(
      `INSERT OR IGNORE INTO platform_owner (singleton_id, user_id, email, full_name, status)
       VALUES (1, ?, ?, 'Vijay kumar Banavath', 'active')`
    )
    .run(OWNER_UUID, OWNER_EMAIL);

  const insertUser = sqlite.prepare(
    `INSERT OR IGNORE INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status)
     VALUES (?, 'supabase', ?, ?, ?, ?, 'active')`
  );
  insertUser.run(OWNER_UUID, OWNER_UUID, OWNER_EMAIL, 'Vijay kumar Banavath', 'admin');
  insertUser.run(ADMIN_UUID, ADMIN_UUID, ADMIN_EMAIL, 'Super Admin', 'admin');
  insertUser.run(CUST_A_UUID, CUST_A_UUID, CUST_A_EMAIL, 'Alpha Studio', 'customer');
  insertUser.run(CUST_B_UUID, CUST_B_UUID, CUST_B_EMAIL, 'Beta Shop', 'customer');

  return { sqlite, d1: new SqliteD1Wrapper(sqlite) };
}

function makeFakeJwt(sub: string, email: string): string {
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(
    JSON.stringify({
      sub,
      email,
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  ).toString('base64url');
  return `${h}.${p}.sig`;
}

function authedRequest(
  urlPath: string,
  token: string,
  method = 'GET',
  body?: unknown
): Request {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request(`https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function runTests() {
  const originalFetch = globalThis.fetch;
  const usersByToken: Record<string, { id: string; email: string; role: string }> = {};
  const ownerToken = makeFakeJwt(OWNER_UUID, OWNER_EMAIL);
  const adminToken = makeFakeJwt(ADMIN_UUID, ADMIN_EMAIL);
  const custAToken = makeFakeJwt(CUST_A_UUID, CUST_A_EMAIL);

  usersByToken[ownerToken] = { id: OWNER_UUID, email: OWNER_EMAIL, role: 'authenticated' };
  usersByToken[adminToken] = { id: ADMIN_UUID, email: ADMIN_EMAIL, role: 'authenticated' };
  usersByToken[custAToken] = { id: CUST_A_UUID, email: CUST_A_EMAIL, role: 'authenticated' };

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/auth/v1/user')) {
      const authHeader =
        (init?.headers as Record<string, string> | undefined)?.Authorization ||
        (input instanceof Request ? input.headers.get('Authorization') : '') ||
        '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      const user = usersByToken[token];
      if (!user) {
        return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
      }
      return new Response(
        JSON.stringify({
          id: user.id,
          email: user.email,
          email_confirmed_at: '2026-11-01T00:00:00Z',
          user_metadata: { email_verified: true, full_name: user.email },
          app_metadata: { provider: 'email' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected outbound fetch in offline test: ${url}`);
  };

  try {
    const { sqlite, d1 } = buildFreshDatabase();
    const env: any = {
      DB: d1,
      SUPABASE_URL: 'https://nflqxcrgwxoqvqbveisq.supabase.co',
      SUPABASE_ANON_KEY: 'sb_publishable_BxyDJmuSmWNZaCFK1All7w_qqRN-LHW',
    };

    // 1. Platform Owner gets everything unlocked free without payment or trial usage
    const ownerEnt = await checkTenantSubscriptionEntitlement(env, 'web-owner-1', OWNER_UUID, false, true);
    assert.equal(ownerEnt.hasActiveSubscription, true);
    assert.equal(ownerEnt.canPublish, true);
    assert.equal(ownerEnt.planCode, 'custom-dev-enterprise');
    assert.equal(ownerEnt.maxWebsites, 1000);
    assert.equal(ownerEnt.pwaEnabled, true);
    assert.equal(ownerEnt.enterpriseAiEnabled, true);

    const pkgRes = await packageStatusGet({ request: authedRequest('/api/customer/package-status', ownerToken), env } as any);
    assert.equal(pkgRes.status, 200);
    const pkgJson = await pkgRes.json() as any;
    assert.equal(pkgJson.packageStatus, 'active');
    assert.equal(pkgJson.entitlementStatus, 'owner_free');
    assert.equal(pkgJson.amountInr, 0);
    assert.equal(pkgJson.isOwnerUnlimited, true);

    // Owner can create draft from full 49-template catalog + legacy + CineBharat
    for (const tplId of ['grocery-store', 'cinebharat-premium', 'tpl-restaurant']) {
      const draftRes = await draftCreatePost({
        request: authedRequest('/api/customer/website-draft/create', ownerToken, 'POST', {
          business_name: `Owner Studio ${tplId}`,
          template_id: tplId,
        }),
        env,
      } as any);
      assert.equal(draftRes.status, 201, `Draft create failed for ${tplId}`);
    }

    // Owner can publish multiple websites with zero payment rows
    const pub1 = await publishSitePost({
      request: authedRequest('/api/sites/publish', ownerToken, 'POST', {
        slug: 'owner-site-one',
        businessName: 'Owner Flagship Site',
        website: { templateId: 'grocery-store', planCode: 'business-website', planTier: 'website_only' },
      }),
      env,
    } as any);
    assert.equal(pub1.status, 200);
    assert.equal((await pub1.json() as any).success, true);

    // Owner SaaS full unlock + auto-provisioned tenant + zero trial consumption
    const ownerTrialRes = await saasTrialPost({
      request: authedRequest('/api/saas/trial', ownerToken, 'POST'),
      env,
    } as any);
    assert.equal(ownerTrialRes.status, 200);
    const ownerTrialJson = await ownerTrialRes.json() as any;
    assert.equal(ownerTrialJson.ownerFree, true);
    assert.equal(ownerTrialJson.trialGranted, false);
    const trialRowsForOwner = sqlite.prepare(`SELECT COUNT(*) AS cnt FROM saas_trial_grants WHERE owner_user_id = ?`).get(OWNER_UUID) as { cnt: number };
    assert.equal(trialRowsForOwner.cnt, 0);

    const ownerModPost = await tenantModulesPost({
      request: authedRequest('/api/saas/tenant-modules', ownerToken, 'POST', { moduleCode: 'vcard' }),
      env,
    } as any);
    assert.equal(ownerModPost.status, 201);
    const ownerModsGet = await tenantModulesGet({
      request: authedRequest('/api/saas/tenant-modules', ownerToken),
      env,
    } as any);
    assert.equal(ownerModsGet.status, 200);
    const ownerSubs = await saasSubscriptionsGet({
      request: authedRequest('/api/saas/subscriptions', ownerToken),
      env,
    } as any);
    assert.equal(ownerSubs.status, 200);
    const ownerSubsJson = await ownerSubs.json() as any;
    assert.equal(ownerSubsJson.entitlement.source, 'owner_free');
    assert.deepEqual(ownerSubsJson.entitlement.activeModuleCodes, [
      'vcard',
      'qr-loyalty',
      'restaurant-menu',
      'ai-reviews',
      'demo-bookings',
    ]);

    // 2. Non-Owner authorization denial (Super Admin + Customer)
    for (const token of [adminToken, custAToken]) {
      const denyGet = await accessMgmtGet({
        request: authedRequest('/api/platform-owner/access-management', token),
        env,
      } as any);
      assert.equal(denyGet.status, 403);
      const denyPost = await accessMgmtPost({
        request: authedRequest('/api/platform-owner/access-management', token, 'POST', {
          action: 'grant_access',
          customerId: CUST_A_UUID,
        }),
        env,
      } as any);
      assert.equal(denyPost.status, 403);
    }

    // Owner cannot self-grant or target an admin account
    const selfDeny = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'grant_access',
        customerId: OWNER_UUID,
        accessType: 'package',
        planCode: 'business-website',
        isLifetime: true,
      }),
      env,
    } as any);
    assert.equal(selfDeny.status, 403);

    // 3. Grant complimentary access + SQL NULL duplicate protection + zero fake payments
    const pkgGrant = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'grant_access',
        customerId: CUST_A_UUID,
        accessType: 'package',
        planCode: 'business-website',
        durationMonths: 6,
        reason: 'VIP Launch Partner',
      }),
      env,
    } as any);
    assert.equal(pkgGrant.status, 201);
    const pkgGrantJson = await pkgGrant.json() as any;
    assert.ok(pkgGrantJson.grantId > 0);
    assert.equal(pkgGrantJson.noPaymentRecord, true);

    // Duplicate package-only grant must return 409 (validates COALESCE(template_id, '') fix!)
    const dupPkgGrant = await specialCustomersPost({
      request: authedRequest('/api/platform-owner/special-customers', ownerToken, 'POST', {
        customerEmail: CUST_A_EMAIL,
        planCode: 'business-website',
        accessType: 'package',
        durationMonths: 6,
      }),
      env,
    } as any);
    assert.equal(dupPkgGrant.status, 409);

    // Customer site is now entitled through the complimentary grant
    const custEntActive = await checkTenantSubscriptionEntitlement(env, pkgGrantJson.websiteId, CUST_A_UUID, false, false);
    assert.equal(custEntActive.canPublish, true);

    // Extend, then revoke, and verify access is immediately revoked
    const extendRes = await accessMgmtPatch({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'PATCH', {
        action: 'grant_action',
        grantId: pkgGrantJson.grantId,
        operation: 'extend',
        additionalMonths: 3,
      }),
      env,
    } as any);
    assert.equal(extendRes.status, 200);

    const revokeRes = await accessMgmtPatch({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'PATCH', {
        action: 'grant_action',
        grantId: pkgGrantJson.grantId,
        operation: 'revoke',
        reason: 'End of trial review',
      }),
      env,
    } as any);
    assert.equal(revokeRes.status, 200);

    const custEntRevoked = await checkTenantSubscriptionEntitlement(env, pkgGrantJson.websiteId, CUST_A_UUID, false, false);
    assert.equal(custEntRevoked.canPublish, false);

    // Restoring a revoked time-limited grant via /api/platform-owner/special-customers/:id must succeed and re-enable access
    const restoreTimeLimitedRes = await specialCustomersPatch({
      request: authedRequest(`/api/platform-owner/special-customers/${pkgGrantJson.grantId}`, ownerToken, 'PATCH', {
        action: 'restore',
        durationMonths: 6,
        reason: 'QA restore time-limited grant',
      }),
      params: { id: String(pkgGrantJson.grantId) },
      env,
    } as any);
    assert.equal(restoreTimeLimitedRes.status, 200);
    const restoreTimeLimitedJson = await restoreTimeLimitedRes.json() as any;
    assert.equal(restoreTimeLimitedJson.ok, true);
    assert.equal(restoreTimeLimitedJson.restored, true);
    assert.equal(restoreTimeLimitedJson.status, 'active');

    const custEntRestored = await checkTenantSubscriptionEntitlement(env, pkgGrantJson.websiteId, CUST_A_UUID, false, false);
    assert.equal(custEntRestored.canPublish, true);

    const reRevokeRes = await specialCustomersPatch({
      request: authedRequest(`/api/platform-owner/special-customers/${pkgGrantJson.grantId}`, ownerToken, 'PATCH', {
        action: 'revoke',
        reason: 'Cleanup after restore regression test',
      }),
      params: { id: String(pkgGrantJson.grantId) },
      env,
    } as any);
    assert.equal(reRevokeRes.status, 200);
    const custEntReRevoked = await checkTenantSubscriptionEntitlement(env, pkgGrantJson.websiteId, CUST_A_UUID, false, false);
    assert.equal(custEntReRevoked.canPublish, false);

    // Expired limited-duration grant must also stop unlocking access
    const pastGrant = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'grant_access',
        customerId: CUST_A_UUID,
        websiteId: pkgGrantJson.websiteId,
        accessType: 'template',
        templateId: 'grocery-store',
        durationMonths: 1,
      }),
      env,
    } as any);
    assert.equal(pastGrant.status, 201);
    const pastGrantJson = await pastGrant.json() as any;
    sqlite.prepare(`UPDATE special_customer_grants SET expiry_date = '2020-01-01' WHERE id = ?`).run(pastGrantJson.grantId);
    const expiredEnt = await checkTenantSubscriptionEntitlement(env, pkgGrantJson.websiteId, CUST_A_UUID, false, false);
    assert.equal(expiredEnt.canPublish, false);
    await specialCustomersGet({ request: authedRequest('/api/platform-owner/special-customers', ownerToken), env } as any);
    const syncedGrant = sqlite.prepare(`SELECT status FROM special_customer_grants WHERE id = ?`).get(pastGrantJson.grantId) as { status: string };
    assert.equal(syncedGrant.status, 'expired');

    // 4. Hosting assignment & external provider honesty & auto-renew consent rules
    const freeHosting = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'assign_hosting',
        customerId: CUST_A_UUID,
        websiteId: pkgGrantJson.websiteId,
        hostingPlanCode: 'host-cf-edge-shared',
        grantMode: 'free',
        notes: 'Included free hosting',
      }),
      env,
    } as any);
    assert.equal(freeHosting.status, 201);
    const freeHostingJson = await freeHosting.json() as any;
    assert.equal(freeHostingJson.status, 'active');
    assert.equal(freeHostingJson.providerConfirmed, true);

    const badAutoRenew = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'assign_hosting',
        customerId: CUST_A_UUID,
        hostingPlanCode: 'host-cf-edge-shared',
        grantMode: 'free',
        autoRenewConsent: true,
      }),
      env,
    } as any);
    assert.equal(badAutoRenew.status, 400);

    // Inactive external reseller plan reports unavailable and never claims active provisioning
    const externalHostingInactive = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'assign_hosting',
        customerId: CUST_A_UUID,
        hostingPlanCode: 'host-rc-linux-starter',
        grantMode: 'manual',
      }),
      env,
    } as any);
    assert.equal(externalHostingInactive.status, 201);
    const extInactiveJson = await externalHostingInactive.json() as any;
    assert.equal(extInactiveJson.status, 'unavailable');
    assert.equal(extInactiveJson.providerConfirmed, false);

    // Active external reseller plan without credentials in manual mode records configured (not active)
    sqlite.prepare(`UPDATE hosting_plans_catalog SET is_active = 1 WHERE plan_code = 'host-rc-linux-starter'`).run();
    const externalHostingConfigured = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'assign_hosting',
        customerId: CUST_A_UUID,
        hostingPlanCode: 'host-rc-linux-starter',
        grantMode: 'manual',
      }),
      env,
    } as any);
    assert.equal(externalHostingConfigured.status, 201);
    const extConfJson = await externalHostingConfigured.json() as any;
    assert.equal(extConfJson.status, 'configured');
    assert.equal(extConfJson.providerConfirmed, false);

    // 5. Domain assignment & cross-tenant duplicate guard & honest pending_dns state
    const domRes = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'assign_domain',
        customerId: CUST_A_UUID,
        websiteId: pkgGrantJson.websiteId,
        domainName: 'alphacompany.in',
        registrarName: 'GoDaddy',
      }),
      env,
    } as any);
    assert.equal(domRes.status, 201);
    const domJson = await domRes.json() as any;
    assert.equal(domJson.status, 'pending_dns');
    assert.equal(domJson.dnsVerificationStatus, 'pending');
    assert.equal(domJson.sslStatus, 'pending');

    const dupDomRes = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'assign_domain',
        customerId: CUST_B_UUID,
        domainName: 'alphacompany.in',
      }),
      env,
    } as any);
    assert.equal(dupDomRes.status, 409);

    // 6. SaaS modules toggle, trial extend/revoke, and backup snapshot
    const modToggle = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'toggle_saas_module',
        customerId: CUST_A_UUID,
        moduleCode: 'qr-loyalty',
        isEnabled: true,
      }),
      env,
    } as any);
    assert.equal(modToggle.status, 200);

    const custTrialExt = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'manage_trial',
        customerId: CUST_A_UUID,
        trialAction: 'extend',
        extendDays: 14,
      }),
      env,
    } as any);
    assert.equal(custTrialExt.status, 200);

    const backupRes = await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'record_backup_snapshot',
        customerId: CUST_A_UUID,
        websiteId: pkgGrantJson.websiteId,
      }),
      env,
    } as any);
    assert.equal(backupRes.status, 201);

    // 7. Billing separation & audit logging verification
    const fakePaymentCount = sqlite.prepare(`SELECT COUNT(*) AS cnt FROM platform_payments`).get() as { cnt: number };
    assert.equal(fakePaymentCount.cnt, 0, 'Complimentary grants and Owner unlock must create ZERO platform_payments');

    const detailGet = await accessMgmtGet({
      request: authedRequest(`/api/platform-owner/access-management?customerId=${CUST_A_UUID}`, ownerToken),
      env,
    } as any);
    assert.equal(detailGet.status, 200);
    const detailJson = await detailGet.json() as any;
    assert.equal(detailJson.selectedCustomer.profile.email, CUST_A_EMAIL);
    assert.equal(detailJson.selectedCustomer.billingSeparation.complimentaryPaymentRowsCreated, 0);
    assert.ok(detailJson.selectedCustomer.domains.length === 1);
    assert.ok(detailJson.selectedCustomer.hostingGrants.length === 3);
    assert.ok(detailJson.selectedCustomer.backups.length === 1);
    assert.ok(detailJson.selectedCustomer.auditLogs.length >= 5);

    // Verify customer entitlement helper denies non-owner non-entitled user once trial revoked
    await accessMgmtPost({
      request: authedRequest('/api/platform-owner/access-management', ownerToken, 'POST', {
        action: 'manage_trial',
        customerId: CUST_A_UUID,
        trialAction: 'revoke',
      }),
      env,
    } as any);
    // Paid-only module (demo-bookings) must be denied once trial is revoked, while FREE core modules stay 'free'
    const custFreeEnt = await getSaasEntitlementStatus(
      env,
      CUST_A_UUID,
      detailJson.selectedCustomer.saas.tenant.id,
      'qr-loyalty',
      false
    );
    assert.equal(custFreeEnt.ok, true);
    assert.equal(custFreeEnt.source, 'free');

    const custSaasEnt = await getSaasEntitlementStatus(
      env,
      CUST_A_UUID,
      detailJson.selectedCustomer.saas.tenant.id,
      'demo-bookings',
      false
    );
    assert.equal(custSaasEnt.ok, false);

    console.log('PASS: All Platform Owner full unlock, billing separation, domain/hosting, SaaS & access management tests succeeded.');
  } finally {
    globalThis.fetch = originalFetch;
  }
}

runTests().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
