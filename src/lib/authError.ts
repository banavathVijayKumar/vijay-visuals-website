// Safe, user-facing sign-in error messages. Raw Supabase errors are never shown.
export interface SafeAuthError {
  message: string;
  log?: string;
}

/**
 * Classifies a Supabase Auth error into a safe, user-facing message.
 * Raw error details are never exposed to the user.
 */
export function classifyAuthError(err: unknown): SafeAuthError {
  const error = err as { message?: string; code?: string; status?: number };
  const message = String(error?.message || '').toLowerCase();
  const code = String(error?.code || '').toLowerCase();
  const status = error?.status;

  // Invalid login credentials (wrong email or password) — by code or message
  if (
    code === 'invalid_credentials' ||
    message.includes('invalid login credentials') ||
    message.includes('invalid credentials')
  ) {
    return { message: 'Incorrect email or password.', log: code || message };
  }

  // Email not confirmed — by code or message
  if (
    code === 'email_not_confirmed' ||
    message.includes('email not confirmed') ||
    message.includes('email confirmation required')
  ) {
    return { message: 'Please verify your email before signing in.', log: code || message };
  }

  // Too many requests / rate limited — by code or message
  if (
    code === 'too_many_requests' ||
    message.includes('too many requests') ||
    message.includes('rate limit')
  ) {
    return { message: 'Too many attempts. Please try again later.', log: code || message };
  }

  // HTTP status-based fallbacks (only when no specific code/message matched)
  if (status === 400) {
    return { message: 'Incorrect email or password.', log: 'status_400' };
  }
  if (status === 429) {
    return { message: 'Too many attempts. Please try again later.', log: 'status_429' };
  }

  // Network / server connectivity error — by message keywords only
  if (
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('connection')
  ) {
    return { message: 'Unable to connect. Please try again.', log: code || message };
  }

  // All other errors: safe generic message
  return { message: 'Authentication failed. Please try again.', log: code || message };
}
