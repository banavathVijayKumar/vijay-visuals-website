import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PASSWORD_RECOVERY_INVALID_MESSAGE,
  submitPasswordReset,
  type PasswordRecoveryClient,
} from '../src/lib/authRecovery';
import { onRequestGet as healthGet } from '../functions/api/health';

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

await check('AuthModal uses submitPasswordReset and provides Request New Reset Link CTA', () => {
  const modalSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/components/auth/AuthModal.tsx'),
    'utf8'
  );
  assert.match(modalSrc, /submitPasswordReset/);
  assert.match(modalSrc, /Request New Reset Link/);
  assert.doesNotMatch(modalSrc, /if\s*\(!resetToken\)\s*\{\s*setError\('Reset authorization is missing/);
  assert.doesNotMatch(modalSrc, /Reset authorization is missing\. Please request a new reset code\./);
});

await check('reset-complete fallback dashboard URL stays on Production origin', () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), 'functions/api/auth/password/reset-complete.ts'),
    'utf8'
  );
  assert.doesNotMatch(src, /preview-vijay-visuals-p0-saf/);
  assert.match(src, /https:\/\/vijay-visuals-site\.pages\.dev/);
});

await check('GET /api/health distinguishes active Supabase password reset from unconfigured Resend worker key', async () => {
  const res = await healthGet({
    request: new Request('https://vijay-visuals-site.pages.dev/api/health'),
    env: {
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_ANON_KEY: 'anon_key_mock',
      PASSWORD_RESET_ALLOWED_ORIGINS: 'https://vijay-visuals-site.pages.dev',
    } as any,
  } as any);
  assert.equal(res.status, 200);
  const body = (await res.json()) as Record<string, any>;
  assert.equal(body.hasResend, false);
  assert.equal(body.passwordResetProvider, 'supabase_auth');
  assert.equal(body.passwordResetReady, true);
  assert.equal(body.integrations.passwordResetEmail, true);
  assert.equal(body.emailDelivery.passwordResetViaSupabaseAuth, undefined);
  assert.equal(body.emailDelivery.passwordResetReady, true);
  assert.equal(body.emailDelivery.resendWorkerSecretConfigured, false);
});

console.log(`TOTAL passed=${passed} failed=0`);
