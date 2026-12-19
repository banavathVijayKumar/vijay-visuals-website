// ============================================================================
// API routes for Idempotent Owner Tenant Provisioning
// POST /api/saas/tenant-provisioning — Create or resolve the Owner's tenant row
// ============================================================================

import { requireOwner } from '../_auth';
import {
  PagesContext,
  CloudflareEnv,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  writeAuditLog,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';

async function resolveOwnerTenant(env: CloudflareEnv, ownerUserId: string): Promise<number | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      `SELECT id FROM tenants WHERE owner_id = ? ORDER BY id ASC LIMIT 1`
    )
      .bind(ownerUserId)
      .first<{ id: number }>();
    return row?.id ?? null;
  } catch {
    return null;
  }
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  // Platform Owner only — ordinary customers are excluded.
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const ownerUserId = auth.user.id;
  const ownerEmail = auth.user.email || '';
  const ownerFullName = auth.user.fullName || '';

  // Idempotent: resolve existing tenant before creating.
  const existingTenantId = await resolveOwnerTenant(env, ownerUserId);
  if (existingTenantId !== null) {
    try {
      await writeAuditLog(env, {
        actorId: ownerUserId,
        actorRole: auth.user.platformRole || 'platform_owner',
        action: 'saas_tenant_provisioned_existing',
        targetType: 'tenant',
        targetId: String(existingTenantId),
        details: { ownerId: ownerUserId, tenantId: existingTenantId },
      });
    } catch {
      // Non-fatal.
    }
    return jsonResponse({
      tenantId: existingTenantId,
      ownerId: ownerUserId,
      name: `Tenant ${existingTenantId}`,
      status: 'active',
      created: false,
    }, 200);
  }

  // First-time provisioning: insert a single tenant row for the Owner.
  let createdTenantId: number | null = null;
  try {
    const res = await env.DB.prepare(
      `INSERT INTO tenants (owner_id, name, status)
       VALUES (?, ?, 'active')`
    )
      .bind(ownerUserId, `Tenant for ${ownerEmail}`)
      .run();
    createdTenantId = res?.meta?.last_row_id ?? null;
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Tenants table not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    // Race condition: another request may have inserted between SELECT and INSERT.
    // Re-resolve to be idempotent.
    const retryTenantId = await resolveOwnerTenant(env, ownerUserId);
    if (retryTenantId !== null) {
      try {
        await writeAuditLog(env, {
          actorId: ownerUserId,
          actorRole: auth.user.platformRole || 'platform_owner',
          action: 'saas_tenant_provisioned_existing_after_race',
          targetType: 'tenant',
          targetId: String(retryTenantId),
          details: { ownerId: ownerUserId, tenantId: retryTenantId },
        });
      } catch {
        // Non-fatal.
      }
      return jsonResponse({
        tenantId: retryTenantId,
        ownerId: ownerUserId,
        name: `Tenant ${retryTenantId}`,
        status: 'active',
        created: false,
      }, 200);
    }
    return jsonResponse({ error: 'Unable to provision tenant.' }, 500);
  }

  if (createdTenantId === null) {
    return jsonResponse({ error: 'Unable to provision tenant.' }, 500);
  }

  // Converge on the canonical (lowest id) tenant row for this owner. Under
  // concurrent requests, multiple INSERTs may have created duplicate tenant
  // rows (no UNIQUE constraint on tenants.owner_id). We never delete duplicate
  // rows: every SaaS table has FOREIGN KEY (tenant_id) REFERENCES tenants(id)
  // ON DELETE CASCADE, so deletion would permanently destroy business data.
  // Instead we return the lowest id so all callers agree on one tenant id.
  const canonicalTenantId = await resolveOwnerTenant(env, ownerUserId);
  const finalTenantId = canonicalTenantId !== null ? canonicalTenantId : createdTenantId;

  let duplicateDetected = false;
  try {
    const allRows = await env.DB.prepare(
      `SELECT id FROM tenants WHERE owner_id = ? ORDER BY id ASC`
    )
      .bind(ownerUserId)
      .all<{ id: number }>();
    const tenantIds = (allRows.results || []).map((r) => r.id);
    duplicateDetected = tenantIds.length > 1;
  } catch {
    // Non-fatal; duplicate detection failure does not block provisioning.
  }

  try {
    await writeAuditLog(env, {
      actorId: ownerUserId,
      actorRole: auth.user.platformRole || 'platform_owner',
      action: duplicateDetected
        ? 'saas_tenant_provisioned_new_duplicate_detected'
        : 'saas_tenant_provisioned_new',
      targetType: 'tenant',
      targetId: String(finalTenantId),
      details: {
        ownerId: ownerUserId,
        tenantId: finalTenantId,
        createdTenantId,
        duplicateDetected,
        duplicateRowsLeftInPlace: duplicateDetected,
      },
    });
  } catch {
    // Non-fatal.
  }

  return jsonResponse({
    tenantId: finalTenantId,
    ownerId: ownerUserId,
    name: `Tenant ${finalTenantId}`,
    status: 'active',
    created: true,
    duplicateResolved: duplicateDetected,
    deletedDuplicates: 0,
  }, 201);
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const tenantId = await resolveOwnerTenant(env, auth.user.id);
  if (tenantId === null) {
    return jsonResponse({
      tenantId: null,
      ownerId: auth.user.id,
      name: null,
      status: null,
      created: false,
    }, 200);
  }

  return jsonResponse({
    tenantId,
    ownerId: auth.user.id,
    name: `Tenant ${tenantId}`,
    status: 'active',
    created: false,
  }, 200);
}
