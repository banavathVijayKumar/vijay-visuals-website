// ============================================================================
// POST /api/customer/cinebharat-draft/save — Save pre-purchase CineBharat draft
// Authenticated, owner-scoped. Draft persists server-side across
// browser/device changes. Never stores price, GST, payment status, owner ID
// from browser, or entitlement data.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  json,
  sanitizeText,
  writeAuditLog,
} from '../_shared';

interface CineBharatDraft {
  businessName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  logoUrl: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
}

function validateDraft(draft: unknown): { ok: true; data: CineBharatDraft } | { ok: false; error: string } {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
    return { ok: false, error: 'Invalid draft payload.' };
  }
  const d = draft as Record<string, unknown>;
  const businessName = sanitizeText(String(d.businessName || ''), 120);
  const tagline = sanitizeText(String(d.tagline || ''), 200);
  const primaryColor = sanitizeText(String(d.primaryColor || ''), 20);
  const accentColor = sanitizeText(String(d.accentColor || ''), 20);
  const logoUrl = sanitizeText(String(d.logoUrl || ''), 500);
  const contactEmail = sanitizeText(String(d.contactEmail || ''), 200);
  const contactPhone = sanitizeText(String(d.contactPhone || ''), 50);
  const address = sanitizeText(String(d.address || ''), 300);

  // Never trust browser-supplied price/GST/owner/entitlement — none accepted here.
  return { ok: true, data: { businessName, tagline, primaryColor, accentColor, logoUrl, contactEmail, contactPhone, address } };
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const userId = auth.user.id;

  const body = await request.json().catch(() => null);
  const validation = validateDraft(body?.draft);
  if (!validation.ok) {
    return errorJson(validation.error, 400);
  }
  const draft = validation.data;

  const draftName = sanitizeText(body?.draftName || '', 120) || draft.businessName || 'CineBharat Draft';
  const templateId = sanitizeText(body?.templateId || 'cinebharat-premium', 40);

  try {
    // Upsert: one draft per (owner_id, template_id)
    const existing = await env.DB.prepare(
      `SELECT id FROM cinebharat_drafts WHERE owner_id = ? AND template_id = ? LIMIT 1`
    )
      .bind(userId, templateId)
      .first<{ id: number }>();

    if (existing) {
      await env.DB.prepare(
        `UPDATE cinebharat_drafts
         SET draft_json = ?, draft_name = ?, updated_at = datetime('now'),
             expires_at = datetime('now', '+30 days')
         WHERE id = ?`
      )
        .bind(JSON.stringify(draft), draftName, existing.id)
        .run();
    } else {
      await env.DB.prepare(
        `INSERT INTO cinebharat_drafts (owner_id, template_id, draft_json, draft_name)
         VALUES (?, ?, ?, ?)`
      )
        .bind(userId, templateId, JSON.stringify(draft), draftName)
        .run();
    }

    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_draft_save',
      targetType: 'cinebharat_draft',
      targetId: templateId,
      details: { draftName },
    });

    return json({ ok: true, draftName, updatedAt: new Date().toISOString() });
  } catch (err) {
    await writeAuditLog(env, {
      actorId: userId,
      actorRole: auth.user.platformRole,
      action: 'cinebharat_draft_save_failed',
      targetType: 'cinebharat_draft',
      targetId: templateId,
      details: { error: err instanceof Error ? err.message : 'unknown' },
    });
    return errorJson('Draft save failed. Draft remains in local browser storage.', 500);
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204 });
}
