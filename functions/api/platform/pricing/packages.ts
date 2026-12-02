// ============================================================================
// GET /api/platform/pricing/packages — Available Website Packages
// Server-authoritative list from D1 subscription_plans table.
// ============================================================================

import { PagesContext, errorJson, json } from '../../_shared';
import { getPlatformGstConfig } from '../../_gst';
import { resolveEffectiveGstPercent } from '../../../../src/lib/gstConfig';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rows = await env.DB.prepare(
    `SELECT code, name, yearly_price_inr AS price_inr, setup_fee_inr, gst_percent,
            max_websites, max_custom_domains, max_products, max_staff,
            storage_quota_mb, monthly_ai_credits, features_json, is_active
     FROM subscription_plans WHERE is_active = 1 ORDER BY yearly_price_inr ASC`
  ).all<{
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
  }>();

  const platformGst = await getPlatformGstConfig(env);
  const effectiveGstPercent = resolveEffectiveGstPercent(
    platformGst.registrationStatus,
    platformGst.taxRatePercent
  );

  const packages = (rows.results || []).map((row: { code: string; name: string; price_inr: number; setup_fee_inr: number; gst_percent: number; max_websites: number; max_custom_domains: number; max_products: number; max_staff: number; storage_quota_mb: number; monthly_ai_credits: number; features_json: string; is_active: number }) => {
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

  return json({
    packages,
    gst: {
      registrationStatus: platformGst.registrationStatus,
      taxRatePercent: effectiveGstPercent,
    },
    notice: 'Prices are one-time website development charges. GST is applied at the configured rate where applicable.',
  });
}