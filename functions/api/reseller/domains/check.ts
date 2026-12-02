// ============================================================================
// POST /api/reseller/domains/check
// Real domain search & availability check via ResellerClub API adapter.
// NEVER invents availability or prices. Returns transparent D1 TLD pricing
// + honest credentials_required status if ResellerClub keys are absent.
// ============================================================================

import {
  PagesContext,
  checkRateLimit,
  errorJson,
  getClientIp,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
  toSlug,
} from '../../_shared';
import { getPlatformGstConfig } from '../../_gst';
import {
  getResellerClubCredentialsStatus,
  resellerClubDomainProvider,
} from '../_domainProvider';
import { resolveEffectiveGstPercent } from '../../../../src/lib/gstConfig';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const ip = getClientIp(request);
  const rl = await checkRateLimit(env, `reseller_domain_check:${ip}`, 30, 600);
  if (!rl.allowed) return rateLimitResponse(rl, 'Too many domain availability lookups. Wait a moment.');

  const body = await parseJsonBody<{
    query?: string;
    extensions?: string[];
  }>(request);
  if (!body) return errorJson('Invalid JSON payload.', 400);

  const rawQuery = sanitizeText(body.query || '', 120).toLowerCase();
  const label = toSlug(rawQuery.replace(/\.(?:com|in|co\.in|net|org|shop|store)$/i, ''));
  if (!label || label.length < 2) {
    return errorJson('Enter a valid domain keyword (at least 2 characters).', 400);
  }

  const [gstConfig, rulesRes] = await Promise.all([
    getPlatformGstConfig(env),
    env.DB.prepare(
      `SELECT item_code, display_name, customer_initial_price_inr, customer_renewal_price_inr,
              included_features_json, exclusions_json, mandatory_third_party_note
       FROM reseller_commission_rules
       WHERE rule_scope = 'domain_tld' AND is_active = 1
       ORDER BY customer_initial_price_inr ASC`
    ).all<Record<string, unknown>>(),
  ]);

  const activeRules = rulesRes.results || [];
  const requestedExts = Array.isArray(body.extensions) && body.extensions.length > 0
    ? body.extensions.map((e) => (e.startsWith('.') ? e.toLowerCase() : `.${e.toLowerCase()}`))
    : activeRules.map((r) => String(r.item_code));

  const supportedRules = activeRules.filter((r) => requestedExts.includes(String(r.item_code)));
  const tlds = supportedRules.map((r) => String(r.item_code));

  const rcStatus = getResellerClubCredentialsStatus(env);
  const availability = await resellerClubDomainProvider.checkAvailability(env, label, tlds);
  const effectiveGstPct = resolveEffectiveGstPercent(
    gstConfig.registrationStatus,
    gstConfig.taxRatePercent
  );

  const ruleByExt = new Map(supportedRules.map((r) => [String(r.item_code), r] as const));

  const results = availability.results.map((item) => {
    const rule = ruleByExt.get(item.extension);
    const initialInr = Number(rule?.customer_initial_price_inr || 0);
    const renewalInr = Number(rule?.customer_renewal_price_inr || 0);
    const initialTax = Math.round((initialInr * effectiveGstPct) / 100);
    const renewalTax = Math.round((renewalInr * effectiveGstPct) / 100);

    return {
      domain: item.domain,
      extension: item.extension,
      availabilityStatus: item.status,
      available: item.available,
      providerStatusRaw: item.providerStatusRaw,
      reason: item.reason || '',
      billingPeriod: 'yearly',
      initialPriceInr: initialInr,
      taxInr: initialTax,
      finalPayableFirstYearInr: initialInr + initialTax,
      renewalPriceInr: renewalInr + renewalTax,
      gstPercent: effectiveGstPct,
      gstRegistrationStatus: gstConfig.registrationStatus,
      registrantOwnershipGuarantee:
        'Registered directly under customer registrant details. Customer retains full ownership.',
      mandatoryThirdPartyNote: String(rule?.mandatory_third_party_note || ''),
    };
  });

  return jsonResponse({
    ok: true,
    query: label,
    providerKey: resellerClubDomainProvider.providerKey,
    providerConfigured: rcStatus.configured,
    environment: rcStatus.environment,
    missingEnvVars: rcStatus.missingEnvVars,
    message: availability.message,
    results,
  });
}
