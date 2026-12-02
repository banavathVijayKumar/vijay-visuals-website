// ============================================================================
// GET /api/reseller/catalog
// Single authoritative catalog for Website Packages, Domain Extensions, Hosting
// Plans, Hosting Provider Comparison, and Tax/Gateway Readiness.
// - Never lists inactive products as purchasable.
// - Never hardcodes 18% GST.
// - Never fabricates provider capabilities or unlimited hosting claims.
// ============================================================================

import { PagesContext, errorJson, handleOptions, jsonResponse } from '../_shared';
import { getPlatformGstConfig } from '../_gst';
import { getResellerClubCredentialsStatus } from './_domainProvider';
import { getRazorpayPreviewStatus, isRazorpayPreviewRequest } from '../razorpay/_shared';
import { getPaymentReadiness } from '../payments/_readiness';
import {
  HOSTING_PROVIDER_COMPARISON,
  type ClearCustomerPriceSummary,
  buildClearCustomerPriceSummary,
} from '../../../src/lib/resellerCatalog';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

function safeParseArray(raw: unknown): string[] {
  try {
    const parsed = JSON.parse(String(raw || '[]'));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    const [gstConfig, plansRes, rulesRes, hostingRes, providersRes] = await Promise.all([
      getPlatformGstConfig(env),
      env.DB.prepare(
        `SELECT code, name, monthly_price_inr, yearly_price_inr, setup_fee_inr, gst_percent, max_websites, max_custom_domains, max_products, features_json
         FROM subscription_plans
         WHERE is_active = 1
         ORDER BY monthly_price_inr ASC`
      ).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT * FROM reseller_commission_rules WHERE rule_scope = 'domain_tld' AND is_active = 1 ORDER BY customer_initial_price_inr ASC`
      ).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT * FROM hosting_plans_catalog ORDER BY customer_initial_inr ASC`
      ).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT provider_key, service_category, display_name, is_enabled, is_default, environment, commission_model, supports_registration, supports_renewal, supports_transfer, supports_dns, supports_provisioning, supports_suspension, supports_cancellation, supports_usage, notes
         FROM reseller_provider_configs ORDER BY service_category, provider_key`
      ).all<Record<string, unknown>>(),
    ]);

    const rcStatus = getResellerClubCredentialsStatus(env);
    const isPreviewHost = isRazorpayPreviewRequest(env, request);
    const rzpStatus = getRazorpayPreviewStatus(env);
    const readiness = getPaymentReadiness(env);

    const domainExtensions = (rulesRes.results || []).map((row) => ({
      extension: String(row.item_code || ''),
      displayName: String(row.display_name || ''),
      providerKey: String(row.provider_key || 'resellerclub_domains'),
      billingPeriod: 'yearly' as const,
      initialPriceInr: Number(row.customer_initial_price_inr || 0),
      renewalPriceInr: Number(row.customer_renewal_price_inr || 0),
      includedFeatures: safeParseArray(row.included_features_json),
      exclusions: safeParseArray(row.exclusions_json),
      mandatoryThirdPartyNote: String(row.mandatory_third_party_note || ''),
      registrarConfigured: rcStatus.configured,
      purchasable: rcStatus.configured && (rcStatus.environment === 'sandbox' ? isPreviewHost : rcStatus.liveAuthorized),
    }));

    const allHosting = (hostingRes.results || []).map((h) => {
      const requiresCreds = Number(h.requires_provider_credentials) === 1;
      const dbActive = Number(h.is_active) === 1;
      const providerReady = !requiresCreds || rcStatus.configured;
      const purchasable = dbActive && providerReady;
      return {
        planCode: String(h.plan_code || ''),
        providerKey: String(h.provider_key || ''),
        name: String(h.name || ''),
        hostingType: String(h.hosting_type || ''),
        billingCycle: String(h.billing_cycle || 'yearly'),
        storageGb: Number(h.storage_gb || 0),
        bandwidthGb: Number(h.bandwidth_gb || 0),
        emailAccountsLimit: Number(h.email_accounts_limit || 0),
        databasesLimit: Number(h.databases_limit || 0),
        sslIncluded: Boolean(Number(h.ssl_included)),
        backupFrequency: String(h.backup_frequency || 'none'),
        uptimeSlaNote: String(h.uptime_sla_note || ''),
        suitableFor: safeParseArray(h.suitable_for_json),
        exclusions: safeParseArray(h.exclusions_json),
        initialPriceInr: Number(h.customer_initial_inr || 0),
        renewalPriceInr: Number(h.customer_renewal_inr || 0),
        isSharedIncludedTier: String(h.provider_key) === 'cloudflare_pages_shared',
        requiresProviderCredentials: requiresCreds,
        providerConfigured: providerReady,
        purchasable,
        cancellationPolicyNote: String(h.cancellation_policy_note || ''),
        refundPolicyNote: String(h.refund_policy_note || ''),
      };
    });

    // Never display inactive plans as purchasable
    const purchasableHostingPlans = allHosting.filter((h) => h.purchasable);
    const unavailableHostingPlans = allHosting.filter((h) => !h.purchasable);

    const websitePackages = (plansRes.results || []).map((p) => {
      const priceSummary: ClearCustomerPriceSummary = buildClearCustomerPriceSummary({
        websitePackage: {
          code: String(p.code || ''),
          name: String(p.name || ''),
          priceInr: Number(p.monthly_price_inr || 0),
        },
        gstStatus: gstConfig.registrationStatus,
        gstPercent: gstConfig.taxRatePercent,
      });
      return {
        code: String(p.code || ''),
        name: String(p.name || ''),
        basePriceInr: Number(p.monthly_price_inr || 0),
        setupFeeInr: Number(p.setup_fee_inr || 0),
        maxWebsites: Number(p.max_websites || 1),
        maxCustomDomains: Number(p.max_custom_domains || 1),
        maxProducts: Number(p.max_products || 50),
        features: safeParseArray(p.features_json),
        priceSummary,
      };
    });

    return jsonResponse({
      ok: true,
      gstConfig: {
        registrationStatus: gstConfig.registrationStatus,
        taxRatePercent: gstConfig.taxRatePercent,
      },
      paymentPolicy: {
        gateway: 'Razorpay',
        previewTestHost: isPreviewHost,
        razorpayMode: rzpStatus.mode,
        razorpayConfigured: rzpStatus.configured,
        refundPolicyApproved: readiness.refundPolicyApproved,
        onlineCheckoutAllowed:
          isPreviewHost &&
          rzpStatus.configured &&
          rzpStatus.mode === 'test' &&
          readiness.refundPolicyApproved,
        message: !readiness.refundPolicyApproved
          ? 'Online domain & hosting purchases are disabled until Owner-approved refund policy and Razorpay authorization are active.'
          : rzpStatus.message,
      },
      resellerClubStatus: {
        configured: rcStatus.configured,
        environment: rcStatus.environment,
        liveAuthorized: rcStatus.liveAuthorized,
        missingEnvVars: rcStatus.missingEnvVars,
        message: rcStatus.message,
      },
      websitePackages,
      domainExtensions,
      hostingPlans: purchasableHostingPlans,
      pendingHostingPlans: unavailableHostingPlans,
      hostingComparison: HOSTING_PROVIDER_COMPARISON,
      providers: providersRes.results || [],
    });
  } catch (err) {
    return errorJson(
      err instanceof Error ? `Reseller catalog unavailable: ${err.message}` : 'Unable to load reseller catalog.',
      503
    );
  }
}
