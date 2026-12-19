// ============================================================================
// VIJAY VISUALS — UNIFIED CLOUDFLARE PAGES EDGE HEALTH ENDPOINT
// Preserves all GitHub health fields + new integration readiness booleans
// ZERO secrets exposed.
// ============================================================================

import { PagesContext, handleOptions, jsonResponse } from './_shared';
import { resolveSupabaseBootstrap } from './_previewSupabase';
import { getResendOtpDiagnostics } from './_email';
import {
  isGmailOAuthConfigured,
  verifyGmailProvider,
  type GmailProviderVerification,
} from './_gmailOAuth';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env, request } = context;

  let dbReachable = false;
  if (env.DB) {
    try {
      await env.DB.prepare('SELECT 1 AS ok').first();
      dbReachable = true;
    } catch {
      dbReachable = false;
    }
  }

  const supabaseBootstrap = resolveSupabaseBootstrap(env, request);
  const hasSupabaseAuth = Boolean(supabaseBootstrap.url && supabaseBootstrap.anonKey);
  const hasGeminiKey = Boolean(env.GEMINI_API_KEY || env.GOOGLE_API_KEY);
  const hasClaudeKey = Boolean(env.CLAUDE_API_KEY || env.ANTHROPIC_API_KEY);
  const nowIso = new Date().toISOString();

  const hasSmtp = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
  const resendProvider = getResendOtpDiagnostics(env);
  const hasResend = resendProvider.customerOtpReady;
  const hasSendGrid = Boolean((env.SENDGRID_API_KEY || '').trim());
  const hasGmailOAuth = isGmailOAuthConfigured(env);
  const hasWhatsApp = Boolean(env.WHATSAPP_CLOUD_API_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);

  // Presence-only flags are not proof that the provider works. This performs a
  // real (cached, bounded) refresh-token exchange + sender identity check and
  // exposes only safe machine detail. A check failure never fails /api/health.
  const gmailProvider: GmailProviderVerification = hasGmailOAuth
    ? await verifyGmailProvider(env).catch(() => ({
        configured: true,
        ok: false,
        senderVerified: false,
        failure: 'unknown_error' as const,
        checkedAt: nowIso,
        cached: false,
      }))
    : {
        configured: false,
        ok: false,
        senderVerified: false,
        failure: 'not_configured' as const,
        checkedAt: nowIso,
        cached: false,
      };

  const gmailReady = Boolean(gmailProvider.configured && gmailProvider.ok && gmailProvider.senderVerified);
  const emailOtpReady = Boolean(gmailReady || resendProvider.customerOtpReady || hasSendGrid);
  const hasPasswordResetOrigins = Boolean(
    String((env as Record<string, unknown>)?.PASSWORD_RESET_ALLOWED_ORIGINS || '').trim()
  );
  const passwordResetReady = Boolean(hasSupabaseAuth && hasPasswordResetOrigins);

  return jsonResponse({
    status: 'online',
    runtime: 'cloudflare-pages-edge',
    platform: 'VIJAY VISUALS Multi-Tenant Platform',
    paymentGateway: 'Razorpay Payments',
    hasRazorpayConfig: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
    aiProvider: env.AI_PROVIDER || 'gemini',
    hasGeminiKey,
    hasClaudeKey,
    hasDatabase: Boolean(env.DB),
    databaseReachable: dbReachable,
    hasSupabaseAuth,
    hasCloudflareApi: Boolean(env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_ACCOUNT_ID),
    hasRegistrarApi: Boolean(env.DOMAIN_REGISTRAR_PROVIDER && env.DOMAIN_REGISTRAR_API_KEY),
    hasSmtp,
    hasResend,
    hasGmailOAuth,
    hasWhatsApp,
    hasGoogleMaps: Boolean(env.GOOGLE_MAPS_API_KEY || env.VITE_GOOGLE_MAPS_API_KEY),
    passwordResetProvider: 'supabase_auth',
    passwordResetReady,
    emailDelivery: {
      passwordResetProvider: 'supabase_auth',
      passwordResetReady,
      transactionalOtpReady: emailOtpReady,
      resendWorkerSecretConfigured: hasResend,
      gmailOAuthReady: gmailReady,
    },
    gmailProvider: {
      configured: gmailProvider.configured,
      verified: gmailReady,
      senderVerified: gmailProvider.senderVerified,
      failure: gmailProvider.failure || null,
      httpStatus: gmailProvider.httpStatus ?? null,
      errorDescription: gmailProvider.errorDescription || null,
      tokenShape: gmailProvider.tokenShape || null,
      checkedAt: gmailProvider.checkedAt,
      cached: gmailProvider.cached,
    },
    resendProvider,
    integrations: {
      supabaseAuth: hasSupabaseAuth,
      cloudflareD1: dbReachable,
      gemini: hasGeminiKey,
      geminiAi: hasGeminiKey,
      googleMaps: Boolean(env.GOOGLE_MAPS_API_KEY || env.VITE_GOOGLE_MAPS_API_KEY),
      whatsapp: hasWhatsApp,
      whatsappCloudApi: hasWhatsApp,
      smtp: hasSmtp,
      smtpEmail: hasSmtp,
      resend: resendProvider.customerOtpReady,
      resendEmail: resendProvider.customerOtpReady,
      resendOtp: resendProvider.customerOtpReady,
      gmailOAuth: hasGmailOAuth,
      // Real provider verification (not env presence). Requires both the token
      // exchange and the authenticated sender identity to succeed.
      gmailOtp: gmailReady,
      emailOtpReady,
      passwordResetEmail: passwordResetReady,
    },
    serverTime: nowIso,
    timestamp: nowIso,
  });
}
