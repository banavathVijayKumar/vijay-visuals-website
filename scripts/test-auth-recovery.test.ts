// ============================================================================
// VIJAY VISUALS — AUTH RECOVERY REGRESSION TESTS
// Tests the password recovery flow: Supabase email-link path and OTP path.
// Verifies resetToken handling, recovery session detection, and error reporting.
// Pure unit tests — no D1, no Supabase, no network.
// ============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import {
  buildCleanRecoveryReturnUrl,
  captureInitialRecoveryHref,
  completePasswordRecovery,
  completePasswordReset,
  establishRecoverySessionFromUrl,
  extractRecoveryUrlState,
  getInitialRecoveryUrlState,
  hasPendingPasswordRecovery,
  isRecoverySession,
  markPendingPasswordRecovery,
  submitPasswordReset,
  verifyRecoverySession,
  PASSWORD_RECOVERY_INVALID_MESSAGE,
  PASSWORD_UPDATE_FAILED_MESSAGE,
  PASSWORD_UPDATE_INVALID_PASSWORD_MESSAGE,
  PASSWORD_UPDATE_MISMATCH_MESSAGE,
  PENDING_RECOVERY_SESSION_KEY,
  type PasswordRecoveryClient,
  type RecoveryActionResult,
  type CompletePasswordResetResult,
} from '../src/lib/authRecovery';

// ---------------------------------------------------------------------------
// isRecoverySession
// ---------------------------------------------------------------------------

describe('isRecoverySession', () => {
  it('returns true for a valid recovery session with access_token and user.id', () => {
    const session = { access_token: 'abc123', user: { id: 'user-1' } };
    expect(isRecoverySession(session)).toBe(true);
  });

  it('returns false for null', () => {
    expect(isRecoverySession(null)).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(isRecoverySession(undefined)).toBe(false);
  });

  it('returns false for a session without access_token', () => {
    const session = { user: { id: 'user-1' } };
    expect(isRecoverySession(session)).toBe(false);
  });

  it('returns false for a session without user.id', () => {
    const session = { access_token: 'abc123', user: null };
    expect(isRecoverySession(session)).toBe(false);
  });

  it('returns false for a non-object', () => {
    expect(isRecoverySession('not an object')).toBe(false);
    expect(isRecoverySession(42)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// verifyRecoverySession
// ---------------------------------------------------------------------------

describe('verifyRecoverySession', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns true when getSession returns a recovery session', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'tok', user: { id: 'u1' } } },
          error: null,
        }),
      },
    } as unknown as PasswordRecoveryClient;

    const result = await verifyRecoverySession(client);
    expect(result).toBe(true);
  });

  it('returns false when getSession returns null session', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      },
    } as unknown as PasswordRecoveryClient;

    const result = await verifyRecoverySession(client);
    expect(result).toBe(false);
  });

  it('returns false when getSession throws', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockRejectedValue(new Error('network down')),
      },
    } as unknown as PasswordRecoveryClient;

    const result = await verifyRecoverySession(client);
    expect(result).toBe(false);
  });

  it('returns false when getSession returns an error', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: { message: 'session not found' },
        }),
      },
    } as unknown as PasswordRecoveryClient;

    const result = await verifyRecoverySession(client);
    expect(result).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// completePasswordRecovery — Supabase email-link path
// ---------------------------------------------------------------------------

describe('completePasswordRecovery — validation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns NO_CLIENT when client is null', async () => {
    const result = await completePasswordRecovery(null, 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('NO_CLIENT');
  });

  it('returns INVALID_PASSWORD when password is too short', async () => {
    const client = {} as PasswordRecoveryClient;
    const result = await completePasswordRecovery(client, 'abc', 'abc');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_PASSWORD');
    expect(result.message).toBe(PASSWORD_UPDATE_INVALID_PASSWORD_MESSAGE);
  });

  it('returns PASSWORD_MISMATCH when passwords differ', async () => {
    const client = {} as PasswordRecoveryClient;
    const result = await completePasswordRecovery(client, 'password123', 'password456');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('PASSWORD_MISMATCH');
    expect(result.message).toBe(PASSWORD_UPDATE_MISMATCH_MESSAGE);
  });

  it('returns INVALID_RECOVERY_SESSION when no recovery session exists', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        updateUser: vi.fn(),
      },
    } as unknown as PasswordRecoveryClient;

    const result = await completePasswordRecovery(client, 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_RECOVERY_SESSION');
    expect(result.message).toBe(PASSWORD_RECOVERY_INVALID_MESSAGE);
  });
});

describe('completePasswordRecovery — success path', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls updateUser with password and returns SUCCESS on valid recovery session', async () => {
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'tok', user: { id: 'u1' } } },
          error: null,
        }),
        updateUser,
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
    } as unknown as PasswordRecoveryClient;

    const result = await completePasswordRecovery(client, 'password123', 'password123');
    expect(result.ok).toBe(true);
    expect(result.code).toBe('SUCCESS');
    expect(updateUser).toHaveBeenCalledWith({ password: 'password123' });
  });

  it('returns SUCCESS_WITHOUT_REVocation when signOut fails', async () => {
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'tok', user: { id: 'u1' } } },
          error: null,
        }),
        updateUser,
        signOut: vi.fn().mockResolvedValue({ error: new Error('revoke failed') }),
      },
    } as unknown as PasswordRecoveryClient;

    const result = await completePasswordRecovery(client, 'password123', 'password123');
    expect(result.ok).toBe(true);
    expect(result.code).toBe('SUCCESS_WITHOUT_REVOCATION');
  });

  it('returns PROVIDER_ERROR when updateUser returns an error', async () => {
    const updateUser = vi.fn().mockResolvedValue({ error: { message: 'invalid_token' } });
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'tok', user: { id: 'u1' } } },
          error: null,
        }),
        updateUser,
      },
    } as unknown as PasswordRecoveryClient;

    const result = await completePasswordRecovery(client, 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('PROVIDER_ERROR');
    expect(result.message).toBe(PASSWORD_UPDATE_FAILED_MESSAGE);
  });

  it('returns PROVIDER_ERROR when updateUser throws', async () => {
    const updateUser = vi.fn().mockRejectedValue(new Error('network down'));
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'tok', user: { id: 'u1' } } },
          error: null,
        }),
        updateUser,
      },
    } as unknown as PasswordRecoveryClient;

    const result = await completePasswordRecovery(client, 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('PROVIDER_ERROR');
    expect(result.message).toBe(PASSWORD_UPDATE_FAILED_MESSAGE);
  });
});

// ---------------------------------------------------------------------------
// completePasswordReset — OTP server-side path
// ---------------------------------------------------------------------------

describe('completePasswordReset — validation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns INVALID_RESET_TOKEN when token is missing', async () => {
    const result = await completePasswordReset('a@b.com', '', 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_RESET_TOKEN');
  });

  it('returns INVALID_RESET_TOKEN when email is invalid', async () => {
    const result = await completePasswordReset('not-an-email', 'tok', 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_RESET_TOKEN');
  });

  it('returns INVALID_RESET_TOKEN when password is too short', async () => {
    const result = await completePasswordReset('a@b.com', 'tok', 'abc', 'abc');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_RESET_TOKEN');
  });

  it('returns INVALID_RESET_TOKEN when passwords mismatch', async () => {
    const result = await completePasswordReset('a@b.com', 'tok', 'pass123', 'pass456');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_RESET_TOKEN');
  });
});

describe('completePasswordReset — server interaction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns SUCCESS when server accepts the reset', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, message: 'Password updated successfully.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await completePasswordReset(
      'a@b.com',
      'reset-token-123',
      'password123',
      'password123',
      fetchImpl
    );

    expect(result.ok).toBe(true);
    expect(result.code).toBe('SUCCESS');
    expect(fetchImpl).toHaveBeenCalledWith(
      '/api/auth/password/reset-complete',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.com', resetToken: 'reset-token-123', password: 'password123' }),
      })
    );
  });

  it('returns PROVIDER_ERROR when server returns non-ok', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false, message: 'Invalid reset token.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await completePasswordReset(
      'a@b.com',
      'reset-token-123',
      'password123',
      'password123',
      fetchImpl
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe('PROVIDER_ERROR');
  });

  it('returns PROVIDER_ERROR when fetch throws', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('network down'));

    const result = await completePasswordReset(
      'a@b.com',
      'reset-token-123',
      'password123',
      'password123',
      fetchImpl
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe('PROVIDER_ERROR');
  });
});

// ---------------------------------------------------------------------------
// End-to-end scenario: missing reset authorization
// ---------------------------------------------------------------------------

describe('missing/expired reset authorization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('completePasswordReset rejects empty token with INVALID_RESET_TOKEN', async () => {
    const result = await completePasswordReset('a@b.com', '', 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_RESET_TOKEN');
    expect(result.message).toContain('missing');
  });

  it('completePasswordRecovery rejects missing recovery session with INVALID_RECOVERY_SESSION', async () => {
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        updateUser: vi.fn(),
      },
    } as unknown as PasswordRecoveryClient;

    const result = await completePasswordRecovery(client, 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('INVALID_RECOVERY_SESSION');
    expect(result.message).toBe(PASSWORD_RECOVERY_INVALID_MESSAGE);
  });

  it('never misreports provider errors as incorrect password', async () => {
    // A network error during updateUser must NOT produce "Incorrect email or password"
    const updateUser = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'tok', user: { id: 'u1' } } },
          error: null,
        }),
        updateUser,
      },
    } as unknown as PasswordRecoveryClient;

    const result = await completePasswordRecovery(client, 'password123', 'password123');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('PROVIDER_ERROR');
    expect(result.message).not.toContain('Incorrect email or password');
    expect(result.message).not.toContain('incorrect');
  });
});

// ---------------------------------------------------------------------------
// Type assertions
// ---------------------------------------------------------------------------

describe('types', () => {
  it('RecoveryActionResult type includes INVALID_RECOVERY_SESSION', () => {
    const result: RecoveryActionResult = {
      ok: false,
      code: 'INVALID_RECOVERY_SESSION',
      message: 'link expired',
    };
    expect(result.code).toBe('INVALID_RECOVERY_SESSION');
  });

  it('CompletePasswordResetResult type includes INVALID_RESET_TOKEN', () => {
    const result: CompletePasswordResetResult = {
      ok: false,
      code: 'INVALID_RESET_TOKEN',
      message: 'token missing',
    };
    expect(result.code).toBe('INVALID_RESET_TOKEN');
  });
});

// ---------------------------------------------------------------------------
// URL recovery callback parsing, token_hash/code/hash stripping, refresh, expired
// ---------------------------------------------------------------------------

describe('URL recovery parsing & session establishment', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('detects hash-based recovery callback (#access_token=...&type=recovery)', () => {
    const state = extractRecoveryUrlState(
      'https://vijay-visuals-site.pages.dev/#access_token=abc&refresh_token=def&type=recovery'
    );
    expect(state.hasRecoveryParams).toBe(true);
    expect(state.hasHashRecovery).toBe(true);
    expect(state.hasError).toBe(false);
    expect(buildCleanRecoveryReturnUrl('https://vijay-visuals-site.pages.dev/login#access_token=abc&type=recovery')).toBe('/login');
  });

  it('detects query-string token_hash and PKCE code recovery callbacks', () => {
    const tokenHashState = extractRecoveryUrlState(
      'https://vijay-visuals-site.pages.dev/login?token_hash=th_123&type=recovery'
    );
    expect(tokenHashState.hasRecoveryParams).toBe(true);
    expect(tokenHashState.hasQueryRecovery).toBe(true);
    expect(tokenHashState.tokenHash).toBe('th_123');
    expect(
      buildCleanRecoveryReturnUrl('https://vijay-visuals-site.pages.dev/login?token_hash=th_123&type=recovery&lang=te')
    ).toBe('/login?lang=te');

    const pkceState = extractRecoveryUrlState(
      'https://vijay-visuals-site.pages.dev/?code=pkce_abc&type=recovery'
    );
    expect(pkceState.hasRecoveryParams).toBe(true);
    expect(pkceState.pkceCode).toBe('pkce_abc');
  });

  it('detects expired recovery link errors (#error=access_denied&error_code=otp_expired)', () => {
    const state = extractRecoveryUrlState(
      'https://vijay-visuals-site.pages.dev/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
    );
    expect(state.hasError).toBe(true);
    expect(state.isExpired).toBe(true);
    expect(state.hasRecoveryParams).toBe(false);
  });

  it('establishes session from ?token_hash=&type=recovery via verifyOtp and submits password after hash is stripped', async () => {
    const verifyOtp = vi.fn().mockResolvedValue({ error: null });
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    const client: PasswordRecoveryClient = {
      auth: {
        resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
        verifyOtp,
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'rec_tok', user: { id: '33d01166-324a-42ea-9744-077e26fe48d5' } } },
          error: null,
        }),
        updateUser,
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
    };

    const urlState = extractRecoveryUrlState('https://vijay-visuals-site.pages.dev/?token_hash=tok_h1&type=recovery');
    const outcome = await establishRecoverySessionFromUrl(client, urlState);
    expect(outcome.ok).toBe(true);
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'tok_h1', type: 'recovery' });

    // Simulate post-refresh or post-strip state where window.location.hash is empty and resetToken is null
    const submitResult = await submitPasswordReset({
      email: 'vk66278@gmail.com',
      resetToken: null,
      client,
      password: 'NewStrongPassword!2026',
      confirmPassword: 'NewStrongPassword!2026',
    });
    expect(submitResult.ok).toBe(true);
    expect(updateUser).toHaveBeenCalledWith({ password: 'NewStrongPassword!2026' });
  });

  it('blocks direct/unauthenticated reset attempt when no recovery session or resetToken exists', async () => {
    const updateUser = vi.fn();
    const client: PasswordRecoveryClient = {
      auth: {
        resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        updateUser,
      },
    };

    const submitResult = await submitPasswordReset({
      email: '',
      resetToken: null,
      client,
      password: 'NewStrongPassword!2026',
      confirmPassword: 'NewStrongPassword!2026',
    });
    expect(submitResult.ok).toBe(false);
    expect(submitResult.code).toBe('INVALID_RECOVERY_SESSION');
    expect(submitResult.message).toBe(PASSWORD_RECOVERY_INVALID_MESSAGE);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('tracks pending recovery boolean flag cleanly without storing tokens', () => {
    const map = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    expect(hasPendingPasswordRecovery(mockStorage)).toBe(false);
    markPendingPasswordRecovery(mockStorage);
    expect(hasPendingPasswordRecovery(mockStorage)).toBe(true);
    expect(map.get(PENDING_RECOVERY_SESSION_KEY)).toBe('1');
  });

  it('preserves initial recovery hash and expired error parameters captured before URL cleanup', () => {
    captureInitialRecoveryHref(
      'https://vijay-visuals-site.pages.dev/#access_token=rec_preinit&type=recovery'
    );
    const cleanedState = getInitialRecoveryUrlState('https://vijay-visuals-site.pages.dev/');
    expect(cleanedState.hasRecoveryParams).toBe(true);
    expect(cleanedState.hasHashRecovery).toBe(true);

    captureInitialRecoveryHref(
      'https://vijay-visuals-site.pages.dev/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
    );
    const expiredFallbackState = getInitialRecoveryUrlState('https://vijay-visuals-site.pages.dev/');
    expect(expiredFallbackState.hasError).toBe(true);
    expect(expiredFallbackState.isExpired).toBe(true);

    captureInitialRecoveryHref('https://vijay-visuals-site.pages.dev/');
  });
});
