// ============================================================================
// GET & POST /api/cinebharat/backups
// Real tenant-scoped configuration & content backup snapshots + SHA-256 verify.
// ============================================================================

import { requireUser } from '../_auth';
import { PagesContext, errorJson, handleOptions, jsonResponse, parseJsonBody, sanitizeText } from '../_shared';
import { hasPortalPermission, resolveCineBharatPortalAccess, sha256Hex } from './_core';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  const websiteId = sanitizeText(new URL(request.url).searchParams.get('websiteId') || '', 120);
  const access = await resolveCineBharatPortalAccess(env, auth.user, websiteId);
  if (!access.ok) return access.response;
  if (!hasPortalPermission(access.portalRole, 'manage_backups')) {
    return errorJson('Forbidden: backup access requires portal admin permissions.', 403);
  }

  const res = await env.DB!.prepare(
    `SELECT id, website_id, snapshot_label, item_counts_json, checksum_sha256, created_at
     FROM cinebharat_backups
     WHERE website_id = ?
     ORDER BY created_at DESC LIMIT 30`
  )
    .bind(websiteId)
    .all();

  return jsonResponse({ ok: true, backups: res.results || [] });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<{
    websiteId?: string;
    action?: 'create' | 'restore';
    label?: string;
    backupId?: number;
  }>(request);

  const websiteId = sanitizeText(body?.websiteId || '', 120);
  const access = await resolveCineBharatPortalAccess(env, auth.user, websiteId);
  if (!access.ok) return access.response;
  if (!hasPortalPermission(access.portalRole, 'manage_backups')) {
    return errorJson('Forbidden: backup management requires portal admin permissions.', 403);
  }

  const db = env.DB!;

  if (body?.action === 'restore') {
    const backupId = Number(body.backupId || 0);
    if (!Number.isInteger(backupId) || backupId <= 0) {
      return errorJson('Valid backupId is required for restore.', 400);
    }

    const row = await db
      .prepare('SELECT id, snapshot_json, checksum_sha256 FROM cinebharat_backups WHERE id = ? AND website_id = ? LIMIT 1')
      .bind(backupId, websiteId)
      .first<{ id: number; snapshot_json: string; checksum_sha256: string }>();
    if (!row) return errorJson('Backup snapshot not found for this portal.', 404);

    const computed = await sha256Hex(row.snapshot_json);
    if (computed !== row.checksum_sha256) {
      return errorJson('Backup integrity checksum mismatch; restore aborted.', 409);
    }

    const parsed = JSON.parse(row.snapshot_json) as { config?: Record<string, any> };
    if (parsed.config) {
      await db
        .prepare(
          `UPDATE cinebharat_site_config
           SET site_name = ?, tagline = ?, logo_url = ?, primary_color = ?, accent_color = ?,
               bg_color = ?, font_family = ?, primary_language = ?, regional_languages_json = ?,
               hero_config_json = ?, nav_items_json = ?, homepage_sections_json = ?,
               contact_info_json = ?, social_links_json = ?, seo_settings_json = ?,
               updated_at = datetime('now')
           WHERE website_id = ?`
        )
        .bind(
          String(parsed.config.site_name || 'CineBharat Portal'),
          String(parsed.config.tagline || ''),
          String(parsed.config.logo_url || ''),
          String(parsed.config.primary_color || '#D4AF37'),
          String(parsed.config.accent_color || '#C62828'),
          String(parsed.config.bg_color || '#101010'),
          String(parsed.config.font_family || 'Cinzel'),
          String(parsed.config.primary_language || 'en'),
          String(parsed.config.regional_languages_json || '[]'),
          String(parsed.config.hero_config_json || '{}'),
          String(parsed.config.nav_items_json || '[]'),
          String(parsed.config.homepage_sections_json || '[]'),
          String(parsed.config.contact_info_json || '{}'),
          String(parsed.config.social_links_json || '{}'),
          String(parsed.config.seo_settings_json || '{}'),
          websiteId
        )
        .run();
    }

    return jsonResponse({
      ok: true,
      restoredBackupId: row.id,
      verifiedSha256: computed,
      message: 'Portal configuration restored from verified SHA-256 backup snapshot.',
    });
  }

  const [config, movies, boxOffice, news, ads] = await Promise.all([
    db.prepare('SELECT * FROM cinebharat_site_config WHERE website_id = ? LIMIT 1').bind(websiteId).first(),
    db.prepare('SELECT * FROM cinebharat_movies WHERE website_id = ?').bind(websiteId).all(),
    db.prepare('SELECT * FROM cinebharat_box_office WHERE website_id = ?').bind(websiteId).all(),
    db.prepare('SELECT * FROM cinebharat_news WHERE website_id = ?').bind(websiteId).all(),
    db.prepare('SELECT * FROM cinebharat_ads WHERE website_id = ?').bind(websiteId).all(),
  ]);

  const snapshot = {
    version: '1.0.0',
    websiteId,
    capturedAt: new Date().toISOString(),
    config: config || null,
    movies: movies.results || [],
    boxOffice: boxOffice.results || [],
    news: news.results || [],
    ads: ads.results || [],
  };
  const snapshotJson = JSON.stringify(snapshot);
  const checksum = await sha256Hex(snapshotJson);
  const counts = {
    movies: snapshot.movies.length,
    boxOffice: snapshot.boxOffice.length,
    news: snapshot.news.length,
    ads: snapshot.ads.length,
  };
  const label = sanitizeText(body?.label || `Backup ${new Date().toISOString().slice(0, 16)}`, 100);

  const ins = await db
    .prepare(
      `INSERT INTO cinebharat_backups (website_id, owner_id, snapshot_label, snapshot_json, item_counts_json, checksum_sha256)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(websiteId, access.ownerId, label, snapshotJson, JSON.stringify(counts), checksum)
    .run();

  await db
    .prepare(`UPDATE cinebharat_site_config SET last_backup_at = datetime('now') WHERE website_id = ?`)
    .bind(websiteId)
    .run();

  return jsonResponse({
    ok: true,
    backupId: Number((ins as { meta?: { last_row_id?: number } })?.meta?.last_row_id || 0),
    checksumSha256: checksum,
    counts,
  }, 201);
}
