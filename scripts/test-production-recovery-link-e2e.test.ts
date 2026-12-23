// ============================================================================
// VIJAY VISUALS — PRODUCTION RECOVERY-LINK PATH INTEGRATION TESTS
// Strictly covers the Production-style `delivery: 'recovery_link'` path when
// Resend and Gmail OAuth are not active (kept separate from Preview OTP tests).
// Mocked Supabase endpoints/clients only: no network calls, no secrets, no
// personal accounts, and no Production mutations.
// ============================================================================

import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost as resetRequestEndpoint } from '../functions/api/auth/password/reset-request';
import type { CloudflareEnv, D1Database, PagesContext } from '../functions/api/_shared';
import {
  PASSWORD_RECOVERY_INVALID_MESSAGE,
  PASSWORD_UPDATE_SUCCESS_MESSAGE,
  PENDING_RECOVERY_SESSION_KEY,
  buildCleanRecoveryReturnUrl,
  captureInitialRecoveryHref,
  clearPendingPasswordRecovery,
  establishRecoverySessionFromUrl,
  extractRecoveryUrlState,
  getInitialRecoveryUrlState,
  hasPendingPasswordRecovery,
  markPendingPasswordRecovery,
  requestPasswordReset,
  resolveResetRequestMode,
  submitPasswordReset,
  type CooldownStorage,
  type PasswordRecoveryClient,
} from '../src/lib/authRecovery';

const PROD_ORIGIN = 'https://vijay-visuals-site.pages.dev';
const PROD_BRANCH = 'release/vijay-visuals-37-template-20261205';
const PROD_SUPABASE_URL = 'https://mockprodref.supabase.co';
const TEST_CUSTOMER_EMAIL = 'recovery-link-e2e@example.invalid';

function createMemoryD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  return {
    prepare(sql: string) {
      const bound: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          bound.push(...args);
          return stmt;
        },
        first: async () => (db.prepare(sql).all(...(bound as [])) as any[])[0] ?? null,
        all: async () => ({ results: db.prepare(sql).all(...(bound as [])), success: true }),
        run: async () => {
          const info = db.prepare(sql).run(...(bound as []));
          return {
            success: true,
            meta: { changes: Number(info.changes ?? 0), lastRowId: info.lastInsertRowid },
          };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;
}

function makeProdRecoveryLinkEnv(): CloudflareEnv {
  return {
    DB: createMemoryD1(),
    PASSWORD_RESET_ALLOWED_ORIGINS: PROD_ORIGIN,
    RESEND_API_KEY: '',
    GMAIL_OAUTH_CLIENT_ID: '',
    GMAIL_OAUTH_REFRESH_TOKEN: '',
    GMAIL_SENDER_EMAIL: '',
    SUPABASE_URL: PROD_SUPABASE_URL,
    SUPABASE_ANON_KEY: 'mock_prod_publishable_anon_key_for_tests',
    CF_PAGES_BRANCH: PROD_BRANCH,
  } as CloudflareEnv;
}

function makeProdResetRequest(email: string): Request {
  return new Request(`${PROD_ORIGIN}/api/auth/password/reset-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', host: 'vijay-visuals-site.pages.dev' },
    body: JSON.stringify({ email }),
  });
}

function makeMemoryStorage(): CooldownStorage & { removeItem(key: string): void } {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe('Production delivery: recovery_link E2E integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    captureInitialRecoveryHref(`${PROD_ORIGIN}/`);
  });

  it('dispatches Supabase /auth/v1/recover with server-approved callback and routes UI to forgot link mode', async () => {
    const env = makeProdRecoveryLinkEnv();
    const recoverRequests: Array<{ url: string; body: unknown }> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : (input as Request).url;
        if (url.startsWith(`${PROD_SUPABASE_URL}/auth/v1/recover`)) {
          recoverRequests.push({
            url,
            body: JSON.parse(String(init?.body || '{}')),
          });
          return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response('{}', { status: 500 });
      })
    );

    const result = await requestPasswordReset(
      null,
      TEST_CUSTOMER_EMAIL,
      `${PROD_ORIGIN}/`,
      async (input, init) => {
        expect(input).toBe('/api/auth/password/reset-request');
        const payload = JSON.parse(String(init?.body || '{}'));
        return resetRequestEndpoint({
          request: makeProdResetRequest(payload.email),
          env,
          params: {},
          next: async () => new Response(null, { status: 204 }),
        } as PagesContext);
      }
    );

    expect(result.ok).toBe(true);
    expect(result.delivery).toBe('recovery_link');
    expect(resolveResetRequestMode(result.delivery)).toBe('forgot');
    expect(recoverRequests).toHaveLength(1);
    expect(recoverRequests[0].url).toBe(
      `${PROD_SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(`${PROD_ORIGIN}/`)}`
    );
    expect(recoverRequests[0].body).toEqual({ email: TEST_CUSTOMER_EMAIL });
  });

  it('preserves pre-strip recovery URL hash, handles PASSWORD_RECOVERY event, updates password, and cleans state', async () => {
    const storage = makeMemoryStorage();
    vi.stubGlobal('sessionStorage', storage);

    // 1. Capture URL before Supabase SDK cleans `#access_token=...&type=recovery`
    const initialHref = `${PROD_ORIGIN}/?lang=te#access_token=rec_mock_tok&refresh_token=ref_tok&type=recovery`;
    captureInitialRecoveryHref(initialHref);

    // Simulate SDK stripping the hash immediately after bootstrap
    const postStripHref = `${PROD_ORIGIN}/?lang=te`;
    const capturedState = getInitialRecoveryUrlState(postStripHref);
    expect(capturedState.hasRecoveryParams).toBe(true);
    expect(capturedState.hasHashRecovery).toBe(true);
    expect(capturedState.hasError).toBe(false);

    // 2. Simulate early PASSWORD_RECOVERY listener marking pending recovery
    const authListeners: Array<(event: string, session: unknown) => void> = [];
    const activeSession = { access_token: 'rec_mock_tok', user: { id: 'cust-rec-1' } };
    const subscribe = (cb: (event: string, session: unknown) => void) => {
      authListeners.push(cb);
      cb('PASSWORD_RECOVERY', activeSession);
    };
    subscribe((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        markPendingPasswordRecovery(storage);
      }
    });
    expect(hasPendingPasswordRecovery(storage)).toBe(true);
    expect(storage.getItem(PENDING_RECOVERY_SESSION_KEY)).toBe('1');

    // 3. Submit new password through completePasswordRecovery path (resetToken = null)
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    const signOut = vi.fn().mockResolvedValue({ error: null });
    let currentSession: typeof activeSession | null = activeSession;
    const mockClient: PasswordRecoveryClient = {
      auth: {
        resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
        getSession: vi.fn(async () => ({ data: { session: currentSession }, error: null })),
        updateUser: vi.fn(async (attrs: { password: string }) => {
          currentSession = null;
          return updateUser(attrs);
        }),
        signOut,
      },
    };

    const submitResult = await submitPasswordReset({
      email: TEST_CUSTOMER_EMAIL,
      resetToken: null,
      client: mockClient,
      password: 'NewProdPassword!2026',
      confirmPassword: 'NewProdPassword!2026',
    });

    expect(submitResult.ok).toBe(true);
    expect(submitResult.code).toBe('SUCCESS');
    expect(submitResult.message).toBe(PASSWORD_UPDATE_SUCCESS_MESSAGE);
    expect(updateUser).toHaveBeenCalledWith({ password: 'NewProdPassword!2026' });
    expect(signOut).toHaveBeenCalledWith({ scope: 'others' });

    // 4. Verify cleanup removes pending flag and recovery parameters while retaining non-auth query params
    clearPendingPasswordRecovery();
    expect(hasPendingPasswordRecovery(storage)).toBe(false);
    expect(buildCleanRecoveryReturnUrl(initialHref)).toBe('/?lang=te');
  });

  it('rejects expired recovery callbacks and blocks password update fail-closed', async () => {
    const expiredHref = `${PROD_ORIGIN}/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`;
    captureInitialRecoveryHref(expiredHref);
    const urlState = getInitialRecoveryUrlState(`${PROD_ORIGIN}/`);

    expect(urlState.hasError).toBe(true);
    expect(urlState.isExpired).toBe(true);
    expect(urlState.hasRecoveryParams).toBe(false);

    const updateUser = vi.fn();
    const mockClient: PasswordRecoveryClient = {
      auth: {
        resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
        verifyOtp: vi.fn(),
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        updateUser,
      },
    };

    const sessionEstablish = await establishRecoverySessionFromUrl(mockClient, urlState);
    expect(sessionEstablish).toEqual({ ok: false, attempted: false });

    const submitResult = await submitPasswordReset({
      email: TEST_CUSTOMER_EMAIL,
      resetToken: null,
      client: mockClient,
      password: 'ShouldNotWork!2026',
      confirmPassword: 'ShouldNotWork!2026',
    });
    expect(submitResult.ok).toBe(false);
    expect(submitResult.code).toBe('INVALID_RECOVERY_SESSION');
    expect(submitResult.message).toBe(PASSWORD_RECOVERY_INVALID_MESSAGE);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('blocks reused one-time token_hash links on second open and prevents password update', async () => {
    let tokenConsumed = false;
    let establishedSession: { access_token: string; user: { id: string } } | null = null;
    const updateUser = vi.fn().mockResolvedValue({ error: null });

    const mockClient: PasswordRecoveryClient = {
      auth: {
        resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
        verifyOtp: vi.fn(async ({ token_hash }) => {
          if (tokenConsumed || token_hash !== 'one_time_prod_hash') {
            establishedSession = null;
            return { error: { message: 'Token has expired or is invalid' } };
          }
          tokenConsumed = true;
          establishedSession = { access_token: 'session_from_hash', user: { id: 'cust-rec-2' } };
          return { error: null };
        }),
        getSession: vi.fn(async () => ({ data: { session: establishedSession }, error: null })),
        updateUser,
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
    };

    const linkHref = `${PROD_ORIGIN}/?token_hash=one_time_prod_hash&type=recovery`;
    const firstState = extractRecoveryUrlState(linkHref);
    const firstEstablish = await establishRecoverySessionFromUrl(mockClient, firstState);
    expect(firstEstablish).toEqual({ ok: true, attempted: true });

    // Simulate user signing out / revisiting the already-consumed recovery link
    establishedSession = null;
    const secondEstablish = await establishRecoverySessionFromUrl(mockClient, firstState);
    expect(secondEstablish).toEqual({ ok: false, attempted: true });

    const blockedSubmit = await submitPasswordReset({
      email: TEST_CUSTOMER_EMAIL,
      resetToken: null,
      client: mockClient,
      password: 'ReplayAttempt!2026',
      confirmPassword: 'ReplayAttempt!2026',
    });
    expect(blockedSubmit.ok).toBe(false);
    expect(blockedSubmit.code).toBe('INVALID_RECOVERY_SESSION');
    expect(blockedSubmit.message).toBe(PASSWORD_RECOVERY_INVALID_MESSAGE);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('propagates 429 COOLDOWN_ACTIVE rate-limit from Supabase /auth/v1/recover through server and client', async () => {
    const env = makeProdRecoveryLinkEnv();
    let calls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any) => {
        const url = typeof input === 'string' ? input : (input as Request).url;
        if (url.startsWith(`${PROD_SUPABASE_URL}/auth/v1/recover`)) {
          calls += 1;
          if (calls === 1) {
            return new Response('{}', { status: 200 });
          }
          return new Response(
            JSON.stringify({ msg: 'For security purposes, you can only request this after 60 seconds.' }),
            { status: 429, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response('{}', { status: 500 });
      })
    );

    const callClientReset = () =>
      requestPasswordReset(null, TEST_CUSTOMER_EMAIL, `${PROD_ORIGIN}/`, async (_input, init) => {
        const payload = JSON.parse(String(init?.body || '{}'));
        return resetRequestEndpoint({
          request: makeProdResetRequest(payload.email),
          env,
          params: {},
          next: async () => new Response(null, { status: 204 }),
        } as PagesContext);
      });

    const first = await callClientReset();
    expect(first.ok).toBe(true);
    expect(first.delivery).toBe('recovery_link');

    const rateLimited = await callClientReset();
    expect(rateLimited.ok).toBe(false);
    expect(rateLimited.code).toBe('RATE_LIMITED');
    expect(rateLimited.rateLimitCode).toBe('COOLDOWN');
    expect(rateLimited.remainingSeconds).toBe(60);
    expect(rateLimited.message).toContain('60 seconds');
  });
});
