// ============================================================================
// GET /api/customer/cinebharat-draft/load — Load pre-purchase CineBharat draft
// Authenticated, owner-scoped. Returns the customer's own draft only.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  json,
  sanitizeText,
  writeAuditLog,
} from '../_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const userId = auth.user.id;
  const templateId = sanitizeText(context.params?.templateId as string || 'cinebharat-premium', 40);

  try {
    const row = await env.DB.prepare(
      `SELECT draft_json, draft_name, created_at, updated_at, expires_at
       FROM cinebharat_drafts
       WHERE owner_id = ? AND template_id = ?
       LIMIT 1`
    )
      .bind(userId, templateId)
      .first<{
        draft_json: string;
        draft_name: string;
        created_at: string;
        updated_at: string;
        expires_at: string;
      }>();

    if (!row) {
      return json({ ok: true, draft: null, message: 'No saved draft found.' });
    }

    let draft: Record<string, unknown> | null = null;
    try {
      draft = JSON.parse(row.draft_json) as Record<string, unknown>;
      if (!draft || typeof draft !== 'object' || Array.isArray(draft)) draft = null;
    } catch {
      draft = null;
    }

    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_draft_load',
      targetType: 'cinebharat_draft',
      targetId: templateId,
      details: { found: Boolean(draft) },
    });

    return json({
      ok: true,
      draft,
      draftName: row.draft_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      expiresAt: row.expires_at,
    });
  } catch (err) {
    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_draft_load_failed',
      targetType: 'cinebharat_draft',
      targetId: templateId,
      details: { error: err instanceof Error ? err.message : 'unknown' },
    });
    return errorJson('Draft load failed. Check local browser storage.', 500);
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204 });
}
