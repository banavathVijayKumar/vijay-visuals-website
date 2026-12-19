// ============================================================================
// PASSWORD RESET FLOW REGRESSION TESTS
// In-memory SQLite D1, mocked Supabase/Resend/Gmail OAuth.
// No remote calls, no .env, no real email.
// ============================================================================

import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, webcrypto } from 'node:crypto';
import { onRequestPost as resetRequestEndpoint } from '../functions/api/auth/password/reset-request';
import { onRequestPost as resetVerifyEndpoint } from '../functions/api/auth/password/reset-verify';
import { onRequestPost as resetCompleteEndpoint } from '../functions/api/auth/password/reset-complete';
import { sendGmailOAuthMessage } from '../functions/api/_gmailOAuth';
import { CloudflareEnv, D1Database, PagesContext } from '../functions/api/_shared';

const OTP_SALT = 'test-salt';
const VALID_OTP_HASH = createHash('sha256').update(`${OTP_SALT}:123456`).digest('hex');

if (!globalThis.crypto) {
  (globalThis as any).crypto = webcrypto;
}

// Mock the Resend HTTP boundary. The handlers call fetch() directly; tests
// control success/failure without touching production code or the network.
let resendMode: 'ok' | 'fail' = 'ok';
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : (input as Request).url;
  if (String(url).includes('api.resend.com')) {
    if (resendMode === 'ok') {
      return { ok: true, status: 200, json: async () => ({ id: 'test_email' }) } as any;
    }
    return { ok: false, status: 401, json: async () => ({ message: 'Invalid API key' }) } as any;
  }
  return originalFetch(input, init);
}) as typeof fetch;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const schemaPath = path.resolve(__dirname, '..', 'cloudflare', 'd1', 'schema.sql');

let passed = 0;
let failed = 0;

async function it(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err?.message || err}`);
    failed++;
  }
}

function assertEqual<T>(actual: T, expected: T, msg?: string): void {
  if (actual !== expected) {
    throw new Error(`${msg || 'Assertion failed'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertTrue(condition: boolean, msg?: string): void {
  if (!condition) throw new Error(msg || 'Expected true');
}

function assertFalse(condition: boolean, msg?: string): void {
  if (condition) throw new Error(msg || 'Expected false');
}

// Minimal D1-compatible wrapper over node:sqlite. The handlers use the D1
// statement API (prepare().bind().first()/.all()/.run()), which node:sqlite
// does not expose, so adapt it without changing production behavior.
function createD1(db: DatabaseSync): D1Database {
  const runStatement = (sql: string, bound: unknown[]) => {
    const stmt = db.prepare(sql);
    const result = stmt.run(...(bound as []));
    return { meta: { changes: Number((result as any).changes ?? 0), lastRowId: (result as any).lastInsertRowid }, results: [] };
  };
  return {
    prepare(sql: string) {
      const bound: unknown[] = [];
      const statement = {
        bind(...args: unknown[]) {
          bound.push(...args);
          return statement;
        },
        first: async () => {
          const rows = db.prepare(sql).all(...(bound as []));
          return (rows as any[])[0] ?? null;
        },
        all: async () => db.prepare(sql).all(...(bound as [])),
        run: async () => runStatement(sql, bound),
      };
      return statement;
    },
    exec(sql: string) {
      return db.exec(sql);
    },
    batch(statements: any[]) {
      return statements.map((statement) =>
        typeof statement === 'string' ? db.prepare(statement) : statement
      );
    },
  } as unknown as D1Database;
}

function makeMockEnv(db: DatabaseSync, overrides: Record<string, string> = {}): CloudflareEnv {
  const baseEnv = {
    DB: createD1(db),
    PASSWORD_RESET_ALLOWED_ORIGINS: 'https://vijay-visuals-site.pages.dev',
    RESEND_API_KEY: '',
    GMAIL_OAUTH_CLIENT_ID: '',
    GMAIL_OAUTH_REFRESH_TOKEN: '',
    GMAIL_SENDER_EMAIL: '',
    RESEND_VERIFIED_SENDER_DOMAINS: '',
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    SUPABASE_ANON_KEY: 'anon-key',
    APP_BASE_URL: 'https://vijay-visuals-site.pages.dev',
    ...overrides,
  };
  return baseEnv as CloudflareEnv;
}

function makeRequest(method: string, url: string, body: any, env: CloudflareEnv): Request {
  const baseUrl = 'https://vijay-visuals-site.pages.dev';
  return new Request(baseUrl + url, {
    method,
    headers: { 'Content-Type': 'application/json', host: 'vijay-visuals-site.pages.dev' },
    body: JSON.stringify(body),
  });
}

async function runSchema(db: DatabaseSync): Promise<void> {
  const schema = fs.readFileSync(schemaPath, 'utf8');
  for (const stmt of schema.split(';').map(s => s.trim()).filter(s => s)) {
    try { db.exec(stmt + ';'); } catch {}
  }
  // The OTP ledger lives in migration 0014; the legacy schema.sql above is the
  // pre-migration base, so apply it here for the in-memory test database.
  const otpMigration = path.resolve(
    __dirname,
    '..',
    'cloudflare',
    'd1',
    'migrations',
    '0014_auth_email_otps.sql'
  );
  if (fs.existsSync(otpMigration)) {
    db.exec(fs.readFileSync(otpMigration, 'utf8'));
  }
  const rateLimitMigration = path.resolve(
    __dirname,
    '..',
    'cloudflare',
    'd1',
    'migrations',
    '0018_password_reset_rate_limits.sql'
  );
  if (fs.existsSync(rateLimitMigration)) {
    db.exec(fs.readFileSync(rateLimitMigration, 'utf8'));
  }
  // IP-based rate limiting used by the reset gate (migration 0003).
  db.exec(`
    CREATE TABLE IF NOT EXISTS api_rate_limits (
      rate_key TEXT PRIMARY KEY,
      window_start INTEGER NOT NULL,
      hit_count INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
}

function makeContext(request: Request, env: CloudflareEnv): PagesContext {
  return { request, env, params: {}, data: {}, next: () => new Response() };
}

// ============================================================================
// TESTS
// ============================================================================

console.log('\n=== Password Reset: Provider Missing ===');

await it('returns PROVIDER_UNAVAILABLE when neither Resend nor Gmail OAuth configured', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db);
  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  const res = await resetRequestEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 503);
  assertEqual(data.ok, false);
  assertEqual(data.code, 'PROVIDER_UNAVAILABLE');
});

await it('returns PROVIDER_UNAVAILABLE when only Gmail OAuth partially configured', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { GMAIL_OAUTH_CLIENT_ID: 'client' });
  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  const res = await resetRequestEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 503);
  assertEqual(data.code, 'PROVIDER_UNAVAILABLE');
});

await it('uses the neutral sender when Resend is configured without a verified customer sender domain', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key' });
  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  const res = await resetRequestEndpoint(ctx);
  const data = await res.json();
  // Password-reset OTPs may use the provider neutral sender; tenant-facing
  // marketing mail is the flow that requires a verified domain.
  assertEqual(res.status, 200);
  assertEqual(data.ok, true);
  assertEqual(data.code, 'SUCCESS');
});

console.log('\n=== Password Reset: Provider Failure ===');

await it('returns EMAIL_DELIVERY_FAILED when Resend returns error', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  resendMode = 'fail';

  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  const res = await resetRequestEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 503);
  assertEqual(data.ok, false);
  assertEqual(data.code, 'EMAIL_DELIVERY_FAILED');
  resendMode = 'ok';
});

await it('marks OTP as consumed when email delivery fails', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  resendMode = 'fail';

  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  const res = await resetRequestEndpoint(ctx);

  const consumed = db.prepare(`SELECT consumed_at FROM auth_email_otps WHERE email = ? AND purpose = ?`).get('test@example.com', 'password_recovery');
  assertTrue(consumed?.consumed_at != null, 'OTP should be marked consumed on delivery failure');
  resendMode = 'ok';
});

await it('never returns SUCCESS when email sending fails', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  resendMode = 'fail';

  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  const res = await resetRequestEndpoint(ctx);
  const data = await res.json();
  assertEqual(data.ok, false);
  assertTrue(data.code !== 'SUCCESS');
  resendMode = 'ok';
});

console.log('\n=== Password Reset: Successful Delivery ===');

await it('returns SUCCESS when Resend delivers with verified domain', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  
  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  const res = await resetRequestEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 200);
  assertEqual(data.ok, true);
  assertEqual(data.code, 'SUCCESS');
});

await it('stores OTP hash with correct expiry', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  
  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  await resetRequestEndpoint(ctx);

  const record = db.prepare(`SELECT otp_hash, salt, expires_at, max_attempts FROM auth_email_otps WHERE email = ? AND purpose = ?`).get('test@example.com', 'password_recovery');
  assertTrue(record != null);
  assertTrue(/^[0-9a-f]{64}$/.test(record.otp_hash));
  assertEqual(record.max_attempts, 5);
  assertTrue(record.expires_at.includes('T'));
});

console.log('\n=== Password Reset: Expiry and Replay ===');

await it('enforces cooldown on replay', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  
  const req1 = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx1 = makeContext(req1, env);
  await resetRequestEndpoint(ctx1);

  const req2 = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx2 = makeContext(req2, env);
  const res2 = await resetRequestEndpoint(ctx2);
  const data2 = await res2.json();
  
  // Should be rate limited (cooldown within the same minute)
  assertTrue(['COOLDOWN', 'COOLDOWN_LIMIT', 'HOURLY_LIMIT'].includes(data2.code));
});

await it('OTP expires after OTP_EXPIRY_MINUTES', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  
  const req = makeRequest('POST', '/api/auth/password/reset-request', { email: 'test@example.com' }, env);
  const ctx = makeContext(req, env);
  await resetRequestEndpoint(ctx);

  const record = db.prepare(`SELECT expires_at FROM auth_email_otps WHERE email = ? AND purpose = ?`).get('test@example.com', 'password_recovery');
  const expiry = new Date(record.expires_at).getTime();
  const now = Date.now();
  const diffMinutes = (expiry - now) / (1000 * 60);
  assertTrue(diffMinutes > 9 && diffMinutes <= 11);
});

console.log('\n=== Password Reset: reset-verify ===');

await it('rejects invalid OTP', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  
  // Pre-populate with known OTP hash (123456)
  db.prepare(`INSERT INTO auth_email_otps (email, otp_hash, salt, purpose, metadata_json, attempts, max_attempts, expires_at, resend_available_at, created_at, ip_address)
    VALUES (?, '${VALID_OTP_HASH}', '${OTP_SALT}', 'password_recovery', '{"purpose":"password_recovery","callbackUrl":"https://test.com/"}', 0, 3, strftime('%Y-%m-%dT%H:%M:%SZ','now','+10 minutes'), strftime('%Y-%m-%dT%H:%M:%SZ','now','+60 seconds'), strftime('%Y-%m-%dT%H:%M:%SZ','now'), '127.0.0.1')`).run('test@example.com');

  const req = makeRequest('POST', '/api/auth/password/reset-verify', { email: 'test@example.com', otp: '654321' }, env);
  const ctx = makeContext(req, env);
  const res = await resetVerifyEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 400);
  assertTrue(data.error.includes('Invalid or expired'));
});

await it('accepts valid OTP and returns reset token', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  
  db.prepare(`INSERT INTO auth_email_otps (email, otp_hash, salt, purpose, metadata_json, attempts, max_attempts, expires_at, resend_available_at, created_at, ip_address)
    VALUES (?, '${VALID_OTP_HASH}', '${OTP_SALT}', 'password_recovery', '{"purpose":"password_recovery","callbackUrl":"https://test.com/"}', 0, 3, strftime('%Y-%m-%dT%H:%M:%SZ','now','+10 minutes'), strftime('%Y-%m-%dT%H:%M:%SZ','now','+60 seconds'), strftime('%Y-%m-%dT%H:%M:%SZ','now'), '127.0.0.1')`).run('test@example.com');

  const req = makeRequest('POST', '/api/auth/password/reset-verify', { email: 'test@example.com', otp: '123456' }, env);
  const ctx = makeContext(req, env);
  const res = await resetVerifyEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 200);
  assertEqual(data.ok, true);
  assertTrue(data.resetToken != null);
});

await it('increments attempts on wrong OTP', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  
  db.prepare(`INSERT INTO auth_email_otps (email, otp_hash, salt, purpose, metadata_json, attempts, max_attempts, expires_at, resend_available_at, created_at, ip_address)
    VALUES (?, '${VALID_OTP_HASH}', '${OTP_SALT}', 'password_recovery', '{"purpose":"password_recovery","callbackUrl":"https://test.com/"}', 0, 3, strftime('%Y-%m-%dT%H:%M:%SZ','now','+10 minutes'), strftime('%Y-%m-%dT%H:%M:%SZ','now','+60 seconds'), strftime('%Y-%m-%dT%H:%M:%SZ','now'), '127.0.0.1')`).run('test@example.com');

  const req = makeRequest('POST', '/api/auth/password/reset-verify', { email: 'test@example.com', otp: '654321' }, env);
  const ctx = makeContext(req, env);
  await resetVerifyEndpoint(ctx);

  const record = db.prepare(`SELECT attempts FROM auth_email_otps WHERE email = ? AND purpose = ?`).get('test@example.com', 'password_recovery');
  assertEqual(record.attempts, 1);
});

await it('blocks after max attempts exceeded', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db, { RESEND_API_KEY: 're_test_key', RESEND_VERIFIED_SENDER_DOMAINS: 'vijayvisuals.com' });
  
  db.prepare(`INSERT INTO auth_email_otps (email, otp_hash, salt, purpose, metadata_json, attempts, max_attempts, expires_at, resend_available_at, created_at, ip_address)
    VALUES (?, '${VALID_OTP_HASH}', '${OTP_SALT}', 'password_recovery', '{"purpose":"password_recovery","callbackUrl":"https://test.com/"}', 3, 3, strftime('%Y-%m-%dT%H:%M:%SZ','now','+10 minutes'), strftime('%Y-%m-%dT%H:%M:%SZ','now','+60 seconds'), strftime('%Y-%m-%dT%H:%M:%SZ','now'), '127.0.0.1')`).run('test@example.com');

  const req = makeRequest('POST', '/api/auth/password/reset-verify', { email: 'test@example.com', otp: '123456' }, env);
  const ctx = makeContext(req, env);
  const res = await resetVerifyEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 429);
  assertEqual(data.code, 'MAX_ATTEMPTS_EXCEEDED');
});

console.log('\n=== Password Reset: reset-complete ===');

await it('rejects without reset token', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db);
  
  const req = makeRequest('POST', '/api/auth/password/reset-complete', { email: 'test@example.com', password: 'NewPass123!' }, env);
  const ctx = makeContext(req, env);
  const res = await resetCompleteEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 400);
  assertTrue(data.error.includes('reset token'));
});

await it('rejects invalid reset token', async () => {
  const db = new DatabaseSync(':memory:');
  await runSchema(db);
  const env = makeMockEnv(db);
  
  db.prepare(`INSERT INTO auth_email_otps (email, otp_hash, salt, purpose, metadata_json, attempts, max_attempts, expires_at, resend_available_at, created_at, ip_address)
    VALUES (?, '${VALID_OTP_HASH}', '${OTP_SALT}', 'password_recovery', '{"purpose":"password_recovery","callbackUrl":"https://test.com/","reset_authorized":true,"reset_token":"valid-token"}', 0, 3, strftime('%Y-%m-%dT%H:%M:%SZ','now','+10 minutes'), strftime('%Y-%m-%dT%H:%M:%SZ','now','+60 seconds'), strftime('%Y-%m-%dT%H:%M:%SZ','now'), '127.0.0.1')`).run('test@example.com');

  const req = makeRequest('POST', '/api/auth/password/reset-complete', { email: 'test@example.com', resetToken: 'invalid-token', password: 'NewPass123!' }, env);
  const ctx = makeContext(req, env);
  const res = await resetCompleteEndpoint(ctx);
  const data = await res.json();
  assertEqual(res.status, 403);
  assertTrue(data.error.includes('Invalid or expired'));
});

// ============================================================================
// RESULTS
// ============================================================================

console.log(`\n=== RESULT: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);