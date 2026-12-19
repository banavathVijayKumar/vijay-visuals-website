// ============================================================================
// API routes for AI Google Reviews & GMB Automation
// GET    /api/saas/reviews/gmb-connections        — List GMB connections (auth)
// POST   /api/saas/reviews/gmb-connections        — Connect GMB (auth)
// GET    /api/saas/reviews/gmb-connections/:id    — Get a connection (auth)
// PATCH  /api/saas/reviews/gmb-connections/:id    — Update connection settings (auth)
// GET    /api/saas/reviews/google-reviews         — List Google reviews (auth)
// PATCH  /api/saas/reviews/google-reviews/:id     — Approve/publish owner reply (auth)
// GET    /api/saas/reviews/public/:connectionId   — Published reviews (public)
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
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';
import { getSaasEntitlementStatus, saasEntitlementDeniedResponse } from '../_saasEntitlements';

async function resolveTenantId(env: CloudflareEnv, ownerUserId: string): Promise<number | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(`SELECT id FROM tenants WHERE owner_id = ? LIMIT 1`)
      .bind(ownerUserId).first<{ id: number }>();
    return row?.id ?? null;
  } catch {
    return null;
  }
}

function noTenantResponse() {
  return jsonResponse({ error: 'No tenant associated with this account.', code: 'NO_TENANT' }, 403);
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

function pathSegments(request: Request): string[] {
  return new URL(request.url).pathname.split('/').filter(Boolean);
}

// After '/api/saas/reviews' the remaining segments are the resource.
function resourceAndId(request: Request): { resource: string; itemId?: string } {
  const segs = pathSegments(request).slice(3); // drop api/saas/reviews
  return { resource: segs[0] || '', itemId: segs[1] };
}

// ---------- GMB Connections ----------

function mapGmbRow(row: Record<string, any>): Record<string, unknown> {
  let locations: Array<{ name: string; address: string; placeId: string }> = [];
  try { locations = JSON.parse(row.locations_json || '[]'); } catch { locations = []; }
  return {
    id: row.id, tenantId: row.tenant_id, ownerUserId: row.owner_user_id,
    businessName: row.business_name, googlePlaceId: row.google_place_id,
    googleBusinessAccountId: row.google_business_account_id, locations,
    isConnected: Boolean(row.is_connected),
    aiReplyEnabled: Boolean(row.ai_reply_enabled),
    ownerApprovalRequired: Boolean(row.owner_approval_required),
    connectedAt: row.connected_at, updatedAt: row.updated_at,
  };
}

async function getGmbConnection(env: CloudflareEnv, tenantId: number | null, id: string): Promise<Record<string, any> | null> {
  if (!env.DB) return null;
  try {
    return await env.DB.prepare(`SELECT * FROM saas_gmb_connections WHERE id = ? AND tenant_id = ? LIMIT 1`)
      .bind(id, tenantId).first<Record<string, any>>();
  } catch (err) {
    if (isMissingTableError(err)) return null;
    throw err;
  }
}

async function updateGmbConnection(context: PagesContext, tenantId: number | null, id: string): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  if (tenantId === null) return noTenantResponse();

  const existing = await getGmbConnection(env, tenantId, id);
  if (!existing) return jsonResponse({ error: 'GMB connection not found.' }, 404);

  let body: Record<string, unknown>;
  try {
    const parsed = await parseJsonBody<Record<string, unknown>>(request);
    if (!parsed) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);

  const updates: string[] = [];
  const values: unknown[] = [];
  const setField = (col: string, val: unknown) => { updates.push(`${col} = ?`); values.push(val); };

  if (typeof body.businessName === 'string') setField('business_name', sanitizeText(body.businessName, 200));
  if (typeof body.aiReplyEnabled === 'boolean') setField('ai_reply_enabled', body.aiReplyEnabled ? 1 : 0);
  if (typeof body.ownerApprovalRequired === 'boolean') setField('owner_approval_required', body.ownerApprovalRequired ? 1 : 0);
  if (typeof body.isConnected === 'boolean') setField('is_connected', body.isConnected ? 1 : 0);
  if (typeof body.is_connected === 'boolean') setField('is_connected', body.is_connected ? 1 : 0);
  if (typeof body.locations === 'object') setField('locations_json', JSON.stringify(body.locations));

  if (updates.length === 0) return jsonResponse({ error: 'No fields to update.' }, 400);
  updates.push("updated_at = datetime('now')");
  values.push(id, tenantId);
  try {
    const res = await env.DB.prepare(`UPDATE saas_gmb_connections SET ${updates.join(', ')} WHERE id = ? AND tenant_id = ?`)
      .bind(...values).run();
    if ((res?.meta?.changes || 0) === 0) return jsonResponse({ error: 'GMB connection not found.' }, 404);
    return jsonResponse({ connectionId: id, message: 'GMB connection updated successfully.' }, 200);
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ error: 'GMB storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    return jsonResponse({ error: 'Unable to update GMB connection.' }, 500);
  }
}

// ---------- Google Reviews ----------

function mapReviewRow(row: Record<string, any>): Record<string, unknown> {
  return {
    id: row.id, tenantId: row.tenant_id, gmbConnectionId: row.gmb_connection_id,
    googleReviewId: row.google_review_id, reviewerName: row.reviewer_name,
    reviewerPhotoUrl: row.reviewer_photo_url, rating: Number(row.rating) || 0,
    reviewText: row.review_text, reviewUrl: row.review_url, reviewTime: row.review_time,
    ownerReply: row.owner_reply, ownerRepliedAt: row.owner_replied_at,
    aiSuggestedReply: row.ai_suggested_reply, aiReplyApproved: Boolean(row.ai_reply_approved),
    isPublished: Boolean(row.is_published), createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function listReviews(context: PagesContext, tenantId: number | null, connectionId?: string): Promise<Response> {
  const { env } = context;
  if (!env.DB) return jsonResponse({ reviews: [], count: 0 }, 200);
  try {
    let q = `SELECT * FROM saas_google_reviews WHERE tenant_id = ?`;
    const params: unknown[] = [tenantId];
    if (connectionId) { q += ` AND gmb_connection_id = ?`; params.push(connectionId); }
    q += ` ORDER BY created_at DESC LIMIT 200`;
    const res = await env.DB.prepare(q).bind(...params).all<Record<string, any>>();
    return jsonResponse({ reviews: (res.results || []).map(mapReviewRow), count: res.results?.length || 0 }, 200);
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ reviews: [], count: 0 }, 200);
    return jsonResponse({ error: 'Unable to load Google reviews.' }, 500);
  }
}

async function updateReview(context: PagesContext, tenantId: number | null, id: string): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  if (tenantId === null) return noTenantResponse();

  let body: { ownerReply?: string; aiReplyApproved?: boolean; isPublished?: boolean };
  try {
    const parsed = await parseJsonBody<typeof body>(request);
    if (!parsed) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);

  const updates: string[] = [];
  const values: unknown[] = [];
  const setField = (col: string, val: unknown) => { updates.push(`${col} = ?`); values.push(val); };

  if (typeof body.ownerReply === 'string') setField('owner_reply', sanitizeText(body.ownerReply, 1000));
  if (typeof body.aiReplyApproved === 'boolean') setField('ai_reply_approved', body.aiReplyApproved ? 1 : 0);
  if (typeof body.isPublished === 'boolean') setField('is_published', body.isPublished ? 1 : 0);

  if (updates.length === 0) return jsonResponse({ error: 'No fields to update.' }, 400);
  if (body.aiReplyApproved === true || body.ownerReply) updates.push("owner_replied_at = datetime('now')");
  updates.push("updated_at = datetime('now')");
  values.push(id, tenantId);
  try {
    const res = await env.DB.prepare(`UPDATE saas_google_reviews SET ${updates.join(', ')} WHERE id = ? AND tenant_id = ?`)
      .bind(...values).run();
    if ((res?.meta?.changes || 0) === 0) return jsonResponse({ error: 'Review not found.' }, 404);
    return jsonResponse({ reviewId: id, message: 'Review updated successfully.' }, 200);
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ error: 'Review storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    return jsonResponse({ error: 'Unable to update review.' }, 500);
  }
}

// ---------- Routing ----------

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const publicMatch = new URL(request.url).pathname.match(/^\/api\/saas\/reviews\/public\/([^/]+)$/);

  if (publicMatch) {
    if (!env.DB) return jsonResponse({ error: 'Database binding is not configured.' }, 503);
    try {
      const connection = await env.DB.prepare(
        `SELECT id FROM saas_gmb_connections WHERE id = ? LIMIT 1`
      )
        .bind(publicMatch[1])
        .first<{ id: string }>();
      if (!connection) {
        return jsonResponse({ error: 'GMB connection not found.' }, 404);
      }
      const res = await env.DB.prepare(
        `SELECT * FROM saas_google_reviews WHERE gmb_connection_id = ? AND is_published = 1 ORDER BY created_at DESC LIMIT 50`
      ).bind(publicMatch[1]).all<Record<string, any>>();
      return jsonResponse({ reviews: (res.results || []).map(mapReviewRow) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ reviews: [] }, 200);
      return jsonResponse({ error: 'Unable to load public reviews.' }, 500);
    }
  }

  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return jsonResponse({ error: 'Database binding is not configured.' }, 503);

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const { resource, itemId } = resourceAndId(request);

  if (resource === 'google-reviews') {
    if (request.method === 'GET') return listReviews(context, tenantId, itemId);
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  // gmb-connections (collection or single)
  if (request.method === 'GET') {
    if (itemId) {
      const row = await getGmbConnection(env, tenantId, itemId);
      if (!row) return jsonResponse({ error: 'GMB connection not found.' }, 404);
      return jsonResponse({ connection: mapGmbRow(row) }, 200);
    }
    try {
      const res = await env.DB.prepare(`SELECT * FROM saas_gmb_connections WHERE tenant_id = ? ORDER BY connected_at DESC`)
        .bind(tenantId).all<Record<string, any>>();
      return jsonResponse({ connections: (res.results || []).map(mapGmbRow) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) return jsonResponse({ connections: [] }, 200);
      return jsonResponse({ error: 'Unable to load GMB connections.' }, 500);
    }
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return jsonResponse({ error: 'Database binding is not configured.' }, 503);

  const { resource } = resourceAndId(request);
  if (resource !== 'gmb-connections') return jsonResponse({ error: 'Method not allowed.' }, 405);

  const clientIp = getClientIp(request);
  const rl = await checkRateLimit(env, `gmb_connect:${auth.user.id}:${clientIp || 'unknown'}`, 5, 3600);
  if (!rl.allowed) return rateLimitResponse(rl, 'Too many GMB connection requests. Please try again later.');

  let body: {
    businessName?: string; googlePlaceId?: string; googleBusinessAccountId?: string;
    accessToken?: string; refreshToken?: string; tokenExpiresAt?: string;
    locations?: Array<{ name: string; address: string; placeId: string }>;
    aiReplyEnabled?: boolean; ownerApprovalRequired?: boolean;
  };
  try {
    const parsed = await parseJsonBody<typeof body>(request);
    if (!parsed) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  if (!body.businessName || !body.businessName.trim()) return jsonResponse({ error: 'Business name is required.' }, 400);

  const connectionId = `gmb_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, 'ai-reviews');
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'ai-reviews');

  try {
    await env.DB.prepare(
      `INSERT INTO saas_gmb_connections (
        id, tenant_id, owner_user_id, business_name, google_place_id, google_business_account_id,
        access_token, refresh_token, token_expires_at, locations_json, is_connected,
        ai_reply_enabled, owner_approval_required, connected_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now'), datetime('now'))`
    ).bind(
      connectionId, tenantId, tenantId,
      sanitizeText(body.businessName || '', 200),
      sanitizeText(body.googlePlaceId || '', 200),
      sanitizeText(body.googleBusinessAccountId || '', 200),
      sanitizeText(body.accessToken || '', 2000),
      sanitizeText(body.refreshToken || '', 2000),
      sanitizeText(body.tokenExpiresAt || '', 100),
      JSON.stringify(body.locations || []),
      Boolean(body.aiReplyEnabled) ? 1 : 0,
      Boolean(body.ownerApprovalRequired) ? 1 : 0
    ).run();
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ error: 'GMB storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    return jsonResponse({ error: 'Unable to create GMB connection.' }, 500);
  }

  try {
    await writeAuditLog(env, {
      actorId: auth.user.id, actorRole: auth.user.platformRole || 'business_owner',
      action: 'saas_gmb_connection_created', targetType: 'saas_gmb_connection', targetId: connectionId,
      details: { businessName: body.businessName },
    });
  } catch { /* non-fatal */ }

  return jsonResponse({
    connectionId,
    message: 'GMB connection recorded. Never store raw tokens long-term; rotate via OAuth.',
  }, 201);
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return jsonResponse({ error: 'Database binding is not configured.' }, 503);

  const tenantId = await resolveTenantId(env, auth.user.id);
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId);
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'ai-reviews');

  const { resource, itemId } = resourceAndId(request);
  if (!itemId) return jsonResponse({ error: 'Resource ID is required.' }, 400);

  if (resource === 'google-reviews') return updateReview(context, tenantId, itemId);
  if (resource === 'gmb-connections') return updateGmbConnection(context, tenantId, itemId);
  return jsonResponse({ error: 'Method not allowed.' }, 405);
}

export async function onRequestPut(context: PagesContext): Promise<Response> {
  return onRequestPatch(context);
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
