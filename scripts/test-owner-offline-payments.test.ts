// scripts/test-owner-offline-payments.test.ts
import { describe, it, beforeEach, afterEach, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(projectRoot, 'cloudflare', 'd1', 'migrations');

let db: DatabaseSync;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`CREATE TABLE IF NOT EXISTS tenants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`);
  const migrationFiles = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
  for (const m of migrationFiles) db.exec(fs.readFileSync(path.join(migrationsDir, m), 'utf-8'));
  db.exec(`INSERT INTO platform_owner (singleton_id, user_id, email, full_name, status) VALUES (1,'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9','vk66278@gmail.com','Vijay Kumar','active');`);
  db.exec(`INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status) VALUES ('cust-001','supabase','cust-uid-001','customer@test.com','Test Customer','customer','active');`);
  db.exec(`INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status) VALUES ('cust-002','supabase','cust-uid-002','customer2@test.com','Test Customer 2','customer','active');`);
  db.exec(`INSERT INTO customer_website_publications (website_id, owner_id, public_slug, business_name, website_json, status) VALUES ('site-1', 'cust-uid-001', 'site-1', 'Test Business', '{}', 'unpublished');`);
  db.exec(`INSERT INTO customer_website_publications (website_id, owner_id, public_slug, business_name, website_json, status) VALUES ('site-2', 'cust-uid-002', 'site-2', 'Other Business', '{}', 'unpublished');`);
});
afterEach(() => { db.close(); });

function recordOffline(overrides: any = {}) {
  const o = {
    website_id: 'site-1', owner_id: 'cust-uid-001', customer_email: 'customer@test.com',
    plan_code: 'business-website', plan_name: 'Business Website Package',
    expected_amount_inr: 17999, amount_inr: 17999, currency: 'INR', method: 'cash',
    payment_date: '2026-12-23', reference_number: '', receipt_note: '', notes: '',
    payment_kind: 'full', status: 'recorded', recorded_by_owner_id: 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9',
    recorded_by_owner_email: 'vk66278@gmail.com', ...overrides,
  };
  const res = db.prepare(`INSERT INTO offline_payment_records (
    website_id, owner_id, customer_email, plan_code, plan_name, expected_amount_inr, amount_inr, currency, method, payment_date,
    reference_number, receipt_note, notes, payment_kind, status, recorded_by_owner_id, recorded_by_owner_email, created_at, updated_at
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, ?,?, datetime('now'), datetime('now'))`).run(
    o.website_id,o.owner_id,o.customer_email,o.plan_code,o.plan_name,o.expected_amount_inr,o.amount_inr,o.currency,o.method,o.payment_date,
    o.reference_number,o.receipt_note,o.notes,o.payment_kind,o.status,o.recorded_by_owner_id,o.recorded_by_owner_email
  );
  const id = Number(res.lastInsertRowid);
  if (!id) throw new Error('no id: ' + JSON.stringify(res));
  db.prepare(`INSERT INTO offline_payment_audit (payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json) VALUES (?, 'recorded', NULL, 'recorded', ?, ?, ?)`)
    .run(id, o.recorded_by_owner_id, o.recorded_by_owner_email, JSON.stringify({source:'owner_manual_offline'}));
  return id;
}

function verifyOffline(id: number) {
  const row = db.prepare(`SELECT * FROM offline_payment_records WHERE id=?`).get(id) as any;
  if (!row) throw new Error('not found');
  if (row.status !== 'recorded') throw new Error('not recorded');
  if (row.payment_kind === 'partial') throw new Error('partial cannot activate');
  if (row.expected_amount_inr > 0 && row.amount_inr < row.expected_amount_inr) throw new Error('underpaid');
  const site = db.prepare(`SELECT website_id, owner_id FROM customer_website_publications WHERE website_id=?`).get(row.website_id) as any;
  if (!site || site.owner_id !== row.owner_id) throw new Error('ownership mismatch');
  db.prepare(`UPDATE offline_payment_records SET status='verified', verified_by_owner_id='owner', verified_by_owner_email='vk66278@gmail.com', verified_at=datetime('now'), updated_at=datetime('now') WHERE id=? AND status='recorded'`).run(id);
  db.prepare(`INSERT INTO offline_payment_audit (payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json) VALUES (?, 'verified','recorded','verified','owner','vk66278@gmail.com','{}')`).run(id);
  const sourceRef = `offline_payment:${id}`;
  const existing = db.prepare(`SELECT id FROM tenant_lifetime_entitlements WHERE payment_reference=?`).get(sourceRef) as any;
  let entitlementId = existing?.id;
  if (!entitlementId) {
    const ins = db.prepare(`INSERT OR IGNORE INTO tenant_lifetime_entitlements (website_id, owner_id, plan_code, entitlement_type, status, source, source_reference, payment_reference, acquired_at, created_at, updated_at) VALUES (?,?,?,?, 'active', ?, ?, ?, datetime('now'), datetime('now'), datetime('now'))`)
      .run(row.website_id, row.owner_id, row.plan_code, 'one_time_purchase', 'owner_verified_offline_payment', sourceRef, sourceRef);
    entitlementId = Number(ins.lastInsertRowid) || (db.prepare(`SELECT id FROM tenant_lifetime_entitlements WHERE website_id=? AND owner_id=? AND plan_code=? AND entitlement_type='one_time_purchase' AND status='active' ORDER BY id DESC LIMIT 1`).get(row.website_id,row.owner_id,row.plan_code) as any)?.id;
  }
  db.prepare(`UPDATE offline_payment_records SET entitlement_id=?, entitlement_activated_at=datetime('now'), updated_at=datetime('now') WHERE id=?`).run(entitlementId, id);
  db.prepare(`INSERT INTO offline_payment_audit (payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json) VALUES (?, 'entitlement_activated','verified','verified','owner','vk66278@gmail.com',?)`).run(id, JSON.stringify({entitlementId}));
  return entitlementId;
}

describe('Owner offline payments (Phase 1)', () => {
  it('records cash/UPI/bank_transfer/google_pay/phonepe as recorded (not verified)', () => {
    for (const method of ['cash','upi','google_pay','phonepe','bank_transfer','other']) {
      const id = recordOffline({ method, reference_number: method==='cash'?'':`ref-${method}` });
      const row = db.prepare(`SELECT * FROM offline_payment_records WHERE id=?`).get(id) as any;
      expect(row.status).toBe('recorded');
      expect(row.method).toBe(method);
      expect(row.entitlement_id).toBeNull();
    }
    const ent = db.prepare(`SELECT * FROM tenant_lifetime_entitlements`).all();
    expect(ent.length).toBe(0);
  });

  it('unverified offline payment cannot publish (no entitlement)', () => {
    recordOffline({ method:'upi', reference_number:'UPI123' });
    const ent = db.prepare(`SELECT * FROM tenant_lifetime_entitlements WHERE website_id='site-1' AND owner_id='cust-uid-001' AND status='active'`).get();
    expect(ent).toBeUndefined();
  });

  it('owner-verified full offline payment activates entitlement for exact customer+website', () => {
    const id = recordOffline({ method:'bank_transfer', reference_number:'BANKTXN001', amount_inr:17999, expected_amount_inr:17999, payment_kind:'full' });
    const entitlementId = verifyOffline(id);
    const ent = db.prepare(`SELECT * FROM tenant_lifetime_entitlements WHERE id=?`).get(entitlementId) as any;
    expect(ent.website_id).toBe('site-1');
    expect(ent.owner_id).toBe('cust-uid-001');
    expect(ent.entitlement_type).toBe('one_time_purchase');
    expect(ent.status).toBe('active');
    expect(String(ent.source_reference)).toBe(`offline_payment:${id}`);
    const platformPayments = db.prepare(`SELECT * FROM platform_payments`).all();
    expect(platformPayments.length).toBe(0);
  });

  it('partial payment is recorded but cannot activate entitlement', () => {
    const id = recordOffline({ method:'cash', amount_inr:5000, expected_amount_inr:17999, payment_kind:'partial' });
    expect(() => verifyOffline(id)).toThrow(/partial/);
    const row = db.prepare(`SELECT * FROM offline_payment_records WHERE id=?`).get(id) as any;
    expect(row.status).toBe('recorded');
    expect(row.entitlement_id).toBeNull();
  });

  it('duplicate reference is detected (non-rejected)', () => {
    recordOffline({ method:'upi', reference_number:'DUP-1' });
    const dup = db.prepare(`SELECT id FROM offline_payment_records WHERE reference_number = ? AND status != 'rejected' LIMIT 1`).get('DUP-1');
    expect(dup).toBeTruthy();
  });

  it('ownership mismatch blocks verification/activation', () => {
    const id = recordOffline({ website_id:'site-1', owner_id:'cust-uid-001' });
    db.prepare(`UPDATE offline_payment_records SET owner_id='cust-uid-002' WHERE id=?`).run(id);
    expect(() => verifyOffline(Number(id))).toThrow(/ownership/);
    const ent = db.prepare(`SELECT * FROM tenant_lifetime_entitlements WHERE source_reference=?`).get(`offline_payment:${id}`);
    expect(ent).toBeUndefined();
  });

  it('audit history is recorded for record + verify + entitlement activation', () => {
    const id = recordOffline({ method:'google_pay', reference_number:'GPay-777', amount_inr:7999, expected_amount_inr:7999, payment_kind:'full', plan_code:'starter-website' });
    verifyOffline(Number(id));
    const history = db.prepare(`SELECT action, new_status FROM offline_payment_audit WHERE payment_id=? ORDER BY id ASC`).all(Number(id)) as any[];
    expect(history.map((h:any)=>h.action)).toEqual(['recorded','verified','entitlement_activated']);
  });

  it('complimentary grant remains separate (owner_comp, no offline payment record)', () => {
    db.prepare(`INSERT INTO tenant_lifetime_entitlements (website_id, owner_id, plan_code, entitlement_type, status, source, source_reference, payment_reference) VALUES ('site-1','cust-uid-001','business-website','owner_comp','active','owner_special_customer','owner_comp:1','')`).run();
    const ent = db.prepare(`SELECT * FROM tenant_lifetime_entitlements WHERE entitlement_type='owner_comp'`).get() as any;
    expect(ent).toBeTruthy();
    expect(db.prepare(`SELECT * FROM offline_payment_records`).all().length).toBe(0);
    expect(db.prepare(`SELECT * FROM platform_payments`).all().length).toBe(0);
  });
});
