// ============================================================================
// Banner Version History API — Owner-only
// Lists version snapshots for a banner and restores a prior version as a draft.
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

interface BannerVersionRow {
  id: number;
  banner_id: number;
  version_number: number;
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
  overlay_opacity?: number | null;
  button_text_color?: string;
  button_bg_color?: string;
  focal_x?: number | null;
  focal_y?: number | null;
  crop_mode?: string;
  slide_duration?: number | null;
  transition_style?: string;
  created_by?: string | null;
  created_at?: string | null;
  published_at?: string | null;
  status?: string;
}

type RestoredBannerRow = {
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
  overlay_opacity?: number | null;
  button_text_color?: string;
  button_bg_color?: string;
  focal_x?: number | null;
  focal_y?: number | null;
  crop_mode?: string;
  slide_duration?: number | null;
  transition_style?: string;
  is_draft: number | boolean;
  published_at?: string | null;
  version_number: number;
  created_at?: string;
  updated_at?: string;
};

function mapVersionRow(r: BannerVersionRow) {
  return {
    id: r.id,
    bannerId: r.banner_id,
    versionNumber: r.version_number,
    title: r.title,
    subtitle: r.subtitle ?? undefined,
    imageUrl: r.image_url,
    videoUrl: r.video_url ?? undefined,
    ctaLabel: r.cta_label,
    ctaHref: r.cta_href,
    startDate: r.start_date ?? undefined,
    endDate: r.end_date ?? undefined,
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
    createdBy: r.created_by ?? undefined,
    createdAt: r.created_at ?? undefined,
    publishedAt: r.published_at ?? undefined,
    status: r.status || 'published',
  };
}

// ---------------------------------------------------------------------------
// GET — list versions for a banner (owner)
// ---------------------------------------------------------------------------
export async function onRequestGet(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  if (!db) return jsonResponse({ versions: [] });

  const url = new URL(context.request.url);
  const bannerId = Number(url.searchParams.get('banner_id'));
  if (!Number.isFinite(bannerId) || bannerId <= 0) return errorJson('Valid banner ID is required.', 400);

  try {
    const res = await db.prepare(
      `SELECT id, banner_id, version_number, title, subtitle, image_url, video_url,
              cta_label, cta_href, start_date, end_date, active, display_order,
              layout, text_alignment, font_size, text_color, background_color,
              overlay_opacity, button_text_color, button_bg_color, focal_x, focal_y,
              crop_mode, slide_duration, transition_style, created_by, created_at,
              published_at, status
       FROM platform_banner_versions
       WHERE banner_id = ?
       ORDER BY version_number DESC`
    )
      .bind(bannerId)
      .all<BannerVersionRow>();

    const versions = (res.results || []).map(mapVersionRow);
    return jsonResponse({ versions, bannerId });
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ versions: [], bannerId });
    return errorJson('Unable to load version history.', 500);
  }
}

// ---------------------------------------------------------------------------
// POST — restore a version as a draft (based on URL path)
// ---------------------------------------------------------------------------
export async function onRequestPost(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  if (!db) return jsonResponse({ error: 'Database not available.' }, 503);

  const url = new URL(context.request.url);
  const pathname = url.pathname;

  if (pathname.endsWith('/restore')) {
    return handleRestore(db, context.request, context.env, auth.user);
  }

  return errorJson('Unknown action.', 400);
}

async function handleRestore(db: D1Database, request: Request, env: CloudflareEnv, user: AuthenticatedUser): Promise<Response> {
  let body: { version_id?: unknown };
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as { version_id?: unknown };
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const versionId = Number(body.version_id);
  if (!Number.isFinite(versionId) || versionId <= 0) return errorJson('Valid version ID is required.', 400);

  const version = await db.prepare(
    `SELECT * FROM platform_banner_versions WHERE id = ?`
  ).first<BannerVersionRow>();

  if (!version) return errorJson('Version not found.', 404);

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
        version.title, version.subtitle, version.image_url, version.video_url,
        version.cta_label, version.cta_href, version.start_date, version.end_date,
        version.active ? 1 : 0, version.display_order, version.layout || 'hero',
        version.text_alignment || 'center', version.font_size || 'lg',
        version.text_color || '#FFFFFF', version.background_color || '#05050A',
        version.overlay_opacity ?? 0.5, version.button_text_color || '#08080A',
        version.button_bg_color || '#D4AF37', version.focal_x ?? 50,
        version.focal_y ?? 50, version.crop_mode || 'cover',
        version.slide_duration ?? 5000, version.transition_style || 'slide'
      )
      .first<RestoredBannerRow>();

    if (!res) return errorJson('Failed to restore version.', 500);

    await writeAuditLog(env, {
      actorId: user.id,
      actorRole: user.platformRole,
      action: 'banner_version_restored',
      targetType: 'platform_promotional_banner',
      targetId: String(res.id),
      details: { restoredFromVersionId: versionId, restoredFromVersionNumber: version.version_number, bannerId: version.banner_id },
    });

    return jsonResponse({
      ok: true,
      banner: {
        id: res.id,
        title: res.title,
        subtitle: res.subtitle ?? undefined,
        imageUrl: res.image_url,
        videoUrl: res.video_url ?? undefined,
        ctaLabel: res.cta_label,
        ctaHref: res.cta_href,
        startDate: res.start_date ?? undefined,
        endDate: res.end_date ?? undefined,
        active: Boolean(res.active),
        displayOrder: res.display_order,
        layout: res.layout || 'hero',
        textAlignment: res.text_alignment || 'center',
        fontSize: res.font_size || 'lg',
        textColor: res.text_color || '#FFFFFF',
        backgroundColor: res.background_color || '#05050A',
        overlayOpacity: res.overlay_opacity ?? 0.5,
        buttonTextColor: res.button_text_color || '#08080A',
        buttonBgColor: res.button_bg_color || '#D4AF37',
        focalX: res.focal_x ?? 50,
        focalY: res.focal_y ?? 50,
        cropMode: res.crop_mode || 'cover',
        slideDuration: res.slide_duration ?? 5000,
        transitionStyle: res.transition_style || 'slide',
        isDraft: Boolean(res.is_draft),
        publishedAt: res.published_at ?? undefined,
        versionNumber: res.version_number,
        createdAt: res.created_at,
        updatedAt: res.updated_at,
      },
      restoredFromVersionId: versionId,
      restoredFromVersionNumber: version.version_number,
    });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Banner tables not initialized.', 503);
    return errorJson('Failed to restore version.', 500);
  }
}
