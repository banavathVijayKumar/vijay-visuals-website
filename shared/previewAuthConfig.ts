// ============================================================================
// CLIENT-SAFE PREVIEW AUTH CONFIGURATION HELPERS
// Contains no stale project ref, service key or private credential. The browser
// uses these helpers to prefer the authoritative /api/auth/config response on
// Preview, while non-Preview deployments keep their own build-time config.
// ============================================================================

/** Authoritative Preview Supabase project URL (public browser value only). */
export const VERIFIED_PREVIEW_SUPABASE_URL = 'https://nflqxcrgwxoqvqbveisq.supabase.co';

/** Exact stable Preview origin approved for password-reset callbacks. */
export const STABLE_PREVIEW_ORIGIN =
  'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';

export function normalizeSupabaseProjectRef(rawUrl: unknown): string {
  const value = String(rawUrl || '').trim();
  try {
    return new URL(value).hostname.split('.')[0].toLowerCase();
  } catch {
    return '';
  }
}

export function isVerifiedPreviewSupabaseUrl(rawUrl: unknown): boolean {
  const actual = normalizeSupabaseProjectRef(rawUrl);
  const expected = normalizeSupabaseProjectRef(VERIFIED_PREVIEW_SUPABASE_URL);
  return Boolean(actual && actual === expected);
}

export function isStablePreviewHost(hostname: unknown): boolean {
  const host = String(hostname || '').trim().toLowerCase();
  return Boolean(host && host === new URL(STABLE_PREVIEW_ORIGIN).hostname.toLowerCase());
}

/** Covers the stable alias and all vijay-visuals-site.pages.dev Pages deployments. */
export function isPreviewPagesHost(hostname: unknown): boolean {
  const host = String(hostname || '').trim().toLowerCase();
  return isStablePreviewHost(host) || host.endsWith('.vijay-visuals-site.pages.dev');
}

/** On Preview, build-time values must never be trusted. */
export function shouldUseRuntimeSupabaseConfig(hostname: unknown): boolean {
  return isPreviewPagesHost(hostname);
}

export interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Effective browser bootstrap config. Preview uses only the runtime endpoint,
 * and fails closed if that endpoint does not return the verified project.
 */
export function resolveBrowserSupabaseBootstrap(
  buildConfig: PublicSupabaseConfig,
  runtimeConfig: PublicSupabaseConfig,
  hostname: unknown
): PublicSupabaseConfig {
  if (!shouldUseRuntimeSupabaseConfig(hostname)) return buildConfig;
  if (!isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
    return { url: '', anonKey: '' };
  }
  return runtimeConfig;
}
