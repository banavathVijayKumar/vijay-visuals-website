// ============================================================================
// GET & PUT /api/platform-owner/reseller-settings
// STRICTLY OWNER-ONLY (requireOwner). Super Admins and Customers receive 403.
// Configures domain & hosting margins (fixed / %), extension pricing,
// renewal/upgrade margins, affiliate rates, and provider activation state.
// Never accepts or returns raw provider API secrets.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { getResellerClubCredentialsStatus } from '../reseller/_domainProvider';
import {
  type CommissionRuleRow,
  validateCommissionRuleCalculations,
} from '../reseller/_commission';
import type { MarkupType } from '../../../src/lib/resellerCatalog';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    const [providersRes, rulesRes, hostingRes] = await Promise.all([
      env.DB.prepare('SELECT * FROM reseller_provider_configs ORDER BY service_category, provider_key').all(),
      env.DB.prepare('SELECT * FROM reseller_commission_rules ORDER BY rule_scope, item_code').all<CommissionRuleRow>(),
      env.DB.prepare('SELECT * FROM hosting_plans_catalog ORDER BY customer_initial_inr ASC').all(),
    ]);

    const rcStatus = getResellerClubCredentialsStatus(env);

    return jsonResponse({
      ok: true,
      credentialsReadiness: {
        resellerClub: {
          configured: rcStatus.configured,
          environment: rcStatus.environment,
          liveAuthorized: rcStatus.liveAuthorized,
          missingEnvVars: rcStatus.missingEnvVars,
          message: rcStatus.message,
        },
        cloudflareApiConfigured: Boolean(env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_ACCOUNT_ID),
      },
      providers: providersRes.results || [],
      rules: rulesRes.results || [],
      hostingPlans: hostingRes.results || [],
    });
  } catch (err) {
    return errorJson(
      err instanceof Error
        ? `Reseller configuration tables are not ready: ${err.message}`
        : 'Unable to load Owner reseller commission settings.',
      503
    );
  }
}

export async function onRequestPut(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    action?: 'update_rule' | 'update_provider' | 'toggle_hosting_plan';
    itemCode?: string;
    ruleScope?: 'domain_tld' | 'hosting_plan' | 'website_package' | 'service_addon';
    displayName?: string;
    providerKey?: string;
    isActive?: boolean;
    wholesaleInitialInr?: number;
    wholesaleRenewalInr?: number;
    wholesaleTransferInr?: number;
    markupType?: MarkupType;
    initialMarkupValue?: number;
    renewalMarkupValue?: number;
    upgradeMarkupValue?: number;
    affiliateCommissionPct?: number;
    billingCycle?: 'monthly' | 'yearly' | 'one_time';
    isEnabled?: boolean;
    isDefault?: boolean;
    environment?: 'sandbox' | 'production';
    planCode?: string;
  }>(request);

  if (!body) return errorJson('Invalid JSON payload.', 400);

  const action = body.action || 'update_rule';

  if (action === 'update_provider') {
    const providerKey = sanitizeText(body.providerKey || '', 80);
    if (!providerKey) return errorJson('providerKey is required.', 400);

    const existing = await env.DB.prepare(
      'SELECT * FROM reseller_provider_configs WHERE provider_key = ? LIMIT 1'
    )
      .bind(providerKey)
      .first<Record<string, unknown>>();
    if (!existing) return errorJson('Unknown reseller provider.', 404);

    const isEnabled = body.isEnabled === true ? 1 : 0;
    const nextEnv = body.environment === 'production' ? 'production' : 'sandbox';

    if (body.isDefault === true) {
      await env.DB.prepare(
        'UPDATE reseller_provider_configs SET is_default = 0 WHERE service_category = ?'
      )
        .bind(String(existing.service_category))
        .run();
    }

    await env.DB.prepare(
      `UPDATE reseller_provider_configs
       SET is_enabled = ?,
           is_default = COALESCE(?, is_default),
           environment = ?,
           updated_by = ?,
           updated_at = datetime('now')
       WHERE provider_key = ?`
    )
      .bind(
        isEnabled,
        typeof body.isDefault === 'boolean' ? (body.isDefault ? 1 : 0) : null,
        nextEnv,
        auth.user.email || auth.user.id,
        providerKey
      )
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: 'platform_owner',
      action: 'reseller_provider_updated',
      targetType: 'reseller_provider_configs',
      targetId: providerKey,
      details: { isEnabled, nextEnv, isDefault: body.isDefault },
    });

    const updated = await env.DB.prepare(
      'SELECT * FROM reseller_provider_configs WHERE provider_key = ?'
    )
      .bind(providerKey)
      .first();
    return jsonResponse({ ok: true, provider: updated });
  }

  if (action === 'toggle_hosting_plan') {
    const planCode = sanitizeText(body.planCode || '', 80);
    if (!planCode) return errorJson('planCode is required.', 400);
    const plan = await env.DB.prepare(
      'SELECT * FROM hosting_plans_catalog WHERE plan_code = ? LIMIT 1'
    )
      .bind(planCode)
      .first<Record<string, unknown>>();
    if (!plan) return errorJson('Hosting plan not found.', 404);

    const nextActive = body.isActive === true ? 1 : 0;
    if (
      nextActive === 1 &&
      Number(plan.requires_provider_credentials) === 1 &&
      !getResellerClubCredentialsStatus(env).configured
    ) {
      return errorJson(
        'Cannot activate an external reseller hosting plan as purchasable until its provider credentials (RESELLERCLUB_AUTH_USER_ID & RESELLERCLUB_API_KEY) are configured.',
        400
      );
    }

    await env.DB.prepare(
      `UPDATE hosting_plans_catalog SET is_active = ?, updated_at = datetime('now') WHERE plan_code = ?`
    )
      .bind(nextActive, planCode)
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: 'platform_owner',
      action: 'hosting_plan_status_updated',
      targetType: 'hosting_plans_catalog',
      targetId: planCode,
      details: { isActive: nextActive },
    });

    return jsonResponse({ ok: true, planCode, isActive: Boolean(nextActive) });
  }

  // Default: update_rule (with strict server-side margin & price calculation)
  const itemCode = sanitizeText(body.itemCode || '', 80).toLowerCase();
  if (!itemCode) return errorJson('itemCode is required.', 400);

  const wholesaleInitialInr = Number(body.wholesaleInitialInr);
  const wholesaleRenewalInr = Number(body.wholesaleRenewalInr);
  const wholesaleTransferInr = Number(body.wholesaleTransferInr ?? wholesaleInitialInr);
  const markupType: MarkupType = body.markupType === 'percentage' ? 'percentage' : 'fixed';
  const initialMarkupValue = Number(body.initialMarkupValue ?? 0);
  const renewalMarkupValue = Number(body.renewalMarkupValue ?? 0);
  const upgradeMarkupValue = Number(body.upgradeMarkupValue ?? 0);
  const affiliateCommissionPct = Number(body.affiliateCommissionPct ?? 0);

  if (
    !Number.isFinite(wholesaleInitialInr) ||
    wholesaleInitialInr < 0 ||
    !Number.isFinite(wholesaleRenewalInr) ||
    wholesaleRenewalInr < 0 ||
    !Number.isFinite(wholesaleTransferInr) ||
    wholesaleTransferInr < 0
  ) {
    return errorJson('Wholesale prices must be non-negative numbers.', 400);
  }
  if (
    !Number.isFinite(initialMarkupValue) ||
    initialMarkupValue < 0 ||
    !Number.isFinite(renewalMarkupValue) ||
    renewalMarkupValue < 0 ||
    !Number.isFinite(upgradeMarkupValue) ||
    upgradeMarkupValue < 0
  ) {
    return errorJson('Markup values must be non-negative numbers.', 400);
  }
  if (!Number.isFinite(affiliateCommissionPct) || affiliateCommissionPct < 0 || affiliateCommissionPct > 100) {
    return errorJson('affiliateCommissionPct must be between 0 and 100.', 400);
  }

  // Server-authoritative recalculation: browser can NEVER submit mismatched selling price
  const computed = validateCommissionRuleCalculations({
    wholesaleInitialInr,
    wholesaleRenewalInr,
    markupType,
    initialMarkupValue,
    renewalMarkupValue,
  });

  const isActive = body.isActive === false ? 0 : 1;
  const displayName = sanitizeText(body.displayName || itemCode, 120);
  const providerKey = sanitizeText(body.providerKey || 'resellerclub_domains', 80);
  const ruleScope = body.ruleScope || 'domain_tld';
  const billingCycle =
    body.billingCycle === 'monthly' || body.billingCycle === 'one_time' ? body.billingCycle : 'yearly';

  await env.DB.prepare(
    `INSERT INTO reseller_commission_rules (
      rule_scope, item_code, display_name, provider_key, is_active,
      wholesale_initial_inr, wholesale_renewal_inr, wholesale_transfer_inr,
      markup_type, initial_markup_value, renewal_markup_value, upgrade_markup_value,
      affiliate_commission_pct, customer_initial_price_inr, customer_renewal_price_inr,
      billing_cycle, updated_by, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(item_code) DO UPDATE SET
      display_name = excluded.display_name,
      provider_key = excluded.provider_key,
      is_active = excluded.is_active,
      wholesale_initial_inr = excluded.wholesale_initial_inr,
      wholesale_renewal_inr = excluded.wholesale_renewal_inr,
      wholesale_transfer_inr = excluded.wholesale_transfer_inr,
      markup_type = excluded.markup_type,
      initial_markup_value = excluded.initial_markup_value,
      renewal_markup_value = excluded.renewal_markup_value,
      upgrade_markup_value = excluded.upgrade_markup_value,
      affiliate_commission_pct = excluded.affiliate_commission_pct,
      customer_initial_price_inr = excluded.customer_initial_price_inr,
      customer_renewal_price_inr = excluded.customer_renewal_price_inr,
      billing_cycle = excluded.billing_cycle,
      updated_by = excluded.updated_by,
      updated_at = datetime('now')`
  )
    .bind(
      ruleScope,
      itemCode,
      displayName,
      providerKey,
      isActive,
      Math.round(wholesaleInitialInr),
      Math.round(wholesaleRenewalInr),
      Math.round(wholesaleTransferInr),
      markupType,
      initialMarkupValue,
      renewalMarkupValue,
      upgradeMarkupValue,
      affiliateCommissionPct,
      computed.customerInitialPriceInr,
      computed.customerRenewalPriceInr,
      billingCycle,
      auth.user.email || auth.user.id
    )
    .run();

  // Keep domain_pricing_config and hosting_plans_catalog in sync cleanly
  if (ruleScope === 'domain_tld' && itemCode.startsWith('.')) {
    await env.DB.prepare(
      `INSERT INTO domain_pricing_config
        (extension, registration_inr, renewal_inr, gst_percent, service_fee_inr, is_enabled, notes, updated_by, updated_at)
       VALUES (?, ?, ?, 0, 0, ?, 'Configured via Owner Commission Settings.', ?, datetime('now'))
       ON CONFLICT(extension) DO UPDATE SET
         registration_inr = excluded.registration_inr,
         renewal_inr = excluded.renewal_inr,
         is_enabled = excluded.is_enabled,
         updated_by = excluded.updated_by,
         updated_at = datetime('now')`
    )
      .bind(
        itemCode,
        computed.customerInitialPriceInr,
        computed.customerRenewalPriceInr,
        isActive,
        auth.user.email || auth.user.id
      )
      .run();
  } else if (ruleScope === 'hosting_plan') {
    await env.DB.prepare(
      `UPDATE hosting_plans_catalog
       SET wholesale_initial_inr = ?,
           wholesale_renewal_inr = ?,
           customer_initial_inr = ?,
           customer_renewal_inr = ?,
           updated_at = datetime('now')
       WHERE plan_code = ?`
    )
      .bind(
        Math.round(wholesaleInitialInr),
        Math.round(wholesaleRenewalInr),
        computed.customerInitialPriceInr,
        computed.customerRenewalPriceInr,
        itemCode
      )
      .run();
  }

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: 'platform_owner',
    action: 'owner_commission_rule_updated',
    targetType: 'reseller_commission_rules',
    targetId: itemCode,
    details: {
      markupType,
      initialMarkupValue,
      renewalMarkupValue,
      customerInitialPriceInr: computed.customerInitialPriceInr,
      customerRenewalPriceInr: computed.customerRenewalPriceInr,
    },
  });

  const saved = await env.DB.prepare(
    'SELECT * FROM reseller_commission_rules WHERE item_code = ? LIMIT 1'
  )
    .bind(itemCode)
    .first();

  return jsonResponse({ ok: true, rule: saved, computed });
}
