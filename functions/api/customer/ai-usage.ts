// ============================================================================
// GET /api/customer/ai-usage?websiteId=...
// Authenticated tenant-scoped AI credits & usage meter for Customer Dashboard.
// Never exposes internal prompt secrets; derives plan allowance server-side.
// ============================================================================

import { requireUser } from '../_auth';
import { getTenantAiQuota } from '../_aiCredits';
import {
  PagesContext,
  errorJson,
  handleOptions,
  json,
  sanitizeText,
} from '../_shared';
import { requireTenantOwnerAccess } from '../_tenantAccess';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const websiteIdParam = sanitizeText(url.searchParams.get('websiteId') || '', 80);
  if (!websiteIdParam) {
    return errorJson('websiteId query parameter is required.', 400);
  }

  const access = await requireTenantOwnerAccess(env, auth.user, websiteIdParam);
  if (!access.ok) return access.response;

  const websiteId = access.row.website_id;
  const tenantRowId = access.row.rowid ? Number(access.row.rowid) : undefined;

  let authoritativePlan =
    String(access.parsedWebsite?.packageCode || access.parsedWebsite?.planTier || '').trim() ||
    'free-start';

  try {
    const entRow = await env.DB.prepare(
      `SELECT plan_code FROM tenant_lifetime_entitlements
       WHERE website_id = ? AND status = 'active'
       ORDER BY CASE entitlement_type
         WHEN 'one_time_purchase' THEN 3
         WHEN 'owner_comp' THEN 2
         ELSE 1
       END DESC, id DESC
       LIMIT 1`
    )
      .bind(websiteId)
      .first<{ plan_code: string }>();
    if (entRow?.plan_code) {
      authoritativePlan = String(entRow.plan_code);
    }
  } catch {}

  const quota = await getTenantAiQuota(env, websiteId, tenantRowId, authoritativePlan);

  let recentUsage: Array<{
    id: string;
    serviceSlug: string;
    provider: string;
    model: string;
    creditsDeducted: number;
    status: string;
    promptSnippet: string;
    createdAt: string;
  }> = [];

  try {
    const rows = await env.DB.prepare(
      `SELECT id, service_slug, provider, model, credits_deducted, status, prompt_snippet, created_at
       FROM tenant_ai_usage
       WHERE website_id = ? OR (tenant_rowid IS NOT NULL AND tenant_rowid = ?)
       ORDER BY created_at DESC
       LIMIT 20`
    )
      .bind(websiteId, tenantRowId || -1)
      .all<Record<string, any>>();

    recentUsage = (rows.results || []).map((r) => ({
      id: String(r.id || ''),
      serviceSlug: String(r.service_slug || 'ai'),
      provider: String(r.provider || 'gemini'),
      model: String(r.model || ''),
      creditsDeducted: Number(r.credits_deducted || 0),
      status: String(r.status || 'success'),
      promptSnippet: String(r.prompt_snippet || ''),
      createdAt: String(r.created_at || ''),
    }));
  } catch {
    // Non-fatal if tenant_ai_usage has no rows yet
  }

  return json({
    ok: true,
    websiteId,
    billingPeriod: quota.billingPeriod,
    planCode: quota.planCode,
    creditsQuota: quota.allowance,
    creditsUsed: quota.used,
    creditsRemaining: quota.remaining,
    isExhausted: quota.isExhausted,
    recentUsage,
  });
}
