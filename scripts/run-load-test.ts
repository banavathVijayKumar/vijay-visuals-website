// ============================================================================
// VIJAY VISUALS — REGISTRATION LOAD TEST RUNNER (NO VITEST DEPENDENCY)
// Direct execution via tsx
// ============================================================================

import { DatabaseSync } from 'node:sqlite';
import { PagesContext } from '../functions/_shared';
import { onRequestPost as sendOtp } from '../functions/api/auth/otp/send.ts';
import { onRequestPost as verifyOtp } from '../functions/api/auth/otp/verify.ts';
import { onRequestPost as resendOtp } from '../functions/api/auth/otp/resend.ts';
import { resolveSupabaseBootstrap } from '../functions/api/_previewSupabase';
import { createSupabaseAdminClient, getSupabaseAdminConfig } from '../functions/api/auth/_supabaseAdmin.ts';

interface MockEnv {
  DB: any;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_URL?: string;
  RESEND_API_KEY?: string;
  SENDGRID_API_KEY?: string;
  GMAIL_OAUTH_CLIENT_ID?: string;
  GMAIL_OAUTH_CLIENT_SECRET?: string;
  GMAIL_OAUTH_REFRESH_TOKEN?: string;
  GMAIL_SENDER_EMAIL?: string;
  APP_BASE_URL?: string;
}

interface MockRequest {
  method: string;
  headers: Headers;
  body: string | null;
  json(): Promise<any>;
  text(): Promise<string>;
  clone(): MockRequest;
}

function createMockRequest(body: any, ip = '127.0.0.1'): MockRequest {
  const headers = new Headers();
  headers.set('content-type', 'application/json');
  headers.set('cf-connecting-ip', ip);
  const jsonBody = JSON.stringify(body);
  return {
    method: 'POST',
    headers,
    body: jsonBody,
    json: async () => JSON.parse(jsonBody),
    text: async () => jsonBody,
    clone() { return createMockRequest(body, ip); },
  };
}

function createMockContext(request: MockRequest, env: MockEnv): PagesContext {
  return {
    request,
    env,
    params: {},
    waitUntil: (p: Promise<any>) => p,
    next: () => new Response(),
    data: new Map(),
  } as PagesContext;
}

function createMockEnv(): MockEnv {
  const SYNTHETIC_KEY = `sb_secret_${'x'.repeat(60)}`;
  
  // Create in-memory SQLite database with required tables
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE IF NOT EXISTS auth_email_otps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT 'registration',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at TEXT NOT NULL,
      resend_available_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      ip_address TEXT NOT NULL DEFAULT ''
    );
    
    CREATE TABLE IF NOT EXISTS auth_bo_registration_sessions (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      sms_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );
    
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
      recipient_contact TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'email',
      event_type TEXT NOT NULL,
      subject TEXT,
      message_preview TEXT,
      consent_verified INTEGER NOT NULL DEFAULT 1,
      delivery_status TEXT NOT NULL,
      idempotency_key TEXT,
      error_detail TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Wrap the database to match D1Database interface
  // node:sqlite uses positional parameters directly in run/get/all, not bind()
  const mockDB = {
    prepare: (sql: string) => {
      const stmt = db.prepare(sql);
      return {
        bind: (...params: any[]) => {
          // node:sqlite passes params directly to run/get/all
          return {
            first: async <T = any>(): Promise<T | null> => {
              try {
                return (stmt.get(...params) as T) || null;
              } catch {
                return null;
              }
            },
            all: async <T = any>(): Promise<{ results: T[] }> => {
              try {
                return { results: stmt.all(...params) as T[] };
              } catch {
                return { results: [] };
              }
            },
            run: async (): Promise<{ success: boolean; meta?: any }> => {
              try {
                const info = stmt.run(...params);
                return {
                  success: true,
                  meta: { changes: info.changes, last_row_id: Number(info.lastInsertRowid) },
                };
              } catch {
                return { success: false };
              }
            },
          };
        },
        first: async <T = any>(): Promise<T | null> => {
          try {
            return (stmt.get() as T) || null;
          } catch {
            return null;
          }
        },
        all: async <T = any>(): Promise<{ results: T[] }> => {
          try {
            return { results: stmt.all() as T[] };
          } catch {
            return { results: [] };
          }
        },
        run: async (): Promise<{ success: boolean; meta?: any }> => {
          try {
            const info = stmt.run();
            return {
              success: true,
              meta: { changes: info.changes, last_row_id: Number(info.lastInsertRowid) },
            };
          } catch {
            return { success: false };
          }
        },
      };
    },
  };

  return {
    DB: mockDB,
    VITE_SUPABASE_URL: 'https://synthetic-preview.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'synthetic-anon-key-for-offline-tests',
    SUPABASE_SERVICE_ROLE_KEY: SYNTHETIC_KEY,
    SUPABASE_URL: 'https://synthetic-preview.supabase.co',
    RESEND_API_KEY: '',
    SENDGRID_API_KEY: '',
    GMAIL_OAUTH_CLIENT_ID: '',
    GMAIL_OAUTH_CLIENT_SECRET: '',
    GMAIL_OAUTH_REFRESH_TOKEN: '',
    GMAIL_SENDER_EMAIL: '',
    APP_BASE_URL: 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev',
  } as MockEnv;
}

function generateTestEmails(count: number, prefix = 'loadtest'): string[] {
  const emails: string[] = [];
  const timestamp = Date.now();
  for (let i = 0; i < count; i++) {
    emails.push(`${prefix}+${timestamp}+${i}@example.invalid`);
  }
  return emails;
}

async function runConcurrentRegistrations(
  env: MockEnv,
  concurrency: number,
  options: {
    onlySendOtp?: boolean;
    onlyVerifyOtp?: boolean;
    includeResend?: boolean;
  } = {}
): Promise<{
  total: number;
  sent: number;
  verified: number;
  failed: number;
  rateLimited: number;
  errors: string[];
  durations: number[];
}> {
  const emails = generateTestEmails(concurrency);
  const results = {
    total: concurrency,
    sent: 0,
    verified: 0,
    failed: 0,
    rateLimited: 0,
    errors: [] as string[],
    durations: [] as number[],
  };

  const sendPromises = emails.map(async (email, index) => {
    const start = Date.now();
    try {
      const sendRequest = createMockRequest({
        email,
        fullName: `Load Test User ${index}`,
        phone: `+91${String(9000000000 + index).slice(-10)}`,
      }, `192.168.1.${index % 255}`);

      const sendContext = createMockContext(sendRequest, env);
      const sendResponse = await sendOtp(sendContext);
      const sendData = await sendResponse.json();

      if (sendResponse.status === 429) {
        results.rateLimited++;
        results.errors.push(`${email}: rate limited on send`);
        return;
      }

      if (!sendData.ok) {
        results.failed++;
        results.errors.push(`${email}: send failed - ${sendData.error || sendData.message}`);
        return;
      }

      results.sent++;
      results.durations.push(Date.now() - start);

      if (options.onlySendOtp) return;
    } catch (err: any) {
      results.failed++;
      results.errors.push(`${email}: exception - ${err.message}`);
    }
  });

  await Promise.all(sendPromises);

  return results;
}

async function runScenario(concurrency: number, label: string) {
  console.log(`\n=== ${label} ===`);
  const env = createMockEnv();
  const result = await runConcurrentRegistrations(env, concurrency, { onlySendOtp: true });
  
  console.log(`Total: ${result.total}`);
  console.log(`Sent: ${result.sent}`);
  console.log(`Failed: ${result.failed}`);
  console.log(`Rate Limited: ${result.rateLimited}`);
  console.log(`Success Rate: ${((result.sent / result.total) * 100).toFixed(2)}%`);
  console.log(`Rate Limit Rate: ${((result.rateLimited / result.total) * 100).toFixed(2)}%`);
  console.log(`Avg Response Time: ${result.durations.length > 0 ? 
    (result.durations.reduce((a, b) => a + b, 0) / result.durations.length).toFixed(2) : 0}ms`);
  
  if (result.errors.length > 0 && result.errors.length <= 10) {
    console.log('Sample Errors:', result.errors.slice(0, 10));
  } else if (result.errors.length > 10) {
    console.log(`Total Errors: ${result.errors.length} (showing first 10):`, result.errors.slice(0, 10));
  }
  
  return result;
}

async function runProviderConfigCheck(env: MockEnv) {
  console.log('\n=== Email Provider Configuration ===');
  const config = getSupabaseAdminConfig(env as any);
  
  console.log(`Supabase Admin Configured: ${!!config}`);
  if (config) {
    console.log(`Supabase URL: ${config.url}`);
    console.log(`Key Format: ${config.keyFormat}`);
  }
  
  const hasResend = Boolean(env.RESEND_API_KEY);
  const hasSendGrid = Boolean(env.SENDGRID_API_KEY);
  const hasGmailOAuth = Boolean(
    env.GMAIL_OAUTH_CLIENT_ID && 
    env.GMAIL_OAUTH_CLIENT_SECRET && 
    env.GMAIL_OAUTH_REFRESH_TOKEN && 
    env.GMAIL_SENDER_EMAIL
  );
  
  console.log(`Resend API Key: ${hasResend ? 'CONFIGURED' : 'NOT CONFIGURED'}`);
  console.log(`SendGrid API Key: ${hasSendGrid ? 'CONFIGURED' : 'NOT CONFIGURED'}`);
  console.log(`Gmail OAuth: ${hasGmailOAuth ? 'CONFIGURED' : 'NOT CONFIGURED'}`);
  
  console.log('\n=== Known Provider Limits (Documentation) ===');
  console.log('Resend:');
  console.log('  - Free tier: 3,000 emails/month, 100 emails/day');
  console.log('  - Pro tier: 50,000 emails/month, burst ~2 emails/second');
  console.log('  - Rate limit: 429 Too Many Requests when exceeded');
  console.log('');
  console.log('Gmail API (OAuth):');
  console.log('  - Daily send limit: 500 emails/day (free), 2,000/day (paid Workspace)');
  console.log('  - Per-user rate limit: ~1 email/second sustained');
  console.log('  - Quota exceeded returns 429 with retry-after header');
  console.log('');
  console.log('Supabase Auth:');
  console.log('  - Email rate limit: ~1 email/second per IP');
  console.log('  - Admin API: 100 requests/10 seconds per project');
  console.log('  - Signup rate limit: varies by plan');
}

async function main() {
  console.log('=================================================================');
  console.log('VIJAY VISUALS — CUSTOMER REGISTRATION LOAD TEST (SIMULATED)');
  console.log('=================================================================');
  console.log('NOTE: This test uses MOCKED providers (test-master-consolidated.ts)');
  console.log('      No real emails are sent. Results reflect local rate limits only.');
  console.log('=================================================================\n');

  const env = createMockEnv();
  await runProviderConfigCheck(env);

  await runScenario(100, '100 Concurrent Signups');
  await runScenario(500, '500 Concurrent Signups');
  await runScenario(1000, '1000 Concurrent Signups');

  console.log('\n=================================================================');
  console.log('LOAD TEST COMPLETE');
  console.log('=================================================================');
  console.log('SUMMARY: All tests use mocked email providers.');
  console.log('Real provider limits (Resend/Gmail/Supabase) require actual credentials.');
  console.log('Configure RESEND_API_KEY or Gmail OAuth for real delivery testing.');
}

main().catch(err => {
  console.error('Load test failed:', err);
  process.exit(1);
});