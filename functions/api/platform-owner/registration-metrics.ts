// ============================================================================
// GET /api/platform-owner/registration-metrics — REGISTRATION & EMAIL MONITORING
// Owner-only endpoint providing real-time visibility into customer registration
// OTP flow, email delivery status, rate limit consumption, and provider health.
// ============================================================================

import { requireOwner } from '../_auth';
import { D1Database, PagesContext, handleOptions, jsonResponse } from '../_shared';

interface RegistrationMetrics {
  ok: boolean;
  timeRange: { from: string; to: string };
  otp: {
    sent: { total: number; byProvider: Record<string, number>; byStatus: Record<string, number> };
    verified: { total: number; successRate: number };
    failed: { total: number; byReason: Record<string, number> };
    resend: { total: number; cooldownBlocks: number };
  };
  emailDelivery: {
    totalAttempts: number;
    sent: number;
    delivered: number;
    failed: number;
    setupRequired: number;
    inProgress: number;
    idempotentDuplicates: number;
    byProvider: Record<string, { sent: number; failed: number }>;
    byEventType: Record<string, { sent: number; failed: number }>;
  };
  rateLimits: {
    ipThrottleHits: number;
    emailCooldownBlocks: number;
    supabaseRateLimited: number;
    resendRateLimited: number;
    gmailOAuthRateLimited: number;
  };
  registration: {
    totalAttempts: number;
    completed: number;
    abandoned: number;
    duplicatePrevented: number;
    identityConflicts: number;
    byStatus: Record<string, number>;
  };
  providerHealth: {
    resend: { configured: boolean; lastError: string | null; estimatedDailyLimit: number; estimatedUsed: number };
    sendgrid: { configured: boolean; lastError: string | null; estimatedDailyLimit: number; estimatedUsed: number };
    gmailOAuth: { configured: boolean; lastError: string | null; estimatedDailyLimit: number; estimatedUsed: number };
    supabaseAuth: { configured: boolean; adminKeyValid: boolean; lastError: string | null; estimatedDailyLimit: number; estimatedUsed: number };
  };
  recentFailures: Array<{
    timestamp: string;
    email: string;
    stage: 'send' | 'verify' | 'resend' | 'provision' | 'email_delivery';
    error: string;
    provider?: string;
  }>;
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function groupCounts(rows: Record<string, unknown>[], key: string): Record<string, number> {
  const output: Record<string, number> = {};
  for (const row of rows) {
    const label = String(row[key] ?? 'unknown');
    output[label] = num(row.cnt ?? row.count ?? 0);
  }
  return output;
}

async function scalar(db: D1Database | undefined, sql: string, binds: unknown[] = []): Promise<number> {
  if (!db) return 0;
  try {
    const row = await db.prepare(sql).bind(...binds).first<Record<string, unknown>>();
    if (!row) return 0;
    const firstKey = Object.keys(row)[0];
    return num(firstKey ? row[firstKey] : 0);
  } catch {
    return 0;
  }
}

async function rows(db: D1Database | undefined, sql: string, binds: unknown[] = []): Promise<Record<string, unknown>[]> {
  if (!db) return [];
  try {
    const result = await db.prepare(sql).bind(...binds).all<Record<string, unknown>>();
    return Array.isArray(result.results) ? result.results : [];
  } catch {
    return [];
  }
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  const db = env.DB;
  const url = new URL(request.url);
  const hours = Math.min(Math.max(parseInt(url.searchParams.get('hours') || '24'), 1), 168); // 1h to 1 week
  const from = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const to = new Date().toISOString();

  // OTP Metrics from auth_email_otps table
  const [
    otpSentTotal,
    otpSentByProvider,
    otpSentByStatus,
    otpVerifiedTotal,
    otpFailedTotal,
    otpFailedByReason,
    otpResendTotal,
    otpResendCooldownBlocks,
  ] = await Promise.all([
    scalar(db, `SELECT COUNT(*) AS cnt FROM auth_email_otps WHERE created_at >= ?`, [from]),
    rows(db, `SELECT CASE WHEN ip_address LIKE '%gmail%' THEN 'gmail_oauth' WHEN ip_address LIKE '%resend%' THEN 'resend' ELSE 'unknown' END AS provider, COUNT(*) AS cnt FROM auth_email_otps WHERE created_at >= ? GROUP BY provider`, [from]),
    rows(db, `SELECT CASE WHEN consumed_at IS NOT NULL THEN 'consumed' WHEN strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at THEN 'expired' ELSE 'active' END AS status, COUNT(*) AS cnt FROM auth_email_otps WHERE created_at >= ? GROUP BY status`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM auth_email_otps WHERE consumed_at IS NOT NULL AND consumed_at >= ? AND purpose = 'registration'`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM auth_email_otps WHERE (consumed_at IS NOT NULL AND attempts >= max_attempts) OR (strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at AND consumed_at IS NULL) AND created_at >= ?`, [from]),
    rows(db, `SELECT CASE WHEN attempts >= max_attempts THEN 'max_attempts_exceeded' WHEN strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at THEN 'expired' ELSE 'other' END AS reason, COUNT(*) AS cnt FROM auth_email_otps WHERE created_at >= ? AND (attempts >= max_attempts OR strftime('%Y-%m-%dT%H:%M:%SZ', 'now') > expires_at) GROUP BY reason`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM auth_email_otps WHERE purpose = 'registration' AND id NOT IN (SELECT MIN(id) FROM auth_email_otps WHERE purpose = 'registration' GROUP BY email) AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM auth_email_otps WHERE purpose = 'registration' AND resend_available_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now') AND created_at >= ?`, [from]),
  ]);

  // Email Delivery Metrics from notification_logs
  const [
    emailTotalAttempts,
    emailSent,
    emailDelivered,
    emailFailed,
    emailSetupRequired,
    emailInProgress,
    emailIdempotentDuplicates,
    emailByProvider,
    emailByEventType,
  ] = await Promise.all([
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND delivery_status IN ('sent', 'delivered') AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND delivery_status = 'delivered' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND delivery_status = 'failed' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND delivery_status = 'setup_required' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND delivery_status = 'in_progress' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND delivery_status = 'idempotent_duplicate' AND created_at >= ?`, [from]),
    rows(db, `SELECT 
        CASE 
          WHEN error_detail LIKE '%gmail%' OR error_detail LIKE '%Gmail%' THEN 'gmail_oauth'
          WHEN error_detail LIKE '%resend%' OR error_detail LIKE '%Resend%' THEN 'resend'
          WHEN error_detail LIKE '%sendgrid%' OR error_detail LIKE '%SendGrid%' THEN 'sendgrid'
          ELSE 'unknown'
        END AS provider,
        SUM(CASE WHEN delivery_status IN ('sent', 'delivered') THEN 1 ELSE 0 END) AS sent,
        SUM(CASE WHEN delivery_status = 'failed' THEN 1 ELSE 0 END) AS failed
      FROM notification_logs 
      WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND created_at >= ?
      GROUP BY provider`, [from]),
    rows(db, `SELECT event_type, 
        SUM(CASE WHEN delivery_status IN ('sent', 'delivered') THEN 1 ELSE 0 END) AS sent,
        SUM(CASE WHEN delivery_status = 'failed' THEN 1 ELSE 0 END) AS failed
      FROM notification_logs 
      WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') AND created_at >= ?
      GROUP BY event_type`, [from]),
  ]);

  // Rate Limit Metrics
  const [
    ipThrottleHits,
    emailCooldownBlocks,
    supabaseRateLimited,
    resendRateLimited,
    gmailOAuthRateLimited,
  ] = await Promise.all([
    scalar(db, `SELECT COUNT(*) AS cnt FROM api_rate_limits WHERE rate_key LIKE 'otp_send_ip:%' AND hit_count > 20 AND updated_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM auth_email_otps WHERE purpose = 'registration' AND resend_available_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now') AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend') AND error_detail LIKE '%rate limit%' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend') AND (error_detail LIKE '%Resend%' OR error_detail LIKE '%resend%') AND error_detail LIKE '%429%' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type IN ('registration_otp', 'registration_otp_resend') AND (error_detail LIKE '%Gmail%' OR error_detail LIKE '%gmail%') AND error_detail LIKE '%429%' AND created_at >= ?`, [from]),
  ]);

  // Registration Metrics from vv_users
  const [
    registrationTotalAttempts,
    registrationCompleted,
    registrationAbandoned,
    duplicatePrevented,
    identityConflicts,
    registrationByStatus,
  ] = await Promise.all([
    scalar(db, `SELECT COUNT(*) AS cnt FROM vv_users WHERE role = 'customer' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM vv_users WHERE role = 'customer' AND status = 'active' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM vv_users WHERE role = 'customer' AND status != 'active' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM vv_users WHERE role = 'customer' AND auth_provider = 'email_otp' AND created_at >= ?`, [from]),
    scalar(db, `SELECT COUNT(*) AS cnt FROM notification_logs WHERE event_type = 'registration_otp' AND error_detail LIKE '%IDENTITY_CONFLICT%' AND created_at >= ?`, [from]),
    rows(db, `SELECT status, COUNT(*) AS cnt FROM vv_users WHERE role = 'customer' AND created_at >= ? GROUP BY status`, [from]),
  ]);

  // Provider Health Checks
  const hasResend = Boolean(env.RESEND_API_KEY);
  const hasSendGrid = Boolean(env.SENDGRID_API_KEY);
  const hasGmailOAuth = Boolean(
    env.GMAIL_OAUTH_CLIENT_ID && 
    env.GMAIL_OAUTH_CLIENT_SECRET && 
    env.GMAIL_OAUTH_REFRESH_TOKEN && 
    env.GMAIL_SENDER_EMAIL
  );

  const [resendLastError, sendgridLastError, gmailOAuthLastError, supabaseAdminOk] = await Promise.all([
    (async () => {
      if (!hasResend) return null;
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: 'test@test.com', to: 'test@test.com', subject: 'test', html: 'test' }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return data.message || `HTTP ${res.status}`;
        }
      } catch (err: any) {
        return err.message;
      }
      return null;
    })(),
    (async () => {
      if (!hasSendGrid) return null;
      try {
        const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.SENDGRID_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ personalizations: [{ to: [{ email: 'test@test.com' }] }], from: { email: 'test@test.com' }, subject: 'test', content: [{ type: 'text/plain', value: 'test' }] }),
        });
        if (!res.ok) {
          const data = await res.text().catch(() => '');
          return data || `HTTP ${res.status}`;
        }
      } catch (err: any) {
        return err.message;
      }
      return null;
    })(),
    (async () => {
      if (!hasGmailOAuth) return null;
      // Quick token exchange test
      try {
        const res = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: env.GMAIL_OAUTH_CLIENT_ID || '',
            client_secret: env.GMAIL_OAUTH_CLIENT_SECRET || '',
            refresh_token: env.GMAIL_OAUTH_REFRESH_TOKEN || '',
            grant_type: 'refresh_token',
            scope: 'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email',
          }).toString(),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return data.error_description || data.error || `HTTP ${res.status}`;
        }
      } catch (err: any) {
        return err.message;
      }
      return null;
    })(),
    (async () => {
      try {
        const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
        const anonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY;
        if (!url || !anonKey) return false;
        const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: anonKey } });
        return res.ok;
      } catch {
        return false;
      }
    })(),
  ]);

  // Supabase Admin Key check
  let adminKeyValid = false;
  try {
    const { getSupabaseAdminConfig, createSupabaseAdminClient } = await import('../auth/_supabaseAdmin.ts');
    const config = getSupabaseAdminConfig(env as any);
    if (config) {
      const client = createSupabaseAdminClient(config);
      const { error } = await client.auth.admin.listUsers({ page: 1, perPage: 1 });
      adminKeyValid = !error;
    }
  } catch {
    adminKeyValid = false;
  }

  // Recent Failures (last 50)
  const recentFailuresRows = await rows(db, 
    `SELECT created_at as timestamp, recipient_contact as email, event_type, error_detail as error
     FROM notification_logs 
     WHERE event_type IN ('registration_otp', 'registration_otp_resend', 'registration_confirmation') 
       AND delivery_status = 'failed' 
       AND created_at >= ?
     ORDER BY created_at DESC LIMIT 50`, 
    [from]
  );

  const recentFailures = recentFailuresRows.map(row => ({
    timestamp: String(row.timestamp || ''),
    email: String(row.email || ''),
    stage: String(row.event_type || '').replace('registration_', '') as 'send' | 'verify' | 'resend' | 'provision' | 'email_delivery',
    error: String(row.error || 'Unknown error'),
    provider: row.error && String(row.error).includes('gmail') ? 'gmail_oauth' : 
              row.error && String(row.error).includes('resend') ? 'resend' : 
              row.error && String(row.error).includes('sendgrid') ? 'sendgrid' : 
              row.error && String(row.error).includes('supabase') ? 'supabase_auth' : undefined,
  }));

  const metrics: RegistrationMetrics = {
    ok: true,
    timeRange: { from, to },
    otp: {
      sent: {
        total: otpSentTotal,
        byProvider: groupCounts(otpSentByProvider, 'provider'),
        byStatus: groupCounts(otpSentByStatus, 'status'),
      },
      verified: {
        total: otpVerifiedTotal,
        successRate: otpSentTotal > 0 ? Math.round((otpVerifiedTotal / otpSentTotal) * 1000) / 10 : 0,
      },
      failed: {
        total: otpFailedTotal,
        byReason: groupCounts(otpFailedByReason, 'reason'),
      },
      resend: {
        total: otpResendTotal,
        cooldownBlocks: otpResendCooldownBlocks,
      },
    },
    emailDelivery: {
      totalAttempts: emailTotalAttempts,
      sent: emailSent,
      delivered: emailDelivered,
      failed: emailFailed,
      setupRequired: emailSetupRequired,
      inProgress: emailInProgress,
      idempotentDuplicates: emailIdempotentDuplicates,
      byProvider: Object.fromEntries(emailByProvider.map(r => [String(r.provider), { sent: num(r.sent), failed: num(r.failed) }])),
      byEventType: Object.fromEntries(emailByEventType.map(r => [String(r.event_type), { sent: num(r.sent), failed: num(r.failed) }])),
    },
    rateLimits: {
      ipThrottleHits,
      emailCooldownBlocks,
      supabaseRateLimited,
      resendRateLimited,
      gmailOAuthRateLimited,
    },
    registration: {
      totalAttempts: registrationTotalAttempts,
      completed: registrationCompleted,
      abandoned: registrationAbandoned,
      duplicatePrevented,
      identityConflicts,
      byStatus: groupCounts(registrationByStatus, 'status'),
    },
    providerHealth: {
      resend: { configured: hasResend, lastError: resendLastError, estimatedDailyLimit: 100, estimatedUsed: num(emailByProvider.find(r => r.provider === 'resend')?.sent || 0) },
      sendgrid: { configured: hasSendGrid, lastError: sendgridLastError, estimatedDailyLimit: 0, estimatedUsed: 0 },
      gmailOAuth: { configured: hasGmailOAuth, lastError: gmailOAuthLastError, estimatedDailyLimit: 500, estimatedUsed: num(emailByProvider.find(r => r.provider === 'gmail_oauth')?.sent || 0) },
      supabaseAuth: { configured: Boolean(env.VITE_SUPABASE_URL || env.SUPABASE_URL), adminKeyValid, lastError: supabaseAdminOk ? null : 'Admin key invalid or not configured', estimatedDailyLimit: 0, estimatedUsed: 0 },
    },
    recentFailures,
  };

  return jsonResponse(metrics, 200, { 'Cache-Control': 'no-store' });
}