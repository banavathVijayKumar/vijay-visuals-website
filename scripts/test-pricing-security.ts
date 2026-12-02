// ============================================================================
// VIJAY VISUALS — PRICING SECURITY TEST SUITE
// Verifies server-side pricing authority and client total rejection.
// Run: tsx scripts/test-pricing-security.ts
// ============================================================================

import { calculatePrice, validateClientTotal, type GstRegistrationStatus } from '../src/lib/pricing';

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

const context = {
  packages: [
    { code: 'starter-website', name: 'Starter', priceInr: 2999, gstPercent: 18, active: true },
  ],
  templates: [],
  domainPricing: [
    { extension: '.com', registration_inr: 999, renewal_inr: 999, gst_percent: 18, is_enabled: 1 },
  ],
  hostingPlans: [],
  addOns: [],
  gstRegistrationStatus: 'REGISTERED' as GstRegistrationStatus,
  gstPercent: 18,
};

// Test 1: Server-calculated total is authoritative
const serverResult = calculatePrice(
  { packageCode: 'starter-website' },
  context
);
assert(serverResult.ok, 'server calculates price');
assertEqual(serverResult.breakdown.finalPayableInr, 3539, 'server final = 3539');

// Test 2: Client-submitted total must match server
assert(validateClientTotal(3539, serverResult.breakdown.finalPayableInr), 'matching totals validated');
assert(!validateClientTotal(100, serverResult.breakdown.finalPayableInr), 'client underpayment rejected');
assert(!validateClientTotal(99999, serverResult.breakdown.finalPayableInr), 'client overpayment rejected');
assert(!validateClientTotal(-500, serverResult.breakdown.finalPayableInr), 'negative client total rejected');

// Test 3: Client cannot inject arbitrary prices via input
// (pricing engine only accepts codes/selections, never amounts)
const maliciousInput = {
  packageCode: 'starter-website',
  // No way to pass amountInr — engine computes from D1 codes only
};
const result = calculatePrice(maliciousInput, context);
assert(result.ok, 'malicious input without amounts still processes');
assertEqual(result.breakdown.basePackageInr, 2999, 'base price from D1, not client');

// Test 4: Zero-total package requires no payment
const freeContext = {
  ...context,
  packages: [{ code: 'free-start', name: 'Free', priceInr: 0, gstPercent: 0, active: true }],
};
const freeResult = calculatePrice({ packageCode: 'free-start' }, freeContext);
assert(freeResult.ok, 'free package calculates');
assertEqual(freeResult.breakdown.finalPayableInr, 0, 'free final = 0');

// Test 5: GST calculation uses Math.round consistently
const gstResult = calculatePrice(
  { packageCode: 'starter-website' },
  { ...context, gstPercent: 18 }
);
// 2999 * 18 / 100 = 539.82 -> Math.round = 540
assertEqual(gstResult.breakdown.gstAmountInr, 540, 'GST rounding uses Math.round');
assertEqual(gstResult.breakdown.finalPayableInr, 3539, 'final = 2999 + 540');

// Test 6: Discount cannot exceed subtotal
const discountResult = calculatePrice(
  { packageCode: 'starter-website', couponCode: 'BIGDISCOUNT' },
  { ...context, couponValid: true, couponDiscountInr: 99999 }
);
assert(discountResult.ok, 'excessive discount capped');
assertEqual(discountResult.breakdown.discountInr, 2999, 'discount capped at subtotal');
assertEqual(discountResult.breakdown.finalPayableInr, 0, 'final = 0 after max discount (subtotal = 0)');

function assertEqual(actual: unknown, expected: unknown, message: string): void {
  if (actual === expected) {
    passed += 1;
    console.log(`PASS: ${message}`);
  } else {
    failed += 1;
    console.error(`FAIL: ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

console.log(`\n${'='.repeat(50)}`);
console.log(`Pricing Security Tests: ${passed} passed, ${failed} failed`);
console.log(`${'='.repeat(50)}`);
process.exit(failed > 0 ? 1 : 0);