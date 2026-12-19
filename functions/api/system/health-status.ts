// ============================================================================
// VIJAY VISUALS — SYSTEM HEALTH STATUS & OUTAGE DETECTION
// GET /api/system/health-status — Owner/Super Admin only
// Comprehensive subsystem health with outage detection and incident declaration.
// All D1 writes are non-fatal: health status is returned even if audit/failure logging fails.
// ============================================================================

import { PagesContext, D1Database, errorJson, json, writeAuditLog, sanitizeText } from '../_shared';
import { requireOwner } from '../_auth';
import { resolveSupabaseBootstrap } from '../_previewSupabase';
import { isGmailOAuthConfigured } from '../_gmailOAuth';
import { getResendOtpDiagnostics } from '../_email';

type SubsystemHealth = {
  name: string;
  status: 'healthy' | 'degraded' | 'down';
  detail: string;
  lastChecked: string;
  checkLatencyMs: number;
};

type IncidentSummary = {
  incidentId: string;
  title: string;
  severity: string;
  status: string;
  detectedAt: string;
  affectedSystems: string[];
};

const FAILURE_THRESHOLD = 3; // consecutive failures to declare degraded
const INCIDENT_WINDOW_MINUTES = 10;

function nowIso(): string {
  return new Date().toISOString();
}

async function recordApiFailure(
  db: D1Database | undefined,
  endpoint: string,
  method: string,
  statusCode: number | null,
  errorMessage: string,
  provider: string,
  ipAddress: string,
  userAgent: string
): Promise<void> {
  if (!db) return;
  try {
    await db.prepare(
      `INSERT INTO api_failure_log (endpoint, method, status_code, error_message, provider, ip_address, user_agent, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
      .bind(endpoint, method, statusCode ?? null, errorMessage, provider, ipAddress, userAgent)
      .run();
  } catch {
    // Non-fatal: failure logging must not break health reporting
  }
}

async function getConsecutiveFailureCount(
  db: D1Database | undefined,
  endpoint: string,
  provider: string,
  windowMinutes: number
): Promise<number> {
  if (!db) return 0;
  try {
    const row = await db.prepare(
      `SELECT COUNT(*) AS cnt FROM api_failure_log
       WHERE endpoint = ? AND provider = ?
         AND occurred_at >= datetime('now', '-' || ? || ' minutes')
         AND resolved_at IS NULL`
    )
      .bind(endpoint, provider, windowMinutes)
      .first<{ cnt: number }>();
    return row ? Number(row.cnt || 0) : 0;
  } catch {
    return 0;
  }
}

async function getOpenIncidents(
  db: D1Database | undefined
): Promise<IncidentSummary[]> {
  if (!db) return [];
  try {
    const result = await db.prepare(
      `SELECT incident_id, title, severity, status, detected_at, affected_systems
       FROM system_incident
       WHERE status IN ('open','investigating','mitigated')
       ORDER BY detected_at DESC LIMIT 20`
    ).all<{
      incident_id: string;
      title: string;
      severity: string;
      status: string;
      detected_at: string;
      affected_systems: string;
    }>();
    const rows = result.results || [];
    return rows.map((r) => ({
      incidentId: r.incident_id,
      title: r.title,
      severity: r.severity,
      status: r.status,
      detectedAt: r.detected_at,
      affectedSystems: (() => {
        try {
          return JSON.parse(r.affected_systems || '[]');
        } catch {
          return [];
        }
      })(),
    }));
  } catch {
    return [];
  }
}

async function declareIncident(
  db: D1Database | undefined,
  title: string,
  severity: string,
  affectedSystems: string[]
): Promise<void> {
  if (!db) return;
  const incidentId = `inc_${Math.random().toString(36).slice(2, 10)}`;
  try {
    await db.prepare(
      `INSERT INTO system_incident (incident_id, title, description, severity, status, affected_systems, detected_at, owner_notified, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'open', ?, datetime('now'), 1, datetime('now'), datetime('now'))`
    )
      .bind(incidentId, title, `Auto-detected via /api/system/health-status`, severity, JSON.stringify(affectedSystems))
      .run();
  } catch {
    // Non-fatal
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = env.DB;

  // Authorization: Owner or Super Admin only
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  const clientIp =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for') ||
    '';
  const userAgent = request.headers.get('user-agent') || '';

  const startTime = Date.now();
  const subsystems: SubsystemHealth[] = [];
  const degradedSystems: string[] = [];
  const downSystems: string[] = [];

  // --- 1. D1 Database connectivity ---
  {
    const t0 = Date.now();
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'D1 reachable';
    try {
      if (!db) {
        throw new Error('D1 binding not configured');
      }
      await db.prepare('SELECT 1 AS ok').first();
    } catch (err) {
      status = 'down';
      detail = `D1 unreachable: ${err instanceof Error ? err.message : 'unknown error'}`;
      downSystems.push('d1');
      await recordApiFailure(db, '/api/system/health-status', 'GET', null, detail, 'd1', clientIp, userAgent);
    }
    subsystems.push({
      name: 'cloudflare_d1',
      status,
      detail,
      lastChecked: nowIso(),
      checkLatencyMs: Date.now() - t0,
    });
  }

  // --- 2. Supabase Auth connectivity ---
  {
    const t0 = Date.now();
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'Supabase Auth configured';
    try {
      const bootstrap = resolveSupabaseBootstrap(env, request);
      if (!bootstrap.url || !bootstrap.anonKey) {
        throw new Error('Supabase URL or anon key not configured');
      }
      // Attempt a lightweight auth check (no secrets exposed)
      const fetchUrl = `${bootstrap.url.replace(/\/$/, '')}/auth/v1/user`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(fetchUrl, {
          signal: ctrl.signal,
          headers: { Authorization: `Bearer invalid-test-token` },
        });
        // 401 is expected (invalid token) — means the endpoint is reachable
        if (res.status === 401 || res.status === 200) {
          detail = 'Supabase Auth reachable';
        } else {
          status = 'degraded';
          detail = `Supabase Auth returned HTTP ${res.status}`;
          degradedSystems.push('supabase_auth');
          await recordApiFailure(db, '/auth/v1/user', 'GET', res.status, `HTTP ${res.status}`, 'supabase_auth', clientIp, userAgent);
        }
      } catch (err) {
        status = 'down';
        detail = `Supabase Auth unreachable: ${err instanceof Error ? err.message : 'unknown error'}`;
        downSystems.push('supabase_auth');
        await recordApiFailure(db, '/auth/v1/user', 'GET', null, detail, 'supabase_auth', clientIp, userAgent);
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      status = 'down';
      detail = `Supabase Auth not configured: ${err instanceof Error ? err.message : 'unknown error'}`;
      downSystems.push('supabase_auth');
    }
    subsystems.push({
      name: 'supabase_auth',
      status,
      detail,
      lastChecked: nowIso(),
      checkLatencyMs: Date.now() - t0,
    });
  }

  // --- 3. Razorpay configuration ---
  {
    const t0 = Date.now();
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'Razorpay configured';
    const hasKeyId = Boolean(env.RAZORPAY_KEY_ID);
    const hasKeySecret = Boolean(env.RAZORPAY_KEY_SECRET);
    if (!hasKeyId || !hasKeySecret) {
      status = 'down';
      detail = 'Razorpay keys not configured';
      downSystems.push('razorpay');
      await recordApiFailure(db, '/api/payments/config', 'GET', null, detail, 'razorpay', clientIp, userAgent);
    }
    subsystems.push({
      name: 'razorpay',
      status,
      detail,
      lastChecked: nowIso(),
      checkLatencyMs: Date.now() - t0,
    });
  }

  // --- 4. Email provider (SMTP/Resend/Gmail OAuth) ---
  {
    const t0 = Date.now();
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'Email provider configured';
    const hasSmtp = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
    const resendProvider = getResendOtpDiagnostics(env);
    const hasResend = resendProvider.customerOtpReady;
    const hasGmailOAuth = isGmailOAuthConfigured(env);
    if (!hasSmtp && !hasResend && !hasGmailOAuth) {
      status = 'down';
      detail = 'No email provider configured (SMTP/Resend/Gmail OAuth missing)';
      downSystems.push('email');
      await recordApiFailure(db, '/api/auth/otp/send', 'POST', null, detail, 'email', clientIp, userAgent);
    }
    subsystems.push({
      name: 'email',
      status,
      detail,
      lastChecked: nowIso(),
      checkLatencyMs: Date.now() - t0,
    });
  }

  // --- 5. SMS provider ---
  {
    const t0 = Date.now();
    let status: SubsystemHealth['status'] = 'healthy';
    let detail = 'SMS provider configured';
    const hasWhatsApp = Boolean(env.WHATSAPP_CLOUD_API_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
    if (!hasWhatsApp) {
      status = 'down';
      detail = 'SMS provider not configured (WhatsApp Cloud API missing)';
      downSystems.push('sms');
      await recordApiFailure(db, '/api/auth/sms-otp/send', 'POST', null, detail, 'sms', clientIp, userAgent);
    }
    subsystems.push({
      name: 'sms',
      status,
      detail,
      lastChecked: nowIso(),
      checkLatencyMs: Date.now() - t0,
    });
  }

  // --- Outage detection: repeated failures ---
  let outageDetected = false;
  let outageDetail = '';
  for (const sub of subsystems) {
    if (sub.status === 'down' || sub.status === 'degraded') {
      const failureCount = await getConsecutiveFailureCount(db, sub.name, sub.name, INCIDENT_WINDOW_MINUTES);
      if (failureCount >= FAILURE_THRESHOLD) {
        outageDetected = true;
        outageDetail = `Repeated failures detected for ${sub.name} (${failureCount} in last ${INCIDENT_WINDOW_MINUTES} minutes)`;
        if (sub.status === 'down') downSystems.push(sub.name);
        else degradedSystems.push(sub.name);
      }
    }
  }

  // --- Determine overall status ---
  let overallStatus: 'healthy' | 'degraded' | 'outage' = 'healthy';
  if (downSystems.length > 0) overallStatus = 'outage';
  else if (degradedSystems.length > 0) overallStatus = 'degraded';

  // --- Auto-declare incident if outage detected and none exists ---
  if (outageDetected && db) {
    const openIncidents = await getOpenIncidents(db);
    const hasOpenForSystem = openIncidents.some((inc) =>
      inc.affectedSystems.some((s) => downSystems.includes(s) || degradedSystems.includes(s))
    );
    if (!hasOpenForSystem) {
      await declareIncident(
        db,
        `Platform outage: ${[...downSystems, ...degradedSystems].join(', ')}`,
        downSystems.length > 0 ? 'critical' : 'high',
        [...downSystems, ...degradedSystems]
      );
      await writeAuditLog(env, {
        actorId: 'system',
        actorRole: 'system',
        action: 'system_outage_detected',
        targetType: 'system_incident',
        targetId: '',
        details: {
          downSystems,
          degradedSystems,
          overallStatus,
          detectedAt: nowIso(),
          alertDelivered: false,
          alertMethod: 'system_incident.owner_notified=1 (flag set; no external notification provider wired)',
        },
      });
    }
  }

  // --- Open incidents ---
  const openIncidents = await getOpenIncidents(db);

  const totalLatency = Date.now() - startTime;

  return json(
    {
      ok: true,
      overallStatus,
      checkedAt: nowIso(),
      totalLatencyMs: totalLatency,
      subsystems,
      summary: {
        healthy: subsystems.filter((s) => s.status === 'healthy').length,
        degraded: degradedSystems.length,
        down: downSystems.length,
        openIncidents: openIncidents.length,
      },
      outageDetected,
      outageDetail,
      openIncidents,
      recovery: {
        d1BackupCommand: 'wrangler d1 export vijay-visuals-preview --output=backup-<timestamp>.sql',
        d1RestoreCommand: 'wrangler d1 execute vijay-visuals-preview --remote --file=backup-<timestamp>.sql',
        supabaseBackup: 'Managed by Supabase platform (point-in-time recovery)',
        rollbackMigrations: 'cloudflare/d1/rollback/ — run in reverse order',
        ownerApprovalRequired: true,
      },
    },
    200,
    { 'Cache-Control': 'no-store, max-age=0' }
  );
}
