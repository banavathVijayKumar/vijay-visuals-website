// ============================================================================
// API routes for SaaS Tenant Module Entitlements
// GET    /api/saas/tenant-modules        — List modules for a tenant
// POST   /api/saas/tenant-modules        — Enable a module for a tenant
// PATCH  /api/saas/tenant-modules/:code  — Toggle module enabled/disabled
// DELETE /api/saas/tenant-modules/:code  — Disable a module for a tenant
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  CloudflareEnv,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';
import { getSaasEntitlementStatus, saasEntitlementDeniedResponse } from '../_saasEntitlements';

const VALID_MODULES = [
  'vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'demo-bookings',
];

async function resolveTenantId(env: CloudflareEnv, ownerUserId: string): Promise<number | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      `SELECT id FROM tenants WHERE owner_id = ? LIMIT 1`
    )
      .bind(ownerUserId)
      .first<{ id: number }>();
    return row?.id ?? null;
  } catch {
    return null;
  }
}

function noTenantResponse() {
  return jsonResponse({
    error: 'No tenant associated with this account. Complete onboarding before managing modules.',
    code: 'NO_TENANT',
  }, 403);
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  try {
    const tenantId = await resolveTenantId(env, auth.user.id);

    const res = await env.DB.prepare(
      `SELECT * FROM saas_tenant_modules WHERE tenant_id = ?`
    )
      .bind(tenantId)
      .all<Record<string, any>>();
    return jsonResponse({
      modules: (res.results || []).map((r: Record<string, any>) => ({
        moduleCode: r.module_code,
        isEnabled: Boolean(r.is_enabled),
        subscribedAt: r.subscribed_at,
      })),
    }, 200);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Tenant modules storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to load tenant modules.' }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  let body: { moduleCode?: string };
  try {
    const parsed = await parseJsonBody<{ moduleCode?: string }>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body || !body.moduleCode) {
    return jsonResponse({ error: 'moduleCode is required.' }, 400);
  }

  const moduleCode = sanitizeText(body.moduleCode, 60);
  if (!VALID_MODULES.includes(moduleCode)) {
    return jsonResponse({ error: 'Invalid module code.' }, 400);
  }

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, moduleCode);
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, moduleCode);

  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM saas_tenant_modules WHERE tenant_id = ? AND module_code = ? LIMIT 1`
    )
      .bind(tenantId, moduleCode)
      .first<{ id: number }>();
    if (existing) {
      await env.DB.prepare(
        `UPDATE saas_tenant_modules SET is_enabled = 1, updated_at = datetime('now')
         WHERE tenant_id = ? AND module_code = ?`
      )
        .bind(tenantId, moduleCode)
        .run();
      return jsonResponse({
        moduleCode,
        isEnabled: true,
        message: `Module '${moduleCode}' enabled successfully.`,
      }, 200);
    }

    await env.DB.prepare(
      `INSERT INTO saas_tenant_modules (tenant_id, module_code, is_enabled, subscribed_at, updated_at)
       VALUES (?, ?, 1, datetime('now'), datetime('now'))`
    )
      .bind(tenantId, moduleCode)
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Tenant modules storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to enable module.' }, 500);
  }

  try {
    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole || 'business_owner',
      action: 'saas_module_enabled',
      targetType: 'saas_tenant_module',
      targetId: moduleCode,
      details: { tenantId, moduleCode },
    });
  } catch {
    // Non-fatal.
  }

  return jsonResponse({
    moduleCode,
    isEnabled: true,
    message: `Module '${moduleCode}' enabled successfully.`,
  }, 201);
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const code = new URL(request.url).pathname.split('/').pop();
  if (!code || !VALID_MODULES.includes(code)) {
    return jsonResponse({ error: 'Valid module code is required.' }, 400);
  }

  let body: { isEnabled?: boolean };
  try {
    const parsed = await parseJsonBody<{ isEnabled?: boolean }>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body || typeof body.isEnabled !== 'boolean') {
    return jsonResponse({ error: 'isEnabled boolean is required.' }, 400);
  }

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId);
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'website-builder');

  try {
    const res = await env.DB.prepare(
      `UPDATE saas_tenant_modules SET is_enabled = ?, updated_at = datetime('now')
       WHERE tenant_id = ? AND module_code = ?`
    )
      .bind(body.isEnabled ? 1 : 0, tenantId, code)
      .run();
    if ((res?.meta?.changes || 0) === 0) {
      return jsonResponse({ error: 'Module not found for this tenant.' }, 404);
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Tenant modules storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to update module.' }, 500);
  }

  return jsonResponse({
    moduleCode: code,
    isEnabled: body.isEnabled,
    message: `Module '${code}' ${body.isEnabled ? 'enabled' : 'disabled'} successfully.`,
  }, 200);
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return onRequestPatch(context);
}
