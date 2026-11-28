// ============================================================================
// GET /api/admin/domains/:domainId/activity — Domain Audit & Health History
// ============================================================================

import { requirePlatformStaff } from '../../../_auth';
import { PagesContext, errorJson, json } from '../../../_shared';
import {
  normalizeAdminDomainRow,
  toSafeAdminDomainEvent,
  toSafeAdminHealthCheck,
  toSafeAdminNotification,
} from '../_contract';

export async function onRequestGet(
  context: PagesContext<{ domainId: string }>
): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requirePlatformStaff(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const domainId = Number(params.domainId);
  if (!Number.isInteger(domainId) || domainId <= 0) {
    return errorJson('Invalid domain ID.', 400);
  }

  // Select only non-secret fields; verification_token is never sent to the client.
  const domain = await env.DB.prepare(
    'SELECT id, domain_name, status, is_primary, www_mode, www_status FROM tenant_domains WHERE id = ? LIMIT 1'
  )
    .bind(domainId)
    .first<Record<string, unknown>>();
  if (!domain) return errorJson('Domain not found.', 404);

  const [eventsRes, checksRes, notificationsRes] = await Promise.all([
    // Actual Preview D1 columns only. reason/details_json are consumed by
    // toSafeAdminDomainEvent() for redaction and are never returned verbatim.
    env.DB.prepare(
      `SELECT id, domain_id, actor_id, actor_role, event_type, reason, details_json, created_at
       FROM domain_events WHERE domain_id = ? ORDER BY created_at DESC LIMIT 100`
    )
      .bind(domainId)
      .all(),
    // Metadata only: error_summary/observed_records_json can contain the token.
    env.DB.prepare(
      `SELECT id, domain_id, check_source, txt_matched, cname_matched, a_record_matched, www_matched,
              https_reachable, http_status, checked_at
       FROM domain_health_checks WHERE domain_id = ? ORDER BY checked_at DESC LIMIT 30`
    )
      .bind(domainId)
      .all(),
    // Metadata only: message/title can contain the DNS verification token.
    env.DB.prepare(
      `SELECT id, domain_id, notification_type, milestone_key, severity, is_read, read_at, created_at
       FROM domain_notifications WHERE domain_id = ? ORDER BY created_at DESC LIMIT 30`
    )
      .bind(domainId)
      .all(),
  ]);

  return json({
    domain: domain ? normalizeAdminDomainRow(domain) : null,
    events: (eventsRes.results || []).map((e) => toSafeAdminDomainEvent(e as object)),
    healthChecks: (checksRes.results || []).map((h) => toSafeAdminHealthCheck(h as object)),
    notifications: (notificationsRes.results || []).map((n) => toSafeAdminNotification(n as object)),
  });
}
