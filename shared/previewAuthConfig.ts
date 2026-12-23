// ============================================================================
// CLIENT-SAFE PREVIEW AUTH CONFIGURATION HELPERS
// Contains no stale project ref, service key or private credential. The browser
// uses these helpers to prefer the authoritative /api/auth/config response on
// Preview, while non-Preview deployments keep their own build-time config.
// ============================================================================

/** Authoritative Preview Supabase project URL (public browser value only). */
export const VERIFIED_PREVIEW_SUPABASE_URL = 'https://nflqxcrgwxoqvqbveisq.supabase.co';

/** Public anon key for the verified Preview project. Not a private credential. */
export const VERIFIED_PREVIEW_SUPABASE_ANON_KEY = 'sb_publishable_BxyDJmuSmWNZaCFK1All7w_qqRN-LHW';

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

const PAGES_SUFFIX = '.vijay-visuals-site.pages.dev';

/** Host/branch classification for Cloudflare Pages deployments. */
export type SupabaseHostMode = 'production' | 'preview' | 'ambiguous';

export interface SupabaseHostClassification {
  mode: SupabaseHostMode;
  reason: string;
  hostname: string;
  branch: string;
}

export function isProductionPagesBranch(branch: unknown): boolean {
  const value = String(branch || '').trim();
  if (!value) return false;
  return PRODUCTION_PAGES_BRANCHES.has(value) || value.startsWith('release/');
}

function branchHostLabel(branch: string): string {
  return branch.trim().toLowerCase().replace(/[\/_]+/g, '-');
}

function normalizeHostname(hostname: unknown): string {
  const raw = String(hostname || '').trim().toLowerCase();
  if (!raw) return '';
  return raw.replace(/\.$/, '').split(':')[0];
}

function isPagesHostname(hostname: string): boolean {
  return hostname === PRODUCTION_PAGES_HOST || hostname.endsWith(PAGES_SUFFIX);
}

function isHashPagesHostname(hostname: string): boolean {
  return new RegExp(`^[0-9a-f]{8}${PAGES_SUFFIX.replace(/\./g, '\\.')}$`).test(hostname);
}

function productionBranchHostnames(): Set<string> {
  const hosts = new Set<string>([`main${PAGES_SUFFIX}`, `master${PAGES_SUFFIX}`]);
  for (const branch of PRODUCTION_PAGES_BRANCHES) {
    if (branch.startsWith('release/')) hosts.add(`${branchHostLabel(branch)}${PAGES_SUFFIX}`);
  }
  return hosts;
}

const PRODUCTION_BRANCH_HOSTNAMES = productionBranchHostnames();

/**
 * Classify a Pages request from its hostname and Cloudflare Pages branch.
 *
 * A `*.pages.dev` hash host alone is ambiguous: both Production (currently the
 * release branch) and Preview deployments use hash URLs. The branch is the
 * authoritative tiebreaker. Missing/mismatched host+branch is ambiguous and
 * callers must fail closed instead of assuming Preview.
 */
export function classifyPagesHost(hostname: unknown, branch?: unknown): SupabaseHostClassification {
  const host = normalizeHostname(hostname);
  const br = String(branch || '').trim();
  const isProductionBranch = isProductionPagesBranch(br);
  const isPreviewBranch = br !== '' && !isProductionBranch;

  const classify = (mode: SupabaseHostMode, reason: string): SupabaseHostClassification => ({
    mode,
    reason,
    hostname: host,
    branch: br,
  });

  if (!host) return classify('ambiguous', 'missing-host');

  if (host === PRODUCTION_PAGES_HOST) {
    if (isPreviewBranch) return classify('ambiguous', 'production-apex-with-preview-branch');
    return classify('production', 'production-apex');
  }

  if (host === new URL(STABLE_PREVIEW_ORIGIN).hostname.toLowerCase()) {
    if (isProductionBranch) return classify('ambiguous', 'stable-preview-host-with-production-branch');
    return classify('preview', 'stable-preview-alias');
  }

  if (PRODUCTION_BRANCH_HOSTNAMES.has(host)) {
    if (isPreviewBranch) return classify('ambiguous', 'production-branch-host-with-preview-branch');
    return classify('production', 'production-branch-host');
  }

  if (!host.endsWith(PAGES_SUFFIX) && host !== PRODUCTION_PAGES_HOST) {
    if (isProductionBranch) return classify('production', 'production-custom-domain-with-production-branch');
    if (isPreviewBranch) return classify('ambiguous', 'custom-domain-with-preview-branch');
    return classify('ambiguous', 'custom-domain-without-branch');
  }

  if (isHashPagesHostname(host)) {
    if (isProductionBranch) return classify('production', 'production-hash-with-production-branch');
    if (isPreviewBranch) return classify('preview', 'preview-hash-with-preview-branch');
    return classify('ambiguous', 'hash-host-without-branch');
  }

  if (isPreviewBranch) {
    if (host === `${branchHostLabel(br)}${PAGES_SUFFIX}`) {
      return classify('preview', 'preview-branch-host');
    }
    return classify('ambiguous', 'unknown-pages-host-with-preview-branch');
  }

  if (isProductionBranch) {
    return classify('ambiguous', 'unknown-pages-host-with-production-branch');
  }

  return classify('ambiguous', 'missing-branch-on-pages-host');
}

export function isPreviewPagesBuildBranch(cfPages: unknown, pagesBranch: unknown): boolean {
  const branch = String(pagesBranch || '').trim();
  return String(cfPages || '').trim() === '1' && branch.length > 0 && !isProductionPagesBranch(branch);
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

export interface BrowserSupabaseBootstrapOptions {
  /** Server-classified mode from /api/auth/config. Wins over build mode. */
  mode?: SupabaseHostMode;
  /** Build-time mode (VITE_SUPABASE_HOST_MODE) used when the server omits it. */
  buildMode?: SupabaseHostMode;
  /** Optional branch for host-only calls (tests/internal). */
  branch?: string;
  /** Server diagnostic reason; not used for routing. */
  reason?: string;
}

function hasCredentials(config: PublicSupabaseConfig): boolean {
  return Boolean(String(config.url || '').trim() && String(config.anonKey || '').trim());
}

/**
 * Effective browser bootstrap config.
 *
 * Cloudflare Pages hosts are classified by the authoritative server mode from
 * /api/auth/config. The build-time mode is never trusted on Pages: a missing,
 * invalid, or ambiguous server mode fails closed even when buildMode says
 * 'preview'. Production and Preview hash hosts share the *.pages.dev shape, so
 * a host-only decision is ambiguous.
 *
 * - Pages + production: use runtime production credentials only; never Preview
 *   or a stale build value. If the runtime is not usable, fail closed.
 * - Pages + preview: use the verified Preview project from runtime only; if
 *   runtime is not the verified Preview project, fail closed.
 * - Pages + ambiguous/missing server mode: empty credentials, no fallback.
 * - Non-Pages: buildMode is only a fallback (local dev / custom domains);
 *   build-first then runtime, as before.
 */
export function resolveBrowserSupabaseBootstrap(
  buildConfig: PublicSupabaseConfig,
  runtimeConfig: PublicSupabaseConfig,
  hostname: unknown,
  options: BrowserSupabaseBootstrapOptions = {}
): PublicSupabaseConfig {
  const host = normalizeHostname(hostname);
  const isPagesHost = isPagesHostname(host);
  const serverMode = options.mode;
  const hasServerMode =
    serverMode === 'production' || serverMode === 'preview' || serverMode === 'ambiguous';
  const buildMode = options.buildMode;

  if (isPagesHost) {
    // The server-classified mode is authoritative. A build mode is never
    // trusted on Pages, and a missing/invalid/ambiguous mode fails closed.
    if (!hasServerMode) return { url: '', anonKey: '' };
    if (serverMode === 'ambiguous') return { url: '', anonKey: '' };

    if (serverMode === 'production') {
      if (hasCredentials(runtimeConfig) && !isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
        return runtimeConfig;
      }
      return { url: '', anonKey: '' };
    }

    // serverMode === 'preview'
    if (hasCredentials(runtimeConfig) && isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
      return runtimeConfig;
    }
    return { url: '', anonKey: '' };
  }

  // Non-Pages: buildMode is only a fallback, then build-first/runtime.
  if (buildMode === 'ambiguous') return { url: '', anonKey: '' };

  if (buildMode === 'production') {
    if (hasCredentials(buildConfig) && !isVerifiedPreviewSupabaseUrl(buildConfig.url)) {
      return buildConfig;
    }
    if (hasCredentials(runtimeConfig) && !isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
      return runtimeConfig;
    }
    return { url: '', anonKey: '' };
  }

  if (buildMode === 'preview') {
    if (hasCredentials(buildConfig) && isVerifiedPreviewSupabaseUrl(buildConfig.url)) {
      return buildConfig;
    }
    if (hasCredentials(runtimeConfig) && isVerifiedPreviewSupabaseUrl(runtimeConfig.url)) {
      return runtimeConfig;
    }
    return { url: '', anonKey: '' };
  }

  if (hasCredentials(buildConfig)) return buildConfig;
  if (hasCredentials(runtimeConfig)) return runtimeConfig;
  return buildConfig;
}