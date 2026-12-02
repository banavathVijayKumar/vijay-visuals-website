// ============================================================================
// VIJAY VISUALS — CENTRALIZED DYNAMIC PRICING ENGINE
// Single authoritative pricing calculation service used by every UI component,
// API route, and checkout flow. Client never submits prices; server is authoritative.
// ============================================================================

import {
  resolveEffectiveGstPercent,
  GST_NOT_CHARGED_NOTE,
  GST_NO_INPUT_TAX_CREDIT_NOTE,
  type GstRegistrationStatus,
} from './gstConfig';

export type { GstRegistrationStatus };

export type CurrencyCode = 'INR' | 'USD' | 'GBP' | 'EUR' | 'AED';

export const SUPPORTED_CURRENCIES: ReadonlySet<CurrencyCode> = new Set(['INR', 'USD', 'GBP', 'EUR', 'AED']);

export const DEFAULT_CURRENCY: CurrencyCode = 'INR';

export interface PriceComponent {
  label: string;
  code: string;
  amountInr: number;
  included: boolean;
  optional: boolean;
}

export interface PriceBreakdown {
  basePackageInr: number;
  templateAddOnInr: number;
  domainRegistrationInr: number;
  domainRenewalInr: number;
  hostingInr: number;
  addOnsInr: number;
  discountInr: number;
  taxableSubtotalInr: number;
  gstPercent: number;
  gstAmountInr: number;
  finalPayableInr: number;
  currency: CurrencyCode;
  components: PriceComponent[];
  notes: string[];
  exclusions: string[];
}

export interface PricingInput {
  packageCode?: string;
  templateId?: string;
  domainOwned?: boolean;
  domainExtension?: string;
  domainYears?: number;
  hostingIncluded?: boolean;
  hostingPlanCode?: string;
  hostingMonths?: number;
  addOnCodes?: string[];
  couponCode?: string;
  currency?: CurrencyCode;
}

export interface PricingResult {
  ok: boolean;
  breakdown: PriceBreakdown;
  error?: string;
  warnings: string[];
}

const ZERO_BREAKDOWN: PriceBreakdown = {
  basePackageInr: 0,
  templateAddOnInr: 0,
  domainRegistrationInr: 0,
  domainRenewalInr: 0,
  hostingInr: 0,
  addOnsInr: 0,
  discountInr: 0,
  taxableSubtotalInr: 0,
  gstPercent: 0,
  gstAmountInr: 0,
  finalPayableInr: 0,
  currency: DEFAULT_CURRENCY,
  components: [],
  notes: [],
  exclusions: [],
};

function roundInr(value: number): number {
  return Math.max(0, Math.round(value));
}

function roundGst(subtotalInr: number, gstPercent: number): number {
  return Math.round((subtotalInr * gstPercent) / 100);
}

export function createEmptyBreakdown(currency: CurrencyCode = DEFAULT_CURRENCY): PriceBreakdown {
  return { ...ZERO_BREAKDOWN, currency };
}

/**
 * Centralized pricing calculation. All inputs are validated server-side.
 * Returns a detailed breakdown, never just a final total.
 */
export function calculatePrice(
  input: PricingInput,
  context: {
    packages: Array<{ code: string; name: string; priceInr: number; gstPercent: number; active: boolean }>;
    templates: Array<{ code: string; name: string; priceInr: number; active: boolean; included: boolean }>;
    domainPricing: Array<{ extension: string; registration_inr: number; renewal_inr: number; gst_percent: number; is_enabled: number }>;
    hostingPlans: Array<{ plan_code: string; name: string; customer_initial_inr: number; customer_renewal_inr: number; billing_cycle: string; is_active: number }>;
    addOns: Array<{ code: string; name: string; priceInr: number; active: boolean }>;
    gstRegistrationStatus: GstRegistrationStatus;
    gstPercent: number;
    couponValid?: boolean;
    couponDiscountInr?: number;
    exchangeRate?: Record<CurrencyCode, number>;
  }
): PricingResult {
  const warnings: string[] = [];
  const components: PriceComponent[] = [];
  const notes: string[] = [];
  const exclusions: string[] = [];

  const currency = input.currency && SUPPORTED_CURRENCIES.has(input.currency) ? input.currency : DEFAULT_CURRENCY;

  // 1. Base package price
  let basePackageInr = 0;
  let packageName = '';
  let packageGstPercent = context.gstPercent;

  if (input.packageCode) {
    const pkg = context.packages.find((p) => p.code === input.packageCode!.toLowerCase());
    if (!pkg) {
      return { ok: false, breakdown: createEmptyBreakdown(currency), error: `Unknown package code: ${input.packageCode}`, warnings };
    }
    if (!pkg.active) {
      return { ok: false, breakdown: createEmptyBreakdown(currency), error: `Package ${input.packageCode} is not active`, warnings };
    }
    basePackageInr = roundInr(pkg.priceInr);
    packageName = pkg.name;
    packageGstPercent = pkg.gstPercent;

    components.push({
      label: packageName,
      code: input.packageCode,
      amountInr: basePackageInr,
      included: false,
      optional: false,
    });

    if (basePackageInr === 0) {
      notes.push('Free Start Package — ₹0 base price. No payment required.');
    }
  }

  // 2. Template price (only if separately chargeable)
  let templateAddOnInr = 0;
  if (input.templateId) {
    const tmpl = context.templates.find((t) => t.code === input.templateId!.toLowerCase());
    if (!tmpl) {
      warnings.push(`Template ${input.templateId} not found — skipping template charge.`);
    } else if (!tmpl.active) {
      warnings.push(`Template ${input.templateId} is not active — skipping template charge.`);
    } else if (!tmpl.included) {
      templateAddOnInr = roundInr(tmpl.priceInr);
      components.push({
        label: `Template: ${tmpl.name}`,
        code: input.templateId,
        amountInr: templateAddOnInr,
        included: false,
        optional: true,
      });
    } else {
      notes.push(`Template "${tmpl.name}" is included in the selected package — no additional charge.`);
    }
  }

  // 3. Domain registration
  let domainRegistrationInr = 0;
  let domainRenewalInr = 0;
  if (!input.domainOwned && input.domainExtension) {
    const dom = context.domainPricing.find((d) => d.extension === input.domainExtension!.toLowerCase());
    if (!dom) {
      warnings.push(`Domain extension ${input.domainExtension} not found in pricing config.`);
    } else if (!dom.is_enabled) {
      warnings.push(`Domain extension ${input.domainExtension} is not enabled.`);
    } else {
      domainRegistrationInr = roundInr(dom.registration_inr);
      domainRenewalInr = roundInr(dom.renewal_inr);
      const years = input.domainYears && input.domainYears > 0 ? Math.min(input.domainYears, 5) : 1;
      const domainTotal = domainRegistrationInr * years;
      components.push({
        label: `Domain registration ${input.domainExtension} (${years} year${years > 1 ? 's' : ''})`,
        code: `domain-${input.domainExtension}`,
        amountInr: domainTotal,
        included: false,
        optional: true,
      });
      notes.push(`Domain renewal (after ${years} year${years > 1 ? 's' : ''}): approximately ₹${domainRenewalInr.toLocaleString('en-IN')}/year.`);
      exclusions.push('Domain registrar renewal fees are paid directly to the registrar.');
    }
  } else if (input.domainOwned) {
    notes.push('Customer-owned domain — no registration fee charged.');
    exclusions.push('Customer is responsible for their own domain registration and renewal.');
  }

  // 4. Hosting
  let hostingInr = 0;
  if (input.hostingIncluded && input.hostingPlanCode) {
    const host = context.hostingPlans.find((h) => h.plan_code === input.hostingPlanCode!.toLowerCase());
    if (!host) {
      warnings.push(`Hosting plan ${input.hostingPlanCode} not found.`);
    } else if (!host.is_active) {
      warnings.push(`Hosting plan ${input.hostingPlanCode} is not active.`);
    } else {
      const months = input.hostingMonths && input.hostingMonths > 0 ? input.hostingMonths : 12;
      const years = Math.ceil(months / 12);
      const initialPrice = roundInr(host.customer_initial_inr);
      hostingInr = initialPrice * years;
      components.push({
        label: `Hosting: ${host.name} (${years} year${years > 1 ? 's' : ''})`,
        code: input.hostingPlanCode,
        amountInr: hostingInr,
        included: false,
        optional: true,
      });
      notes.push(`Hosting renewal: approximately ₹${roundInr(host.customer_renewal_inr).toLocaleString('en-IN')}/year.`);
    }
  }

  // 5. Add-ons
  let addOnsInr = 0;
  const seenAddOnCodes = new Set<string>();
  if (input.addOnCodes && input.addOnCodes.length > 0) {
    for (const code of input.addOnCodes) {
      if (seenAddOnCodes.has(code)) continue;
      seenAddOnCodes.add(code);
      const addon = context.addOns.find((a) => a.code === code.toLowerCase());
      if (!addon || !addon.active) continue;
      addOnsInr = roundInr(addOnsInr + addon.priceInr);
      components.push({
        label: `Add-on: ${addon.name}`,
        code,
        amountInr: addon.priceInr,
        included: false,
        optional: true,
      });
    }
  }

  // 6. Discount (coupon)
  let discountInr = 0;
  if (input.couponCode) {
    if (context.couponValid === true && context.couponDiscountInr && context.couponDiscountInr > 0) {
      discountInr = roundInr(Math.min(context.couponDiscountInr, basePackageInr + templateAddOnInr + domainRegistrationInr + hostingInr + addOnsInr));
      components.push({
        label: `Discount: ${input.couponCode}`,
        code: `coupon-${input.couponCode}`,
        amountInr: -discountInr,
        included: false,
        optional: true,
      });
      notes.push(`Coupon "${input.couponCode}" applied: -₹${discountInr.toLocaleString('en-IN')}.`);
    } else {
      warnings.push(`Coupon "${input.couponCode}" is invalid or expired — no discount applied.`);
    }
  }

  // 7. Taxable subtotal (after discount, before GST)
  const subtotal = basePackageInr + templateAddOnInr + domainRegistrationInr + hostingInr + addOnsInr - discountInr;
  const taxableSubtotalInr = Math.max(0, roundInr(subtotal));

  // 8. GST — only where legally applicable
  const effectiveGstPercent = resolveEffectiveGstPercent(context.gstRegistrationStatus, context.gstPercent);
  const gstAmountInr = taxableSubtotalInr > 0 ? roundGst(taxableSubtotalInr, effectiveGstPercent) : 0;

  // 9. Final payable
  const finalPayableInr = taxableSubtotalInr + gstAmountInr;

  // Notes
  if (effectiveGstPercent > 0) {
    notes.push(`GST ${effectiveGstPercent}% applied at the configured rate.`);
  } else {
    notes.push(`${GST_NOT_CHARGED_NOTE} ${GST_NO_INPUT_TAX_CREDIT_NOTE}`);
  }

  if (finalPayableInr === 0 && basePackageInr === 0) {
    notes.push('Total ₹0 — Free Start Package selected. No payment required.');
  }

  const breakdown: PriceBreakdown = {
    basePackageInr,
    templateAddOnInr,
    domainRegistrationInr,
    domainRenewalInr,
    hostingInr,
    addOnsInr,
    discountInr,
    taxableSubtotalInr,
    gstPercent: effectiveGstPercent,
    gstAmountInr,
    finalPayableInr,
    currency,
    components,
    notes,
    exclusions,
  };

  return { ok: true, breakdown, warnings };
}

/**
 * Validate that a client-submitted total matches the server-calculated total.
 * Never trust client-submitted prices.
 */
export function validateClientTotal(clientTotal: number, serverTotal: number): boolean {
  const client = roundInr(clientTotal);
  const server = roundInr(serverTotal);
  return client === server;
}

/**
 * Format INR amount with correct paise precision.
 */
export function formatInr(amountInr: number): string {
  return `₹${roundInr(amountInr).toLocaleString('en-IN')}`;
}

/**
 * Check if GST should be charged based on registration status.
 */
export function shouldChargeGst(gstRegistrationStatus: GstRegistrationStatus, gstPercent: number): boolean {
  return gstRegistrationStatus === 'REGISTERED' && gstPercent > 0;
}