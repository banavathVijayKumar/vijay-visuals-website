// ============================================================================
// GET, POST, PATCH /api/platform-owner/access-management
// Centralized Platform Owner Access, Domain, Hosting, & SaaS Control Center
//
// Security & Isolation Guarantees:
// - Strictly requireOwner(request, env) -> only active D1 platform_owner user.
// - Super Admin and Customer roles are denied with HTTP 403.
// - Free/Owner complimentary grants NEVER create fake platform_payments/invoices.
// - Paid hosting/subscriptions require explicit autoRenewConsent (never silently enabled).
// - Domain & external hosting statuses distinguish configured/pending/active/unavailable.
// - Every mutation writes to audit_logs (and table-specific history/events).
// ============================================================================

import { requireOwner } from '../_auth';
import {
  isAuthorizedWebsitePackageCode,
  isTemplatePlanCode,
  planCodeForTemplate,
} from '../_planTiers';
import {
  getCnameTarget,
  PagesContext,
  CloudflareEnv,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  randomHex,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { resolveOrProvisionSaasTenantId } from '../_saasEntitlements';
import { isMissingTableError, provisionLifetimeEntitlement } from '../_tenantAccess';
import {
  domainKind,
  generateVerificationToken,
  normalizeAndValidateDomain,
  recordDomainEvent,
} from '../domains/_helpers';
import { TEMPLATES_DATA } from '../../../src/lib/templatesData';

const SAAS_MODULES = [
  { code: 'vcard', name: 'Digital V-Card Builder', billingCycleDefault: 'monthly' },
  { code: 'qr-loyalty', name: 'QR Loyalty & Rewards', billingCycleDefault: 'monthly' },
  { code: 'restaurant-menu', name: 'Restaurant QR Menu & Ordering', billingCycleDefault: 'monthly' },
  { code: 'ai-reviews', name: 'Google Reviews Manager', billingCycleDefault: 'monthly' },
  { code: 'demo-bookings', name: 'Lead & Demo Bookings CRM', billingCycleDefault: 'monthly' },
] as const;

const VALID_SAAS_MODULE_CODES = new Set<string>(SAAS_MODULES.map((m) => m.code));

interface CustomerIdentity {
  id: string;
  authSubject: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
}

function ownerIdsMatch(a: CustomerIdentity, ownerUserId: string): boolean {
  return a.id === ownerUserId || a.authSubject === ownerUserId;
}

function parseIsoDateOnly(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function hasResellerClubCredentials(env: CloudflareEnv): boolean {
  const userId = String(env.RESELLERCLUB_AUTH_USERID || '').trim();
  const apiKey = String(env.RESELLERCLUB_API_KEY || '').trim();
  return Boolean(userId && apiKey);
}

function isPlatformOwnerSelfTarget(customer: CustomerIdentity, actorId: string, actorEmail: string): boolean {
  if (customer.authSubject === actorId || customer.id === actorId) return true;
  if (actorEmail && customer.email.toLowerCase() === actorEmail.toLowerCase()) return true;
  return customer.role !== 'customer';
}

async function resolveTargetCustomer(
  env: CloudflareEnv,
  input: { customerId?: string; customerEmail?: string; websiteId?: string }
): Promise<CustomerIdentity | null> {
  if (!env.DB) return null;

  if (input.customerId) {
    const row = await env.DB.prepare(
      `SELECT id, auth_subject, email, COALESCE(full_name, '') AS full_name, role, status
       FROM vv_users
       WHERE (id = ? OR auth_subject = ?)
       LIMIT 1`
    )
      .bind(input.customerId, input.customerId)
      .first<Record<string, any>>();
    if (row) {
      return {
        id: String(row.id),
        authSubject: String(row.auth_subject),
        email: String(row.email).toLowerCase(),
        fullName: String(row.full_name || ''),
        role: String(row.role),
        status: String(row.status),
      };
    }
  }

  if (input.customerEmail) {
    const row = await env.DB.prepare(
      `SELECT id, auth_subject, email, COALESCE(full_name, '') AS full_name, role, status
       FROM vv_users
       WHERE LOWER(email) = LOWER(?)
       LIMIT 1`
    )
      .bind(input.customerEmail.trim())
      .first<Record<string, any>>();
    if (row) {
      return {
        id: String(row.id),
        authSubject: String(row.auth_subject),
        email: String(row.email).toLowerCase(),
        fullName: String(row.full_name || ''),
        role: String(row.role),
        status: String(row.status),
      };
    }
  }

  if (input.websiteId) {
    const site = await env.DB.prepare(
      `SELECT owner_id FROM customer_website_publications WHERE website_id = ? LIMIT 1`
    )
      .bind(input.websiteId)
      .first<{ owner_id: string }>();
    if (site?.owner_id) {
      return resolveTargetCustomer(env, { customerId: site.owner_id });
    }
  }

  return null;
}

async function ensureCustomerWebsiteId(
  env: CloudflareEnv,
  customer: CustomerIdentity,
  requestedWebsiteId?: string,
  businessNameHint?: string
): Promise<string> {
  if (requestedWebsiteId) {
    const owned = await env.DB!.prepare(
      `SELECT website_id FROM customer_website_publications
       WHERE website_id = ? AND (owner_id = ? OR owner_id = ?)
       LIMIT 1`
    )
      .bind(requestedWebsiteId, customer.id, customer.authSubject)
      .first<{ website_id: string }>();
    if (owned?.website_id) return owned.website_id;
  }

  const existing = await env.DB!.prepare(
    `SELECT website_id FROM customer_website_publications
     WHERE owner_id = ? OR owner_id = ?
     ORDER BY created_at ASC LIMIT 1`
  )
    .bind(customer.id, customer.authSubject)
    .first<{ website_id: string }>();
  if (existing?.website_id) return existing.website_id;

  const websiteId = `web_${randomHex(8)}`;
  const slugBase = (customer.email.split('@')[0] || 'customer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const publicSlug = `${slugBase || 'site'}-${randomHex(3)}`;
  const businessName = sanitizeText(businessNameHint || customer.fullName || customer.email, 120);

  await env.DB!.prepare(
    `INSERT INTO customer_website_publications
      (website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'unpublished', '', datetime('now'), datetime('now'))`
  )
    .bind(
      websiteId,
      customer.id,
      publicSlug,
      businessName,
      JSON.stringify({ businessName, templateId: 'starter' })
    )
    .run();

  return websiteId;
}

async function expireOverdueCustomerGrants(env: CloudflareEnv): Promise<void> {
  if (!env.DB) return;
  try {
    await env.DB.prepare(
      `UPDATE special_customer_grants
       SET status = 'expired', updated_at = datetime('now')
       WHERE status = 'active' AND is_lifetime = 0
         AND expiry_date IS NOT NULL AND expiry_date < date('now')`
    ).run();
  } catch {
    // Optional on stripped test fixtures
  }
  try {
    await env.DB.prepare(
      `UPDATE owner_hosting_grants
       SET status = 'expired', updated_at = datetime('now')
       WHERE status IN ('active', 'configured')
         AND expiry_date IS NOT NULL AND expiry_date < date('now')`
    ).run();
  } catch {
    // Optional if migration 0060 not yet applied
  }
}

async function safeAll(
  db: NonNullable<CloudflareEnv['DB']>,
  sql: string,
  binds: unknown[] = []
): Promise<Record<string, any>[]> {
  try {
    const res = await db.prepare(sql).bind(...binds).all<Record<string, any>>();
    return res.results || [];
  } catch (err) {
    if (isMissingTableError(err)) return [];
    throw err;
  }
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  await expireOverdueCustomerGrants(env);

  const url = new URL(request.url);
  const search = sanitizeText(url.searchParams.get('search') || '', 120).toLowerCase();
  const requestedCustomerId = sanitizeText(url.searchParams.get('customerId') || '', 120);
  const requestedEmail = sanitizeText(url.searchParams.get('customerEmail') || '', 160).toLowerCase();
  const requestedWebsiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);

  try {
    const userRows = await safeAll(
      env.DB,
      `SELECT id, auth_subject, email, COALESCE(full_name, '') AS full_name, role, status, created_at
       FROM vv_users
       WHERE role = 'customer'
       ORDER BY created_at DESC
       LIMIT 200`
    );

    const allSites = await safeAll(
      env.DB,
      `SELECT website_id, owner_id, public_slug, business_name, status, published_at, created_at, updated_at
       FROM customer_website_publications
       ORDER BY updated_at DESC
       LIMIT 400`
    );
    const activeGrantCounts = await safeAll(
      env.DB,
      `SELECT customer_user_id, COUNT(*) AS cnt FROM special_customer_grants WHERE status = 'active' GROUP BY customer_user_id`
    );
    const activeHostingCounts = await safeAll(
      env.DB,
      `SELECT customer_user_id, COUNT(*) AS cnt FROM owner_hosting_grants WHERE status IN ('active', 'configured', 'pending') GROUP BY customer_user_id`
    );
    const domainCountsByOwner = await safeAll(
      env.DB,
      `SELECT owner_id, COUNT(*) AS cnt FROM tenant_domains WHERE status NOT IN ('disconnected', 'rejected') GROUP BY owner_id`
    );

    const grantMap = new Map(activeGrantCounts.map((r) => [String(r.customer_user_id), Number(r.cnt || 0)]));
    const hostingMap = new Map(activeHostingCounts.map((r) => [String(r.customer_user_id), Number(r.cnt || 0)]));

    const customers = userRows
      .map((u) => {
        const id = String(u.id);
        const authSubject = String(u.auth_subject);
        const email = String(u.email).toLowerCase();
        const fullName = String(u.full_name || '');
        const sites = allSites.filter((s) => s.owner_id === id || s.owner_id === authSubject);
        const domCount = domainCountsByOwner
          .filter((d) => d.owner_id === id || d.owner_id === authSubject)
          .reduce((acc, d) => acc + Number(d.cnt || 0), 0);

        return {
          id,
          authSubject,
          email,
          fullName,
          status: String(u.status || 'active'),
          createdAt: String(u.created_at || ''),
          websiteCount: sites.length,
          publishedCount: sites.filter((s) => s.status === 'published').length,
          activeGrantCount: grantMap.get(id) || 0,
          hostingGrantCount: hostingMap.get(id) || 0,
          domainCount: domCount,
          primaryWebsiteId: sites[0]?.website_id ? String(sites[0].website_id) : null,
          primarySlug: sites[0]?.public_slug ? String(sites[0].public_slug) : null,
        };
      })
      .filter((c) => {
        if (!search) return true;
        return (
          c.email.includes(search) ||
          c.fullName.toLowerCase().includes(search) ||
          c.id.toLowerCase().includes(search) ||
          (c.primarySlug || '').toLowerCase().includes(search)
        );
      });

    const packages = await safeAll(
      env.DB,
      `SELECT code, name, monthly_price_inr, max_websites, max_products, max_custom_domains
       FROM subscription_plans
       ORDER BY monthly_price_inr ASC`
    );
    const hostingCatalogRows = await safeAll(
      env.DB,
      `SELECT plan_code, name, provider_key, hosting_type, billing_cycle, customer_initial_inr,
              storage_gb, bandwidth_gb, backup_frequency, ssl_included, requires_provider_credentials, is_active
       FROM hosting_plans_catalog
       ORDER BY customer_initial_inr ASC`
    );
    const resellerReady = hasResellerClubCredentials(env);
    const hostingPlans = hostingCatalogRows.map((h) => {
      const requiresCreds = Boolean(h.requires_provider_credentials);
      const providerReady = !requiresCreds || resellerReady;
      return {
        code: String(h.plan_code),
        name: String(h.name),
        providerType: String(h.provider_key),
        hostingType: String(h.hosting_type || ''),
        billingCycle: String(h.billing_cycle),
        basePriceInr: Number(h.customer_initial_inr || 0),
        storageGb: Number(h.storage_gb || 0),
        bandwidthGb: Number(h.bandwidth_gb || 0),
        backupIncluded: String(h.backup_frequency || 'none') !== 'none',
        sslIncluded: Boolean(h.ssl_included),
        requiresProviderCredentials: requiresCreds,
        providerReady,
        isActive: Boolean(h.is_active),
        availabilityLabel: !h.is_active
          ? 'unavailable'
          : providerReady
            ? 'active'
            : 'configured_manual_only',
      };
    });

    const templates = [
      ...TEMPLATES_DATA.map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        badge: t.badge,
      })),
      {
        id: 'cinebharat-premium',
        name: 'CineBharat Studio Portal',
        category: 'Film & Entertainment Portal',
        badge: 'Premium Portal',
      },
    ];

    let selectedCustomer: Record<string, any> | null = null;
    if (requestedCustomerId || requestedEmail || requestedWebsiteId) {
      const target = await resolveTargetCustomer(env, {
        customerId: requestedCustomerId,
        customerEmail: requestedEmail,
        websiteId: requestedWebsiteId,
      });
      if (target && target.role === 'customer') {
        const targetSites = allSites
          .filter((s) => ownerIdsMatch(target, String(s.owner_id)))
          .map((s) => {
            let parsedMeta: Record<string, any> = {};
            return {
              websiteId: String(s.website_id),
              publicSlug: String(s.public_slug),
              businessName: String(s.business_name),
              status: String(s.status),
              publishedAt: s.published_at ? String(s.published_at) : null,
              updatedAt: String(s.updated_at || ''),
              meta: parsedMeta,
            };
          });
        const siteIds = targetSites.map((s) => s.websiteId);

        const grants = await safeAll(
          env.DB,
          `SELECT scg.*, COALESCE(sp.name, scg.plan_code) AS plan_name, le.status AS entitlement_status, le.website_id
           FROM special_customer_grants scg
           LEFT JOIN subscription_plans sp ON sp.code = scg.plan_code
           LEFT JOIN tenant_lifetime_entitlements le ON le.id = scg.entitlement_id
           WHERE scg.customer_user_id = ?
           ORDER BY scg.created_at DESC LIMIT 100`,
          [target.id]
        );
        const grantHistory = await safeAll(
          env.DB,
          `SELECT h.*
           FROM special_customer_grant_history h
           INNER JOIN special_customer_grants g ON g.id = h.grant_id
           WHERE g.customer_user_id = ?
           ORDER BY h.created_at DESC LIMIT 100`,
          [target.id]
        );
        const domains = await safeAll(
          env.DB,
          `SELECT id, website_id, domain_name, domain_source, registrar_name, status, is_primary,
                  www_mode, dns_verification_status, dns_verified_at, verification_token, dns_target,
                  ssl_status, ssl_issuer, ssl_expires_at, expiry_date, auto_renew, last_error, created_at, updated_at
           FROM tenant_domains
           WHERE owner_id = ? OR owner_id = ?
           ORDER BY is_primary DESC, created_at DESC LIMIT 50`,
          [target.id, target.authSubject]
        );
        const hostingGrants = await safeAll(
          env.DB,
          `SELECT hg.*, COALESCE(hc.name, hg.hosting_plan_code) AS plan_name, hc.provider_key AS provider_type
           FROM owner_hosting_grants hg
           LEFT JOIN hosting_plans_catalog hc ON hc.plan_code = hg.hosting_plan_code
           WHERE hg.customer_user_id = ?
           ORDER BY hg.created_at DESC LIMIT 50`,
          [target.id]
        );
        const backups = siteIds.length
          ? await safeAll(
              env.DB,
              `SELECT id, website_id, operation, status, started_at, completed_at, size_bytes, error_message, created_at
               FROM backup_logs
               WHERE owner_id = ? OR owner_id = ?
               ORDER BY created_at DESC LIMIT 30`,
              [target.id, target.authSubject]
            )
          : [];
        const paidSubscriptions = await safeAll(
          env.DB,
          `SELECT id, website_id, plan_code, status, billing_cycle, current_period_start, current_period_end,
                  cancel_at_period_end, created_at
           FROM tenant_subscriptions
           WHERE owner_id = ? OR owner_id = ?
           ORDER BY id DESC LIMIT 30`,
          [target.id, target.authSubject]
        );
        const saasTenant = await env.DB.prepare(
          `SELECT id, name, status, created_at FROM tenants WHERE owner_id = ? OR owner_id = ? ORDER BY id ASC LIMIT 1`
        )
          .bind(target.id, target.authSubject)
          .first<{ id: number; name: string; status: string; created_at: string }>()
          .catch(() => null);
        const saasModules = saasTenant
          ? await safeAll(
              env.DB,
              `SELECT module_code, is_enabled, subscribed_at, updated_at FROM saas_tenant_modules WHERE tenant_id = ?`,
              [saasTenant.id]
            )
          : [];
        const saasTrial = await env.DB.prepare(
          `SELECT status, started_at, expires_at, source, updated_at FROM saas_trial_grants WHERE owner_user_id = ? OR owner_user_id = ? LIMIT 1`
        )
          .bind(target.id, target.authSubject)
          .first<Record<string, any>>()
          .catch(() => null);
        const paidPayments = await safeAll(
          env.DB,
          `SELECT id, website_id, plan_code, amount_inr, status, razorpay_order_id, razorpay_payment_id, created_at
           FROM platform_payments
           WHERE owner_id = ? OR owner_id = ?
           ORDER BY id DESC LIMIT 30`,
          [target.id, target.authSubject]
        );
        const targetEntityIds = Array.from(
          new Set([
            target.id,
            target.authSubject,
            ...siteIds,
            ...grants.map((g) => String(g.id)),
            ...domains.map((d) => String(d.id)),
            ...hostingGrants.map((hg) => String(hg.id)),
            ...backups.map((b) => String(b.id)),
            ...(saasTenant ? [`${saasTenant.id}:vcard`, `${saasTenant.id}:qr-loyalty`, `${saasTenant.id}:restaurant-menu`, `${saasTenant.id}:ai-reviews`, `${saasTenant.id}:demo-bookings`] : []),
          ])
        ).filter(Boolean);
        const entityPlaceholders = targetEntityIds.map(() => '?').join(', ');
        const auditLogs = await safeAll(
          env.DB,
          `SELECT id, actor_user_id AS actor_id, action, entity_type AS target_type, entity_id AS target_id,
                  metadata_json AS details_json, created_at
           FROM vv_audit_log
           WHERE metadata_json LIKE ?
              OR metadata_json LIKE ?
              ${targetEntityIds.length ? `OR entity_id IN (${entityPlaceholders})` : ''}
           ORDER BY created_at DESC LIMIT 40`,
          [`%${target.id}%`, `%${target.authSubject}%`, ...targetEntityIds]
        );

        selectedCustomer = {
          profile: target,
          websites: targetSites,
          grants,
          grantHistory,
          domains: domains.map((d) => ({
            ...d,
            cnameTarget: d.dns_target || getCnameTarget(env),
            ...domainKind(String(d.domain_name || '')),
          })),
          hostingGrants,
          backups,
          paidSubscriptions,
          saas: {
            tenant: saasTenant,
            modules: SAAS_MODULES.map((m) => {
              const row = saasModules.find((sm) => sm.module_code === m.code);
              return {
                moduleCode: m.code,
                name: m.name,
                isEnabled: Boolean(row?.is_enabled),
                subscribedAt: row?.subscribed_at || null,
                updatedAt: row?.updated_at || null,
              };
            }),
            trial: saasTrial,
          },
          billingSeparation: {
            paidPaymentsCount: paidPayments.length,
            paidPayments,
            complimentaryPaymentRowsCreated: 0,
            autoRenewConsentNote: 'Complimentary grants never auto-renew or create payments; paid subscriptions require explicit consent.',
          },
          auditLogs,
        };
      }
    }

    return jsonResponse({
      ok: true,
      ownerIdentity: {
        id: auth.user.id,
        email: auth.user.email,
        platformRole: auth.user.platformRole,
        fullUnlockActive: true,
      },
      customers,
      catalog: {
        templates,
        packages,
        hostingPlans,
        saasModules: SAAS_MODULES,
      },
      selectedCustomer,
    });
  } catch (err) {
    console.error('Owner access-management GET failed:', err);
    return errorJson('Unable to load owner access management data.', 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<Record<string, any>>(request);
  if (!body || typeof body.action !== 'string') {
    return errorJson('Action is required.', 400);
  }

  const action = body.action.trim();
  const target = await resolveTargetCustomer(env, {
    customerId: typeof body.customerId === 'string' ? body.customerId.trim() : undefined,
    customerEmail: typeof body.customerEmail === 'string' ? body.customerEmail.trim() : undefined,
    websiteId: typeof body.websiteId === 'string' ? body.websiteId.trim() : undefined,
  });

  if (!target) {
    return errorJson('Customer account not found.', 404);
  }
  if (isPlatformOwnerSelfTarget(target, auth.user.id, auth.user.email || '')) {
    return errorJson(
      'Platform Owner and admin accounts cannot be modified via customer grant actions.',
      403
    );
  }
  if (target.status !== 'active') {
    return errorJson('Customer account is suspended.', 400);
  }

  try {
    if (action === 'grant_access') {
      const accessType = String(body.accessType || 'package').toLowerCase();
      if (!['package', 'template', 'both'].includes(accessType)) {
        return errorJson('accessType must be "package", "template", or "both".', 400);
      }

      const templateId =
        typeof body.templateId === 'string' && body.templateId.trim()
          ? body.templateId.trim().toLowerCase()
          : null;
      if ((accessType === 'template' || accessType === 'both') && !templateId) {
        return errorJson('templateId is required when granting template access.', 400);
      }
      if (templateId && !isTemplatePlanCode(planCodeForTemplate(templateId))) {
        return errorJson('Invalid templateId.', 400);
      }

      const requestedPlanCode =
        typeof body.planCode === 'string' && body.planCode.trim()
          ? body.planCode.trim().toLowerCase()
          : templateId
            ? planCodeForTemplate(templateId)
            : '';
      if (!requestedPlanCode || !isAuthorizedWebsitePackageCode(requestedPlanCode)) {
        return errorJson('Valid planCode is required.', 400);
      }

      const isLifetime = Boolean(body.isLifetime);
      const durationMonths =
        body.durationMonths !== undefined && body.durationMonths !== null && body.durationMonths !== ''
          ? Math.round(Number(body.durationMonths))
          : null;
      const parsedExpiry = parseIsoDateOnly(body.expiryDate);
      if (!isLifetime && !durationMonths && !parsedExpiry) {
        return errorJson('Specify isLifetime=true, durationMonths, or expiryDate.', 400);
      }
      if (durationMonths !== null && (!Number.isFinite(durationMonths) || durationMonths < 1 || durationMonths > 120)) {
        return errorJson('durationMonths must be between 1 and 120.', 400);
      }

      let finalExpiryDate = parsedExpiry;
      if (!isLifetime && !finalExpiryDate && durationMonths) {
        const d = new Date();
        d.setMonth(d.getMonth() + durationMonths);
        finalExpiryDate = d.toISOString().slice(0, 10);
      }
      if (isLifetime) finalExpiryDate = null;

      if (finalExpiryDate && new Date(finalExpiryDate) <= new Date(new Date().toISOString().slice(0, 10))) {
        return errorJson('expiryDate must be in the future.', 400);
      }

      const existingDup = await env.DB.prepare(
        `SELECT scg.id FROM special_customer_grants scg
         JOIN tenant_lifetime_entitlements le ON le.id = scg.entitlement_id
         WHERE scg.customer_user_id = ? AND scg.plan_code = ? AND COALESCE(scg.template_id, '') = ?
           AND scg.status = 'active' AND le.status = 'active'
           AND (scg.is_lifetime = 1 OR scg.expiry_date IS NULL OR scg.expiry_date >= date('now'))
         LIMIT 1`
      )
        .bind(target.id, requestedPlanCode, templateId || '')
        .first<{ id: number }>();
      if (existingDup) {
        return errorJson('An active grant already exists for this customer, plan, and template.', 409);
      }

      const websiteId = await ensureCustomerWebsiteId(
        env,
        target,
        typeof body.websiteId === 'string' ? body.websiteId.trim() : undefined
      );
      const reason = sanitizeText(String(body.reason || 'Granted from Owner Access Control'), 400);
      const paymentRef = `owner_comp_acm_${Date.now()}_${randomHex(4)}`;
      const ent = await provisionLifetimeEntitlement(env, {
        websiteId,
        ownerId: target.id,
        planCode: requestedPlanCode,
        entitlementType: 'owner_comp',
        source: 'owner_access_management',
        sourceReference: target.email,
        paymentId: null,
        paymentReference: paymentRef,
      });
      if (!ent.ok || !ent.entitlementId) {
        return ent.error || errorJson('Failed to provision complimentary entitlement.', 500);
      }

      const insertRes = await env.DB.prepare(
        `INSERT INTO special_customer_grants (
          entitlement_id, customer_user_id, customer_email, granted_by_owner_id, granted_by_owner_email,
          plan_code, template_id, access_type, duration_months, is_lifetime, expiry_date, status, reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
      )
        .bind(
          ent.entitlementId,
          target.id,
          target.email,
          auth.user.id,
          auth.user.email || auth.user.id,
          requestedPlanCode,
          templateId,
          accessType,
          durationMonths,
          isLifetime ? 1 : 0,
          finalExpiryDate,
          reason
        )
        .run();

      const grantId = Number(insertRes.meta?.last_row_id || 0);
      await env.DB.prepare(
        `INSERT INTO special_customer_grant_history
         (grant_id, action, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
         VALUES (?, 'granted', 'active', ?, ?, ?)`
      )
        .bind(
          grantId,
          auth.user.id,
          auth.user.email || auth.user.id,
          JSON.stringify({
            planCode: requestedPlanCode,
            templateId,
            accessType,
            durationMonths,
            isLifetime,
            expiryDate: finalExpiryDate,
            noPaymentRecord: true,
          })
        )
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'OWNER_ACCESS_GRANTED',
        targetType: 'special_customer_grants',
        targetId: String(grantId),
        details: {
          customerUserId: target.id,
          customerEmail: target.email,
          websiteId,
          planCode: requestedPlanCode,
          templateId,
          accessType,
          expiryDate: finalExpiryDate,
          noPaymentRecord: true,
        },
      });

      return jsonResponse({
        ok: true,
        grantId,
        entitlementId: ent.entitlementId,
        websiteId,
        noPaymentRecord: true,
        message: 'Complimentary access granted without creating payment or invoice records.',
      }, 201);
    }

    if (action === 'assign_hosting') {
      const hostingPlanCode = sanitizeText(String(body.hostingPlanCode || ''), 80);
      if (!hostingPlanCode) return errorJson('hostingPlanCode is required.', 400);

      const grantMode = String(body.grantMode || 'free').toLowerCase();
      if (!['free', 'paid', 'manual'].includes(grantMode)) {
        return errorJson('grantMode must be "free", "paid", or "manual".', 400);
      }

      const catalogPlan = await env.DB.prepare(
        `SELECT * FROM hosting_plans_catalog WHERE plan_code = ? LIMIT 1`
      )
        .bind(hostingPlanCode)
        .first<Record<string, any>>();
      if (!catalogPlan) return errorJson('Hosting plan not found in catalog.', 404);

      const websiteId = await ensureCustomerWebsiteId(
        env,
        target,
        typeof body.websiteId === 'string' ? body.websiteId.trim() : undefined
      );
      const domainName = sanitizeText(String(body.domainName || ''), 200).toLowerCase();
      const expiryDate = parseIsoDateOnly(body.expiryDate);
      const explicitAutoRenewConsent = Boolean(body.autoRenewConsent);
      if (grantMode !== 'paid' && explicitAutoRenewConsent) {
        return errorJson('Free or manual hosting grants cannot enable billing auto-renewal.', 400);
      }

      const requiresExternalCreds = Boolean(catalogPlan.requires_provider_credentials);
      const resellerReady = hasResellerClubCredentials(env);
      const providerConfirmed = !requiresExternalCreds ? 1 : 0;

      // Never claim live external hosting provisioning without confirmed provider API action.
      let grantStatus: 'configured' | 'pending' | 'active' | 'unavailable';
      if (!catalogPlan.is_active) {
        grantStatus = 'unavailable';
      } else if (requiresExternalCreds && !resellerReady) {
        grantStatus = grantMode === 'manual' ? 'configured' : 'unavailable';
      } else if (requiresExternalCreds) {
        grantStatus = 'pending';
      } else {
        grantStatus = grantMode === 'paid' && body.paymentVerified !== true ? 'pending' : 'active';
      }

      const storageLimitGb = Math.max(
        0.1,
        Number(body.storageLimitGb || catalogPlan.storage_gb || 0.25)
      );
      const bandwidthLimitGb = Math.max(
        1,
        Number(body.bandwidthLimitGb || catalogPlan.bandwidth_gb || 50)
      );
      const backupEnabled = body.backupEnabled !== false ? 1 : 0;
      const notes = sanitizeText(String(body.notes || ''), 400);

      const res = await env.DB.prepare(
        `INSERT INTO owner_hosting_grants (
          customer_user_id, customer_email, website_id, domain_name, hosting_plan_code,
          grant_mode, status, provider_confirmed, storage_limit_gb, bandwidth_limit_gb,
          backup_enabled, auto_renew, auto_renew_consent_at, expiry_date, notes,
          granted_by_owner_id, granted_by_owner_email, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
      )
        .bind(
          target.id,
          target.email,
          websiteId,
          domainName,
          hostingPlanCode,
          grantMode,
          grantStatus,
          providerConfirmed,
          storageLimitGb,
          bandwidthLimitGb,
          backupEnabled,
          grantMode === 'paid' && explicitAutoRenewConsent ? 1 : 0,
          grantMode === 'paid' && explicitAutoRenewConsent ? new Date().toISOString() : null,
          expiryDate,
          notes,
          auth.user.id,
          auth.user.email || auth.user.id
        )
        .run();

      const hostingGrantId = Number(res.meta?.last_row_id || 0);
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'OWNER_HOSTING_GRANT_CREATED',
        targetType: 'owner_hosting_grants',
        targetId: String(hostingGrantId),
        details: {
          customerUserId: target.id,
          customerEmail: target.email,
          websiteId,
          hostingPlanCode,
          grantMode,
          status: grantStatus,
          providerConfirmed: Boolean(providerConfirmed),
          autoRenew: grantMode === 'paid' && explicitAutoRenewConsent,
          noFakePaymentCreated: grantMode !== 'paid',
        },
      });

      return jsonResponse({
        ok: true,
        hostingGrantId,
        websiteId,
        status: grantStatus,
        providerConfirmed: Boolean(providerConfirmed),
        message:
          grantStatus === 'unavailable'
            ? 'Hosting record saved as unavailable because external hosting provider credentials are not configured.'
            : grantStatus === 'configured'
              ? 'Manual hosting entitlement recorded as configured (no external provider provisioning claimed).'
              : grantStatus === 'pending'
                ? 'Hosting assignment recorded as pending activation/provider confirmation.'
                : 'Platform hosting entitlement activated.',
      }, 201);
    }

    if (action === 'assign_domain') {
      const rawDomain = sanitizeText(String(body.domainName || ''), 253);
      const parsed = normalizeAndValidateDomain(rawDomain, env);
      if (!parsed.valid) return errorJson(parsed.error, 400);

      const domain = parsed.domain;
      const duplicate = await env.DB.prepare(
        `SELECT id, website_id FROM tenant_domains WHERE domain_name = ? OR domain_name = ? LIMIT 1`
      )
        .bind(domain, `www.${domain}`)
        .first<{ id: number; website_id: string }>();
      if (duplicate) {
        return errorJson(`Domain "${domain}" is already assigned to another workspace.`, 409);
      }

      const websiteId = await ensureCustomerWebsiteId(
        env,
        target,
        typeof body.websiteId === 'string' ? body.websiteId.trim() : undefined
      );
      const existingDomains = await env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM tenant_domains WHERE website_id = ? AND status NOT IN ('disconnected', 'rejected')`
      )
        .bind(websiteId)
        .first<{ cnt: number }>();
      const shouldBePrimary = Number(existingDomains?.cnt || 0) === 0 || body.isPrimary === true;
      if (shouldBePrimary) {
        await env.DB.prepare(`UPDATE tenant_domains SET is_primary = 0 WHERE website_id = ?`)
          .bind(websiteId)
          .run();
      }

      const verificationToken = generateVerificationToken();
      const dnsTarget = getCnameTarget(env);
      const registrarName = sanitizeText(
        String(body.registrarName || 'Owner Assigned Custom Domain'),
        100
      );
      const expiryDate = parseIsoDateOnly(body.expiryDate);
      const detectedType = domainKind(domain).domainType;

      const insertRes = await env.DB.prepare(
        `INSERT INTO tenant_domains
          (website_id, owner_id, domain_name, domain_source, registrar_name, status, is_primary,
           www_mode, www_status, dns_verification_status, verification_token, dns_target,
           ssl_status, expiry_date, renewal_date, admin_notes, approved_by, approved_at, created_at, updated_at)
         VALUES (?, ?, ?, 'external_owned', ?, 'pending_dns', ?, ?, ?, 'pending', ?, ?, 'pending', ?, ?, ?, ?, datetime('now'), datetime('now'), datetime('now'))`
      )
        .bind(
          websiteId,
          target.id,
          domain,
          registrarName,
          shouldBePrimary ? 1 : 0,
          detectedType === 'subdomain' ? 'both' : 'redirect_to_root',
          detectedType === 'subdomain' ? 'not_configured' : 'pending',
          verificationToken,
          dnsTarget,
          expiryDate,
          expiryDate,
          sanitizeText(String(body.notes || 'Assigned by Platform Owner'), 300),
          auth.user.id
        )
        .run();

      const domainId = Number(insertRes.meta?.last_row_id || 0);
      await recordDomainEvent(env, {
        domainId,
        websiteId,
        ownerId: target.id,
        eventType: 'domain_assigned_by_owner',
        actorRole: auth.user.platformRole,
        actorId: auth.user.id,
        reason: `Domain ${domain} assigned by Platform Owner (DNS verification pending)`,
        details: { dnsTarget, verificationToken, registrarName },
      });
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'OWNER_DOMAIN_ASSIGNED',
        targetType: 'tenant_domains',
        targetId: String(domainId),
        details: {
          customerUserId: target.id,
          customerEmail: target.email,
          websiteId,
          domain,
          status: 'pending_dns',
        },
      });

      return jsonResponse({
        ok: true,
        domainId,
        websiteId,
        domain,
        status: 'pending_dns',
        dnsVerificationStatus: 'pending',
        sslStatus: 'pending',
        verificationToken,
        dnsTarget,
        message: 'Domain assigned with status pending_dns. Customer/Owner must configure DNS records and run live DNS check.',
      }, 201);
    }

    if (action === 'toggle_saas_module') {
      const moduleCode = sanitizeText(String(body.moduleCode || ''), 60);
      const isEnabled = Boolean(body.isEnabled);
      if (!VALID_SAAS_MODULE_CODES.has(moduleCode)) {
        return errorJson('Valid SaaS moduleCode is required.', 400);
      }

      const tenantId = await resolveOrProvisionSaasTenantId(
        env,
        target.id,
        true,
        target.fullName || target.email
      );
      if (!tenantId) {
        return errorJson('Unable to resolve customer SaaS workspace tenant.', 500);
      }

      const existing = await env.DB.prepare(
        `SELECT id FROM saas_tenant_modules WHERE tenant_id = ? AND module_code = ? LIMIT 1`
      )
        .bind(tenantId, moduleCode)
        .first<{ id: number }>();
      if (existing) {
        await env.DB.prepare(
          `UPDATE saas_tenant_modules
           SET is_enabled = ?, updated_at = datetime('now')
           WHERE tenant_id = ? AND module_code = ?`
        )
          .bind(isEnabled ? 1 : 0, tenantId, moduleCode)
          .run();
      } else {
        await env.DB.prepare(
          `INSERT INTO saas_tenant_modules (tenant_id, module_code, is_enabled, subscribed_at, updated_at)
           VALUES (?, ?, ?, datetime('now'), datetime('now'))`
        )
          .bind(tenantId, moduleCode, isEnabled ? 1 : 0)
          .run();
      }

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'OWNER_SAAS_MODULE_UPDATED',
        targetType: 'saas_tenant_modules',
        targetId: `${tenantId}:${moduleCode}`,
        details: {
          customerUserId: target.id,
          customerEmail: target.email,
          tenantId,
          moduleCode,
          isEnabled,
        },
      });

      return jsonResponse({
        ok: true,
        tenantId,
        moduleCode,
        isEnabled,
        message: `SaaS module "${moduleCode}" ${isEnabled ? 'enabled' : 'disabled'} for ${target.email}.`,
      });
    }

    if (action === 'manage_trial') {
      const trialAction = String(body.trialAction || '').toLowerCase();
      if (!['extend', 'revoke'].includes(trialAction)) {
        return errorJson('trialAction must be "extend" or "revoke".', 400);
      }

      const trialRow = await env.DB.prepare(
        `SELECT id, status, expires_at FROM saas_trial_grants
         WHERE owner_user_id = ? OR owner_user_id = ?
         LIMIT 1`
      )
        .bind(target.id, target.authSubject)
        .first<{ id: number; status: string; expires_at: string }>();

      if (trialAction === 'revoke') {
        if (!trialRow) return errorJson('No trial grant found for customer.', 404);
        await env.DB.prepare(
          `UPDATE saas_trial_grants SET status = 'expired', expires_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`
        )
          .bind(trialRow.id)
          .run();
        await writeAuditLog(env, {
          actorId: auth.user.id,
          actorRole: auth.user.platformRole,
          action: 'OWNER_SAAS_TRIAL_REVOKED',
          targetType: 'saas_trial_grants',
          targetId: String(trialRow.id),
          details: { customerUserId: target.id, customerEmail: target.email },
        });
        return jsonResponse({ ok: true, status: 'expired', message: 'Customer trial expired.' });
      }

      const extraDays = Math.max(1, Math.min(90, Math.round(Number(body.extendDays || 7))));
      const base = trialRow?.expires_at && new Date(trialRow.expires_at) > new Date()
        ? new Date(trialRow.expires_at)
        : new Date();
      base.setUTCDate(base.getUTCDate() + extraDays);
      const nextExpiryIso = base.toISOString();

      if (trialRow) {
        await env.DB.prepare(
          `UPDATE saas_trial_grants SET status = 'active', expires_at = ?, updated_at = datetime('now') WHERE id = ?`
        )
          .bind(nextExpiryIso, trialRow.id)
          .run();
      } else {
        const tenantId = await resolveOrProvisionSaasTenantId(
          env,
          target.id,
          true,
          target.fullName || target.email
        );
        await env.DB.prepare(
          `INSERT INTO saas_trial_grants
            (owner_user_id, tenant_id, status, started_at, expires_at, consumed_at, source, created_at, updated_at)
           VALUES (?, ?, 'active', datetime('now'), ?, datetime('now'), 'owner_grant', datetime('now'), datetime('now'))`
        )
          .bind(target.id, tenantId, nextExpiryIso)
          .run();
      }

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'OWNER_SAAS_TRIAL_EXTENDED',
        targetType: 'saas_trial_grants',
        targetId: target.id,
        details: { customerUserId: target.id, customerEmail: target.email, extraDays, nextExpiryIso },
      });

      return jsonResponse({ ok: true, status: 'active', expiresAt: nextExpiryIso });
    }

    if (action === 'record_backup_snapshot') {
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      if (!websiteId) return errorJson('websiteId is required.', 400);
      const site = await env.DB.prepare(
        `SELECT website_id, owner_id, website_json FROM customer_website_publications
         WHERE website_id = ? AND (owner_id = ? OR owner_id = ?) LIMIT 1`
      )
        .bind(websiteId, target.id, target.authSubject)
        .first<{ website_id: string; owner_id: string; website_json: string }>();
      if (!site) return errorJson('Website not found for customer.', 404);

      const snapshotBytes = new TextEncoder().encode(String(site.website_json || '{}')).length;
      const ins = await env.DB.prepare(
        `INSERT INTO backup_logs
          (website_id, owner_id, operation, status, started_at, completed_at, size_bytes, backup_data_json, created_at)
         VALUES (?, ?, 'backup', 'completed', datetime('now'), datetime('now'), ?, ?, datetime('now'))`
      )
        .bind(site.website_id, site.owner_id, snapshotBytes, site.website_json || '{}')
        .run();

      const backupId = Number(ins.meta?.last_row_id || 0);
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'OWNER_BACKUP_SNAPSHOT_RECORDED',
        targetType: 'backup_logs',
        targetId: String(backupId),
        details: { customerUserId: target.id, websiteId: site.website_id, sizeBytes: snapshotBytes },
      });

      return jsonResponse({ ok: true, backupId, sizeBytes: snapshotBytes }, 201);
    }

    return errorJson('Unsupported access management action.', 400);
  } catch (err) {
    console.error('Owner access-management POST failed:', err);
    return errorJson('Unable to apply owner access change.', 500);
  }
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<Record<string, any>>(request);
  if (!body || typeof body.action !== 'string') {
    return errorJson('Action is required.', 400);
  }

  const action = body.action.trim();
  const reason = sanitizeText(String(body.reason || ''), 400);

  try {
    if (action === 'grant_action') {
      const grantId = Number(body.grantId);
      const op = String(body.operation || '').toLowerCase();
      if (!Number.isInteger(grantId) || grantId <= 0 || !['renew', 'extend', 'revoke'].includes(op)) {
        return errorJson('Valid grantId and operation ("renew", "extend", or "revoke") are required.', 400);
      }

      const grant = await env.DB.prepare(
        `SELECT scg.*, le.status AS entitlement_status
         FROM special_customer_grants scg
         JOIN tenant_lifetime_entitlements le ON le.id = scg.entitlement_id
         WHERE scg.id = ? LIMIT 1`
      )
        .bind(grantId)
        .first<Record<string, any>>();
      if (!grant) return errorJson('Grant not found.', 404);

      const previousStatus = String(grant.status);
      if (op === 'revoke') {
        await env.DB.prepare(
          `UPDATE tenant_lifetime_entitlements SET status = 'revoked', updated_at = datetime('now') WHERE id = ?`
        )
          .bind(grant.entitlement_id)
          .run();
        await env.DB.prepare(
          `UPDATE special_customer_grants
           SET status = 'revoked', revoked_at = datetime('now'), revoked_by = ?, updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(auth.user.id, grantId)
          .run();
        await env.DB.prepare(
          `INSERT INTO special_customer_grant_history
           (grant_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
           VALUES (?, 'revoked', ?, 'revoked', ?, ?, ?)`
        )
          .bind(grantId, previousStatus, auth.user.id, auth.user.email || auth.user.id, JSON.stringify({ reason }))
          .run();
        await writeAuditLog(env, {
          actorId: auth.user.id,
          actorRole: auth.user.platformRole,
          action: 'OWNER_GRANT_REVOKED',
          targetType: 'special_customer_grants',
          targetId: String(grantId),
          details: { customerUserId: grant.customer_user_id, reason },
        });
        return jsonResponse({ ok: true, grantId, status: 'revoked' });
      }

      const months = Math.max(1, Math.min(120, Math.round(Number(body.additionalMonths || body.durationMonths || 6))));
      const explicitExpiry = parseIsoDateOnly(body.newExpiryDate);
      const base =
        op === 'extend' && grant.expiry_date && new Date(String(grant.expiry_date)) > new Date()
          ? new Date(String(grant.expiry_date))
          : new Date();
      base.setMonth(base.getMonth() + months);
      const nextExpiry = explicitExpiry || base.toISOString().slice(0, 10);

      await env.DB.prepare(
        `UPDATE tenant_lifetime_entitlements SET status = 'active', updated_at = datetime('now') WHERE id = ?`
      )
        .bind(grant.entitlement_id)
        .run();
      await env.DB.prepare(
        `UPDATE special_customer_grants
         SET status = 'active', is_lifetime = 0, expiry_date = ?, revoked_at = NULL, revoked_by = NULL, updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(nextExpiry, grantId)
        .run();
      await env.DB.prepare(
        `INSERT INTO special_customer_grant_history
         (grant_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
         VALUES (?, ?, ?, 'active', ?, ?, ?)`
      )
        .bind(
          grantId,
          op === 'extend' ? 'extended' : 'renewed',
          previousStatus,
          auth.user.id,
          auth.user.email || auth.user.id,
          JSON.stringify({ nextExpiry, months, reason })
        )
        .run();
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: op === 'extend' ? 'OWNER_GRANT_EXTENDED' : 'OWNER_GRANT_RENEWED',
        targetType: 'special_customer_grants',
        targetId: String(grantId),
        details: { customerUserId: grant.customer_user_id, nextExpiry, reason },
      });
      return jsonResponse({ ok: true, grantId, status: 'active', expiryDate: nextExpiry });
    }

    if (action === 'hosting_action') {
      const hostingGrantId = Number(body.hostingGrantId);
      const op = String(body.operation || '').toLowerCase();
      if (!Number.isInteger(hostingGrantId) || hostingGrantId <= 0) {
        return errorJson('Valid hostingGrantId is required.', 400);
      }

      const row = await env.DB.prepare(
        `SELECT hg.*, hc.requires_provider_credentials
         FROM owner_hosting_grants hg
         LEFT JOIN hosting_plans_catalog hc ON hc.plan_code = hg.hosting_plan_code
         WHERE hg.id = ? LIMIT 1`
      )
        .bind(hostingGrantId)
        .first<Record<string, any>>();
      if (!row) return errorJson('Hosting grant not found.', 404);

      if (op === 'revoke') {
        await env.DB.prepare(
          `UPDATE owner_hosting_grants SET status = 'revoked', auto_renew = 0, updated_at = datetime('now') WHERE id = ?`
        )
          .bind(hostingGrantId)
          .run();
        await writeAuditLog(env, {
          actorId: auth.user.id,
          actorRole: auth.user.platformRole,
          action: 'OWNER_HOSTING_GRANT_REVOKED',
          targetType: 'owner_hosting_grants',
          targetId: String(hostingGrantId),
          details: { customerUserId: row.customer_user_id, reason },
        });
        return jsonResponse({ ok: true, hostingGrantId, status: 'revoked' });
      }

      if (op === 'activate') {
        if (Boolean(row.requires_provider_credentials) && !Boolean(row.provider_confirmed)) {
          return errorJson(
            'Cannot mark external reseller hosting as active without provider confirmation.',
            409
          );
        }
        await env.DB.prepare(
          `UPDATE owner_hosting_grants SET status = 'active', updated_at = datetime('now') WHERE id = ?`
        )
          .bind(hostingGrantId)
          .run();
        await writeAuditLog(env, {
          actorId: auth.user.id,
          actorRole: auth.user.platformRole,
          action: 'OWNER_HOSTING_GRANT_ACTIVATED',
          targetType: 'owner_hosting_grants',
          targetId: String(hostingGrantId),
          details: { customerUserId: row.customer_user_id, reason },
        });
        return jsonResponse({ ok: true, hostingGrantId, status: 'active' });
      }

      if (op === 'set_expiry' || op === 'update_limits') {
        const nextExpiry = body.expiryDate === null ? null : parseIsoDateOnly(body.expiryDate);
        const nextStorage =
          body.storageLimitGb !== undefined ? Math.max(0.1, Number(body.storageLimitGb)) : Number(row.storage_limit_gb);
        const nextBandwidth =
          body.bandwidthLimitGb !== undefined ? Math.max(1, Number(body.bandwidthLimitGb)) : Number(row.bandwidth_limit_gb);
        const nextBackup = body.backupEnabled !== undefined ? (body.backupEnabled ? 1 : 0) : Number(row.backup_enabled);
        await env.DB.prepare(
          `UPDATE owner_hosting_grants
           SET expiry_date = COALESCE(?, expiry_date),
               storage_limit_gb = ?,
               bandwidth_limit_gb = ?,
               backup_enabled = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(nextExpiry, nextStorage, nextBandwidth, nextBackup, hostingGrantId)
          .run();
        await writeAuditLog(env, {
          actorId: auth.user.id,
          actorRole: auth.user.platformRole,
          action: 'OWNER_HOSTING_GRANT_UPDATED',
          targetType: 'owner_hosting_grants',
          targetId: String(hostingGrantId),
          details: { customerUserId: row.customer_user_id, nextExpiry, nextStorage, nextBandwidth },
        });
        return jsonResponse({ ok: true, hostingGrantId });
      }

      return errorJson('Invalid hosting_action operation.', 400);
    }

    if (action === 'domain_action') {
      const domainId = Number(body.domainId);
      const op = String(body.operation || '').toLowerCase();
      if (!Number.isInteger(domainId) || domainId <= 0 || !['set_primary', 'disconnect', 'update_note'].includes(op)) {
        return errorJson('Valid domainId and operation ("set_primary", "disconnect", "update_note") required.', 400);
      }

      const domainRow = await env.DB.prepare(`SELECT * FROM tenant_domains WHERE id = ? LIMIT 1`)
        .bind(domainId)
        .first<Record<string, any>>();
      if (!domainRow) return errorJson('Domain record not found.', 404);

      if (op === 'set_primary') {
        await env.DB.prepare(`UPDATE tenant_domains SET is_primary = 0 WHERE website_id = ?`)
          .bind(domainRow.website_id)
          .run();
        await env.DB.prepare(`UPDATE tenant_domains SET is_primary = 1, updated_at = datetime('now') WHERE id = ?`)
          .bind(domainId)
          .run();
      } else if (op === 'disconnect') {
        await env.DB.prepare(
          `UPDATE tenant_domains SET status = 'disconnected', is_primary = 0, updated_at = datetime('now') WHERE id = ?`
        )
          .bind(domainId)
          .run();
      } else {
        await env.DB.prepare(
          `UPDATE tenant_domains SET admin_notes = ?, updated_at = datetime('now') WHERE id = ?`
        )
          .bind(sanitizeText(String(body.notes || reason || ''), 300), domainId)
          .run();
      }

      await recordDomainEvent(env, {
        domainId,
        websiteId: String(domainRow.website_id),
        ownerId: String(domainRow.owner_id),
        eventType: `owner_${op}`,
        actorRole: auth.user.platformRole,
        actorId: auth.user.id,
        reason: reason || `Owner performed ${op} on ${domainRow.domain_name}`,
        details: { domain: domainRow.domain_name },
      });
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'OWNER_DOMAIN_UPDATED',
        targetType: 'tenant_domains',
        targetId: String(domainId),
        details: { operation: op, domain: domainRow.domain_name, reason },
      });
      return jsonResponse({ ok: true, domainId, operation: op });
    }

    return errorJson('Unsupported PATCH action.', 400);
  } catch (err) {
    console.error('Owner access-management PATCH failed:', err);
    return errorJson('Unable to update owner access record.', 500);
  }
}
