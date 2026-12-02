// ============================================================================
// PHASE 1 — CUSTOMER SELF-SERVICE ONBOARDING REGRESSIONS
// Static source checks only: no SQL execution, no network, no remote DB,
// no secrets, no Production resource touched.
// ============================================================================

import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const read = (relativePath: string): string =>
  readFileSync(path.resolve(__dirname, '..', relativePath), 'utf8');

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, evidence = ''): void {
  if (condition) {
    passed++;
    console.log(`  ✓ PASS: ${name}${evidence ? ` — ${evidence}` : ''}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${name}${evidence ? ` — ${evidence}` : ''}`);
  }
}

// ============================================================================
// 1. BACKEND API — POST /api/platform/websites/create
// ============================================================================
console.log('\n--- Backend API: POST /api/platform/websites/create ---');

const websitesCreate = read('functions/api/platform/websites/create.ts');

check(
  'create.ts requires authentication via requireUser',
  /requireUser\(request,\s*env\)/.test(websitesCreate),
  'requireUser call present'
);

check(
  'create.ts validates templateId is provided',
  /templateId.*required/i.test(websitesCreate) || /!templateId/.test(websitesCreate),
  'templateId validation present'
);

check(
  'create.ts validates packageCode is provided',
  /packageCode.*required/i.test(websitesCreate) || /!packageCode/.test(websitesCreate),
  'packageCode validation present'
);

check(
  'create.ts validates businessName length',
  /businessName\.length\s*<\s*2/.test(websitesCreate),
  'businessName minimum length check'
);

check(
  'create.ts validates slug uniqueness',
  /public_slug\s*=\s*\?/.test(websitesCreate) && /already taken/.test(websitesCreate),
  'slug conflict check'
);

check(
  'create.ts inserts into customer_website_publications',
  /INSERT INTO customer_website_publications/.test(websitesCreate),
  'INSERT into customer_website_publications'
);

check(
  'create.ts inserts into tenant_subscriptions',
  /INSERT INTO tenant_subscriptions/.test(websitesCreate),
  'INSERT into tenant_subscriptions'
);

check(
  'create_ts uses owner_id from auth user',
  /auth\.user\.id/.test(websitesCreate),
  'owner_id bound to authenticated user'
);

check(
  'create.ts sets status to unpublished by default',
  /'unpublished'/.test(websitesCreate),
  'default status unpublished'
);

check(
  'create.ts returns websiteId and publicSlug',
  /websiteId/.test(websitesCreate) && /publicSlug/.test(websitesCreate),
  'response includes websiteId and publicSlug'
);

// ============================================================================
// 2. TEMPLATES — 36 templates available
// ============================================================================
console.log('\n--- Templates: 36 available layouts ---');

const templatesData = read('src/lib/templatesData.ts');
const templateMatches = templatesData.match(/\/\/ \d+\./g) || [];
const templateIds = templatesData.match(/id:\s*'([^']+)'/g) || [];
const uniqueIds = new Set(templateIds.map((m) => m.replace(/id:\s*'/, '').replace(/'$/, '')));

check(
  '36 templates defined in TEMPLATES_DATA',
  uniqueIds.size === 36,
  `found ${uniqueIds.size} unique template IDs`
);

check(
  'Each template has id, name, name_te, name_hi',
  /id:\s*'[^']+'/.test(templatesData) &&
    /name:\s*'[^']+'/.test(templatesData) &&
    /name_te:\s*'[^']+'/.test(templatesData) &&
    /name_hi:\s*'[^']+'/.test(templatesData),
  'all template fields present'
);

check(
  'Templates have accent_color and preview_bg',
  /accent_color:\s*'#[0-9A-Fa-f]{6}'/.test(templatesData) &&
    /preview_bg:\s*'from-/.test(templatesData),
  'template styling fields present'
);

check(
  'Templates have category and description',
  /category:\s*'[^']+'/.test(templatesData) &&
    /description:\s*'[^']+'/.test(templatesData),
  'template category and description present'
);

check(
  'Templates have features array',
  /features:\s*\[/.test(templatesData),
  'template features array present'
);

check(
  'Templates have demo_slug',
  /demo_slug:\s*'[^']+'/.test(templatesData),
  'template demo_slug present'
);

// ============================================================================
// 3. FRONTEND — SelfServiceOnboarding component
// ============================================================================
console.log('\n--- Frontend: SelfServiceOnboarding wizard ---');

const onboardingComp = read('src/components/onboarding/SelfServiceOnboarding.tsx');

check(
  'SelfServiceOnboarding has OTP step',
  /step === ['"]otp['"]/.test(onboardingComp) || /['"]otp['"]/.test(onboardingComp),
  'OTP step present'
);

check(
  'SelfServiceOnboarding has package step',
  /['"]package['"]/.test(onboardingComp),
  'package step present'
);

check(
  'SelfServiceOnboarding has template step',
  /['"]template['"]/.test(onboardingComp),
  'template step present'
);

check(
  'SelfServiceOnboarding has details step',
  /['"]details['"]/.test(onboardingComp),
  'details step present'
);

check(
  'SelfServiceOnboarding has preview step',
  /['"]preview['"]/.test(onboardingComp),
  'preview step present'
);

check(
  'SelfServiceOnboarding has success step',
  /['"]success['"]/.test(onboardingComp),
  'success step present'
);

check(
  'SelfServiceOnboarding calls /api/auth/otp/send',
  /\/api\/auth\/otp\/send/.test(onboardingComp),
  'OTP send endpoint called'
);

check(
  'SelfServiceOnboarding calls /api/auth/otp/verify',
  /\/api\/auth\/otp\/verify/.test(onboardingComp),
  'OTP verify endpoint called'
);

check(
  'SelfServiceOnboarding calls /api/platform/websites/create',
  /\/api\/platform\/websites\/create/.test(onboardingComp),
  'website create endpoint called'
);

check(
  'SelfServiceOnboarding saves progress to localStorage',
  /localStorage\.setItem.*onboarding/.test(onboardingComp),
  'progress saved to localStorage'
);

check(
  'SelfServiceOnboarding restores progress from localStorage',
  /localStorage\.getItem.*onboarding/.test(onboardingComp),
  'progress restored from localStorage'
);

check(
  'SelfServiceOnboarding has canProceed validation',
  /canProceed/.test(onboardingComp),
  'canProceed validation function'
);

// ============================================================================
// 4. FRONTEND — TemplateSelector component
// ============================================================================
console.log('\n--- Frontend: TemplateSelector ---');

const templateSelector = read('src/components/onboarding/TemplateSelector.tsx');

check(
  'TemplateSelector imports TEMPLATES_DATA',
  /TEMPLATES_DATA/.test(templateSelector),
  'TEMPLATES_DATA imported'
);

check(
  'TemplateSelector renders template cards',
  /TEMPLATES_DATA\.map/.test(templateSelector),
  'renders all templates via map'
);

check(
  'TemplateSelector shows Telugu/Hindi names',
  /name_te|name_hi/.test(templateSelector),
  'multilingual template names supported'
);

check(
  'TemplateSelector has onSelect callback',
  /onSelect:/.test(templateSelector),
  'onSelect callback prop'
);

// ============================================================================
// 5. FRONTEND — PackageSelector component
// ============================================================================
console.log('\n--- Frontend: PackageSelector ---');

const packageSelector = read('src/components/onboarding/PackageSelector.tsx');

check(
  'PackageSelector fetches from /api/plans',
  /\/api\/plans/.test(packageSelector),
  'plans API endpoint called'
);

check(
  'PackageSelector has plan cards',
  /displayPlans\.map/.test(packageSelector),
  'renders plans via map'
);

check(
  'PackageSelector shows pricing in INR',
  /₹/.test(packageSelector),
  'INR pricing displayed'
);

check(
  'PackageSelector has onSelect callback',
  /onSelect:/.test(packageSelector),
  'onSelect callback prop'
);

// ============================================================================
// 6. FRONTEND — WebsitePreview component
// ============================================================================
console.log('\n--- Frontend: WebsitePreview ---');

const websitePreview = read('src/components/onboarding/WebsitePreview.tsx');

check(
  'WebsitePreview supports desktop/tablet/mobile',
  /'desktop'/.test(websitePreview) &&
    /'tablet'/.test(websitePreview) &&
    /'mobile'/.test(websitePreview),
  'three device modes supported'
);

check(
  'WebsitePreview receives template prop',
  /template: BusinessTemplate/.test(websitePreview),
  'template prop typed'
);

check(
  'WebsitePreview shows business name',
  /businessName/.test(websitePreview),
  'business name displayed'
);

// ============================================================================
// 7. ROUTING — /onboard route in App.tsx
// ============================================================================
console.log('\n--- Routing: /onboard route ---');

const appTsx = read('src/App.tsx');

check(
  'App.tsx imports SelfServiceOnboarding',
  /SelfServiceOnboarding/.test(appTsx),
  'SelfServiceOnboarding imported in App.tsx'
);

check(
  'App.tsx parses /onboard route',
  /\/onboard/.test(appTsx),
  '/onboard route parsed'
);

check(
  'App.tsx renders SelfServiceOnboarding for onboard view',
  /activeView === ['"]onboard['"]/.test(appTsx),
  'onboard view rendered'
);

check(
  'App.tsx hides Navbar on onboard view',
  /activeView\s*!==\s*['"]onboard['"]/.test(appTsx),
  'Navbar hidden on onboard view'
);

// ============================================================================
// 8. TYPES — AppView includes 'onboard'
// ============================================================================
console.log('\n--- Types: AppView includes onboard ---');

const platformTypes = read('src/types/platform.ts');

check(
  'AppView type includes onboard',
  /'onboard'/.test(platformTypes),
  "'onboard' in AppView union type"
);

// ============================================================================
// 9. DATA ISOLATION — owner_id binding
// ============================================================================
console.log('\n--- Data Isolation: owner_id binding ---');

check(
  'create.ts binds owner_id to authenticated user',
  /bind\(websiteId,\s*auth\.user\.id/.test(websitesCreate),
  'owner_id bound to auth.user.id'
);

check(
  'create.ts does not accept owner_id from client body',
  /body\.ownerId/.test(websitesCreate) === false && /body\.owner_id/.test(websitesCreate) === false,
  'owner_id not accepted from client input'
);

// ============================================================================
// 10. PERMISSIONS — role-based access
// ============================================================================
console.log('\n--- Permissions: role-based access ---');

check(
  'create.ts requires authenticated user',
  /requireUser/.test(websitesCreate),
  'authentication required for website creation'
);

check(
  'onboarding.ts GET requires requireUser',
  /requireUser\(request,\s*env\)/.test(read('functions/api/platform/onboarding.ts')),
  'onboarding GET requires authentication'
);

check(
  'revisions.ts POST requires requireUser',
  /requireUser\(request,\s*env\)/.test(read('functions/api/platform/revisions.ts')),
  'revisions POST requires authentication'
);

// ============================================================================
// SUMMARY
// ============================================================================
console.log(`\n========================================`);
console.log(`PHASE 1 RESULTS: ${passed} passed, ${failed} failed`);
console.log(`========================================\n`);

if (failed > 0) {
  process.exit(1);
}
