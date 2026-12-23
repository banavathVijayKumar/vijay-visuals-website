// ============================================================================
// CLIENT-SAFE PREVIEW AUTH CONFIGURATION HELPERS
// Contains no stale project ref, service key or private credential. The browser
// uses these helpers to prefer the authoritative /api/auth/config response on
// Preview, while non-Preview deployments keep their own build-time config.
// ============================================================================

/** Authoritative Preview Supabase project URL (public browser value only). */
export const VERIFIED_PREVIEW_SUPABASE_URL = 'https://nflqxcrgwxoqvqbveisq.supabase.co';

/** Exact Production Pages apex host. */
export const PRODUCTION_PAGES_HOST = 'vijay-visuals-site.pages.dev';

/** Exact stable Preview origin approved for password-reset callbacks. */
export const STABLE_PREVIEW_ORIGIN =
  'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';

/** Production Cloudflare Pages branches whose build-time Supabase URL must not be overwritten with Preview's URL. */
export const PRODUCTION_PAGES_BRANCHES = new Set([
  'main',
  'master',
  'release/vijay-visuals-37-template-20261205',
]);

/** Dedicated Production deployment branches (never Preview). */
export const DEDICATED_PRODUCTION_PAGES_BRANCHES = new Set([
  'main',
  'release/vijay-visuals-37-template-20261205',
]);

export function isDedicatedProductionPagesBranch(pagesBranch: unknown): boolean {
  const branch = String(pagesBranch || '').trim();
  return branch.length > 0 && DEDICATED_PRODUCTION_PAGES_BRANCHES.has(branch);
}

export function isPreviewPagesBuildBranch(cfPages: unknown, pagesBranch: unknown): boolean {
  const branch = String(pagesBranch || '').trim();
  return String(cfPages || '').trim() === '1' && branch.length > 0 && !PRODUCTION_PAGES_BRANCHES.has(branch);
}

/** Exact Production apex host. Production is deployed from the same Pages
 * project as Preview, so it must resolve auth from its own runtime endpoint
 * instead of trusting the (Preview) build-time values.
 */
export function isProductionPagesHost(hostname: unknown): boolean {
  const host = String(hostname || '').trim().toLowerCase();
  return Boolean(host && host === PRODUCTION_PAGES_HOST);
}

/** Runtime hosts must never trust build-time Supabase values. */
export function shouldUseRuntimeSupabaseConfig(hostname: unknown): boolean {
  return isPreviewPagesHost(hostname) || isProductionPagesHost(hostname);
}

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

export interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Effective browser bootstrap config.
 * - Preview: use only the runtime endpoint, and fail closed if that endpoint
 *   does not return the verified Preview project.
 * - Non-preview (including Production apex): prefer build-time config when it
 *   is usable; fall back to runtime /api/auth/config when build-time config is
 *   missing so production sign-in still works even if a bundle was built without
 *   baked public env vars.
 */
export function resolveBrowserSupabaseBootstrap(
  buildConfig: PublicSupabaseConfig,
  runtimeConfig: PublicSupabaseConfig,
  hostname: unknown,
  runtimeEnvironment?: unknown
): PublicSupabaseConfig {
  if (isStablePreviewHost(hostname)) {
    if (!isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
      return { url: '', anonKey: '' };
    }
    return runtimeConfig;
  }

  if (isPreviewPagesHost(hostname)) {
    const hasRuntime = Boolean(String(runtimeConfig.url || '').trim() && String(runtimeConfig.anonKey || '').trim());
    if (runtimeEnvironment === 'production' && hasRuntime && !isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
      return runtimeConfig;
    }
    if (!isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
      return { url: '', anonKey: '' };
    }
    return runtimeConfig;
  }

  if (isProductionPagesHost(hostname)) {
    const hasRuntime = Boolean(String(runtimeConfig.url || '').trim() && String(runtimeConfig.anonKey || '').trim());
    if (hasRuntime && !isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
      return runtimeConfig;
    }
    return { url: '', anonKey: '' };
  }

  const hasBuild = Boolean(String(buildConfig.url || '').trim() && String(buildConfig.anonKey || '').trim());
  if (hasBuild) return buildConfig;

  const hasRuntime = Boolean(String(runtimeConfig.url || '').trim() && String(runtimeConfig.anonKey || '').trim());
  if (hasRuntime) return runtimeConfig;

  return buildConfig;
}