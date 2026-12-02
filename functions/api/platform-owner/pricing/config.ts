// ============================================================================
// GET/PATCH /api/platform-owner/pricing/config — Owner Pricing Management
// Super Admin / Platform Owner only. Reads and updates pricing configuration
// from D1 tables with audit trail.
// ============================================================================

import { requireOwner } from '../../_auth';
import { getPlatformGstConfig } from '../../_gst';
import { PagesContext, errorJson, json, parseJsonBody, sanitizeText, writeAuditLog, randomHex } from '../../_shared';

interface PricingPatchBody {
  configType?: unknown;
  configKey?: unknown;
  newValue?: unknown;
  reason?: unknown;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  // Return current platform GST config + active package prices
  const platformGst = await getPlatformGstConfig(env);

  const [packages, hosting, addOns] = await Promise.all([
    env.DB.prepare(
      `SELECT code, name, yearly_price_inr AS price_inr, gst_percent, is_active
       FROM subscription_plans WHERE is_active = 1 ORDER BY yearly_price_inr ASC`
    ).all(),
    env.DB.prepare(
      `SELECT plan_code, name, customer_initial_inr, customer_renewal_inr, is_active
       FROM hosting_plans_catalog ORDER BY customer_initial_inr ASC`
    ).all(),
    env.DB.prepare(
      `SELECT code, name, price_inr, is_active FROM service_addons ORDER BY price_inr ASC`
    ).all().catch(() => ({ results: [], success: true })),
  ]);

  return json({
    gst: platformGst,
    packages: (packages.results || []).map((p: any) => ({
      code: p.code,
      name: p.name,
      priceInr: p.price_inr,
      gstPercent: p.gst_percent,
      active: Boolean(p.is_active),
    })),
    hosting: (hosting.results || []).map((h: any) => ({
      planCode: h.plan_code,
      name: h.name,
      initialInr: h.customer_initial_inr,
      renewalInr: h.customer_renewal_inr,
      active: Boolean(h.is_active),
    })),
    addOns: (addOns.results || []).map((a: any) => ({
      code: a.code,
      name: a.name,
      priceInr: a.price_inr,
      active: Boolean(a.is_active),
    })),
  });
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<PricingPatchBody>(request);
  if (!body) return errorJson('Invalid JSON payload.', 400);

  const configType = sanitizeText(body.configType || '', 40);
  const configKey = sanitizeText(body.configKey || '', 80);
  const reason = sanitizeText(body.reason || '', 200);

  if (!configType || !configKey) {
    return errorJson('configType and configKey are required.', 400);
  }

  const allowedTypes = new Set(['package', 'template', 'domain', 'hosting', 'addon', 'gst', 'currency']);
  if (!allowedTypes.has(configType)) {
    return errorJson(`Invalid configType. Allowed: ${[...allowedTypes].join(', ')}.`, 400);
  }

  const now = new Date().toISOString();

  // Capture previous value before update
  let previousValue: Record<string, unknown> = {};
  let newValue: Record<string, unknown> = {};

  if (typeof body.newValue === 'object' && body.newValue !== null) {
    newValue = body.newValue as Record<string, unknown>;
  }

  try {
    switch (configType) {
      case 'package': {
        const code = sanitizeText(configKey, 60).toLowerCase();
        const row = await env.DB.prepare(
          `SELECT code, name, yearly_price_inr AS price_inr, gst_percent, is_active FROM subscription_plans WHERE code = ? LIMIT 1`
        ).bind(code).first() as Record<string, unknown> | null;
        if (!row) return errorJson(`Package ${code} not found.`, 404);
        previousValue = { ...row };

        const updates: string[] = [];
        const binds: unknown[] = [];
        if (typeof newValue.priceInr === 'number' && newValue.priceInr >= 0) {
          updates.push('yearly_price_inr = ?');
          binds.push(Math.round(newValue.priceInr));
        }
        if (typeof newValue.gstPercent === 'number' && newValue.gstPercent >= 0 && newValue.gstPercent <= 28) {
          updates.push('gst_percent = ?');
          binds.push(Math.round(newValue.gstPercent));
        }
        if (typeof newValue.active === 'boolean') {
          updates.push('is_active = ?');
          binds.push(newValue.active ? 1 : 0);
        }
        if (updates.length > 0) {
          updates.push('updated_at = datetime(\'now\')');
          binds.push(code);
          await env.DB.prepare(`UPDATE subscription_plans SET ${updates.join(', ')} WHERE code = ?`).bind(...binds).run();
        }
        break;
      }
      case 'addon': {
        const code = sanitizeText(configKey, 60).toLowerCase();
        const row = await env.DB.prepare(
          `SELECT code, name, price_inr, is_active FROM service_addons WHERE code = ? LIMIT 1`
        ).bind(code).first() as Record<string, unknown> | null;
        if (!row) return errorJson(`Add-on ${code} not found.`, 404);
        previousValue = { ...row };

        const updates: string[] = [];
        const binds: unknown[] = [];
        if (typeof newValue.priceInr === 'number' && newValue.priceInr >= 0) {
          updates.push('price_inr = ?');
          binds.push(Math.round(newValue.priceInr));
        }
        if (typeof newValue.active === 'boolean') {
          updates.push('is_active = ?');
          binds.push(newValue.active ? 1 : 0);
        }
        if (updates.length > 0) {
          updates.push('updated_at = datetime(\'now\')');
          binds.push(code);
          await env.DB.prepare(`UPDATE service_addons SET ${updates.join(', ')} WHERE code = ?`).bind(...binds).run();
        }
        break;
      }
      case 'gst': {
        const row = await env.DB.prepare(
          `SELECT registration_status, tax_rate_percent, gstin FROM platform_tax_settings WHERE id = 1 LIMIT 1`
        ).first() as Record<string, unknown> | null;
        if (!row) return errorJson('GST configuration not found.', 404);
        previousValue = { ...row };

        const updates: string[] = [];
        const binds: unknown[] = [];
        if (typeof newValue.registrationStatus === 'string') {
          const status = String(newValue.registrationStatus).toUpperCase();
          if (['REGISTERED', 'NOT_REGISTERED', 'COMPOSITION_DEALER', 'EXEMPTED'].includes(status)) {
            updates.push('registration_status = ?');
            binds.push(status);
          }
        }
        if (typeof newValue.taxRatePercent === 'number' && newValue.taxRatePercent >= 0 && newValue.taxRatePercent <= 28) {
          updates.push('tax_rate_percent = ?');
          binds.push(Math.round(newValue.taxRatePercent));
        }
        if (typeof newValue.gstin === 'string') {
          updates.push('gstin = ?');
          binds.push(String(newValue.gstin));
        }
        if (updates.length > 0) {
          binds.push(1);
          await env.DB.prepare(`UPDATE platform_tax_settings SET ${updates.join(', ')} WHERE id = ?`).bind(...binds).run();
        }
        break;
      }
      default:
        return errorJson(`configType "${configType}" updates not yet supported via this endpoint.`, 400);
    }

    // Write audit trail
    await env.DB.prepare(
      `INSERT INTO pricing_configuration_history
        (config_type, config_key, previous_value_json, new_value_json, changed_by_owner_id,
         changed_by_owner_email, effective_date, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
      .bind(configType, configKey, JSON.stringify(previousValue), JSON.stringify(newValue),
        auth.user.id, auth.user.email, now, reason)
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'pricing_config_updated',
      targetType: configType,
      targetId: configKey,
      details: { reason },
    });

    return json({
      ok: true,
      configType,
      configKey,
      previousValue,
      newValue,
      changedBy: auth.user.email,
      changedAt: now,
      message: 'Pricing configuration updated. Changes apply to new quotations immediately.',
    });
  } catch (err: any) {
    return errorJson(err?.message || 'Failed to update pricing configuration.', 500);
  }
}