import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PASSWORD_RECOVERY_INVALID_MESSAGE,
  submitPasswordReset,
  type PasswordRecoveryClient,
} from '../src/lib/authRecovery';

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void): Promise<void> {
  await fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

await check('submitPasswordReset completes Supabase recovery link flow without an OTP resetToken', async () => {
  let updatedPassword = '';
  let signOutScope = '';
  const client: PasswordRecoveryClient = {
    auth: {
      async resetPasswordForEmail() {
        return { error: null };
      },
      async getSession() {
        return {
          data: {
            session: {
              access_token: 'recovery-access-token',
              user: { id: '33d01166-324a-42ea-9744-077e26fe48d5' },
            },
          },
          error: null,
        };
      },
      async updateUser(attrs) {
        updatedPassword = attrs.password;
        return { error: null };
      },
      async signOut(opts) {
        signOutScope = opts?.scope || '';
        return { error: null };
      },
    },
  };

  const result = await submitPasswordReset({
    email: '',
    resetToken: null,
    client,
    password: 'NewStrongPassword#2026',
    confirmPassword: 'NewStrongPassword#2026',
  });

  assert.equal(result.ok, true);
  assert.equal(updatedPassword, 'NewStrongPassword#2026');
  assert.equal(signOutScope, 'others');
});

await check('submitPasswordReset rejects missing recovery session cleanly when resetToken is absent', async () => {
  const client: PasswordRecoveryClient = {
    auth: {
      async resetPasswordForEmail() {
        return { error: null };
      },
      async getSession() {
        return { data: { session: null }, error: null };
      },
      async updateUser() {
        throw new Error('should not update without session');
      },
    },
  };

  const result = await submitPasswordReset({
    email: '',
    resetToken: null,
    client,
    password: 'NewStrongPassword#2026',
    confirmPassword: 'NewStrongPassword#2026',
  });

  assert.equal(result.ok, false);
  assert.equal(result.message, PASSWORD_RECOVERY_INVALID_MESSAGE);
});

await check('submitPasswordReset routes OTP resetToken through /api/auth/password/reset-complete', async () => {
  let calledUrl = '';
  let calledBody = '';
  const fakeFetch: typeof fetch = async (input, init) => {
    calledUrl = String(input);
    calledBody = String(init?.body || '');
    return new Response(JSON.stringify({ ok: true, message: 'Password updated cleanly.' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const result = await submitPasswordReset({
    email: 'owner@example.com',
    resetToken: 'reset_tok_123',
    client: null,
    password: 'NewStrongPassword#2026',
    confirmPassword: 'NewStrongPassword#2026',
    fetchImpl: fakeFetch,
  });

  assert.equal(result.ok, true);
  assert.equal(calledUrl, '/api/auth/password/reset-complete');
  const parsed = JSON.parse(calledBody) as { email: string; resetToken: string };
  assert.equal(parsed.email, 'owner@example.com');
  assert.equal(parsed.resetToken, 'reset_tok_123');
});

await check('AuthModal no longer blocks recovery links when resetToken is null', () => {
  const modalSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/components/auth/AuthModal.tsx'),
    'utf8'
  );
  assert.match(modalSrc, /submitPasswordReset/);
  assert.doesNotMatch(modalSrc, /if\s*\(!resetToken\)\s*\{\s*setError\('Reset authorization is missing/);
});

await check('reset-complete fallback dashboard URL stays on Production origin', () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), 'functions/api/auth/password/reset-complete.ts'),
    'utf8'
  );
  assert.doesNotMatch(src, /preview-vijay-visuals-p0-saf/);
  assert.match(src, /https:\/\/vijay-visuals-site\.pages\.dev/);
});

console.log(`TOTAL passed=${passed} failed=0`);
