import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SIGN_IN_ERROR_MESSAGES,
  SignInFlowError,
  classifySignInError,
  mapSignInError,
} from '../src/lib/authErrorMessages';
import {
  resolveSupabaseBootstrap,
  withResolvedSupabaseEnv,
} from '../functions/api/_previewSupabase';
import { VERIFIED_PREVIEW_SUPABASE_URL } from '../shared/previewAuthConfig';
import { onRequestGet as getMe } from '../functions/api/me';

let passed = 0;

function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

async function checkAsync(name: string, fn: () => Promise<void>): Promise<void> {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

check('maps Supabase configuration failures without generic masking', () => {
  const err = new SignInFlowError('config_error');
  assert.equal(classifySignInError(err), 'config_error');
  assert.equal(mapSignInError(err), SIGN_IN_ERROR_MESSAGES.config_error);
  assert.equal(classifySignInError({ message: 'Invalid API key' }), 'config_error');
});

check('maps network/API fetch failures to network guidance', () => {
  const retryErr = { name: 'AuthRetryableFetchError', message: 'Failed to fetch' };
  assert.equal(classifySignInError(retryErr), 'network_error');
  assert.equal(mapSignInError(retryErr), SIGN_IN_ERROR_MESSAGES.network_error);
  assert.equal(mapSignInError(new SignInFlowError('network_error')), SIGN_IN_ERROR_MESSAGES.network_error);
});

check('maps invalid credentials cleanly', () => {
  const err = { status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' };
  assert.equal(classifySignInError(err), 'invalid_credentials');
  assert.equal(mapSignInError(err), SIGN_IN_ERROR_MESSAGES.invalid_credentials);
});

check('maps unconfirmed email error cleanly', () => {
  const err = { status: 400, code: 'email_not_confirmed', message: 'Email not confirmed' };
  assert.equal(classifySignInError(err), 'email_unconfirmed');
  assert.equal(mapSignInError(err), SIGN_IN_ERROR_MESSAGES.email_unconfirmed);
});

check('maps disabled or suspended account cleanly', () => {
  assert.equal(classifySignInError({ status: 403, code: 'user_banned' }), 'account_disabled');
  assert.equal(mapSignInError(new SignInFlowError('account_disabled', 403)), SIGN_IN_ERROR_MESSAGES.account_disabled);
});

check('maps rate limiting, session persistence, and /api/me profile lookup errors cleanly', () => {
  assert.equal(classifySignInError({ status: 429, code: 'over_request_rate_limit' }), 'rate_limited');
  assert.equal(
    mapSignInError(new SignInFlowError('session_persistence_failed')),
    SIGN_IN_ERROR_MESSAGES.session_persistence_failed
  );
  assert.equal(
    mapSignInError(new SignInFlowError('profile_lookup_failed', 503)),
    SIGN_IN_ERROR_MESSAGES.profile_lookup_failed
  );
});

check('never leaks provider keys, tokens, or passwords in mapped errors', () => {
  const sensitiveErr = {
    message: 'sb_secret_leaked_token_12345 password=mySecretPassword123 Invalid API key',
  };
  const rendered = mapSignInError(sensitiveErr);
  assert.equal(rendered.includes('sb_secret'), false);
  assert.equal(rendered.includes('mySecretPassword123'), false);
});

check('Preview runtime resolves glfeuwzaaazeqcbcsckm mismatch to verified Preview Supabase without altering Production', () => {
  const legacyEnv = {
    VITE_SUPABASE_URL: 'https://glfeuwzaaazeqcbcsckm.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'legacy-key',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_dummy_key',
  };

  const previewResolved = withResolvedSupabaseEnv(
    legacyEnv,
    new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/me')
  );
  assert.equal(previewResolved.VITE_SUPABASE_URL, VERIFIED_PREVIEW_SUPABASE_URL);

  const branchResolved = resolveSupabaseBootstrap({
    ...legacyEnv,
    CF_PAGES_BRANCH: 'preview/vijay-visuals-p0-safe-2026-11-26',
  });
  assert.equal(branchResolved.url, VERIFIED_PREVIEW_SUPABASE_URL);
  assert.equal(branchResolved.usedPreviewFallback, true);

  const prodResolved = resolveSupabaseBootstrap(
    legacyEnv,
    new Request('https://vijay-visuals-site.pages.dev/api/me')
  );
  assert.equal(prodResolved.url, 'https://glfeuwzaaazeqcbcsckm.supabase.co');
  assert.equal(prodResolved.usedPreviewFallback, false);
});

await checkAsync('/api/me fails closed on unauthenticated requests (401)', async () => {
  const res = await getMe({
    request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/me'),
    env: {
      VITE_SUPABASE_URL: 'https://glfeuwzaaazeqcbcsckm.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'legacy-key',
    },
  } as never);
  assert.equal(res.status, 401);
});

check('AuthModal checks /api/me role resolution and LoginRegisterPage/App route customers cleanly', () => {
  const authModal = readFileSync('src/components/auth/AuthModal.tsx', 'utf8');
  const loginPage = readFileSync('src/components/LoginRegisterPage.tsx', 'utf8');
  const appSource = readFileSync('src/App.tsx', 'utf8');

  assert.match(authModal, /fetch\('\/api\/me'/);
  assert.match(authModal, /meRes\.status === 403/);
  assert.match(authModal, /mapSignInError\(err\)/);
  assert.match(loginPage, /await handleSupabaseAuthSuccess\(sbUser\)/);
  assert.match(loginPage, /if \(!supabaseUser && !profile && !signedInRole\) return;/);
  assert.match(appSource, /sbUser\.role === 'platform_owner' \? 'owner-dashboard' : 'customer-dashboard'/);
});

console.log(`PASS preview sign-in auth regression tests: ${passed}/10`);
