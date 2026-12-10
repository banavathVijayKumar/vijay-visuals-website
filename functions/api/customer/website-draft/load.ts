// ============================================================================
// GET /api/customer/website-draft/load — Load saved template draft (read-only)
// Authenticated, owner-scoped. Unauthenticated requests fail closed with 401.
// Never exposes draft data across users or weakens authorization.
// ============================================================================

import { requireUser } from '../../_auth';
import { PagesContext, errorJson, handleOptions, json, sanitizeText } from '../../_shared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const reqUrl = new URL(request.url);
  const templateId = sanitizeText(reqUrl.searchParams.get('templateId') || '', 64);
  if (!templateId) {
    return json({ ok: true, draft: null, message: 'No saved draft found.' });
  }

  try {
    const row = await env.DB.prepare(
      `SELECT draft_json, draft_name, created_at, updated_at, expires_at
       FROM cinebharat_drafts
       WHERE owner_id = ? AND template_id = ?
       LIMIT 1`
    )
      .bind(auth.user.id, templateId)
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
      const parsed = JSON.parse(row.draft_json) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        draft = parsed;
      }
    } catch {
      draft = null;
    }

    return json({
      ok: true,
      draft,
      draftName: row.draft_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      expiresAt: row.expires_at,
    });
  } catch {
    return json({ ok: true, draft: null, message: 'No saved draft found.' });
  }
}
