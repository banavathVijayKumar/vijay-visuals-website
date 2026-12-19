// ============================================================================
// VIJAY VISUALS — PREVIEW SUPABASE ROUTING REGRESSION TESTS
// Verifies Preview vs Production Supabase resolution for Cloudflare Pages.
// Pure unit tests — no D1, no Supabase, no network.
// ============================================================================

import { describe, it, expect } from 'vitest';
import { resolveSupabaseBootstrap } from '../functions/api/_previewSupabase';

// ---------------------------------------------------------------------------
// Test helper
// ---------------------------------------------------------------------------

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

const PREVIEW_URL = 'https://nflqxcrgwxoqvqbveisq.supabase.co';
const PRODUCTION_URL = 'https://glfeuwzaaazeqcbcsckm.supabase.co';

// ---------------------------------------------------------------------------
// fc8c308d.vijay-visuals-site.pages.dev + master → Preview
// ---------------------------------------------------------------------------

describe('Preview deployment routing — fc8c308d alias + master branch', () => {
  it('resolves Preview Supabase when hostname is a non-stable preview Pages host and branch is master', () => {
    const result = bootstrapFor('fc8c308d.vijay-visuals-site.pages.dev', {
      CF_PAGES_BRANCH: 'master',
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.usedPreviewFallback).toBe(true);
  });

  it('does not fall back to Production Supabase', () => {
    const result = bootstrapFor('fc8c308d.vijay-visuals-site.pages.dev', {
      CF_PAGES_BRANCH: 'master',
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: 'sb_publishable_prod_key_1234567890',
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.usedPreviewFallback).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Stable Preview alias + master → Preview
// ---------------------------------------------------------------------------

describe('Stable Preview alias routing', () => {
  it('resolves Preview Supabase for stable alias + master branch', () => {
    const result = bootstrapFor('preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev', {
      CF_PAGES_BRANCH: 'master',
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.usedPreviewFallback).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Production hostname + Production branch → Production
// ---------------------------------------------------------------------------

describe('Production routing', () => {
  it('resolves Production Supabase for Production hostname + Production branch', () => {
    const result = bootstrapFor('vijay-visuals-site.pages.dev', {
      CF_PAGES_BRANCH: 'master',
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: 'sb_publishable_prod_key_1234567890',
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.usedPreviewFallback).toBe(false);
  });

  it('resolves Production Supabase for Production apex + main branch', () => {
    const result = bootstrapFor('vijay-visuals-site.pages.dev', {
      CF_PAGES_BRANCH: 'main',
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: 'sb_publishable_prod_key_1234567890',
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.usedPreviewFallback).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Fail closed: unknown/ambiguous Preview configuration
// ---------------------------------------------------------------------------

describe('Fail-closed behavior', () => {
  it('resolves Preview Supabase for unknown *.vijay-visuals-site.pages.dev host + master (Pages preview host)', () => {
    const result = bootstrapFor('unknown-preview.vijay-visuals-site.pages.dev', {
      CF_PAGES_BRANCH: 'master',
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.usedPreviewFallback).toBe(true);
  });

  it('resolves Production Supabase for non-Pages hostname when Production URL is configured in env', () => {
    const result = bootstrapFor('example.com', {
      CF_PAGES_BRANCH: 'master',
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: 'sb_publishable_prod_key_1234567890',
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.usedPreviewFallback).toBe(false);
  });

  it('does not use stale Preview URL even if provided as env var', () => {
    const result = bootstrapFor('fc8c308d.vijay-visuals-site.pages.dev', {
      CF_PAGES_BRANCH: 'master',
      SUPABASE_URL: 'https://nflqxcrgwxoqvqvbvejsa.supabase.co',
      SUPABASE_ANON_KEY: 'sb_publishable_stale_key_1234567890',
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.url).not.toContain('nflqxcrgwxoqvqvbvejsa');
  });
});

// ---------------------------------------------------------------------------
// Hostname detection edge cases
// ---------------------------------------------------------------------------

describe('Hostname detection edge cases', () => {
  it('treats *.vijay-visuals-site.pages.dev as Preview Pages host', () => {
    const result = bootstrapFor('some-deploy-preview.vijay-visuals-site.pages.dev', {
      CF_PAGES_BRANCH: 'master',
    });
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.usedPreviewFallback).toBe(true);
  });

  it('treats non-Pages hostname with Production URL as Production', () => {
    const result = bootstrapFor('example.com', {
      CF_PAGES_BRANCH: 'master',
      SUPABASE_URL: PRODUCTION_URL,
      SUPABASE_ANON_KEY: 'sb_publishable_prod_key_1234567890',
    });
    expect(result.url).toBe(PRODUCTION_URL);
    expect(result.usedPreviewFallback).toBe(false);
  });

  it('handles missing branch gracefully', () => {
    const result = bootstrapFor('fc8c308d.vijay-visuals-site.pages.dev');
    expect(result.url).toBe(PREVIEW_URL);
    expect(result.usedPreviewFallback).toBe(true);
  });
});
