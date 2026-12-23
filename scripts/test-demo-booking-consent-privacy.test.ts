import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const mockRequireUser = vi.hoisted(() => vi.fn());
vi.mock('../functions/api/_auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../functions/api/_auth')>();
  return { ...actual, requireUser: mockRequireUser };
});

import { onRequestPost as demoBookingsPost } from '../functions/api/saas/demo-bookings';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.join(__dirname, '..', 'cloudflare', 'd1', 'migrations');

class MockD1PreparedStatement {
  constructor(private db: DatabaseSync, private sql: string, private params: any[] = []) {}
  bind(...values: any[]) { return new MockD1PreparedStatement(this.db, this.sql, values); }
  async first<T = any>(): Promise<T | null> { return (this.db.prepare(this.sql).get(...this.params) as T) ?? null; }
  async run() { const r = this.db.prepare(this.sql).run(...this.params); return { success: true, meta: { changes: Number(r.changes ?? 0) } }; }
  async all<T = any>() { return { success: true, results: this.db.prepare(this.sql).all(...this.params) as T[] }; }
}
class MockD1Database { constructor(private db: DatabaseSync) {} prepare(sql: string) { return new MockD1PreparedStatement(this.db, sql); } }

function createTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = OFF;');
  const migration = fs.readFileSync(path.join(MIGRATIONS_DIR, '0054_saas_product_modules.sql'), 'utf8');
  for (const stmt of migration.split(';').map((s) => s.trim()).filter((s) => /saas_demo_bookings/i.test(s))) db.exec(stmt);
  // use vv_audit_log because writeAuditLog writes there
  db.exec(`CREATE TABLE IF NOT EXISTS vv_audit_log (id TEXT PRIMARY KEY, actor_user_id TEXT, action TEXT, entity_type TEXT, entity_id TEXT, metadata_json TEXT, created_at TEXT DEFAULT (datetime('now')))`);
  db.exec(`CREATE TABLE IF NOT EXISTS api_rate_limits (rate_key TEXT NOT NULL, window_start INTEGER NOT NULL, hit_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (rate_key, window_start))`);
  return db;
}

function makeRequest(body: unknown): Request {
  return new Request('https://test.local/api/saas/demo-bookings', { method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' }, body: JSON.stringify(body) });
}

const validBody = (overrides: Record<string, unknown> = {}) => ({
  fullName: 'Test User',
  phoneNumber: '9999999999',
  emailAddress: 'test@example.invalid',
  currentProfession: 'Owner',
  startingBudget: '5000',
  productInterests: ['vcard'],
  preferredDate: '2026-12-20',
  preferredTime: '10:00',
  consentGiven: true,
  idempotencyKey: 'demo_privacy_key_123456',
  ...overrides,
});

describe('Demo booking consent evidence + audit PII hardening', () => {
  let db: DatabaseSync; let env: any;
  beforeEach(() => { db = createTestDb(); env = { DB: new MockD1Database(db) }; mockRequireUser.mockReset(); });

  it('rejects missing consent and stores no booking/audit row', async () => {
    const res = await demoBookingsPost({ request: makeRequest(validBody({ consentGiven: false })), env } as any);
    expect(res.status).toBe(400);
    const count = (db.prepare('SELECT COUNT(*) as c FROM saas_demo_bookings').get() as any).c;
    expect(Number(count)).toBe(0);
    const audits = (db.prepare('SELECT COUNT(*) as c FROM vv_audit_log').get() as any).c;
    expect(Number(audits)).toBe(0);
  });

  it('records authoritative consent timestamp (UTC) + stable policy version; ignores client timestamp', async () => {
    const before = Date.now();
    const res = await demoBookingsPost({ request: makeRequest(validBody({ consentCapturedAtUtc: '2000-01-01T00:00:00Z', consentPolicyVersion: 'evil' })), env } as any);
    const after = Date.now();
    expect(res.status).toBe(201);
    const row = db.prepare('SELECT metadata_json FROM vv_audit_log WHERE action = ?').get('saas_demo_booking_created') as any;
    expect(row).toBeTruthy();
    const meta = JSON.parse(row.metadata_json);
    expect(meta.consentGiven).toBe(true);
    expect(meta.consentPolicyVersion).toBe('demo-booking-consent-v1');
    expect(typeof meta.consentCapturedAtUtc).toBe('string');
    const ts = Date.parse(meta.consentCapturedAtUtc);
    expect(Number.isNaN(ts)).toBe(false);
    expect(ts).toBeGreaterThanOrEqual(before - 1000);
    expect(ts).toBeLessThanOrEqual(after + 1000);
    expect(meta.consentCapturedAtUtc).not.toBe('2000-01-01T00:00:00Z');
    expect(meta.consentPolicyVersion).not.toBe('evil');
  });

  it('does not store customer email/phone/name in new audit metadata', async () => {
    const res = await demoBookingsPost({ request: makeRequest(validBody()), env } as any);
    expect(res.status).toBe(201);
    const row = db.prepare('SELECT metadata_json, entity_id FROM vv_audit_log WHERE action = ?').get('saas_demo_booking_created') as any;
    const meta = JSON.parse(row.metadata_json);
    expect(meta.email).toBeUndefined();
    expect(meta.phone).toBeUndefined();
    expect(meta.phoneNumber).toBeUndefined();
    expect(meta.fullName).toBeUndefined();
    // also ensure raw PII values not present anywhere in metadata
    const metaStr = row.metadata_json.toLowerCase();
    expect(metaStr).not.toContain('test@example.invalid');
    expect(metaStr).not.toContain('9999999999');
    expect(metaStr).not.toContain('test user');
    // operational context retained
    expect(meta.productInterests).toEqual(['vcard']);
    expect(meta.preferredDate).toBe('2026-12-20');
    expect(meta.preferredTime).toBe('10:00');
    expect(meta.idempotencyKeyProvided).toBe(true);
  });

  it('duplicate/idempotent replay does not create a second booking and does not leak PII in response', async () => {
    const first = await demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: 'demo_privacy_dup_123456' })), env } as any);
    expect(first.status).toBe(201);
    const second = await demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: 'demo_privacy_dup_123456' })), env } as any);
    expect(second.status).toBe(200);
    const body = await second.json() as any;
    expect(body.duplicate).toBe(true);
    expect(JSON.stringify(body).toLowerCase()).not.toContain('test@example.invalid');
    expect(JSON.stringify(body).toLowerCase()).not.toContain('9999999999');
    const count = (db.prepare('SELECT COUNT(*) as c FROM saas_demo_bookings').get() as any).c;
    expect(Number(count)).toBe(1);
  });
});
