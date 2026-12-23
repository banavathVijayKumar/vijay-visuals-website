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
  db.exec(`CREATE TABLE IF NOT EXISTS vv_audit_log (id TEXT PRIMARY KEY, actor_user_id TEXT, action TEXT, entity_type TEXT, entity_id TEXT, metadata_json TEXT, created_at TEXT DEFAULT (datetime('now')))`);
  db.exec(`CREATE TABLE IF NOT EXISTS api_rate_limits (rate_key TEXT NOT NULL, window_start INTEGER NOT NULL, hit_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (rate_key, window_start))`);
  return db;
}

function makeRequest(body: unknown): Request {
  return new Request('https://test.local/api/saas/demo-bookings', { method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' }, body: JSON.stringify(body) });
}

const validBody = (overrides: Record<string, unknown> = {}) => ({
  fullName: 'Privacy User',
  phoneNumber: '9999999999',
  emailAddress: 'privacy@example.invalid',
  currentProfession: 'Owner',
  startingBudget: '5000',
  productInterests: ['vcard'],
  preferredDate: '2026-12-20',
  preferredTime: '10:00',
  consentGiven: true,
  idempotencyKey: 'demo_privacy_key_123456',
  ...overrides,
});

describe('Demo booking privacy - error responses', () => {
  let db: DatabaseSync; let env: any;
  beforeEach(() => { db = createTestDb(); env = { DB: new MockD1Database(db) }; mockRequireUser.mockReset(); });

  it('validation/error responses do not echo customer PII', async () => {
    const res = await demoBookingsPost({ request: makeRequest(validBody({ emailAddress: 'leak-check@example.invalid', phoneNumber: '9876543210', preferredDate: '2026-02-30' })), env } as any);
    expect(res.status).toBe(400);
    const text = (await res.text()).toLowerCase();
    expect(text).not.toContain('leak-check@example.invalid');
    expect(text).not.toContain('9876543210');
    expect(text).not.toContain('privacy user');
  });

  it('rate-limit unavailable response does not expose PII', async () => {
    // remove rate limit table to force RATE_LIMIT_UNAVAILABLE
    db.exec('DROP TABLE api_rate_limits');
    const res = await demoBookingsPost({ request: makeRequest(validBody({ emailAddress: 'ratelimit@example.invalid', phoneNumber: '9123456789' })), env } as any);
    expect(res.status).toBe(503);
    const text = (await res.text()).toLowerCase();
    expect(text).not.toContain('ratelimit@example.invalid');
    expect(text).not.toContain('9123456789');
    expect(text).not.toContain('privacy user');
  });
});
