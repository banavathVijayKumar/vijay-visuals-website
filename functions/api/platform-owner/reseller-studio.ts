// ============================================================================
// GET, POST, PATCH /api/platform-owner/reseller-studio
// VIJAY VISUALS — OWNER WEBSITE RESELLER & WHITE-LABEL BUSINESS SYSTEM
//
// Security & Truthfulness Rules:
// - Strictly requireOwner(request, env) -> only active D1 platform_owner user.
// - Never fakes domain availability, domain registration, hosting activation,
//   SSL, backups, invoices, or payments.
// - Customer retains legal domain registrant ownership & data portability.
// - Complimentary grants/deals NEVER create fake platform_payments or invoices.
// - Auto-renewal is strictly opt-in with explicit recorded customer consent.
// - Every mutation writes to vv_audit_log.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  AUTHORIZED_WEBSITE_PACKAGE_CODES,
  isAuthorizedWebsitePackageCode,
  isTemplatePlanCode,
  planCodeForTemplate,
} from '../_planTiers';
import {
  CloudflareEnv,
  PagesContext,
  errorJson,
  getCnameTarget,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  randomHex,
  sanitizeText,
  toSlug,
  writeAuditLog,
} from '../_shared';
import { getPlatformGstConfig } from '../_gst';
import { provisionInvitedShopCustomer } from '../auth/_supabaseAdmin';
import { getPaymentReadiness, resolveRefundPolicyApproval } from '../payments/_readiness';
import { getRazorpayPreviewStatus } from '../razorpay/_shared';
import { isMissingTableError, provisionLifetimeEntitlement } from '../_tenantAccess';
import {
  domainKind,
  generateVerificationToken,
  normalizeAndValidateDomain,
  recordDomainEvent,
} from '../domains/_helpers';
import {
  getResellerClubCredentialsStatus,
  resellerClubDomainProvider,
} from '../reseller/_domainProvider';
import { resellerClubHostingProvider } from '../reseller/_hostingProvider';
import { TEMPLATES_DATA } from '../../../src/lib/templatesData';

const ALL_RESELLER_TEMPLATES = [
  ...TEMPLATES_DATA.map((t) => ({
    id: t.id,
    name: t.name,
    category: t.category,
    badge: t.badge,
    description: t.description,
    accentColor: t.accent_color,
    demoSlug: t.demo_slug,
    features: t.features,
  })),
  {
    id: 'cinebharat-premium',
    name: 'CineBharat – Premium Movie & Entertainment Portal',
    category: 'Film & Entertainment Portal',
    badge: 'Premium Portal',
    description: 'White-label cinema, OTT, reviews and entertainment portal.',
    accentColor: '#D4AF37',
    demoSlug: 'cinebharat-demo',
    features: ['Movie database', 'OTT calendar', '0-10 Reviews', '7-Role RBAC'],
  },
];

const TEMPLATE_BY_ID = new Map(ALL_RESELLER_TEMPLATES.map((t) => [t.id, t]));

interface AddonLineItem {
  name: string;
  amountInr: number;
}

function parseIsoDateOnly(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function clampNonNegInt(raw: unknown, max = 10_000_000): number {
  const n = Math.round(Number(raw || 0));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, n);
}

function parseAddons(raw: unknown): { items: AddonLineItem[]; totalInr: number } {
  if (!Array.isArray(raw)) return { items: [], totalInr: 0 };
  const items: AddonLineItem[] = [];
  let totalInr = 0;
  for (const entry of raw.slice(0, 20)) {
    if (!entry || typeof entry !== 'object') continue;
    const name = sanitizeText((entry as any).name || '', 120);
    const amountInr = clampNonNegInt((entry as any).amountInr, 5_000_000);
    if (!name) continue;
    items.push({ name, amountInr });
    totalInr += amountInr;
  }
  return { items, totalInr };
}

function parseJsonSafe<T = Record<string, any>>(raw: unknown, fallback: T): T {
  try {
    if (!raw || typeof raw !== 'string') return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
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

async function resolveCustomerRow(
  db: NonNullable<CloudflareEnv['DB']>,
  input: { customerId?: string; customerEmail?: string }
): Promise<{
  id: string;
  auth_subject: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
} | null> {
  if (input.customerId) {
    const byId = await db
      .prepare(
        `SELECT id, auth_subject, email, COALESCE(full_name, '') AS full_name, role, status
         FROM vv_users WHERE id = ? OR auth_subject = ? LIMIT 1`
      )
      .bind(input.customerId, input.customerId)
      .first<Record<string, any>>();
    if (byId) return byId as any;
  }
  if (input.customerEmail) {
    const byEmail = await db
      .prepare(
        `SELECT id, auth_subject, email, COALESCE(full_name, '') AS full_name, role, status
         FROM vv_users WHERE LOWER(email) = LOWER(?) LIMIT 1`
      )
      .bind(input.customerEmail.trim())
      .first<Record<string, any>>();
    if (byEmail) return byEmail as any;
  }
  return null;
}

function computeDealFinancials(body: Record<string, any>) {
  const basePackageInr = clampNonNegInt(body.basePackageInr);
  const designChargeInr = clampNonNegInt(body.designChargeInr);
  const developmentChargeInr = clampNonNegInt(body.developmentChargeInr);
  const domainChargeInr = clampNonNegInt(body.domainChargeInr);
  const hostingChargeInr = clampNonNegInt(body.hostingChargeInr);
  const maintenanceChargeInr = clampNonNegInt(body.maintenanceChargeInr);
  const addons = parseAddons(body.addons);
  const grossInr =
    basePackageInr +
    designChargeInr +
    developmentChargeInr +
    domainChargeInr +
    hostingChargeInr +
    maintenanceChargeInr +
    addons.totalInr;
  const discountInr = Math.min(grossInr, clampNonNegInt(body.discountInr));
  const sellingPriceInr = Math.max(0, grossInr - discountInr);
  const actualDomainCostInr = clampNonNegInt(body.actualDomainCostInr);
  const actualHostingCostInr = clampNonNegInt(body.actualHostingCostInr);
  const estimatedMarginInr = sellingPriceInr - actualDomainCostInr - actualHostingCostInr;

  return {
    basePackageInr,
    designChargeInr,
    developmentChargeInr,
    domainChargeInr,
    hostingChargeInr,
    maintenanceChargeInr,
    addons,
    discountInr,
    sellingPriceInr,
    actualDomainCostInr,
    actualHostingCostInr,
    estimatedMarginInr,
  };
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    const db = env.DB;
    const url = new URL(request.url);
    const search = sanitizeText(url.searchParams.get('search') || '', 120).toLowerCase();

    const [
      customers,
      publications,
      deals,
      invoices,
      domains,
      domainMeta,
      hostingGrants,
      hostingAccounts,
      hostingPlans,
      domainPricingRules,
      memberships,
      payments,
      auditLogs,
      gstConfig,
      refundPolicyApproved,
    ] = await Promise.all([
      safeAll(
        db,
        `SELECT id, auth_subject, email, COALESCE(full_name, '') AS full_name, role, status, created_at
         FROM vv_users
         WHERE role = 'customer'
         ORDER BY created_at DESC LIMIT 200`
      ),
      safeAll(
        db,
        `SELECT rowid AS tenant_row_id, website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
         FROM customer_website_publications
         ORDER BY updated_at DESC LIMIT 250`
      ),
      safeAll(db, `SELECT * FROM owner_reseller_deals ORDER BY updated_at DESC LIMIT 250`),
      safeAll(db, `SELECT * FROM owner_reseller_invoices ORDER BY issued_at DESC LIMIT 250`),
      safeAll(
        db,
        `SELECT id, website_id, owner_id, domain_name, domain_source, registrar_name, status, is_primary,
                www_mode, dns_verification_status, verification_token, dns_target, ssl_status,
                ssl_issuer, ssl_expires_at, expiry_date, renewal_date, auto_renew, last_error, created_at, updated_at
         FROM tenant_domains ORDER BY is_primary DESC, created_at DESC LIMIT 300`
      ),
      safeAll(db, `SELECT * FROM tenant_domain_reseller_meta LIMIT 300`),
      safeAll(
        db,
        `SELECT hg.*, COALESCE(hc.name, hg.hosting_plan_code) AS plan_name, hc.provider_key
         FROM owner_hosting_grants hg
         LEFT JOIN hosting_plans_catalog hc ON hc.plan_code = hg.hosting_plan_code
         ORDER BY hg.created_at DESC LIMIT 300`
      ),
      safeAll(db, `SELECT * FROM tenant_hosting_accounts ORDER BY updated_at DESC LIMIT 300`),
      safeAll(
        db,
        `SELECT plan_code, name, provider_key, hosting_type, billing_cycle, storage_gb, bandwidth_gb,
                email_accounts_limit, databases_limit, ssl_included, backup_frequency,
                wholesale_initial_inr, wholesale_renewal_inr, customer_initial_inr, customer_renewal_inr,
                is_active, requires_provider_credentials
         FROM hosting_plans_catalog ORDER BY customer_initial_inr ASC`
      ),
      safeAll(
        db,
        `SELECT item_code, display_name, wholesale_initial_inr, wholesale_renewal_inr,
                customer_initial_price_inr, customer_renewal_price_inr, is_active
         FROM reseller_commission_rules WHERE rule_scope = 'domain_tld' ORDER BY customer_initial_price_inr ASC`
      ),
      safeAll(
        db,
        `SELECT website_id, user_id, email, role, status, invited_by, created_at
         FROM tenant_memberships WHERE status = 'active' LIMIT 400`
      ),
      safeAll(
        db,
        `SELECT id, website_id, owner_id, purpose, plan_code, plan_name, amount_inr, gst_amount_inr,
                status, razorpay_order_id, razorpay_payment_id, paid_at, created_at
         FROM platform_payments ORDER BY id DESC LIMIT 300`
      ),
      safeAll(
        db,
        `SELECT id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at
         FROM vv_audit_log
         WHERE action LIKE 'RESELLER_%' OR action LIKE 'OWNER_%' OR action LIKE 'DOMAIN_%'
         ORDER BY created_at DESC LIMIT 80`
      ),
      getPlatformGstConfig(env),
      resolveRefundPolicyApproval(env),
    ]);

    const rcStatus = getResellerClubCredentialsStatus(env);
    const rzpStatus = getRazorpayPreviewStatus(env);
    const readiness = getPaymentReadiness(env);

    const dealByWebsite = new Map(deals.map((d) => [String(d.website_id), d]));
    const domainMetaById = new Map(domainMeta.map((m) => [Number(m.domain_id), m]));

    const websites = publications
      .map((p) => {
        const websiteId = String(p.website_id);
        const siteJson = parseJsonSafe<Record<string, any>>(p.website_json, {});
        const deal = dealByWebsite.get(websiteId) || null;
        const ownerUser =
          customers.find(
            (c) => c.id === p.owner_id || c.auth_subject === p.owner_id
          ) || null;
        const siteDomains: Array<Record<string, any>> = domains
          .filter((d) => d.website_id === websiteId)
          .map((d) => ({
            ...d,
            domain_name: String(d.domain_name || ''),
            cnameTarget: d.dns_target || getCnameTarget(env),
            resellerMeta: domainMetaById.get(Number(d.id)) || null,
            ...domainKind(String(d.domain_name || '')),
          }));
        const siteHostingGrants = hostingGrants.filter((h) => h.website_id === websiteId);
        const siteHostingAccounts = hostingAccounts.filter((h) => h.website_id === websiteId);
        const siteMembers = memberships.filter((m) => m.website_id === websiteId);
        const siteInvoices = invoices.filter((inv) => inv.website_id === websiteId);
        const sitePayments = payments.filter((pay) => pay.website_id === websiteId);

        return {
          tenantRowId: Number(p.tenant_row_id || 0),
          websiteId,
          publicSlug: String(p.public_slug),
          businessName: String(p.business_name),
          status: String(p.status),
          publishedAt: p.published_at ? String(p.published_at) : null,
          createdAt: String(p.created_at || ''),
          updatedAt: String(p.updated_at || ''),
          templateId: String(siteJson.templateId || 'custom-business'),
          templateName:
            TEMPLATE_BY_ID.get(String(siteJson.templateId || ''))?.name ||
            String(siteJson.template?.name || siteJson.templateId || 'Custom'),
          primaryColor: String(siteJson.primaryColor || '#D4AF37'),
          accentColor: String(siteJson.accentColor || '#0D0D14'),
          ownerId: String(p.owner_id),
          customer: ownerUser
            ? {
                id: String(ownerUser.id),
                authSubject: String(ownerUser.auth_subject),
                email: String(ownerUser.email),
                fullName: String(ownerUser.full_name || ''),
                status: String(ownerUser.status || 'active'),
              }
            : deal
              ? {
                  id: String(deal.customer_user_id),
                  authSubject: String(deal.customer_user_id),
                  email: String(deal.customer_email),
                  fullName: '',
                  status: 'active',
                }
              : null,
          deal: deal
            ? {
                ...deal,
                addons: parseJsonSafe<AddonLineItem[]>(deal.addons_json, []),
                customerEditAccess: Boolean(deal.customer_edit_access),
                customerPublishPermission: Boolean(deal.customer_publish_permission),
                autoRenew: Boolean(deal.auto_renew),
              }
            : null,
          domains: siteDomains,
          hostingGrants: siteHostingGrants,
          hostingAccounts: siteHostingAccounts,
          memberships: siteMembers,
          invoices: siteInvoices,
          payments: sitePayments,
        };
      })
      .filter((w) => {
        if (!search) return true;
        return (
          w.businessName.toLowerCase().includes(search) ||
          w.publicSlug.toLowerCase().includes(search) ||
          (w.customer?.email || '').toLowerCase().includes(search) ||
          w.domains.some((d) => String(d.domain_name || '').toLowerCase().includes(search))
        );
      });

    return jsonResponse({
      ok: true,
      ownerUnlockActive: true,
      templates: ALL_RESELLER_TEMPLATES,
      customers: customers.map((c) => ({
        id: String(c.id),
        authSubject: String(c.auth_subject),
        email: String(c.email).toLowerCase(),
        fullName: String(c.full_name || ''),
        status: String(c.status || 'active'),
        createdAt: String(c.created_at || ''),
      })),
      websites,
      hostingCatalog: hostingPlans.map((h) => ({
        ...h,
        requiresProviderCredentials: Boolean(h.requires_provider_credentials),
        isActive: Boolean(h.is_active),
        providerConfigured:
          !h.requires_provider_credentials || resellerClubHostingProvider.isConfigured(env),
      })),
      domainTldPricing: domainPricingRules,
      providers: {
        resellerClub: rcStatus,
        razorpay: {
          mode: rzpStatus.mode,
          configured: rzpStatus.configured,
          keyIdPrefix: rzpStatus.keyIdPrefix,
          refundPolicyApproved,
          readyForTestPayments: readiness.readyForTestPayments,
          readyForLivePayments:
            refundPolicyApproved &&
            readiness.merchantApprovalVerified &&
            readiness.livePaymentAuthorizationVerified,
          message: rzpStatus.message,
        },
        gst: {
          registrationStatus: gstConfig.registrationStatus,
          taxRatePercent: gstConfig.taxRatePercent,
        },
      },
      auditLogs,
    });
  } catch (err) {
    console.error('GET /api/platform-owner/reseller-studio failed:', err);
    return errorJson('Unable to load reseller control center.', 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const db = env.DB;
  const body = await parseJsonBody<Record<string, any>>(request);
  if (!body || typeof body.action !== 'string') {
    return errorJson('Action is required.', 400);
  }

  const action = body.action.trim();

  try {
    // ------------------------------------------------------------------------
    // 1. Create / Provision Customer Account
    // ------------------------------------------------------------------------
    if (action === 'create_customer_account') {
      const email = sanitizeText(String(body.email || ''), 200).trim().toLowerCase();
      const fullName = sanitizeText(String(body.fullName || ''), 120).trim();
      const rawPhone = sanitizeText(String(body.phone || ''), 24).trim();
      const cleanPhoneDigits = rawPhone.replace(/\D/g, '');

      if (typeof body.password === 'string' && body.password.trim().length > 0) {
        return errorJson(
          'Do not submit customer passwords. Customers must verify their own email and set their own password via the secure invite/reset link.',
          400
        );
      }
      if (body.customerConsent !== true) {
        return errorJson(
          'Explicit customer consent is required before creating an account.',
          400
        );
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return errorJson('Valid customer email is required.', 400);
      }
      if (!fullName || fullName.length < 2) {
        return errorJson('Customer full name is required.', 400);
      }
      if (
        rawPhone &&
        (cleanPhoneDigits.length < 10 ||
          cleanPhoneDigits.length > 15 ||
          /^(\d)\1+$/.test(cleanPhoneDigits))
      ) {
        return errorJson('Phone number must contain 10–15 valid digits.', 400);
      }

      // Guard against targeting Platform Owner or admin accounts
      if (auth.user.email && email === auth.user.email.toLowerCase()) {
        return errorJson('Cannot create a customer account using Platform Owner email.', 403);
      }

      const existingD1 = await db
        .prepare(
          `SELECT id, auth_subject, email, full_name, role, status FROM vv_users WHERE LOWER(email) = LOWER(?) LIMIT 1`
        )
        .bind(email)
        .first<Record<string, any>>();

      if (existingD1) {
        if (String(existingD1.role) !== 'customer') {
          return errorJson('This email belongs to a privileged admin/staff account.', 403);
        }
        return errorJson(
          'A customer account already exists for this email. Select the existing customer instead.',
          409
        );
      }

      const consentAt = new Date().toISOString();
      const whatsappConsent = body.whatsappConsent === true;
      let originUrl = '';
      try {
        originUrl = new URL(request.url).origin + '/';
      } catch {}

      const supaRes = await provisionInvitedShopCustomer(
        env,
        {
          email,
          fullName,
          phone: cleanPhoneDigits,
          redirectTo: originUrl,
          customerConsentAt: consentAt,
          whatsappConsent,
        },
        { requestOrHost: request }
      );
      if (!supaRes.ok) {
        if (supaRes.code === 'ACCOUNT_ALREADY_EXISTS') {
          return errorJson(
            'A Supabase Auth user already exists for this email. Have the customer sign in or use Forgot Password.',
            409
          );
        }
        return errorJson(
          `Unable to send customer email invite (${supaRes.code}). Account was not created.`,
          supaRes.status
        );
      }

      const resolvedUserId = supaRes.userId;
      await db
        .prepare(
          `INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status, created_at, updated_at)
           VALUES (?, 'supabase', ?, ?, ?, 'customer', 'active', datetime('now'), datetime('now'))`
        )
        .bind(resolvedUserId, resolvedUserId, email, fullName)
        .run();

      if (cleanPhoneDigits) {
        try {
          await db
            .prepare(
              `INSERT INTO customer_addresses
               (user_id, label, recipient_name, phone, address_line1, city, state, pincode, is_default)
               VALUES (?, 'Primary', ?, ?, '', '', '', '', 1)`
            )
            .bind(resolvedUserId, fullName, cleanPhoneDigits)
            .run();
        } catch {}
      }

      // Sync or promote CRM lead with the exact Supabase Auth UID so CRM and Auth never mismatch
      const leadKey = `uid:${resolvedUserId}`;
      const consentNote = sanitizeText(
        String(body.consentNote || `Account & onboarding consent recorded at ${consentAt}`),
        240
      );
      try {
        const abandonedKey = `abandoned:${email}`;
        const priorLead = await db
          .prepare(
            `SELECT collected_phone, collected_whatsapp, contact_status, follow_up_date,
                    last_contacted_at, business_intake_json
             FROM owner_customer_crm WHERE lead_key = ? LIMIT 1`
          )
          .bind(abandonedKey)
          .first<Record<string, any>>();
        const mergedPhone = cleanPhoneDigits || String(priorLead?.collected_phone || '');
        const mergedWhatsapp = cleanPhoneDigits || String(priorLead?.collected_whatsapp || '');
        const mergedContactStatus =
          priorLead?.contact_status && String(priorLead.contact_status) !== 'new_lead'
            ? String(priorLead.contact_status)
            : 'contacted';
        const mergedFollowUp = priorLead?.follow_up_date ? String(priorLead.follow_up_date) : null;
        const mergedLastContacted = priorLead?.last_contacted_at
          ? String(priorLead.last_contacted_at)
          : null;
        const mergedIntake = priorLead?.business_intake_json
          ? String(priorLead.business_intake_json)
          : '{}';

        await db
          .prepare(
            `UPDATE owner_customer_crm_notes
             SET lead_key = ?, customer_user_id = ?
             WHERE lead_key = ?`
          )
          .bind(leadKey, resolvedUserId, abandonedKey)
          .run();
        await db
          .prepare(`DELETE FROM owner_customer_crm WHERE lead_key = ?`)
          .bind(abandonedKey)
          .run();
        await db
          .prepare(
            `INSERT INTO owner_customer_crm (
               lead_key, customer_user_id, customer_email, customer_name,
               collected_phone, collected_whatsapp, whatsapp_consent, whatsapp_consent_note,
               contact_status, follow_up_date, last_contacted_at, business_intake_json,
               updated_by_owner_id, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
             ON CONFLICT(lead_key) DO UPDATE SET
               customer_user_id = excluded.customer_user_id,
               customer_email = excluded.customer_email,
               customer_name = excluded.customer_name,
               collected_phone = CASE WHEN excluded.collected_phone != '' THEN excluded.collected_phone ELSE owner_customer_crm.collected_phone END,
               collected_whatsapp = CASE WHEN excluded.collected_whatsapp != '' THEN excluded.collected_whatsapp ELSE owner_customer_crm.collected_whatsapp END,
               whatsapp_consent = excluded.whatsapp_consent,
               whatsapp_consent_note = excluded.whatsapp_consent_note,
               follow_up_date = COALESCE(excluded.follow_up_date, owner_customer_crm.follow_up_date),
               last_contacted_at = COALESCE(excluded.last_contacted_at, owner_customer_crm.last_contacted_at),
               business_intake_json = CASE WHEN owner_customer_crm.business_intake_json = '{}' THEN excluded.business_intake_json ELSE owner_customer_crm.business_intake_json END,
               updated_by_owner_id = excluded.updated_by_owner_id,
               updated_at = datetime('now')`
          )
          .bind(
            leadKey,
            resolvedUserId,
            email,
            fullName,
            mergedPhone,
            mergedWhatsapp,
            whatsappConsent ? 1 : 0,
            consentNote,
            mergedContactStatus,
            mergedFollowUp,
            mergedLastContacted,
            mergedIntake,
            auth.user.id
          )
          .run();
        await db
          .prepare(
            `INSERT INTO owner_customer_crm_notes
             (lead_key, customer_user_id, channel, outcome, note, created_by_owner_id, created_by_owner_email)
             VALUES (?, ?, 'system', 'account_invited', ?, ?, ?)`
          )
          .bind(
            leadKey,
            resolvedUserId,
            `Invited customer to verify email & set password. Consent recorded (${consentAt}).`,
            auth.user.id,
            auth.user.email || auth.user.id
          )
          .run();
      } catch {}

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'RESELLER_CUSTOMER_CREATED',
        targetType: 'vv_users',
        targetId: resolvedUserId,
        details: {
          email,
          supabaseUserId: resolvedUserId,
          emailVerified: false,
          inviteEmailSent: true,
          customerConsent: true,
          customerConsentAt: consentAt,
          whatsappConsent,
          phoneValid: Boolean(cleanPhoneDigits),
        },
      });

      return jsonResponse(
        {
          ok: true,
          created: true,
          supabaseProvisioned: true,
          emailVerified: false,
          inviteEmailSent: true,
          customer: {
            id: resolvedUserId,
            authSubject: resolvedUserId,
            email,
            fullName,
            status: 'active',
          },
          message:
            'Customer account created & invite sent. Email remains unverified until customer clicks their inbox verification link and sets their own password.',
        },
        201
      );
    }

    // ------------------------------------------------------------------------
    // 2. Create Website for Customer (Central Workflow)
    // ------------------------------------------------------------------------
    if (action === 'create_customer_website') {
      const customer = await resolveCustomerRow(db, {
        customerId: typeof body.customerId === 'string' ? body.customerId.trim() : undefined,
        customerEmail:
          typeof body.customerEmail === 'string' ? body.customerEmail.trim() : undefined,
      });
      if (!customer) return errorJson('Customer account not found.', 404);
      if (customer.role !== 'customer') {
        return errorJson('Target account must have role "customer".', 403);
      }

      const businessName = sanitizeText(String(body.businessName || ''), 120).trim();
      if (!businessName || businessName.length < 2) {
        return errorJson('Business name is required (min 2 characters).', 400);
      }

      const templateId = sanitizeText(String(body.templateId || 'grocery-store'), 80)
        .trim()
        .toLowerCase();
      const tpl = TEMPLATE_BY_ID.get(templateId);
      if (!tpl) {
        return errorJson('Selected template does not exist in the 49-template catalog.', 400);
      }

      const requestedSlug = toSlug(String(body.slug || businessName));
      const slug = requestedSlug.length >= 2 ? requestedSlug.slice(0, 70) : `site-${randomHex(3)}`;
      const existingSlug = await db
        .prepare(`SELECT website_id FROM customer_website_publications WHERE public_slug = ? LIMIT 1`)
        .bind(slug)
        .first<{ website_id: string }>();
      if (existingSlug) {
        return errorJson(`URL slug "${slug}" is already in use. Choose another slug.`, 409);
      }

      const existingCustSite = await db
        .prepare(
          `SELECT website_id FROM customer_website_publications
           WHERE owner_id = ? AND LOWER(business_name) = LOWER(?) LIMIT 1`
        )
        .bind(customer.id, businessName)
        .first<{ website_id: string }>();
      if (existingCustSite) {
        return errorJson(`Customer already has a website named "${businessName}". Duplicate websites are prevented.`, 409);
      }

      const websiteId = `web_${randomHex(10)}`;
      const primaryColor = /^#[0-9a-fA-F]{3,8}$/.test(String(body.primaryColor || ''))
        ? String(body.primaryColor)
        : tpl.accentColor || '#D4AF37';
      const accentColor = /^#[0-9a-fA-F]{3,8}$/.test(String(body.accentColor || ''))
        ? String(body.accentColor)
        : '#0D0D14';
      const tagline = sanitizeText(String(body.tagline || tpl.description), 240);
      const description = sanitizeText(String(body.description || tpl.description), 1000);
      const phone = sanitizeText(String(body.phone || ''), 30);
      const whatsapp = sanitizeText(String(body.whatsapp || ''), 30);
      const address = sanitizeText(String(body.address || ''), 280);
      const billingCycle = ['one_time', 'monthly', 'yearly'].includes(String(body.billingCycle || ''))
        ? String(body.billingCycle)
        : 'one_time';
      const packageName = sanitizeText(
        String(body.packageName || `${tpl.name} — Custom Package`),
        140
      );
      const publishNow = Boolean(body.publishNow);
      const customerEditAccess = body.customerEditAccess !== false ? 1 : 0;
      const customerPublishPermission = body.customerPublishPermission !== false ? 1 : 0;
      const paymentMode = ['complimentary', 'razorpay', 'manual_external'].includes(
        String(body.paymentMode || '')
      )
        ? String(body.paymentMode)
        : 'complimentary';

      const fin = computeDealFinancials(body);
      const autoRenew =
        billingCycle !== 'one_time' &&
        paymentMode === 'razorpay' &&
        Boolean(body.autoRenewConsent)
          ? 1
          : 0;
      if (paymentMode === 'complimentary' && Boolean(body.autoRenewConsent)) {
        return errorJson('Complimentary packages cannot enable auto-renewal.', 400);
      }

      const websiteJson = JSON.stringify({
        businessName,
        name: businessName,
        category: tpl.category.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        templateId: tpl.id,
        template: {
          id: tpl.id,
          name: tpl.name,
          features: tpl.features,
        },
        tagline,
        heroHeadline: businessName,
        heroSubheadline: tagline,
        ctaText: 'Explore Services',
        description,
        logoText: businessName.slice(0, 8).toUpperCase() || 'VV',
        primaryColor,
        themeColor: primaryColor,
        accentColor,
        fontFamily: sanitizeText(String(body.fontFamily || 'Cinzel'), 60),
        phone,
        whatsapp,
        address,
        currency: 'INR',
        language: 'en',
        timezone: 'Asia/Kolkata',
        planTier: 'website_only',
        sectionOrder: ['hero', 'catalog', 'gallery', 'booking', 'contact'],
      });

      const status = publishNow ? 'published' : 'unpublished';
      const publishedAt = publishNow ? new Date().toISOString() : '';

      const insertSite = await db
        .prepare(
          `INSERT INTO customer_website_publications
           (website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
        )
        .bind(websiteId, customer.id, slug, businessName, websiteJson, status, publishedAt)
        .run();

      const tenantRowId =
        Number(insertSite.meta?.last_row_id || 0) ||
        Number(
          (
            await db
              .prepare(`SELECT rowid AS rid FROM customer_website_publications WHERE website_id = ? LIMIT 1`)
              .bind(websiteId)
              .first<{ rid: number }>()
          )?.rid || 0
        );

      // Grant customer isolated website-specific editing membership
      if (customerEditAccess) {
        try {
          await db
            .prepare(
              `INSERT OR IGNORE INTO tenant_memberships
               (website_id, user_id, email, role, status, invited_by, created_at, updated_at)
               VALUES (?, ?, ?, 'business_owner', 'active', ?, datetime('now'), datetime('now'))`
            )
            .bind(websiteId, customer.id, customer.email.toLowerCase(), auth.user.id)
            .run();
        } catch {
          // Optional if older fixture omits tenant_memberships
        }
      }

      // Grant durable complimentary entitlement ONLY when complimentary OR explicitly unlocked by Owner
      if (paymentMode === 'complimentary' || body.unlockImmediately === true) {
        const planCode = isAuthorizedWebsitePackageCode(String(body.entitlementPlanCode || ''))
          ? String(body.entitlementPlanCode).toLowerCase()
          : 'business-website';
        const ent = await provisionLifetimeEntitlement(env, {
          websiteId,
          ownerId: customer.id,
          planCode,
          entitlementType: 'owner_comp',
          source: 'owner_reseller_studio',
          sourceReference: customer.email,
          paymentId: null,
          paymentReference: `owner_reseller_${Date.now()}_${randomHex(4)}`,
        });
        if (ent.ok && ent.entitlementId) {
          await db
            .prepare(
              `INSERT INTO special_customer_grants
               (entitlement_id, customer_user_id, customer_email, granted_by_owner_id, granted_by_owner_email,
                plan_code, template_id, access_type, is_lifetime, expiry_date, status, reason)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'both', ?, ?, 'active', ?)`
            )
            .bind(
              ent.entitlementId,
              customer.id,
              customer.email.toLowerCase(),
              auth.user.id,
              auth.user.email || auth.user.id,
              planCode,
              tpl.id,
              parseIsoDateOnly(body.expiryDate) ? 0 : 1,
              parseIsoDateOnly(body.expiryDate),
              sanitizeText(String(body.notes || 'Created via Owner Reseller Studio'), 400)
            )
            .run();
        }
      }

      const dealNumber = `VV-DEAL-${Date.now().toString(36).toUpperCase()}-${randomHex(2).toUpperCase()}`;
      const paymentStatus =
        paymentMode === 'complimentary' ? 'complimentary' : 'unpaid';

      const dealRes = await db
        .prepare(
          `INSERT INTO owner_reseller_deals (
            deal_number, website_id, customer_user_id, customer_email, template_id, package_name,
            billing_cycle, base_package_inr, design_charge_inr, development_charge_inr,
            domain_charge_inr, hosting_charge_inr, maintenance_charge_inr,
            addons_json, addons_total_inr, discount_inr, selling_price_inr,
            actual_domain_cost_inr, actual_hosting_cost_inr, estimated_margin_inr,
            payment_mode, payment_status, auto_renew, auto_renew_consent_at, auto_renew_consent_note,
            renewal_date, expiry_date, customer_edit_access, customer_publish_permission,
            deal_status, notes, created_by_owner_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, datetime('now'), datetime('now'))`
        )
        .bind(
          dealNumber,
          websiteId,
          customer.id,
          customer.email.toLowerCase(),
          tpl.id,
          packageName,
          billingCycle,
          fin.basePackageInr,
          fin.designChargeInr,
          fin.developmentChargeInr,
          fin.domainChargeInr,
          fin.hostingChargeInr,
          fin.maintenanceChargeInr,
          JSON.stringify(fin.addons.items),
          fin.addons.totalInr,
          fin.discountInr,
          fin.sellingPriceInr,
          fin.actualDomainCostInr,
          fin.actualHostingCostInr,
          fin.estimatedMarginInr,
          paymentMode,
          paymentStatus,
          autoRenew,
          autoRenew ? new Date().toISOString() : null,
          autoRenew ? sanitizeText(String(body.autoRenewConsentNote || 'Customer consented'), 240) : '',
          parseIsoDateOnly(body.renewalDate),
          parseIsoDateOnly(body.expiryDate),
          customerEditAccess,
          customerPublishPermission,
          sanitizeText(String(body.notes || ''), 500),
          auth.user.id
        )
        .run();

      const dealId = Number(dealRes.meta?.last_row_id || 0);
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'RESELLER_WEBSITE_CREATED',
        targetType: 'customer_website_publications',
        targetId: websiteId,
        details: {
          customerUserId: customer.id,
          templateId: tpl.id,
          slug,
          dealId,
          dealNumber,
          sellingPriceInr: fin.sellingPriceInr,
          paymentMode,
          noFakePaymentCreated: true,
        },
      });

      return jsonResponse(
        {
          ok: true,
          websiteId,
          tenantRowId,
          publicSlug: slug,
          dealId,
          dealNumber,
          sellingPriceInr: fin.sellingPriceInr,
          estimatedMarginInr: fin.estimatedMarginInr,
          status,
          message: 'Customer website draft & resale deal created. Open in Website Builder to customize everything.',
        },
        201
      );
    }

    // ------------------------------------------------------------------------
    // 3. Real Domain Availability Check (never fakes availability)
    // ------------------------------------------------------------------------
    if (action === 'check_domain_availability') {
      const rawQuery = sanitizeText(String(body.query || ''), 120).toLowerCase();
      const label = toSlug(rawQuery.replace(/\.(?:com|in|co\.in|net|org|shop|store|co)$/i, ''));
      if (!label || label.length < 2) {
        return errorJson('Enter a domain keyword of at least 2 characters.', 400);
      }

      const rules = await safeAll(
        db,
        `SELECT item_code, display_name, wholesale_initial_inr, wholesale_renewal_inr,
                customer_initial_price_inr, customer_renewal_price_inr
         FROM reseller_commission_rules
         WHERE rule_scope = 'domain_tld' AND is_active = 1`
      );
      const tlds = Array.isArray(body.extensions) && body.extensions.length > 0
        ? body.extensions.map((e: unknown) => {
            const s = String(e || '').trim().toLowerCase();
            return s.startsWith('.') ? s : `.${s}`;
          })
        : rules.map((r) => String(r.item_code));

      const effectiveTlds = tlds.length > 0 ? tlds : ['.in', '.com', '.co.in', '.org'];
      const avail = await resellerClubDomainProvider.checkAvailability(env, label, effectiveTlds);
      const ruleMap = new Map(rules.map((r) => [String(r.item_code), r]));

      return jsonResponse({
        ok: true,
        providerConfigured: avail.providerConfigured,
        credentialsStatus: resellerClubDomainProvider.getStatus(env),
        message: avail.message,
        results: avail.results.map((item) => {
          const rule = ruleMap.get(item.extension);
          return {
            ...item,
            wholesaleInitialInr: Number(rule?.wholesale_initial_inr || 0),
            wholesaleRenewalInr: Number(rule?.wholesale_renewal_inr || 0),
            suggestedCustomerInitialInr: Number(rule?.customer_initial_price_inr || 0),
            suggestedCustomerRenewalInr: Number(rule?.customer_renewal_price_inr || 0),
          };
        }),
      });
    }

    // ------------------------------------------------------------------------
    // 4. Register New Domain (via ResellerClub) OR Assign Customer-Owned Domain
    // ------------------------------------------------------------------------
    if (action === 'register_or_assign_domain') {
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      if (!websiteId) return errorJson('websiteId is required.', 400);

      const site = await db
        .prepare(`SELECT website_id, owner_id FROM customer_website_publications WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<{ website_id: string; owner_id: string }>();
      if (!site) return errorJson('Target customer website not found.', 404);

      const parsedDomain = normalizeAndValidateDomain(String(body.domainName || ''), env);
      if (!parsedDomain.valid) return errorJson(parsedDomain.error, 400);
      const domain = parsedDomain.domain;

      const duplicate = await db
        .prepare(`SELECT id, website_id FROM tenant_domains WHERE domain_name = ? OR domain_name = ? LIMIT 1`)
        .bind(domain, `www.${domain}`)
        .first<{ id: number; website_id: string }>();
      if (duplicate) {
        return errorJson(`Domain "${domain}" is already assigned to another website.`, 409);
      }

      const mode = String(body.mode || 'assign_existing').toLowerCase();
      if (!['assign_existing', 'register_new'].includes(mode)) {
        return errorJson('mode must be "assign_existing" or "register_new".', 400);
      }

      const registrantFullName = sanitizeText(String(body.registrantFullName || ''), 120);
      const registrantEmail = sanitizeText(String(body.registrantEmail || ''), 160).toLowerCase();
      const initialChargeInr = clampNonNegInt(body.initialChargeInr);
      const renewalChargeInr = clampNonNegInt(body.renewalChargeInr);
      const registrarName = sanitizeText(
        String(body.registrarName || (mode === 'register_new' ? 'ResellerClub' : 'Customer Owned Registrar')),
        100
      );
      const isPrimary = body.isPrimary !== false ? 1 : 0;
      const expiryDate = parseIsoDateOnly(body.expiryDate);
      const nameservers = Array.isArray(body.nameservers)
        ? body.nameservers.map((n: unknown) => sanitizeText(n, 120)).filter(Boolean).slice(0, 6)
        : [];

      let providerOrderId = '';
      let providerKey = mode === 'register_new' ? 'resellerclub_domains' : '';
      let domainSource: 'external_owned' | 'reseller_purchased' = 'external_owned';
      let initialStatus = 'pending_dns';
      let providerConfirmed = false;
      let registrationDate: string | null = null;

      if (mode === 'register_new') {
        const regResult = await resellerClubDomainProvider.registerDomain(env, {
          domainName: domain,
          years: Math.max(1, Math.min(10, Math.round(Number(body.years || 1)))),
          nameservers,
          registrant: {
            fullName: registrantFullName,
            company: sanitizeText(String(body.registrantCompany || ''), 120),
            email: registrantEmail,
            phoneCc: sanitizeText(String(body.phoneCc || '91'), 6),
            phone: sanitizeText(String(body.registrantPhone || ''), 20),
            addressLine1: sanitizeText(String(body.registrantAddress || 'India'), 200),
            city: sanitizeText(String(body.registrantCity || 'Hyderabad'), 80),
            state: sanitizeText(String(body.registrantState || 'Telangana'), 80),
            country: sanitizeText(String(body.registrantCountry || 'IN'), 4),
            zipcode: sanitizeText(String(body.registrantZip || '500001'), 16),
          },
        });

        // NEVER mark domain registered unless the registrar API genuinely confirmed it!
        if (!regResult.ok || !regResult.confirmed) {
          return jsonResponse(
            {
              ok: false,
              confirmed: false,
              status: regResult.status,
              providerKey: regResult.providerKey,
              error: regResult.message,
            },
            regResult.status === 'credentials_required' || regResult.status === 'live_authorization_required'
              ? 403
              : 400
          );
        }

        providerConfirmed = true;
        providerOrderId = regResult.providerOrderId;
        domainSource = 'reseller_purchased';
        registrationDate = new Date().toISOString().slice(0, 10);
      }

      if (isPrimary) {
        await db.prepare(`UPDATE tenant_domains SET is_primary = 0 WHERE website_id = ?`).bind(websiteId).run();
      }

      const verificationToken = generateVerificationToken();
      const dnsTarget = getCnameTarget(env);
      const kind = domainKind(domain).domainType;

      const ins = await db
        .prepare(
          `INSERT INTO tenant_domains
           (website_id, owner_id, domain_name, domain_source, registrar_name, status, is_primary,
            www_mode, www_status, dns_verification_status, verification_token, dns_target,
            ssl_status, purchase_status, registrar_order_id, expiry_date, renewal_date,
            admin_notes, approved_by, approved_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, 'pending', ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), datetime('now'))`
        )
        .bind(
          websiteId,
          site.owner_id,
          domain,
          domainSource,
          registrarName,
          initialStatus,
          isPrimary,
          kind === 'subdomain' ? 'both' : 'redirect_to_root',
          kind === 'subdomain' ? 'not_configured' : 'pending',
          verificationToken,
          dnsTarget,
          providerConfirmed ? 'registered' : 'external',
          providerOrderId,
          expiryDate,
          expiryDate,
          sanitizeText(String(body.notes || ''), 300),
          auth.user.id
        )
        .run();

      const domainId = Number(ins.meta?.last_row_id || 0);
      try {
        await db
          .prepare(
            `INSERT INTO tenant_domain_reseller_meta
             (domain_id, website_id, owner_id, registrant_name, registrant_email, registration_date,
              nameservers_json, initial_price_inr, renewal_price_inr, provider_key, provider_order_id, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
          )
          .bind(
            domainId,
            websiteId,
            site.owner_id,
            registrantFullName,
            registrantEmail,
            registrationDate,
            JSON.stringify(nameservers),
            initialChargeInr,
            renewalChargeInr,
            providerKey,
            providerOrderId
          )
          .run();
      } catch {
        // Non-fatal if migration 0033 optional
      }

      await recordDomainEvent(env, {
        domainId,
        websiteId,
        ownerId: site.owner_id,
        eventType: mode === 'register_new' ? 'domain_registered_by_owner' : 'domain_assigned_by_owner',
        actorRole: auth.user.platformRole,
        actorId: auth.user.id,
        reason:
          mode === 'register_new'
            ? `Domain ${domain} registered via ${providerKey} (DNS verification pending)`
            : `Existing domain ${domain} assigned to website (DNS verification pending)`,
        details: { registrarName, initialChargeInr, renewalChargeInr, providerConfirmed, dnsTarget },
      });

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: mode === 'register_new' ? 'RESELLER_DOMAIN_REGISTERED' : 'RESELLER_DOMAIN_ASSIGNED',
        targetType: 'tenant_domains',
        targetId: String(domainId),
        details: { websiteId, domain, mode, providerConfirmed, initialChargeInr, renewalChargeInr },
      });

      return jsonResponse(
        {
          ok: true,
          domainId,
          websiteId,
          domain,
          status: initialStatus,
          dnsStatus: 'pending',
          sslStatus: 'pending',
          providerConfirmed,
          providerOrderId,
          verificationToken,
          dnsTarget,
          message: providerConfirmed
            ? `Domain "${domain}" registered with ${registrarName}. Configure DNS records and run live verification.`
            : `Domain "${domain}" assigned with status pending_dns. Verify DNS records before routing goes live.`,
        },
        201
      );
    }

    // ------------------------------------------------------------------------
    // 5. Provision or Allocate Hosting
    // ------------------------------------------------------------------------
    if (action === 'provision_hosting') {
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      const hostingPlanCode = sanitizeText(String(body.hostingPlanCode || ''), 80);
      const grantMode = String(body.grantMode || 'free').toLowerCase();
      if (!websiteId || !hostingPlanCode) {
        return errorJson('websiteId and hostingPlanCode are required.', 400);
      }
      if (!['free', 'paid', 'manual'].includes(grantMode)) {
        return errorJson('grantMode must be "free", "paid", or "manual".', 400);
      }

      const site = await db
        .prepare(`SELECT website_id, owner_id FROM customer_website_publications WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<{ website_id: string; owner_id: string }>();
      if (!site) return errorJson('Customer website not found.', 404);

      const customer = await resolveCustomerRow(db, { customerId: site.owner_id });
      const catalogPlan = await db
        .prepare(`SELECT * FROM hosting_plans_catalog WHERE plan_code = ? LIMIT 1`)
        .bind(hostingPlanCode)
        .first<Record<string, any>>();
      if (!catalogPlan) return errorJson('Hosting plan not found in catalog.', 404);

      const explicitAutoRenewConsent = Boolean(body.autoRenewConsent);
      if (grantMode !== 'paid' && explicitAutoRenewConsent) {
        return errorJson('Free or manual hosting grants cannot enable auto-renewal.', 400);
      }

      const attemptLiveProvision = Boolean(body.attemptLiveProvision);
      const requiresExternalCreds = Boolean(catalogPlan.requires_provider_credentials);
      const domainName = sanitizeText(String(body.domainName || ''), 200).toLowerCase();
      const expiryDate = parseIsoDateOnly(body.expiryDate);

      let grantStatus: 'configured' | 'pending' | 'active' | 'unavailable' = 'configured';
      let providerConfirmed = 0;
      let hostingAccountId: number | null = null;
      let providerMessage = 'Hosting allocation recorded.';

      if (requiresExternalCreds) {
        if (attemptLiveProvision) {
          const prov = await resellerClubHostingProvider.provisionAccount(env, {
            domainName,
            providerPlanId: String(catalogPlan.provider_plan_id || hostingPlanCode),
            months: Math.max(1, Math.min(60, Math.round(Number(body.months || 12)))),
            customerId: site.owner_id,
          });
          if (!prov.ok || !prov.confirmed) {
            return jsonResponse(
              {
                ok: false,
                confirmed: false,
                status: prov.status,
                error: prov.message,
              },
              prov.status === 'credentials_required' || prov.status === 'live_authorization_required'
                ? 403
                : 400
            );
          }
          providerConfirmed = 1;
          grantStatus = 'active';
          providerMessage = prov.message;

          const acct = await db
            .prepare(
              `INSERT INTO tenant_hosting_accounts
               (website_id, owner_id, domain_name, plan_code, provider_key, provider_order_id, provider_account_ref,
                control_panel_url, status, ssl_status, backup_status, billing_cycle, initial_price_inr, renewal_price_inr,
                started_at, expiry_date, auto_renew, auto_renew_consent_at, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, datetime('now'), ?, ?, ?, datetime('now'), datetime('now'))`
            )
            .bind(
              websiteId,
              site.owner_id,
              domainName,
              hostingPlanCode,
              String(catalogPlan.provider_key),
              prov.providerOrderId,
              prov.providerAccountRef,
              prov.controlPanelUrl,
              prov.sslStatus,
              prov.backupStatus,
              String(catalogPlan.billing_cycle || 'yearly'),
              Number(catalogPlan.customer_initial_inr || 0),
              Number(catalogPlan.customer_renewal_inr || 0),
              expiryDate,
              grantMode === 'paid' && explicitAutoRenewConsent ? 1 : 0,
              grantMode === 'paid' && explicitAutoRenewConsent ? new Date().toISOString() : null
            )
            .run();
          hostingAccountId = Number(acct.meta?.last_row_id || 0) || null;
        } else {
          // NEVER claim external hosting is active when provider provisioning hasn't been confirmed!
          grantStatus = !catalogPlan.is_active
            ? 'unavailable'
            : resellerClubHostingProvider.isConfigured(env)
              ? 'pending'
              : grantMode === 'manual'
                ? 'configured'
                : 'unavailable';
          providerMessage =
            grantStatus === 'unavailable'
              ? 'External hosting provider credentials are required before live activation.'
              : 'Hosting configured/pending — await external provider provisioning confirmation.';
        }
      } else {
        providerConfirmed = 1;
        grantStatus = grantMode === 'paid' && body.paymentVerified !== true ? 'pending' : 'active';
        providerMessage =
          grantStatus === 'active'
            ? 'Cloudflare Pages Edge hosting allocation active.'
            : 'Pending verified payment before activating paid hosting.';
      }

      const ins = await db
        .prepare(
          `INSERT INTO owner_hosting_grants (
            customer_user_id, customer_email, website_id, domain_name, hosting_plan_code,
            grant_mode, status, provider_confirmed, hosting_account_id, storage_limit_gb,
            bandwidth_limit_gb, backup_enabled, auto_renew, auto_renew_consent_at, expiry_date,
            notes, granted_by_owner_id, granted_by_owner_email, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
        )
        .bind(
          customer?.id || site.owner_id,
          customer?.email || 'unknown@customer.local',
          websiteId,
          domainName,
          hostingPlanCode,
          grantMode,
          grantStatus,
          providerConfirmed,
          hostingAccountId,
          Math.max(0.1, Number(body.storageLimitGb || catalogPlan.storage_gb || 0.25)),
          Math.max(1, Number(body.bandwidthLimitGb || catalogPlan.bandwidth_gb || 50)),
          body.backupEnabled !== false ? 1 : 0,
          grantMode === 'paid' && explicitAutoRenewConsent ? 1 : 0,
          grantMode === 'paid' && explicitAutoRenewConsent ? new Date().toISOString() : null,
          expiryDate,
          sanitizeText(String(body.notes || ''), 400),
          auth.user.id,
          auth.user.email || auth.user.id
        )
        .run();

      const hostingGrantId = Number(ins.meta?.last_row_id || 0);
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'RESELLER_HOSTING_PROVISIONED',
        targetType: 'owner_hosting_grants',
        targetId: String(hostingGrantId),
        details: {
          websiteId,
          hostingPlanCode,
          grantMode,
          status: grantStatus,
          providerConfirmed: Boolean(providerConfirmed),
        },
      });

      return jsonResponse(
        {
          ok: true,
          hostingGrantId,
          hostingAccountId,
          status: grantStatus,
          providerConfirmed: Boolean(providerConfirmed),
          message: providerMessage,
        },
        201
      );
    }

    // ------------------------------------------------------------------------
    // 6. Save Resale Pricing / Package / Genuine Manual External Invoice
    // ------------------------------------------------------------------------
    if (action === 'save_resale_pricing') {
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      if (!websiteId) return errorJson('websiteId is required.', 400);

      const site = await db
        .prepare(`SELECT website_id, owner_id, website_json FROM customer_website_publications WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<{ website_id: string; owner_id: string; website_json: string }>();
      if (!site) return errorJson('Customer website not found.', 404);

      const customer = await resolveCustomerRow(db, { customerId: site.owner_id });
      const fin = computeDealFinancials(body);
      const billingCycle = ['one_time', 'monthly', 'yearly'].includes(String(body.billingCycle || ''))
        ? String(body.billingCycle)
        : 'one_time';
      const paymentMode = ['complimentary', 'razorpay', 'manual_external'].includes(
        String(body.paymentMode || '')
      )
        ? String(body.paymentMode)
        : 'complimentary';
      const autoRenew =
        billingCycle !== 'one_time' &&
        paymentMode === 'razorpay' &&
        Boolean(body.autoRenewConsent)
          ? 1
          : 0;

      if (paymentMode !== 'razorpay' && Boolean(body.autoRenewConsent)) {
        return errorJson('Auto-renewal consent applies only to eligible recurring Razorpay billing.', 400);
      }

      const existingDeal = await db
        .prepare(`SELECT * FROM owner_reseller_deals WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<Record<string, any>>();

      const packageName = sanitizeText(
        String(body.packageName || existingDeal?.package_name || 'Custom Reseller Package'),
        140
      );
      const externalReceiptRef = sanitizeText(String(body.externalReceiptRef || ''), 120);
      const manualPaidConfirmed =
        paymentMode === 'manual_external' &&
        Boolean(body.manualPaidConfirmed) &&
        externalReceiptRef.length >= 3;

      let nextPaymentStatus = existingDeal?.payment_status || 'unpaid';
      if (paymentMode === 'complimentary') {
        nextPaymentStatus = 'complimentary';
      } else if (manualPaidConfirmed) {
        nextPaymentStatus = 'paid';
      } else if (existingDeal?.payment_status !== 'paid') {
        nextPaymentStatus = 'unpaid';
      }

      const dealNumber =
        existingDeal?.deal_number ||
        `VV-DEAL-${Date.now().toString(36).toUpperCase()}-${randomHex(2).toUpperCase()}`;

      if (existingDeal) {
        await db
          .prepare(
            `UPDATE owner_reseller_deals SET
               package_name = ?, billing_cycle = ?, base_package_inr = ?, design_charge_inr = ?,
               development_charge_inr = ?, domain_charge_inr = ?, hosting_charge_inr = ?,
               maintenance_charge_inr = ?, addons_json = ?, addons_total_inr = ?, discount_inr = ?,
               selling_price_inr = ?, actual_domain_cost_inr = ?, actual_hosting_cost_inr = ?,
               estimated_margin_inr = ?, payment_mode = ?, payment_status = ?,
               auto_renew = ?, auto_renew_consent_at = ?, auto_renew_consent_note = ?,
               renewal_date = ?, expiry_date = ?, notes = ?, updated_at = datetime('now')
             WHERE id = ?`
          )
          .bind(
            packageName,
            billingCycle,
            fin.basePackageInr,
            fin.designChargeInr,
            fin.developmentChargeInr,
            fin.domainChargeInr,
            fin.hostingChargeInr,
            fin.maintenanceChargeInr,
            JSON.stringify(fin.addons.items),
            fin.addons.totalInr,
            fin.discountInr,
            fin.sellingPriceInr,
            fin.actualDomainCostInr,
            fin.actualHostingCostInr,
            fin.estimatedMarginInr,
            paymentMode,
            nextPaymentStatus,
            autoRenew,
            autoRenew ? new Date().toISOString() : null,
            autoRenew ? sanitizeText(String(body.autoRenewConsentNote || 'Explicit consent'), 240) : '',
            parseIsoDateOnly(body.renewalDate),
            parseIsoDateOnly(body.expiryDate),
            sanitizeText(String(body.notes || ''), 500),
            existingDeal.id
          )
          .run();
      } else {
        const siteMeta = parseJsonSafe<Record<string, any>>(site.website_json, {});
        await db
          .prepare(
            `INSERT INTO owner_reseller_deals (
              deal_number, website_id, customer_user_id, customer_email, template_id, package_name,
              billing_cycle, base_package_inr, design_charge_inr, development_charge_inr,
              domain_charge_inr, hosting_charge_inr, maintenance_charge_inr, addons_json,
              addons_total_inr, discount_inr, selling_price_inr, actual_domain_cost_inr,
              actual_hosting_cost_inr, estimated_margin_inr, payment_mode, payment_status,
              auto_renew, auto_renew_consent_at, auto_renew_consent_note, renewal_date,
              expiry_date, notes, created_by_owner_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
          )
          .bind(
            dealNumber,
            websiteId,
            customer?.id || site.owner_id,
            customer?.email || 'unknown@customer.local',
            String(siteMeta.templateId || 'custom-business'),
            packageName,
            billingCycle,
            fin.basePackageInr,
            fin.designChargeInr,
            fin.developmentChargeInr,
            fin.domainChargeInr,
            fin.hostingChargeInr,
            fin.maintenanceChargeInr,
            JSON.stringify(fin.addons.items),
            fin.addons.totalInr,
            fin.discountInr,
            fin.sellingPriceInr,
            fin.actualDomainCostInr,
            fin.actualHostingCostInr,
            fin.estimatedMarginInr,
            paymentMode,
            nextPaymentStatus,
            autoRenew,
            autoRenew ? new Date().toISOString() : null,
            autoRenew ? sanitizeText(String(body.autoRenewConsentNote || 'Explicit consent'), 240) : '',
            parseIsoDateOnly(body.renewalDate),
            parseIsoDateOnly(body.expiryDate),
            sanitizeText(String(body.notes || ''), 500),
            auth.user.id
          )
          .run();
      }

      const savedDeal = await db
        .prepare(`SELECT * FROM owner_reseller_deals WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<Record<string, any>>();

      // Generate an offline/external invoice ONLY if Owner supplied a genuine external payment receipt ref!
      let invoiceId: number | null = null;
      if (manualPaidConfirmed && savedDeal) {
        const invNum = `VV-EXT-${Date.now().toString(36).toUpperCase()}-${randomHex(2).toUpperCase()}`;
        const invRes = await db
          .prepare(
            `INSERT INTO owner_reseller_invoices (
              invoice_number, deal_id, website_id, customer_user_id, customer_email,
              subtotal_inr, discount_inr, gst_percent, gst_amount_inr, total_inr,
              line_items_json, payment_method, external_receipt_ref, status, issued_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'manual_external', ?, 'issued', datetime('now'), datetime('now'))`
          )
          .bind(
            invNum,
            savedDeal.id,
            websiteId,
            savedDeal.customer_user_id,
            savedDeal.customer_email,
            fin.sellingPriceInr + fin.discountInr,
            fin.discountInr,
            fin.sellingPriceInr,
            JSON.stringify([
              { label: 'Base Package', amountInr: fin.basePackageInr },
              { label: 'Design', amountInr: fin.designChargeInr },
              { label: 'Development', amountInr: fin.developmentChargeInr },
              { label: 'Domain', amountInr: fin.domainChargeInr },
              { label: 'Hosting', amountInr: fin.hostingChargeInr },
              { label: 'Maintenance', amountInr: fin.maintenanceChargeInr },
              ...fin.addons.items.map((a) => ({ label: a.name, amountInr: a.amountInr })),
            ]),
            externalReceiptRef
          )
          .run();
        invoiceId = Number(invRes.meta?.last_row_id || 0) || null;
      }

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'RESELLER_PRICING_UPDATED',
        targetType: 'owner_reseller_deals',
        targetId: String(savedDeal?.id || websiteId),
        details: {
          websiteId,
          sellingPriceInr: fin.sellingPriceInr,
          estimatedMarginInr: fin.estimatedMarginInr,
          paymentMode,
          paymentStatus: nextPaymentStatus,
          invoiceId,
        },
      });

      return jsonResponse({
        ok: true,
        deal: savedDeal,
        invoiceId,
        message: manualPaidConfirmed
          ? 'Resale pricing saved & external invoice issued against verified receipt.'
          : paymentMode === 'razorpay'
            ? 'Resale pricing saved. Invoice & paid status will be issued automatically after customer completes verified Razorpay checkout.'
            : 'Complimentary resale package saved (zero payment or invoice fabricated).',
      });
    }

    // ------------------------------------------------------------------------
    // 7. Invite Customer & Grant Website-Specific Editing Access
    // ------------------------------------------------------------------------
    if (action === 'invite_grant_customer_access') {
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      if (!websiteId) return errorJson('websiteId is required.', 400);

      const site = await db
        .prepare(`SELECT website_id, owner_id, public_slug, business_name FROM customer_website_publications WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<{ website_id: string; owner_id: string; public_slug: string; business_name: string }>();
      if (!site) return errorJson('Website not found.', 404);

      const customer = await resolveCustomerRow(db, {
        customerId: typeof body.customerId === 'string' ? body.customerId.trim() : site.owner_id,
        customerEmail: typeof body.customerEmail === 'string' ? body.customerEmail.trim() : undefined,
      });
      if (!customer) return errorJson('Customer account not found.', 404);
      if (customer.role !== 'customer') {
        return errorJson('Privileged accounts cannot be assigned as customer website editors.', 403);
      }

      const allowEdit = body.customerEditAccess !== false ? 1 : 0;
      const allowPublish = body.customerPublishPermission !== false ? 1 : 0;

      // Ensure site ownership + isolated tenant_memberships entry
      await db
        .prepare(`UPDATE customer_website_publications SET owner_id = ?, updated_at = datetime('now') WHERE website_id = ?`)
        .bind(customer.id, websiteId)
        .run();

      try {
        await db
          .prepare(
            `UPDATE tenant_memberships SET status = ?, role = 'business_owner', updated_at = datetime('now')
             WHERE website_id = ? AND (user_id = ? OR LOWER(email) = LOWER(?))`
          )
          .bind(allowEdit ? 'active' : 'suspended', websiteId, customer.id, customer.email)
          .run();

        await db
          .prepare(
            `INSERT OR IGNORE INTO tenant_memberships
             (website_id, user_id, email, role, status, invited_by, created_at, updated_at)
             VALUES (?, ?, ?, 'business_owner', ?, ?, datetime('now'), datetime('now'))`
          )
          .bind(
            websiteId,
            customer.id,
            customer.email.toLowerCase(),
            allowEdit ? 'active' : 'suspended',
            auth.user.id
          )
          .run();
      } catch {
        // Optional migration 0003 table
      }

      await db
        .prepare(
          `UPDATE owner_reseller_deals
           SET customer_user_id = ?, customer_email = ?,
               customer_edit_access = ?, customer_publish_permission = ?,
               updated_at = datetime('now')
           WHERE website_id = ?`
        )
        .bind(customer.id, customer.email.toLowerCase(), allowEdit, allowPublish, websiteId)
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'RESELLER_CUSTOMER_ACCESS_GRANTED',
        targetType: 'customer_website_publications',
        targetId: websiteId,
        details: {
          customerUserId: customer.id,
          allowEdit: Boolean(allowEdit),
          allowPublish: Boolean(allowPublish),
        },
      });

      const origin = new URL(request.url).origin;
      return jsonResponse({
        ok: true,
        websiteId,
        publicSlug: site.public_slug,
        customerEmail: customer.email,
        customerEditAccess: Boolean(allowEdit),
        customerPublishPermission: Boolean(allowPublish),
        customerLoginUrl: `${origin}/login`,
        customerDashboardUrl: `${origin}/dashboards/customer`,
        message: `Customer ${customer.email} granted isolated access to "${site.business_name}".`,
      });
    }

    return errorJson('Unsupported reseller-studio action.', 400);
  } catch (err) {
    console.error('POST /api/platform-owner/reseller-studio failed:', err);
    return errorJson('Unable to complete reseller action.', 500);
  }
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const db = env.DB;
  const body = await parseJsonBody<Record<string, any>>(request);
  if (!body || typeof body.action !== 'string') {
    return errorJson('Action is required.', 400);
  }

  const action = body.action.trim();
  const reason = sanitizeText(String(body.reason || ''), 300);

  try {
    if (action === 'hosting_lifecycle') {
      const hostingGrantId = Number(body.hostingGrantId);
      const op = String(body.operation || '').toLowerCase();
      if (
        !Number.isInteger(hostingGrantId) ||
        hostingGrantId <= 0 ||
        !['upgrade', 'downgrade', 'suspend', 'renew', 'resume'].includes(op)
      ) {
        return errorJson('Valid hostingGrantId and operation required.', 400);
      }

      const hg = await db
        .prepare(
          `SELECT hg.*, hc.requires_provider_credentials
           FROM owner_hosting_grants hg
           LEFT JOIN hosting_plans_catalog hc ON hc.plan_code = hg.hosting_plan_code
           WHERE hg.id = ? LIMIT 1`
        )
        .bind(hostingGrantId)
        .first<Record<string, any>>();
      if (!hg) return errorJson('Hosting grant not found.', 404);

      if (op === 'suspend') {
        if (hg.hosting_account_id) {
          const acct = await db
            .prepare(`SELECT provider_order_id FROM tenant_hosting_accounts WHERE id = ? LIMIT 1`)
            .bind(hg.hosting_account_id)
            .first<{ provider_order_id: string }>();
          if (acct?.provider_order_id) {
            await resellerClubHostingProvider.suspendAccount(env, {
              providerOrderId: acct.provider_order_id,
              reason: reason || 'Suspended by Platform Owner',
            });
          }
          await db
            .prepare(`UPDATE tenant_hosting_accounts SET status = 'suspended', updated_at = datetime('now') WHERE id = ?`)
            .bind(hg.hosting_account_id)
            .run();
        }
        await db
          .prepare(`UPDATE owner_hosting_grants SET status = 'revoked', auto_renew = 0, updated_at = datetime('now') WHERE id = ?`)
          .bind(hostingGrantId)
          .run();
      } else if (op === 'resume' || op === 'renew') {
        const nextExpiry = parseIsoDateOnly(body.expiryDate);
        if (hg.requires_provider_credentials && !hg.provider_confirmed) {
          await db
            .prepare(
              `UPDATE owner_hosting_grants SET status = 'configured', expiry_date = COALESCE(?, expiry_date), updated_at = datetime('now') WHERE id = ?`
            )
            .bind(nextExpiry, hostingGrantId)
            .run();
        } else {
          await db
            .prepare(
              `UPDATE owner_hosting_grants SET status = 'active', expiry_date = COALESCE(?, expiry_date), updated_at = datetime('now') WHERE id = ?`
            )
            .bind(nextExpiry, hostingGrantId)
            .run();
        }
      } else {
        // upgrade / downgrade plan
        const newPlanCode = sanitizeText(String(body.newPlanCode || ''), 80);
        if (!newPlanCode) return errorJson('newPlanCode is required for upgrade/downgrade.', 400);
        const newPlan = await db
          .prepare(`SELECT * FROM hosting_plans_catalog WHERE plan_code = ? LIMIT 1`)
          .bind(newPlanCode)
          .first<Record<string, any>>();
        if (!newPlan) return errorJson('New hosting plan not found.', 404);
        const nextStatus = newPlan.requires_provider_credentials ? 'configured' : 'active';
        await db
          .prepare(
            `UPDATE owner_hosting_grants
             SET hosting_plan_code = ?, storage_limit_gb = ?, bandwidth_limit_gb = ?,
                 status = ?, provider_confirmed = ?, updated_at = datetime('now')
             WHERE id = ?`
          )
          .bind(
            newPlanCode,
            Number(newPlan.storage_gb || 0.25),
            Number(newPlan.bandwidth_gb || 50),
            nextStatus,
            newPlan.requires_provider_credentials ? 0 : 1,
            hostingGrantId
          )
          .run();
      }

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: `RESELLER_HOSTING_${op.toUpperCase()}`,
        targetType: 'owner_hosting_grants',
        targetId: String(hostingGrantId),
        details: { websiteId: hg.website_id, reason, newPlanCode: body.newPlanCode || null },
      });

      return jsonResponse({ ok: true, hostingGrantId, operation: op });
    }

    if (action === 'deal_lifecycle') {
      const dealId = Number(body.dealId);
      const op = String(body.operation || '').toLowerCase();
      if (
        !Number.isInteger(dealId) ||
        dealId <= 0 ||
        !['suspend', 'revoke', 'restore', 'update_permissions'].includes(op)
      ) {
        return errorJson('Valid dealId and operation required.', 400);
      }

      const deal = await db
        .prepare(`SELECT * FROM owner_reseller_deals WHERE id = ? LIMIT 1`)
        .bind(dealId)
        .first<Record<string, any>>();
      if (!deal) return errorJson('Reseller deal not found.', 404);

      if (op === 'suspend' || op === 'revoke') {
        const nextDealStatus = op === 'suspend' ? 'suspended' : 'revoked';
        await db
          .prepare(
            `UPDATE owner_reseller_deals
             SET deal_status = ?, customer_edit_access = 0, customer_publish_permission = 0, updated_at = datetime('now')
             WHERE id = ?`
          )
          .bind(nextDealStatus, dealId)
          .run();
        await db
          .prepare(`UPDATE customer_website_publications SET status = 'unpublished', updated_at = datetime('now') WHERE website_id = ?`)
          .bind(deal.website_id)
          .run();
        try {
          await db
            .prepare(`UPDATE tenant_memberships SET status = 'suspended', updated_at = datetime('now') WHERE website_id = ?`)
            .bind(deal.website_id)
            .run();
        } catch {}
        if (op === 'revoke') {
          await db
            .prepare(`UPDATE special_customer_grants SET status = 'revoked', revoked_at = datetime('now'), revoked_by = ? WHERE customer_user_id = ? AND template_id = ? AND status = 'active'`)
            .bind(auth.user.id, deal.customer_user_id, deal.template_id)
            .run();
        }
      } else if (op === 'restore') {
        await db
          .prepare(
            `UPDATE owner_reseller_deals
             SET deal_status = 'active', customer_edit_access = 1, customer_publish_permission = 1, updated_at = datetime('now')
             WHERE id = ?`
          )
          .bind(dealId)
          .run();
        try {
          await db
            .prepare(`UPDATE tenant_memberships SET status = 'active', updated_at = datetime('now') WHERE website_id = ?`)
            .bind(deal.website_id)
            .run();
        } catch {}
      } else {
        const editAccess = body.customerEditAccess ? 1 : 0;
        const publishPerm = body.customerPublishPermission ? 1 : 0;
        await db
          .prepare(
            `UPDATE owner_reseller_deals
             SET customer_edit_access = ?, customer_publish_permission = ?, updated_at = datetime('now')
             WHERE id = ?`
          )
          .bind(editAccess, publishPerm, dealId)
          .run();
        try {
          await db
            .prepare(`UPDATE tenant_memberships SET status = ?, updated_at = datetime('now') WHERE website_id = ?`)
            .bind(editAccess ? 'active' : 'suspended', deal.website_id)
            .run();
        } catch {}
      }

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: `RESELLER_DEAL_${op.toUpperCase()}`,
        targetType: 'owner_reseller_deals',
        targetId: String(dealId),
        details: { websiteId: deal.website_id, reason },
      });

      return jsonResponse({ ok: true, dealId, operation: op });
    }

    return errorJson('Unsupported PATCH action.', 400);
  } catch (err) {
    console.error('PATCH /api/platform-owner/reseller-studio failed:', err);
    return errorJson('Unable to update reseller record.', 500);
  }
}
