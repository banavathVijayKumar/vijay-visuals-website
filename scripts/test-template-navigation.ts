// Regression coverage for VIJAY VISUALS template marketplace navigation fixes.
// Run: npx tsx scripts/test-template-navigation.ts
// No browser, no D1 writes, no payments, no secrets. Pure source/data verification.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (err) {
    failed += 1;
    failures.push(name);
    console.log(`FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function assertContains(haystack: string, needle: string, label: string): void {
  assert.ok(
    haystack.includes(needle),
    `${label}: expected to contain "${needle}"`
  );
}

function assertNotContains(haystack: string, needle: string, label: string): void {
  assert.ok(
    !haystack.includes(needle),
    `${label}: expected NOT to contain "${needle}"`
  );
}

function readSrc(path: string): string {
  return readFileSync(path, 'utf8');
}

// ---------------------------------------------------------------------------
// Test group 1: Template data integrity
// ---------------------------------------------------------------------------

test('photography-studio template exists in TEMPLATES_DATA', () => {
  const src = readSrc('src/lib/templatesData.ts');
  assertContains(src, "id: 'photography-studio'", 'template entry');
  assertContains(src, "name: 'Frame & Light Portrait Photography'", 'template name');
  assertContains(src, "category: 'Portrait & Event Photography'", 'template category');
  assertContains(src, "demo_slug: 'portrait-business'", 'template demo_slug');
});

test('photography-studio is mapped to photography category', () => {
  const src = readSrc('src/data/demoBuilder.ts');
  assertContains(src, "'photography-studio': 'photography'", 'category mapping');
});

test('photography category exists in BUSINESS_CATEGORIES', () => {
  const src = readSrc('src/data/content.ts');
  assertContains(src, "{ id: 'photography', label: 'Photography Studios'", 'photography category');
});

test('photography-studio has package assignment', () => {
  const src = readSrc('src/lib/templatePackageMapping.ts');
  assertContains(src, "templateId: 'photography-studio'", 'package assignment');
});

// ---------------------------------------------------------------------------
// Test group 2: Homepage category buttons have onClick handlers
// ---------------------------------------------------------------------------

test('PremiumHomepage handleCategoryClick function exists', () => {
  const src = readSrc('src/components/PremiumHomepage.tsx');
  assertContains(src, 'const handleCategoryClick = (categoryId: string) =>', 'handleCategoryClick');
  assertContains(src, "sessionStorage.setItem('vv_marketplace_category', categoryId)", 'sessionStorage category');
  assertContains(src, "onNavigate('marketplace')", 'navigate to marketplace');
});

test('PremiumHomepage View All Templates navigates to marketplace', () => {
  const src = readSrc('src/components/PremiumHomepage.tsx');
  assertContains(src, 'const handleViewAllTemplates = () => {', 'handleViewAllTemplates');
  assertContains(src, "onNavigate('marketplace')", 'View All navigates to marketplace');
});

test('PremiumHomepage category buttons have onClick handler', () => {
  const src = readSrc('src/components/PremiumHomepage.tsx');
  assertContains(src, "onClick={() => handleCategoryClick(cat.id)}", 'category onClick');
  assertContains(src, 'cursor-pointer', 'category cursor-pointer');
});

test('PremiumHomepage featured template Eye button stores template intent', () => {
  const src = readSrc('src/components/PremiumHomepage.tsx');
  assertContains(src, "sessionStorage.setItem('vv_marketplace_template', template.id)", 'Eye button template intent');
});

test('PremiumHomepage handleBuyTemplate no longer uses setTimeout', () => {
  const src = readSrc('src/components/PremiumHomepage.tsx');
  // Extract handleBuyTemplate function body only. Locate the next function so the
  // assertion works with both LF and CRLF checkouts.
  const buyTemplateStart = src.indexOf('const handleBuyTemplate = (templateId: string) => {');
  const buyPackageStart = src.indexOf('const handleBuyPackage', buyTemplateStart);
  const buyTemplateBody = src.slice(
    buyTemplateStart,
    buyPackageStart > buyTemplateStart ? buyPackageStart : undefined
  );
  assertNotContains(buyTemplateBody, 'setTimeout', 'no setTimeout in handleBuyTemplate');
  assertContains(buyTemplateBody, "sessionStorage.setItem('vv_marketplace_template', templateId)", 'sessionStorage template intent');
});

// ---------------------------------------------------------------------------
// Test group 3: TemplateMarketplace sessionStorage reading
// ---------------------------------------------------------------------------

test('TemplateMarketplace reads sessionStorage for category', () => {
  const src = readSrc('src/components/TemplateMarketplace.tsx');
  assertContains(src, "sessionStorage.getItem('vv_marketplace_category')", 'reads category from sessionStorage');
  assertContains(src, "sessionStorage.removeItem('vv_marketplace_category')", 'clears category from sessionStorage');
});

test('TemplateMarketplace reads sessionStorage for template', () => {
  const src = readSrc('src/components/TemplateMarketplace.tsx');
  assertContains(src, "sessionStorage.getItem('vv_marketplace_template')", 'reads template from sessionStorage');
  assertContains(src, "sessionStorage.removeItem('vv_marketplace_template')", 'clears template from sessionStorage');
});

test('TemplateMarketplace detail modal has Go to Sales Page button', () => {
  const src = readSrc('src/components/TemplateMarketplace.tsx');
  assertContains(src, 'Go to Sales Page', 'detail modal sales page button');
  assertContains(src, 'navigateToTemplateSales(detailTemplate.id)', 'detail modal navigateToTemplateSales');
});

test('TemplateMarketplace purchase modal has Go to Sales Page button', () => {
  const src = readSrc('src/components/TemplateMarketplace.tsx');
  assertContains(src, 'Go to Sales Page & Buy', 'purchase modal sales page button');
  assertContains(src, 'navigateToTemplateSales(purchaseTemplate.id)', 'purchase modal navigateToTemplateSales');
});

// ---------------------------------------------------------------------------
// Test group 4: TemplateSalesPage RazorpayTestCheckout integration
// ---------------------------------------------------------------------------

test('TemplateSalesPage renders RazorpayTestCheckout with correct planCode', () => {
  const src = readSrc('src/components/TemplateSalesPage.tsx');
  assertContains(src, 'planCode={planCodeForTemplate(templateId)}', 'planCode from planCodeForTemplate');
  assertContains(src, 'purpose="website_purchase"', 'purpose website_purchase');
  assertContains(src, '<RazorpayTestCheckout', 'RazorpayTestCheckout rendered');
});

test('planCodeForTemplate maps photography-studio to tpl-photography-studio', () => {
  const src = readSrc('functions/api/_planTiers.ts');
  assertContains(src, "export function planCodeForTemplate(templateId: string): string", 'function exists');
  assertContains(src, 'TEMPLATE_PLAN_CODE_PREFIX', 'uses prefix constant');
  assertContains(src, "return normalized ? `${TEMPLATE_PLAN_CODE_PREFIX}${normalized}` : '';", 'returns tpl- prefix');
});

test('navigateToTemplateSales uses pushState + popstate', () => {
  const src = readSrc('src/components/TemplateMarketplace.tsx');
  assertContains(src, "window.history.pushState({}, '', `/template-sales/${templateId}`)", 'pushState template-sales');
  assertContains(src, 'window.dispatchEvent(new PopStateEvent(\'popstate\'))', 'dispatches popstate');
});

// ---------------------------------------------------------------------------
// Test group 5: Mobile viewport - no pointer-events blockers on key buttons
// ---------------------------------------------------------------------------

test('TemplateMarketplace free cards use the builder while premium cards keep sales-page routing', () => {
  const src = readSrc('src/components/TemplateMarketplace.tsx');
  assertContains(src, 'onUseTemplate(template.templateId);', 'free card Use Template routes to builder');
  assertContains(src, 'navigateToTemplateSales(template.templateId);', 'premium card Buy Now routes to sales page');
});

test('TemplateMarketplace premium detail and purchase modals use the catalogue slug', () => {
  const src = readSrc('src/components/TemplateMarketplace.tsx');
  // Premium cards carry the plan code in `id` (tpl-*) and the catalogue slug in
  // `templateId`; the modals resolve TEMPLATES_DATA by slug, so the state must
  // receive the slug or the modals never open.
  assertContains(src, 'setDetailTemplateId(template.templateId);', 'detail state uses slug');
  assertContains(src, 'setPurchaseTemplateId(template.templateId);', 'purchase state uses slug');
  assertContains(
    src,
    "template.type === 'premium' && template.templateId === detailTemplateId",
    'detail index resolves the premium slug'
  );
  assertContains(src, 'setDetailTemplateId(nextTemplate.templateId || nextTemplate.id);', 'stepper uses slug');
});

test('TemplateMarketplace category filter buttons are functional', () => {
  const src = readSrc('src/components/TemplateMarketplace.tsx');
  assertContains(src, 'onClick={() => setCategory(item.id)}', 'category filter onClick');
  assertContains(src, "onClick={() => setCategory('all')}", 'all category onClick');
});

// ---------------------------------------------------------------------------
// Test group 6: Razorpay Test Mode config (isPreviewTestConfig)
// ---------------------------------------------------------------------------

test('isPreviewTestConfig does NOT require productionBlocked === true', () => {
  const src = readSrc('src/lib/razorpayPreviewClient.ts');
  // The function should check available, mode, keyIdPrefix, webhookConfigured
  // but NOT productionBlocked
  const funcBody = src.slice(
    src.indexOf('export function isPreviewTestConfig'),
    src.indexOf('\n/** Rejects any response', src.indexOf('export function isPreviewTestConfig'))
  );
  assertContains(funcBody, 'config.available === true', 'checks available');
  assertContains(funcBody, "config.mode === 'test'", 'checks mode test');
  assertContains(funcBody, "config.keyIdPrefix === RAZORPAY_EXPECTED_KEY_PREFIX", 'checks key prefix');
  assertContains(funcBody, 'config.webhookConfigured === true', 'checks webhook configured');
  assertNotContains(funcBody, 'config.productionBlocked === true', 'does NOT require productionBlocked');
});

// ---------------------------------------------------------------------------
// Test group 7: TemplateSalesPage pricing uses server-fetched values
// ---------------------------------------------------------------------------

test('TemplateSalesPage fetches pricing from /api/platform/pricing/packages', () => {
  const src = readSrc('src/components/TemplateSalesPage.tsx');
  assertContains(src, "/api/platform/pricing/packages", 'fetches server pricing');
  assertContains(src, 'setTemplatePrice', 'sets template price from server');
  assertContains(src, 'setTemplateGstPercent', 'sets template GST from server');
  assertContains(src, 'setTemplateGstAmount', 'sets template GST amount from server');
  assertContains(src, 'setTemplateTotal', 'sets template total from server');
});

test('TemplateSalesPage uses displayPrice/displayTotal for rendering', () => {
  const src = readSrc('src/components/TemplateSalesPage.tsx');
  assertContains(src, 'const displayPrice =', 'uses displayPrice');
  assertContains(src, 'const displayTotal =', 'uses displayTotal');
  assertContains(src, 'formatMoney(displayPrice)', 'renders displayPrice');
  assertContains(src, 'formatMoney(displayTotal)', 'renders displayTotal');
});

test('TemplateSalesPage uses server GST and never invents client-side GST', () => {
  const src = readSrc('src/components/TemplateSalesPage.tsx');
  // The platform is GST-unregistered until the server reports otherwise, so the
  // pre-load fallback must be 0% rather than a hard-coded 18%.
  const usesZeroConstant =
    src.includes('const GST_PERCENT = 0;') &&
    src.includes('templateGstPercent !== null ? templateGstPercent : GST_PERCENT') &&
    src.includes('const gstAmount = Math.round((basePrice * GST_PERCENT) / 100);');
  const usesZeroInline =
    src.includes('templateGstPercent !== null ? templateGstPercent : 0') &&
    src.includes('const gstAmount = Math.round((basePrice * 0) / 100);');
  if (!usesZeroConstant && !usesZeroInline) {
    throw new Error('uses server GST with 0% fallback: expected 0% GST_PERCENT fallback in TemplateSalesPage.tsx');
  }
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------


console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.log('Failures:', failures.join(', '));
  process.exit(1);
}
