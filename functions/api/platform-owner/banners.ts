// ============================================================================
// GET/PATCH/POST/DELETE /api/platform-owner/banners — OWNER-ONLY PROMOTIONAL BANNERS
// Owner can create, edit, schedule, activate, deactivate and reorder banners.
// Expired offers automatically stop appearing. No fake countdowns or discounts.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';

interface PromoBannerRow {
  id: number;
  title: string;
  subtitle?: string | null;
  image_url: string;
  cta_label: string;
  cta_href: string;
  start_date?: string | null;
  end_date?: string | null;
  active: number | boolean;
  display_order: number;
  created_at?: string;
  updated_at?: string;
}

interface BannerCreateBody {
  title?: unknown;
  subtitle?: unknown;
  image_url?: unknown;
  cta_label?: unknown;
  cta_href?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  active?: unknown;
  display_order?: unknown;
}

interface BannerPatchBody {
  id?: unknown;
  title?: unknown;
  subtitle?: unknown;
  image_url?: unknown;
  cta_label?: unknown;
  cta_href?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  active?: unknown;
  display_order?: unknown;
}

function isFutureOrValidDate(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string') return false;
  const d = new Date(value);
  return !isNaN(d.getTime()) && d.toISOString() === value;
}

function isValidUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:' || u.pathname.startsWith('/');
  } catch {
    return false;
  }
}

function isBannerActive(row: PromoBannerRow): boolean {
  if (!row.active) return false;
  const now = new Date();
  if (row.start_date && new Date(row.start_date) > now) return false;
  if (row.end_date && new Date(row.end_date) < now) return false;
  return true;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  if (!context.env.DB) return jsonResponse({ banners: [] });

  try {
    const res = await context.env.DB.prepare(
      `SELECT id, title, subtitle, image_url, cta_label, cta_href,
              start_date, end_date, active, display_order, created_at, updated_at
       FROM platform_promotional_banners
       ORDER BY display_order ASC, created_at DESC`
    ).all<PromoBannerRow>();

    const banners = (res.results || []).map((r) => ({
      id: r.id,
      title: r.title,
      subtitle: r.subtitle || undefined,
      imageUrl: r.image_url,
      ctaLabel: r.cta_label,
      ctaHref: r.cta_href,
      startDate: r.start_date || undefined,
      endDate: r.end_date || undefined,
      active: Boolean(r.active),
      displayOrder: r.display_order,
    }));

    return jsonResponse({
      banners,
      activeBanners: banners.filter((b) => {
        if (!b.active) return false;
        const now = new Date();
        if (b.startDate && new Date(b.startDate) > now) return false;
        if (b.endDate && new Date(b.endDate) < now) return false;
        return true;
      }),
    });
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ banners: [], activeBanners: [] });
    return errorJson('Unable to load promotional banners.', 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  if (!context.env.DB) return jsonResponse({ error: 'Database not available.' }, 503);

  let body: BannerCreateBody;
  try {
    const parsed = await parseJsonBody(context.request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as BannerCreateBody;
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const title = sanitizeText(body.title, 120);
  const subtitle = sanitizeText(body.subtitle, 300) || null;
  const imageUrl = String(body.image_url || '').trim();
  const ctaLabel = sanitizeText(body.cta_label, 60) || 'Learn More';
  const ctaHref = String(body.cta_href || '/').trim();
  const startDate = body.start_date ? String(body.start_date) : null;
  const endDate = body.end_date ? String(body.end_date) : null;
  const active = body.active !== false;
  const displayOrder = Number.isFinite(Number(body.display_order)) ? Number(body.display_order) : 0;

  if (!title) return errorJson('Title is required.', 400);
  if (!imageUrl) return errorJson('Banner image is required.', 400);
  if (!isValidUrl(imageUrl)) return errorJson('Banner image must be a valid URL.', 400);
  if (!isValidUrl(ctaHref)) return errorJson('CTA destination must be a valid URL.', 400);
  if (startDate && !isFutureOrValidDate(startDate)) return errorJson('Invalid start date.', 400);
  if (endDate && !isFutureOrValidDate(endDate)) return errorJson('Invalid end date.', 400);

  try {
    const res = await context.env.DB.prepare(
      `INSERT INTO platform_promotional_banners
        (title, subtitle, image_url, cta_label, cta_href, start_date, end_date, active, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id, title, subtitle, image_url, cta_label, cta_href,
                 start_date, end_date, active, display_order, created_at, updated_at`
    )
      .bind(title, subtitle, imageUrl, ctaLabel, ctaHref, startDate, endDate, active ? 1 : 0, displayOrder)
      .first<PromoBannerRow>();

    if (!res) return errorJson('Failed to create banner.', 500);

    await writeAuditLog(context.env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'banner_created',
      targetType: 'platform_promotional_banner',
      targetId: String(res.id),
      details: { title },
    });

    return jsonResponse({
      banner: {
        id: res.id,
        title: res.title,
        subtitle: res.subtitle || undefined,
        imageUrl: res.image_url,
        ctaLabel: res.cta_label,
        ctaHref: res.cta_href,
        startDate: res.start_date || undefined,
        endDate: res.end_date || undefined,
        active: Boolean(res.active),
        displayOrder: res.display_order,
      },
    });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Banner table not initialized. Run migration first.', 503);
    return errorJson('Failed to create banner.', 500);
  }
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  if (!context.env.DB) return jsonResponse({ error: 'Database not available.' }, 503);

  let body: BannerPatchBody;
  try {
    const parsed = await parseJsonBody(context.request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as BannerPatchBody;
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const id = Number(body.id);
  if (!Number.isFinite(id) || id <= 0) return errorJson('Valid banner ID is required.', 400);

  const updates: string[] = [];
  const values: unknown[] = [];

  if (body.title !== undefined) {
    const t = sanitizeText(body.title, 120);
    if (!t) return errorJson('Title cannot be empty.', 400);
    updates.push('title = ?');
    values.push(t);
  }
  if (body.subtitle !== undefined) {
    updates.push('subtitle = ?');
    values.push(sanitizeText(body.subtitle, 300) || null);
  }
  if (body.image_url !== undefined) {
    const iu = String(body.image_url).trim();
    if (!iu) return errorJson('Banner image cannot be empty.', 400);
    if (!isValidUrl(iu)) return errorJson('Banner image must be a valid URL.', 400);
    updates.push('image_url = ?');
    values.push(iu);
  }
  if (body.cta_label !== undefined) {
    updates.push('cta_label = ?');
    values.push(sanitizeText(body.cta_label, 60) || 'Learn More');
  }
  if (body.cta_href !== undefined) {
    const ch = String(body.cta_href).trim();
    if (!isValidUrl(ch)) return errorJson('CTA destination must be a valid URL.', 400);
    updates.push('cta_href = ?');
    values.push(ch);
  }
  if (body.start_date !== undefined) {
    const sd = body.start_date ? String(body.start_date) : null;
    if (sd && !isFutureOrValidDate(sd)) return errorJson('Invalid start date.', 400);
    updates.push('start_date = ?');
    values.push(sd);
  }
  if (body.end_date !== undefined) {
    const ed = body.end_date ? String(body.end_date) : null;
    if (ed && !isFutureOrValidDate(ed)) return errorJson('Invalid end date.', 400);
    updates.push('end_date = ?');
    values.push(ed);
  }
  if (body.active !== undefined) {
    updates.push('active = ?');
    values.push(body.active ? 1 : 0);
  }
  if (body.display_order !== undefined) {
    updates.push('display_order = ?');
    values.push(Number(body.display_order) || 0);
  }

  if (updates.length === 0) return errorJson('No fields to update.', 400);

  updates.push('updated_at = CURRENT_TIMESTAMP');
  values.push(id);

  try {
    const res = await context.env.DB.prepare(
      `UPDATE platform_promotional_banners
       SET ${updates.join(', ')}
       WHERE id = ?
       RETURNING id, title, subtitle, image_url, cta_label, cta_href,
                 start_date, end_date, active, display_order, created_at, updated_at`
    )
      .bind(...values)
      .first<PromoBannerRow>();

    if (!res) return errorJson('Banner not found.', 404);

    await writeAuditLog(context.env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'banner_updated',
      targetType: 'platform_promotional_banner',
      targetId: String(res.id),
    });

    return jsonResponse({
      banner: {
        id: res.id,
        title: res.title,
        subtitle: res.subtitle || undefined,
        imageUrl: res.image_url,
        ctaLabel: res.cta_label,
        ctaHref: res.cta_href,
        startDate: res.start_date || undefined,
        endDate: res.end_date || undefined,
        active: Boolean(res.active),
        displayOrder: res.display_order,
      },
    });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Banner table not initialized.', 503);
    return errorJson('Failed to update banner.', 500);
  }
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  if (!context.env.DB) return jsonResponse({ error: 'Database not available.' }, 503);

  const url = new URL(context.request.url);
  const id = Number(url.searchParams.get('id'));
  if (!Number.isFinite(id) || id <= 0) return errorJson('Valid banner ID is required.', 400);

  try {
    const res = await context.env.DB.prepare(
      `DELETE FROM platform_promotional_banners WHERE id = ? RETURNING id, title`
    )
      .bind(id)
      .first<{ id: number; title: string }>();

    if (!res) return errorJson('Banner not found.', 404);

    await writeAuditLog(context.env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'banner_deleted',
      targetType: 'platform_promotional_banner',
      targetId: String(res.id),
      details: { title: res.title },
    });

    return jsonResponse({ ok: true, deletedId: id });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Banner table not initialized.', 503);
    return errorJson('Failed to delete banner.', 500);
  }
}
