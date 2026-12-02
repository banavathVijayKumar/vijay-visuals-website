// ============================================================================
// GET /api/cinebharat/catalog
// Public read of the standalone CineBharat ₹8,999 one-time product SKU,
// server GST configuration, and payment readiness gates.
// Never activates inactive SKUs or fabricates GSTIN / tax approvals.
// ============================================================================

import { getPlatformGstConfig } from '../_gst';
import { CINEBHARAT_PLAN_CODE, CINEBHARAT_TEMPLATE_ID } from '../_planTiers';
import { PagesContext, handleOptions, jsonResponse } from '../_shared';
import { getPaymentReadiness } from '../payments/_readiness';
import { getRazorpayPreviewStatus, isRazorpayPreviewRequest } from '../razorpay/_shared';
import { GST_NOT_CHARGED_NOTE, GST_NO_INPUT_TAX_CREDIT_NOTE, resolveEffectiveGstPercent } from '../../../src/lib/gstConfig';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const gst = await getPlatformGstConfig(env);
  const readiness = getPaymentReadiness(env);
  const rzpStatus = getRazorpayPreviewStatus(env);
  const isPreviewHost = isRazorpayPreviewRequest(env, request);

  let dbPlan: {
    code: string;
    name: string;
    monthly_price_inr: number;
    gst_percent: number;
    features_json: string;
    is_active: number;
    updated_at?: string;
  } | null = null;

  if (env.DB) {
    try {
      dbPlan = await env.DB.prepare(
        `SELECT code, name, monthly_price_inr, gst_percent, features_json, is_active, updated_at
         FROM subscription_plans
         WHERE code = ? LIMIT 1`
      )
        .bind(CINEBHARAT_PLAN_CODE)
        .first();
    } catch {
      dbPlan = null;
    }
  }

  const basePriceInr = dbPlan ? Number(dbPlan.monthly_price_inr || 0) : 8999;
  const active = dbPlan ? Number(dbPlan.is_active) === 1 : false;
  const gstPercent = resolveEffectiveGstPercent(gst.registrationStatus, gst.taxRatePercent);
  const gstAmountInr = Math.round((basePriceInr * gstPercent) / 100);
  const finalPayableInr = basePriceInr + gstAmountInr;

  let terms: Record<string, unknown> = {};
  if (dbPlan?.features_json) {
    try {
      terms = JSON.parse(dbPlan.features_json);
    } catch {
      terms = {};
    }
  }

  return jsonResponse({
    ok: true,
    product: {
      templateId: CINEBHARAT_TEMPLATE_ID,
      planCode: CINEBHARAT_PLAN_CODE,
      name: dbPlan?.name || 'CineBharat – Premium Movie & Entertainment Portal',
      tagline: 'One India. Every Cinema. Every Review.',
      category: 'Entertainment / Media',
      purchaseType: 'one_time',
      version: String(terms.version || '1.0.0'),
      active,
      ownerApproved: active,
      basePriceInr,
      gstPercent,
      gstAmountInr,
      finalPayableInr,
      gstRegistrationStatus: gst.registrationStatus,
      taxDocumentType: gstPercent > 0 ? 'tax_invoice' : 'commercial_invoice',
      taxNote:
        gstPercent > 0
          ? `GST ${gstPercent}% applied as configured.`
          : `${GST_NOT_CHARGED_NOTE} ${GST_NO_INPUT_TAX_CREDIT_NOTE}`,
      updatedAt: dbPlan?.updated_at || null,
    },
    readiness: {
      refundPolicyApproved: readiness.refundPolicyApproved,
      merchantApprovalVerified: readiness.merchantApprovalVerified,
      livePaymentAuthorizationVerified: readiness.livePaymentAuthorizationVerified,
      previewTestModeAvailable: isPreviewHost && rzpStatus.configured && rzpStatus.mode === 'test',
      gatewayMode: rzpStatus.mode,
      gatewayConfigured: rzpStatus.configured,
      gatewayMessage: rzpStatus.message,
      purchasableInCurrentEnv:
        active &&
        readiness.refundPolicyApproved &&
        isPreviewHost &&
        rzpStatus.configured &&
        rzpStatus.mode === 'test',
    },
  });
}
