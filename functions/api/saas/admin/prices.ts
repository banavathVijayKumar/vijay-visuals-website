// ============================================================================
// Owner/Admin-controlled SaaS recurring price configuration
// GET /api/saas/admin/prices — list per-package monthly/yearly prices
// POST /api/saas/admin/prices — set or withdraw a price (Owner only)
//
// No activation or fabrication: configuring a price only affects whether a
// published price exists for checkout. It never creates payments or entitlements.
// ============================================================================

import { requireOwner } from '../../_auth';
import {
  PagesContext,
  CloudflareEnv,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../../_shared';
import { isMissingTableError } from '../../_tenantAccess';
import { SAAS_MODULE_PLANS, SaasModuleCode } from '../../_saasPlans';

const MODULE_CODES = Object.keys(SAAS_MODULE_PLANS) as SaasModuleCode[];
const CYCLES = ['monthly', 'yearly'] as const;

interface PriceRow {
  id: number;
  module_code: string;
  billing_cycle: string;
  price_inr: number;
  published: number;
  updated_by: string;
  updated_at: string;
  created_at: string;
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const auth = await requireOwner(context.request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  // Build the catalog from the hardcoded defaults, then overlay any published config.
  const defaults: Record<string, Record<string, number>> = {};
  for (const code of MODULE_CODES) {
    const plan = SAAS_MODULE_PLANS[code];
    defaults[code] = { monthly: plan.monthlyPriceInr, yearly: plan.yearlyPriceInr };
  }

  let rows: PriceRow[] = [];
  try {
    rows = (await env.DB.prepare(
      `SELECT id, module_code, billing_cycle, price_inr, published, updated_by, updated_at, created_at
       FROM saas_price_config ORDER BY module_code, billing_cycle`
    ).all() as any).results || [];
  } catch (err) {
    if (isMissingTableError(err)) {
      // Table missing — return catalog with defaults, unpublished.
      return jsonResponse({
        catalog: Object.values(SAAS_MODULE_PLANS).map((p) => ({
          moduleCode: p.moduleCode,
          name: p.name,
          monthly: defaults[p.moduleCode]?.monthly ?? null,
          yearly: defaults[p.moduleCode]?.yearly ?? null,
          publishedMonthly: true,
          publishedYearly: true,
        })),
        config: [],
        migrationRequired: true,
      });
    }
    throw err;
  }

  const configMap = new Map<string, PriceRow>();
  for (const r of rows) configMap.set(`${r.module_code}:${r.billing_cycle}`, r);

  const catalog = MODULE_CODES.map((code) => {
    const plan = SAAS_MODULE_PLANS[code];
    const monthly = configMap.get(`${code}:monthly`);
    const yearly = configMap.get(`${code}:yearly`);
    return {
      moduleCode: code,
      name: plan.name,
      monthly: monthly ? { priceInr: monthly.price_inr, published: Boolean(monthly.published), updatedAt: monthly.updated_at } : { priceInr: defaults[code]?.monthly ?? null, published: true, updatedAt: null },
      yearly: yearly ? { priceInr: yearly.price_inr, published: Boolean(yearly.published), updatedAt: yearly.updated_at } : { priceInr: defaults[code]?.yearly ?? null, published: true, updatedAt: null },
    };
  });

  return jsonResponse({ catalog, config: rows });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{ moduleCode?: string; billingCycle?: string; priceInr?: number; published?: boolean }>(request);
  const moduleCode = sanitizeText(body?.moduleCode || '', 40).toLowerCase();
  const billingCycle = (body?.billingCycle === 'monthly' || body?.billingCycle === 'yearly') ? body.billingCycle : '';
  const priceInr = typeof body?.priceInr === 'number' ? Math.round(body.priceInr) : NaN;
  const published = body?.published === undefined ? true : Boolean(body.published);

  if (!MODULE_CODES.includes(moduleCode as SaasModuleCode)) return errorJson('Unknown moduleCode.', 400);
  if (!CYCLES.includes(billingCycle as any)) return errorJson('billingCycle must be monthly or yearly.', 400);
  if (!Number.isFinite(priceInr) || priceInr < 0) return errorJson('priceInr must be a non-negative number.', 400);
  if (priceInr < 1) return errorJson('A published price must be at least 1 INR. To withdraw a price set published=false.', 400);

  const plan = SAAS_MODULE_PLANS[moduleCode as SaasModuleCode];
  if (!plan) return errorJson('Module plan is unavailable.', 404);

  try {
    const res = await env.DB.prepare(
      `INSERT INTO saas_price_config (module_code, billing_cycle, price_inr, published, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT (module_code, billing_cycle) DO UPDATE
         SET price_inr=excluded.price_inr, published=excluded.published, updated_by=excluded.updated_by, updated_at=excluded.updated_at`
    )
      .bind(moduleCode, billingCycle, priceInr, published ? 1 : 0, auth.user.id)
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: 'platform_owner',
      action: published ? 'saas_price_configured' : 'saas_price_withdrawn',
      targetType: 'saas_price_config',
      targetId: `${moduleCode}:${billingCycle}`,
      details: { moduleCode, billingCycle, priceInr, published, priorCatalog: plan.name },
    });

    return jsonResponse({
      ok: true,
      moduleCode,
      billingCycle,
      priceInr,
      published,
      id: res?.meta?.last_row_id ?? null,
      message: published ? 'Price published.' : 'Price withdrawn from checkout.',
    }, 201);
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Price configuration table is not available on this deployment.', 503);
    throw err;
  }
}
