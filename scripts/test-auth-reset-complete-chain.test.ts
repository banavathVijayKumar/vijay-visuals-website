// ============================================================================
// PASSWORD RESET — END-TO-END CHAIN TEST
// reset-request (OTP email) → reset-verify (token issuance) →
// reset-complete (password update via Supabase Admin API).
// In-memory SQLite D1 and mocked HTTP boundaries: no network, no real email,
// no secrets. Also covers the Supabase recovery-link fallback when no OTP
// provider is configured.
// ============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { onRequestPost as resetRequestEndpoint } from '../functions/api/auth/password/reset-request';
import { onRequestPost as resetVerifyEndpoint } from '../functions/api/auth/password/reset-verify';
import { onRequestPost as resetCompleteEndpoint } from '../functions/api/auth/password/reset-complete';
import { CloudflareEnv, D1Database, PagesContext } from '../functions/api/_shared';

const EMAIL = 'reset-chain@example.com';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const NEW_PASSWORD = 'NewPass123!';

let lastOtp: string | null = null;
let lastAdminUpdate: Record<string, unknown> | null = null;

function createD1(db: DatabaseSync): D1Database {
  const runStatement = (sql: string, bound: unknown[]) => {
    const stmt = db.prepare(sql);
    const result = stmt.run(...(bound as []));
    return {
      meta: {
        changes: Number((result as any).changes ?? 0),
        lastRowId: (result as any).lastInsertRowid,
      },
      results: [],
    };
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
  return {
    DB: createD1(db),
    PASSWORD_RESET_ALLOWED_ORIGINS: 'https://example.com',
    RESEND_API_KEY: 're_test_key',
    RESEND_VERIFIED_SENDER_DOMAINS: 'example.com',
    GMAIL_OAUTH_CLIENT_ID: '',
    GMAIL_OAUTH_REFRESH_TOKEN: '',
    GMAIL_SENDER_EMAIL: '',
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key-for-tests-only',
    APP_BASE_URL: 'https://example.com',
    CF_PAGES_BRANCH: 'release/vijay-visuals-37-template-20261205',
    ...overrides,
  } as CloudflareEnv;
}

function makeRequest(
  method: string,
  url: string,
  body: unknown,
  host = 'example.com'
): Request {
  return new Request(`https://${host}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', host },
    body: JSON.stringify(body),
  });
}

function makeContext(request: Request, env: CloudflareEnv): PagesContext {
  return { request, env, params: {}, data: {}, next: () => new Response() };
}

async function runSchema(db: DatabaseSync): Promise<void> {
  const schemaPath = path.resolve(__dirname, '..', 'cloudflare', 'd1', 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  for (const statement of schema.split(';').map((s) => s.trim()).filter(Boolean)) {
    try {
      db.exec(statement + ';');
    } catch {
      // The base schema is pre-migration; additive tables come from migrations.
    }
  }

  const otpMigration = path.resolve(
    __dirname,
    '..',
    'cloudflare',
    'd1',
    'migrations',
    '0014_auth_email_otps.sql'
  );
  if (fs.existsSync(otpMigration)) db.exec(fs.readFileSync(otpMigration, 'utf8'));

  const rateLimitMigration = path.resolve(
    __dirname,
    '..',
    'cloudflare',
    'd1',
    'migrations',
    '0018_password_reset_rate_limits.sql'
  );
  if (fs.existsSync(rateLimitMigration)) db.exec(fs.readFileSync(rateLimitMigration, 'utf8'));

  db.exec(`
    CREATE TABLE IF NOT EXISTS api_rate_limits (
      rate_key TEXT PRIMARY KEY,
      window_start INTEGER NOT NULL,
      hit_count INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS notification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      website_id TEXT,
      recipient_user_id TEXT,
      recipient_contact TEXT NOT NULL DEFAULT '',
      channel TEXT NOT NULL DEFAULT 'email',
      event_type TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      message_preview TEXT NOT NULL DEFAULT '',
      consent_verified INTEGER NOT NULL DEFAULT 0,
      delivery_status TEXT NOT NULL DEFAULT 'sent',
      provider_message_id TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT NOT NULL DEFAULT '',
      error_detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS email_delivery_claims (
      idempotency_key TEXT PRIMARY KEY,
      recipient_contact TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'claimed',
      claim_token TEXT NOT NULL DEFAULT '',
      claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  lastOtp = null;
  lastAdminUpdate = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('reset-request → reset-verify → reset-complete', () => {
  it('completes a password reset with the OTP-issued token', async () => {
    const db = new DatabaseSync(':memory:');
    await runSchema(db);
    const env = makeMockEnv(db);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: any) => {
        const url = typeof input === 'string' ? input : (input as Request).url;
        const method = String(init?.method || 'GET');

        if (url.includes('api.resend.com')) {
          if (init?.body) {
            const payload = JSON.parse(String(init.body));
            const text = String(payload.text || '');
            const match = text.match(/password reset code is (\d{6})/i);
            if (match) lastOtp = match[1];
          }
          return jsonResponse({ id: 'test_email' });
        }

        if (url.includes('/auth/v1/admin/users')) {
          if (method === 'GET') {
            return jsonResponse({
              users: [{ id: USER_ID, email: EMAIL, email_confirmed_at: '2026-01-01T00:00:00Z' }],
            });
          }
          if (method === 'PUT' || method === 'PATCH') {
            lastAdminUpdate = JSON.parse(String(init.body));
            return jsonResponse({ user: { id: USER_ID, email: EMAIL, ...(lastAdminUpdate || {}) } });
          }
        }

        return jsonResponse({ error: 'unexpected fetch' }, 500);
      })
    );

    const requestRes = await resetRequestEndpoint(
      makeContext(
        makeRequest('POST', '/api/auth/password/reset-request', { email: EMAIL }, 'example.com'),
        env
      )
    );
    const requestBody: any = await requestRes.json();
    expect(requestRes.status).toBe(200);
    expect(requestBody.ok).toBe(true);
    expect(requestBody.delivery).toBe('otp');
    expect(lastOtp).toMatch(/^\d{6}$/);

    const verifyRes = await resetVerifyEndpoint(
      makeContext(
        makeRequest('POST', '/api/auth/password/reset-verify', {
          email: EMAIL,
          otp: lastOtp,
        }, 'example.com'),
        env
      )
    );
    const verifyBody: any = await verifyRes.json();
    expect(verifyRes.status).toBe(200);
    expect(verifyBody.ok).toBe(true);
    expect(typeof verifyBody.resetToken).toBe('string');
    expect(verifyBody.resetToken.length).toBeGreaterThan(0);

    const completeRes = await resetCompleteEndpoint(
      makeContext(
        makeRequest('POST', '/api/auth/password/reset-complete', {
          email: EMAIL,
          resetToken: verifyBody.resetToken,
          password: NEW_PASSWORD,
        }, 'example.com'),
        env
      )
    );
    const completeBody: any = await completeRes.json();
    expect(completeRes.status).toBe(200);
    expect(completeBody.ok).toBe(true);
    expect(lastAdminUpdate?.password).toBe(NEW_PASSWORD);

    const row: any = db
      .prepare(
        'SELECT consumed_at FROM auth_email_otps WHERE email = ? AND purpose = ?'
      )
      .get(EMAIL, 'password_recovery');
    expect(row.consumed_at).toBeTruthy();

    const replayRes = await resetCompleteEndpoint(
      makeContext(
        makeRequest('POST', '/api/auth/password/reset-complete', {
          email: EMAIL,
          resetToken: verifyBody.resetToken,
          password: 'DifferentPass123!',
        }, 'example.com'),
        env
      )
    );
    expect(replayRes.status).toBe(404);
    const replayBody: any = await replayRes.json();
    expect(replayBody.error).toBeTruthy();
    expect(replayBody.ok).not.toBe(true);
  });

  it('uses the Supabase recovery link when no OTP provider is configured', async () => {
    const db = new DatabaseSync(':memory:');
    await runSchema(db);
    const env = makeMockEnv(db, {
      RESEND_API_KEY: '',
      GMAIL_OAUTH_CLIENT_ID: '',
      GMAIL_OAUTH_REFRESH_TOKEN: '',
      GMAIL_SENDER_EMAIL: '',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any) => {
        const url = typeof input === 'string' ? input : (input as Request).url;
        if (url.includes('/auth/v1/recover')) return jsonResponse({});
        return jsonResponse({ error: 'unexpected fetch' }, 500);
      })
    );

    const requestRes = await resetRequestEndpoint(
      makeContext(
        makeRequest('POST', '/api/auth/password/reset-request', { email: EMAIL }, 'example.com'),
        env
      )
    );
    const requestBody: any = await requestRes.json();
    expect(requestRes.status).toBe(200);
    expect(requestBody.ok).toBe(true);
    expect(requestBody.delivery).toBe('recovery_link');

    const otpRows: any = db
      .prepare(
        "SELECT COUNT(*) AS count FROM auth_email_otps WHERE email = ? AND purpose = ?"
      )
      .get(EMAIL, 'password_recovery');
    expect(otpRows.count).toBe(0);
  });

  it('surfaces HTTP 429 cooldown instead of 503 when Supabase /auth/v1/recover rate-limits', async () => {
    const db = new DatabaseSync(':memory:');
    await runSchema(db);
    const env = makeMockEnv(db, {
      RESEND_API_KEY: '',
      GMAIL_OAUTH_CLIENT_ID: '',
      GMAIL_OAUTH_REFRESH_TOKEN: '',
      GMAIL_SENDER_EMAIL: '',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any) => {
        const url = typeof input === 'string' ? input : (input as Request).url;
        if (url.includes('/auth/v1/recover')) return jsonResponse({ msg: 'For security purposes, you can only request this after 60 seconds.' }, 429);
        return jsonResponse({ error: 'unexpected fetch' }, 500);
      })
    );

    const requestRes = await resetRequestEndpoint(
      makeContext(
        makeRequest('POST', '/api/auth/password/reset-request', { email: EMAIL }, 'example.com'),
        env
      )
    );
    const requestBody: any = await requestRes.json();
    expect(requestRes.status).toBe(429);
    expect(requestBody.ok).toBe(false);
    expect(requestBody.code).toBe('COOLDOWN');
    expect(requestBody.remainingSeconds).toBe(60);
  });
});