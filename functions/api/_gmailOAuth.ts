// ============================================================================
// VIJAY VISUALS — PREVIEW-ONLY GMAIL OAUTH DELIVERY ADAPTER
// Uses a dedicated Gmail sender with the single `gmail.send` scope.
// Access tokens are verified via OAuth tokeninfo (scope + OAuth client check,
// and sender email match when available); no mailbox read scope is requested.
// ZERO secrets, OTP codes, or email bodies are logged.
// ============================================================================

import { CloudflareEnv, D1Database, isValidEmailAddress, sanitizeText } from './_shared';

/** The sole OAuth scope requested and required by the Preview OTP sender. */
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

const GMAIL_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GMAIL_TOKENINFO_ENDPOINT = 'https://oauth2.googleapis.com/tokeninfo';
const GMAIL_SEND_ENDPOINT = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const PREVIEW_SENDER_NAME = 'Vijay Visuals Preview';

const GMAIL_PROVIDER_CACHE_TABLE = 'gmail_provider_health_checks';
const GMAIL_PROVIDER_CACHE_KEY = 'gmail_oauth';
const GMAIL_PROVIDER_CACHE_SECONDS = 300;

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
 * Safe, non-secret classification of a provider failure. These machine codes
 * are the only diagnostic detail persisted to `notification_logs`; provider
 * response text is sanitized and never contains a credential.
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
  | 'sender_mismatch'
  | 'sender_verification_unavailable'
  | 'dispatch_rejected'
  | 'not_configured'
  | 'unknown_error';

export interface GmailOAuthSendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
  failure?: GmailOAuthFailure;
  httpStatus?: number;
  errorDescription?: string;
  diagnostics?: string;
  senderVerified?: boolean;
}

/** Safe shape of the configured refresh token. Never contains the token. */
export interface GmailRefreshTokenShape {
  kind: 'refresh' | 'access' | 'unknown';
  length: number;
  whitespace: boolean;
  quotes: boolean;
  labeled: boolean;
}

/** Cached, non-secret provider verification exposed to the health endpoint. */
export interface GmailProviderVerification {
  configured: boolean;
  ok: boolean;
  senderVerified: boolean;
  failure?: GmailOAuthFailure;
  httpStatus?: number;
  errorDescription?: string;
  tokenShape?: string;
  checkedAt: string;
  cached: boolean;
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
      return 'Gmail OAuth scope was rejected (invalid_scope); the token must grant gmail.send.';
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
    case 'sender_mismatch':
      return 'Authenticated Gmail account does not match the configured sender; refusing to send.';
    case 'sender_verification_unavailable':
      return 'Authenticated Gmail sender could not be verified; refusing to send.';
    case 'dispatch_rejected':
      return 'Gmail API rejected the message.';
    case 'not_configured':
      return 'Gmail OAuth sender is not configured.';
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

/**
 * Describes only the observable shape of the configured refresh token.
 * The token contents are never returned, logged, or persisted.
 */
export function inspectGmailRefreshToken(token: string): GmailRefreshTokenShape {
  const trimmed = String(token || '').trim();
  return {
    kind: /^1\/\//.test(trimmed) ? 'refresh' : /^ya29\./.test(trimmed) ? 'access' : 'unknown',
    length: trimmed.length,
    whitespace: /\s/.test(trimmed),
    quotes: /^["']|["']$/.test(trimmed),
    labeled: /^(?:GMAIL_OAUTH_REFRESH_TOKEN|refresh_token)\s*=/i.test(trimmed),
  };
}

export function describeGmailRefreshTokenShape(shape: GmailRefreshTokenShape): string {
  return [
    `token_shape=${shape.kind}`,
    `len=${shape.length}`,
    `whitespace=${shape.whitespace}`,
    `quotes=${shape.quotes}`,
    `label=${shape.labeled}`,
  ].join(',');
}

/**
 * Returns a safe explanation when the configured value is clearly not a bare
 * Google refresh token. This avoids a pointless provider call and replaces an
 * opaque `invalid_grant` with an actionable operator message. The token value
 * is never included.
 */
export function describeGmailRefreshTokenMisconfiguration(shape: GmailRefreshTokenShape): string | null {
  if (shape.kind === 'access') {
    return 'configured value is an OAuth access token (ya29...), not a refresh token';
  }
  if (shape.quotes) {
    return 'configured value is wrapped in quotes; save only the token value';
  }
  if (shape.whitespace) {
    return 'configured value contains internal whitespace or a line break';
  }
  if (shape.labeled) {
    return 'configured value includes a variable label; save only the token value';
  }
  return null;
}

/** Google OAuth client IDs are public; the numeric project prefix is safe. */
function gmailClientProject(clientId: string): string {
  const clean = String(clientId || '').trim();
  const project = clean.split('-')[0] || '';
  return /^\d{6,}$/.test(project) ? project : '';
}

/**
 * Sanitizes provider-supplied text before it can reach an audit record.
 * Removes control characters, email addresses, and credential-like tokens.
 */
function sanitizeProviderText(raw: unknown, maxLength = 160): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\b(?:1\/\/|ya29\.)[A-Za-z0-9._-]{8,}/g, '[token]')
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[token]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/** Accepts only a short machine code; anything else is discarded. */
function sanitizeProviderCode(raw: unknown, maxLength = 64): string {
  const text = String(raw ?? '').trim();
  if (!text || !/^[A-Za-z0-9_.:-]+$/.test(text)) return '';
  return text.slice(0, maxLength);
}

async function sha256Hex(value: string): Promise<string> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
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
  errorDescription?: string;
}

/**
 * Exchanges the refresh token for a short-lived access token. Provider text is
 * sanitized to a short description; the token response body is never persisted.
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
      scope?: unknown;
      error?: unknown;
      error_description?: unknown;
    } | null;
    const token = typeof data?.access_token === 'string' ? data.access_token.trim() : '';
    if (res.ok && token) {
      const grantedScopes = typeof data?.scope === 'string' ? data.scope.trim().split(/\s+/).filter(Boolean) : [];
      if (grantedScopes.length > 0 && !grantedScopes.includes(GMAIL_SEND_SCOPE)) {
        return {
          token: null,
          failure: 'invalid_scope',
          httpStatus: 403,
          errorDescription: 'OAuth token response did not grant gmail.send.',
        };
      }
      return { token, httpStatus: res.status };
    }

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
    return {
      token: null,
      failure,
      httpStatus: res.status,
      errorDescription: sanitizeProviderText(data?.error_description),
    };
  } catch {
    return { token: null, failure: 'network_error' };
  }
}

interface GmailTokenValidationResult {
  ok: boolean;
  failure?: GmailOAuthFailure;
  httpStatus?: number;
  errorDescription?: string;
}

/**
 * Validates the short-lived access token via OAuth tokeninfo without requesting
 * any mailbox-read scope: verifies `gmail.send` scope, client binding, and
 * sender email equality whenever an email claim is present.
 */
async function verifyGmailAccessToken(
  accessToken: string,
  config: GmailOAuthConfig
): Promise<GmailTokenValidationResult> {
  try {
    const res = await fetch(GMAIL_TOKENINFO_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ access_token: accessToken }).toString(),
    });
    const data = (await res.json().catch(() => null)) as {
      aud?: unknown;
      azp?: unknown;
      scope?: unknown;
      email?: unknown;
      email_verified?: unknown;
      error?: unknown;
      error_description?: unknown;
    } | null;

    if (!res.ok || !data) {
      return {
        ok: false,
        failure: 'sender_verification_unavailable',
        httpStatus: res.status,
        errorDescription: sanitizeProviderText(
          data?.error_description ||
            data?.error ||
            (res.status === 401 || res.status === 403
              ? 'Gmail token verification unavailable.'
              : 'OAuth token validation failed.')
        ),
      };
    }

    const scopes = String(data.scope || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!scopes.includes(GMAIL_SEND_SCOPE)) {
      return {
        ok: false,
        failure: 'invalid_scope',
        httpStatus: 403,
        errorDescription: 'OAuth access token does not grant gmail.send.',
      };
    }

    const aud = typeof data.aud === 'string' ? data.aud.trim() : '';
    const azp = typeof data.azp === 'string' ? data.azp.trim() : '';
    if ((aud || azp) && aud !== config.clientId && azp !== config.clientId) {
      return {
        ok: false,
        failure: 'unauthorized_client',
        httpStatus: 403,
        errorDescription: 'OAuth access token was issued for a different client.',
      };
    }

    const tokenEmail = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (tokenEmail) {
      if (data.email_verified === false || data.email_verified === 'false') {
        return {
          ok: false,
          failure: 'sender_verification_unavailable',
          httpStatus: 403,
          errorDescription: 'Authenticated Google sender email is not verified.',
        };
      }
      if (tokenEmail !== config.senderEmail) {
        return {
          ok: false,
          failure: 'sender_mismatch',
          httpStatus: res.status,
        };
      }
    }

    return { ok: true, httpStatus: res.status };
  } catch {
    return { ok: false, failure: 'network_error' };
  }
}

function buildFailureDetail(base: string, errorDescription?: string, diagnostics?: string): string {
  // Diagnostics come before provider text so the safe machine-readable detail
  // survives the bounded audit-log column even when Google returns a long
  // description.
  return [
    base,
    diagnostics || '',
    errorDescription ? `google_error_description=${errorDescription}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Sends one message through Gmail API using OAuth. Callers receive only safe
 * diagnostic detail; no token, MIME body, or raw provider response is exposed.
 */
export async function sendGmailOAuthMessage(
  env: CloudflareEnv,
  options: GmailOAuthSendOptions
): Promise<GmailOAuthSendResult> {
  const config = readGmailOAuthConfig(env);
  if (!config) {
    return { ok: false, error: 'Gmail OAuth sender is not configured.', failure: 'not_configured' };
  }

  const raw = buildRawMessage(config, options);
  if (!raw) {
    return { ok: false, error: 'Invalid recipient email address.' };
  }

  const shape = inspectGmailRefreshToken(config.refreshToken);
  const clientProject = gmailClientProject(config.clientId);
  const diagnostics = [
    describeGmailRefreshTokenShape(shape),
    clientProject ? `client_project=${clientProject}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const shapeProblem = describeGmailRefreshTokenMisconfiguration(shape);
  if (shapeProblem) {
    return {
      ok: false,
      error: buildFailureDetail(
        `Gmail OAuth refresh token is misconfigured: ${shapeProblem}.`,
        undefined,
        diagnostics
      ),
      failure: 'invalid_request',
      diagnostics,
      senderVerified: false,
    };
  }

  const accessToken = await exchangeRefreshToken(config);
  if (!accessToken.token) {
    const failure = accessToken.failure || 'unknown_error';
    return {
      ok: false,
      error: buildFailureDetail(describeGmailOAuthFailure(failure), accessToken.errorDescription, diagnostics),
      failure,
      httpStatus: accessToken.httpStatus,
      errorDescription: accessToken.errorDescription,
      diagnostics,
      senderVerified: false,
    };
  }

  // Fail closed when token validation fails: verifies gmail.send scope,
  // client binding, and sender identity match whenever an email claim exists.
  const tokenCheck = await verifyGmailAccessToken(accessToken.token, config);
  if (!tokenCheck.ok) {
    const failure = tokenCheck.failure || 'sender_verification_unavailable';
    return {
      ok: false,
      error: buildFailureDetail(describeGmailOAuthFailure(failure), tokenCheck.errorDescription, diagnostics),
      failure,
      httpStatus: tokenCheck.httpStatus,
      errorDescription: tokenCheck.errorDescription,
      diagnostics,
      senderVerified: false,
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
      const data = (await res.json().catch(() => null)) as {
        error?: { status?: unknown; message?: unknown; errors?: Array<{ reason?: unknown }> };
      } | null;
      const detail = [
        'Gmail API dispatch failed.',
        `http_status=${res.status}`,
        diagnostics,
        sanitizeProviderCode(data?.error?.status)
          ? `google_error_status=${sanitizeProviderCode(data?.error?.status)}`
          : '',
        sanitizeProviderCode(data?.error?.errors?.[0]?.reason)
          ? `google_error_reason=${sanitizeProviderCode(data?.error?.errors?.[0]?.reason)}`
          : '',
        sanitizeProviderText(data?.error?.message)
          ? `google_error_description=${sanitizeProviderText(data?.error?.message)}`
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      return {
        ok: false,
        error: detail,
        failure: 'dispatch_rejected',
        httpStatus: res.status,
        diagnostics,
        senderVerified: true,
      };
    }

    const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
    const messageId = typeof data?.id === 'string' && data.id ? data.id : `gmail_${Date.now()}`;
    return { ok: true, messageId, senderVerified: true };
  } catch {
    return {
      ok: false,
      error: buildFailureDetail('Gmail API dispatch failed.', undefined, diagnostics),
      failure: 'dispatch_rejected',
      diagnostics,
      senderVerified: true,
    };
  }
}

async function ensureGmailProviderTable(db: D1Database): Promise<boolean> {
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS ${GMAIL_PROVIDER_CACHE_TABLE} (
          provider TEXT PRIMARY KEY,
          ok INTEGER NOT NULL DEFAULT 0,
          sender_verified INTEGER NOT NULL DEFAULT 0,
          failure TEXT NOT NULL DEFAULT '',
          http_status INTEGER,
          error_description TEXT NOT NULL DEFAULT '',
          token_shape TEXT NOT NULL DEFAULT '',
          token_fingerprint TEXT NOT NULL DEFAULT '',
          client_project TEXT NOT NULL DEFAULT '',
          checked_at TEXT NOT NULL,
          checked_at_epoch INTEGER NOT NULL
        )`
      )
      .run();
    return true;
  } catch {
    return false;
  }
}

interface CachedProviderRow {
  ok: number;
  sender_verified: number;
  failure: string;
  http_status: number | null;
  error_description: string;
  token_shape: string;
  token_fingerprint: string;
  checked_at: string;
  checked_at_epoch: number;
}

async function readGmailProviderCache(
  db: D1Database,
  fingerprint: string
): Promise<{ ageSeconds: number; verification: GmailProviderVerification } | null> {
  try {
    const row = await db
      .prepare(
        `SELECT ok, sender_verified, failure, http_status, error_description,
                token_shape, token_fingerprint, checked_at, checked_at_epoch
         FROM ${GMAIL_PROVIDER_CACHE_TABLE}
         WHERE provider = ? LIMIT 1`
      )
      .bind(GMAIL_PROVIDER_CACHE_KEY)
      .first<CachedProviderRow>();
    if (!row) return null;
    if (String(row.token_fingerprint || '') !== fingerprint) return null;

    const ageSeconds = Math.max(0, Math.floor(Date.now() / 1000) - Number(row.checked_at_epoch || 0));
    const failure = String(row.failure || '') as GmailOAuthFailure;
    return {
      ageSeconds,
      verification: {
        configured: true,
        ok: Number(row.ok) === 1,
        senderVerified: Number(row.sender_verified) === 1,
        failure: failure || undefined,
        httpStatus: row.http_status === null ? undefined : Number(row.http_status),
        errorDescription: String(row.error_description || '') || undefined,
        tokenShape: String(row.token_shape || '') || undefined,
        checkedAt: String(row.checked_at || ''),
        cached: false,
      },
    };
  } catch {
    return null;
  }
}

async function writeGmailProviderCache(
  db: D1Database,
  result: GmailProviderVerification,
  meta: { tokenShape: string; tokenFingerprint: string; clientProject: string }
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO ${GMAIL_PROVIDER_CACHE_TABLE} (
          provider, ok, sender_verified, failure, http_status, error_description,
          token_shape, token_fingerprint, client_project, checked_at, checked_at_epoch
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(provider) DO UPDATE SET
          ok = excluded.ok,
          sender_verified = excluded.sender_verified,
          failure = excluded.failure,
          http_status = excluded.http_status,
          error_description = excluded.error_description,
          token_shape = excluded.token_shape,
          token_fingerprint = excluded.token_fingerprint,
          client_project = excluded.client_project,
          checked_at = excluded.checked_at,
          checked_at_epoch = excluded.checked_at_epoch`
      )
      .bind(
        GMAIL_PROVIDER_CACHE_KEY,
        result.ok ? 1 : 0,
        result.senderVerified ? 1 : 0,
        result.failure || '',
        result.httpStatus ?? null,
        result.errorDescription || '',
        meta.tokenShape,
        meta.tokenFingerprint,
        meta.clientProject,
        result.checkedAt,
        Math.floor(Date.now() / 1000)
      )
      .run();
  } catch {
    // Provider cache is best-effort; a cache failure never blocks sending.
  }
}

async function runGmailProviderCheck(
  config: GmailOAuthConfig,
  meta: { tokenShape: string; checkedAt: string }
): Promise<GmailProviderVerification> {
  const exchange = await exchangeRefreshToken(config);
  if (!exchange.token) {
    return {
      configured: true,
      ok: false,
      senderVerified: false,
      failure: exchange.failure || 'unknown_error',
      httpStatus: exchange.httpStatus,
      errorDescription: exchange.errorDescription,
      tokenShape: meta.tokenShape,
      checkedAt: meta.checkedAt,
      cached: false,
    };
  }

  const tokenCheck = await verifyGmailAccessToken(exchange.token, config);
  if (!tokenCheck.ok) {
    return {
      configured: true,
      ok: false,
      senderVerified: false,
      failure: tokenCheck.failure || 'sender_verification_unavailable',
      httpStatus: tokenCheck.httpStatus,
      errorDescription: tokenCheck.errorDescription,
      tokenShape: meta.tokenShape,
      checkedAt: meta.checkedAt,
      cached: false,
    };
  }

  return {
    configured: true,
    ok: true,
    senderVerified: true,
    httpStatus: tokenCheck.httpStatus,
    tokenShape: meta.tokenShape,
    checkedAt: meta.checkedAt,
    cached: false,
  };
}

/**
 * Performs a real token exchange + OAuth tokeninfo validation and caches the safe
 * result in D1. The cache is keyed by a non-reversible token fingerprint so a
 * newly configured refresh token is re-verified immediately.
 */
export async function verifyGmailProvider(
  env: CloudflareEnv,
  options: { maxAgeSeconds?: number } = {}
): Promise<GmailProviderVerification> {
  const checkedAt = new Date().toISOString();
  const config = readGmailOAuthConfig(env);
  if (!config) {
    return {
      configured: false,
      ok: false,
      senderVerified: false,
      failure: 'not_configured',
      checkedAt,
      cached: false,
    };
  }

  const shape = inspectGmailRefreshToken(config.refreshToken);
  const tokenShape = describeGmailRefreshTokenShape(shape);
  const tokenFingerprint = (await sha256Hex(config.refreshToken)).slice(0, 12);
  const clientProject = gmailClientProject(config.clientId);
  const maxAge = Math.max(0, Number(options.maxAgeSeconds ?? GMAIL_PROVIDER_CACHE_SECONDS));
  const db = env.DB;

  const shapeProblem = describeGmailRefreshTokenMisconfiguration(shape);
  if (shapeProblem) {
    return {
      configured: true,
      ok: false,
      senderVerified: false,
      failure: 'invalid_request',
      errorDescription: `Configured value is not a usable refresh token: ${shapeProblem}.`,
      tokenShape,
      checkedAt,
      cached: false,
    };
  }

  const tableReady = db ? await ensureGmailProviderTable(db) : false;
  if (db && tableReady && maxAge > 0) {
    const cached = await readGmailProviderCache(db, tokenFingerprint);
    if (cached && cached.ageSeconds <= maxAge) {
      return { ...cached.verification, cached: true };
    }
  }

  let result: GmailProviderVerification;
  try {
    result = await runGmailProviderCheck(config, { tokenShape, checkedAt });
  } catch {
    result = {
      configured: true,
      ok: false,
      senderVerified: false,
      failure: 'unknown_error',
      tokenShape,
      checkedAt,
      cached: false,
    };
  }

  if (db && tableReady) {
    await writeGmailProviderCache(db, result, { tokenShape, tokenFingerprint, clientProject });
  }
  return result;
}
