// ============================================================================
// GET/PATCH/POST/DELETE /api/platform-owner/banners — OWNER-ONLY PROMOTIONAL BANNERS
// Banner Studio: full draft/publish workflow, version history, media library.
// Owner can create, edit, schedule, activate, deactivate, reorder banners.
// Drafts never leak to the public website until explicitly published.
// Expired offers automatically stop appearing. No fake countdowns or discounts.
// ============================================================================

import { requireOwner, AuthenticatedUser } from '../_auth';
import {
  CloudflareEnv,
  D1Database,
  errorJson,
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
  video_url?: string | null;
  cta_label: string;
  cta_href: string;
  start_date?: string | null;
  end_date?: string | null;
  active: number | boolean;
  display_order: number;
  layout?: string;
  text_alignment?: string;
  font_size?: string;
  text_color?: string;
  background_color?: string;
  overlay_opacity?: number;
  button_text_color?: string;
  button_bg_color?: string;
  focal_x?: number;
  focal_y?: number;
  crop_mode?: string;
  slide_duration?: number;
  transition_style?: string;
  is_draft: number | boolean;
  published_at?: string | null;
  version_number: number;
  created_at?: string;
  updated_at?: string;
}

interface BannerCreateBody {
  title?: unknown;
  subtitle?: unknown;
  image_url?: unknown;
  video_url?: unknown;
  cta_label?: unknown;
  cta_href?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  active?: unknown;
  display_order?: unknown;
  layout?: unknown;
  text_alignment?: unknown;
  font_size?: unknown;
  text_color?: unknown;
  background_color?: unknown;
  overlay_opacity?: unknown;
  button_text_color?: unknown;
  button_bg_color?: unknown;
  focal_x?: unknown;
  focal_y?: unknown;
  crop_mode?: unknown;
  slide_duration?: unknown;
  transition_style?: unknown;
}

interface BannerPatchBody {
  id?: unknown;
  title?: unknown;
  subtitle?: unknown;
  image_url?: unknown;
  video_url?: unknown;
  cta_label?: unknown;
  cta_href?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  active?: unknown;
  display_order?: unknown;
  layout?: unknown;
  text_alignment?: unknown;
  font_size?: unknown;
  text_color?: unknown;
  background_color?: unknown;
  overlay_opacity?: unknown;
  button_text_color?: unknown;
  button_bg_color?: unknown;
  focal_x?: unknown;
  focal_y?: unknown;
  crop_mode?: unknown;
  slide_duration?: unknown;
  transition_style?: unknown;
}

interface PublishBody {
  id?: unknown;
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

function isBannerActive(row: { active: number | boolean; start_date?: string | null; end_date?: string | null }): boolean {
  if (!row.active) return false;
  const now = new Date();
  if (row.start_date && new Date(row.start_date) > now) return false;
  if (row.end_date && new Date(row.end_date) < now) return false;
  return true;
}

function mapBannerRow(r: PromoBannerRow) {
  return {
    id: r.id,
    title: r.title,
    subtitle: r.subtitle || undefined,
    imageUrl: r.image_url,
    videoUrl: r.video_url || undefined,
    ctaLabel: r.cta_label,
    ctaHref: r.cta_href,
    startDate: r.start_date || undefined,
    endDate: r.end_date || undefined,
    active: Boolean(r.active),
    displayOrder: r.display_order,
    layout: r.layout || 'hero',
    textAlignment: r.text_alignment || 'center',
    fontSize: r.font_size || 'lg',
    textColor: r.text_color || '#FFFFFF',
    backgroundColor: r.background_color || '#05050A',
    overlayOpacity: r.overlay_opacity ?? 0.5,
    buttonTextColor: r.button_text_color || '#08080A',
    buttonBgColor: r.button_bg_color || '#D4AF37',
    focalX: r.focal_x ?? 50,
    focalY: r.focal_y ?? 50,
    cropMode: r.crop_mode || 'cover',
    slideDuration: r.slide_duration ?? 5000,
    transitionStyle: r.transition_style || 'slide',
    isDraft: Boolean(r.is_draft),
    publishedAt: r.published_at || undefined,
    versionNumber: r.version_number,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ---------------------------------------------------------------------------
// GET — list all banners (owner), includes drafts
// ---------------------------------------------------------------------------
export async function onRequestGet(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  if (!db) return jsonResponse({ banners: [], draftBanners: [], publishedBanners: [], activeBanners: [] });

  try {
    const res = await db.prepare(
      `SELECT id, title, subtitle, image_url, video_url, cta_label, cta_href,
              start_date, end_date, active, display_order, layout, text_alignment,
              font_size, text_color, background_color, overlay_opacity,
              button_text_color, button_bg_color, focal_x, focal_y, crop_mode,
              slide_duration, transition_style, is_draft, published_at,
              version_number, created_at, updated_at
       FROM platform_promotional_banners
       ORDER BY display_order ASC, created_at DESC`
    ).all<PromoBannerRow>();

    const rows = (res.results || []) as PromoBannerRow[];
    const banners = rows.map(mapBannerRow);

    return jsonResponse({
      banners,
      draftBanners: banners.filter((b) => b.isDraft),
      publishedBanners: banners.filter((b) => !b.isDraft),
      activeBanners: banners.filter((b) => isBannerActive(b) && !b.isDraft),
    });
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ banners: [], draftBanners: [], publishedBanners: [], activeBanners: [] });
    return errorJson('Unable to load promotional banners.', 500);
  }
}

// ---------------------------------------------------------------------------
// POST — create banner OR publish/unpublish (based on URL path)
// ---------------------------------------------------------------------------
export async function onRequestPost(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  if (!db) return jsonResponse({ error: 'Database not available.' }, 503);

  const url = new URL(context.request.url);
  const pathname = url.pathname;

  if (pathname.endsWith('/publish')) {
    return handlePublish(db, context.request, context.env, auth.user);
  }
  if (pathname.endsWith('/unpublish')) {
    return handleUnpublish(db, context.request, context.env, auth.user);
  }

  return handleCreate(db, context.request, context.env, auth.user);
}

async function handleCreate(db: D1Database, request: Request, env: CloudflareEnv, user: AuthenticatedUser): Promise<Response> {
  let body: BannerCreateBody;
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as BannerCreateBody;
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const title = sanitizeText(body.title, 120);
  const subtitle = sanitizeText(body.subtitle, 300) || null;
  const imageUrl = String(body.image_url || '').trim();
  const videoUrl = body.video_url ? String(body.video_url).trim() || null : null;
  const ctaLabel = sanitizeText(body.cta_label, 60) || 'Learn More';
  const ctaHref = String(body.cta_href || '/').trim();
  const startDate = body.start_date ? String(body.start_date) : null;
  const endDate = body.end_date ? String(body.end_date) : null;
  const active = body.active !== false;
  const displayOrder = Number.isFinite(Number(body.display_order)) ? Number(body.display_order) : 0;
  const layout = sanitizeText(body.layout, 30) || 'hero';
  const textAlignment = sanitizeText(body.text_alignment, 20) || 'center';
  const fontSize = sanitizeText(body.font_size, 10) || 'lg';
  const textColor = sanitizeText(body.text_color, 20) || '#FFFFFF';
  const backgroundColor = sanitizeText(body.background_color, 20) || '#05050A';
  const overlayOpacity = Number.isFinite(Number(body.overlay_opacity)) ? Number(body.overlay_opacity) : 0.5;
  const buttonTextColor = sanitizeText(body.button_text_color, 20) || '#08080A';
  const buttonBgColor = sanitizeText(body.button_bg_color, 20) || '#D4AF37';
  const focalX = Number.isFinite(Number(body.focal_x)) ? Number(body.focal_x) : 50;
  const focalY = Number.isFinite(Number(body.focal_y)) ? Number(body.focal_y) : 50;
  const cropMode = sanitizeText(body.crop_mode, 20) || 'cover';
  const slideDuration = Number.isFinite(Number(body.slide_duration)) ? Number(body.slide_duration) : 5000;
  const transitionStyle = sanitizeText(body.transition_style, 20) || 'slide';

  if (!title) return errorJson('Title is required.', 400);
  if (!imageUrl) return errorJson('Banner image is required.', 400);
  if (!isValidUrl(imageUrl)) return errorJson('Banner image must be a valid URL.', 400);
  if (videoUrl && !isValidUrl(videoUrl)) return errorJson('Banner video must be a valid URL.', 400);
  if (!isValidUrl(ctaHref)) return errorJson('CTA destination must be a valid URL.', 400);
  if (startDate && !isFutureOrValidDate(startDate)) return errorJson('Invalid start date.', 400);
  if (endDate && !isFutureOrValidDate(endDate)) return errorJson('Invalid end date.', 400);

  try {
    const res = await db.prepare(
      `INSERT INTO platform_promotional_banners
        (title, subtitle, image_url, video_url, cta_label, cta_href, start_date, end_date,
         active, display_order, layout, text_alignment, font_size, text_color,
         background_color, overlay_opacity, button_text_color, button_bg_color,
         focal_x, focal_y, crop_mode, slide_duration, transition_style, is_draft,
         published_at, version_number)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, 1)
       RETURNING id, title, subtitle, image_url, video_url, cta_label, cta_href,
                 start_date, end_date, active, display_order, layout, text_alignment,
                 font_size, text_color, background_color, overlay_opacity,
                 button_text_color, button_bg_color, focal_x, focal_y, crop_mode,
                 slide_duration, transition_style, is_draft, published_at,
                 version_number, created_at, updated_at`
    )
      .bind(
        title, subtitle, imageUrl, videoUrl, ctaLabel, ctaHref, startDate, endDate,
        active ? 1 : 0, displayOrder, layout, textAlignment, fontSize, textColor,
        backgroundColor, overlayOpacity, buttonTextColor, buttonBgColor,
        focalX, focalY, cropMode, slideDuration, transitionStyle
      )
      .first<PromoBannerRow>();

    if (!res) return errorJson('Failed to create banner.', 500);

    await writeAuditLog(env, {
      actorId: user.id,
      actorRole: user.platformRole,
      action: 'banner_created',
      targetType: 'platform_promotional_banner',
      targetId: String(res.id),
      details: { title, isDraft: true },
    });

    return jsonResponse({ banner: mapBannerRow(res) });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Banner table not initialized. Run migration first.', 503);
    return errorJson('Failed to create banner.', 500);
  }
}

async function handlePublish(db: D1Database, request: Request, env: CloudflareEnv, user: AuthenticatedUser): Promise<Response> {
  let body: PublishBody;
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as PublishBody;
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const id = Number(body.id);
  if (!Number.isFinite(id) || id <= 0) return errorJson('Valid banner ID is required.', 400);

  const current = await db.prepare(
    `SELECT * FROM platform_promotional_banners WHERE id = ?`
  ).first<PromoBannerRow>();

  if (!current) return errorJson('Banner not found.', 404);
  if (!current.is_draft) return errorJson('Banner is already published.', 400);

  const now = new Date().toISOString();

  const versionRes = await db.prepare(
    `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM platform_banner_versions WHERE banner_id = ?`
  )
    .bind(id)
    .first<{ next_version: number }>();
  const nextVersion = Number(versionRes?.next_version || 1);

  try {
    await db.batch!([
      db.prepare(
        `INSERT INTO platform_banner_versions
          (banner_id, version_number, title, subtitle, image_url, video_url,
           cta_label, cta_href, start_date, end_date, active, display_order,
           layout, text_alignment, font_size, text_color, background_color,
           overlay_opacity, button_text_color, button_bg_color, focal_x, focal_y,
           crop_mode, slide_duration, transition_style, created_by, created_at,
           published_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                 ?, ?, ?, ?, ?, ?, ?, 'published')`
      )
        .bind(
          id, nextVersion, current.title, current.subtitle, current.image_url,
          current.video_url, current.cta_label, current.cta_href,
          current.start_date, current.end_date, current.active,
          current.display_order, current.layout, current.text_alignment,
          current.font_size, current.text_color, current.background_color,
          current.overlay_opacity, current.button_text_color, current.button_bg_color,
          current.focal_x, current.focal_y, current.crop_mode,
          current.slide_duration, current.transition_style,
          user.id, now, now
        ),
      db.prepare(
        `UPDATE platform_promotional_banners
         SET is_draft = 0, published_at = ?, version_number = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).bind(now, nextVersion, id),
    ]);
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Banner tables not initialized.', 503);
    return errorJson('Failed to publish banner.', 500);
  }

  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.platformRole,
    action: 'banner_published',
    targetType: 'platform_promotional_banner',
    targetId: String(id),
    details: { version: nextVersion, title: current.title },
  });

  const updated = await db.prepare(
    `SELECT * FROM platform_promotional_banners WHERE id = ?`
  ).first<PromoBannerRow>();

  return jsonResponse({
    banner: mapBannerRow(updated!),
    version: nextVersion,
    publishedAt: now,
  });
}

async function handleUnpublish(db: D1Database, request: Request, env: CloudflareEnv, user: AuthenticatedUser): Promise<Response> {
  let body: PublishBody;
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as PublishBody;
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const id = Number(body.id);
  if (!Number.isFinite(id) || id <= 0) return errorJson('Valid banner ID is required.', 400);

  try {
    const res = await db.prepare(
      `UPDATE platform_promotional_banners
       SET is_draft = 1, published_at = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
       RETURNING id, title`
    )
      .bind(id)
      .first<{ id: number; title: string }>();

    if (!res) return errorJson('Banner not found.', 404);

    await writeAuditLog(env, {
      actorId: user.id,
      actorRole: user.platformRole,
      action: 'banner_unpublished',
      targetType: 'platform_promotional_banner',
      targetId: String(id),
      details: { title: res.title },
    });

    return jsonResponse({ ok: true, bannerId: id });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Banner table not initialized.', 503);
    return errorJson('Failed to unpublish banner.', 500);
  }
}

// ---------------------------------------------------------------------------
// PATCH — update a banner (stays draft; does not publish)
// ---------------------------------------------------------------------------
export async function onRequestPatch(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  const env = context.env;
  if (!db) return jsonResponse({ error: 'Database not available.' }, 503);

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

  const setField = (col: string, val: unknown) => {
    updates.push(`${col} = ?`);
    values.push(val);
  };

  if (body.title !== undefined) {
    const t = sanitizeText(body.title, 120);
    if (!t) return errorJson('Title cannot be empty.', 400);
    setField('title', t);
  }
  if (body.subtitle !== undefined) setField('subtitle', sanitizeText(body.subtitle, 300) || null);
  if (body.image_url !== undefined) {
    const iu = String(body.image_url).trim();
    if (!iu) return errorJson('Banner image cannot be empty.', 400);
    if (!isValidUrl(iu)) return errorJson('Banner image must be a valid URL.', 400);
    setField('image_url', iu);
  }
  if (body.video_url !== undefined) {
    const vu = body.video_url ? String(body.video_url).trim() || null : null;
    if (vu && !isValidUrl(vu)) return errorJson('Banner video must be a valid URL.', 400);
    setField('video_url', vu);
  }
  if (body.cta_label !== undefined) setField('cta_label', sanitizeText(body.cta_label, 60) || 'Learn More');
  if (body.cta_href !== undefined) {
    const ch = String(body.cta_href).trim();
    if (!isValidUrl(ch)) return errorJson('CTA destination must be a valid URL.', 400);
    setField('cta_href', ch);
  }
  if (body.start_date !== undefined) {
    const sd = body.start_date ? String(body.start_date) : null;
    if (sd && !isFutureOrValidDate(sd)) return errorJson('Invalid start date.', 400);
    setField('start_date', sd);
  }
  if (body.end_date !== undefined) {
    const ed = body.end_date ? String(body.end_date) : null;
    if (ed && !isFutureOrValidDate(ed)) return errorJson('Invalid end date.', 400);
    setField('end_date', ed);
  }
  if (body.active !== undefined) setField('active', body.active ? 1 : 0);
  if (body.display_order !== undefined) setField('display_order', Number(body.display_order) || 0);
  if (body.layout !== undefined) setField('layout', sanitizeText(body.layout, 30) || 'hero');
  if (body.text_alignment !== undefined) setField('text_alignment', sanitizeText(body.text_alignment, 20) || 'center');
  if (body.font_size !== undefined) setField('font_size', sanitizeText(body.font_size, 10) || 'lg');
  if (body.text_color !== undefined) setField('text_color', sanitizeText(body.text_color, 20) || '#FFFFFF');
  if (body.background_color !== undefined) setField('background_color', sanitizeText(body.background_color, 20) || '#05050A');
  if (body.overlay_opacity !== undefined) setField('overlay_opacity', Number.isFinite(Number(body.overlay_opacity)) ? Number(body.overlay_opacity) : 0.5);
  if (body.button_text_color !== undefined) setField('button_text_color', sanitizeText(body.button_text_color, 20) || '#08080A');
  if (body.button_bg_color !== undefined) setField('button_bg_color', sanitizeText(body.button_bg_color, 20) || '#D4AF37');
  if (body.focal_x !== undefined) setField('focal_x', Number.isFinite(Number(body.focal_x)) ? Number(body.focal_x) : 50);
  if (body.focal_y !== undefined) setField('focal_y', Number.isFinite(Number(body.focal_y)) ? Number(body.focal_y) : 50);
  if (body.crop_mode !== undefined) setField('crop_mode', sanitizeText(body.crop_mode, 20) || 'cover');
  if (body.slide_duration !== undefined) setField('slide_duration', Number.isFinite(Number(body.slide_duration)) ? Number(body.slide_duration) : 5000);
  if (body.transition_style !== undefined) setField('transition_style', sanitizeText(body.transition_style, 20) || 'slide');

  if (updates.length === 0) return errorJson('No fields to update.', 400);

  setField('updated_at', "CURRENT_TIMESTAMP");
  setField('is_draft', 1);
  setField('published_at', null);
  values.push(id);

  try {
    const res = await db.prepare(
      `UPDATE platform_promotional_banners
       SET ${updates.join(', ')}
       WHERE id = ?
       RETURNING id, title, subtitle, image_url, video_url, cta_label, cta_href,
                 start_date, end_date, active, display_order, layout, text_alignment,
                 font_size, text_color, background_color, overlay_opacity,
                 button_text_color, button_bg_color, focal_x, focal_y, crop_mode,
                 slide_duration, transition_style, is_draft, published_at,
                 version_number, created_at, updated_at`
    )
      .bind(...values)
      .first<PromoBannerRow>();

    if (!res) return errorJson('Banner not found.', 404);

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'banner_updated',
      targetType: 'platform_promotional_banner',
      targetId: String(res.id),
    });

    return jsonResponse({ banner: mapBannerRow(res) });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Banner table not initialized.', 503);
    return errorJson('Failed to update banner.', 500);
  }
}

// ---------------------------------------------------------------------------
// DELETE — delete a banner
// ---------------------------------------------------------------------------
export async function onRequestDelete(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  const env = context.env;
  if (!db) return jsonResponse({ error: 'Database not available.' }, 503);

  const url = new URL(context.request.url);
  const id = Number(url.searchParams.get('id'));
  if (!Number.isFinite(id) || id <= 0) return errorJson('Valid banner ID is required.', 400);

  try {
    const res = await db.prepare(
      `DELETE FROM platform_promotional_banners WHERE id = ? RETURNING id, title`
    )
      .bind(id)
      .first<{ id: number; title: string }>();

    if (!res) return errorJson('Banner not found.', 404);

    await writeAuditLog(env, {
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
