// ============================================================================
// GET /api/platform/pricing/packages — Available Website Packages
// Server-authoritative list from D1 subscription_plans table.
// Falls back to approved package list when D1 table is unavailable.
// ============================================================================

import { PagesContext, errorJson, json } from '../../_shared';
import { getPlatformGstConfig } from '../../_gst';
import { resolveEffectiveGstPercent } from '../../../../src/lib/gstConfig';

const FALLBACK_PACKAGES: Array<{
  code: string;
  name: string;
  priceInr: number;
  setupFeeInr: number;
  limits: {
    maxWebsites: number;
    maxCustomDomains: number;
    maxProducts: number;
    maxStaff: number;
    storageQuotaMb: number;
    monthlyAiCredits: number;
  };
  features: string[];
}> = [
  {
    code: 'starter-website',
    name: 'Starter',
    priceInr: 2999,
    setupFeeInr: 0,
    limits: { maxWebsites: 1, maxCustomDomains: 1, maxProducts: 50, maxStaff: 2, storageQuotaMb: 250, monthlyAiCredits: 50 },
    features: ['One website', 'Responsive template editing', 'Product/service catalogue', 'WhatsApp enquiry', 'Contact form'],
  },
  {
    code: 'business-website',
    name: 'Gold',
    priceInr: 7999,
    setupFeeInr: 0,
    limits: { maxWebsites: 1, maxCustomDomains: 1, maxProducts: 100, maxStaff: 3, storageQuotaMb: 500, monthlyAiCredits: 100 },
    features: ['One website', 'Advanced catalogue & enquiry', 'Gold-tier template options', 'WhatsApp enquiry', 'Contact form', 'Location map'],
  },
  {
    code: 'ecommerce-website',
    name: 'Premium',
    priceInr: 14999,
    setupFeeInr: 0,
    limits: { maxWebsites: 1, maxCustomDomains: 1, maxProducts: 500, maxStaff: 5, storageQuotaMb: 1000, monthlyAiCredits: 200 },
    features: ['One website', 'Full e-commerce with cart & checkout', 'Premium templates', 'WhatsApp enquiry', 'Contact form', 'Inventory management'],
  },
];

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) {
    return json({
      packages: FALLBACK_PACKAGES.map((p) => packageToResponse(p, 0)),
      gst: { registrationStatus: 'not_registered', taxRatePercent: 0 },
      notice: 'Database binding is not configured. Showing approved packages.',
    });
  }

  let rows: { results: Array<{
    code: string;
    name: string;
    price_inr: number;
    setup_fee_inr: number;
    gst_percent: number;
    max_websites: number;
    max_custom_domains: number;
    max_products: number;
    max_staff: number;
    storage_quota_mb: number;
    monthly_ai_credits: number;
    features_json: string;
    is_active: number;
  }> } | null = null;

  try {
    rows = await env.DB.prepare(
      `SELECT code, name, yearly_price_inr AS price_inr, setup_fee_inr, gst_percent,
              max_websites, max_custom_domains, max_products, max_staff,
              storage_quota_mb, monthly_ai_credits, features_json, is_active
       FROM subscription_plans WHERE is_active = 1 ORDER BY yearly_price_inr ASC`
    ).all();
  } catch {
    rows = null;
  }

  const platformGst = await getPlatformGstConfig(env);
  const effectiveGstPercent = resolveEffectiveGstPercent(
    platformGst.registrationStatus,
    platformGst.taxRatePercent
  );

  let packages: Array<{
    code: string;
    name: string;
    priceInr: number;
    setupFeeInr: number;
    gstPercent: number;
    gstAmountInr: number;
    totalInr: number;
    currency: string;
    limits: {
      maxWebsites: number;
      maxCustomDomains: number;
      maxProducts: number;
      maxStaff: number;
      storageQuotaMb: number;
      monthlyAiCredits: number;
    };
    features: string[];
    active: boolean;
  }>;

  if (rows && rows.results) {
    packages = (rows.results || []).map((row) => {
      let features: string[] = [];
      try {
        features = JSON.parse(row.features_json || '[]');
      } catch {
        features = [];
      }
      const subtotal = row.price_inr;
      const gst = Math.round((subtotal * effectiveGstPercent) / 100);
      return {
        code: row.code,
        name: row.name,
        priceInr: row.price_inr,
        setupFeeInr: row.setup_fee_inr,
        gstPercent: effectiveGstPercent,
        gstAmountInr: gst,
        totalInr: subtotal + gst,
        currency: 'INR',
        limits: {
          maxWebsites: row.max_websites,
          maxCustomDomains: row.max_custom_domains,
          maxProducts: row.max_products,
          maxStaff: row.max_staff,
          storageQuotaMb: row.storage_quota_mb,
          monthlyAiCredits: row.monthly_ai_credits,
        },
        features,
        active: Boolean(row.is_active),
      };
    });
  } else {
    packages = FALLBACK_PACKAGES.map((p) => packageToResponse(p, effectiveGstPercent));
  }

  return json({
    packages,
    gst: {
      registrationStatus: platformGst.registrationStatus,
      taxRatePercent: effectiveGstPercent,
    },
    notice: rows && rows.results
      ? 'Prices are one-time website development charges. GST is applied at the configured rate where applicable.'
      : 'Database table unavailable. Showing approved packages at no extra charge.',
  });
}

function packageToResponse(p: {
  code: string;
  name: string;
  priceInr: number;
  setupFeeInr: number;
  limits: {
    maxWebsites: number;
    maxCustomDomains: number;
    maxProducts: number;
    maxStaff: number;
    storageQuotaMb: number;
    monthlyAiCredits: number;
  };
  features: string[];
}, gstPercent: number) {
  const subtotal = p.priceInr;
  const gst = Math.round((subtotal * gstPercent) / 100);
  return {
    code: p.code,
    name: p.name,
    priceInr: p.priceInr,
    setupFeeInr: p.setupFeeInr,
    gstPercent,
    gstAmountInr: gst,
    totalInr: subtotal + gst,
    currency: 'INR',
    limits: p.limits,
    features: p.features,
    active: true,
  };
}
