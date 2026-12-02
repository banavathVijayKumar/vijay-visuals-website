// ============================================================================
// GET & PATCH /api/platform-owner/premium-templates
// Owner-only approval & pricing control for standalone premium portal SKUs
// (e.g. 'portal-cinebharat-premium' at ₹8,999 one-time), kept separate from
// the 36 tpl-* schedule rows so existing 36-template pricing invariants hold.
// ============================================================================

import { requireOwner } from '../_auth';
import { getPlatformGstConfig } from '../_gst';
import { CINEBHARAT_PLAN_CODE, isPremiumPortalPlanCode } from '../_planTiers';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  writeAuditLog,
} from '../_shared';
import { GST_NOT_CHARGED_NOTE, resolveEffectiveGstPercent } from '../../../src/lib/gstConfig';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const gst = await getPlatformGstConfig(env);
  const row = await env.DB.prepare(
    `SELECT code, name, monthly_price_inr, yearly_price_inr, gst_percent, features_json, is_active, updated_at
     FROM subscription_plans WHERE code = ? LIMIT 1`
  )
    .bind(CINEBHARAT_PLAN_CODE)
    .first<Record<string, unknown>>();

  const gstRate = resolveEffectiveGstPercent(gst.registrationStatus, gst.taxRatePercent);
  const priceInr = row ? Number(row.monthly_price_inr || 0) : 8999;

  return jsonResponse({
    ok: true,
    premiumTemplates: row
      ? [
          {
            code: String(row.code),
            name: String(row.name),
            priceInr,
            active: Number(row.is_active) === 1,
            gstPercent: gstRate,
            gstAmountInr: Math.round((priceInr * gstRate) / 100),
            finalPayableInr: priceInr + Math.round((priceInr * gstRate) / 100),
            updatedAt: String(row.updated_at || ''),
          },
        ]
      : [],
    taxNote:
      gst.registrationStatus === 'NOT_REGISTERED'
        ? GST_NOT_CHARGED_NOTE
        : 'GST is charged at the configured registered rate.',
  });
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    code?: string;
    priceInr?: number;
    active?: boolean;
  }>(request);

  const code = String(body?.code || CINEBHARAT_PLAN_CODE).trim().toLowerCase();
  if (!isPremiumPortalPlanCode(code)) {
    return errorJson('Invalid premium template SKU.', 400);
  }
  const priceInr = Number(body?.priceInr);
  if (!Number.isInteger(priceInr) || priceInr < 0 || priceInr > 5_000_000) {
    return errorJson('One-time price must be an integer between 0 and 50,00,000.', 400);
  }
  if (typeof body?.active !== 'boolean') {
    return errorJson('active boolean is required.', 400);
  }

  await env.DB.prepare(
    `UPDATE subscription_plans
     SET monthly_price_inr = ?, yearly_price_inr = ?, is_active = ?, updated_at = datetime('now')
     WHERE code = ?`
  )
    .bind(priceInr, priceInr, body.active ? 1 : 0, code)
    .run();

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: 'platform_owner',
    action: 'owner_premium_template_updated',
    targetType: 'subscription_plans',
    targetId: code,
    details: { priceInr, active: body.active },
  });

  return jsonResponse({ ok: true, code, priceInr, active: body.active });
}
