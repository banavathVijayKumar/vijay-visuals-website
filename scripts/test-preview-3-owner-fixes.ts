// ============================================================================
// PREVIEW — OWNER'S THREE URGENT FIXES (2026-12-12)
// Source-level regression checks only. No network, no secrets, no DB writes.
//   1. Customer registration copy is "Email OTP verification only" (no SMS OTP)
//   2. Template count is presented as 49 total = 13 Free + 36 Premium
//   3. "Set New Password" only opens from a real recovery link/session, never
//      from an ordinary signed-in INITIAL_SESSION on the homepage.
// ============================================================================

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TEMPLATES_DATA } from '../src/lib/templatesData';

let passed = 0;

function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

const read = (path: string): string => readFileSync(path, 'utf8');

// ---------------------------------------------------------------------------
// Fix 1 — email OTP only for customer registration
// ---------------------------------------------------------------------------
check('Fix 1: customer registration copy is email-OTP-only on every public surface', () => {
  const authModal = read('src/components/auth/AuthModal.tsx');
  const loginPage = read('src/components/LoginRegisterPage.tsx');
  const howItWorks = read('src/components/HowItWorksPage.tsx');
  const homepage = read('src/components/PremiumHomepage.tsx');
  const salesPage = read('src/components/TemplateSalesPage.tsx');

  for (const src of [loginPage, howItWorks, homepage, salesPage]) {
    assert.equal(src.includes('SMS OTP'), false, 'public copy must not mention SMS OTP');
  }
  assert.equal(
    authModal.includes('verify_phone'),
    false,
    'customer verify_phone step must be removed'
  );

  // Scope the "no SMS" assertion to the customer email-OTP branch. The Business
  // Owner flow legitimately sends an SMS OTP and must keep doing so.
  const customerVerifyStart = authModal.indexOf("if (mode === 'verify_otp')");
  const boRegisterStart = authModal.indexOf("if (mode === 'register_bo')");
  assert.ok(customerVerifyStart >= 0 && boRegisterStart > customerVerifyStart);
  const customerVerifyBranch = authModal.slice(customerVerifyStart, boRegisterStart);
  assert.equal(
    customerVerifyBranch.includes('/api/auth/sms/send'),
    false,
    'customer email-OTP verification must not trigger /api/auth/sms/send'
  );

  assert.match(authModal, /phone_verified:\s*false/);
  assert.match(loginPage, /Email OTP verification only/i);
  assert.match(authModal, /Email OTP verification only/i);
  assert.match(authModal, /Mobile Number \(optional\)/);
});

// ---------------------------------------------------------------------------
// Fix 2 — 49 total = 13 Free + 36 Premium
// ---------------------------------------------------------------------------
check('Fix 2: template catalogue is exactly 49 = 13 Free + 36 Premium', () => {
  const free = TEMPLATES_DATA.filter((t) => t.badge === 'Free').length;
  assert.equal(TEMPLATES_DATA.length, 49);
  assert.equal(free, 13);
  assert.equal(TEMPLATES_DATA.length - free, 36);
});

check('Fix 2: customer-facing count copy shows 49 with 13 Free + 36 Premium', () => {
  const homepage = read('src/components/PremiumHomepage.tsx');
  const marketplace = read('src/components/TemplateMarketplace.tsx');
  const about = read('src/components/AboutUsPage.tsx');
  const howItWorks = read('src/components/HowItWorksPage.tsx');
  const offers = read('src/components/OffersPage.tsx');
  const content = read('src/data/content.ts');

  // Homepage hero and feature card derive the totals from the live catalogue.
  assert.match(homepage, /\{TEMPLATES_DATA\.length\} templates \(\{freeTemplateCount\} Free \+ \{premiumTemplateCount\} Premium\)/);
  assert.match(homepage, /freeTemplateCount\} Free \+ \$\{premiumTemplateCount\} Premium/);
  assert.match(marketplace, /freeTemplateCount\} Free \+ \{premiumTemplateCount\} Premium/);

  // Literal marketing copy on secondary pages.
  for (const src of [about, howItWorks, offers, content]) {
    assert.match(src, /49/, 'expected a 49-template reference');
  }
  assert.equal(/36 industry-approved templates/.test(content), false);
});

// ---------------------------------------------------------------------------
// Fix 3 — password reset modal gated to a real recovery flow
// ---------------------------------------------------------------------------
check('Fix 3: normal INITIAL_SESSION can no longer open the reset modal', () => {
  const useAuth = read('src/hooks/useAuth.tsx');

  // Initial getSession must only treat the session as recovery when the URL
  // actually carried a recovery hash.
  assert.match(
    useAuth,
    /data\.session && recoveryHashDetected && isRecoverySession\(data\.session\)/
  );

  // The auth-state listener must require a real PASSWORD_RECOVERY event or a
  // recovery hash in addition to a usable session.
  assert.match(
    useAuth,
    /isRecoverySession\(nextSession\) && \(passwordRecoveryEvent \|\| hashIndicatesRecovery\)/
  );

  // The old buggy branch signed normal users out on INITIAL_SESSION.
  assert.equal(
    /else if \(event === 'PASSWORD_RECOVERY' \|\| event === 'INITIAL_SESSION'\)/.test(useAuth),
    false,
    'normal INITIAL_SESSION must not be routed through the invalid-recovery branch'
  );
});

check('Fix 3: password reset UI and helpers are preserved', () => {
  const authModal = read('src/components/auth/AuthModal.tsx');
  const recovery = read('src/lib/authRecovery.ts');

  // The reset screen and password-completion path must still exist.
  assert.match(authModal, /'reset_password'/);
  assert.match(authModal, /completePassword(?:Recovery|Reset)|submitPasswordReset/);
  assert.match(recovery, /export function isRecoverySession/);
  assert.match(recovery, /export async function completePasswordRecovery/);
});

console.log(`\nPreview owner 3-fix regression: ${passed}/5 passed`);
