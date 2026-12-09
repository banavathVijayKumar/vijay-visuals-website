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

// Test 1: Invalid credentials
const r1 = classifyAuthError({ message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 });
assert('Invalid credentials message', r1.message === 'Incorrect email or password.', r1.message);
assert('Invalid credentials log', r1.log === 'invalid_credentials', r1.log);

// Test 2: Email not confirmed (by code)
const r2 = classifyAuthError({ message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 });
console.log('DEBUG r2:', JSON.stringify(r2));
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
console.log('DEBUG r6:', JSON.stringify(r6));
assert('Empty error message', r6.message === 'Authentication failed. Please try again.', r6.message);
assert('Empty error log present', typeof r6.log === 'string');

// Test 7: Message-based creds detection (no code)
const r7 = classifyAuthError({ message: 'Invalid credentials', status: 400 });
assert('Message-based creds detection', r7.message === 'Incorrect email or password.', r7.message);

// Test 8: Message-based email detection (no code)
const r8 = classifyAuthError({ message: 'email not confirmed', status: 400 });
console.log('DEBUG r8:', JSON.stringify(r8));
assert('Message-based email detection', r8.message === 'Please verify your email before signing in.', r8.message);

console.log(`\n${failed === 0 ? 'All tests passed!' : failed + ' test(s) failed'}.`);
process.exitCode = failed > 0 ? 1 : 0;
