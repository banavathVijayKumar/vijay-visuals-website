// ============================================================================
// GET /api/customer/backup — Backup & monitoring status for a customer website
// Returns backup schedule, last backup, monitoring alerts, and expiry info.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  sanitizeText,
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

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `customer_api_backup:${getClientIp(request)}`, 20, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Backup status rate limit exceeded. Please slow down.');

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const access = await requireTenantOwnerAccess(env, auth.user, websiteId, [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const now = new Date();

  // Backup schedule (platform default; customer cannot override in Preview)
  const backupSchedule = 'daily_03:00_IST';
  const backupRetentionDays = 30;

  // Attempt to read last backup from a backup_logs table if it exists
  let lastBackup: { id: number; status: string; startedAt: string | null; completedAt: string | null; sizeBytes: number | null } | null = null;
  try {
    const lb = await env.DB.prepare(
      `SELECT id, status, started_at, completed_at, size_bytes
       FROM backup_logs WHERE website_id = ?
       ORDER BY started_at DESC LIMIT 1`
    )
      .bind(websiteId)
      .first<{
        id: number;
        status: string;
        started_at: string | null;
        completed_at: string | null;
        size_bytes: number | null;
      }>();
    if (lb) {
      lastBackup = {
        id: lb.id,
        status: lb.status,
        startedAt: lb.started_at,
        completedAt: lb.completed_at,
        sizeBytes: lb.size_bytes,
      };
    }
  } catch (err) {
    if (!isMissingTableError(err)) {
      // Unexpected error — still return defaults, don't fail the request
    }
  }

  // Domain expiry monitoring
  let domainExpiryAlerts: Array<{
    domain: string;
    expiryDate: string | null;
    daysRemaining: number | null;
    severity: 'info' | 'warning' | 'critical';
  }> = [];
  try {
    const domains = await env.DB.prepare(
      `SELECT domain_name, expiry_date FROM tenant_domains
       WHERE website_id = ? AND expiry_date IS NOT NULL AND expiry_date != ''
       ORDER BY expiry_date ASC`
    )
      .bind(websiteId)
      .all<{ domain_name: string; expiry_date: string | null }>();
    for (const d of (domains.results || [])) {
      if (!d.expiry_date) continue;
      const expiryMs = Date.parse(d.expiry_date);
      if (!Number.isFinite(expiryMs)) continue;
      const daysRemaining = Math.ceil((expiryMs - now.getTime()) / (1000 * 60 * 60 * 24));
      let severity: 'info' | 'warning' | 'critical' = 'info';
      if (daysRemaining <= 0) severity = 'critical';
      else if (daysRemaining <= 7) severity = 'warning';
      else if (daysRemaining <= 30) severity = 'info';
      domainExpiryAlerts.push({
        domain: d.domain_name,
        expiryDate: d.expiry_date,
        daysRemaining,
        severity,
      });
    }
  } catch {
    // Table may not exist yet
  }

  // Uptime monitoring status (derived from published + SSL status)
  const parsed = access.parsed;
  const sslStatus = parsed.sslStatus || 'pending';
  const isPublished = parsed.status === 'published' || access.row.status === 'published';
  const monitoringStatus = isPublished && sslStatus === 'active' ? 'healthy' : isPublished ? 'degraded' : 'not_monitoring';

  return jsonResponse({
    ok: true,
    websiteId,
    backup: {
      schedule: backupSchedule,
      retentionDays: backupRetentionDays,
      lastBackup,
      nextBackup: lastBackup?.completedAt
        ? new Date(new Date(lastBackup.completedAt).getTime() + 24 * 60 * 60 * 1000).toISOString()
        : null,
      autoBackupEnabled: true,
    },
    monitoring: {
      status: monitoringStatus,
      uptimeCheckEnabled: true,
      sslMonitoringEnabled: true,
      domainExpiryMonitoringEnabled: true,
      lastChecked: now.toISOString(),
    },
    domainExpiryAlerts,
    expirySoon: domainExpiryAlerts.some((a) => a.severity === 'warning' || a.severity === 'critical'),
    expired: domainExpiryAlerts.some((a) => a.severity === 'critical'),
  });
}
