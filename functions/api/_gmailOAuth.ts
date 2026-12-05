// ============================================================================
// VIJAY VISUALS — PREVIEW-ONLY GMAIL OAUTH DELIVERY ADAPTER
// Uses a dedicated Gmail sender with the narrow `gmail.send` scope.
// ZERO secrets, OTP codes, or email bodies are logged.
// ============================================================================

import { CloudflareEnv, isValidEmailAddress, sanitizeText } from './_shared';

/** The only OAuth scope this adapter can ever request or use. */
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

const GMAIL_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GMAIL_SEND_ENDPOINT = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const PREVIEW_SENDER_NAME = 'Vijay Visuals Preview';

interface GmailOAuthConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  senderEmail: string;
}

export interface GmailOAuthSendOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Safe, non-secret classification of a token-endpoint failure. These machine
 * codes are the only diagnostic detail persisted to `notification_logs`; the
 * provider response body is always discarded so no credential can leak.
 */
export type GmailOAuthFailure =
  | 'invalid_grant'
  | 'invalid_client'
  | 'unauthorized_client'
  | 'invalid_scope'
  | 'access_denied'
  | 'invalid_request'
  | 'unsupported_grant_type'
  | 'rate_limited'
  | 'server_error'
  | 'network_error'
  | 'unknown_error';

export interface GmailOAuthSendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
  failure?: GmailOAuthFailure;
  httpStatus?: number;
}

const KNOWN_OAUTH_ERROR_CODES = new Set<string>([
  'invalid_grant',
  'invalid_client',
  'unauthorized_client',
  'invalid_scope',
  'access_denied',
  'invalid_request',
  'unsupported_grant_type',
]);

/** Maps a safe OAuth error code to operator guidance without exposing secrets. */
function describeGmailOAuthFailure(failure: GmailOAuthFailure): string {
  switch (failure) {
    case 'invalid_grant':
      return 'Gmail OAuth refresh token was rejected (invalid_grant); the Preview sender authorization expired or was revoked.';
    case 'invalid_client':
      return 'Gmail OAuth client credentials were rejected (invalid_client).';
    case 'unauthorized_client':
      return 'Gmail OAuth client is not authorized for this grant (unauthorized_client).';
    case 'invalid_scope':
      return 'Gmail OAuth scope was rejected (invalid_scope).';
    case 'access_denied':
      return 'Gmail OAuth access was denied (access_denied).';
    case 'invalid_request':
      return 'Gmail OAuth token request was rejected (invalid_request).';
    case 'unsupported_grant_type':
      return 'Gmail OAuth grant type is unsupported (unsupported_grant_type).';
    case 'rate_limited':
      return 'Gmail OAuth token endpoint rate-limited the request.';
    case 'server_error':
      return 'Gmail OAuth token endpoint returned a server error.';
    case 'network_error':
      return 'Gmail OAuth token endpoint was unreachable.';
    default:
      return 'Gmail OAuth token exchange failed.';
  }
}

/** Reads trimmed Gmail OAuth secrets without ever returning them to callers. */
function readGmailOAuthConfig(env: CloudflareEnv): GmailOAuthConfig | null {
  const clientId = String(env.GMAIL_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = String(env.GMAIL_OAUTH_CLIENT_SECRET || '').trim();
  const refreshToken = String(env.GMAIL_OAUTH_REFRESH_TOKEN || '').trim();
  const senderEmail = String(env.GMAIL_SENDER_EMAIL || '').trim().toLowerCase();

  if (!clientId || !clientSecret || !refreshToken || !isValidEmailAddress(senderEmail)) {
    return null;
  }
  return { clientId, clientSecret, refreshToken, senderEmail };
}

/** Safe boolean only; never exposes credential values or sender identity. */
export function isGmailOAuthConfigured(env: CloudflareEnv): boolean {
  return Boolean(readGmailOAuthConfig(env));
}

function base64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64Url(value: string): string {
  return base64Utf8(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeHeader(value: string): string {
  const clean = sanitizeText(value, 200).replace(/[\r\n]+/g, ' ').trim();
  return `=?UTF-8?B?${base64Utf8(clean)}?=`;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Builds a minimal multipart/alternative RFC 5322 message. All headers are
 * sanitized and encoded so user-controlled values cannot inject headers.
 */
function buildRawMessage(config: GmailOAuthConfig, options: GmailOAuthSendOptions): string | null {
  const to = String(options.to || '').trim().toLowerCase();
  if (!isValidEmailAddress(to)) return null;

  const plainText = sanitizeText(options.text || options.html || 'This message contains HTML content.', 20000);
  const htmlText = String(options.html || '');
  const boundary = `vv_${Date.now()}_${randomHex(8)}`;

  const mime = [
    `From: ${encodeHeader(PREVIEW_SENDER_NAME)} <${config.senderEmail}>`,
    `To: ${to}`,
    `Subject: ${encodeHeader(options.subject || 'Notification')}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Utf8(plainText),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Utf8(htmlText),
    '',
    `--${boundary}--`,
    '',
  ].join('\r\n');

  return base64Url(mime);
}

interface AccessTokenExchange {
  token: string | null;
  failure?: GmailOAuthFailure;
  httpStatus?: number;
}

/**
 * Exchanges the refresh token for a short-lived access token. The provider
 * response body is deliberately discarded; only the safe machine error code
 * (for example `invalid_grant`) is retained for operator diagnostics.
 */
async function exchangeRefreshToken(config: GmailOAuthConfig): Promise<AccessTokenExchange> {
  try {
    const res = await fetch(GMAIL_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: config.refreshToken,
        grant_type: 'refresh_token',
        scope: GMAIL_SEND_SCOPE,
      }).toString(),
    });

    const data = (await res.json().catch(() => null)) as {
      access_token?: unknown;
      error?: unknown;
    } | null;
    const token = typeof data?.access_token === 'string' ? data.access_token.trim() : '';
    if (res.ok && token) return { token, httpStatus: res.status };

    const rawError = typeof data?.error === 'string' ? data.error.trim().toLowerCase() : '';
    let failure: GmailOAuthFailure;
    if (KNOWN_OAUTH_ERROR_CODES.has(rawError)) {
      failure = rawError as GmailOAuthFailure;
    } else if (res.status === 429) {
      failure = 'rate_limited';
    } else if (res.status >= 500) {
      failure = 'server_error';
    } else {
      failure = 'unknown_error';
    }
    return { token: null, failure, httpStatus: res.status };
  } catch {
    return { token: null, failure: 'network_error' };
  }
}

/**
 * Sends one message through Gmail API using OAuth. Callers receive only a
 * generic failure reason; no token, MIME body, or provider response is exposed.
 */
export async function sendGmailOAuthMessage(
  env: CloudflareEnv,
  options: GmailOAuthSendOptions
): Promise<GmailOAuthSendResult> {
  const config = readGmailOAuthConfig(env);
  if (!config) {
    return { ok: false, error: 'Gmail OAuth sender is not configured.' };
  }

  const raw = buildRawMessage(config, options);
  if (!raw) {
    return { ok: false, error: 'Invalid recipient email address.' };
  }

  const accessToken = await exchangeRefreshToken(config);
  if (!accessToken.token) {
    const failure = accessToken.failure || 'unknown_error';
    return {
      ok: false,
      error: describeGmailOAuthFailure(failure),
      failure,
      httpStatus: accessToken.httpStatus,
    };
  }

  try {
    const res = await fetch(GMAIL_SEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });
    if (!res.ok) {
      return { ok: false, error: 'Gmail API dispatch failed.', httpStatus: res.status };
    }

    const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
    const messageId = typeof data?.id === 'string' && data.id ? data.id : `gmail_${Date.now()}`;
    return { ok: true, messageId };
  } catch {
    return { ok: false, error: 'Gmail API dispatch failed.' };
  }
}
