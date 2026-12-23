// ============================================================================
// Supabase password-recovery helpers
// Pure, dependency-free helpers used by AuthModal/useAuth and local tests.
// Reset requests are gated by the server-side D1 rate limiter; no fake success
// paths exist and completion still requires the real Supabase recovery session.
// ============================================================================

export const PASSWORD_RESET_REQUEST_COOLDOWN_SECONDS = 60;
export const PASSWORD_RESET_RATE_LIMIT_WINDOW_SECONDS = 60 * 60;
export const PASSWORD_RESET_COOLDOWN_STORAGE_KEY = 'vv_password_reset_requested_at';
export const PASSWORD_RESET_HOURLY_BLOCK_STORAGE_KEY = 'vv_password_reset_hourly_block_until';

export const PASSWORD_RESET_GENERIC_MESSAGE =
  'If an account exists for this email, password reset instructions have been sent. Please check your inbox.';
export const PASSWORD_RESET_UNAVAILABLE_MESSAGE =
  'Password reset is unavailable right now. Please try again later.';
export const PASSWORD_RESET_RATE_LIMIT_MESSAGE =
  'Too many reset requests. Please wait before trying again.';
export const PASSWORD_RESET_INVALID_EMAIL_MESSAGE = 'Please enter a valid email address.';
export const PASSWORD_RESET_NO_CALLBACK_MESSAGE =
  'Unable to determine the password reset callback URL. Please try again from the site.';
export const AUTH_PROVIDER_ERROR_MESSAGE =
  'Unable to complete this request right now. Please try again.';
export const PASSWORD_RECOVERY_INVALID_MESSAGE =
  'This password reset link is invalid or has expired. Please request a new one.';
export const PASSWORD_UPDATE_INVALID_PASSWORD_MESSAGE =
  'New password must be at least 6 characters long.';
export const PASSWORD_UPDATE_MISMATCH_MESSAGE = 'Passwords do not match.';
export const PASSWORD_UPDATE_FAILED_MESSAGE =
  'Unable to update your password right now. Please request a new reset link or try again later.';
export const PASSWORD_UPDATE_SUCCESS_MESSAGE =
  'Password updated successfully. You can now continue signed in.';
export const PASSWORD_UPDATE_REVOCATION_WARNING_MESSAGE =
  'Password updated, but other active sessions could not be signed out. Please sign out on all devices manually.';

interface ProviderResult {
  error?: { message?: string } | null;
}

interface SessionResult {
  data?: { session?: RecoverySession | null } | null;
  error?: { message?: string } | null;
}

export interface RecoverySession {
  access_token?: string;
  user?: { id?: string | null } | null;
}

/** Minimal structural type so these helpers can be unit tested without a browser SDK. */
export interface PasswordRecoveryClient {
  auth: {
    resetPasswordForEmail(email: string, options: { redirectTo: string }): Promise<ProviderResult>;
    getSession(): Promise<SessionResult>;
    updateUser(attributes: { password: string }): Promise<ProviderResult>;
    signOut?(options?: { scope: 'others' | 'global' | 'local' }): Promise<ProviderResult>;
    verifyOtp?(params: { token_hash: string; type: 'recovery' }): Promise<ProviderResult>;
    exchangeCodeForSession?(authCode: string): Promise<ProviderResult>;
  };
}

export const PENDING_RECOVERY_SESSION_KEY = 'vv_password_recovery_pending';

let capturedInitialRecoveryHref: string | null =
  typeof window !== 'undefined' ? window.location.href : null;

/**
 * Captures the initial browser URL before Supabase SDK initialization can strip
 * recovery hashes or query parameters (e.g. `#access_token=...&type=recovery`).
 */
export function captureInitialRecoveryHref(explicitHref?: string | null): string {
  if (typeof explicitHref === 'string') {
    capturedInitialRecoveryHref = explicitHref;
  } else if (capturedInitialRecoveryHref === null && typeof window !== 'undefined') {
    capturedInitialRecoveryHref = window.location.href;
  }
  return capturedInitialRecoveryHref || '';
}

/**
 * Returns recovery state from the live URL if present, falling back to the
 * pre-initialization URL captured before Supabase processed/cleaned the hash.
 */
export function getInitialRecoveryUrlState(currentHref?: string | null): RecoveryUrlState {
  const liveHref =
    typeof currentHref === 'string'
      ? currentHref
      : typeof window !== 'undefined'
        ? window.location.href
        : '';
  const liveState = extractRecoveryUrlState(liveHref);
  if (liveState.hasRecoveryParams || liveState.hasError) {
    return liveState;
  }
  if (capturedInitialRecoveryHref && capturedInitialRecoveryHref !== liveHref) {
    return extractRecoveryUrlState(capturedInitialRecoveryHref);
  }
  return liveState;
}

export interface RecoveryUrlState {
  hasRecoveryParams: boolean;
  hasHashRecovery: boolean;
  hasQueryRecovery: boolean;
  tokenHash: string;
  pkceCode: string;
  hasError: boolean;
  isExpired: boolean;
  errorCode: string;
  errorDescription: string;
}

/**
 * Inspects URL hash + query parameters for Supabase recovery tokens or recovery errors
 * without persisting or logging any secret tokens.
 */
export function extractRecoveryUrlState(rawHref?: string | null): RecoveryUrlState {
  const empty: RecoveryUrlState = {
    hasRecoveryParams: false,
    hasHashRecovery: false,
    hasQueryRecovery: false,
    tokenHash: '',
    pkceCode: '',
    hasError: false,
    isExpired: false,
    errorCode: '',
    errorDescription: '',
  };
  const href = String(rawHref || '').trim();
  if (!href) return empty;
  try {
    const parsed = new URL(href, 'https://vijay-visuals-site.pages.dev');
    const searchParams = parsed.searchParams;
    const rawHash = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
    const hashParams = new URLSearchParams(rawHash);

    const hashType = String(hashParams.get('type') || '').toLowerCase();
    const searchType = String(searchParams.get('type') || '').toLowerCase();
    const accessToken = String(hashParams.get('access_token') || '').trim();
    const tokenHash = String(searchParams.get('token_hash') || hashParams.get('token_hash') || '').trim();
    const pkceCode = String(searchParams.get('code') || '').trim();

    const error = String(hashParams.get('error') || searchParams.get('error') || '').trim().toLowerCase();
    const errorCode = String(hashParams.get('error_code') || searchParams.get('error_code') || '').trim().toLowerCase();
    const errorDescription = String(
      hashParams.get('error_description') || searchParams.get('error_description') || ''
    ).trim();

    const hasHashRecovery = hashType === 'recovery' && (Boolean(accessToken) || rawHash.includes('type=recovery'));
    const hasQueryRecovery =
      (searchType === 'recovery' && (Boolean(tokenHash) || Boolean(pkceCode) || parsed.search.includes('type=recovery'))) ||
      Boolean(tokenHash && searchType === 'recovery');

    const descLower = errorDescription.toLowerCase();
    const looksLikeRecoveryError =
      Boolean(error || errorCode) &&
      (hashType === 'recovery' ||
        searchType === 'recovery' ||
        errorCode === 'otp_expired' ||
        descLower.includes('expired') ||
        descLower.includes('email link') ||
        descLower.includes('recovery'));

    const isExpired =
      errorCode === 'otp_expired' || descLower.includes('expired') || descLower.includes('invalid');

    return {
      hasRecoveryParams: !looksLikeRecoveryError && (hasHashRecovery || hasQueryRecovery || (Boolean(pkceCode) && searchType === 'recovery')),
      hasHashRecovery: !looksLikeRecoveryError && hasHashRecovery,
      hasQueryRecovery: !looksLikeRecoveryError && hasQueryRecovery,
      tokenHash: !looksLikeRecoveryError && searchType === 'recovery' ? tokenHash : '',
      pkceCode: !looksLikeRecoveryError && searchType === 'recovery' ? pkceCode : '',
      hasError: looksLikeRecoveryError,
      isExpired: looksLikeRecoveryError && isExpired,
      errorCode,
      errorDescription,
    };
  } catch {
    const hashLower = href.toLowerCase();
    return {
      ...empty,
      hasRecoveryParams: hashLower.includes('type=recovery'),
      hasHashRecovery: hashLower.includes('type=recovery'),
    };
  }
}

/**
 * Removes recovery hash/query parameters from the browser address bar only after
 * recovery tokens or error parameters have been handled.
 */
export function buildCleanRecoveryReturnUrl(rawHref?: string | null): string {
  const href = String(rawHref || '').trim();
  if (!href) return '/';
  try {
    const parsed = new URL(href, 'https://vijay-visuals-site.pages.dev');
    for (const key of ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description']) {
      parsed.searchParams.delete(key);
    }
    const query = parsed.searchParams.toString();
    return `${parsed.pathname || '/'}${query ? `?${query}` : ''}`;
  } catch {
    return '/';
  }
}

function getRecoverySessionStorage(): CooldownStorage | null {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch {
    // Private browsing / restricted storage fallback
  }
  return null;
}

export function markPendingPasswordRecovery(
  storage: CooldownStorage | null | undefined = getRecoverySessionStorage()
): void {
  try {
    storage?.setItem(PENDING_RECOVERY_SESSION_KEY, '1');
  } catch {}
}

export function clearPendingPasswordRecovery(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(PENDING_RECOVERY_SESSION_KEY);
    }
  } catch {}
}

export function hasPendingPasswordRecovery(
  storage: CooldownStorage | null | undefined = getRecoverySessionStorage()
): boolean {
  try {
    return storage?.getItem(PENDING_RECOVERY_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Completes token_hash or PKCE code verification when a callback URL carries
 * query-string recovery parameters that require explicit SDK verification.
 */
export async function establishRecoverySessionFromUrl(
  client: PasswordRecoveryClient | null | undefined,
  urlState: RecoveryUrlState
): Promise<{ ok: boolean; attempted: boolean }> {
  if (!client) return { ok: false, attempted: false };
  if (urlState.hasError) return { ok: false, attempted: false };

  try {
    if (urlState.tokenHash && typeof client.auth.verifyOtp === 'function') {
      const { error } = await client.auth.verifyOtp({
        token_hash: urlState.tokenHash,
        type: 'recovery',
      });
      if (error) return { ok: false, attempted: true };
      const valid = await verifyRecoverySession(client);
      return { ok: valid, attempted: true };
    }

    if (urlState.pkceCode) {
      const alreadyActive = await verifyRecoverySession(client);
      if (alreadyActive) return { ok: true, attempted: true };
      if (typeof client.auth.exchangeCodeForSession === 'function') {
        const { error } = await client.auth.exchangeCodeForSession(urlState.pkceCode);
        if (error) return { ok: false, attempted: true };
        const valid = await verifyRecoverySession(client);
        return { ok: valid, attempted: true };
      }
    }
  } catch {
    return { ok: false, attempted: true };
  }
  return { ok: false, attempted: false };
}

export type ResetRequestDelivery = 'otp' | 'recovery_link';

export function resolveResetRequestMode(
  delivery?: ResetRequestDelivery
): 'forgot' | 'verify_reset_otp' {
  return delivery === 'recovery_link' ? 'forgot' : 'verify_reset_otp';
}

export interface RecoveryActionResult {
  ok: boolean;
  message: string;
  delivery?: ResetRequestDelivery;
  code:
    | 'SUCCESS'
    | 'SUCCESS_WITHOUT_REVOCATION'
    | 'INVALID_EMAIL'
    | 'NO_CLIENT'
    | 'NO_CALLBACK'
    | 'RATE_LIMITED'
    | 'PROVIDER_ERROR'
    | 'INVALID_RECOVERY_SESSION'
    | 'INVALID_PASSWORD'
    | 'PASSWORD_MISMATCH';
  sessionsRevoked?: boolean;
  remainingSeconds?: number;
  rateLimitCode?: 'COOLDOWN' | 'HOURLY_LIMIT';
  blockUntil?: number;
}

export function normalizeEmail(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmail(raw: unknown): boolean {
  const email = normalizeEmail(raw);
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getPasswordResetRedirectUrl(origin: unknown): string {
  const cleanOrigin = String(origin || '').trim().replace(/\/+$/, '');
  return cleanOrigin ? `${cleanOrigin}/` : '';
}

export function remainingResetCooldownSeconds(
  lastRequestedAt: number | null | undefined,
  now: number = Date.now()
): number {
  if (!lastRequestedAt || !Number.isFinite(lastRequestedAt)) return 0;
  const remaining = Math.ceil(
    (lastRequestedAt + PASSWORD_RESET_REQUEST_COOLDOWN_SECONDS * 1000 - now) / 1000
  );
  return remaining > 0 ? remaining : 0;
}

export interface CooldownStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** localStorage holds only a timestamp — no email, token, or reset link. */
export function getPasswordResetCooldownStorage(): CooldownStorage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Storage can be disabled by browser privacy settings.
  }
  return null;
}

export function loadPasswordResetRequestTimestamp(
  storage: CooldownStorage | null | undefined = getPasswordResetCooldownStorage()
): number | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PASSWORD_RESET_COOLDOWN_STORAGE_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) return null;
    return Math.min(value, Date.now());
  } catch {
    return null;
  }
}

export function savePasswordResetRequestTimestamp(
  timestamp: number,
  storage: CooldownStorage | null | undefined = getPasswordResetCooldownStorage()
): number {
  const now = Date.now();
  const clean = Number.isFinite(timestamp) && timestamp > 0 ? Math.min(timestamp, now) : now;
  try {
    storage?.setItem(PASSWORD_RESET_COOLDOWN_STORAGE_KEY, String(clean));
  } catch {
    // In-memory state still enforces the cooldown for this session.
  }
  return clean;
}

export function restorePasswordResetCooldown(
  storage: CooldownStorage | null | undefined = getPasswordResetCooldownStorage(),
  now: number = Date.now()
): { lastRequestedAt: number | null; remainingSeconds: number } {
  const lastRequestedAt = loadPasswordResetRequestTimestamp(storage);
  return {
    lastRequestedAt,
    remainingSeconds: remainingResetCooldownSeconds(lastRequestedAt, now),
  };
}

/** Absolute server-derived hourly block timestamp — no email, token, or reset link stored. */
export function remainingPasswordResetHourlyBlockSeconds(
  blockedUntil: number | null | undefined,
  now: number = Date.now()
): number {
  if (!blockedUntil || !Number.isFinite(blockedUntil)) return 0;
  return Math.max(0, Math.ceil((blockedUntil - now) / 1000));
}

export function loadPasswordResetHourlyBlock(
  storage: CooldownStorage | null | undefined = getPasswordResetCooldownStorage(),
  now: number = Date.now()
): number | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PASSWORD_RESET_HOURLY_BLOCK_STORAGE_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= now) return null;
    return value;
  } catch {
    return null;
  }
}

export function savePasswordResetHourlyBlock(
  blockedUntil: number,
  storage: CooldownStorage | null | undefined = getPasswordResetCooldownStorage()
): number | null {
  const now = Date.now();
  const clean = Number.isFinite(blockedUntil) && blockedUntil > now ? blockedUntil : 0;
  try {
    storage?.setItem(PASSWORD_RESET_HOURLY_BLOCK_STORAGE_KEY, String(clean));
  } catch {
    // In-memory state still enforces the block for this session.
  }
  return clean || null;
}

export function restorePasswordResetHourlyBlock(
  storage: CooldownStorage | null | undefined = getPasswordResetCooldownStorage(),
  now: number = Date.now()
): { blockedUntil: number | null; remainingSeconds: number } {
  const blockedUntil = loadPasswordResetHourlyBlock(storage, now);
  return {
    blockedUntil,
    remainingSeconds: remainingPasswordResetHourlyBlockSeconds(blockedUntil, now),
  };
}

export function isRecoverySession(session: unknown): session is RecoverySession {
  if (!session || typeof session !== 'object') return false;
  const candidate = session as RecoverySession;
  return Boolean(candidate.access_token && candidate.user?.id);
}

export async function verifyRecoverySession(client: PasswordRecoveryClient): Promise<boolean> {
  try {
    const { data, error } = await client.auth.getSession();
    if (error) return false;
    return isRecoverySession(data?.session);
  } catch {
    return false;
  }
}

export type PasswordResetFetch = (
  input: string,
  init?: RequestInit
) => Promise<Response>;

/**
 * Requests a reset through the server-side D1 rate-limit gate. The redirect is
 * chosen server-side from PASSWORD_RESET_ALLOWED_ORIGINS; any client redirect
 * argument is ignored and is never sent to the server or Supabase.
 */
export async function requestPasswordReset(
  _client: PasswordRecoveryClient | null | undefined,
  rawEmail: unknown,
  _ignoredRedirectTo?: unknown,
  fetchImpl: PasswordResetFetch = (input, init) => fetch(input, init)
): Promise<RecoveryActionResult> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    return { ok: false, code: 'INVALID_EMAIL', message: PASSWORD_RESET_INVALID_EMAIL_MESSAGE };
  }

  try {
    const response = await fetchImpl('/api/auth/password/reset-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      remainingSeconds?: number;
      delivery?: ResetRequestDelivery;
    };
    const remainingSeconds =
      Number.isFinite(payload.remainingSeconds) && Number(payload.remainingSeconds) > 0
        ? Math.ceil(Number(payload.remainingSeconds))
        : 0;
    const rateLimitCode =
      payload.code === 'HOURLY_LIMIT' || payload.code === 'COOLDOWN' ? payload.code : undefined;

    if (response.ok && payload.ok) {
      return {
        ok: true,
        code: 'SUCCESS',
        message: PASSWORD_RESET_GENERIC_MESSAGE,
        delivery: payload.delivery,
        remainingSeconds: remainingSeconds || PASSWORD_RESET_REQUEST_COOLDOWN_SECONDS,
      };
    }

    if (rateLimitCode || response.status === 429) {
      const effectiveSeconds =
        remainingSeconds ||
        (rateLimitCode === 'HOURLY_LIMIT'
          ? PASSWORD_RESET_RATE_LIMIT_WINDOW_SECONDS
          : PASSWORD_RESET_REQUEST_COOLDOWN_SECONDS);
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message:
          rateLimitCode === 'HOURLY_LIMIT'
            ? PASSWORD_RESET_RATE_LIMIT_MESSAGE
            : `Please wait ${effectiveSeconds} seconds before requesting another reset link.`,
        remainingSeconds: effectiveSeconds,
        rateLimitCode,
        blockUntil:
          rateLimitCode === 'HOURLY_LIMIT' ? Date.now() + effectiveSeconds * 1000 : undefined,
      };
    }

    return {
      ok: false,
      code: 'PROVIDER_ERROR',
      message: AUTH_PROVIDER_ERROR_MESSAGE,
      remainingSeconds,
    };
  } catch {
    return {
      ok: false,
      code: 'PROVIDER_ERROR',
      message: AUTH_PROVIDER_ERROR_MESSAGE,
      remainingSeconds: 0,
    };
  }
}

export async function completePasswordRecovery(
  client: PasswordRecoveryClient | null | undefined,
  password: unknown,
  confirmPassword: unknown
): Promise<RecoveryActionResult> {
  if (!client) {
    return { ok: false, code: 'NO_CLIENT', message: PASSWORD_RESET_UNAVAILABLE_MESSAGE };
  }
  if (typeof password !== 'string' || password.length < 6) {
    return {
      ok: false,
      code: 'INVALID_PASSWORD',
      message: PASSWORD_UPDATE_INVALID_PASSWORD_MESSAGE,
    };
  }
  if (password !== confirmPassword) {
    return { ok: false, code: 'PASSWORD_MISMATCH', message: PASSWORD_UPDATE_MISMATCH_MESSAGE };
  }

  const hasRecoverySession = await verifyRecoverySession(client);
  if (!hasRecoverySession) {
    return {
      ok: false,
      code: 'INVALID_RECOVERY_SESSION',
      message: PASSWORD_RECOVERY_INVALID_MESSAGE,
    };
  }

  try {
    const { error } = await client.auth.updateUser({ password });
    if (error) {
      return { ok: false, code: 'PROVIDER_ERROR', message: PASSWORD_UPDATE_FAILED_MESSAGE };
    }

    let sessionsRevoked = false;
    if (typeof client.auth.signOut === 'function') {
      try {
        const { error: revokeError } = await client.auth.signOut({ scope: 'others' });
        sessionsRevoked = !revokeError;
      } catch {
        sessionsRevoked = false;
      }
    }

    return {
      ok: true,
      code: sessionsRevoked ? 'SUCCESS' : 'SUCCESS_WITHOUT_REVOCATION',
      message: sessionsRevoked
        ? PASSWORD_UPDATE_SUCCESS_MESSAGE
        : PASSWORD_UPDATE_REVOCATION_WARNING_MESSAGE,
      sessionsRevoked,
    };
  } catch {
    return { ok: false, code: 'PROVIDER_ERROR', message: PASSWORD_UPDATE_FAILED_MESSAGE };
  }
};

export interface VerifyResetOtpResult {
  ok: boolean;
  code: 'SUCCESS' | 'INVALID_OTP' | 'MAX_ATTEMPTS_EXCEEDED' | 'OTP_EXPIRED' | 'OTP_NO_LONGER_VALID' | 'PROVIDER_ERROR' | 'NO_CLIENT';
  message: string;
  resetToken?: string;
  remainingAttempts?: number;
}

const OTP_INVALID_MESSAGE = 'Invalid or expired reset code. Please request a new code.';

/**
 * Verifies a 6-digit password reset OTP via /api/auth/password/reset-verify.
 * Returns a reset token on success for use with completePasswordReset.
 */
export async function verifyResetOtp(
  email: unknown,
  otp: unknown,
  fetchImpl: PasswordResetFetch = (input, init) => fetch(input, init)
): Promise<VerifyResetOtpResult> {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) {
    return { ok: false, code: 'INVALID_OTP', message: PASSWORD_RESET_INVALID_EMAIL_MESSAGE };
  }
  const rawOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(rawOtp)) {
    return { ok: false, code: 'INVALID_OTP', message: 'Reset code must be exactly 6 digits.' };
  }

  try {
    const response = await fetchImpl('/api/auth/password/reset-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, otp: rawOtp }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      message?: string;
      resetToken?: string;
      remainingAttempts?: number;
    };

    if (response.ok && payload.ok && payload.resetToken) {
      return {
        ok: true,
        code: 'SUCCESS',
        message: payload.message || 'Reset code verified.',
        resetToken: payload.resetToken,
      };
    }

    return {
      ok: false,
      code: (payload.code as VerifyResetOtpResult['code']) || 'PROVIDER_ERROR',
      message: payload.message || OTP_INVALID_MESSAGE,
      remainingAttempts: payload.remainingAttempts,
    };
  } catch {
    return { ok: false, code: 'PROVIDER_ERROR', message: 'Reset verification is temporarily unavailable.' };
  }
}

export interface CompletePasswordResetResult {
  ok: boolean;
  code: 'SUCCESS' | 'PROVIDER_ERROR' | 'INVALID_RESET_TOKEN' | 'NO_CLIENT';
  message: string;
}

/**
 * Completes a password reset via /api/auth/password/reset-complete.
 * Requires a valid resetToken from verifyResetOtp.
 */
export async function completePasswordReset(
  email: unknown,
  resetToken: unknown,
  password: unknown,
  confirmPassword: unknown,
  fetchImpl: PasswordResetFetch = (input, init) => fetch(input, init)
): Promise<CompletePasswordResetResult> {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) {
    return { ok: false, code: 'INVALID_RESET_TOKEN', message: PASSWORD_RESET_INVALID_EMAIL_MESSAGE };
  }
  const token = String(resetToken || '').trim();
  if (!token) {
    return { ok: false, code: 'INVALID_RESET_TOKEN', message: 'Reset authorization is missing.' };
  }
  const pwd = String(password || '');
  if (pwd.length < 6 || pwd.length > 128) {
    return { ok: false, code: 'INVALID_RESET_TOKEN', message: PASSWORD_UPDATE_INVALID_PASSWORD_MESSAGE };
  }
  if (pwd !== String(confirmPassword || '')) {
    return { ok: false, code: 'INVALID_RESET_TOKEN', message: PASSWORD_UPDATE_MISMATCH_MESSAGE };
  }

  try {
    const response = await fetchImpl('/api/auth/password/reset-complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, resetToken: token, password: pwd }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
    };

    if (response.ok && payload.ok) {
      return { ok: true, code: 'SUCCESS', message: payload.message || PASSWORD_UPDATE_SUCCESS_MESSAGE };
    }

    return { ok: false, code: 'PROVIDER_ERROR', message: payload.message || PASSWORD_UPDATE_FAILED_MESSAGE };
  } catch {
    return { ok: false, code: 'PROVIDER_ERROR', message: PASSWORD_UPDATE_FAILED_MESSAGE };
  }
}

/**
 * Dispatches password-reset completion to the active recovery mechanism:
 * - OTP resetToken -> server-side /api/auth/password/reset-complete
 * - Supabase recovery session (established via hash, ?token_hash, or ?code) ->
 *   completePasswordRecovery(client, password, confirmPassword)
 */
export async function submitPasswordReset(params: {
  email: unknown;
  resetToken: unknown;
  client: PasswordRecoveryClient | null | undefined;
  password: unknown;
  confirmPassword: unknown;
  fetchImpl?: PasswordResetFetch;
}): Promise<RecoveryActionResult | CompletePasswordResetResult> {
  const token = String(params.resetToken || '').trim();
  if (token) {
    return completePasswordReset(
      params.email,
      token,
      params.password,
      params.confirmPassword,
      params.fetchImpl
    );
  }
  return completePasswordRecovery(params.client, params.password, params.confirmPassword);
}
