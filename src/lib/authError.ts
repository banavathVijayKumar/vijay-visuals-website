// Safe, user-facing sign-in error messages. Raw Supabase errors are never shown.
export interface SafeAuthError {
  message: string;
  log?: string;
}

/**
 * Normalizes a Supabase Auth error into a plain object with message/code/status/name.
 * Handles nested error shapes (e.g. { error: { ... } }) and plain Error instances.
 */
function normalizeError(err: unknown): {
  message: string;
  code: string;
  status: number | undefined;
  name: string;
} {
  // Handle string errors
  if (typeof err === 'string') {
    return { message: err.toLowerCase(), code: '', status: undefined, name: '' };
  }

  const e = err as {
    message?: string;
    code?: string;
    status?: number;
    name?: string;
    error?: {
      message?: string;
      code?: string;
      status?: number;
      name?: string;
    };
    error_description?: string;
  };

  // Unwrap nested error object if present (Supabase sometimes wraps errors)
  const inner = e?.error || e;

  const message =
    String(inner?.message || e?.error_description || '').toLowerCase();
  const code = String(inner?.code || '').toLowerCase();
  const status = inner?.status ?? e?.status;
  const name = String(inner?.name || e?.name || '').toLowerCase();

  return { message, code, status, name };
}

/**
 * Classifies a Supabase Auth error into a safe, user-facing message.
 * Raw error details are never exposed to the user.
 */
export function classifyAuthError(err: unknown): SafeAuthError {
  const { message, code, status, name } = normalizeError(err);

  // Invalid login credentials (wrong email or password) â€” by code, message, or name
  if (
    code === 'invalid_credentials' ||
    name === 'invalid_credentials' ||
    message.includes('invalid login credentials') ||
    message.includes('invalid credentials') ||
    message.includes('invalid email') ||
    message.includes('wrong password')
  ) {
    return { message: 'Incorrect email or password.', log: code || name || message };
  }

  // Email not confirmed â€” by code, message, or name
  if (
    code === 'email_not_confirmed' ||
    name === 'email_not_confirmed' ||
    message.includes('email not confirmed') ||
    message.includes('email confirmation required') ||
    message.includes('confirm your email')
  ) {
    return { message: 'Please verify your email before signing in.', log: code || name || message };
  }

  // Too many requests / rate limited â€” by code, message, or name
  if (
    code === 'too_many_requests' ||
    name === 'too_many_requests' ||
    message.includes('too many requests') ||
    message.includes('rate limit')
  ) {
    return { message: 'Too many attempts. Please try again later.', log: code || name || message };
  }

  // HTTP status-based fallbacks (only when no specific code/message matched)
  if (status === 400) {
    return { message: 'Incorrect email or password.', log: `status_400_${name || ''}` };
  }
  if (status === 429) {
    return { message: 'Too many attempts. Please try again later.', log: `status_429_${name || ''}` };
  }

  // Network / server connectivity error â€” by message keywords only
  if (
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('connection')
  ) {
    return { message: 'Unable to connect. Please try again.', log: code || name || message };
  }

  // Missing client initialization / auth bootstrap unavailable
  if (
    message.includes('sign in service is unavailable') ||
    message.includes('account service is unavailable') ||
    message.includes('temporarily unavailable')
  ) {
    return {
      message: 'Authentication service is temporarily unavailable. Please refresh the page and try again.',
      log: code || name || 'auth_client_unavailable',
    };
  }

  // Provider configuration or API key rejections (401 / 422)
  if (
    status === 401 ||
    status === 422 ||
    code === 'invalid_api_key' ||
    code === 'email_provider_disabled' ||
    code === 'signup_disabled' ||
    message.includes('invalid api key') ||
    message.includes('email logins are disabled')
  ) {
    return {
      message: 'Sign-in configuration is unavailable or disabled. Please refresh the page or contact support.',
      log: code || `status_${status || 'config'}`,
    };
  }

  // Missing session after successful password auth — diagnostic, not generic
  if (
    message.includes('secure session could not be created') ||
    message.includes('session could not be created')
  ) {
    return { message: 'Your secure session could not be created. Please sign in again.', log: code || name || message };
  }

  // Sign-in succeeded but browser session was not established/readable.
  if (
    code === 'auth_session_missing' ||
    name === 'authsessionmissingerror' ||
    message.includes('secure session could not be created') ||
    message.includes('session could not be created') ||
    message.includes('session_not_found') ||
    message.includes('auth session missing') ||
    message.includes('sign-in could not be completed')
  ) {
    return {
      message: 'Sign-in could not be completed in this browser. Please refresh the page and try again.',
      log: code || name || message,
    };
  }

  // All other errors: safe generic message
  return { message: 'Authentication failed. Please try again.', log: code || name || message };
}
