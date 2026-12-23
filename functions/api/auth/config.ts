// ============================================================================
// GET /api/auth/config — Public Supabase Client Bootstrap Config (Cloudflare Pages)
// Reuses the existing Cloudflare Pages environment/encrypted secrets
// (SUPABASE_URL / SUPABASE_ANON_KEY, with VITE_* aliases as fallbacks) for the browser Supabase Auth
// client without ever exposing private server secrets (never service_role).
// ============================================================================

import { PagesContext, handleOptions, jsonResponse } from '../_shared';
import { isStalePreviewSupabaseUrl, resolveSupabaseBootstrap, withResolvedSupabaseEnv } from '../_previewSupabase';

const PLACEHOLDER_URLS = new Set(['https://your-project.supabase.co', 'https://your_project_ref.supabase.co']);
const PLACEHOLDER_KEYS = new Set(['your-anon-key', 'your_supabase_anon_key']);

/**
 * Normalizes a Supabase project URL to its root origin (e.g. "https://xxxx.supabase.co").
 * Strips accidental paths such as "/rest/v1", "/auth/v1", and trailing slashes.
 */
export function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/auth\/v1\/?$/i, '').replace(/\/+$/, '');
  }
}

function isValidSupabaseUrl(url: string): boolean {
  if (!url) return false;
  const clean = normalizeSupabaseUrl(url);
  const lower = clean.toLowerCase();
  if (PLACEHOLDER_URLS.has(lower)) return false;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' && parsed.hostname.length > 3;
  } catch {
    return false;
  }
}

function isValidAnonKey(key: string): boolean {
  if (!key) return false;
  const lower = key.toLowerCase();
  if (PLACEHOLDER_KEYS.has(lower)) return false;
  return key.length >= 20;
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const runtimeEnv = withResolvedSupabaseEnv(env, request);

  // Read ONLY public Supabase browser client credentials from Cloudflare env/secrets.
  // Never read or return SUPABASE_SERVICE_ROLE_KEY or any private backend key.
  const bootstrap = resolveSupabaseBootstrap(runtimeEnv, request);
  const supabaseUrl = normalizeSupabaseUrl(bootstrap.url);
  const supabaseAnonKey = bootstrap.anonKey.trim();

  const configured =
    isValidSupabaseUrl(supabaseUrl) &&
    isValidAnonKey(supabaseAnonKey) &&
    !isStalePreviewSupabaseUrl(supabaseUrl);

  // Public-only response: browser credentials plus the server-classified mode
  // and a safe reason. No admin/service-role diagnostics, key formats, or
  // project-match probes are exposed to the browser.
  return jsonResponse(
    {
      configured,
      supabaseUrl: configured ? supabaseUrl : '',
      supabaseAnonKey: configured ? supabaseAnonKey : '',
      mode: bootstrap.mode,
      reason: bootstrap.reason,
    },
    200,
    { 'Cache-Control': 'no-store' }
  );
}
