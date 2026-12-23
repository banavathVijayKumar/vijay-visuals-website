// ============================================================================
// PREVIEW-ONLY PUBLIC SUPABASE BOOTSTRAP FALLBACK
// These values are public browser credentials (never the service-role key).
// They restore Preview runtime config after Pages rejected wrangler preview
// vars. Production resolves its own environment values and is never affected.
// ============================================================================

import {
  PRODUCTION_PAGES_BRANCHES,
  VERIFIED_PREVIEW_SUPABASE_URL,
  isDedicatedProductionPagesBranch,
  isPreviewPagesHost,
  isStablePreviewHost,
  isVerifiedPreviewSupabaseUrl,
  normalizeSupabaseProjectRef,
} from '../../shared/previewAuthConfig';

/** Public anon key for the verified Preview project. Not a private credential. */
const VERIFIED_PREVIEW_SUPABASE_ANON_KEY = 'sb_publishable_BxyDJmuSmWNZaCFK1All7w_qqRN-LHW';

/** Server-only: the broken build-time project ref must never reach the browser bundle. */
const KNOWN_STALE_PREVIEW_REF = 'nflqxcrgwxoqvqvbvejsa';

export {
  STABLE_PREVIEW_ORIGIN,
  VERIFIED_PREVIEW_SUPABASE_URL,
  isPreviewPagesHost,
  isStablePreviewHost,
  isVerifiedPreviewSupabaseUrl,
  normalizeSupabaseProjectRef,
  resolveBrowserSupabaseBootstrap,
  shouldUseRuntimeSupabaseConfig,
} from '../../shared/previewAuthConfig';

export { KNOWN_STALE_PREVIEW_REF, VERIFIED_PREVIEW_SUPABASE_ANON_KEY };

export function isStalePreviewSupabaseUrl(rawUrl: unknown): boolean {
  return normalizeSupabaseProjectRef(rawUrl) === KNOWN_STALE_PREVIEW_REF;
}

export interface SupabaseBootstrapConfig {
  url: string;
  anonKey: string;
  usedPreviewFallback: boolean;
}

function extractRequestOrUrlHost(input?: Request | string): string {
  if (!input) return '';
  const raw = typeof input === 'string' ? input.trim() : input.url;
  if (!raw) return '';
  try {
    if (raw.includes('://')) {
      return new URL(raw).hostname.toLowerCase().replace(/\.$/, '');
    }
    return raw.split('/')[0].split(':')[0].toLowerCase().replace(/\.$/, '');
  } catch {
    return '';
  }
}

function isPreviewRuntimeRequest(
  env: {
    APP_BASE_URL?: string;
    CF_PAGES_URL?: string;
    CF_PAGES_BRANCH?: string;
  },
  requestOrHost?: Request | string
): boolean {
  const explicitHost = extractRequestOrUrlHost(requestOrHost);
  const branch = String(env.CF_PAGES_BRANCH || '').trim();

  if (explicitHost && isStablePreviewHost(explicitHost)) {
    return true;
  }

  // Dedicated Production deployment branches (e.g. release/...) must remain in
  // Production even when accessed via their Cloudflare deployment hash alias
  // (<hash>.vijay-visuals-site.pages.dev), unless on the Preview alias itself.
  if (
    branch &&
    isDedicatedProductionPagesBranch(branch) &&
    !explicitHost.startsWith('preview')
  ) {
    return false;
  }

  if (branch && PRODUCTION_PAGES_BRANCHES.has(branch) && !isPreviewPagesHost(explicitHost)) {
    return false;
  }

  if (explicitHost) {
    return isPreviewPagesHost(explicitHost);
  }

  const appBaseHost = extractRequestOrUrlHost(env.APP_BASE_URL);
  if (appBaseHost) {
    return isPreviewPagesHost(appBaseHost);
  }

  if (branch) {
    return !PRODUCTION_PAGES_BRANCHES.has(branch);
  }

  const pagesHost = extractRequestOrUrlHost(env.CF_PAGES_URL);
  if (pagesHost && isPreviewPagesHost(pagesHost)) {
    return true;
  }

  return false;
}

export function resolveSupabaseBootstrap(
  env: {
    SUPABASE_URL?: string;
    VITE_SUPABASE_URL?: string;
    SUPABASE_ANON_KEY?: string;
    VITE_SUPABASE_ANON_KEY?: string;
    APP_BASE_URL?: string;
    CF_PAGES_URL?: string;
    CF_PAGES_BRANCH?: string;
  },
  requestOrHost?: Request | string
): SupabaseBootstrapConfig {
  const envUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const isPreviewRuntime = isPreviewRuntimeRequest(env, requestOrHost);
  const mismatchedPreviewUrl =
    isPreviewRuntime && !isVerifiedPreviewSupabaseUrl(envUrl);
  const needsPreviewFallback = !envUrl || isStalePreviewSupabaseUrl(envUrl) || mismatchedPreviewUrl;

  if (needsPreviewFallback) {
    return {
      url: VERIFIED_PREVIEW_SUPABASE_URL,
      anonKey: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
      usedPreviewFallback: true,
    };
  }

  return {
    url: envUrl,
    anonKey: String(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || VERIFIED_PREVIEW_SUPABASE_ANON_KEY).trim(),
    usedPreviewFallback: false,
  };
}

export function withResolvedSupabaseEnv<
  T extends {
    SUPABASE_URL?: string;
    VITE_SUPABASE_URL?: string;
    SUPABASE_ANON_KEY?: string;
    VITE_SUPABASE_ANON_KEY?: string;
    APP_BASE_URL?: string;
    CF_PAGES_URL?: string;
    CF_PAGES_BRANCH?: string;
  },
>(env: T, requestOrHost?: Request | string): T {
  const bootstrap = resolveSupabaseBootstrap(env, requestOrHost);
  if (!bootstrap.usedPreviewFallback) return env;
  return {
    ...env,
    SUPABASE_URL: bootstrap.url,
    VITE_SUPABASE_URL: bootstrap.url,
    SUPABASE_ANON_KEY: bootstrap.anonKey,
    VITE_SUPABASE_ANON_KEY: bootstrap.anonKey,
  };
}
