// ============================================================================
// API routes for QR Loyalty & Rewards System
// GET    /api/saas/loyalty/programs        — List tenant's loyalty programs
// POST   /api/saas/loyalty/programs        — Create a loyalty program
// GET    /api/saas/loyalty/programs/:id    — Get a program by ID
// PATCH  /api/saas/loyalty/programs/:id    — Update a program
// GET    /api/saas/loyalty/customers       — List loyalty customers
// POST   /api/saas/loyalty/customers       — Add a loyalty customer
// GET    /api/saas/loyalty/transactions    — List transactions
// POST   /api/saas/loyalty/transactions    — Record earn/redeem
// GET    /api/saas/loyalty/rewards         — List rewards
// POST   /api/saas/loyalty/rewards         — Create a reward
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  CloudflareEnv,
  checkRateLimit,
  getClientIp,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';
import { getSaasEntitlementStatus, saasEntitlementDeniedResponse } from '../_saasEntitlements';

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

// ---------- Programs ----------

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const publicMatch = url.pathname.match(/^\/api\/saas\/loyalty\/programs\/public\/([^/]+)$/);

  // Public loyalty program page (no auth) — looked up by program id.
  if (publicMatch) {
    if (!env.DB) {
      return jsonResponse({ error: 'Database binding is not configured.' }, 503);
    }
    try {
      const row = await env.DB.prepare(
        `SELECT * FROM saas_loyalty_programs WHERE id = ? AND is_active = 1 LIMIT 1`
      ).bind(publicMatch[1]).first<Record<string, any>>();
      if (!row) return jsonResponse({ error: 'Loyalty program not found.' }, 404);
      return jsonResponse({ program: mapProgramRow(row) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ error: 'Loyalty storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      return jsonResponse({ error: 'Unable to load public loyalty program.' }, 500);
    }
  }

  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const id = url.pathname.split('/').pop();
  const sub = url.pathname.split('/').slice(-2)[0]; // customers | transactions | rewards
  const isDetailId = id && id.startsWith('loyalty_');

  const tenantId = await resolveTenantId(env, auth.user.id);

  // Program detail or list.
  if (isDetailId && sub !== 'customers' && sub !== 'transactions' && sub !== 'rewards') {
    try {
      const row = await env.DB.prepare(
        `SELECT * FROM saas_loyalty_programs WHERE id = ? AND tenant_id = ? LIMIT 1`
      )
        .bind(id, tenantId)
        .first<Record<string, any>>();
      if (!row) return jsonResponse({ error: 'Loyalty program not found.' }, 404);
      return jsonResponse({ program: mapProgramRow(row) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'Loyalty storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to load loyalty program.' }, 500);
    }
  }

  // List programs.
  try {
    const res = await env.DB.prepare(
      `SELECT * FROM saas_loyalty_programs WHERE tenant_id = ? ORDER BY created_at DESC`
    )
      .bind(tenantId)
      .all<Record<string, any>>();
    return jsonResponse({ programs: (res.results || []).map(mapProgramRow) }, 200);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ programs: [] }, 200);
    }
    return jsonResponse({ error: 'Unable to load loyalty programs.' }, 500);
  }
}

function mapProgramRow(row: Record<string, any>): Record<string, unknown> {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    ownerUserId: row.owner_user_id,
    programName: row.program_name,
    programTagline: row.program_tagline,
    pointsPerRupee: Number(row.points_per_rupee) || 0,
    rupeePerPoint: Number(row.rupee_per_point) || 0,
    welcomePoints: Number(row.welcome_points) || 0,
    tierBronzeThreshold: Number(row.tier_bronze_threshold) || 0,
    tierSilverThreshold: Number(row.tier_silver_threshold) || 0,
    tierGoldThreshold: Number(row.tier_gold_threshold) || 0,
    tierPlatinumThreshold: Number(row.tier_platinum_threshold) || 0,
    isActive: Boolean(row.is_active),
    qrCodeUrl: row.qr_code_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const clientIp = getClientIp(request);
  const rl = await checkRateLimit(env, `loyalty_program:${auth.user.id}:${clientIp || 'unknown'}`, 10, 3600);
  if (!rl.allowed) {
    return rateLimitResponse(rl, 'Too many loyalty program requests. Please try again later.');
  }

  let body: {
    programName?: string;
    programTagline?: string;
    pointsPerRupee?: number;
    rupeePerPoint?: number;
    welcomePoints?: number;
    tierBronzeThreshold?: number;
    tierSilverThreshold?: number;
    tierGoldThreshold?: number;
    tierPlatinumThreshold?: number;
  };
  try {
    const parsed = await parseJsonBody<{
      programName?: string;
      programTagline?: string;
      pointsPerRupee?: number;
      rupeePerPoint?: number;
      welcomePoints?: number;
      tierBronzeThreshold?: number;
      tierSilverThreshold?: number;
      tierGoldThreshold?: number;
      tierPlatinumThreshold?: number;
    }>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);

  const programName = sanitizeText(body.programName || '', 120).trim();
  if (!programName) return jsonResponse({ error: 'Program name is required.' }, 400);

  const programId = `loyalty_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, 'qr-loyalty');
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'qr-loyalty');

  try {
    await env.DB.prepare(
      `INSERT INTO saas_loyalty_programs (
        id, tenant_id, owner_user_id, program_name, program_tagline,
        points_per_rupee, rupee_per_point, welcome_points,
        tier_bronze_threshold, tier_silver_threshold, tier_gold_threshold,
        tier_platinum_threshold, is_active, qr_code_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, datetime('now'), datetime('now'))`
    )
      .bind(
        programId,
        tenantId,
        tenantId,
        programName,
        sanitizeText(body.programTagline || '', 200),
        Math.max(1, Number(body.pointsPerRupee) || 1),
        Math.max(1, Number(body.rupeePerPoint) || 100),
        Math.max(0, Number(body.welcomePoints) || 0),
        Math.max(0, Number(body.tierBronzeThreshold) || 0),
        Math.max(0, Number(body.tierSilverThreshold) || 500),
        Math.max(0, Number(body.tierGoldThreshold) || 1500),
        Math.max(0, Number(body.tierPlatinumThreshold) || 5000),
        `https://vijay-visuals-site.pages.dev/loyalty/${programId}`
      )
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Loyalty storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to create loyalty program.' }, 500);
  }

  return jsonResponse({
    programId,
    qrCodeUrl: `https://vijay-visuals-site.pages.dev/loyalty/${programId}`,
    message: 'Loyalty program created successfully.',
  }, 201);
}

export async function onRequestPut(context: PagesContext): Promise<Response> {
  return onRequestPatch(context);
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId);
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'qr-loyalty');

  const id = new URL(request.url).pathname.split('/').pop();
  if (!id) return jsonResponse({ error: 'Program ID is required.' }, 400);

  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM saas_loyalty_programs WHERE id = ? AND tenant_id = ? LIMIT 1`
    )
      .bind(id, tenantId)
      .first<{ id: string }>();
    if (!existing) return jsonResponse({ error: 'Loyalty program not found.' }, 404);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Loyalty storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to verify loyalty program ownership.' }, 500);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await parseJsonBody<Record<string, unknown>>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);

  const updates: string[] = [];
  const values: unknown[] = [];

  const setField = (dbCol: string, val: unknown) => {
    updates.push(`${dbCol} = ?`);
    values.push(val);
  };

  if (typeof body.programName === 'string') setField('program_name', sanitizeText(body.programName, 120));
  if (typeof body.programTagline === 'string') setField('program_tagline', sanitizeText(body.programTagline, 200));
  if (typeof body.pointsPerRupee === 'number') setField('points_per_rupee', Math.max(1, body.pointsPerRupee));
  if (typeof body.rupeePerPoint === 'number') setField('rupee_per_point', Math.max(1, body.rupeePerPoint));
  if (typeof body.welcomePoints === 'number') setField('welcome_points', Math.max(0, body.welcomePoints));
  if (typeof body.tierBronzeThreshold === 'number') setField('tier_bronze_threshold', Math.max(0, body.tierBronzeThreshold));
  if (typeof body.tierSilverThreshold === 'number') setField('tier_silver_threshold', Math.max(0, body.tierSilverThreshold));
  if (typeof body.tierGoldThreshold === 'number') setField('tier_gold_threshold', Math.max(0, body.tierGoldThreshold));
  if (typeof body.tierPlatinumThreshold === 'number') setField('tier_platinum_threshold', Math.max(0, body.tierPlatinumThreshold));
  if (typeof body.isActive === 'boolean') setField('is_active', body.isActive ? 1 : 0);

  if (updates.length === 0) return jsonResponse({ error: 'No fields to update.' }, 400);

  updates.push('updated_at = datetime(\'now\')');
  values.push(id, tenantId);

  try {
    await env.DB.prepare(
      `UPDATE saas_loyalty_programs SET ${updates.join(', ')} WHERE id = ? AND tenant_id = ?`
    )
      .bind(...values)
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Loyalty storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to update loyalty program.' }, 500);
  }

  return jsonResponse({ programId: id, message: 'Loyalty program updated successfully.' }, 200);
}

// ---------- Customers (placeholder - full implementation in separate file if needed) ----------

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId);
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'qr-loyalty');

  const id = new URL(request.url).pathname.split('/').pop();
  if (!id) return jsonResponse({ error: 'Program ID is required.' }, 400);

  try {
    const res = await env.DB.prepare(
      `DELETE FROM saas_loyalty_programs WHERE id = ? AND tenant_id = ?`
    )
      .bind(id, tenantId)
      .run();
    if ((res?.meta?.changes || 0) === 0) {
      return jsonResponse({ error: 'Loyalty program not found.' }, 404);
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'Loyalty storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to delete loyalty program.' }, 500);
  }

  return jsonResponse({ programId: id, message: 'Loyalty program deleted successfully.' }, 200);
}
