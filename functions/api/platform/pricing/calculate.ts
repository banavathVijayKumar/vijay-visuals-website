// ============================================================================
// POST /api/platform/pricing/calculate — Centralized Dynamic Price Calculation
// Server-side authoritative pricing using src/lib/pricing.ts. Browser never
// supplies amounts — only selections. Pulls all price data from D1.
// ============================================================================

import { requireUser } from '../../_auth';
import { getPlatformGstConfig } from '../../_gst';
import { PagesContext, errorJson, json, parseJsonBody, sanitizeText } from '../../_shared';
import {
  resolveEffectiveGstPercent,
  GST_NOT_CHARGED_NOTE,
  GST_NO_INPUT_TAX_CREDIT_NOTE,
} from '../../../../src/lib/gstConfig';
import { calculatePrice, type PricingInput } from '../../../../src/lib/pricing';

interface CalculateBody extends PricingInput {
  websiteId?: string;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<CalculateBody>(request);
  if (!body) return errorJson('Invalid JSON payload.', 400);

  // Load all pricing data from D1
  const [packages, templates, domainPricing, hostingPlans] = await Promise.all([
    env.DB.prepare(
      `SELECT code, name, yearly_price_inr AS price_inr, gst_percent, is_active
       FROM subscription_plans WHERE is_active = 1 ORDER BY yearly_price_inr ASC`
    ).all<{ code: string; name: string; price_inr: number; gst_percent: number; is_active: number }>(),
    env.DB.prepare(
      `SELECT id AS code, name, 0 AS price_inr, 1 AS active, 1 AS included
       FROM website_templates WHERE is_active = 1 ORDER BY name ASC`
    ).all<{ code: string; name: string; price_inr: number; active: number; included: number }>(),
    env.DB.prepare(
      `SELECT extension, registration_inr, renewal_inr, gst_percent, is_enabled
       FROM domain_pricing_config WHERE is_enabled = 1 ORDER BY registration_inr ASC`
    ).all<{ extension: string; registration_inr: number; renewal_inr: number; gst_percent: number; is_enabled: number }>(),
    env.DB.prepare(
      `SELECT plan_code, name, customer_initial_inr, customer_renewal_inr, billing_cycle, is_active
       FROM hosting_plans_catalog WHERE is_active = 1 ORDER BY customer_initial_inr ASC`
    ).all<{ plan_code: string; name: string; customer_initial_inr: number; customer_renewal_inr: number; billing_cycle: string; is_active: number }>(),
  ]);

  // Load add-ons from service_addons (created in migration 0040)
  let addOns: Array<{ code: string; name: string; priceInr: number; active: boolean }> = [];
  try {
    const addonRows = await env.DB.prepare(
      `SELECT code, name, price_inr AS priceInr, is_active AS active FROM service_addons WHERE is_active = 1 ORDER BY price_inr ASC`
    ).all<{ code: string; name: string; priceInr: number; active: number }>();
    addOns = (addonRows.results || []).map((r) => ({ ...r, active: Boolean(r.active) }));
  } catch {
    // service_addons may not exist yet if migration 0040 not applied — graceful degradation
  }

  const platformGst = await getPlatformGstConfig(env);
  const effectiveGstPercent = resolveEffectiveGstPercent(
    platformGst.registrationStatus,
    platformGst.taxRatePercent
  );

  // Optional coupon validation (placeholder — Owner can wire real coupon logic)
  let couponValid = false;
  let couponDiscountInr = 0;
  if (body.couponCode) {
    const code = sanitizeText(body.couponCode, 40).toUpperCase();
    if (code === 'VVWELCOME') {
      couponValid = true;
      couponDiscountInr = 500;
    }
  }

  const result = calculatePrice(body, {
    packages: (packages.results || []).map((p: { code: string; name: string; price_inr: number; gst_percent: number; is_active: number }) => ({
      code: p.code,
      name: p.name,
      priceInr: p.price_inr,
      gstPercent: p.gst_percent,
      active: Boolean(p.is_active),
    })),
    templates: (templates.results || []).map((t: { code: string; name: string; price_inr: number; active: number; included: number }) => ({
      code: t.code,
      name: t.name,
      priceInr: t.price_inr,
      active: Boolean(t.active),
      included: Boolean(t.included),
    })),
    domainPricing: (domainPricing.results || []).map((d: { extension: string; registration_inr: number; renewal_inr: number; gst_percent: number; is_enabled: number }) => ({
      extension: d.extension,
      registration_inr: d.registration_inr,
      renewal_inr: d.renewal_inr,
      gst_percent: d.gst_percent,
      is_enabled: d.is_enabled,
    })),
    hostingPlans: (hostingPlans.results || []).map((h: { plan_code: string; name: string; customer_initial_inr: number; customer_renewal_inr: number; billing_cycle: string; is_active: number }) => ({
      plan_code: h.plan_code,
      name: h.name,
      customer_initial_inr: h.customer_initial_inr,
      customer_renewal_inr: h.customer_renewal_inr,
      billing_cycle: h.billing_cycle,
      is_active: h.is_active,
    })),
    addOns,
    gstRegistrationStatus: platformGst.registrationStatus,
    gstPercent: effectiveGstPercent,
    couponValid,
    couponDiscountInr,
  });

  if (!result.ok) {
    return errorJson(result.error || 'Pricing calculation failed.', 400);
  }

  const breakdown = result.breakdown;

  return json({
    ok: true,
    breakdown,
    warnings: result.warnings,
    gst: {
      registrationStatus: platformGst.registrationStatus,
      taxRatePercent: effectiveGstPercent,
      charged: breakdown.gstPercent > 0,
      note:
        breakdown.gstPercent > 0
          ? `GST ${breakdown.gstPercent}% applied at the configured rate.`
          : `${GST_NOT_CHARGED_NOTE} ${GST_NO_INPUT_TAX_CREDIT_NOTE}`,
    },
    noAutoChargeNotice:
      'Quotation generated only. No payment is taken until explicit customer confirmation and verified Razorpay checkout.',
    calculatedAt: new Date().toISOString(),
  });
}