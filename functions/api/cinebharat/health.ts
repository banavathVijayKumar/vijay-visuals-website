// ============================================================================
// GET /api/cinebharat/health?websiteId=...
// Honest customer-facing CineBharat portal health diagnostics.
// Shows exact real states (setup_required / pending / live); never fakes green.
// ============================================================================

import { requireUser } from '../_auth';
import { PagesContext, errorJson, handleOptions, jsonResponse, sanitizeText } from '../_shared';
import { hasPortalPermission, resolveCineBharatPortalAccess } from './_core';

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
  if (!hasPortalPermission(access.portalRole, 'view_health')) {
    return errorJson('Forbidden: health diagnostics require editor or admin access.', 403);
  }

  const db = env.DB!;
  let dbReachable = false;
  try {
    await db.prepare('SELECT 1 AS ok').first();
    dbReachable = true;
  } catch {
    dbReachable = false;
  }

  const [config, domainsRes, latestBackup, movieCountRes, newsCountRes] = await Promise.all([
    db.prepare('SELECT adsense_status, adsense_enabled, last_backup_at, backup_retention_days FROM cinebharat_site_config WHERE website_id = ? LIMIT 1')
      .bind(websiteId)
      .first<Record<string, unknown>>(),
    db.prepare('SELECT domain_name, status, dns_verification_status, ssl_status FROM tenant_domains WHERE website_id = ?')
      .bind(websiteId)
      .all<Record<string, unknown>>(),
    db.prepare('SELECT id, checksum_sha256, created_at FROM cinebharat_backups WHERE website_id = ? ORDER BY created_at DESC LIMIT 1')
      .bind(websiteId)
      .first<Record<string, unknown>>(),
    db.prepare('SELECT COUNT(*) AS cnt FROM cinebharat_movies WHERE website_id = ?').bind(websiteId).first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM cinebharat_news WHERE website_id = ? AND status = 'published'").bind(websiteId).first<{ cnt: number }>(),
  ]);

  const domains = domainsRes.results || [];
  const hasVerifiedDomain = domains.some((d) => String(d.dns_verification_status || '').toLowerCase() === 'verified');
  const hasActiveSsl = domains.some((d) => String(d.ssl_status || '').toLowerCase() === 'active');

  return jsonResponse({
    ok: true,
    websiteId,
    checks: {
      publishing: {
        status: access.status === 'published' ? 'published' : 'unpublished',
        detail: access.status === 'published' ? 'Live at /site/' + access.publicSlug : 'Draft only (not yet published)',
      },
      customDomain: {
        status: domains.length === 0 ? 'not_connected' : hasVerifiedDomain ? 'verified' : 'pending_verification',
        count: domains.length,
        detail:
          domains.length === 0
            ? 'No custom domain connected. Using preview subdomain path /site/' + access.publicSlug
            : `${domains.length} domain(s) configured`,
      },
      ssl: {
        status: domains.length === 0 ? 'not_applicable' : hasActiveSsl ? 'active' : 'pending_dns',
        detail: hasActiveSsl ? 'Custom domain SSL active' : 'SSL activates only after DNS verification completes',
      },
      database: {
        status: dbReachable ? 'connected' : 'unavailable',
      },
      imageUploads: {
        status: 'url_validated',
        detail: 'HTTPS and safe local /assets image URLs validated server-side; binary CDN storage not configured separately',
      },
      sitemap: {
        status: access.status === 'published' ? 'ready' : 'pending_publish',
        url: `/api/cinebharat/sitemap?websiteId=${encodeURIComponent(websiteId)}`,
      },
      backups: {
        status: latestBackup ? 'snapshot_available' : 'no_snapshot_yet',
        lastBackupAt: latestBackup ? String(latestBackup.created_at) : null,
        retentionDays: Number(config?.backup_retention_days || 30),
      },
      integrations: {
        adsense: String(config?.adsense_status || 'setup_required'),
        onlineAdvertiserPayments: 'disabled_manual_enquiry_only',
      },
      contentCounts: {
        movies: Number(movieCountRes?.cnt || 0),
        publishedNews: Number(newsCountRes?.cnt || 0),
      },
    },
  });
}
