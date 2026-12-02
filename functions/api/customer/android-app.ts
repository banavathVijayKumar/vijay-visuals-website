// ============================================================================
// POST /api/customer/android-app — Request Android AAB generation
// GET    /api/customer/android-app?jobId= — Check AAB generation status
// Returns a job id and status. Actual AAB compilation requires Android SDK
// + Play Console integration (not available in local Preview).
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  randomHex,
  sanitizeText,
  writeAuditLog,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
} from '../_shared';
import {
  isMissingTableError,
  requireTenantOwnerAccess,
} from '../_tenantAccess';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

// GET /api/customer/android-app?jobId=... — Check AAB generation status
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_android_app_get:${getClientIp(request)}`, 30, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Android app status rate limit exceeded. Please slow down.');

  const url = new URL(request.url);
  const jobId = sanitizeText(url.searchParams.get('jobId') || '', 120);
  if (!jobId) return errorJson('jobId is required.', 400);

  try {
    const job = await env.DB.prepare(
      `SELECT * FROM android_app_jobs WHERE id = ? LIMIT 1`
    )
      .bind(jobId)
      .first<Record<string, any>>();

    if (!job) return errorJson('Android app job not found.', 404);

    // Verify ownership
    const access = await requireTenantOwnerAccess(env, auth.user, String(job.website_id), [
      'business_owner',
      'business_manager',
    ]);
    if (!access.ok) return access.response;

    return jsonResponse({
      ok: true,
      job: {
        id: String(job.id),
        websiteId: String(job.website_id),
        status: String(job.status),
        appName: String(job.app_name || ''),
        packageName: String(job.package_name || ''),
        aabUrl: job.aab_url || null,
        qrCodeUrl: job.qr_code_url || null,
        errorMessage: job.error_message || null,
        createdAt: job.created_at,
        completedAt: job.completed_at || null,
      },
    });
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({
        ok: true,
        job: null,
        migrationRequired: true,
        message: 'Android app generation requires D1 migration (android_app_jobs table).',
      });
    }
    return errorJson('Unable to load Android app job.', 500);
  }
}

// POST /api/customer/android-app — Request AAB generation
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_android_app_post:${getClientIp(request)}`, 5, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'AAB generation rate limit exceeded. Please slow down.');

  const body = await parseJsonBody<{
    websiteId?: string;
    appName?: string;
    packageName?: string;
    versionCode?: number;
    versionName?: string;
  }>(request);
  if (!body) return errorJson('Invalid JSON body.', 400);

  const websiteId = sanitizeText(body.websiteId || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const access = await requireTenantOwnerAccess(env, auth.user, websiteId, [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const parsed = access.parsed;
  const appName = sanitizeText(body.appName || parsed.businessName || parsed.name || 'My Store', 120);
  const packageName = sanitizeText(body.packageName || `com.vijayvisuals.${sanitizeText(websiteId, 60).replace(/-/g, '_')}`, 120);

  // Check if android_app_jobs table exists
  try {
    await env.DB.prepare('SELECT id FROM android_app_jobs LIMIT 1').first();
  } catch (err) {
    if (isMissingTableError(err)) {
      return errorJson('Android app generation requires D1 migration.', 503, { code: 'MIGRATION_REQUIRED' });
    }
    return errorJson('Unable to initialize Android app job.', 500);
  }

  const jobId = `aab_${randomHex(8)}`;
  const now = new Date().toISOString();

  try {
    await env.DB.prepare(
      `INSERT INTO android_app_jobs
       (id, website_id, owner_id, status, app_name, package_name, version_code,
        version_name, aab_url, qr_code_url, error_message, created_at, updated_at)
       VALUES (?, ?, ?, 'queued', ?, ?, ?, ?, NULL, NULL, NULL, datetime('now'), datetime('now'))`
    )
      .bind(
        jobId,
        websiteId,
        String(access.row.owner_id),
        appName,
        packageName,
        body.versionCode !== undefined ? Math.max(1, Math.round(Number(body.versionCode))) : 1,
        sanitizeText(body.versionName || '1.0', 20)
      )
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: access.effectiveRole,
      action: 'android_app_job_queued',
      targetType: 'android_app_job',
      targetId: jobId,
      details: { websiteId, appName, packageName },
    });

    return jsonResponse({
      ok: true,
      job: {
        id: jobId,
        websiteId,
        status: 'queued',
        appName,
        packageName,
        message: 'Android AAB generation has been queued. Check status using the job id.',
      },
    }, 202);
  } catch (err) {
    console.error('Android app job creation failed:', err);
    return errorJson('Unable to queue Android app generation.', 500);
  }
}
