// Canonical plan tier values shared by Pages Functions and the React client.

export const PLAN_TIERS = [
  'starter_preview',
  'starter_website',
  'website_only',
  'ecommerce_website',
  'website_pwa',
  'enterprise_ai',
] as const;

export type PlanTier = (typeof PLAN_TIERS)[number];

export const FREE_START_TIER: string = 'free_start';
export const FREE_START_PLAN_CODE = 'free-start';

/** Per-template one-time SKUs share this prefix and reuse the existing package pipeline. */
export const TEMPLATE_PLAN_CODE_PREFIX = 'tpl-';

export const CINEBHARAT_TEMPLATE_ID = 'cinebharat-premium';
export const CINEBHARAT_PLAN_CODE = 'portal-cinebharat-premium';

export const PREMIUM_PORTAL_PLAN_CODES: ReadonlySet<string> = new Set<string>([
  CINEBHARAT_PLAN_CODE,
]);

/**
 * TEST ONLY Razorpay packages (₹1–₹10) for validating the complete customer
 * payment flow in Preview Test Mode. Deliberately NOT stored in
 * subscription_plans: they must never appear in public pricing surfaces or
 * Production. Resolution is additionally gated to Preview + test mode at
 * order-creation time, and these codes are never authorized website packages.
 */
export const RAZORPAY_TEST_PACKAGE_PREFIX = 'razorpay-test-';

export interface RazorpayTestPackage {
  code: string;
  name: string;
  priceInr: number;
}

export const RAZORPAY_TEST_PACKAGES: readonly RazorpayTestPackage[] = Array.from(
  { length: 10 },
  (_, index) => {
    const priceInr = index + 1;
    return {
      code: `${RAZORPAY_TEST_PACKAGE_PREFIX}${String(priceInr).padStart(2, '0')}`,
      name: `TEST ONLY — Razorpay Test ₹${priceInr}`,
      priceInr,
    };
  }
);

const RAZORPAY_TEST_PACKAGE_CODES: ReadonlySet<string> = new Set<string>(
  RAZORPAY_TEST_PACKAGES.map((pkg) => pkg.code)
);

export function isRazorpayTestPackageCode(value: unknown): boolean {
  return typeof value === 'string' && RAZORPAY_TEST_PACKAGE_CODES.has(value.trim().toLowerCase());
}

export function getRazorpayTestPackage(value: unknown): RazorpayTestPackage | null {
  if (!isRazorpayTestPackageCode(value)) return null;
  const code = String(value).trim().toLowerCase();
  return RAZORPAY_TEST_PACKAGES.find((pkg) => pkg.code === code) ?? null;
}

export const AUTHORIZED_WEBSITE_PACKAGE_CODES: ReadonlySet<string> = new Set<string>([
  'starter-preview',
  'starter-website',
  'business-website',
  'ecommerce-website',
  'website-only',
  'website-plus-pwa',
  'custom-dev-enterprise',
]);

export const PLAN_TIER_SET: ReadonlySet<string> = new Set<string>(PLAN_TIERS);

export function isTemplatePlanCode(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.toLowerCase().startsWith(TEMPLATE_PLAN_CODE_PREFIX) &&
    /^tpl-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.toLowerCase())
  );
}

export function isPremiumPortalPlanCode(value: unknown): value is string {
  return typeof value === 'string' && PREMIUM_PORTAL_PLAN_CODES.has(value.toLowerCase());
}

/**
 * One classification helper for checkout, webhook and publishing decisions.
 * Never trust a client-supplied amount; only the plan code may be supplied.
 */
export function isAuthorizedWebsitePackageCode(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const code = value.toLowerCase();
  return (
    AUTHORIZED_WEBSITE_PACKAGE_CODES.has(code) ||
    isTemplatePlanCode(code) ||
    isPremiumPortalPlanCode(code)
  );
}

export function planCodeForTemplate(templateId: string): string {
  const normalized = String(templateId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized ? `${TEMPLATE_PLAN_CODE_PREFIX}${normalized}` : '';
}

export function isPlanTier(value: unknown): value is PlanTier {
  return typeof value === 'string' && PLAN_TIER_SET.has(value);
}
