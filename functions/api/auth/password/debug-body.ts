// ============================================================================
// DEBUG: Test request body parsing and config
// ============================================================================

import { PagesContext, handleOptions, json, sanitizeText } from '../../_shared';
import {
  isPreviewPagesHost,
  isStablePreviewHost,
  isStalePreviewSupabaseUrl,
  resolveSupabaseBootstrap,
  STABLE_PREVIEW_ORIGIN,
} from '../../_previewSupabase';

function requestHostname(request?: Request): string {
  if (!request) return '';
  try {
    return new URL(request.url).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return '';
  }
}

function isValidEmail(raw: unknown): boolean {
  const email = String(raw || '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function approvedOrigins(
  env: PagesContext['env'],
  request?: Request
): string[] {
  const hostname = requestHostname(request);

  if (hostname && isStablePreviewHost(hostname)) {
    return [STABLE_PREVIEW_ORIGIN];
  }

  if (hostname && isPreviewPagesHost(hostname)) return [];

  const configured = String((env as Record<string, unknown>)?.[ALLOWED_ORIGINS_ENV] || '');
  const origins: string[] = [];
  for (const raw of configured.split(',')) {
    const value = raw.trim();
    if (!value) continue;
    try {
      const parsed = new URL(value);
      const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
      if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) continue;
      if (parsed.username || parsed.password) continue;
      if (parsed.pathname !== '/' || parsed.search || parsed.hash) continue;
      if (!origins.includes(parsed.origin)) origins.push(parsed.origin);
    } catch {
    }
  }

  if (!hostname) return origins;
  const hostMatch = origins.find((origin) =>
    new URL(origin).hostname.toLowerCase().replace(/\.$/, '') === hostname
  );
  return hostMatch ? [hostMatch] : [];
}

const ALLOWED_ORIGINS_ENV = 'PASSWORD_RESET_ALLOWED_ORIGINS';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  try {
    let rawText = '';
    try {
      rawText = await request.text();
    } catch {
      rawText = '';
    }
    
    let jsonBody: { email?: string } | null = null;
    try {
      jsonBody = rawText ? JSON.parse(rawText) : null;
    } catch {
      jsonBody = null;
    }
    
    const email = sanitizeText(jsonBody?.email || '', 254).trim().toLowerCase();
    const hostname = requestHostname(request);
    const origins = approvedOrigins(env, request);
    const callbackUrl = origins.length ? `${origins[0]}/` : '';
    const bootstrap = resolveSupabaseBootstrap(env, request);
    
    return json({
      ok: true,
      rawText: rawText,
      receivedBody: jsonBody,
      parsedEmail: email,
      isValidEmail: isValidEmail(email),
      hostname: hostname,
      isStablePreviewHost: hostname ? isStablePreviewHost(hostname) : false,
      isPreviewPagesHost: hostname ? isPreviewPagesHost(hostname) : false,
      approvedOrigins: origins,
      callbackUrl: callbackUrl,
      bootstrap: {
        url: bootstrap.url,
        anonKey: bootstrap.anonKey ? '***SET***' : 'MISSING',
        usedPreviewFallback: bootstrap.usedPreviewFallback,
      },
      isStaleUrl: isStalePreviewSupabaseUrl(bootstrap.url),
      contentType: request.headers.get('content-type'),
      contentLength: request.headers.get('content-length'),
    });
  } catch (error) {
    return json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
}