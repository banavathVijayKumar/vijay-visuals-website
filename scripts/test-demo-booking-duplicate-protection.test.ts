import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// Mock _auth BEFORE importing handler (handler imports requireUser; POST path doesn't use it, but keep isolated)
const mockRequireUser = vi.hoisted(() => vi.fn());
vi.mock('../functions/api/_auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../functions/api/_auth')>();
  return { ...actual, requireUser: mockRequireUser };
});

import { onRequestPost as demoBookingsPost, __demoBookingValidation } from '../functions/api/saas/demo-bookings';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.join(__dirname, '..', 'cloudflare', 'd1', 'migrations');

class MockD1PreparedStatement {
  constructor(private db: DatabaseSync, private sql: string, private params: any[] = []) {}
  bind(...values: any[]) { return new MockD1PreparedStatement(this.db, this.sql, values); }
  async first<T = any>(): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    return (stmt.get(...this.params) as T) ?? null;
  }
  async run() {
    const stmt = this.db.prepare(this.sql);
    const result = stmt.run(...this.params);
    return { success: true, meta: { changes: Number(result.changes ?? 0) } };
  }
  async all<T = any>() {
    const stmt = this.db.prepare(this.sql);
    return { success: true, results: stmt.all(...this.params) as T[] };
  }
}
class MockD1Database {
  constructor(private db: DatabaseSync) {}
  prepare(sql: string) { return new MockD1PreparedStatement(this.db, sql); }
}

function createTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = OFF;');
  const migration = fs.readFileSync(path.join(MIGRATIONS_DIR, '0054_saas_product_modules.sql'), 'utf8');
  // Run only the statements needed for demo bookings table/indexes.
  const statements = migration
    .split(';')
    .map((s) => s.trim())
    .filter((s) => /saas_demo_bookings/i.test(s));
  for (const stmt of statements) db.exec(stmt);
  // audit_logs table used by writeAuditLog
  db.exec(`CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id TEXT, actor_role TEXT, action TEXT, target_type TEXT, target_id TEXT,
    details TEXT, ip_address TEXT, created_at TEXT DEFAULT (datetime('now'))
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY, type TEXT, payload TEXT, status TEXT, created_at TEXT
  )`);
  // Rate-limit table required by checkRateLimit() (fail-closed when missing).
  db.exec(`CREATE TABLE IF NOT EXISTS api_rate_limits (
    rate_key TEXT NOT NULL,
    window_start INTEGER NOT NULL,
    hit_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (rate_key, window_start)
  )`);
  return db;
}

function makeRequest(body: unknown): Request {
  return new Request('https://test.local/api/saas/demo-bookings', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
    body: JSON.stringify(body),
  });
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
  idempotencyKey: 'demo_test_key_123456',
  ...overrides,
});

describe('Demo booking duplicate protection (application-level)', () => {
  let db: DatabaseSync;
  let env: any;

  beforeAll(() => {
    // sanity: validation export exists
    expect(__demoBookingValidation.validateIdempotencyKey).toBeTypeOf('function');
  });

  beforeEach(() => {
    db = createTestDb();
    env = { DB: new MockD1Database(db) };
  });

  it('rejects invalid idempotency key format/length', async () => {
    const res = await demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: 'short' })), env } as any);
    expect(res.status).toBe(400);
    const body = await res.json() as any;
    expect(body.code).toBe('INVALID_IDEMPOTENCY_KEY');
    const count = (db.prepare('SELECT COUNT(*) as c FROM saas_demo_bookings').get() as any).c;
    expect(Number(count)).toBe(0);
  });

  it('same key submitted twice creates only one booking and returns safe duplicate response', async () => {
    const key = 'demo_same_key_1234567890';
    const first = await demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: key })), env } as any);
    expect(first.status).toBe(201);
    const firstBody = await first.json() as any;
    expect(firstBody.bookingId).toBeTruthy();
    expect(firstBody.message).toMatch(/recorded/i);

    const second = await demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: key })), env } as any);
    expect(second.status).toBe(200);
    const secondBody = await second.json() as any;
    expect(secondBody.duplicate).toBe(true);
    expect(secondBody.status).toBe('received');
    expect(secondBody.bookingId).toBeUndefined(); // no existing booking details/PII exposed
    expect(secondBody.emailAddress).toBeUndefined();

    const rows = db.prepare('SELECT * FROM saas_demo_bookings').all() as any[];
    expect(rows.length).toBe(1);
    expect(rows[0].email_address).toBe('test@example.invalid');
  });

  it('same key submitted concurrently creates only one booking', async () => {
    const key = 'demo_concurrent_key_1234567890';
    const reqA = demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: key, emailAddress: 'a@example.invalid' })), env } as any);
    const reqB = demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: key, emailAddress: 'a@example.invalid' })), env } as any);
    const [a, b] = await Promise.all([reqA, reqB]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 201]); // one created, one safe duplicate
    const bodies = [await a.clone().json() as any, await b.clone().json() as any];
    expect(bodies.some((x) => x.duplicate === true)).toBe(true);
    expect(bodies.some((x) => x.bookingId && x.duplicate !== true)).toBe(true);
    const count = (db.prepare('SELECT COUNT(*) as c FROM saas_demo_bookings').get() as any).c;
    expect(Number(count)).toBe(1);
  });

  it('different keys with same email are both accepted (email is not unique identity)', async () => {
    const first = await demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: 'demo_key_A_1234567890', emailAddress: 'same@example.invalid' })), env } as any);
    const second = await demoBookingsPost({ request: makeRequest(validBody({ idempotencyKey: 'demo_key_B_1234567890', emailAddress: 'same@example.invalid' })), env } as any);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const count = (db.prepare('SELECT COUNT(*) as c FROM saas_demo_bookings').get() as any).c;
    expect(Number(count)).toBe(2);
  });

  it('missing key preserves existing email-based 24-hour duplicate behavior', async () => {
    const first = await demoBookingsPost({ request: makeRequest({ ...validBody(), idempotencyKey: undefined }), env } as any);
    expect(first.status).toBe(201);
    const second = await demoBookingsPost({ request: makeRequest({ ...validBody(), idempotencyKey: undefined }), env } as any);
    expect(second.status).toBe(409);
    const body = await second.json() as any;
    expect(body.code).toBe('DUPLICATE_LEAD');
    const count = (db.prepare('SELECT COUNT(*) as c FROM saas_demo_bookings').get() as any).c;
    expect(Number(count)).toBe(1);
  });

  it('invalid payload does not store a booking (and does not create false success)', async () => {
    const res = await demoBookingsPost({ request: makeRequest(validBody({ preferredDate: '2026-02-30', idempotencyKey: 'demo_bad_date_123456' })), env } as any);
    expect(res.status).toBe(400);
    const body = await res.json() as any;
    expect(body.bookingId).toBeUndefined();
    const count = (db.prepare('SELECT COUNT(*) as c FROM saas_demo_bookings').get() as any).c;
    expect(Number(count)).toBe(0);
  });
});
