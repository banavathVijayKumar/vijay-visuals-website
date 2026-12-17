// ============================================================================
// API routes for AI Google Reviews & GMB Automation
// GET    /api/saas/reviews/gmb-connections  — List GMB connections (auth)
// POST   /api/saas/reviews/gmb-connections  — Connect GMB (auth)
// PATCH  /api/saas/reviews/gmb-connections/:id — Update connection settings (auth)
// GET    /api/saas/reviews/google-reviews   — List Google reviews (auth)
// PATCH  /api/saas/reviews/google-reviews/:id — Approve/publish owner reply (auth)
// POST   /api/saas/reviews/ai-suggest-reply — Generate AI reply suggestion (auth)
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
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

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

// ---------- GMB Connections ----------

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const url = new URL(request.url);
  const id = url.pathname.split('/').pop();
  const sub = url.pathname.split('/').slice(-2)[0];

  if (sub === 'google-reviews') {
    return handleGoogleReviews(context);
  }

  if (id) {
    try {
      const row = await env.DB.prepare(
        `SELECT * FROM saas_gmb_connections WHERE id = ? AND tenant_id = ? LIMIT 1`
      )
        .bind(id, auth.user.id)
        .first<Record<string, any>>();
      if (!row) return jsonResponse({ error: 'GMB connection not found.' }, 404);
      return jsonResponse({ connection: mapGmbRow(row) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'GMB storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to load GMB connection.' }, 500);
    }
  }

  try {
    const res = await env.DB.prepare(
      `SELECT * FROM saas_gmb_connections WHERE tenant_id = ? ORDER BY connected_at DESC`
    )
      .bind(auth.user.id)
      .all<Record<string, any>>();
    return jsonResponse({ connections: (res.results || []).map(mapGmbRow) }, 200);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ connections: [] }, 200);
    }
    return jsonResponse({ error: 'Unable to load GMB connections.' }, 500);
  }
}

function mapGmbRow(row: Record<string, any>): Record<string, unknown> {
  let locations: Array<{ name: string; address: string; placeId: string }> = [];
  try {
    locations = JSON.parse(row.locations_json || '[]');
  } catch {
    locations = [];
  }
  return {
    id: row.id,
    tenantId: row.tenant_id,
    ownerUserId: row.owner_user_id,
    businessName: row.business_name,
    googlePlaceId: row.google_place_id,
    googleBusinessAccountId: row.google_business_account_id,
    locations,
    isConnected: Boolean(row.is_connected),
    aiReplyEnabled: Boolean(row.ai_reply_enabled),
    ownerApprovalRequired: Boolean(row.owner_approval_required),
    connectedAt: row.connected_at,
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
  const rl = await checkRateLimit(env, `gmb_connect:${auth.user.id}:${clientIp || 'unknown'}`, 5, 3600);
  if (!rl.allowed) {
    return rateLimitResponse(rl, 'Too many GMB connection requests. Please try again later.');
  }

  let body: {
    businessName?: string;
    googlePlaceId?: string;
    googleBusinessAccountId?: string;
    accessToken?: string;
    refreshToken?: string;
    tokenExpiresAt?: string;
    locations?: Array<{ name: string; address: string; placeId: string }>;
    aiReplyEnabled?: boolean;
    ownerApprovalRequired?: boolean;
  };
  try {
    const parsed = await parseJsonBody<{
      businessName?: string;
      googlePlaceId?: string;
      googleBusinessAccountId?: string;
      accessToken?: string;
      refreshToken?: string;
      tokenExpiresAt?: string;
      locations?: Array<{ name: string; address: string; placeId: string }>;
      aiReplyEnabled?: boolean;
      ownerApprovalRequired?: boolean;
    }>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);

  if (!body.businessName || !body.businessName.trim()) {
    return jsonResponse({ error: 'Business name is required.' }, 400);
  }

  const connectionId = `gmb_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  try {
    await env.DB.prepare(
      `INSERT INTO saas_gmb_connections (
        id, tenant_id, owner_user_id, business_name, google_place_id,
        google_business_account_id, access_token, refresh_token,
        token_expires_at, locations_json, is_connected, ai_reply_enabled,
        owner_approval_required, connected_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, datetime('now'), datetime('now'))`
    )
      .bind(
        connectionId,
        auth.user.id || 0,
        auth.user.id,
        sanitizeText(body.businessName || '', 200),
        sanitizeText(body.googlePlaceId || '', 200),
        sanitizeText(body.googleBusinessAccountId || '', 200),
        sanitizeText(body.accessToken || '', 2000),
        sanitizeText(body.refreshToken || '', 2000),
        sanitizeText(body.tokenExpiresAt || '', 100),
        JSON.stringify(body.locations || []),
        Boolean(body.aiReplyEnabled) ? 1 : 0,
        Boolean(body.ownerApprovalRequired) ? 1 : 0
      )
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'GMB storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to create GMB connection.' }, 500);
  }

  return jsonResponse({
    connectionId,
    message: 'GMB connection recorded. Never store raw tokens long-term; rotate via OAuth.',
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

  const id = new URL(request.url).pathname.split('/').pop();
  if (!id) return jsonResponse({ error: 'Connection ID is required.' }, 400);

  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM saas_gmb_connections WHERE id = ? AND tenant_id = ? LIMIT 1`
    )
      .bind(id, auth.user.id)
      .first<{ id: string }>();
    if (!existing) return jsonResponse({ error: 'GMB connection not found.' }, 404);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'GMB storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to verify GMB connection ownership.' }, 500);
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

  if (typeof body.businessName === 'string') setField('business_name', sanitizeText(body.businessName, 200));
  if (typeof body.aiReplyEnabled === 'boolean') setField('ai_reply_enabled', body.aiReplyEnabled ? 1 : 0);
  if (typeof body.ownerApprovalRequired === 'boolean') setField('owner_approval_required', body.ownerApprovalRequired ? 1 : 0);
  if (typeof body.locations === 'object') setField('locations_json', JSON.stringify(body.locations));

  if (updates.length === 0) return jsonResponse({ error: 'No fields to update.' }, 400);

  updates.push('updated_at = datetime(\'now\')');
  values.push(id, auth.user.id);

  try {
    await env.DB.prepare(
      `UPDATE saas_gmb_connections SET ${updates.join(', ')} WHERE id = ? AND tenant_id = ?`
    )
      .bind(...values)
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'GMB storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to update GMB connection.' }, 500);
  }

  return jsonResponse({ connectionId: id, message: 'GMB connection updated successfully.' }, 200);
}

// ---------- Google Reviews ----------

async function handleGoogleReviews(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const limit = Math.min(Number(url.searchParams.get('limit') || '50'), 200);
    const offset = Math.max(Number(url.searchParams.get('offset') || '0'), 0);
    try {
      const res = await env.DB.prepare(
        `SELECT * FROM saas_google_reviews WHERE tenant_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`
      )
        .bind(auth.user.id, limit, offset)
        .all<Record<string, any>>();
      return jsonResponse({
        reviews: (res.results || []).map(mapReviewRow),
        count: res.results?.length || 0,
      }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ reviews: [], count: 0 }, 200);
      }
      return jsonResponse({ error: 'Unable to load Google reviews.' }, 500);
    }
  }

  if (request.method === 'PATCH') {
    const id = new URL(request.url).pathname.split('/').pop();
    if (!id) return jsonResponse({ error: 'Review ID is required.' }, 400);

    let body: { ownerReply?: string; aiReplyApproved?: boolean; isPublished?: boolean };
    try {
    const parsed = await parseJsonBody<{ ownerReply?: string; aiReplyApproved?: boolean; isPublished?: boolean }>(request);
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

    if (typeof body.ownerReply === 'string') setField('owner_reply', sanitizeText(body.ownerReply, 1000));
    if (typeof body.aiReplyApproved === 'boolean') setField('ai_reply_approved', body.aiReplyApproved ? 1 : 0);
    if (typeof body.isPublished === 'boolean') setField('is_published', body.isPublished ? 1 : 0);

    if (updates.length === 0) return jsonResponse({ error: 'No fields to update.' }, 400);

    if (body.aiReplyApproved === true || body.ownerReply) {
      updates.push('owner_replied_at = datetime(\'now\')');
    }
    updates.push('updated_at = datetime(\'now\')');
    values.push(id, auth.user.id);

    try {
      const res = await env.DB.prepare(
        `UPDATE saas_google_reviews SET ${updates.join(', ')} WHERE id = ? AND tenant_id = ?`
      )
        .bind(...values)
        .run();
      if ((res?.meta?.changes || 0) === 0) {
        return jsonResponse({ error: 'Review not found.' }, 404);
      }
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'Review storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to update review.' }, 500);
    }

    return jsonResponse({ reviewId: id, message: 'Review updated successfully.' }, 200);
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}

function mapReviewRow(row: Record<string, any>): Record<string, unknown> {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    gmbConnectionId: row.gmb_connection_id,
    googleReviewId: row.google_review_id,
    reviewerName: row.reviewer_name,
    reviewerPhotoUrl: row.reviewer_photo_url,
    rating: Number(row.rating) || 0,
    reviewText: row.review_text,
    reviewUrl: row.review_url,
    reviewTime: row.review_time,
    ownerReply: row.owner_reply,
    ownerRepliedAt: row.owner_replied_at,
    aiSuggestedReply: row.ai_suggested_reply,
    aiReplyApproved: Boolean(row.ai_reply_approved),
    isPublished: Boolean(row.is_published),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
