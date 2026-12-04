// ============================================================================
// GET /api/platform-owner/special-customers/:id/history — Grant History
// Returns audit history for a specific special customer grant.
// Owner-only access via requireOwner().
// ============================================================================

import { requireOwner } from '../../../_auth';
import {
  PagesContext,
  handleOptions,
  jsonResponse,
  errorJson,
} from '../../../_shared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(
  context: PagesContext<{ id: string }>
): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const grantId = Number(params.id);
  if (!Number.isInteger(grantId) || grantId <= 0) {
    return errorJson('Invalid grant ID.', 400);
  }

  try {
    // Verify grant exists
    const grant = await env.DB.prepare(
      `SELECT id FROM special_customer_grants WHERE id = ? LIMIT 1`
    ).bind(grantId).first<{ id: number }>();

    if (!grant) {
      return errorJson('Grant not found.', 404);
    }

    // Fetch history entries in chronological order
    const result = await env.DB.prepare(
      `SELECT id, grant_id, action, previous_status, new_status,
              performed_by_owner_id, performed_by_owner_email, details_json, created_at
       FROM special_customer_grant_history
       WHERE grant_id = ?
       ORDER BY created_at ASC`
    ).bind(grantId).all<Record<string, unknown>>();

    const history = (result.results || []).map((row: Record<string, unknown>) => ({
      id: Number(row.id),
      grantId: Number(row.grant_id),
      action: String(row.action) as 'granted' | 'renewed' | 'extended' | 'revoked' | 'expired',
      previousStatus: row.previous_status ? String(row.previous_status) : null,
      newStatus: String(row.new_status),
      performedByOwnerId: String(row.performed_by_owner_id),
      performedByOwnerEmail: String(row.performed_by_owner_email),
      detailsJson: String(row.details_json || '{}'),
      createdAt: String(row.created_at),
    }));

    return jsonResponse({ ok: true, history });
  } catch (err) {
    console.error('Failed to load grant history:', err);
    return errorJson('Unable to load grant history.', 500);
  }
}