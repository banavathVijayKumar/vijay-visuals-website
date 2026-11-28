// ============================================================================
// PREVIEW-ONLY PUBLIC SUPABASE BOOTSTRAP FALLBACK
// These values are public browser credentials (never the service-role key).
// They restore Preview runtime config after Pages rejected wrangler preview
// vars. Production resolves its own environment values and is never affected.
// ============================================================================

import {
  VERIFIED_PREVIEW_SUPABASE_URL,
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

export function resolveSupabaseBootstrap(env: {
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}): SupabaseBootstrapConfig {
  const envUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const needsPreviewFallback = !envUrl || isStalePreviewSupabaseUrl(envUrl);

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
