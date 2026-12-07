export type SignInErrorCategory =
  | 'config_error'
  | 'network_error'
  | 'invalid_credentials'
  | 'email_unconfirmed'
  | 'account_disabled'
  | 'rate_limited'
  | 'session_persistence_failed'
  | 'profile_lookup_failed'
  | 'unknown';

export const SIGN_IN_ERROR_MESSAGES: Record<SignInErrorCategory, string> = {
  config_error:
    'Sign-in service configuration is currently unavailable. Please contact support or try again shortly.',
  network_error:
    'Unable to reach the sign-in service right now. Please check your internet connection and try again.',
  invalid_credentials:
    'Invalid email or password. Please check your credentials and try again.',
  email_unconfirmed:
    'Your email address is not verified yet. Please verify your email or complete registration first.',
  account_disabled:
    'Your account is currently disabled or suspended. Please contact support.',
  rate_limited:
    'Too many sign-in attempts. Please wait a moment and try again.',
  session_persistence_failed:
    'Your secure session could not be saved. Please ensure cookies/storage are enabled and try again.',
  profile_lookup_failed:
    'Signed in, but we could not load your account profile and role. Please try again.',
  unknown:
    'Authentication failed. Please check your details and try again.',
};

export class SignInFlowError extends Error {
  readonly category: SignInErrorCategory;
  readonly httpStatus?: number;

  constructor(category: SignInErrorCategory, httpStatus?: number) {
    super(SIGN_IN_ERROR_MESSAGES[category]);
    this.name = 'SignInFlowError';
    this.category = category;
    this.httpStatus = httpStatus;
  }
}

export function classifySignInError(err: unknown): SignInErrorCategory {
  if (err instanceof SignInFlowError) {
    return err.category;
  }

  const record = (err && typeof err === 'object' ? err : {}) as {
    code?: unknown;
    message?: unknown;
    status?: unknown;
    name?: unknown;
  };

  const code = String(record.code || '').trim().toLowerCase();
  const name = String(record.name || '').trim().toLowerCase();
  const message =
    typeof err === 'string'
      ? err.trim().toLowerCase()
      : String(record.message || '').trim().toLowerCase();
  const status = typeof record.status === 'number' ? record.status : undefined;

  if (
    status === 429 ||
    code === 'over_request_rate_limit' ||
    code === 'too_many_requests' ||
    message.includes('rate limit') ||
    message.includes('too many requests')
  ) {
    return 'rate_limited';
  }

  if (
    code === 'email_not_confirmed' ||
    message.includes('email not confirmed') ||
    message.includes('confirm your email')
  ) {
    return 'email_unconfirmed';
  }

  if (
    status === 403 ||
    code === 'user_banned' ||
    code === 'account_disabled' ||
    code === 'account_suspended' ||
    message.includes('banned') ||
    message.includes('suspended') ||
    message.includes('disabled')
  ) {
    return 'account_disabled';
  }

  if (
    code === 'invalid_credentials' ||
    code === 'invalid_grant' ||
    message.includes('invalid login credentials') ||
    message.includes('invalid_credentials') ||
    message.includes('invalid email or password')
  ) {
    return 'invalid_credentials';
  }

  if (
    code === 'config_error' ||
    message.includes('invalid api key') ||
    message.includes('no api key found') ||
    message.includes('service configuration') ||
    message.includes('service is unavailable')
  ) {
    return 'config_error';
  }

  if (
    message.includes('session could not be saved') ||
    message.includes('session could not be created')
  ) {
    return 'session_persistence_failed';
  }

  if (
    message.includes('profile and role') ||
    message.includes('account profile')
  ) {
    return 'profile_lookup_failed';
  }

  if (
    name === 'authretryablefetcherror' ||
    name === 'aborterror' ||
    status === 502 ||
    status === 504 ||
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network request failed') ||
    message.includes('load failed') ||
    message.includes('timed out') ||
    message.includes('fetch')
  ) {
    return 'network_error';
  }

  return 'unknown';
}

export function mapSignInError(err: unknown): string {
  const category = classifySignInError(err);
  return SIGN_IN_ERROR_MESSAGES[category];
}
