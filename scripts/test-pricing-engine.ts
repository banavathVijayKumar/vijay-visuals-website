// ============================================================================
// VIJAY VISUALS — PRICING ENGINE TEST SUITE
// Server-side unit tests for src/lib/pricing.ts
// Run: tsx scripts/test-pricing-engine.ts
// ============================================================================

import {
  calculatePrice,
  createEmptyBreakdown,
  validateClientTotal,
  formatInr,
  shouldChargeGst,
  type PricingInput,
  type CurrencyCode,
} from '../src/lib/pricing';
import {
  GstRegistrationStatus,
  resolveEffectiveGstPercent,
} from '../src/lib/gstConfig';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string): void {
  if (condition) {
    passed += 1;
    console.log(`PASS: ${message}`);
  } else {
    failed += 1;
    console.error(`FAIL: ${message}`);
  }
}

function assertEqual(actual: unknown, expected: unknown, message: string): void {
  if (actual === expected) {
    passed += 1;
    console.log(`PASS: ${message}`);
  } else {
    failed += 1;
    console.error(`FAIL: ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

// Minimal pricing context for tests
const baseContext = {
  packages: [
    { code: 'starter-website', name: 'Starter Website', priceInr: 2999, gstPercent: 18, active: true },
    { code: 'business-website', name: 'Business Website', priceInr: 7999, gstPercent: 18, active: true },
    { code: 'free-start', name: 'Free Start', priceInr: 0, gstPercent: 0, active: true },
    { code: 'inactive-pkg', name: 'Inactive', priceInr: 9999, gstPercent: 18, active: false },
  ],
  templates: [
    { code: 'tpl-retail', name: 'Retail Boutique', priceInr: 5000, active: true, included: false },
    { code: 'tpl-included', name: 'Included Template', priceInr: 3000, active: true, included: true },
    { code: 'tpl-inactive', name: 'Inactive Template', priceInr: 1000, active: false, included: false },
  ],
  domainPricing: [
    { extension: '.com', registration_inr: 999, renewal_inr: 999, gst_percent: 18, is_enabled: 1 },
    { extension: '.in', registration_inr: 499, renewal_inr: 499, gst_percent: 18, is_enabled: 1 },
    { extension: '.disabled', registration_inr: 100, renewal_inr: 100, gst_percent: 18, is_enabled: 0 },
  ],
  hostingPlans: [
    { plan_code: 'shared-starter', name: 'Shared Starter', customer_initial_inr: 1499, customer_renewal_inr: 1499, billing_cycle: 'yearly', is_active: 1 },
    { plan_code: 'shared-pro', name: 'Shared Pro', customer_initial_inr: 2499, customer_renewal_inr: 2499, billing_cycle: 'yearly', is_active: 0 },
  ],
  addOns: [
    { code: 'pwa', name: 'PWA Add-on', priceInr: 5000, active: true },
    { code: 'seo', name: 'SEO Setup', priceInr: 2999, active: true },
    { code: 'inactive-addon', name: 'Inactive', priceInr: 999, active: false },
  ],
  gstRegistrationStatus: 'REGISTERED' as GstRegistrationStatus,
  gstPercent: 18,
};

// ============================================================
// Test 1: Basic package pricing
// ============================================================
const r1 = calculatePrice({ packageCode: 'starter-website' } as PricingInput, baseContext);
assert(r1.ok, 'starter-website calculation returns ok');
assertEqual(r1.breakdown.basePackageInr, 2999, 'starter base package = 2999');
assertEqual(r1.breakdown.gstPercent, 18, 'starter GST = 18%');
assertEqual(r1.breakdown.gstAmountInr, 540, 'starter GST = 540');
assertEqual(r1.breakdown.finalPayableInr, 3539, 'starter final = 3539');
assert(r1.breakdown.components.some((c) => c.label === 'Starter Website'), 'starter component present');

// ============================================================
// Test 2: Free Start package (zero total)
// ============================================================
const r2 = calculatePrice({ packageCode: 'free-start' } as PricingInput, baseContext);
assert(r2.ok, 'free-start calculation returns ok');
assertEqual(r2.breakdown.finalPayableInr, 0, 'free-start final = 0');
assert(r2.breakdown.notes.some((n) => n.includes('Free Start')), 'free-start note present');

// ============================================================
// Test 3: Unknown package returns error
// ============================================================
const r3 = calculatePrice({ packageCode: 'nonexistent' } as PricingInput, baseContext);
assert(!r3.ok, 'unknown package returns not ok');
assert(!!r3.error?.includes('Unknown package'), 'error mentions unknown package');

// ============================================================
// Test 4: Inactive package returns error
// ============================================================
const r4 = calculatePrice({ packageCode: 'inactive-pkg' } as PricingInput, baseContext);
assert(!r4.ok, 'inactive package returns not ok');
assert(!!r4.error?.includes('not active'), 'error mentions not active');

// ============================================================
// Test 5: Template add-on pricing
// ============================================================
const r5 = calculatePrice(
  { packageCode: 'starter-website', templateId: 'tpl-retail' } as PricingInput,
  baseContext
);
assert(r5.ok, 'template add-on calculation returns ok');
assertEqual(r5.breakdown.templateAddOnInr, 5000, 'template price = 5000');
assertEqual(r5.breakdown.finalPayableInr, 9439, 'template final = 2999+5000+GST(18%)');

// ============================================================
// Test 6: Included template (no charge)
// ============================================================
const r6 = calculatePrice(
  { packageCode: 'starter-website', templateId: 'tpl-included' } as PricingInput,
  baseContext
);
assert(r6.ok, 'included template calculation returns ok');
assertEqual(r6.breakdown.templateAddOnInr, 0, 'included template charge = 0');
assert(r6.breakdown.notes.some((n) => n.includes('included')), 'included template note present');

// ============================================================
// Test 7: Domain registration pricing
// ============================================================
const r7 = calculatePrice(
  { packageCode: 'starter-website', domainOwned: false, domainExtension: '.com', domainYears: 1 } as PricingInput,
  baseContext
);
assert(r7.ok, 'domain registration calculation returns ok');
assertEqual(r7.breakdown.domainRegistrationInr, 999, 'domain registration = 999');

// ============================================================
// Test 8: Customer-owned domain (no charge)
// ============================================================
const r8 = calculatePrice(
  { packageCode: 'starter-website', domainOwned: true } as PricingInput,
  baseContext
);
assert(r8.ok, 'customer-owned domain calculation returns ok');
assertEqual(r8.breakdown.domainRegistrationInr, 0, 'owned domain registration = 0');

// ============================================================
// Test 9: Hosting pricing
// ============================================================
const r9 = calculatePrice(
  {
    packageCode: 'starter-website',
    hostingIncluded: true,
    hostingPlanCode: 'shared-starter',
    hostingMonths: 12,
  } as PricingInput,
  baseContext
);
assert(r9.ok, 'hosting calculation returns ok');
assertEqual(r9.breakdown.hostingInr, 1499, 'hosting = 1499');

// ============================================================
// Test 10: Inactive hosting returns warning, no charge
// ============================================================
const r10 = calculatePrice(
  {
    packageCode: 'starter-website',
    hostingIncluded: true,
    hostingPlanCode: 'shared-pro',
    hostingMonths: 12,
  } as PricingInput,
  baseContext
);
assert(r10.ok, 'inactive hosting returns ok with warning');
assertEqual(r10.breakdown.hostingInr, 0, 'inactive hosting charge = 0');
assert(r10.warnings.some((w) => w.includes('not active')), 'warning about inactive hosting');

// ============================================================
// Test 11: Add-ons pricing
// ============================================================
const r11 = calculatePrice(
  { packageCode: 'starter-website', addOnCodes: ['pwa', 'seo'] } as PricingInput,
  baseContext
);
assert(r11.ok, 'add-ons calculation returns ok');
assertEqual(r11.breakdown.addOnsInr, 7999, 'add-ons = 5000+2999');

// ============================================================
// Test 12: Coupon discount
// ============================================================
const r12 = calculatePrice(
  {
    packageCode: 'starter-website',
    couponCode: 'VVWELCOME',
  } as PricingInput,
  { ...baseContext, couponValid: true, couponDiscountInr: 500 }
);
assert(r12.ok, 'coupon calculation returns ok');
assertEqual(r12.breakdown.discountInr, 500, 'coupon discount = 500');

// ============================================================
// Test 13: GST not charged when NOT_REGISTERED
// ============================================================
const r13 = calculatePrice(
  { packageCode: 'starter-website' } as PricingInput,
  { ...baseContext, gstRegistrationStatus: 'NOT_REGISTERED', gstPercent: 0 }
);
assert(r13.ok, 'NOT_REGISTERED calculation returns ok');
assertEqual(r13.breakdown.gstPercent, 0, 'GST = 0 when not registered');
assertEqual(r13.breakdown.gstAmountInr, 0, 'GST amount = 0 when not registered');
assertEqual(r13.breakdown.finalPayableInr, 2999, 'final = base when no GST');

// ============================================================
// Test 14: validateClientTotal
// ============================================================
assert(validateClientTotal(3539, 3539), 'validating matching totals returns true');
assert(!validateClientTotal(3539, 3540), 'validating mismatched totals returns false');
assert(!validateClientTotal(-100, 3539), 'validating negative totals returns false');

// ============================================================
// Test 15: formatInr
// ============================================================
assertEqual(formatInr(2999), '₹2,999', 'formatInr(2999)');
assertEqual(formatInr(0), '₹0', 'formatInr(0)');

// ============================================================
// Test 16: shouldChargeGst
// ============================================================
assert(shouldChargeGst('REGISTERED', 18), 'shouldChargeGst(REGISTERED, 18) = true');
assert(!shouldChargeGst('NOT_REGISTERED', 18), 'shouldChargeGst(NOT_REGISTERED, 18) = false');
assert(!shouldChargeGst('REGISTERED', 0), 'shouldChargeGst(REGISTERED, 0) = false');

// ============================================================
// Test 17: Currency defaults to INR
// ============================================================
const r17 = calculatePrice({ packageCode: 'starter-website' } as PricingInput, baseContext);
assertEqual(r17.breakdown.currency, 'INR', 'default currency is INR');

// ============================================================
// Test 18: createEmptyBreakdown
// ============================================================
const empty = createEmptyBreakdown('USD');
assertEqual(empty.currency, 'USD', 'empty breakdown currency = USD');
assertEqual(empty.finalPayableInr, 0, 'empty breakdown final = 0');

// ============================================================
// Summary
// ============================================================
console.log(`\n${'='.repeat(50)}`);
console.log(`Pricing Engine Tests: ${passed} passed, ${failed} failed`);
console.log(`${'='.repeat(50)}`);
process.exit(failed > 0 ? 1 : 0);