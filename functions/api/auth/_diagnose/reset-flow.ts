// ============================================================================
// TEMPORARY DIAGNOSTIC: POST /api/auth/_diagnose/reset-flow
// Checks each step of the password reset flow without exposing secrets.
// Returns boolean status at each step.
// ============================================================================

import { PagesContext, errorJson, json, parseJsonBody, sanitizeText } from '../../_shared';
import { resolveSupabaseBootstrap } from '../../_previewSupabase';
import { isStablePreviewHost, isPreviewPagesHost, STABLE_PREVIEW_ORIGIN } from '../../_previewSupabase';

const ALLOWED_ORIGINS_ENV = 'PASSWORD_RESET_ALLOWED_ORIGINS';

function requestHostname(request?: Request): string {
  if (!request) return '';
  try {
    return new URL(request.url).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return '';
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
}

function approvedOrigins(
  env: Record<string, unknown> | undefined,
  request?: Request
): string[] {
  const hostname = requestHostname(request);

  if (hostname && (isStablePreviewHost(hostname) || isPreviewPagesHost(hostname))) {
    return [STABLE_PREVIEW_ORIGIN];
  }

  const configured = String(env?.[ALLOWED_ORIGINS_ENV] || '');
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
    } catch {}
  }

  if (!hostname) return origins;
  const hostMatch = origins.find((origin) =>
    new URL(origin).hostname.toLowerCase().replace(/\.$/, '') === hostname
  );
  return hostMatch ? [hostMatch] : [];
}

function serverApprovedCallbackUrl(
  env: Record<string, unknown> | undefined,
  request?: Request
): string {
  const origins = approvedOrigins(env, request);
  return origins.length ? `${origins[0]}/` : '';
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const steps: Record<string, boolean | string> = {};

  let body: { email?: string } = {};
  try {
    const parsed = await parseJsonBody<{ email?: string }>(request);
    if (parsed) body = parsed;
  } catch {
    return errorJson('Invalid JSON body.', 400);
  }

  const cleanEmail = String(body?.email || '').trim().toLowerCase();
  steps.emailValid = cleanEmail.includes('@') && cleanEmail.length > 0;

  // Step 1: Check callback URL allowlist
  const callbackUrl = serverApprovedCallbackUrl(env, request);
  steps.callbackUrlAvailable = Boolean(callbackUrl);
  steps.callbackUrlHost = callbackUrl ? new URL(callbackUrl).hostname : '';

  // Step 2: Check Supabase config
  const bootstrap = resolveSupabaseBootstrap(env, request);
  steps.supabaseUrlResolved = Boolean(bootstrap.url && bootstrap.url.trim().length > 0);
  steps.supabaseAnonKeyResolved = Boolean(bootstrap.anonKey && bootstrap.anonKey.trim().length > 0);
  steps.supabaseUrlHost = bootstrap.url ? new URL(bootstrap.url).hostname : '';

  // Step 3: Check email provider flags
  const resendApiKey = String((env as Record<string, unknown>)?.RESEND_API_KEY || '').trim();
  const hasResend = resendApiKey.length > 0;
  const gmailClientId = String((env as Record<string, unknown>)?.GMAIL_OAUTH_CLIENT_ID || '').trim();
  const gmailRefreshToken = String((env as Record<string, unknown>)?.GMAIL_OAUTH_REFRESH_TOKEN || '').trim();
  const gmailSenderEmail = String((env as Record<string, unknown>)?.GMAIL_SENDER_EMAIL || '').trim();
  const hasGmailOAuth = Boolean(gmailClientId && gmailRefreshToken && gmailSenderEmail);
  steps.hasResend = hasResend;
  steps.hasGmailOAuth = hasGmailOAuth;

  // Step 4: Try Supabase /auth/v1/recover
  if (callbackUrl && bootstrap.url && bootstrap.anonKey && !hasResend && !hasGmailOAuth) {
    try {
      const encodedEmail = encodeURIComponent(cleanEmail);
      const encodedRedirect = encodeURIComponent(callbackUrl);
      const res = await fetch(
        `${bootstrap.url.trim().replace(/\/+$/, '')}/auth/v1/recover?email=${encodedEmail}&redirect_to=${encodedRedirect}`,
        {
          method: 'POST',
          headers: {
            apikey: bootstrap.anonKey.trim(),
            'Content-Type': 'application/json',
          },
        }
      );
      steps.supabaseRecoverStatus = String(res.status);
      steps.supabaseRecoverOk = res.ok;
      const resText = await res.text().catch(() => '');
      steps.supabaseRecoverBody = resText.length > 0 ? resText.substring(0, 200) : '(empty)';
    } catch (err: any) {
      steps.supabaseRecoverError = err?.message || 'fetch error';
      steps.supabaseRecoverOk = false;
    }
  } else {
    steps.supabaseRecoverSkipped = true;
    steps.supabaseRecoverSkipReason = !callbackUrl ? 'no_callback_url' : !bootstrap.url ? 'no_supabase_url' : 'has_email_provider';
  }

  return json(steps, 200);
}
