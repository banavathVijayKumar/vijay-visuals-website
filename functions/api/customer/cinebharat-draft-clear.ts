// ============================================================================
// DELETE /api/customer/cinebharat-draft/clear — Clear pre-purchase CineBharat draft
// Called after successful purchase so the draft doesn't linger.
// Authenticated, owner-scoped.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  json,
  sanitizeText,
  writeAuditLog,
} from '../_shared';

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const userId = auth.user.id;
  const templateId = sanitizeText(context.params?.templateId as string || 'cinebharat-premium', 40);

  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM cinebharat_drafts WHERE owner_id = ? AND template_id = ? LIMIT 1`
    )
      .bind(userId, templateId)
      .first<{ id: number }>();

    if (!existing) {
      return json({ ok: true, message: 'No draft to clear.' });
    }

    await env.DB.prepare(`DELETE FROM cinebharat_drafts WHERE id = ?`)
      .bind(existing.id)
      .run();

    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_draft_clear',
      targetType: 'cinebharat_draft',
      targetId: templateId,
      details: { cleared: true },
    });

    return json({ ok: true, cleared: true });
  } catch (err) {
    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_draft_clear_failed',
      targetType: 'cinebharat_draft',
      targetId: templateId,
      details: { error: err instanceof Error ? err.message : 'unknown' },
    });
    return errorJson('Draft clear failed.', 500);
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204 });
}
