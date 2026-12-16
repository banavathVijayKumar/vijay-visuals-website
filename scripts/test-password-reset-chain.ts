// Focused regression: reset-verify must leave a findable, single-use authorization
// for reset-complete. No network, no real email, no secrets.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { webcrypto } from 'node:crypto';

if (!globalThis.crypto) (globalThis as any).crypto = webcrypto;

import { onRequestPost as resetVerify } from '../functions/api/auth/password/reset-verify';
import { onRequestPost as resetComplete } from '../functions/api/auth/password/reset-complete';
import { hashOtp } from '../functions/api/auth/_otpShared';

const db = new DatabaseSync(':memory:');
db.exec(`
  CREATE TABLE auth_email_otps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL, otp_hash TEXT NOT NULL, salt TEXT NOT NULL,
    purpose TEXT NOT NULL DEFAULT 'registration', metadata_json TEXT NOT NULL DEFAULT '{}',
    attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 5,
    expires_at TEXT NOT NULL, resend_available_at TEXT NOT NULL, consumed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), ip_address TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE api_rate_limits (
    rate_key TEXT PRIMARY KEY, window_start INTEGER NOT NULL,
    hit_count INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const email = 'reset-chain@example.com';
const salt = 'fixed-test-salt';
const otp = '123456';
const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
db.prepare(
  `INSERT INTO auth_email_otps
   (email, otp_hash, salt, purpose, metadata_json, attempts, max_attempts, expires_at, resend_available_at, ip_address)
   VALUES (?, ?, ?, 'password_recovery', '{}', 0, 5, ?, ?, '')`
).run(email, await hashOtp(otp, salt), salt, expiresAt, new Date(0).toISOString().replace(/\.\d{3}Z$/, 'Z'));

// Minimal D1-compatible adapter over node:sqlite DatabaseSync.
const d1: any = {
  prepare(sql: string) {
    const stmt = db.prepare(sql);
    let args: any[] = [];
    return {
      bind(...values: any[]) { args = values; return this; },
      run() { const info: any = stmt.run(...args); return { meta: { changes: Number(info.changes || 0) } }; },
      first() { return Promise.resolve(stmt.get(...args) ?? null); },
      all() { return Promise.resolve({ results: stmt.all(...args) }); },
    };
  },
};

const env: any = {
  DB: d1,
  PASSWORD_RESET_ALLOWED_ORIGINS: 'https://vijay-visuals-site.pages.dev',
  APP_BASE_URL: 'https://vijay-visuals-site.pages.dev',
  // Intentionally no Supabase admin config: reset-complete must reach the config
  // check (503) rather than fail authorization lookup (404/403).
};
const ctx = (request: Request) => ({ request, env, params: {}, data: {}, next: () => new Response() });
const post = (url: string, body: unknown) => new Request('https://vijay-visuals-site.pages.dev' + url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', host: 'vijay-visuals-site.pages.dev' },
  body: JSON.stringify(body),
});

const verified = await resetVerify(ctx(post('/api/auth/password/reset-verify', { email, otp })) as any);
const verifiedBody: any = await verified.json();
assert.equal(verified.status, 200, `verify should succeed: ${JSON.stringify(verifiedBody)}`);
assert.equal(verifiedBody.ok, true);
assert.ok(typeof verifiedBody.resetToken === 'string' && verifiedBody.resetToken.length > 0);

const row: any = db.prepare('SELECT consumed_at, metadata_json FROM auth_email_otps WHERE id = 1').get();
assert.equal(row.consumed_at, null, 'verified OTP must remain findable (consumed_at IS NULL)');
const meta = JSON.parse(row.metadata_json);
assert.equal(meta.reset_authorized, true);
assert.equal(meta.reset_token, verifiedBody.resetToken);

// Exact lookup used by reset-complete.
const found: any = db.prepare(
  `SELECT id, metadata_json, consumed_at, expires_at,
          strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at AS is_expired
   FROM auth_email_otps
   WHERE email = ? AND purpose = 'password_recovery' AND consumed_at IS NULL
   ORDER BY id DESC LIMIT 1`
).get(email);
assert.ok(found, 'reset-complete must find the authorized record');
assert.equal(JSON.parse(found.metadata_json).reset_token, verifiedBody.resetToken);

const completeBody = {
  email, resetToken: verifiedBody.resetToken, password: 'StrongPass123!', confirmPassword: 'StrongPass123!',
};
const completed = await resetComplete(ctx(post('/api/auth/password/reset-complete', completeBody)) as any);
assert.equal(completed.status, 503, 'authorization passed; only Supabase config is missing');

const claimed: any = db.prepare('SELECT consumed_at FROM auth_email_otps WHERE id = 1').get();
assert.notEqual(claimed.consumed_at, null, 'reset-complete must atomically consume the OTP before provider calls');

const secondComplete = await resetComplete(ctx(post('/api/auth/password/reset-complete', completeBody)) as any);
assert.equal(secondComplete.status, 404, 'a second completion must fail closed');

const replay = await resetVerify(ctx(post('/api/auth/password/reset-verify', { email, otp })) as any);
assert.equal(replay.status, 404, 'authorization marker must be single-use');

const afterCompletion: any = db.prepare(
  `SELECT id FROM auth_email_otps
   WHERE email = ? AND purpose = 'password_recovery' AND consumed_at IS NULL
   ORDER BY id DESC LIMIT 1`
).get(email);
assert.equal(afterCompletion, undefined, 'consumed OTP cannot authorize another completion');

console.log('PASS: reset-verify -> reset-complete chain is findable, single-use, replay-safe');
