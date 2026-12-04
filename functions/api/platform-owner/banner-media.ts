// ============================================================================
// Banner Media Library API — Owner-only
// Cloudflare Pages Functions has no R2 binding — media is URL-based tracking.
// Stores image/video URLs, metadata, and replacement relationships. No direct
// file upload storage.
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

interface BannerMediaRow {
  id: number;
  original_name: string;
  storage_url: string;
  file_type: 'image' | 'video';
  mime_type: string;
  file_size_bytes: number;
  width?: number | null;
  height?: number | null;
  duration_seconds?: number | null;
  uploaded_by?: string | null;
  uploaded_at?: string | null;
  replaced_by?: number | null;
  is_active: number | boolean;
}

interface MediaCreateBody {
  original_name?: unknown;
  storage_url?: unknown;
  file_type?: unknown;
  mime_type?: unknown;
  file_size_bytes?: unknown;
  width?: unknown;
  height?: unknown;
  duration_seconds?: unknown;
}

interface MediaPatchBody {
  id?: unknown;
  original_name?: unknown;
  storage_url?: unknown;
  file_type?: unknown;
  mime_type?: unknown;
  file_size_bytes?: unknown;
  width?: unknown;
  height?: unknown;
  duration_seconds?: unknown;
  is_active?: unknown;
  replaced_by?: unknown;
}

interface MediaReplaceBody {
  id?: unknown;
  new_storage_url?: unknown;
  new_original_name?: unknown;
  new_file_type?: unknown;
  new_mime_type?: unknown;
  new_file_size_bytes?: unknown;
  new_width?: unknown;
  new_height?: unknown;
  new_duration_seconds?: unknown;
}

function isValidUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.startsWith('data:')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:' || u.pathname.startsWith('/');
  } catch {
    return false;
  }
}

function mapMediaRow(r: BannerMediaRow) {
  return {
    id: r.id,
    originalName: r.original_name,
    storageUrl: r.storage_url,
    fileType: r.file_type,
    mimeType: r.mime_type,
    fileSizeBytes: r.file_size_bytes,
    width: r.width ?? undefined,
    height: r.height ?? undefined,
    durationSeconds: r.duration_seconds ?? undefined,
    uploadedBy: r.uploaded_by ?? undefined,
    uploadedAt: r.uploaded_at ?? undefined,
    replacedBy: r.replaced_by ?? undefined,
    isActive: Boolean(r.is_active),
  };
}

// ---------------------------------------------------------------------------
// GET — list media (owner)
// ---------------------------------------------------------------------------
export async function onRequestGet(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  if (!db) return jsonResponse({ media: [] });

  try {
    const res = await db.prepare(
      `SELECT id, original_name, storage_url, file_type, mime_type, file_size_bytes,
              width, height, duration_seconds, uploaded_by, uploaded_at,
              replaced_by, is_active
       FROM platform_banner_media
       ORDER BY is_active DESC, uploaded_at DESC`
    ).all<BannerMediaRow>();

    const media = (res.results || []).map(mapMediaRow);
    return jsonResponse({ media, activeMedia: media.filter((m) => m.isActive), archivedMedia: media.filter((m) => !m.isActive) });
  } catch (err) {
    if (isMissingTableError(err)) return jsonResponse({ media: [], activeMedia: [], archivedMedia: [] });
    return errorJson('Unable to load media library.', 500);
  }
}

// ---------------------------------------------------------------------------
// POST — add media OR replace media (based on URL path)
// ---------------------------------------------------------------------------
export async function onRequestPost(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  if (!db) return jsonResponse({ error: 'Database not available.' }, 503);

  const url = new URL(context.request.url);
  const pathname = url.pathname;

  if (pathname.endsWith('/replace')) {
    return handleReplace(db, context.request, context.env, auth.user);
  }

  return handleCreate(db, context.request, context.env, auth.user);
}

async function handleCreate(db: D1Database, request: Request, env: CloudflareEnv, user: AuthenticatedUser): Promise<Response> {
  let body: MediaCreateBody;
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as MediaCreateBody;
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const originalName = sanitizeText(body.original_name, 200);
  const storageUrl = String(body.storage_url || '').trim();
  const fileType = String(body.file_type || '').toLowerCase() === 'video' ? 'video' : 'image';
  const mimeType = sanitizeText(body.mime_type, 60) || (fileType === 'video' ? 'video/mp4' : 'image/webp');
  const fileSizeBytes = Number.isFinite(Number(body.file_size_bytes)) ? Number(body.file_size_bytes) : 0;
  const width = Number.isFinite(Number(body.width)) ? Number(body.width) : null;
  const height = Number.isFinite(Number(body.height)) ? Number(body.height) : null;
  const durationSeconds = fileType === 'video' && Number.isFinite(Number(body.duration_seconds)) ? Number(body.duration_seconds) : null;

  if (!originalName) return errorJson('Original file name is required.', 400);
  if (!storageUrl) return errorJson('Media URL is required.', 400);
  if (!isValidUrl(storageUrl)) return errorJson('Media URL must be a valid URL.', 400);

  try {
    const res = await db.prepare(
      `INSERT INTO platform_banner_media
        (original_name, storage_url, file_type, mime_type, file_size_bytes,
         width, height, duration_seconds, uploaded_by, uploaded_at, replaced_by,
         is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, NULL, 1)
       RETURNING id, original_name, storage_url, file_type, mime_type, file_size_bytes,
                 width, height, duration_seconds, uploaded_by, uploaded_at,
                 replaced_by, is_active`
    )
      .bind(originalName, storageUrl, fileType, mimeType, fileSizeBytes,
            width, height, durationSeconds, user.id)
      .first<BannerMediaRow>();

    if (!res) return errorJson('Failed to add media.', 500);

    await writeAuditLog(env, {
      actorId: user.id,
      actorRole: user.platformRole,
      action: 'banner_media_added',
      targetType: 'platform_banner_media',
      targetId: String(res.id),
      details: { originalName, fileType, storageUrl },
    });

    return jsonResponse({ media: mapMediaRow(res) });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Media table not initialized. Run migration first.', 503);
    return errorJson('Failed to add media.', 500);
  }
}

async function handleReplace(db: D1Database, request: Request, env: CloudflareEnv, user: AuthenticatedUser): Promise<Response> {
  let body: MediaReplaceBody;
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as MediaReplaceBody;
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const id = Number(body.id);
  if (!Number.isFinite(id) || id <= 0) return errorJson('Valid media ID is required.', 400);

  const current = await db.prepare(
    `SELECT * FROM platform_banner_media WHERE id = ?`
  ).first<BannerMediaRow>();

  if (!current) return errorJson('Media not found.', 404);

  const newStorageUrl = body.new_storage_url ? String(body.new_storage_url).trim() : current.storage_url;
  const newOriginalName = body.new_original_name ? sanitizeText(body.new_original_name, 200) : current.original_name;
  const newFileType = body.new_file_type ? String(body.new_file_type).toLowerCase() === 'video' ? 'video' : 'image' : current.file_type;
  const newMimeType = body.new_mime_type ? sanitizeText(body.new_mime_type, 60) : current.mime_type;
  const newFileSizeBytes = body.new_file_size_bytes !== undefined && Number.isFinite(Number(body.new_file_size_bytes)) ? Number(body.new_file_size_bytes) : current.file_size_bytes;
  const newWidth = body.new_width !== undefined && Number.isFinite(Number(body.new_width)) ? Number(body.new_width) : current.width;
  const newHeight = body.new_height !== undefined && Number.isFinite(Number(body.new_height)) ? Number(body.new_height) : current.height;
  const newDurationSeconds = body.new_duration_seconds !== undefined && Number.isFinite(Number(body.new_duration_seconds)) ? Number(body.new_duration_seconds) : current.duration_seconds;

  if (!newStorageUrl || !isValidUrl(newStorageUrl)) return errorJson('New media URL must be a valid URL.', 400);

  try {
    await db.batch!([
      db.prepare(
        `UPDATE platform_banner_media
         SET is_active = 0
         WHERE id = ?`
      ).bind(id),
      db.prepare(
        `INSERT INTO platform_banner_media
          (original_name, storage_url, file_type, mime_type, file_size_bytes,
           width, height, duration_seconds, uploaded_by, uploaded_at, replaced_by,
           is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, NULL, 1)`
      )
        .bind(newOriginalName, newStorageUrl, newFileType, newMimeType, newFileSizeBytes,
              newWidth, newHeight, newDurationSeconds, user.id),
    ]);
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Media table not initialized.', 503);
    return errorJson('Failed to replace media.', 500);
  }

  await writeAuditLog(env, {
    actorId: user.id,
    actorRole: user.platformRole,
    action: 'banner_media_replaced',
    targetType: 'platform_banner_media',
    targetId: String(id),
    details: { originalName: newOriginalName, fileType: newFileType, storageUrl: newStorageUrl },
  });

  return jsonResponse({ ok: true, replacedId: id });
}

// ---------------------------------------------------------------------------
// PATCH — update media metadata or deactivate/reactivate
// ---------------------------------------------------------------------------
export async function onRequestPatch(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  const env = context.env;
  if (!db) return jsonResponse({ error: 'Database not available.' }, 503);

  let body: MediaPatchBody;
  try {
    const parsed = await parseJsonBody(context.request);
    if (!parsed) return errorJson('Invalid request body.', 400);
    body = parsed as MediaPatchBody;
  } catch {
    return errorJson('Invalid request body.', 400);
  }

  const id = Number(body.id);
  if (!Number.isFinite(id) || id <= 0) return errorJson('Valid media ID is required.', 400);

  const updates: string[] = [];
  const values: unknown[] = [];

  if (body.original_name !== undefined) updates.push('original_name = ?'), values.push(sanitizeText(body.original_name, 200));
  if (body.storage_url !== undefined) {
    const su = String(body.storage_url).trim();
    if (!su) return errorJson('Storage URL cannot be empty.', 400);
    if (!isValidUrl(su)) return errorJson('Storage URL must be a valid URL.', 400);
    updates.push('storage_url = ?'), values.push(su);
  }
  if (body.file_type !== undefined) {
    const ft = String(body.file_type).toLowerCase();
    if (ft !== 'image' && ft !== 'video') return errorJson('file_type must be image or video.', 400);
    updates.push('file_type = ?'), values.push(ft);
  }
  if (body.mime_type !== undefined) updates.push('mime_type = ?'), values.push(sanitizeText(body.mime_type, 60));
  if (body.file_size_bytes !== undefined) updates.push('file_size_bytes = ?'), values.push(Number(body.file_size_bytes) || 0);
  if (body.width !== undefined) updates.push('width = ?'), values.push(Number.isFinite(Number(body.width)) ? Number(body.width) : null);
  if (body.height !== undefined) updates.push('height = ?'), values.push(Number.isFinite(Number(body.height)) ? Number(body.height) : null);
  if (body.duration_seconds !== undefined) updates.push('duration_seconds = ?'), values.push(Number.isFinite(Number(body.duration_seconds)) ? Number(body.duration_seconds) : null);
  if (body.is_active !== undefined) updates.push('is_active = ?'), values.push(body.is_active ? 1 : 0);

  if (updates.length === 0) return errorJson('No fields to update.', 400);

  values.push(id);

  try {
    const res = await db.prepare(
      `UPDATE platform_banner_media
       SET ${updates.join(', ')}
       WHERE id = ?
       RETURNING id, original_name, storage_url, file_type, mime_type, file_size_bytes,
                 width, height, duration_seconds, uploaded_by, uploaded_at,
                 replaced_by, is_active`
    )
      .bind(...values)
      .first<BannerMediaRow>();

    if (!res) return errorJson('Media not found.', 404);

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'banner_media_updated',
      targetType: 'platform_banner_media',
      targetId: String(res.id),
    });

    return jsonResponse({ media: mapMediaRow(res) });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Media table not initialized.', 503);
    return errorJson('Failed to update media.', 500);
  }
}

// ---------------------------------------------------------------------------
// DELETE — delete (soft: mark inactive) media
// ---------------------------------------------------------------------------
export async function onRequestDelete(context: { request: Request; env: CloudflareEnv; params: Record<string, string>; next: (input?: Request | string, init?: RequestInit) => Promise<Response> }): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const db: D1Database | undefined = context.env.DB;
  const env = context.env;
  if (!db) return jsonResponse({ error: 'Database not available.' }, 503);

  const url = new URL(context.request.url);
  const id = Number(url.searchParams.get('id'));
  if (!Number.isFinite(id) || id <= 0) return errorJson('Valid media ID is required.', 400);

  try {
    const res = await db.prepare(
      `UPDATE platform_banner_media
       SET is_active = 0
       WHERE id = ?
       RETURNING id, original_name`
    )
      .bind(id)
      .first<{ id: number; original_name: string }>();

    if (!res) return errorJson('Media not found.', 404);

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'banner_media_deactivated',
      targetType: 'platform_banner_media',
      targetId: String(res.id),
      details: { originalName: res.original_name },
    });

    return jsonResponse({ ok: true, mediaId: id });
  } catch (err) {
    if (isMissingTableError(err)) return errorJson('Media table not initialized.', 503);
    return errorJson('Failed to deactivate media.', 500);
  }
}
