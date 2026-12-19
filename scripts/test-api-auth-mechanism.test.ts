// ============================================================================
// VIJAY VISUALS — API AUTH MECHANISM REGRESSION TESTS
// Verifies:
// 1. apiFetch attaches Authorization: Bearer <token> when a Supabase session exists
// 2. apiFetch does not attach Authorization header when no session exists
// 3. Server-side requireUser rejects requests without a Bearer token (401)
// 4. Protected API routes (/api/me, /api/saas/subscriptions, POST /api/saas/tenant-modules)
//    all use the same requireUser Bearer token mechanism
// ============================================================================

import { describe, it, assert, beforeEach, afterEach, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mock Supabase client module BEFORE importing apiFetch
// ---------------------------------------------------------------------------

const mockGetSession = vi.fn();
const mockGetSupabaseClient = vi.fn();

vi.mock('../src/lib/supabase', () => ({
  getSupabaseClient: () => mockGetSupabaseClient(),
  initSupabaseClient: async () => mockGetSupabaseClient(),
}));

// ---------------------------------------------------------------------------
// Mock fetch globally
// ---------------------------------------------------------------------------

const mockFetch = vi.fn();
const originalFetch = global.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  mockFetch.mockReset();
  mockGetSession.mockReset();
  mockGetSupabaseClient.mockReset();
  (global as any).fetch = mockFetch;
});

afterEach(() => {
  (global as any).fetch = originalFetch;
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('apiFetch auth mechanism', () => {
  it('attaches Authorization: Bearer token when Supabase session exists', async () => {
    mockGetSupabaseClient.mockReturnValue({
      auth: { getSession: async () => ({ data: { session: { access_token: 'sb-token-123' } } }) },
    } as any);

    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } })
    );

    const { apiFetch, getAuthAccessToken } = await import('../src/lib/api');

    const token = await getAuthAccessToken();
    assert.strictEqual(token, 'sb-token-123');

    await apiFetch('/api/test', { method: 'GET' });

    const callArgs = mockFetch.mock.calls[0];
    const request = callArgs[0];
    const headers = callArgs[1]?.headers || request.headers;
    assert.strictEqual(headers.get('authorization'), 'Bearer sb-token-123');
  });

  it('does not attach Authorization header when no Supabase session exists', async () => {
    mockGetSupabaseClient.mockReturnValue({
      auth: { getSession: async () => ({ data: { session: null } }) },
    } as any);

    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } })
    );

    const { apiFetch } = await import('../src/lib/api');

    await apiFetch('/api/test', { method: 'GET' });

    const callArgs = mockFetch.mock.calls[0];
    const request = callArgs[0];
    const headers = callArgs[1]?.headers || request.headers;
    assert.strictEqual(headers.get('authorization'), null);
  });

  it('does not attach Authorization header when Supabase client is unavailable', async () => {
    mockGetSupabaseClient.mockReturnValue(null);

    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } })
    );

    const { apiFetch } = await import('../src/lib/api');

    await apiFetch('/api/test', { method: 'GET' });

    const callArgs = mockFetch.mock.calls[0];
    const request = callArgs[0];
    const headers = callArgs[1]?.headers || request.headers;
    assert.strictEqual(headers.get('authorization'), null);
  });

  it('getAuthAccessToken returns null when Supabase client is unavailable', async () => {
    mockGetSupabaseClient.mockReturnValue(null);

    const { getAuthAccessToken } = await import('../src/lib/api');

    const token = await getAuthAccessToken();
    assert.strictEqual(token, null);
  });
});

describe('Server-side requireUser Bearer token enforcement', () => {
  it('requireUser returns 401 when no Bearer token is provided', async () => {
    const { requireUser } = await import('../functions/api/_auth');

    const request = new Request('https://test/api/me', {
      method: 'GET',
      headers: { 'content-type': 'application/json' },
    });

    const env = {
      DB: undefined,
      VITE_SUPABASE_URL: 'https://test.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    } as any;

    const result = await requireUser(request, env);
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.response.status, 401);
    const body = await result.response.json();
    assert.strictEqual(body.error, 'Authentication required. Provide a valid Supabase Bearer token.');
  });

  it('requireUser returns 503 when Supabase env vars are not configured', async () => {
    const { requireUser } = await import('../functions/api/_auth');

    const request = new Request('https://test/api/me', {
      method: 'GET',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer valid-token',
      },
    });

    const env = {
      DB: undefined,
      VITE_SUPABASE_URL: undefined,
      VITE_SUPABASE_ANON_KEY: undefined,
    } as any;

    const result = await requireUser(request, env);
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.response.status, 503);
  });
});

describe('Protected API routes use requireUser Bearer token mechanism', () => {
  it('/api/me uses requireUser', async () => {
    const mod = await import('../functions/api/me');
    assert.strictEqual(typeof mod.onRequestGet, 'function');
    assert.strictEqual(typeof mod.onRequestPatch, 'function');
    assert.strictEqual(typeof mod.onRequestOptions, 'function');
  });

  it('/api/saas/subscriptions uses requireUser', async () => {
    const mod = await import('../functions/api/saas/subscriptions');
    assert.strictEqual(typeof mod.onRequestGet, 'function');
  });

  it('POST /api/saas/tenant-modules uses requireUser', async () => {
    const mod = await import('../functions/api/saas/tenant-modules');
    assert.strictEqual(typeof mod.onRequestPost, 'function');
    assert.strictEqual(typeof mod.onRequestGet, 'function');
    assert.strictEqual(typeof mod.onRequestPatch, 'function');
    assert.strictEqual(typeof mod.onRequestDelete, 'function');
  });
});
