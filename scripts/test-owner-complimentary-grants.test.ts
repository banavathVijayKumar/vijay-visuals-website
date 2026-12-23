import { describe, it, assert, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTenantSubscriptionEntitlement } from '../functions/api/_tenantAccess';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(projectRoot, 'cloudflare', 'd1', 'migrations');

let db: DatabaseSync;

function wrapDb(sqlite: DatabaseSync) {
  return {
    prepare(sql: string) {
      const stmt = sqlite.prepare(sql);
      let bound: any[] = [];
      const api: any = {
        bind(...args: any[]) { bound = args; return api; },
        async first() { return stmt.get(...bound) ?? null; },
        async all() { return { results: stmt.all(...bound) }; },
        async run() { const r = stmt.run(...bound); return { meta: { changes: Number((r as any).changes || 0) } }; },
      };
      return api;
    },
  } as any;
}
const env = () => ({ DB: wrapDb(db) } as any);

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`CREATE TABLE IF NOT EXISTS tenants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`);
  for (const m of fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(migrationsDir, m), 'utf-8'));
  }
  db.exec(`INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status)
    VALUES ('cust-1','supabase','owner-uid-1','sweetyrathod0707@gmail.com','Snehitha','customer','active')`);
  db.exec(`INSERT INTO customer_website_publications (website_id, owner_id, public_slug, business_name, website_json, status)
    VALUES ('web_03e6e8030eb5cdf38bf7','owner-uid-1','sweetys-kithan','SWEETY''S KITHAN','{}','unpublished')`);
});

afterEach(() => { db.close(); });

describe('Owner complimentary website grants (server-enforced)', () => {
  it('allows publish only for active non-expired owner_comp grant for same owner+website', async () => {
    db.exec(`INSERT INTO tenant_lifetime_entitlements (id, website_id, owner_id, plan_code, entitlement_type, status, source, source_reference, payment_reference)
      VALUES (9001,'web_03e6e8030eb5cdf38bf7','owner-uid-1','starter-website','owner_comp','active','owner_special_customer','special_customer','owner_special_customer')`);
    db.exec(`INSERT INTO special_customer_grants (id, entitlement_id, customer_user_id, customer_email, granted_by_owner_id, granted_by_owner_email, plan_code, template_id, access_type, duration_months, is_lifetime, expiry_date, status, reason)
      VALUES (7001,9001,'owner-uid-1','sweetyrathod0707@gmail.com','owner-id','vk66278@gmail.com','starter-website',NULL,'package',NULL,1,NULL,'active','complimentary')`);

    const ent = await checkTenantSubscriptionEntitlement(env(), 'web_03e6e8030eb5cdf38bf7', 'owner-uid-1', false);
    assert.equal(ent.canPublish, true);
    assert.equal(ent.planCode, 'starter-website');

    const otherOwner = await checkTenantSubscriptionEntitlement(env(), 'web_03e6e8030eb5cdf38bf7', 'other-owner', false);
    assert.equal(otherOwner.canPublish, false);
  });

  it('denies publish when grant is revoked', async () => {
    db.exec(`INSERT INTO tenant_lifetime_entitlements (id, website_id, owner_id, plan_code, entitlement_type, status, source, source_reference, payment_reference)
      VALUES (9002,'web_03e6e8030eb5cdf38bf7','owner-uid-1','starter-website','owner_comp','active','owner_special_customer','special_customer','owner_special_customer')`);
    db.exec(`INSERT INTO special_customer_grants (id, entitlement_id, customer_user_id, customer_email, granted_by_owner_id, granted_by_owner_email, plan_code, template_id, access_type, duration_months, is_lifetime, expiry_date, status, reason)
      VALUES (7002,9002,'owner-uid-1','sweetyrathod0707@gmail.com','owner-id','vk66278@gmail.com','starter-website',NULL,'package',12,0,'2099-12-31','revoked','revoked')`);

    const ent = await checkTenantSubscriptionEntitlement(env(), 'web_03e6e8030eb5cdf38bf7', 'owner-uid-1', false);
    assert.equal(ent.canPublish, false);
  });

  it('denies publish and marks expired grant when expiry passed (no fake payment records)', async () => {
    db.exec(`INSERT INTO tenant_lifetime_entitlements (id, website_id, owner_id, plan_code, entitlement_type, status, source, source_reference, payment_reference)
      VALUES (9003,'web_03e6e8030eb5cdf38bf7','owner-uid-1','starter-website','owner_comp','active','owner_special_customer','special_customer','owner_special_customer')`);
    db.exec(`INSERT INTO special_customer_grants (id, entitlement_id, customer_user_id, customer_email, granted_by_owner_id, granted_by_owner_email, plan_code, template_id, access_type, duration_months, is_lifetime, expiry_date, status, reason)
      VALUES (7003,9003,'owner-uid-1','sweetyrathod0707@gmail.com','owner-id','vk66278@gmail.com','starter-website',NULL,'package',1,0,'2000-01-01','active','expired')`);

    const ent = await checkTenantSubscriptionEntitlement(env(), 'web_03e6e8030eb5cdf38bf7', 'owner-uid-1', false);
    assert.equal(ent.canPublish, false);

    const grant = db.prepare(`SELECT status FROM special_customer_grants WHERE id=7003`).get() as any;
    const le = db.prepare(`SELECT status FROM tenant_lifetime_entitlements WHERE id=9003`).get() as any;
    const pub = db.prepare(`SELECT status FROM customer_website_publications WHERE website_id='web_03e6e8030eb5cdf38bf7'`).get() as any;
    assert.equal(grant.status, 'expired');
    assert.equal(le.status, 'revoked');
    assert.equal(pub.status, 'unpublished');

    const payments = db.prepare(`SELECT COUNT(*) as c FROM platform_payments`).get() as any;
    const subs = db.prepare(`SELECT COUNT(*) as c FROM tenant_subscriptions`).get() as any;
    assert.equal(payments.c, 0);
    assert.equal(subs.c, 0);
  });
});
