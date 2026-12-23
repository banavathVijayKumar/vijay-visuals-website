// ============================================================================
// POST /api/auth/password/reset-request
// Server-side password reset request gate for Cloudflare Pages.
// - D1-backed atomic cooldown/hourly limit keyed by a hash of the email
// - Redirect is chosen ONLY from a strict server-side origin allowlist
// - Generates a 6-digit OTP and sends it via Resend (Production) or Gmail OAuth (Preview)
// - Never shows success when email delivery fails
// - No client-provided redirect origin is ever forwarded
// - Always returns a generic response to prevent account enumeration
// ============================================================================

import {
  PagesContext,
  checkRateLimit,
  errorJson,
  getClientIp,
  handleOptions,
  json,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
} from '../../_shared';
import {
  PasswordResetRateLimitUnavailableError,
  authorizePasswordResetRequest,
} from '../_passwordResetRateLimit';
import {
  classifyPagesHost,
  resolveSupabaseBootstrap,
  STABLE_PREVIEW_ORIGIN,
  PRODUCTION_PAGES_HOST,
} from '../../_previewSupabase';
import {
  ensureOtpTable,
  generateSalt,
  generateSecureNumericOtp,
  hashOtp,
  MAX_OTP_ATTEMPTS,
  OTP_EXPIRY_MINUTES,
  RESEND_COOLDOWN_SECONDS,
} from '../_otpShared';
import { sendTransactionalEmail, buildOtpEmailHtml, getCustomerOtpSender } from '../../_email';

const GENERIC_RESET_MESSAGE =
  'If an account exists for this email, password reset instructions have been sent. Please check your inbox.';
const GENERIC_UNAVAILABLE_MESSAGE =
  'Password reset is unavailable right now. Please try again later.';
const GENERIC_INVALID_MESSAGE = 'Please enter a valid email address.';

type ResetDelivery = 'otp' | 'recovery_link';

function deliveryResponse(
  delivery: ResetDelivery,
  message: string,
  remainingSeconds: number
): Record<string, unknown> {
  return { ok: true, code: 'SUCCESS', message, delivery, remainingSeconds };
}

const ALLOWED_ORIGINS_ENV = 'PASSWORD_RESET_ALLOWED_ORIGINS';

function isValidEmail(raw: unknown): boolean {
  const email = String(raw || '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function requestHostname(request?: Request): string {
  if (!request) return '';
  try {
    return new URL(request.url).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return '';
  }
}

function isProductionHashPagesHost(hostname: string): boolean {
  return /^[0-9a-f]{8}\.vijay-visuals-site\.pages\.dev$/.test(hostname);
}

export function approvedOrigins(
  env: PagesContext['env'],
  request?: Request
): string[] {
  const hostname = requestHostname(request);
  const branch = String((env as Record<string, unknown>)?.CF_PAGES_BRANCH || '').trim();
  const classification = classifyPagesHost(hostname, branch);

  // Preview callbacks are pinned to the exact stable alias, regardless of the
  // preview hash host. Production uses the strict allowlist below. Ambiguous
  // host+branch combinations fail closed and never fall back to Preview.
  if (classification.mode === 'preview') return [STABLE_PREVIEW_ORIGIN];
  if (classification.mode === 'ambiguous') return [];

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
    } catch {}
  }

  if (!hostname) return origins;
  const hostMatch = origins.find((origin) =>
    new URL(origin).hostname.toLowerCase().replace(/\.$/, '') === hostname
  );
  if (hostMatch) return [hostMatch];

  // A production hash deployment may not be listed individually in every
  // environment. If the stable production apex is approved, allow the request
  // origin itself for that same trusted production Pages deployment.
  if (
    isProductionHashPagesHost(hostname) &&
    origins.some((origin) => new URL(origin).hostname.toLowerCase() === PRODUCTION_PAGES_HOST)
  ) {
    return [`https://${hostname}`];
  }

  return [];
}

export function serverApprovedCallbackUrl(
  env: PagesContext['env'],
  request?: Request
): string {
  const origins = approvedOrigins(env, request);
  return origins.length ? `${origins[0]}/` : '';
}

export function configuredSupabase(
  env: PagesContext['env'],
  requestOrHost?: Request | string
): { url: string; anonKey: string } {
  const bootstrap = resolveSupabaseBootstrap(env, requestOrHost);
  return {
    url: bootstrap.url.trim().replace(/\/+$/, ''),
    anonKey: bootstrap.anonKey.trim(),
  };
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
    if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    const body = await parseJsonBody<{ email?: string }>(request);
    const email = sanitizeText(body?.email || '', 254).trim().toLowerCase();
    if (!isValidEmail(email)) {
      return json({ ok: false, code: 'INVALID_EMAIL', message: GENERIC_INVALID_MESSAGE }, 400);
    }

    const callbackUrl = serverApprovedCallbackUrl(env, request);
    if (!callbackUrl) {
      return json(
        { ok: false, code: 'PROVIDER_UNAVAILABLE', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: 0 },
        503
      );
    }

    // Resend must be configured for password reset email delivery (Production)
    // Preview can also use Gmail OAuth if Resend is not configured
    const resendApiKey = String((env as Record<string, unknown>)?.RESEND_API_KEY || '').trim();
    const hasResend = resendApiKey.length > 0;
    
    const gmailClientId = String((env as Record<string, unknown>)?.GMAIL_OAUTH_CLIENT_ID || '').trim();
    const gmailRefreshToken = String((env as Record<string, unknown>)?.GMAIL_OAUTH_REFRESH_TOKEN || '').trim();
    const gmailSenderEmail = String((env as Record<string, unknown>)?.GMAIL_SENDER_EMAIL || '').trim();
    const hasGmailOAuth = gmailClientId && gmailRefreshToken && gmailSenderEmail;

    if (!hasResend && !hasGmailOAuth) {
      // Fall back to Supabase Auth's native password reset email delivery.
      // Supabase sends the reset email directly through its own email system,
      // no Resend/Gmail OAuth/SMTP required.
      try {
        const bootstrap = resolveSupabaseBootstrap(env, request);
        const supabaseUrl = bootstrap.url.trim().replace(/\/+$/, '');
        const supabaseAnonKey = bootstrap.anonKey.trim();
        if (supabaseUrl && supabaseAnonKey) {
          const encodedRedirect = encodeURIComponent(callbackUrl);
          const otpRes = await fetch(
            `${supabaseUrl}/auth/v1/recover?redirect_to=${encodedRedirect}`,
            {
              method: 'POST',
              headers: {
                apikey: supabaseAnonKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ email }),
            }
          );
          if (otpRes.status === 429) {
            return json(
              {
                ok: false,
                code: 'COOLDOWN',
                message: 'Please wait 60 seconds before requesting another reset link.',
                remainingSeconds: 60,
              },
              429
            );
          }
          if (!otpRes.ok) {
            return json(
              { ok: false, code: 'PROVIDER_UNAVAILABLE', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: 0 },
              503
            );
          }
        } else {
          return json(
            { ok: false, code: 'PROVIDER_UNAVAILABLE', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: 0 },
            503
          );
        }
      } catch {
        return json(
          { ok: false, code: 'PROVIDER_UNAVAILABLE', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: 0 },
          503
        );
      }
      return json(
        {
          ...deliveryResponse('recovery_link', GENERIC_RESET_MESSAGE, 0),
        },
        200
      );
    }

    const clientIp = getClientIp(request);
    const ipLimit = await checkRateLimit(env, `password_reset_ip:${clientIp || 'unknown'}`, 20, 3600);
    if (!ipLimit.allowed) {
      return rateLimitResponse(ipLimit, 'Too many password reset requests. Please try again later.');
    }

    let rateLimit;
    try {
      rateLimit = await authorizePasswordResetRequest(env, email);
    } catch (error) {
      if (error instanceof PasswordResetRateLimitUnavailableError) {
        return json(
          { ok: false, code: 'RATE_LIMIT_UNAVAILABLE', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: 0 },
          503
        );
      }
      throw error;
    }

    if (!rateLimit.allowed) {
      return json(
        {
          ok: false,
          code: rateLimit.code,
          message: rateLimit.code === 'HOURLY_LIMIT' ? 'Too many reset requests. Please try again later.' : `Please wait ${rateLimit.remainingSeconds} seconds before requesting another reset.`,
          remainingSeconds: rateLimit.remainingSeconds,
        },
        429
      );
    }

    try {
      await ensureOtpTable(env.DB);
    } catch {
      return json(
        { ok: false, code: 'PROVIDER_UNAVAILABLE', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: rateLimit.remainingSeconds },
        503
      );
    }

    const rawOtp = generateSecureNumericOtp();
    const salt = generateSalt();
    const otpHash = await hashOtp(rawOtp, salt);

    const metadataJson = JSON.stringify({
      purpose: 'password_recovery',
      callbackUrl,
    });

    let otpWriteOk = true;
    try {
      await env.DB.prepare(
        `UPDATE auth_email_otps SET consumed_at = datetime('now') WHERE email = ? AND purpose = ? AND consumed_at IS NULL`
      ).bind(email, 'password_recovery').run();

      await env.DB.prepare(
        `INSERT INTO auth_email_otps (email, otp_hash, salt, purpose, metadata_json, attempts, max_attempts, expires_at, resend_available_at, created_at, ip_address)
         VALUES (?, ?, ?, ?, ?, 0, ${MAX_OTP_ATTEMPTS}, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+${OTP_EXPIRY_MINUTES} minutes'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+${RESEND_COOLDOWN_SECONDS} seconds'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), ?)`
      ).bind(email, otpHash, salt, 'password_recovery', metadataJson, clientIp).run();
    } catch {
      otpWriteOk = false;
    }

    if (!otpWriteOk) {
      return json(
        { ok: false, code: 'PROVIDER_UNAVAILABLE', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: rateLimit.remainingSeconds },
        503
      );
    }

    const emailHtml = buildOtpEmailHtml(rawOtp, OTP_EXPIRY_MINUTES);
    const emailText = `Your password reset code is ${rawOtp}. This code expires in ${OTP_EXPIRY_MINUTES} minutes. Never share this code with anyone.`;

    // Send via Resend (Production) or Gmail OAuth (Preview fallback)
    let sendResult;
    if (hasResend) {
      const otpSender = getCustomerOtpSender(env);
      sendResult = await sendTransactionalEmail(env, {
        to: email,
        subject: 'Your password reset code — VIJAY VISUALS',
        html: emailHtml,
        text: emailText,
        eventType: 'password_recovery_otp',
        audience: 'customer',
        tenantBrandName: otpSender.name,
        verifiedSenderEmail: otpSender.email,
        verifiedSenderDomain: otpSender.email.split('@')[1] || '',
        idempotencyKey: `pw_reset_otp_${email}_${Date.now()}`,
      });
    } else {
      // Preview fallback to Gmail OAuth
      const { sendGmailOAuthMessage } = await import('../../_gmailOAuth');
      sendResult = await sendGmailOAuthMessage(env, {
        to: email,
        subject: 'Your password reset code — VIJAY VISUALS',
        html: emailHtml,
        text: emailText,
      });
    }

    if (!sendResult.ok) {
      if (otpWriteOk) {
        try {
          await env.DB.prepare(
            `UPDATE auth_email_otps SET consumed_at = datetime('now') WHERE email = ? AND purpose = ? AND consumed_at IS NULL`
          ).bind(email, 'password_recovery').run();
        } catch {}
      }
      
      return json(
        { ok: false, code: 'EMAIL_DELIVERY_FAILED', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: rateLimit.remainingSeconds },
        503
      );
    }

    return json(deliveryResponse('otp', GENERIC_RESET_MESSAGE, rateLimit.remainingSeconds), 200);
  } catch (error) {
    // Never log provider messages, tokens, OTPs, or request bodies.
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    console.error('Password reset request failed:', errorName);
    return json(
      { ok: false, code: 'PROVIDER_ERROR', message: GENERIC_UNAVAILABLE_MESSAGE, remainingSeconds: 0 },
      500
    );
  }
}