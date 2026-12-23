import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const mockRequireUser = vi.hoisted(() => vi.fn());
vi.mock('../functions/api/_auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../functions/api/_auth')>();
  return { ...actual, requireUser: mockRequireUser };
});

import { onRequestPatch as demoBookingsPatch, onRequestGet as demoBookingsGet, onRequestPost as demoBookingsPost } from '../functions/api/saas/demo-bookings';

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
  db.exec(`CREATE TABLE IF NOT EXISTS audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT, actor_role TEXT, action TEXT, target_type TEXT, target_id TEXT, details TEXT, ip_address TEXT, created_at TEXT DEFAULT (datetime('now')))`);
  db.exec(`CREATE TABLE IF NOT EXISTS api_rate_limits (rate_key TEXT NOT NULL, window_start INTEGER NOT NULL, hit_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (rate_key, window_start))`);
  return db;
}

function makeReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, { method, headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' }, body: body === undefined ? undefined : JSON.stringify(body) });
}

const admin = { ok: true as const, user: { id: 'owner-1', authSubject: 'owner-1', email: 'owner@example.invalid', fullName: 'Owner', platformRole: 'platform_owner', isOwner: true, isSuperAdmin: false } };
const nonAdmin = { ok: true as const, user: { id: 'user-2', authSubject: 'user-2', email: 'u@example.invalid', fullName: 'User', platformRole: 'end_customer', isOwner: false, isSuperAdmin: false } };

const seedBooking = (db: DatabaseSync, id = 'demo_seed_1') => {
  db.prepare(`INSERT INTO saas_demo_bookings (id, full_name, phone_number, email_address, current_profession, starting_budget, product_interests_json, preferred_date, preferred_time, consent_given, status, admin_notes, google_meet_link, notification_sent, created_at, updated_at)
    VALUES (?, 'Test User', '9999999999', 't@example.invalid', 'Owner', '', '["vcard"]', '2026-12-20', '10:00', 1, 'new', '', '', 0, datetime('now'), datetime('now'))`).run(id);
};

describe('Demo booking admin management', () => {
  let db: DatabaseSync; let env: any;
  beforeEach(() => { db = createTestDb(); env = { DB: new MockD1Database(db) }; mockRequireUser.mockReset(); });

  it('rejects unauthenticated and non-admin PATCH', async () => {
    seedBooking(db);
    mockRequireUser.mockResolvedValueOnce({ ok: false, response: new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 }) });
    const r1 = await demoBookingsPatch({ request: makeReq('https://test/api/saas/demo-bookings/demo_seed_1', 'PATCH', { status: 'contacted' }), env } as any);
    expect(r1.status).toBe(401);

    mockRequireUser.mockResolvedValueOnce(nonAdmin);
    const r2 = await demoBookingsPatch({ request: makeReq('https://test/api/saas/demo-bookings/demo_seed_1', 'PATCH', { status: 'contacted' }), env } as any);
    expect(r2.status).toBe(403);
  });

  it('allows admin to update status/notes/meeting link and persists values', async () => {
    seedBooking(db);
    mockRequireUser.mockResolvedValue(admin);
    const res = await demoBookingsPatch({ request: makeReq('https://test/api/saas/demo-bookings/demo_seed_1', 'PATCH', { status: 'scheduled', adminNotes: 'Call done', googleMeetLink: 'https://meet.google.com/abc-defg-hij' }), env } as any);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.booking.status).toBe('scheduled');
    expect(body.booking.adminNotes).toBe('Call done');
    expect(body.booking.googleMeetLink).toBe('https://meet.google.com/abc-defg-hij');

    const row = db.prepare('SELECT status, admin_notes, google_meet_link FROM saas_demo_bookings WHERE id=?').get('demo_seed_1') as any;
    expect(row.status).toBe('scheduled');
    expect(row.admin_notes).toBe('Call done');
    expect(row.google_meet_link).toBe('https://meet.google.com/abc-defg-hij');
  });

  it('rejects invalid status, invalid/non-https meeting link, and unexpected fields', async () => {
    seedBooking(db);
    mockRequireUser.mockResolvedValue(admin);

    const badStatus = await demoBookingsPatch({ request: makeReq('https://test/api/saas/demo-bookings/demo_seed_1', 'PATCH', { status: 'bad' }), env } as any);
    expect(badStatus.status).toBe(400);

    const badLink = await demoBookingsPatch({ request: makeReq('https://test/api/saas/demo-bookings/demo_seed_1', 'PATCH', { googleMeetLink: 'http://meet.google.com/abc' }), env } as any);
    expect(badLink.status).toBe(400);

    const badLink2 = await demoBookingsPatch({ request: makeReq('https://test/api/saas/demo-bookings/demo_seed_1', 'PATCH', { googleMeetLink: 'javascript:alert(1)' }), env } as any);
    expect(badLink2.status).toBe(400);

    const extra = await demoBookingsPatch({ request: makeReq('https://test/api/saas/demo-bookings/demo_seed_1', 'PATCH', { status: 'contacted', hacker: true }), env } as any);
    expect(extra.status).toBe(400);
  });

  it('GET remains admin-gated', async () => {
    mockRequireUser.mockResolvedValueOnce(nonAdmin);
    const res = await demoBookingsGet({ request: makeReq('https://test/api/saas/demo-bookings', 'GET'), env } as any);
    expect(res.status).toBe(403);
  });
});
