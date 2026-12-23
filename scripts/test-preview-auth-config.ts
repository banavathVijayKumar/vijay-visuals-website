// Regression coverage for the Preview auth configuration repair.
// Run: npx tsx scripts/test-preview-auth-config.ts
// All provider calls are stubbed; this script sends no email and changes no data.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  PRODUCTION_PAGES_HOST,
  STABLE_PREVIEW_ORIGIN,
  VERIFIED_PREVIEW_SUPABASE_URL,
  isPreviewPagesBuildBranch,
  isPreviewPagesHost,
  isProductionPagesHost,
  isStablePreviewHost,
  isVerifiedPreviewSupabaseUrl,
  normalizeSupabaseProjectRef,
  resolveBrowserSupabaseBootstrap,
  shouldUseRuntimeSupabaseConfig,
} from '../shared/previewAuthConfig';
import {
  KNOWN_STALE_PREVIEW_REF,
  VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  isStalePreviewSupabaseUrl,
  resolveSupabaseBootstrap,
} from '../functions/api/_previewSupabase';
import { onRequestGet as authConfigGet } from '../functions/api/auth/config';
import {
  approvedOrigins,
  configuredSupabase,
  onRequestPost as passwordResetPost,
  serverApprovedCallbackUrl,
} from '../functions/api/auth/password/reset-request';

const PASSWORD_RESET_ALLOWED_ORIGINS = 'PASSWORD_RESET_ALLOWED_ORIGINS';
const BROKEN_ENV = {
  SUPABASE_URL: `https://${KNOWN_STALE_PREVIEW_REF}.supabase.co`,
  VITE_SUPABASE_URL: `https://${KNOWN_STALE_PREVIEW_REF}.supabase.co`,
  SUPABASE_ANON_KEY: 'stale-anon-key-value',
  VITE_SUPABASE_ANON_KEY: 'stale-anon-key-value',
};
const API_CONFIG_ENV = {
  SUPABASE_URL: VERIFIED_PREVIEW_SUPABASE_URL,
  VITE_SUPABASE_URL: VERIFIED_PREVIEW_SUPABASE_URL,
  SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  VITE_SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
};

let passed = 0;
const pending: Promise<void>[] = [];

function test(name: string, fn: () => void | Promise<void>): void {
  pending.push(
    (async () => {
      await fn();
      passed += 1;
      console.log(`PASS ${name}`);
    })()
  );
}

function previewRequest(path = '/'): Request {
  return new Request(`${STABLE_PREVIEW_ORIGIN}${path}`);
}

function fakeDb(): never {
  const statement = {
    bind: () => ({
      async run() {
        return { meta: { changes: 1 } };
      },
      async first() {
        return { hit_count: 1 };
      },
    }),
    async run() {
      return { meta: { changes: 1 } };
    },
  };
  return { prepare: () => statement } as never;
}

function resetRequest(
  origin: string = STABLE_PREVIEW_ORIGIN,
  clientRedirect?: string
): Request {
  return new Request(`${origin}/api/auth/password/reset-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // Synthetic address only; the provider call is stubbed and no mail is sent.
    body: JSON.stringify({
      email: 'preview-reset-test@example.invalid',
      ...(clientRedirect ? { redirectTo: clientRedirect } : {}),
    }),
  });
}

test('stable preview origin and stale project ref are pinned', () => {
  assert.equal(
    STABLE_PREVIEW_ORIGIN,
    'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev'
  );
  assert.equal(KNOWN_STALE_PREVIEW_REF, 'nflqxcrgwxoqvqvbvejsa');
  assert.equal(normalizeSupabaseProjectRef(BROKEN_ENV.SUPABASE_URL), KNOWN_STALE_PREVIEW_REF);
  assert.equal(
    normalizeSupabaseProjectRef(VERIFIED_PREVIEW_SUPABASE_URL),
    'nflqxcrgwxoqvqbveisq'
  );
});

test('server rejects stale Supabase URL and accepts verified project', () => {
  assert.equal(isStalePreviewSupabaseUrl(BROKEN_ENV.VITE_SUPABASE_URL), true);
  assert.equal(isStalePreviewSupabaseUrl(VERIFIED_PREVIEW_SUPABASE_URL), false);
  assert.equal(isVerifiedPreviewSupabaseUrl(VERIFIED_PREVIEW_SUPABASE_URL), true);
  assert.equal(isVerifiedPreviewSupabaseUrl(BROKEN_ENV.VITE_SUPABASE_URL), false);
});

test('preview hosts are detected without relying on build-time config', () => {
  const stableHost = new URL(STABLE_PREVIEW_ORIGIN).hostname;
  assert.equal(isStablePreviewHost(stableHost), true);
  assert.equal(isPreviewPagesHost(stableHost), true);
  assert.equal(isPreviewPagesHost('preview-other-branch.pages.dev'), false);
  assert.equal(isPreviewPagesHost('random123.vijay-visuals-site.pages.dev'), true);
  assert.equal(isPreviewPagesHost('example.com'), false);
  assert.equal(shouldUseRuntimeSupabaseConfig(stableHost), true);
  assert.equal(shouldUseRuntimeSupabaseConfig('example.com'), false);
});

test('production apex host is detected separately from preview hosts', () => {
  assert.equal(PRODUCTION_PAGES_HOST, 'vijay-visuals-site.pages.dev');
  assert.equal(isProductionPagesHost('vijay-visuals-site.pages.dev'), true);
  assert.equal(isProductionPagesHost('VIJAY-VISUALS-SITE.PAGES.DEV'), true);
  assert.equal(isProductionPagesHost('www.vijay-visuals-site.pages.dev'), false);
  assert.equal(isProductionPagesHost('random123.vijay-visuals-site.pages.dev'), false);
  assert.equal(isPreviewPagesHost('vijay-visuals-site.pages.dev'), false);
  assert.equal(shouldUseRuntimeSupabaseConfig('vijay-visuals-site.pages.dev'), true);
});

test('stale build-time values cannot override runtime config on Preview', () => {
  const staleBuild = {
    url: BROKEN_ENV.VITE_SUPABASE_URL,
    anonKey: BROKEN_ENV.VITE_SUPABASE_ANON_KEY,
  };
  const runtime = {
    url: VERIFIED_PREVIEW_SUPABASE_URL,
    anonKey: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  };
  assert.deepEqual(
    resolveBrowserSupabaseBootstrap(
      staleBuild,
      runtime,
      new URL(STABLE_PREVIEW_ORIGIN).hostname
    ),
    runtime
  );
});

test('wrong runtime project fails closed on Preview instead of using build config', () => {
  const build = {
    url: BROKEN_ENV.VITE_SUPABASE_URL,
    anonKey: BROKEN_ENV.VITE_SUPABASE_ANON_KEY,
  };
  const wrongRuntime = {
    url: 'https://wrong-project.supabase.co',
    anonKey: 'wrong-project-anon-key',
  };
  assert.deepEqual(
    resolveBrowserSupabaseBootstrap(
      build,
      wrongRuntime,
      new URL(STABLE_PREVIEW_ORIGIN).hostname
    ),
    { url: '', anonKey: '' }
  );
});

test('non-preview hosts keep valid build-time config', () => {
  const build = { url: 'https://customer-project.supabase.co', anonKey: 'customer-anon-key' };
  const runtime = {
    url: VERIFIED_PREVIEW_SUPABASE_URL,
    anonKey: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  };
  assert.deepEqual(resolveBrowserSupabaseBootstrap(build, runtime, 'example.com'), build);
});

test('production apex host uses its runtime project and ignores baked preview values', () => {
  const bakedPreview = {
    url: VERIFIED_PREVIEW_SUPABASE_URL,
    anonKey: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  };
  const runtimeProduction = {
    url: 'https://glfeuwzaaazeqcbcsckm.supabase.co',
    anonKey: 'sb_publishable_8Spk6bd_wOzD7BD-LRVZdw_wmvNhFU_',
  };
  assert.deepEqual(
    resolveBrowserSupabaseBootstrap(bakedPreview, runtimeProduction, PRODUCTION_PAGES_HOST),
    runtimeProduction
  );
});

test('production apex host fails closed for preview or empty runtime config', () => {
  const bakedPreview = {
    url: VERIFIED_PREVIEW_SUPABASE_URL,
    anonKey: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  };
  assert.deepEqual(
    resolveBrowserSupabaseBootstrap(bakedPreview, bakedPreview, PRODUCTION_PAGES_HOST),
    { url: '', anonKey: '' }
  );
  assert.deepEqual(
    resolveBrowserSupabaseBootstrap(
      bakedPreview,
      { url: '', anonKey: '' },
      PRODUCTION_PAGES_HOST
    ),
    { url: '', anonKey: '' }
  );
});

test('server resolver converts stale env to verified Preview project', () => {
  const resolved = resolveSupabaseBootstrap(BROKEN_ENV);
  assert.equal(resolved.url, VERIFIED_PREVIEW_SUPABASE_URL);
  assert.equal(resolved.anonKey, VERIFIED_PREVIEW_SUPABASE_ANON_KEY);
  assert.equal(resolved.usedPreviewFallback, true);
  assert.equal(isStalePreviewSupabaseUrl(resolved.url), false);
});

test('password reset uses the same bootstrap as /api/auth/config', () => {
  const resolved = configuredSupabase(BROKEN_ENV);
  assert.equal(resolved.url, VERIFIED_PREVIEW_SUPABASE_URL);
  assert.equal(resolved.anonKey, VERIFIED_PREVIEW_SUPABASE_ANON_KEY);
  assert.deepEqual(configuredSupabase(API_CONFIG_ENV), {
    url: VERIFIED_PREVIEW_SUPABASE_URL,
    anonKey: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  });
});

test('login config endpoint serves verified Preview project from stale env', async () => {
  const response = await authConfigGet({
    request: previewRequest('/api/auth/config'),
    env: BROKEN_ENV,
  } as never);
  const data = (await response.json()) as {
    configured?: boolean;
    supabaseUrl?: string;
    supabaseAnonKey?: string;
  };
  assert.equal(response.status, 200);
  assert.equal(data.configured, true);
  assert.equal(data.supabaseUrl, VERIFIED_PREVIEW_SUPABASE_URL);
  assert.equal(data.supabaseAnonKey, VERIFIED_PREVIEW_SUPABASE_ANON_KEY);
});

test('server resolver overrides legacy mismatched Preview URL on Preview requests while preserving Production', async () => {
  const mismatchedPreviewEnv = {
    VITE_SUPABASE_URL: 'https://glfeuwzaaazeqcbcsckm.supabase.co',
    VITE_SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  };

  const resolvedPreview = resolveSupabaseBootstrap(
    mismatchedPreviewEnv,
    previewRequest('/api/auth/config')
  );
  assert.equal(resolvedPreview.url, VERIFIED_PREVIEW_SUPABASE_URL);
  assert.equal(resolvedPreview.anonKey, VERIFIED_PREVIEW_SUPABASE_ANON_KEY);
  assert.equal(resolvedPreview.usedPreviewFallback, true);

  const response = await authConfigGet({
    request: previewRequest('/api/auth/config'),
    env: mismatchedPreviewEnv,
  } as never);
  const data = (await response.json()) as {
    configured?: boolean;
    supabaseUrl?: string;
    supabaseAnonKey?: string;
  };
  assert.equal(response.status, 200);
  assert.equal(data.configured, true);
  assert.equal(data.supabaseUrl, VERIFIED_PREVIEW_SUPABASE_URL);
  assert.equal(data.supabaseAnonKey, VERIFIED_PREVIEW_SUPABASE_ANON_KEY);

  const productionEnv = {
    VITE_SUPABASE_URL: 'https://glfeuwzaaazeqcbcsckm.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'prod-anon-key-placeholder-1234567890',
  };
  const resolvedProd = resolveSupabaseBootstrap(
    productionEnv,
    new Request('https://vijay-visuals-site.pages.dev/api/auth/config')
  );
  assert.equal(resolvedProd.url, 'https://glfeuwzaaazeqcbcsckm.supabase.co');
  assert.equal(resolvedProd.anonKey, 'prod-anon-key-placeholder-1234567890');
  assert.equal(resolvedProd.usedPreviewFallback, false);

  const resolvedProdFromPagesEnv = resolveSupabaseBootstrap({
    ...productionEnv,
    CF_PAGES_BRANCH: 'release/vijay-visuals-37-template-20261205',
    CF_PAGES_URL: 'https://42d012fa.vijay-visuals-site.pages.dev',
  });
  assert.equal(resolvedProdFromPagesEnv.url, 'https://glfeuwzaaazeqcbcsckm.supabase.co');
  assert.equal(resolvedProdFromPagesEnv.usedPreviewFallback, false);
});

test('exact stable Preview host uses code-level allowlist with no env var', () => {
  const env = {};
  assert.deepEqual(approvedOrigins(env, previewRequest()), [STABLE_PREVIEW_ORIGIN]);
  assert.equal(serverApprovedCallbackUrl(env, previewRequest()), `${STABLE_PREVIEW_ORIGIN}/`);
});

test('exact stable Preview host ignores every configured env origin', () => {
  const env = {
    [PASSWORD_RESET_ALLOWED_ORIGINS]: [
      'https://vijay-visuals-site.pages.dev',
      STABLE_PREVIEW_ORIGIN,
      'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev.evil.example',
      `${STABLE_PREVIEW_ORIGIN}/callback`,
      'http://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev',
    ].join(','),
  };
  assert.deepEqual(approvedOrigins(env, previewRequest()), [STABLE_PREVIEW_ORIGIN]);
  assert.equal(serverApprovedCallbackUrl(env, previewRequest()), `${STABLE_PREVIEW_ORIGIN}/`);
});

test('arbitrary Preview host is rejected even with stable origin configured', () => {
  const env = { [PASSWORD_RESET_ALLOWED_ORIGINS]: STABLE_PREVIEW_ORIGIN };
  const request = new Request('https://preview-other-branch.pages.dev/');
  assert.deepEqual(approvedOrigins(env, request), []);
  assert.equal(serverApprovedCallbackUrl(env, request), '');
});

test('lookalike stable Preview host is rejected', () => {
  const env = { [PASSWORD_RESET_ALLOWED_ORIGINS]: STABLE_PREVIEW_ORIGIN };
  const request = new Request(`${STABLE_PREVIEW_ORIGIN}.evil.example/`);
  assert.deepEqual(approvedOrigins(env, request), []);
  assert.equal(serverApprovedCallbackUrl(env, request), '');
});

test('non-Preview host remains env-driven when its origin is approved', () => {
  const productionOrigin = 'https://vijay-visuals-site.pages.dev';
  const env = { [PASSWORD_RESET_ALLOWED_ORIGINS]: productionOrigin };
  const request = new Request(productionOrigin);
  assert.deepEqual(approvedOrigins(env, request), [productionOrigin]);
  assert.equal(serverApprovedCallbackUrl(env, request), `${productionOrigin}/`);
});

test('non-Preview host fails closed when request origin is unapproved', () => {
  const env = { [PASSWORD_RESET_ALLOWED_ORIGINS]: 'https://unapproved.example' };
  const request = new Request('https://vijay-visuals-site.pages.dev/');
  assert.deepEqual(approvedOrigins(env, request), []);
  assert.equal(serverApprovedCallbackUrl(env, request), '');
});

test('forgot-password targets verified project, ignores client redirect, and rejects bad hosts', async () => {
  const originalFetch = globalThis.fetch;
  const captured: Array<{ url: string; body: { email?: string; redirect_to?: string; to?: string; subject?: string } }> = [];
  let gmailCallCount = 0;

  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    let body: any = {};
    try {
      body = init?.body ? JSON.parse(String(init.body)) : {};
    } catch {
      // Non-JSON body (e.g. URL-encoded form) — ignore body content
    }

    // Gmail OAuth token exchange
    if (url.includes('oauth2.googleapis.com/token') && !url.includes('tokeninfo')) {
      gmailCallCount++;
      return new Response(JSON.stringify({ access_token: 'ya29.mock_access_token', expires_in: 3600 }), { status: 200 });
    }

    // Google OAuth tokeninfo verification (called by _gmailOAuth.ts verifyGmailAccessToken)
    if (url.includes('oauth2.googleapis.com/tokeninfo')) {
      gmailCallCount++;
      return new Response(JSON.stringify({
        email: 'preview-sender@example.com',
        email_verified: true,
        aud: 'mock_client_id',
        azp: 'mock_client_id',
        scope: 'https://www.googleapis.com/auth/gmail.send',
        expires_in: 3600
      }), { status: 200 });
    }

    // Google userinfo (legacy endpoint, kept for compatibility)
    if (url.includes('googleapis.com/oauth2/v3/userinfo')) {
      gmailCallCount++;
      return new Response(JSON.stringify({ email: 'preview-sender@example.com', email_verified: true }), { status: 200 });
    }

    // Gmail send message
    if (url.includes('gmail.googleapis.com/gmail/v1/users/me/messages/send')) {
      gmailCallCount++;
      captured.push({ url, body: { to: body.to, subject: body.subject } });
      return new Response(JSON.stringify({ id: 'mock_message_id' }), { status: 200 });
    }

    captured.push({ url, body });
    return new Response(null, { status: 200 });
  }) as typeof fetch;

  try {
    // No PASSWORD_RESET_ALLOWED_ORIGINS is needed on the exact stable Preview host.
    const goodEnv = {
      ...BROKEN_ENV,
      DB: fakeDb(),
      GMAIL_OAUTH_CLIENT_ID: 'mock_client_id',
      GMAIL_OAUTH_CLIENT_SECRET: 'mock_client_secret',
      GMAIL_OAUTH_REFRESH_TOKEN: '1//mock_refresh_token',
      GMAIL_SENDER_EMAIL: 'preview-sender@example.com',
    } as never;
    const goodResponse = await passwordResetPost({
      request: resetRequest(STABLE_PREVIEW_ORIGIN, 'https://attacker.example/steal'),
      env: goodEnv,
    } as never);
    assert.equal(goodResponse.status, 200);
    const goodData = await goodResponse.json() as { ok?: boolean; code?: string };
    assert.equal(goodData.ok, true);
    assert.equal(goodData.code, 'SUCCESS');
    assert.equal(gmailCallCount, 3); // token exchange + userinfo + send

    const previewAttackEnv = {
      ...BROKEN_ENV,
      [PASSWORD_RESET_ALLOWED_ORIGINS]: STABLE_PREVIEW_ORIGIN,
      DB: fakeDb(),
    } as never;
    const previewAttack = await passwordResetPost({
      request: resetRequest('https://preview-other-branch.pages.dev'),
      env: previewAttackEnv,
    } as never);
    assert.equal(previewAttack.status, 503);
    assert.equal(
      (await previewAttack.json() as { code?: string }).code,
      'PROVIDER_UNAVAILABLE'
    );

    const lookalikeAttack = await passwordResetPost({
      request: resetRequest(`${STABLE_PREVIEW_ORIGIN}.evil.example`),
      env: previewAttackEnv,
    } as never);
    assert.equal(lookalikeAttack.status, 503);
    assert.equal(
      (await lookalikeAttack.json() as { code?: string }).code,
      'PROVIDER_UNAVAILABLE'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('browser source excludes stale ref and server reset source uses shared resolver', async () => {
  const supabaseSource = await readFile(
    new URL('../src/lib/supabase.ts', import.meta.url),
    'utf8'
  );
  const sharedSource = await readFile(
    new URL('../shared/previewAuthConfig.ts', import.meta.url),
    'utf8'
  );
  const resetSource = await readFile(
    new URL('../functions/api/auth/password/reset-request.ts', import.meta.url),
    'utf8'
  );
  const viteSource = await readFile(
    new URL('../vite.config.ts', import.meta.url),
    'utf8'
  );
  assert.equal(supabaseSource.includes(KNOWN_STALE_PREVIEW_REF), false);
  assert.equal(sharedSource.includes(KNOWN_STALE_PREVIEW_REF), false);
  assert.match(supabaseSource, /shouldUseRuntimeSupabaseConfig\(browserHostname\)/);
  assert.match(supabaseSource, /resolveBrowserSupabaseBootstrap\(/);
  assert.equal(resetSource.includes('env.SUPABASE_URL || env.VITE_SUPABASE_URL'), false);
  assert.match(resetSource, /resolveSupabaseBootstrap\(env/);
  assert.match(resetSource, /isStablePreviewHost\(hostname\)/);
  assert.match(resetSource, /new URL\(request\.url\)\.hostname/);
  assert.equal(/body\?\.redirectTo|body\.redirectTo/.test(resetSource), false);
  assert.match(viteSource, /hasStaleBuildRef/);
  assert.match(viteSource, /VERIFIED_PREVIEW_SUPABASE_URL/);
  assert.match(viteSource, /isPreviewPagesBuildBranch/);
});

test('build-time Pages branch guard treats release branch as Production and isolates Preview branches', () => {
  assert.equal(isPreviewPagesBuildBranch('1', 'release/vijay-visuals-37-template-20261205'), false);
  assert.equal(isPreviewPagesBuildBranch('1', 'main'), false);
  assert.equal(isPreviewPagesBuildBranch('1', 'master'), false);
  assert.equal(isPreviewPagesBuildBranch('1', 'preview/vijay-visuals-p0-safe-20261126'), true);
  assert.equal(isPreviewPagesBuildBranch('', 'preview/vijay-visuals-p0-safe-20261126'), false);
});

test('dedicated Production deployment hash alias uses Production Supabase while Preview alias stays isolated', async () => {
  const productionEnv = {
    CF_PAGES_BRANCH: 'release/vijay-visuals-37-template-20261205',
    SUPABASE_URL: 'https://glfeuwzaaazeqcbcsckm.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_8Spk6bd_wOzD7BD-LRVZdw_wmvNhFU_',
  };
  const hashAliasReq = new Request('https://10a40c63.vijay-visuals-site.pages.dev/api/auth/config');
  const resolvedProdHash = resolveSupabaseBootstrap(productionEnv, hashAliasReq);
  assert.equal(resolvedProdHash.url, 'https://glfeuwzaaazeqcbcsckm.supabase.co');
  assert.equal(resolvedProdHash.usedPreviewFallback, false);

  const authResp = await authConfigGet({
    request: hashAliasReq,
    env: productionEnv,
  } as never);
  const authJson = (await authResp.json()) as {
    configured?: boolean;
    environment?: string;
    supabaseUrl?: string;
    supabaseAnonKey?: string;
  };
  assert.equal(authResp.status, 200);
  assert.equal(authJson.configured, true);
  assert.equal(authJson.environment, 'production');
  assert.equal(authJson.supabaseUrl, 'https://glfeuwzaaazeqcbcsckm.supabase.co');

  assert.deepEqual(
    resolveBrowserSupabaseBootstrap(
      { url: '', anonKey: '' },
      { url: authJson.supabaseUrl || '', anonKey: authJson.supabaseAnonKey || '' },
      '10a40c63.vijay-visuals-site.pages.dev',
      authJson.environment
    ),
    {
      url: 'https://glfeuwzaaazeqcbcsckm.supabase.co',
      anonKey: 'sb_publishable_8Spk6bd_wOzD7BD-LRVZdw_wmvNhFU_',
    }
  );

  // Stable Preview alias remains strictly pinned to Preview even if release branch env leaks.
  const previewLeak = resolveSupabaseBootstrap(productionEnv, previewRequest('/api/auth/config'));
  assert.equal(previewLeak.url, VERIFIED_PREVIEW_SUPABASE_URL);
  assert.equal(previewLeak.usedPreviewFallback, true);
});

await Promise.all(pending);
console.log(`PASS preview auth config regression tests: ${passed}/20`);
