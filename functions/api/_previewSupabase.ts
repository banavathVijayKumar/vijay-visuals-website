// ============================================================================
// PREVIEW-ONLY PUBLIC SUPABASE BOOTSTRAP FALLBACK
// These values are public browser credentials (never the service-role key).
// They restore Preview runtime config after Pages rejected wrangler preview
// vars. Production resolves its own environment values and is never affected.
// ============================================================================

import {
  STABLE_PREVIEW_ORIGIN,
  VERIFIED_PREVIEW_SUPABASE_URL,
  VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  classifyPagesHost,
  isProductionPagesBranch,
  isVerifiedPreviewSupabaseUrl,
  normalizeSupabaseProjectRef,
  resolveBrowserSupabaseBootstrap,
  shouldUseRuntimeSupabaseConfig,
  type SupabaseHostClassification,
  type SupabaseHostMode,
} from '../../shared/previewAuthConfig';

/** Server-only: the broken build-time project ref must never reach the browser bundle. */
const KNOWN_STALE_PREVIEW_REF = 'nflqxcrgwxoqvqvbvejsa';

export {
  STABLE_PREVIEW_ORIGIN,
  VERIFIED_PREVIEW_SUPABASE_URL,
  classifyPagesHost,
  isPreviewPagesHost,
  isProductionPagesBranch,
  isProductionPagesHost,
  PRODUCTION_PAGES_HOST,
  isStablePreviewHost,
  isVerifiedPreviewSupabaseUrl,
  normalizeSupabaseProjectRef,
  resolveBrowserSupabaseBootstrap,
  shouldUseRuntimeSupabaseConfig,
} from '../../shared/previewAuthConfig';

export type { SupabaseHostClassification, SupabaseHostMode } from '../../shared/previewAuthConfig';

export { KNOWN_STALE_PREVIEW_REF, VERIFIED_PREVIEW_SUPABASE_ANON_KEY };

export function isStalePreviewSupabaseUrl(rawUrl: unknown): boolean {
  return normalizeSupabaseProjectRef(rawUrl) === KNOWN_STALE_PREVIEW_REF;
}

export interface SupabaseBootstrapConfig {
  url: string;
  anonKey: string;
  usedPreviewFallback: boolean;
  mode: SupabaseHostMode;
  reason: string;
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

function resolveRequestHostname(
  env: {
    APP_BASE_URL?: string;
    CF_PAGES_URL?: string;
  },
  requestOrHost?: Request | string
): string {
  const explicitHost = extractRequestOrUrlHost(requestOrHost);
  if (explicitHost) return explicitHost;

  const appBaseHost = extractRequestOrUrlHost(env.APP_BASE_URL);
  if (appBaseHost) return appBaseHost;

  return extractRequestOrUrlHost(env.CF_PAGES_URL);
}

function isPlausibleSupabaseUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname.length > 3 && !/your[-_]?project/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Internal callers (admin provisioning, health) sometimes have no incoming
 * Request. Their bound env still carries CF_PAGES_BRANCH, which the platform
 * sets for the deployed branch. With no request host, classify by that branch
 * only — never by the env URL. With neither host nor branch, fail closed.
 * Request-bearing paths always use the host+branch classifier instead.
 */
function classifyServerContext(
  hostname: string,
  branch: string
): SupabaseHostClassification {
  if (hostname) return classifyPagesHost(hostname, branch);
  if (branch) {
    if (isProductionPagesBranch(branch)) {
      return { mode: 'production', reason: 'production-branch-without-host', hostname: '', branch };
    }
    return { mode: 'preview', reason: 'preview-branch-without-host', hostname: '', branch };
  }
  return { mode: 'ambiguous', reason: 'missing-host-and-branch', hostname: '', branch: '' };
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
  const anonKey = String(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
  const hostname = resolveRequestHostname(env, requestOrHost);
  const branch = String(env.CF_PAGES_BRANCH || '').trim();
  const classification: SupabaseHostClassification = classifyServerContext(hostname, branch);

  const empty = (mode: SupabaseHostMode, reason: string): SupabaseBootstrapConfig => ({
    url: '',
    anonKey: '',
    usedPreviewFallback: false,
    mode,
    reason,
  });

  if (classification.mode === 'ambiguous') return empty('ambiguous', classification.reason);

  if (classification.mode === 'preview') {
    // Preview requires the verified Preview project URL AND the verified
    // Preview anon key. A stale, mismatched, or missing credential pair is
    // rejected outright: no Production fallback, no silent key substitution.
    const urlMatchesProject = isVerifiedPreviewSupabaseUrl(envUrl);
    const keyMatches = anonKey === VERIFIED_PREVIEW_SUPABASE_ANON_KEY;
    if (urlMatchesProject && keyMatches) {
      return {
        url: VERIFIED_PREVIEW_SUPABASE_URL,
        anonKey: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
        usedPreviewFallback: false,
        mode: 'preview',
        reason: classification.reason,
      };
    }
    const reason = !anonKey
      ? 'preview-credentials-missing'
      : urlMatchesProject && !keyMatches
        ? 'preview-anon-key-mismatch'
        : 'preview-credentials-missing-or-mismatched';
    return empty('preview', reason);
  }

  const productionUsable = Boolean(
    envUrl &&
      anonKey &&
      isPlausibleSupabaseUrl(envUrl) &&
      !isStalePreviewSupabaseUrl(envUrl) &&
      !isVerifiedPreviewSupabaseUrl(envUrl)
  );

  if (!productionUsable) {
    return empty('production', 'production-environment-not-configured');
  }

  return {
    url: envUrl,
    anonKey,
    usedPreviewFallback: false,
    mode: 'production',
    reason: classification.reason,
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
  return {
    ...env,
    SUPABASE_URL: bootstrap.url,
    VITE_SUPABASE_URL: bootstrap.url,
    SUPABASE_ANON_KEY: bootstrap.anonKey,
    VITE_SUPABASE_ANON_KEY: bootstrap.anonKey,
  };
}
