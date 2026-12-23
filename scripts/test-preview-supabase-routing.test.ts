// ============================================================================
// VIJAY VISUALS — PREVIEW SUPABASE ROUTING REGRESSION TESTS
// Verifies Production vs Preview Supabase resolution for Cloudflare Pages.
// Production and Preview deployments both use 8-hex hash URLs, so the Cloudflare
// Pages branch is the authoritative tiebreaker. Pure unit tests — no D1, no
// Supabase, no network.
// ============================================================================

import { describe, it, expect } from 'vitest';
import {
  classifyPagesHost,
  resolveSupabaseBootstrap,
  VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  withResolvedSupabaseEnv,
} from '../functions/api/_previewSupabase';

// ---------------------------------------------------------------------------
// Test helper
// ---------------------------------------------------------------------------

const PREVIEW_URL = 'https://nflqxcrgwxoqvqbveisq.supabase.co';
const PRODUCTION_URL = 'https://glfeuwzaaazeqcbcsckm.supabase.co';
const STALE_PREVIEW_URL = 'https://nflqxcrgwxoqvqvbvejsa.supabase.co';
const PREVIEW_BRANCH = 'preview-saas-lifecycle-20261218n';
const PRODUCTION_BRANCH = 'release/vijay-visuals-37-template-20261205';
const PREVIEW_HASH = '0d5591d0';
const PRODUCTION_HASH = 'fc8c308d';
const STABLE_PREVIEW_HOST = 'preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
const PRODUCTION_APEX = 'vijay-visuals-site.pages.dev';
const PREVIEW_BRANCH_HOST = 'preview-saas-lifecycle-20261218n.vijay-visuals-site.pages.dev';
const PRODUCTION_BRANCH_HOST = 'release-vijay-visuals-37-template-20261205.vijay-visuals-site.pages.dev';

const PROD_ANON_KEY = 'sb_publishable_prod_key_1234567890';

function bootstrapFor(
  hostname: string | undefined,
  envOverrides: Record<string, string | undefined> = {}
) {
  const env = {
    SUPABASE_URL: undefined,
    VITE_SUPABASE_URL: undefined,
    SUPABASE_ANON_KEY: undefined,
    VITE_SUPABASE_ANON_KEY: undefined,
    APP_BASE_URL: undefined,
    CF_PAGES_URL: undefined,
    CF_PAGES_BRANCH: undefined,
    ...envOverrides,
  };
  const requestOrHost = hostname ? new Request(`https://${hostname}/`) : undefined;
  return resolveSupabaseBootstrap(env, requestOrHost);
}

function expectEmpty(result: ReturnType<typeof bootstrapFor>) {
  expect(result.url).toBe('');
  expect(result.anonKey).toBe('');
  expect(result.usedPreviewFallback).toBe(false);
}

function expectAmbiguous(result: ReturnType<typeof bootstrapFor>) {
  expectEmpty(result);
  expect(result.mode).toBe('ambiguous');
}

// ---------------------------------------------------------------------------
// Production hash + production branch
// ---------------------------------------------------------------------------

describe('Production hash routing — branch is authoritative', () => {
  it('resolves Production for fc8c308d + release branch with production env', () => {
    const result = bootstrapFor(`${PRODUCTION_HASH}.vijay-visuals-site.pages.dev`, {
      CF_PAGES_BRANCH: PRODUCTION_BRANCH,
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.anonKey).toBe(PROD_ANON_KEY);
    expect(result.mode).toBe('production');
    expect(result.usedPreviewFallback).toBe(false);
  });

  it('fails closed (never Preview) for a production hash with stale Preview env', () => {
    const result = bootstrapFor(`${PRODUCTION_HASH}.vijay-visuals-site.pages.dev`, {
      CF_PAGES_BRANCH: PRODUCTION_BRANCH,
      SUPABASE_URL: STALE_PREVIEW_URL,
      SUPABASE_ANON_KEY: 'stale-anon-key',
    });
    expectEmpty(result);
    expect(result.mode).toBe('production');
    expect(result.reason).toBe('production-environment-not-configured');
  });

  it('resolves Production for the production apex + release branch', () => {
    const result = bootstrapFor(PRODUCTION_APEX, {
      CF_PAGES_BRANCH: PRODUCTION_BRANCH,
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.mode).toBe('production');
    expect(result.usedPreviewFallback).toBe(false);
  });

  it('resolves Production for a known production branch host + release branch', () => {
    const result = bootstrapFor(PRODUCTION_BRANCH_HOST, {
      CF_PAGES_BRANCH: PRODUCTION_BRANCH,
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.mode).toBe('production');
  });
});

// ---------------------------------------------------------------------------
// Preview hash + preview branch
// ---------------------------------------------------------------------------

describe('Preview hash routing — branch is authoritative', () => {
  it('rejects Preview when the env credentials are Production (no fallback)', () => {
    const result = bootstrapFor(`${PREVIEW_HASH}.vijay-visuals-site.pages.dev`, {
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
    });
    expectEmpty(result);
    expect(result.mode).toBe('preview');
    expect(result.reason).toBe('preview-credentials-missing-or-mismatched');
  });

  it('resolves Preview for 0d5591d0 + preview branch with verified Preview env', () => {
    const result = bootstrapFor(`${PREVIEW_HASH}.vijay-visuals-site.pages.dev`, {
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
      SUPABASE_URL: PREVIEW_URL,
      SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.anonKey).toBe(VERIFIED_PREVIEW_SUPABASE_ANON_KEY);
    expect(result.mode).toBe('preview');
    expect(result.usedPreviewFallback).toBe(false);
  });

  it('rejects Preview when the URL is verified but the anon key differs', () => {
    const result = bootstrapFor(`${PREVIEW_HASH}.vijay-visuals-site.pages.dev`, {
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
      SUPABASE_URL: PREVIEW_URL,
      SUPABASE_ANON_KEY: 'wrong-preview-anon-key',
    });
expectEmpty(result);
    expect(result.mode).toBe('preview');
    expect(result.reason).toBe('preview-anon-key-mismatch');
  });

  it('rejects Preview when the anon key is missing', () => {
    const result = bootstrapFor(`${PREVIEW_HASH}.vijay-visuals-site.pages.dev`, {
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
      SUPABASE_URL: PREVIEW_URL,
      SUPABASE_ANON_KEY: '',
    });
    expectEmpty(result);
    expect(result.mode).toBe('preview');
    expect(result.reason).toBe('preview-credentials-missing');
  });

  it('resolves Preview for the stable alias + preview branch', () => {
    const result = bootstrapFor(STABLE_PREVIEW_HOST, {
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
      SUPABASE_URL: PREVIEW_URL,
      SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.mode).toBe('preview');
  });

  it('resolves Preview for a preview branch host + preview branch', () => {
    const result = bootstrapFor(PREVIEW_BRANCH_HOST, {
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
      SUPABASE_URL: PREVIEW_URL,
      SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.mode).toBe('preview');
  });
});

// ---------------------------------------------------------------------------
// Ambiguous / fail-closed combinations
// ---------------------------------------------------------------------------

describe('Ambiguous host+branch combinations fail closed', () => {
  it('rejects the stable alias when the branch says production', () => {
    expectAmbiguous(
      bootstrapFor(STABLE_PREVIEW_HOST, {
        CF_PAGES_BRANCH: PRODUCTION_BRANCH,
        SUPABASE_URL: PRODUCTION_URL,
        SUPABASE_ANON_KEY: PROD_ANON_KEY,
      })
    );
  });

  it('rejects the production apex when the branch says preview', () => {
    expectAmbiguous(
      bootstrapFor(PRODUCTION_APEX, {
        CF_PAGES_BRANCH: PREVIEW_BRANCH,
        SUPABASE_URL: PRODUCTION_URL,
        SUPABASE_ANON_KEY: PROD_ANON_KEY,
      })
    );
  });

  it('rejects a hash host without a branch', () => {
    expectAmbiguous(bootstrapFor(`${PRODUCTION_HASH}.vijay-visuals-site.pages.dev`));
  });

  it('rejects an unknown Pages host without a branch', () => {
    expectAmbiguous(bootstrapFor('unknown-preview.vijay-visuals-site.pages.dev'));
  });

  it('rejects an unknown Pages host with a preview branch', () => {
    expectAmbiguous(
      bootstrapFor('unknown-preview.vijay-visuals-site.pages.dev', {
        CF_PAGES_BRANCH: PREVIEW_BRANCH,
      })
    );
  });

  it('rejects an unknown Pages host with a production branch', () => {
    expectAmbiguous(
      bootstrapFor('unknown-production.vijay-visuals-site.pages.dev', {
        CF_PAGES_BRANCH: PRODUCTION_BRANCH,
      })
    );
  });
});

// ---------------------------------------------------------------------------
// Non-Pages hosts (custom domains)
// ---------------------------------------------------------------------------

describe('Non-Pages custom domains', () => {
  it('resolves Production for a custom domain + production branch', () => {
    const result = bootstrapFor('www.example.com', {
      CF_PAGES_BRANCH: PRODUCTION_BRANCH,
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.mode).toBe('production');
  });

  it('fails closed for a custom domain + preview branch', () => {
    expectAmbiguous(
      bootstrapFor('www.example.com', {
        CF_PAGES_BRANCH: PREVIEW_BRANCH,
      })
    );
  });
});

describe('withResolvedSupabaseEnv fail-closed behavior', () => {
  it('clears credentials for an ambiguous production/preview host+branch', () => {
    const env = {
      SUPABASE_URL: PRODUCTION_URL,
      VITE_SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
      VITE_SUPABASE_ANON_KEY: PROD_ANON_KEY,
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
    };
    const resolved = withResolvedSupabaseEnv(
      env,
      new Request('https://vijay-visuals-site.pages.dev/')
    );
    expect(resolved.SUPABASE_URL).toBe('');
    expect(resolved.VITE_SUPABASE_URL).toBe('');
    expect(resolved.SUPABASE_ANON_KEY).toBe('');
    expect(resolved.VITE_SUPABASE_ANON_KEY).toBe('');
  });

  it('keeps production credentials for a production hash host with its production branch', () => {
    const env = {
      SUPABASE_URL: PRODUCTION_URL,
      VITE_SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
      VITE_SUPABASE_ANON_KEY: PROD_ANON_KEY,
      CF_PAGES_BRANCH: PRODUCTION_BRANCH,
    };
    const resolved = withResolvedSupabaseEnv(
      env,
      new Request(`https://${PRODUCTION_HASH}.vijay-visuals-site.pages.dev/`)
    );
    expect(resolved.SUPABASE_URL).toBe(PRODUCTION_URL);
    expect(resolved.SUPABASE_ANON_KEY).toBe(PROD_ANON_KEY);
  });

  it('fails closed with neither request host nor branch (no URL heuristic)', () => {
    const productionEnv = {
      SUPABASE_URL: PRODUCTION_URL,
      VITE_SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
      VITE_SUPABASE_ANON_KEY: PROD_ANON_KEY,
    };
    expectAmbiguous(resolveSupabaseBootstrap(productionEnv));

    const staleEnv = {
      SUPABASE_URL: STALE_PREVIEW_URL,
      VITE_SUPABASE_URL: STALE_PREVIEW_URL,
      SUPABASE_ANON_KEY: 'stale',
      VITE_SUPABASE_ANON_KEY: 'stale',
    };
    expectAmbiguous(resolveSupabaseBootstrap(staleEnv));
  });

  it('resolves Production from the production branch when no host is available', () => {
    const result = resolveSupabaseBootstrap({
      SUPABASE_URL: PRODUCTION_URL,
      VITE_SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
      VITE_SUPABASE_ANON_KEY: PROD_ANON_KEY,
      CF_PAGES_BRANCH: PRODUCTION_BRANCH,
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.anonKey).toBe(PROD_ANON_KEY);
    expect(result.mode).toBe('production');
  });

  it('resolves Preview from the preview branch only with verified Preview credentials', () => {
    const result = resolveSupabaseBootstrap({
      SUPABASE_URL: PREVIEW_URL,
      VITE_SUPABASE_URL: PREVIEW_URL,
      SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
      VITE_SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.mode).toBe('preview');
  });

  it('rejects Preview from a preview branch when the env credentials are Production', () => {
    const result = resolveSupabaseBootstrap({
      SUPABASE_URL: PRODUCTION_URL,
      VITE_SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: PROD_ANON_KEY,
      VITE_SUPABASE_ANON_KEY: PROD_ANON_KEY,
      CF_PAGES_BRANCH: PREVIEW_BRANCH,
    });
    expectEmpty(result);
    expect(result.mode).toBe('preview');
  });
});

// ---------------------------------------------------------------------------
// Classifier unit coverage
// ---------------------------------------------------------------------------

describe('classifyPagesHost', () => {
  it('classifies production and preview hash hosts by branch', () => {
    expect(classifyPagesHost(`${PRODUCTION_HASH}.vijay-visuals-site.pages.dev`, PRODUCTION_BRANCH).mode).toBe('production');
    expect(classifyPagesHost(`${PREVIEW_HASH}.vijay-visuals-site.pages.dev`, PREVIEW_BRANCH).mode).toBe('preview');
    expect(classifyPagesHost(`${PRODUCTION_HASH}.vijay-visuals-site.pages.dev`).mode).toBe('ambiguous');
  });

  it('classifies the apex, stable alias, and branch hosts', () => {
    expect(classifyPagesHost(PRODUCTION_APEX, PRODUCTION_BRANCH).mode).toBe('production');
    expect(classifyPagesHost(STABLE_PREVIEW_HOST, PREVIEW_BRANCH).mode).toBe('preview');
    expect(classifyPagesHost(PRODUCTION_BRANCH_HOST, PRODUCTION_BRANCH).mode).toBe('production');
    expect(classifyPagesHost(PREVIEW_BRANCH_HOST, PREVIEW_BRANCH).mode).toBe('preview');
  });
});