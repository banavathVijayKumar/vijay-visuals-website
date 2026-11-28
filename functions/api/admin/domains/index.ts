// ============================================================================
// GET /api/admin/domains — Super Admin & Platform Staff Domain Fleet Overview
// ============================================================================
// Response contract: AdminDomainsResponse in ./_contract.ts. Rows are normalized
// to the same camelCase shape used by AdminDomainManagement; DNS verification
// tokens are never selected into, or returned from, this admin list endpoint.
// ============================================================================

import { requirePlatformStaff } from '../../_auth';
import { PagesContext, errorJson, json } from '../../_shared';
import {
  ADMIN_DOMAIN_OWNERSHIP_GUARDRAIL,
  AdminDomainRecentError,
  AdminDomainRow,
  buildAdminDomainsSummary,
  normalizeAdminDomainRow,
  normalizePricingConfigRow,
  toSafeAdminDomainEvent,
} from './_contract';

type UnknownRow = Record<string, unknown>;

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requirePlatformStaff(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const statusFilter = (url.searchParams.get('status') || '').trim().toLowerCase();
  const search = (url.searchParams.get('q') || '').trim().toLowerCase();

  // Explicit column list: do not select verification_token or dns_target into
  // an object that is sent to the browser.
  const allRes = await env.DB.prepare(
    `SELECT
       td.id,
       td.website_id,
       td.owner_id,
       td.domain_name,
       td.domain_source,
       td.registrar_name,
       td.status,
       td.is_primary,
       td.www_mode,
       td.www_status,
       td.dns_verification_status,
       td.dns_verified_at,
       td.ssl_status,
       td.ssl_issuer,
       td.ssl_expires_at,
       td.purchase_status,
       td.registrar_order_id,
       td.expiry_date,
       td.renewal_date,
       td.auto_renew,
       td.auto_renew_supported,
       td.last_checked_at,
       td.last_error,
       td.admin_notes,
       td.approved_by,
       td.approved_at,
       td.created_at,
       td.updated_at,
       p.public_slug,
       p.business_name,
       p.status AS website_status,
       u.email AS owner_email,
       u.full_name AS owner_name
     FROM tenant_domains td
     LEFT JOIN customer_website_publications p ON p.website_id = td.website_id
     LEFT JOIN vv_users u ON u.id = td.owner_id OR u.auth_subject = td.owner_id
     ORDER BY td.updated_at DESC`
  ).all<UnknownRow>();

  const allRows = allRes.results || [];

  const [checksRes, eventsRes, pricingRes] = await Promise.all([
    env.DB.prepare(
      `SELECT domain_id, txt_matched, cname_matched, a_record_matched, www_matched,
              https_reachable, checked_at
       FROM domain_health_checks ORDER BY checked_at DESC LIMIT 500`
    ).all<UnknownRow>(),
    env.DB.prepare(
      `SELECT id, domain_id, event_type, reason, created_at
       FROM domain_events WHERE event_type = 'error' ORDER BY created_at DESC LIMIT 200`
    ).all<UnknownRow>(),
    env.DB.prepare('SELECT * FROM domain_pricing_config ORDER BY registration_inr ASC').all<UnknownRow>(),
  ]);

  const latestCheckByDomain = new Map<number, UnknownRow>();
  for (const check of checksRes.results || []) {
    const domainId = Number(check.domain_id);
    if (Number.isInteger(domainId) && domainId > 0 && !latestCheckByDomain.has(domainId)) {
      latestCheckByDomain.set(domainId, check);
    }
  }

  const recentErrorsByDomain = new Map<number, AdminDomainRecentError[]>();
  for (const event of eventsRes.results || []) {
    const domainId = Number(event.domain_id);
    if (!Number.isInteger(domainId) || domainId <= 0) continue;
    const list = recentErrorsByDomain.get(domainId) || [];
    if (list.length < 5) {
      // Error reasons can contain the DNS verification token. Keep only the
      // safe structural fields before adding the row to an admin response.
      list.push(toSafeAdminDomainEvent(event));
      recentErrorsByDomain.set(domainId, list);
    }
  }

  const allDomains: AdminDomainRow[] = allRows.map((row) =>
    normalizeAdminDomainRow(row, {
      tenantName: row.business_name,
      tenantSlug: row.public_slug,
      ownerName: row.owner_name,
      ownerEmail: row.owner_email,
      latestHealthCheck: latestCheckByDomain.get(Number(row.id)) || null,
      recentErrors: recentErrorsByDomain.get(Number(row.id)) || [],
    })
  );

  const summary = buildAdminDomainsSummary(allDomains);

  const domains = allDomains.filter((d) => {
    if (statusFilter && statusFilter !== 'all' && d.connectionStatus !== statusFilter && d.renewalStatus !== statusFilter) {
      return false;
    }
    if (search) {
      const hay = `${d.domainName} ${d.tenantName} ${d.tenantSlug} ${d.ownerEmail}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  // Legacy KPI block preserved for any existing caller; summary is the
  // AdminDomainManagement-facing contract.
  const kpis = {
    total: allRows.length,
    live: allRows.filter((r) => r.status === 'live').length,
    pendingDns: allRows.filter((r) => r.status === 'pending_dns' || r.status === 'dns_verifying').length,
    sslPending: allRows.filter((r) => r.status === 'ssl_pending').length,
    errors: allRows.filter((r) => r.status === 'dns_error' || r.status === 'ssl_error').length,
    expiringSoon: allRows.filter((r) => r.status === 'expiring_soon').length,
    expired: allRows.filter((r) => r.status === 'expired').length,
    suspended: allRows.filter((r) => r.status === 'suspended').length,
  };

  return json({
    domains,
    pricing: (pricingRes.results || []).map(normalizePricingConfigRow),
    summary,
    ownershipGuardrail: ADMIN_DOMAIN_OWNERSHIP_GUARDRAIL,
    kpis,
  });
}
