// ============================================================================
// POST /api/domains/connect — Connect a custom domain to an owned website
// Validates domain format, checks for duplicates, inserts pending tenant_domain
// row with a verification token. Strict tenant isolation via D1.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
} from '../_shared';
import {
  generateVerificationToken,
  normalizeAndValidateDomain,
} from './_helpers';
import {
  requireTenantOwnerAccess,
} from '../_tenantAccess';
import { getTenantDomainLimit } from '../owner/tenants/[tenantId]/domains/index';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    websiteId?: string;
    domain?: string;
    isPrimary?: boolean;
  }>(request);
  if (!body) return errorJson('Invalid JSON body.', 400);

  const websiteId = sanitizeText(body.websiteId || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const access = await requireTenantOwnerAccess(env, auth.user, websiteId, [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const rl = await checkRateLimit(env, `domain_api_connect:${getClientIp(request)}`, 10, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Domain connection rate limit exceeded. Please slow down.');

  const rawDomain = sanitizeText(body.domain || '', 253);
  const validation = normalizeAndValidateDomain(rawDomain, env);
  if (!validation.valid) return errorJson(validation.error, 400);

  const domain = validation.domain;

  // Check for duplicate domain on any website
  try {
    const existing = await env.DB.prepare(
      `SELECT id, website_id FROM tenant_domains WHERE domain_name = ? LIMIT 1`
    )
      .bind(domain)
      .first<{ id: number; website_id: string }>();
    if (existing) {
      return errorJson('This domain is already connected to another website.', 409);
    }
  } catch {
    // Table may not exist yet — proceed; the INSERT will surface a clear error
  }

  let existingCount = 0;
  try {
    const countRow = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM tenant_domains
       WHERE website_id = ? AND status NOT IN ('disconnected', 'rejected')`
    )
      .bind(websiteId)
      .first<{ cnt: number }>();
    existingCount = Number(countRow?.cnt || 0);
  } catch {
    // Table may not exist yet; the INSERT below will surface a clear error.
  }

  const maxDomains = await getTenantDomainLimit(env, websiteId, access.parsed);
  if (!auth.user.isSuperAdmin && existingCount >= maxDomains) {
    return errorJson(
      `Your current plan allows up to ${maxDomains} custom domain(s). Upgrade your plan or remove an unused domain first.`,
      403
    );
  }

  // Match the richer owner domain endpoint: the first domain is primary, and a
  // requested primary replaces any previous primary instead of creating many.
  const shouldBePrimary = existingCount === 0 || body.isPrimary !== false;
  const verificationToken = generateVerificationToken();

  try {
    if (shouldBePrimary) {
      await env.DB.prepare('UPDATE tenant_domains SET is_primary = 0 WHERE website_id = ?')
        .bind(websiteId)
        .run();
    }

    const res = await env.DB.prepare(
       `INSERT INTO tenant_domains
        (website_id, owner_id, domain_name, domain_source, registrar_name, status, is_primary,
         www_mode, www_status, dns_verification_status, dns_verified_at,
         verification_token, dns_target, ssl_status, ssl_issuer, ssl_expires_at,
         purchase_status, registrar_order_id, expiry_date, renewal_date,
         auto_renew, auto_renew_supported, last_checked_at, last_error,
         admin_notes, approved_by, approved_at, created_at, updated_at)
        VALUES (?, ?, ?, 'external_owned', '', 'pending_dns', ?,
        'redirect_to_root', 'pending', 'pending', NULL, ?, ?, 'pending', '', NULL, 'not_purchased',
        '', NULL, NULL, 0, 0, NULL, '', '', NULL, NULL, datetime('now'), datetime('now'))`
    )
      .bind(
        websiteId,
        String(access.row.owner_id),
        domain,
        shouldBePrimary ? 1 : 0,
        verificationToken,
        (env.CUSTOM_DOMAIN_CNAME_TARGET || 'vijay-visuals-site.pages.dev').toLowerCase()
      )
      .run();

    const newId = Number(res?.meta?.last_row_id || 0);

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: access.effectiveRole,
      action: 'domain_connected',
      targetType: 'domain',
      targetId: String(newId),
      details: { websiteId, domain, isPrimary: shouldBePrimary },
    });

    return jsonResponse({
      ok: true,
      domain: {
        id: newId,
        websiteId,
        domain,
        status: 'pending_dns',
        dnsVerificationStatus: 'pending',
        sslStatus: 'pending',
        isPrimary: Boolean(shouldBePrimary),
        verificationToken,
        dnsTarget: env.CUSTOM_DOMAIN_CNAME_TARGET || 'vijay-visuals-site.pages.dev',
      },
    }, 201);
  } catch (err) {
    console.error('Domain connection failed:', err);
    return errorJson('Unable to connect domain. Please retry.', 500);
  }
}
