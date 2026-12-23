import { classifyAuthError } from '../src/lib/authError';

let failed = 0;

function assert(message: string, condition: boolean, actual?: any): void {
  if (!condition) {
    console.error(`FAIL: ${message} (actual: ${JSON.stringify(actual)})`);
    failed++;
  } else {
    console.log(`PASS: ${message}`);
  }
}

// Test 1: Invalid credentials by code
const r1 = classifyAuthError({ message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 });
assert('Invalid credentials message', r1.message === 'Incorrect email or password.', r1.message);
assert('Invalid credentials log', r1.log === 'invalid_credentials', r1.log);

// Test 2: Email not confirmed by code
const r2 = classifyAuthError({ message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 });
assert('Email not confirmed message', r2.message === 'Please verify your email before signing in.', r2.message);
assert('Email not confirmed log', r2.log === 'email_not_confirmed', r2.log);

// Test 3: Too many requests
const r3 = classifyAuthError({ message: 'Too many requests', code: 'too_many_requests', status: 429 });
assert('Too many requests message', r3.message === 'Too many attempts. Please try again later.', r3.message);
assert('Too many requests log', r3.log === 'too_many_requests', r3.log);

// Test 4: Network error
const r4 = classifyAuthError(new TypeError('Failed to fetch'));
assert('Network error message', r4.message === 'Unable to connect. Please try again.', r4.message);
assert('Network error log present', typeof r4.log === 'string');

// Test 5: Unknown error
const r5 = classifyAuthError({ message: 'Some unknown error', code: 'unknown_error', status: 500 });
assert('Unknown error message', r5.message === 'Authentication failed. Please try again.', r5.message);
assert('Unknown error log', r5.log === 'unknown_error', r5.log);

// Test 6: Empty/null error
const r6 = classifyAuthError(null);
assert('Empty error message', r6.message === 'Authentication failed. Please try again.', r6.message);
assert('Empty error log present', typeof r6.log === 'string');

// Test 7: Message-based creds detection (no code)
const r7 = classifyAuthError({ message: 'Invalid credentials', status: 400 });
assert('Message-based creds detection', r7.message === 'Incorrect email or password.', r7.message);

// Test 8: Message-based email detection (no code)
const r8 = classifyAuthError({ message: 'email not confirmed', status: 400 });
assert('Message-based email detection', r8.message === 'Please verify your email before signing in.', r8.message);

// Test 9: Nested error object (Supabase wrapped shape)
const r9 = classifyAuthError({ error: { message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 } });
assert('Nested error creds message', r9.message === 'Incorrect email or password.', r9.message);
assert('Nested error creds log', r9.log === 'invalid_credentials', r9.log);

// Test 10: Nested error with email not confirmed
const r10 = classifyAuthError({ error: { message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 } });
assert('Nested error email message', r10.message === 'Please verify your email before signing in.', r10.message);
assert('Nested error email log', r10.log === 'email_not_confirmed', r10.log);

// Test 11: Status 400 fallback with no matching message/code
const r11 = classifyAuthError({ message: 'Something went wrong', status: 400 });
assert('Status 400 fallback message', r11.message === 'Incorrect email or password.', r11.message);
assert('Status 400 fallback log', r11.log === 'status_400_', r11.log);

// Test 12: Status 429 fallback
const r12 = classifyAuthError({ message: 'Rate limited', status: 429 });
assert('Status 429 fallback message', r12.message === 'Too many attempts. Please try again later.', r12.message);
assert('Status 429 fallback log', r12.log === 'rate limited', r12.log);

// Test 13: Error with name property (Supabase AuthApiError shape)
const r13 = classifyAuthError({ name: 'AuthApiError', message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 });
assert('AuthApiError name message', r13.message === 'Incorrect email or password.', r13.message);
assert('AuthApiError name log', r13.log === 'invalid_credentials', r13.log);

// Test 14: Unmatched error shape with no recognizable properties
const r14 = classifyAuthError({ message: 'Unexpected error from Supabase', code: 'unexpected_error', status: 500 });
assert('Unmatched error generic message', r14.message === 'Authentication failed. Please try again.', r14.message);
assert('Unmatched error log present', typeof r14.log === 'string');

// Test 15: Auth client bootstrap unavailable message
const r15 = classifyAuthError(new Error('Sign in service is unavailable. Please try again later.'));
assert(
  'Auth client unavailable message',
  r15.message === 'Authentication service is temporarily unavailable. Please refresh the page and try again.',
  r15.message
);

// Test 16: Disabled email provider or 401 config error
const r16 = classifyAuthError({ message: 'Email logins are disabled', code: 'email_provider_disabled', status: 422 });
assert(
  'Email provider disabled message',
  r16.message === 'Sign-in configuration is unavailable or disabled. Please refresh the page or contact support.',
  r16.message
);

console.log(`\n${failed === 0 ? 'All tests passed!' : failed + ' test(s) failed'}.`);
process.exitCode = failed > 0 ? 1 : 0;
