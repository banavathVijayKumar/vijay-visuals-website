import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Browser-only modules transitively imported by templatePackageMapping expect localStorage.
const memStore = new Map<string, string>();
if (typeof (globalThis as Record<string, unknown>).localStorage === 'undefined') {
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => memStore.get(k) ?? null,
    setItem: (k: string, v: string) => { memStore.set(k, String(v)); },
    removeItem: (k: string) => { memStore.delete(k); },
    clear: () => { memStore.clear(); },
  };
}

const {
  clearAuthoritativeGstCacheForTest,
  computeConfiguredPriceTotals,
  DEFAULT_PLATFORM_GST,
  fetchAuthoritativePlatformGst,
  formatConfiguredGstLabel,
  resolveAuthoritativeGstSnapshot,
} = await import('../src/lib/platformGstClient');
const { APPROVED_PACKAGE_CODES, TEMPLATE_PACKAGE_ASSIGNMENTS } = await import(
  '../src/lib/templatePackageMapping'
);
const { CINEBHARAT_BASE_PRICE_INR } = await import('../src/data/cinebharatData');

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

const AFFECTED_COMPONENTS = [
  'src/components/TemplateMarketplace.tsx',
  'src/components/cinebharat/CineBharatOrderSummary.tsx',
  'src/components/TemplateSalesPage.tsx',
  'src/components/TemplateDemoPage.tsx',
  'src/components/AddOnCatalogue.tsx',
] as const;

check('NOT_REGISTERED overrides any stale 18% rate to 0% GST', () => {
  const snapshot = resolveAuthoritativeGstSnapshot({
    registrationStatus: 'NOT_REGISTERED',
    taxRatePercent: 18,
  });
  assert.equal(snapshot.registrationStatus, 'NOT_REGISTERED');
  assert.equal(snapshot.effectiveGstPercent, 0);
  assert.equal(formatConfiguredGstLabel(snapshot.effectiveGstPercent), 'GST 0% (Not charged)');
});

check('package and CineBharat totals equal base price when GST is 0% (never ₹10,619/₹17,699/₹9,439/₹3,539)', () => {
  const starter = computeConfiguredPriceTotals(APPROVED_PACKAGE_CODES['starter-website'].price, 0);
  const gold = computeConfiguredPriceTotals(APPROVED_PACKAGE_CODES['business-website'].price, 0);
  const premium = computeConfiguredPriceTotals(APPROVED_PACKAGE_CODES['ecommerce-website'].price, 0);
  const cine = computeConfiguredPriceTotals(CINEBHARAT_BASE_PRICE_INR, 0);

  assert.equal(starter.gstAmountInr, 0);
  assert.equal(starter.finalPayableInr, 2999);
  assert.equal(gold.gstAmountInr, 0);
  assert.equal(gold.finalPayableInr, 7999);
  assert.equal(premium.gstAmountInr, 0);
  assert.equal(premium.finalPayableInr, 14999);
  assert.equal(cine.gstAmountInr, 0);
  assert.equal(cine.finalPayableInr, 8999);

  // Also ensure every one of the 36 template-package assignments computes 0% GST cleanly
  for (const assignment of TEMPLATE_PACKAGE_ASSIGNMENTS) {
    const pkgPrice = APPROVED_PACKAGE_CODES[assignment.packageCode].price;
    const totals = computeConfiguredPriceTotals(pkgPrice, 0);
    assert.equal(totals.finalPayableInr, pkgPrice);
  }
});

check('REGISTERED explicit server configuration computes dynamic GST when enabled', () => {
  const snapshot = resolveAuthoritativeGstSnapshot({
    registrationStatus: 'REGISTERED',
    taxRatePercent: 18,
  });
  assert.equal(snapshot.effectiveGstPercent, 18);
  const cine = computeConfiguredPriceTotals(CINEBHARAT_BASE_PRICE_INR, snapshot.effectiveGstPercent);
  assert.equal(cine.finalPayableInr, 10619);
});

await checkAsync('fetchAuthoritativePlatformGst consumes server /api/platform/pricing/packages and fails closed on errors', async () => {
  clearAuthoritativeGstCacheForTest();
  const okGst = await fetchAuthoritativePlatformGst((async () => ({
    gst: { registrationStatus: 'NOT_REGISTERED', taxRatePercent: 0 },
  })) as never);
  assert.equal(okGst.effectiveGstPercent, 0);
  assert.equal(okGst.registrationStatus, 'NOT_REGISTERED');

  clearAuthoritativeGstCacheForTest();
  await assert.rejects(
    fetchAuthoritativePlatformGst((async () => ({})) as never),
    /missing/
  );
  assert.equal(DEFAULT_PLATFORM_GST.effectiveGstPercent, 0);
});

check('no affected GST component contains hardcoded 18% GST text, math, or inflated totals', () => {
  const forbiddenPatterns = [
    /GST\s*18%/i,
    /GST\s*\(18%\)/i,
    /\(\s*18%\s*\)/,
    /\*\s*0\.18\b/,
    /\*\s*18\s*\)\s*\/\s*100/,
    /10,619/,
    /17,699/,
    /9,439/,
    /3,539/,
  ];

  for (const file of AFFECTED_COMPONENTS) {
    const source = readFileSync(file, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(source),
        false,
        `${file} still contains forbidden hardcoded 18% pattern: ${pattern}`
      );
    }
    assert.ok(
      source.includes('useAuthoritativeGst') || source.includes('resolveAuthoritativeGstSnapshot'),
      `${file} must derive GST from authoritative server GST helper`
    );
  }
});

check('signed-out users cannot see or trigger actionable Razorpay checkout in UI while server auth stays intact', () => {
  const checkoutUi = readFileSync('src/components/RazorpayTestCheckout.tsx', 'utf8');
  const marketplaceUi = readFileSync('src/components/TemplateMarketplace.tsx', 'utf8');
  const createOrderServer = readFileSync('functions/api/razorpay/create-order.ts', 'utf8');

  assert.match(checkoutUi, /const isAuthenticated = Boolean\(supabaseUser && profile\);/);
  assert.match(checkoutUi, /if \(disabled \|\| authLoading \|\| !isAuthenticated\) return;/);
  assert.match(checkoutUi, /if \(!authLoading && !isAuthenticated\)/);
  assert.match(checkoutUi, /Sign In to Continue Checkout/);
  assert.match(checkoutUi, /openAuthModal\('signin'\)/);
  assert.match(marketplaceUi, /if \(!supabaseUser\)/);
  assert.match(createOrderServer, /requireVerifiedEmail\(context\.request, context\.env\)/);
});

console.log(`PASS preview gst & checkout auth UI regression tests: ${passed}/6`);
