// ============================================================================
// GET, POST, PATCH /api/platform-owner/reseller-crm
// VIJAY VISUALS â€” Owner Reseller CRM, Business Intake, Offline Sales & Delivery
//
// Security & Truthfulness Invariants:
// - Strictly requireOwner(request, env): returns 401/403 for non-owners.
// - Shows all eligible self-registered & owner-created customers without hiding unpaid leads.
// - Never exposes private lead notes, margins, or cross-customer data to customer endpoints.
// - Enforces duplicate website/deal prevention and overwrite confirmation.
// - Unpaid deals remain unpaid; entitlement/revenue count ONLY verified payments.
// - Customer websites stay unpublished until explicit customer approval + verified payment rules pass.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  AUTHORIZED_WEBSITE_PACKAGE_CODES,
  isAuthorizedWebsitePackageCode,
} from '../_planTiers';
import {
  CloudflareEnv,
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  randomHex,
  sanitizeText,
  toSlug,
  writeAuditLog,
} from '../_shared';
import {
  isMissingTableError,
  validateGalleryImages,
  validateSafeHttpUrl,
  validateSafeImageSource,
} from '../_tenantAccess';
import { getRazorpayPreviewStatus } from '../razorpay/_shared';
import { getPaymentReadiness } from '../payments/_readiness';
import { TEMPLATES_DATA } from '../../../src/lib/templatesData';
import { getTemplateEffectivePackage } from '../../../src/lib/templatePackageMapping';

type ContactStatus =
  | 'new_lead'
  | 'contacted'
  | 'interested'
  | 'proposal_sent'
  | 'negotiating'
  | 'won'
  | 'on_hold'
  | 'not_interested';

type ApprovalStatus = 'pending_preview' | 'changes_requested' | 'approved';
type DeliveryStatus = 'not_started' | 'in_development' | 'preview_ready' | 'approved' | 'delivered';

const VALID_CONTACT_STATUSES = new Set<ContactStatus>([
  'new_lead',
  'contacted',
  'interested',
  'proposal_sent',
  'negotiating',
  'won',
  'on_hold',
  'not_interested',
]);

const VALID_APPROVAL_STATUSES = new Set<ApprovalStatus>([
  'pending_preview',
  'changes_requested',
  'approved',
]);

const VALID_NOTE_CHANNELS = new Set([
  'call',
  'whatsapp',
  'email',
  'in_person',
  'system',
  'approval',
  'delivery',
]);

const PACKAGE_DEFAULTS: Record<string, { name: string; priceInr: number }> = {
  'free-start': { name: 'Free Start', priceInr: 0 },
  'starter-website': { name: 'Starter Website Package', priceInr: 2999 },
  'business-website': { name: 'Gold / Business Website Package', priceInr: 7999 },
  'ecommerce-website': { name: 'Premium / E-Commerce Package', priceInr: 14999 },
  custom: { name: 'Custom Website Package', priceInr: 7999 },
};

function sanitizeContactDigits(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return '';
  if (/^0+$/.test(digits)) return '';
  return digits;
}

function formatIsoDateOnly(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const d = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return trimmed;
}

function clampInt(raw: unknown, max = 10_000_000): number {
  const n = Math.round(Number(raw || 0));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, n);
}

function parseJsonSafe<T = Record<string, any>>(raw: unknown, fallback: T): T {
  try {
    if (!raw || typeof raw !== 'string') return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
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

async function ensureCrmTables(db: NonNullable<CloudflareEnv['DB']>): Promise<void> {
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS owner_customer_crm (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lead_key TEXT NOT NULL UNIQUE,
        customer_user_id TEXT NOT NULL DEFAULT '',
        customer_email TEXT NOT NULL,
        customer_name TEXT NOT NULL DEFAULT '',
        collected_phone TEXT NOT NULL DEFAULT '',
        collected_whatsapp TEXT NOT NULL DEFAULT '',
        whatsapp_consent INTEGER NOT NULL DEFAULT 0,
        whatsapp_consent_note TEXT NOT NULL DEFAULT '',
        contact_status TEXT NOT NULL DEFAULT 'new_lead',
        follow_up_date TEXT,
        last_contacted_at TEXT,
        business_intake_json TEXT NOT NULL DEFAULT '{}',
        assigned_website_id TEXT NOT NULL DEFAULT '',
        approval_status TEXT NOT NULL DEFAULT 'pending_preview',
        approval_note TEXT NOT NULL DEFAULT '',
        approved_at TEXT,
        approved_by_customer_name TEXT NOT NULL DEFAULT '',
        delivery_status TEXT NOT NULL DEFAULT 'not_started',
        delivered_at TEXT,
        updated_by_owner_id TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `).run();
  } catch {}
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS owner_customer_crm_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lead_key TEXT NOT NULL,
        customer_user_id TEXT NOT NULL DEFAULT '',
        website_id TEXT NOT NULL DEFAULT '',
        channel TEXT NOT NULL DEFAULT 'call',
        outcome TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL,
        follow_up_date TEXT,
        created_by_owner_id TEXT NOT NULL,
        created_by_owner_email TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `).run();
  } catch {}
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
    await ensureCrmTables(db);

    const url = new URL(request.url);
    const filter = sanitizeText(url.searchParams.get('filter') || 'all', 40).toLowerCase();
    const search = sanitizeText(url.searchParams.get('search') || '', 120).toLowerCase();
    const sort = sanitizeText(url.searchParams.get('sort') || 'newest', 40).toLowerCase();
    const todayDate = new Date().toISOString().slice(0, 10);
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400_000).toISOString();

    const [
      users,
      otps,
      addresses,
      publications,
      deals,
      offlinePayments,
      onlinePayments,
      invoices,
      entitlements,
      specialGrants,
      productCounts,
      serviceCounts,
      crmRows,
      crmNotes,
      auditLogs,
    ] = await Promise.all([
      safeAll(
        db,
        `SELECT id, auth_subject, email, COALESCE(full_name, '') AS full_name, role, status, created_at, updated_at
         FROM vv_users
         WHERE role = 'customer'
         ORDER BY created_at DESC LIMIT 500`
      ),
      safeAll(
        db,
        `SELECT email, purpose, metadata_json, consumed_at, created_at
         FROM auth_email_otps
         WHERE purpose = 'registration'
         ORDER BY created_at DESC LIMIT 400`
      ),
      safeAll(
        db,
        `SELECT user_id, phone, address_line1, city, state
         FROM customer_addresses
         ORDER BY is_default DESC, id DESC LIMIT 500`
      ),
      safeAll(
        db,
        `SELECT rowid AS tenant_row_id, website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
         FROM customer_website_publications
         ORDER BY updated_at DESC LIMIT 500`
      ),
      safeAll(db, `SELECT * FROM owner_reseller_deals ORDER BY updated_at DESC LIMIT 500`),
      safeAll(db, `SELECT * FROM offline_payment_records ORDER BY created_at DESC LIMIT 600`),
      safeAll(
        db,
        `SELECT id, website_id, owner_id, plan_code, plan_name, amount_inr, gst_amount_inr, status, razorpay_payment_id, paid_at, created_at
         FROM platform_payments ORDER BY id DESC LIMIT 500`
      ),
      safeAll(db, `SELECT * FROM owner_reseller_invoices ORDER BY issued_at DESC LIMIT 500`),
      safeAll(
        db,
        `SELECT id, website_id, owner_id, plan_code, entitlement_type, status, activated_at
         FROM tenant_lifetime_entitlements WHERE status = 'active' LIMIT 500`
      ),
      safeAll(
        db,
        `SELECT customer_user_id, plan_code, status
         FROM special_customer_grants WHERE status = 'active' LIMIT 500`
      ),
      safeAll(
        db,
        `SELECT website_id, COUNT(*) AS cnt FROM store_products GROUP BY website_id`
      ),
      safeAll(
        db,
        `SELECT website_id, COUNT(*) AS cnt FROM tenant_services GROUP BY website_id`
      ),
      safeAll(db, `SELECT * FROM owner_customer_crm ORDER BY updated_at DESC LIMIT 600`),
      safeAll(db, `SELECT * FROM owner_customer_crm_notes ORDER BY created_at DESC LIMIT 800`),
      safeAll(
        db,
        `SELECT id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at
         FROM vv_audit_log
         WHERE action LIKE 'CRM_%' OR action LIKE 'RESELLER_%' OR action LIKE 'offline_payment%'
         ORDER BY created_at DESC LIMIT 120`
      ),
    ]);

    const phoneByUser = new Map<string, string>();
    const addressByUser = new Map<string, string>();
    for (const a of addresses) {
      const uid = String(a.user_id || '');
      if (uid && !phoneByUser.has(uid) && a.phone) {
        const clean = sanitizeContactDigits(a.phone);
        if (clean) phoneByUser.set(uid, clean);
      }
      if (uid && !addressByUser.has(uid) && a.address_line1) {
        addressByUser.set(uid, String(a.address_line1));
      }
    }

    const crmByLeadKey = new Map<string, Record<string, any>>();
    const crmByUser = new Map<string, Record<string, any>>();
    const crmByEmail = new Map<string, Record<string, any>>();
    for (const c of crmRows) {
      const lk = String(c.lead_key || '');
      if (lk) crmByLeadKey.set(lk, c);
      if (c.customer_user_id) crmByUser.set(String(c.customer_user_id), c);
      if (c.customer_email) crmByEmail.set(String(c.customer_email).toLowerCase(), c);
    }

    const productCountMap = new Map<string, number>(
      productCounts.map((r) => [String(r.website_id), Number(r.cnt || 0)])
    );
    const serviceCountMap = new Map<string, number>(
      serviceCounts.map((r) => [String(r.website_id), Number(r.cnt || 0)])
    );

    const sitesByOwner = new Map<string, Array<Record<string, any>>>();
    const siteByWebsiteId = new Map<string, Record<string, any>>();
    for (const p of publications) {
      const parsed = parseJsonSafe<Record<string, any>>(p.website_json, {});
      const enriched = {
        ...p,
        tenantRowId: Number(p.tenant_row_id || 0),
        parsed,
        productCount: productCountMap.get(String(p.website_id)) || 0,
        serviceCount: serviceCountMap.get(String(p.website_id)) || 0,
      };
      siteByWebsiteId.set(String(p.website_id), enriched);
      const oid = String(p.owner_id || '');
      const list = sitesByOwner.get(oid) || [];
      list.push(enriched);
      sitesByOwner.set(oid, list);
    }

    const dealByWebsiteId = new Map<string, Record<string, any>>();
    const dealsByUser = new Map<string, Array<Record<string, any>>>();
    for (const d of deals) {
      dealByWebsiteId.set(String(d.website_id), d);
      const list = dealsByUser.get(String(d.customer_user_id || '')) || [];
      list.push(d);
      dealsByUser.set(String(d.customer_user_id || ''), list);
    }

    const offlineByWebsite = new Map<string, Array<Record<string, any>>>();
    for (const op of offlinePayments) {
      const list = offlineByWebsite.get(String(op.website_id)) || [];
      list.push(op);
      offlineByWebsite.set(String(op.website_id), list);
    }

    const onlineByOwner = new Map<string, Array<Record<string, any>>>();
    for (const pay of onlinePayments) {
      const list = onlineByOwner.get(String(pay.owner_id || '')) || [];
      list.push(pay);
      onlineByOwner.set(String(pay.owner_id || ''), list);
    }

    const invoicesByWebsite = new Map<string, Array<Record<string, any>>>();
    for (const inv of invoices) {
      const list = invoicesByWebsite.get(String(inv.website_id)) || [];
      list.push(inv);
      invoicesByWebsite.set(String(inv.website_id), list);
    }

    const entitlementByWebsite = new Map<string, Record<string, any>>();
    for (const ent of entitlements) {
      entitlementByWebsite.set(String(ent.website_id), ent);
    }

    const compUsers = new Set(
      specialGrants.map((g) => String(g.customer_user_id || ''))
    );

    const notesByLead = new Map<string, Array<Record<string, any>>>();
    for (const n of crmNotes) {
      const lk = String(n.lead_key || '');
      const list = notesByLead.get(lk) || [];
      list.push({
        id: Number(n.id),
        channel: String(n.channel || 'call'),
        outcome: String(n.outcome || ''),
        note: String(n.note || ''),
        followUpDate: n.follow_up_date || null,
        createdByOwnerEmail: String(n.created_by_owner_email || ''),
        createdAt: String(n.created_at || ''),
      });
      notesByLead.set(lk, list);
    }

    const seenEmails = new Set<string>();
    const allLeads: Array<Record<string, any>> = [];

    for (const u of users) {
      const userId = String(u.id);
      const authSub = String(u.auth_subject || userId);
      const email = String(u.email || '').trim().toLowerCase();
      if (email) seenEmails.add(email);
      const leadKey = `uid:${userId}`;
      const crm = crmByLeadKey.get(leadKey) || crmByUser.get(userId) || crmByEmail.get(email) || null;

      const userSites = [
        ...(sitesByOwner.get(userId) || []),
        ...(authSub !== userId ? sitesByOwner.get(authSub) || [] : []),
      ];
      const assignedSite = crm?.assigned_website_id
        ? siteByWebsiteId.get(String(crm.assigned_website_id)) || userSites[0] || null
        : userSites[0] || null;
      const primaryWebsiteId = assignedSite ? String(assignedSite.website_id) : '';
      const primaryDeal = primaryWebsiteId
        ? dealByWebsiteId.get(primaryWebsiteId) || (dealsByUser.get(userId) || [])[0] || null
        : (dealsByUser.get(userId) || [])[0] || null;

      const targetSiteId = primaryWebsiteId || String(primaryDeal?.website_id || '');
      const siteOffline = targetSiteId ? offlineByWebsite.get(targetSiteId) || [] : [];
      const siteInvoices = targetSiteId ? invoicesByWebsite.get(targetSiteId) || [] : [];
      const userOnline = [
        ...(onlineByOwner.get(userId) || []),
        ...(authSub !== userId ? onlineByOwner.get(authSub) || [] : []),
      ];

      const verifiedOfflineInr = siteOffline
        .filter((p) => String(p.status) === 'verified')
        .reduce((s, p) => s + Number(p.amount_inr || 0), 0);
      const pendingOfflineInr = siteOffline
        .filter((p) => String(p.status) === 'recorded')
        .reduce((s, p) => s + Number(p.amount_inr || 0), 0);
      const verifiedOnlineInr = userOnline
        .filter((p) => String(p.status) === 'paid')
        .reduce((s, p) => s + Number(p.amount_inr || 0), 0);
      const expectedAmountInr = Math.max(
        Number(primaryDeal?.selling_price_inr || 0),
        siteOffline.reduce((m, p) => Math.max(m, Number(p.expected_amount_inr || 0)), 0)
      );

      const isComplimentary =
        String(primaryDeal?.payment_mode || '') === 'complimentary' ||
        String(primaryDeal?.payment_status || '') === 'complimentary' ||
        compUsers.has(userId);
      const verifiedPaidTotalInr = verifiedOfflineInr + verifiedOnlineInr;
      const remainingBalanceInr = isComplimentary
        ? 0
        : Math.max(0, expectedAmountInr - verifiedPaidTotalInr);

      const hasEntitlement = targetSiteId ? entitlementByWebsite.has(targetSiteId) : false;
      const isPaid =
        (expectedAmountInr > 0 && verifiedPaidTotalInr >= expectedAmountInr) ||
        verifiedOnlineInr > 0 ||
        String(primaryDeal?.payment_status || '') === 'paid';
      const isPartiallyPaid = !isPaid && verifiedPaidTotalInr > 0;

      let paymentStage: 'paid' | 'partially_paid' | 'unpaid' | 'complimentary' | 'abandoned' =
        'unpaid';
      if (isPaid) paymentStage = 'paid';
      else if (isPartiallyPaid) paymentStage = 'partially_paid';
      else if (isComplimentary) paymentStage = 'complimentary';

      const intake = parseJsonSafe<Record<string, any>>(crm?.business_intake_json, {});
      const siteParsed = assignedSite?.parsed || {};

      const rawPhone =
        crm?.collected_phone ||
        intake.phone ||
        phoneByUser.get(userId) ||
        phoneByUser.get(authSub) ||
        siteParsed.phone ||
        '';
      const rawWhatsapp =
        crm?.collected_whatsapp ||
        intake.whatsapp ||
        siteParsed.whatsapp ||
        rawPhone ||
        '';
      const cleanPhone = sanitizeContactDigits(rawPhone);
      const cleanWhatsapp = sanitizeContactDigits(rawWhatsapp);

      const isPublished = assignedSite ? String(assignedSite.status) === 'published' : false;
      const approvalStatus: ApprovalStatus = VALID_APPROVAL_STATUSES.has(
        String(crm?.approval_status || '') as ApprovalStatus
      )
        ? (String(crm?.approval_status) as ApprovalStatus)
        : isPublished
          ? 'approved'
          : 'pending_preview';
      const deliveryStatus: DeliveryStatus = isPublished
        ? 'delivered'
        : crm?.delivery_status && String(crm.delivery_status) !== 'delivered'
          ? (String(crm.delivery_status) as DeliveryStatus)
          : assignedSite
            ? approvalStatus === 'approved'
              ? 'approved'
              : 'in_development'
            : 'not_started';

      const contactStatus: ContactStatus = VALID_CONTACT_STATUSES.has(
        String(crm?.contact_status || '') as ContactStatus
      )
        ? (String(crm?.contact_status) as ContactStatus)
        : isPaid
          ? 'won'
          : 'new_lead';

      const followUpDate = crm?.follow_up_date ? String(crm.follow_up_date) : null;
      const isFollowUpDue = Boolean(
        followUpDate &&
          followUpDate <= todayDate &&
          deliveryStatus !== 'delivered' &&
          contactStatus !== 'not_interested'
      );

      allLeads.push({
        leadKey,
        customerUserId: userId,
        email,
        fullName: String(u.full_name || '').trim() || email.split('@')[0],
        accountStatus: String(u.status || 'active'),
        createdAt: String(u.created_at || ''),
        registrationType: 'registered',
        phone: cleanPhone,
        whatsapp: cleanWhatsapp,
        hasValidPhone: Boolean(cleanPhone),
        hasValidWhatsapp: Boolean(cleanWhatsapp),
        whatsappConsent: Boolean(crm?.whatsapp_consent),
        whatsappConsentNote: String(crm?.whatsapp_consent_note || ''),
        contactStatus,
        followUpDate,
        isFollowUpDue,
        lastContactedAt: crm?.last_contacted_at || null,
        paymentStage,
        expectedAmountInr,
        verifiedOfflineInr,
        pendingOfflineInr,
        verifiedOnlineInr,
        verifiedPaidTotalInr,
        remainingBalanceInr,
        hasActiveEntitlement: hasEntitlement,
        websiteCount: userSites.length,
        website: assignedSite
          ? {
              tenantRowId: assignedSite.tenantRowId,
              websiteId: String(assignedSite.website_id),
              publicSlug: String(assignedSite.public_slug),
              businessName: String(assignedSite.business_name),
              status: String(assignedSite.status),
              published: isPublished,
              publishedAt: assignedSite.published_at || null,
              templateId: String(siteParsed.templateId || 'custom-business'),
              templateName: String(siteParsed.template?.name || siteParsed.templateId || ''),
              category: String(siteParsed.category || ''),
              address: String(siteParsed.address || addressByUser.get(userId) || ''),
              phone: sanitizeContactDigits(siteParsed.phone),
              whatsapp: sanitizeContactDigits(siteParsed.whatsapp),
              logoText: String(siteParsed.logoText || ''),
              logoImage: String(siteParsed.logoImage || ''),
              bannerImage: String(siteParsed.bannerImage || ''),
              galleryImages: Array.isArray(siteParsed.galleryImages) ? siteParsed.galleryImages : [],
              businessHours: String(siteParsed.businessHours || ''),
              mapLocation: String(siteParsed.mapLocation || ''),
              seoTitle: String(siteParsed.seoTitle || ''),
              seoDescription: String(siteParsed.seoDescription || ''),
              productCount: assignedSite.productCount,
              serviceCount: assignedSite.serviceCount,
            }
          : null,
        businessIntake: {
          businessName: String(intake.businessName || assignedSite?.business_name || ''),
          category: String(intake.category || siteParsed.category || ''),
          address: String(intake.address || siteParsed.address || addressByUser.get(userId) || ''),
          phone: cleanPhone,
          whatsapp: cleanWhatsapp,
          logoText: String(intake.logoText || siteParsed.logoText || ''),
          logoImage: String(intake.logoImage || siteParsed.logoImage || ''),
          bannerImage: String(intake.bannerImage || siteParsed.bannerImage || ''),
          galleryImages: Array.isArray(intake.galleryImages)
            ? intake.galleryImages
            : Array.isArray(siteParsed.galleryImages)
              ? siteParsed.galleryImages
              : [],
          businessHours: String(intake.businessHours || siteParsed.businessHours || ''),
          mapLocation: String(intake.mapLocation || siteParsed.mapLocation || ''),
          seoTitle: String(intake.seoTitle || siteParsed.seoTitle || ''),
          seoDescription: String(intake.seoDescription || siteParsed.seoDescription || ''),
          productsCatalogNote: String(intake.productsCatalogNote || ''),
          servicesNote: String(intake.servicesNote || ''),
          menuNote: String(intake.menuNote || ''),
        },
        deal: primaryDeal
          ? {
              id: Number(primaryDeal.id),
              dealNumber: String(primaryDeal.deal_number),
              websiteId: String(primaryDeal.website_id),
              templateId: String(primaryDeal.template_id),
              packageName: String(primaryDeal.package_name),
              billingCycle: String(primaryDeal.billing_cycle || 'one_time'),
              sellingPriceInr: Number(primaryDeal.selling_price_inr || 0),
              paymentMode: String(primaryDeal.payment_mode),
              paymentStatus: String(primaryDeal.payment_status),
              dealStatus: String(primaryDeal.deal_status),
              notes: String(primaryDeal.notes || ''),
            }
          : null,
        offlinePayments: siteOffline.map((op) => ({
          id: Number(op.id),
          amountInr: Number(op.amount_inr || 0),
          expectedAmountInr: Number(op.expected_amount_inr || 0),
          method: String(op.method),
          paymentKind: String(op.payment_kind || 'full'),
          status: String(op.status),
          paymentDate: String(op.payment_date || ''),
          referenceNumber: String(op.reference_number || ''),
          receiptNote: String(op.receipt_note || ''),
          createdAt: String(op.created_at || ''),
        })),
        invoices: siteInvoices.map((inv) => ({
          id: Number(inv.id),
          invoiceNumber: String(inv.invoice_number),
          totalInr: Number(inv.total_inr || 0),
          paymentMethod: String(inv.payment_method || ''),
          externalReceiptRef: String(inv.external_receipt_ref || ''),
          issuedAt: String(inv.issued_at || ''),
        })),
        approvalStatus,
        approvalNote: String(crm?.approval_note || ''),
        approvedAt: crm?.approved_at || null,
        approvedByCustomerName: String(crm?.approved_by_customer_name || ''),
        deliveryStatus,
        deliveredAt: crm?.delivered_at || (isPublished ? assignedSite?.published_at : null) || null,
        notes: notesByLead.get(leadKey) || [],
      });
    }

    // Include abandoned OTP registrations that never finished account creation
    const seenAbandoned = new Set<string>();
    for (const o of otps) {
      const email = String(o.email || '').trim().toLowerCase();
      if (!email || seenEmails.has(email) || seenAbandoned.has(email)) continue;
      seenAbandoned.add(email);
      const leadKey = `abandoned:${email}`;
      const crm = crmByLeadKey.get(leadKey) || crmByEmail.get(email) || null;
      const meta = parseJsonSafe<Record<string, any>>(o.metadata_json, {});
      const cleanPhone = sanitizeContactDigits(crm?.collected_phone || meta.phone || '');
      const cleanWa = sanitizeContactDigits(crm?.collected_whatsapp || meta.whatsapp || cleanPhone);
      const followUpDate = crm?.follow_up_date ? String(crm.follow_up_date) : null;
      const contactStatus: ContactStatus = VALID_CONTACT_STATUSES.has(
        String(crm?.contact_status || '') as ContactStatus
      )
        ? (String(crm?.contact_status) as ContactStatus)
        : 'new_lead';

      allLeads.push({
        leadKey,
        customerUserId: '',
        email,
        fullName: String(meta.fullName || meta.name || email.split('@')[0]),
        accountStatus: o.consumed_at ? 'otp_verified_incomplete' : 'abandoned_otp',
        createdAt: String(o.created_at || ''),
        registrationType: 'abandoned',
        phone: cleanPhone,
        whatsapp: cleanWa,
        hasValidPhone: Boolean(cleanPhone),
        hasValidWhatsapp: Boolean(cleanWa),
        whatsappConsent: Boolean(crm?.whatsapp_consent),
        whatsappConsentNote: String(crm?.whatsapp_consent_note || ''),
        contactStatus,
        followUpDate,
        isFollowUpDue: Boolean(followUpDate && followUpDate <= todayDate && contactStatus !== 'not_interested'),
        lastContactedAt: crm?.last_contacted_at || null,
        paymentStage: 'abandoned',
        expectedAmountInr: 0,
        verifiedOfflineInr: 0,
        pendingOfflineInr: 0,
        verifiedOnlineInr: 0,
        verifiedPaidTotalInr: 0,
        remainingBalanceInr: 0,
        hasActiveEntitlement: false,
        websiteCount: 0,
        website: null,
        businessIntake: parseJsonSafe<Record<string, any>>(crm?.business_intake_json, {}),
        deal: null,
        offlinePayments: [],
        invoices: [],
        approvalStatus: 'pending_preview',
        approvalNote: '',
        approvedAt: null,
        approvedByCustomerName: '',
        deliveryStatus: 'not_started',
        deliveredAt: null,
        notes: notesByLead.get(leadKey) || [],
      });
    }

    // Compute exact 9 Owner Reports from genuine non-filtered D1 aggregates
    const verifiedOfflineRevenueInr = offlinePayments
      .filter((p) => String(p.status) === 'verified')
      .reduce((s, p) => s + Number(p.amount_inr || 0), 0);
    const verifiedOnlineRevenueInr = onlinePayments
      .filter((p) => String(p.status) === 'paid')
      .reduce((s, p) => s + Number(p.amount_inr || 0), 0);
    const pendingOfflineInrTotal = offlinePayments
      .filter((p) => String(p.status) === 'recorded')
      .reduce((s, p) => s + Number(p.amount_inr || 0), 0);

    const reports = {
      totalRegisteredCustomers: allLeads.filter((l) => l.registrationType === 'registered').length,
      newRegistrations7d: allLeads.filter(
        (l) => l.registrationType === 'registered' && l.createdAt >= sevenDaysAgo
      ).length,
      newRegistrations30d: allLeads.filter(
        (l) => l.registrationType === 'registered' && l.createdAt >= thirtyDaysAgo
      ).length,
      unpaidLeads: allLeads.filter((l) => l.paymentStage === 'unpaid').length,
      abandonedRegistrations: allLeads.filter((l) => l.paymentStage === 'abandoned').length,
      followUpsDue: allLeads.filter((l) => l.isFollowUpDue).length,
      dealsInProgress: allLeads.filter(
        (l) => l.deal && l.deliveryStatus !== 'delivered' && l.deal.dealStatus !== 'revoked'
      ).length,
      websitesUnderDevelopment: allLeads.filter(
        (l) => l.website && !l.website.published
      ).length,
      partiallyPaidCustomers: allLeads.filter((l) => l.paymentStage === 'partially_paid').length,
      fullyPaidCustomers: allLeads.filter((l) => l.paymentStage === 'paid').length,
      websitesDelivered: allLeads.filter(
        (l) => l.website && l.website.published && l.deliveryStatus === 'delivered'
      ).length,
      verifiedRevenueInr: verifiedOfflineRevenueInr + verifiedOnlineRevenueInr,
      verifiedOfflineRevenueInr,
      verifiedOnlineRevenueInr,
      pendingUnverifiedInr: pendingOfflineInrTotal,
      outstandingBalanceInr: allLeads.reduce(
        (s, l) => s + Number(l.remainingBalanceInr || 0),
        0
      ),
    };

    // Apply UI filter, search, sort
    let filtered = allLeads;
    if (filter === 'unpaid') filtered = filtered.filter((l) => l.paymentStage === 'unpaid');
    else if (filter === 'partially_paid') filtered = filtered.filter((l) => l.paymentStage === 'partially_paid');
    else if (filter === 'paid') filtered = filtered.filter((l) => l.paymentStage === 'paid');
    else if (filter === 'abandoned') filtered = filtered.filter((l) => l.paymentStage === 'abandoned');
    else if (filter === 'follow_up_due') filtered = filtered.filter((l) => l.isFollowUpDue);
    else if (filter === 'in_development') filtered = filtered.filter((l) => l.website && !l.website.published);
    else if (filter === 'delivered') filtered = filtered.filter((l) => l.deliveryStatus === 'delivered');
    else if (filter === 'complimentary') filtered = filtered.filter((l) => l.paymentStage === 'complimentary');

    if (search) {
      filtered = filtered.filter((l) => {
        const hay = [
          l.fullName,
          l.email,
          l.phone,
          l.whatsapp,
          l.website?.businessName,
          l.website?.publicSlug,
          l.deal?.dealNumber,
          l.businessIntake?.businessName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(search);
      });
    }

    if (sort === 'oldest') {
      filtered.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    } else if (sort === 'follow_up') {
      filtered.sort((a, b) => {
        const fa = a.followUpDate || '9999-12-31';
        const fb = b.followUpDate || '9999-12-31';
        return fa.localeCompare(fb);
      });
    } else if (sort === 'balance_desc') {
      filtered.sort(
        (a, b) => Number(b.remainingBalanceInr || 0) - Number(a.remainingBalanceInr || 0)
      );
    } else if (sort === 'name_asc') {
      filtered.sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
    } else {
      filtered.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    }

    const templates = TEMPLATES_DATA.map((tpl) => {
      const eff = getTemplateEffectivePackage(tpl.id);
      return {
        id: tpl.id,
        name: tpl.name,
        category: tpl.category,
        badge: tpl.badge,
        description: tpl.description,
        accentColor: tpl.accent_color,
        demoSlug: tpl.demo_slug || '',
        features: tpl.features || [],
        effectivePackageCode: eff?.packageCode || 'free-start',
        effectivePackageName: eff?.packageName || 'Free Start',
        effectivePriceInr: eff?.price ?? 0,
      };
    });

    const razorpay = getRazorpayPreviewStatus(env);
    const readiness = getPaymentReadiness(env);

    return jsonResponse({
      ok: true,
      reports,
      leads: filtered,
      templates,
      packages: PACKAGE_DEFAULTS,
      razorpayStatus: {
        mode: razorpay.mode,
        liveLocked: razorpay.mode === 'live_locked' || !readiness.readyForLivePayments,
      },
      auditLogs: auditLogs.map((a) => ({
        id: Number(a.id),
        action: String(a.action || ''),
        entityType: String(a.entity_type || ''),
        entityId: String(a.entity_id || ''),
        details: parseJsonSafe(a.metadata_json, {}),
        createdAt: String(a.created_at || ''),
      })),
    });
  } catch (err: any) {
    console.error('[reseller-crm GET] error:', err);
    return errorJson('Unable to load Owner Reseller CRM.', 500);
  }
}

async function handleCrmMutation(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const db = env.DB;
  await ensureCrmTables(db);
  const body = await parseJsonBody<Record<string, any>>(request);
  if (!body) return errorJson('Invalid JSON request body.', 400);
  const action = sanitizeText(String(body.action || ''), 60).toLowerCase();

  try {
    // ------------------------------------------------------------------------
    // 1. Update Lead Contact, Status, Follow-Up & Explicit WhatsApp Consent
    // ------------------------------------------------------------------------
    if (action === 'update_lead_contact') {
      const leadKey = sanitizeText(String(body.leadKey || ''), 140);
      const email = sanitizeText(String(body.email || ''), 160).toLowerCase();
      const customerUserId = sanitizeText(String(body.customerUserId || ''), 120);
      if (!leadKey || !email) return errorJson('leadKey and email are required.', 400);

      const contactStatus = String(body.contactStatus || 'contacted') as ContactStatus;
      if (!VALID_CONTACT_STATUSES.has(contactStatus)) {
        return errorJson('Invalid contactStatus value.', 400);
      }

      const phone = sanitizeContactDigits(body.collectedPhone);
      if (body.collectedPhone && !phone) {
        return errorJson('Phone number must contain 10â€“15 valid digits.', 400);
      }
      const whatsapp = sanitizeContactDigits(body.collectedWhatsapp);
      if (body.collectedWhatsapp && !whatsapp) {
        return errorJson('WhatsApp number must contain 10â€“15 valid digits.', 400);
      }

      const followUpDate = body.followUpDate ? formatIsoDateOnly(body.followUpDate) : null;
      if (body.followUpDate && !followUpDate) {
        return errorJson('followUpDate must be YYYY-MM-DD.', 400);
      }

      const whatsappConsent = body.whatsappConsent ? 1 : 0;
      const whatsappConsentNote = sanitizeText(String(body.whatsappConsentNote || ''), 240);
      const customerName = sanitizeText(String(body.customerName || ''), 140);

      await db
        .prepare(
          `INSERT INTO owner_customer_crm (
             lead_key, customer_user_id, customer_email, customer_name,
             collected_phone, collected_whatsapp, whatsapp_consent, whatsapp_consent_note,
             contact_status, follow_up_date, last_contacted_at, updated_by_owner_id,
             created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, datetime('now'), datetime('now'))
           ON CONFLICT(lead_key) DO UPDATE SET
             collected_phone = CASE WHEN excluded.collected_phone != '' THEN excluded.collected_phone ELSE owner_customer_crm.collected_phone END,
             collected_whatsapp = CASE WHEN excluded.collected_whatsapp != '' THEN excluded.collected_whatsapp ELSE owner_customer_crm.collected_whatsapp END,
             whatsapp_consent = excluded.whatsapp_consent,
             whatsapp_consent_note = CASE WHEN excluded.whatsapp_consent_note != '' THEN excluded.whatsapp_consent_note ELSE owner_customer_crm.whatsapp_consent_note END,
             contact_status = excluded.contact_status,
             follow_up_date = excluded.follow_up_date,
             last_contacted_at = datetime('now'),
             updated_by_owner_id = excluded.updated_by_owner_id,
             updated_at = datetime('now')`
        )
        .bind(
          leadKey,
          customerUserId,
          email,
          customerName,
          phone,
          whatsapp,
          whatsappConsent,
          whatsappConsentNote,
          contactStatus,
          followUpDate,
          auth.user.id
        )
        .run();

      const optionalNote = sanitizeText(String(body.note || ''), 600);
      if (optionalNote) {
        const channel = VALID_NOTE_CHANNELS.has(String(body.channel || 'call'))
          ? String(body.channel || 'call')
          : 'call';
        await db
          .prepare(
            `INSERT INTO owner_customer_crm_notes
             (lead_key, customer_user_id, website_id, channel, outcome, note, follow_up_date, created_by_owner_id, created_by_owner_email)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            leadKey,
            customerUserId,
            sanitizeText(String(body.websiteId || ''), 120),
            channel,
            sanitizeText(String(body.outcome || contactStatus), 80),
            optionalNote,
            followUpDate,
            auth.user.id,
            auth.user.email || auth.user.id
          )
          .run();
      }

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: 'owner',
        action: 'CRM_LEAD_CONTACT_UPDATED',
        targetType: 'owner_customer_crm',
        targetId: leadKey,
        details: { contactStatus, followUpDate, whatsappConsent: Boolean(whatsappConsent) },
      });

      return jsonResponse({ ok: true, leadKey, contactStatus, followUpDate });
    }

    // ------------------------------------------------------------------------
    // 2. Add Call / WhatsApp / Sales History Note
    // ------------------------------------------------------------------------
    if (action === 'add_contact_note') {
      const leadKey = sanitizeText(String(body.leadKey || ''), 140);
      const email = sanitizeText(String(body.email || ''), 160).toLowerCase();
      const note = sanitizeText(String(body.note || ''), 800).trim();
      if (!leadKey || !note) return errorJson('leadKey and note are required.', 400);

      const channel = VALID_NOTE_CHANNELS.has(String(body.channel || 'call'))
        ? String(body.channel || 'call')
        : 'call';
      const outcome = sanitizeText(String(body.outcome || ''), 100);
      const followUpDate = body.followUpDate ? formatIsoDateOnly(body.followUpDate) : null;
      const customerUserId = sanitizeText(String(body.customerUserId || ''), 120);
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);

      if (email) {
        await db
          .prepare(
            `INSERT INTO owner_customer_crm (lead_key, customer_user_id, customer_email, contact_status, follow_up_date, last_contacted_at, updated_by_owner_id)
             VALUES (?, ?, ?, 'contacted', ?, datetime('now'), ?)
             ON CONFLICT(lead_key) DO UPDATE SET
               follow_up_date = COALESCE(excluded.follow_up_date, owner_customer_crm.follow_up_date),
               last_contacted_at = datetime('now'),
               updated_by_owner_id = excluded.updated_by_owner_id,
               updated_at = datetime('now')`
          )
          .bind(leadKey, customerUserId, email, followUpDate, auth.user.id)
          .run();
      }

      const ins = await db
        .prepare(
          `INSERT INTO owner_customer_crm_notes
           (lead_key, customer_user_id, website_id, channel, outcome, note, follow_up_date, created_by_owner_id, created_by_owner_email)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          leadKey,
          customerUserId,
          websiteId,
          channel,
          outcome,
          note,
          followUpDate,
          auth.user.id,
          auth.user.email || auth.user.id
        )
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: 'owner',
        action: 'CRM_CONTACT_NOTE_ADDED',
        targetType: 'owner_customer_crm_notes',
        targetId: String(ins.meta?.last_row_id || leadKey),
        details: { leadKey, channel, outcome, followUpDate },
      });

      return jsonResponse({ ok: true, id: Number(ins.meta?.last_row_id || 0) }, 201);
    }

    // ------------------------------------------------------------------------
    // 3. Collect & Safely Update Business Information (With Overwrite Confirmation)
    // ------------------------------------------------------------------------
    if (action === 'collect_update_business_info') {
      const leadKey = sanitizeText(String(body.leadKey || ''), 140);
      const email = sanitizeText(String(body.email || ''), 160).toLowerCase();
      const customerUserId = sanitizeText(String(body.customerUserId || ''), 120);
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      if (!leadKey || !email) return errorJson('leadKey and email are required.', 400);

      const intake = (body.businessIntake && typeof body.businessIntake === 'object'
        ? body.businessIntake
        : body) as Record<string, any>;

      const cleanPhone = sanitizeContactDigits(intake.phone);
      const cleanWhatsapp = sanitizeContactDigits(intake.whatsapp || intake.phone);
      const cleanMap = intake.mapLocation ? validateSafeHttpUrl(intake.mapLocation, 500) : '';
      if (intake.mapLocation && !cleanMap) {
        return errorJson('Map URL must start with https:// or http://.', 400);
      }

      const nextIntake = {
        businessName: sanitizeText(String(intake.businessName || ''), 140),
        category: sanitizeText(String(intake.category || ''), 80),
        address: sanitizeText(String(intake.address || ''), 300),
        phone: cleanPhone,
        whatsapp: cleanWhatsapp,
        logoText: sanitizeText(String(intake.logoText || ''), 12).toUpperCase(),
        logoImage: validateSafeImageSource(intake.logoImage),
        bannerImage: validateSafeImageSource(intake.bannerImage),
        galleryImages: Array.isArray(intake.galleryImages)
          ? validateGalleryImages(intake.galleryImages)
          : [],
        businessHours: sanitizeText(String(intake.businessHours || ''), 200),
        mapLocation: cleanMap,
        seoTitle: sanitizeText(String(intake.seoTitle || ''), 160),
        seoDescription: sanitizeText(String(intake.seoDescription || ''), 320),
        productsCatalogNote: sanitizeText(String(intake.productsCatalogNote || ''), 600),
        servicesNote: sanitizeText(String(intake.servicesNote || ''), 600),
        menuNote: sanitizeText(String(intake.menuNote || ''), 600),
      };

      // If website exists and syncRequested !== false, check overwrite guard before changing existing customer content
      if (websiteId && body.syncToWebsite !== false) {
        const site = await db
          .prepare(
            `SELECT rowid AS tenant_row_id, website_id, owner_id, public_slug, business_name, website_json, status
             FROM customer_website_publications WHERE website_id = ? LIMIT 1`
          )
          .bind(websiteId)
          .first<Record<string, any>>();
        if (!site) return errorJson('Assigned website not found.', 404);

        const currentJson = parseJsonSafe<Record<string, any>>(site.website_json, {});
        const overwriting: string[] = [];
        const checkField = (label: string, existingVal: unknown, incomingVal: unknown) => {
          const ex = String(existingVal || '').trim();
          const inc = String(incomingVal || '').trim();
          if (ex && inc && ex !== inc) overwriting.push(label);
        };
        checkField('Business Name', site.business_name, nextIntake.businessName);
        checkField('Address', currentJson.address, nextIntake.address);
        checkField('Phone', currentJson.phone, nextIntake.phone);
        checkField('WhatsApp', currentJson.whatsapp, nextIntake.whatsapp);
        checkField('Map Location', currentJson.mapLocation, nextIntake.mapLocation);
        checkField('Business Hours', currentJson.businessHours, nextIntake.businessHours);
        checkField('SEO Title', currentJson.seoTitle, nextIntake.seoTitle);

        if (overwriting.length > 0 && body.confirmOverwrite !== true) {
          return jsonResponse(
            {
              error: `Existing customer content would be overwritten (${overwriting.join(', ')}). Confirm overwrite to proceed safely.`,
              code: 'CONFIRM_OVERWRITE_REQUIRED',
              existingFields: overwriting,
            },
            409
          );
        }

        const mergedJson: Record<string, any> = {
          ...currentJson,
          ...(nextIntake.businessName ? { businessName: nextIntake.businessName, name: nextIntake.businessName } : {}),
          ...(nextIntake.category ? { category: nextIntake.category } : {}),
          ...(nextIntake.address ? { address: nextIntake.address } : {}),
          ...(nextIntake.phone ? { phone: nextIntake.phone } : {}),
          ...(nextIntake.whatsapp ? { whatsapp: nextIntake.whatsapp } : {}),
          ...(nextIntake.logoText ? { logoText: nextIntake.logoText } : {}),
          ...(nextIntake.logoImage ? { logoImage: nextIntake.logoImage } : {}),
          ...(nextIntake.bannerImage ? { bannerImage: nextIntake.bannerImage } : {}),
          ...(nextIntake.galleryImages.length > 0 ? { galleryImages: nextIntake.galleryImages } : {}),
          ...(nextIntake.businessHours ? { businessHours: nextIntake.businessHours } : {}),
          ...(nextIntake.mapLocation ? { mapLocation: nextIntake.mapLocation } : {}),
          ...(nextIntake.seoTitle ? { seoTitle: nextIntake.seoTitle } : {}),
          ...(nextIntake.seoDescription ? { seoDescription: nextIntake.seoDescription } : {}),
        };

        const nextBusinessName = nextIntake.businessName || String(site.business_name);
        await db
          .prepare(
            `UPDATE customer_website_publications
             SET business_name = ?, website_json = ?, updated_at = datetime('now')
             WHERE website_id = ?`
          )
          .bind(nextBusinessName, JSON.stringify(mergedJson), websiteId)
          .run();

        // Optional structured products/services addition (appended safely without deleting customer items)
        if (body.newProduct && typeof body.newProduct === 'object' && body.newProduct.name) {
          const pName = sanitizeText(String(body.newProduct.name), 120);
          const pPrice = clampInt(body.newProduct.priceInr);
          const pCat = sanitizeText(String(body.newProduct.category || 'Featured'), 80);
          const pDesc = sanitizeText(String(body.newProduct.description || ''), 500);
          if (pName && pPrice > 0) {
            await db
              .prepare(
                `INSERT INTO store_products
                 (website_id, owner_id, sku, name, category, description, price_inr, stock_qty, is_active, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 100, 1, datetime('now'), datetime('now'))`
              )
              .bind(websiteId, String(site.owner_id), `SKU-${randomHex(3).toUpperCase()}`, pName, pCat, pDesc, pPrice)
              .run();
          }
        }
        if (body.newService && typeof body.newService === 'object' && body.newService.name) {
          const sName = sanitizeText(String(body.newService.name), 120);
          const sPrice = clampInt(body.newService.priceInr);
          const sDur = clampInt(body.newService.durationMinutes || 30, 1440) || 30;
          const sDesc = sanitizeText(String(body.newService.description || ''), 500);
          if (sName) {
            try {
              await db
                .prepare(
                  `INSERT INTO tenant_services
                   (website_id, owner_id, name, category, description, price_inr, duration_minutes, is_active)
                   VALUES (?, ?, ?, 'Service', ?, ?, ?, 1)`
                )
                .bind(websiteId, String(site.owner_id), sName, sDesc, sPrice, sDur)
                .run();
            } catch {}
          }
        }
      }

      await db
        .prepare(
          `INSERT INTO owner_customer_crm (
             lead_key, customer_user_id, customer_email, collected_phone, collected_whatsapp,
             business_intake_json, assigned_website_id, delivery_status, updated_by_owner_id,
             created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
           ON CONFLICT(lead_key) DO UPDATE SET
             collected_phone = CASE WHEN excluded.collected_phone != '' THEN excluded.collected_phone ELSE owner_customer_crm.collected_phone END,
             collected_whatsapp = CASE WHEN excluded.collected_whatsapp != '' THEN excluded.collected_whatsapp ELSE owner_customer_crm.collected_whatsapp END,
             business_intake_json = excluded.business_intake_json,
             assigned_website_id = CASE WHEN excluded.assigned_website_id != '' THEN excluded.assigned_website_id ELSE owner_customer_crm.assigned_website_id END,
             delivery_status = CASE WHEN excluded.assigned_website_id != '' AND owner_customer_crm.delivery_status = 'not_started' THEN 'in_development' ELSE owner_customer_crm.delivery_status END,
             updated_by_owner_id = excluded.updated_by_owner_id,
             updated_at = datetime('now')`
        )
        .bind(
          leadKey,
          customerUserId,
          email,
          cleanPhone,
          cleanWhatsapp,
          JSON.stringify(nextIntake),
          websiteId,
          websiteId ? 'in_development' : 'not_started',
          auth.user.id
        )
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: 'owner',
        action: 'CRM_BUSINESS_INFO_UPDATED',
        targetType: websiteId ? 'customer_website_publications' : 'owner_customer_crm',
        targetId: websiteId || leadKey,
        details: {
          leadKey,
          syncedToWebsite: Boolean(websiteId && body.syncToWebsite !== false),
          confirmOverwrite: Boolean(body.confirmOverwrite),
          businessName: nextIntake.businessName,
        },
      });

      return jsonResponse({ ok: true, businessIntake: nextIntake });
    }

    // ------------------------------------------------------------------------
    // 4. Create Unpublished Customer Website + Unique Sales Deal
    // ------------------------------------------------------------------------
    if (action === 'create_crm_website_deal') {
      const customerUserId = sanitizeText(String(body.customerUserId || ''), 120);
      const email = sanitizeText(String(body.email || ''), 160).toLowerCase();
      if (!customerUserId || !email) {
        return errorJson('Customer must complete account registration before creating a website deal.', 400);
      }

      const cust = await db
        .prepare(`SELECT id, email, role FROM vv_users WHERE id = ? LIMIT 1`)
        .bind(customerUserId)
        .first<{ id: string; email: string; role: string }>();
      if (!cust || cust.role !== 'customer') {
        return errorJson('Registered customer account not found.', 404);
      }

      const businessName = sanitizeText(String(body.businessName || ''), 140).trim();
      if (!businessName || businessName.length < 2) {
        return errorJson('Business name is required (min 2 characters).', 400);
      }

      const templateId = sanitizeText(String(body.templateId || 'grocery-store'), 100).toLowerCase();
      const tpl = TEMPLATES_DATA.find((t) => t.id === templateId);
      if (!tpl) {
        return errorJson('Selected template does not exist in the 49-template catalog.', 400);
      }

      const slug = toSlug(String(body.slug || businessName)).slice(0, 70);
      if (!slug || slug.length < 2) return errorJson('Valid store slug is required.', 400);

      // Duplicate website & duplicate deal prevention
      const dupSlug = await db
        .prepare(`SELECT website_id FROM customer_website_publications WHERE public_slug = ? LIMIT 1`)
        .bind(slug)
        .first<{ website_id: string }>();
      if (dupSlug) {
        return errorJson(`Slug "${slug}" is already taken by another website.`, 409);
      }

      const dupSiteName = await db
        .prepare(
          `SELECT website_id FROM customer_website_publications
           WHERE owner_id = ? AND LOWER(business_name) = LOWER(?) LIMIT 1`
        )
        .bind(cust.id, businessName)
        .first<{ website_id: string }>();
      if (dupSiteName) {
        return errorJson(`Customer already has a website named "${businessName}".`, 409);
      }

      const existingDeal = await db
        .prepare(
          `SELECT id, deal_number, website_id FROM owner_reseller_deals
           WHERE customer_user_id = ? AND deal_status != 'revoked' LIMIT 1`
        )
        .bind(cust.id)
        .first<{ id: number; deal_number: string; website_id: string }>();
      if (existingDeal && body.allowSecondDeal !== true) {
        return jsonResponse(
          {
            error: `Customer already has active sales deal ${existingDeal.deal_number}. Duplicate deals are blocked unless explicitly authorized.`,
            code: 'DUPLICATE_DEAL_BLOCKED',
            existingDealNumber: existingDeal.deal_number,
          },
          409
        );
      }

      const pkgCodeRaw = sanitizeText(String(body.packageCode || 'business-website'), 80).toLowerCase();
      const packageCode =
        isAuthorizedWebsitePackageCode(pkgCodeRaw) || pkgCodeRaw === 'free-start' || pkgCodeRaw === 'custom'
          ? pkgCodeRaw
          : 'business-website';
      const defaultPkg = PACKAGE_DEFAULTS[packageCode] || PACKAGE_DEFAULTS['business-website'];
      const packageName = sanitizeText(String(body.packageName || defaultPkg.name), 140);
      const billingCycleRaw = sanitizeText(String(body.billingCycle || 'one_time'), 24).toLowerCase();
      const billingCycle = ['one_time', 'monthly', 'yearly'].includes(billingCycleRaw)
        ? billingCycleRaw
        : 'one_time';
      const sellingPriceInr =
        body.sellingPriceInr !== undefined ? clampInt(body.sellingPriceInr) : defaultPkg.priceInr;
      const paymentMode = body.paymentMode === 'complimentary' && sellingPriceInr === 0
        ? 'complimentary'
        : 'manual_external';
      const paymentStatus = paymentMode === 'complimentary' ? 'complimentary' : 'unpaid';

      const leadKey = `uid:${cust.id}`;
      const crm = await db
        .prepare(`SELECT business_intake_json, collected_phone, collected_whatsapp FROM owner_customer_crm WHERE lead_key = ? LIMIT 1`)
        .bind(leadKey)
        .first<Record<string, any>>();
      const intake = parseJsonSafe<Record<string, any>>(crm?.business_intake_json, {});

      const websiteId = `web_${randomHex(10)}`;
      const websiteJson = JSON.stringify({
        businessName,
        name: businessName,
        category: intake.category || tpl.category.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        templateId: tpl.id,
        template: { id: tpl.id, name: tpl.name, features: tpl.features || [] },
        packageCode,
        packageName,
        billingCycle,
        tagline: sanitizeText(String(body.tagline || tpl.description), 240),
        description: tpl.description,
        logoText: intake.logoText || businessName.slice(0, 6).toUpperCase() || 'VV',
        ...(intake.logoImage ? { logoImage: intake.logoImage } : {}),
        ...(intake.bannerImage ? { bannerImage: intake.bannerImage } : {}),
        ...(Array.isArray(intake.galleryImages) ? { galleryImages: intake.galleryImages } : {}),
        primaryColor: tpl.accent_color || '#D4AF37',
        accentColor: '#0D0D14',
        phone: intake.phone || crm?.collected_phone || '',
        whatsapp: intake.whatsapp || crm?.collected_whatsapp || '',
        address: intake.address || '',
        businessHours: intake.businessHours || '',
        mapLocation: intake.mapLocation || '',
        seoTitle: intake.seoTitle || businessName,
        seoDescription: intake.seoDescription || tpl.description.slice(0, 160),
        currency: 'INR',
        language: 'en',
        timezone: 'Asia/Kolkata',
      });

      // Always keep website unpublished until customer preview approval + verified payment
      const siteInsert = await db
        .prepare(
          `INSERT INTO customer_website_publications
           (website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'unpublished', '', datetime('now'), datetime('now'))`
        )
        .bind(websiteId, cust.id, slug, businessName, websiteJson)
        .run();

      const dealNumber = `VV-DEAL-${Date.now().toString(36).toUpperCase()}-${randomHex(2).toUpperCase()}`;
      const dealInsert = await db
        .prepare(
          `INSERT INTO owner_reseller_deals (
             deal_number, website_id, customer_user_id, customer_email, template_id, package_name,
             billing_cycle, base_package_inr, selling_price_inr, payment_mode, payment_status,
             customer_edit_access, customer_publish_permission, deal_status, notes, created_by_owner_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 'active', ?, ?)`
        )
        .bind(
          dealNumber,
          websiteId,
          cust.id,
          cust.email.toLowerCase(),
          tpl.id,
          packageName,
          billingCycle,
          sellingPriceInr,
          sellingPriceInr,
          paymentMode,
          paymentStatus,
          sanitizeText(String(body.notes || ''), 500),
          auth.user.id
        )
        .run();

      await db
        .prepare(
          `INSERT INTO owner_customer_crm (
             lead_key, customer_user_id, customer_email, assigned_website_id, contact_status,
             approval_status, delivery_status, updated_by_owner_id, created_at, updated_at
           ) VALUES (?, ?, ?, ?, 'proposal_sent', 'pending_preview', 'in_development', ?, datetime('now'), datetime('now'))
           ON CONFLICT(lead_key) DO UPDATE SET
             assigned_website_id = excluded.assigned_website_id,
             contact_status = CASE WHEN owner_customer_crm.contact_status = 'new_lead' THEN 'proposal_sent' ELSE owner_customer_crm.contact_status END,
             delivery_status = 'in_development',
             updated_by_owner_id = excluded.updated_by_owner_id,
             updated_at = datetime('now')`
        )
        .bind(leadKey, cust.id, cust.email.toLowerCase(), websiteId, auth.user.id)
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: 'owner',
        action: 'CRM_WEBSITE_DEAL_CREATED',
        targetType: 'owner_reseller_deals',
        targetId: String(dealInsert.meta?.last_row_id || dealNumber),
        details: {
          leadKey,
          websiteId,
          slug,
          templateId: tpl.id,
          packageCode,
          sellingPriceInr,
          paymentStatus,
          siteStatus: 'unpublished',
        },
      });

      return jsonResponse(
        {
          ok: true,
          websiteId,
          tenantRowId: Number(siteInsert.meta?.last_row_id || 0),
          publicSlug: slug,
          dealNumber,
          billingCycle,
          sellingPriceInr,
          paymentStatus,
          status: 'unpublished',
        },
        201
      );
    }

    // ------------------------------------------------------------------------
    // 5. Update Package / Custom Selling Price (Never marks unpaid deals paid)
    // ------------------------------------------------------------------------
    if (action === 'update_deal_pricing') {
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      if (!websiteId) return errorJson('websiteId is required.', 400);
      const deal = await db
        .prepare(`SELECT * FROM owner_reseller_deals WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<Record<string, any>>();
      if (!deal) return errorJson('Sales deal not found for this website.', 404);

      const sellingPriceInr = clampInt(body.sellingPriceInr);
      const packageName = sanitizeText(String(body.packageName || deal.package_name), 140);
      const notes = sanitizeText(String(body.notes ?? deal.notes ?? ''), 500);

      await db
        .prepare(
          `UPDATE owner_reseller_deals
           SET package_name = ?, selling_price_inr = ?, notes = ?, updated_at = datetime('now')
           WHERE id = ?`
        )
        .bind(packageName, sellingPriceInr, notes, deal.id)
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: 'owner',
        action: 'CRM_DEAL_PRICING_UPDATED',
        targetType: 'owner_reseller_deals',
        targetId: String(deal.id),
        details: {
          websiteId,
          previousPriceInr: Number(deal.selling_price_inr || 0),
          sellingPriceInr,
          packageName,
        },
      });

      return jsonResponse({ ok: true, websiteId, sellingPriceInr, packageName });
    }

    // ------------------------------------------------------------------------
    // 6. Record Customer Preview Approval Status
    // ------------------------------------------------------------------------
    if (action === 'record_customer_approval') {
      const leadKey = sanitizeText(String(body.leadKey || ''), 140);
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      const approvalStatus = String(body.approvalStatus || '') as ApprovalStatus;
      if (!leadKey || !websiteId) return errorJson('leadKey and websiteId are required.', 400);
      if (!VALID_APPROVAL_STATUSES.has(approvalStatus)) {
        return errorJson('approvalStatus must be pending_preview, changes_requested, or approved.', 400);
      }

      const site = await db
        .prepare(`SELECT website_id, owner_id, public_slug, status FROM customer_website_publications WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<Record<string, any>>();
      if (!site) return errorJson('Website not found.', 404);

      const email = sanitizeText(String(body.email || ''), 160).toLowerCase();
      const approvalNote = sanitizeText(String(body.approvalNote || ''), 500);
      const approvedBy = sanitizeText(String(body.approvedByCustomerName || ''), 120);
      const nextDelivery: DeliveryStatus =
        String(site.status) === 'published'
          ? 'delivered'
          : approvalStatus === 'approved'
            ? 'approved'
            : approvalStatus === 'changes_requested'
              ? 'in_development'
              : 'preview_ready';

      await db
        .prepare(
          `INSERT INTO owner_customer_crm (
             lead_key, customer_user_id, customer_email, assigned_website_id,
             approval_status, approval_note, approved_at, approved_by_customer_name,
             delivery_status, updated_by_owner_id, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
           ON CONFLICT(lead_key) DO UPDATE SET
             assigned_website_id = excluded.assigned_website_id,
             approval_status = excluded.approval_status,
             approval_note = excluded.approval_note,
             approved_at = CASE WHEN excluded.approval_status = 'approved' THEN datetime('now') ELSE NULL END,
             approved_by_customer_name = excluded.approved_by_customer_name,
             delivery_status = excluded.delivery_status,
             updated_by_owner_id = excluded.updated_by_owner_id,
             updated_at = datetime('now')`
        )
        .bind(
          leadKey,
          String(site.owner_id),
          email || 'customer@local',
          websiteId,
          approvalStatus,
          approvalNote,
          approvalStatus === 'approved' ? new Date().toISOString() : null,
          approvedBy,
          nextDelivery,
          auth.user.id
        )
        .run();

      await db
        .prepare(
          `INSERT INTO owner_customer_crm_notes
           (lead_key, customer_user_id, website_id, channel, outcome, note, created_by_owner_id, created_by_owner_email)
           VALUES (?, ?, ?, 'approval', ?, ?, ?, ?)`
        )
        .bind(
          leadKey,
          String(site.owner_id),
          websiteId,
          approvalStatus,
          approvalNote || `Preview status updated to ${approvalStatus}`,
          auth.user.id,
          auth.user.email || auth.user.id
        )
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: 'owner',
        action: 'CRM_CUSTOMER_APPROVAL_RECORDED',
        targetType: 'customer_website_publications',
        targetId: websiteId,
        details: { leadKey, approvalStatus, approvedBy, nextDelivery },
      });

      return jsonResponse({ ok: true, approvalStatus, deliveryStatus: nextDelivery });
    }

    // ------------------------------------------------------------------------
    // 7. Deliver & Publish Website (Enforces Approval + Verified Payment Rules)
    // ------------------------------------------------------------------------
    if (action === 'deliver_publish_website') {
      const leadKey = sanitizeText(String(body.leadKey || ''), 140);
      const websiteId = sanitizeText(String(body.websiteId || ''), 120);
      if (!leadKey || !websiteId) return errorJson('leadKey and websiteId are required.', 400);

      const site = await db
        .prepare(`SELECT website_id, owner_id, public_slug, business_name, status FROM customer_website_publications WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<Record<string, any>>();
      if (!site) return errorJson('Website not found.', 404);

      const crm = await db
        .prepare(`SELECT approval_status FROM owner_customer_crm WHERE lead_key = ? LIMIT 1`)
        .bind(leadKey)
        .first<{ approval_status: string }>();

      if (crm?.approval_status !== 'approved') {
        return jsonResponse(
          {
            error: 'Customer approval must be recorded before delivering/publishing the live website.',
            code: 'CUSTOMER_APPROVAL_REQUIRED',
          },
          409
        );
      }

      const deal = await db
        .prepare(`SELECT * FROM owner_reseller_deals WHERE website_id = ? LIMIT 1`)
        .bind(websiteId)
        .first<Record<string, any>>();
      const ent = await db
        .prepare(`SELECT id FROM tenant_lifetime_entitlements WHERE website_id = ? AND status = 'active' LIMIT 1`)
        .bind(websiteId)
        .first<{ id: number }>();
      const offRow = await db
        .prepare(
          `SELECT COALESCE(SUM(amount_inr), 0) AS paid FROM offline_payment_records WHERE website_id = ? AND status = 'verified'`
        )
        .bind(websiteId)
        .first<{ paid: number }>();
      const onlineRow = await db
        .prepare(
          `SELECT COALESCE(SUM(amount_inr), 0) AS paid FROM platform_payments WHERE owner_id = ? AND status = 'paid'`
        )
        .bind(String(site.owner_id))
        .first<{ paid: number }>();

      const verifiedTotal = Number(offRow?.paid || 0) + Number(onlineRow?.paid || 0);
      const expectedInr = Number(deal?.selling_price_inr || 0);
      const isComplimentary =
        String(deal?.payment_mode || '') === 'complimentary' ||
        String(deal?.payment_status || '') === 'complimentary';
      const paymentSatisfied =
        Boolean(ent?.id) ||
        isComplimentary ||
        (expectedInr > 0 && verifiedTotal >= expectedInr) ||
        String(deal?.payment_status || '') === 'paid';

      if (!paymentSatisfied) {
        const remaining = Math.max(0, expectedInr - verifiedTotal);
        return jsonResponse(
          {
            error: `Verified payment or active entitlement is required before publishing live (Verified â‚¹${verifiedTotal} / Expected â‚¹${expectedInr}; Remaining balance â‚¹${remaining}).`,
            code: 'PAYMENT_VERIFICATION_REQUIRED',
            remainingBalanceInr: remaining,
          },
          402
        );
      }

      await db
        .prepare(
          `UPDATE customer_website_publications
           SET status = 'published', published_at = COALESCE(NULLIF(published_at, ''), datetime('now')), updated_at = datetime('now')
           WHERE website_id = ?`
        )
        .bind(websiteId)
        .run();

      await db
        .prepare(
          `UPDATE owner_customer_crm
           SET delivery_status = 'delivered', contact_status = 'won', delivered_at = datetime('now'),
               updated_by_owner_id = ?, updated_at = datetime('now')
           WHERE lead_key = ?`
        )
        .bind(auth.user.id, leadKey)
        .run();

      await db
        .prepare(
          `INSERT INTO owner_customer_crm_notes
           (lead_key, customer_user_id, website_id, channel, outcome, note, created_by_owner_id, created_by_owner_email)
           VALUES (?, ?, ?, 'delivery', 'delivered', ?, ?, ?)`
        )
        .bind(
          leadKey,
          String(site.owner_id),
          websiteId,
          `Website published & delivered live at /site/${site.public_slug}`,
          auth.user.id,
          auth.user.email || auth.user.id
        )
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: 'owner',
        action: 'CRM_WEBSITE_DELIVERED',
        targetType: 'customer_website_publications',
        targetId: websiteId,
        details: { leadKey, publicSlug: site.public_slug, verifiedTotal, expectedInr },
      });

      return jsonResponse({
        ok: true,
        websiteId,
        publicSlug: String(site.public_slug),
        status: 'published',
        deliveryStatus: 'delivered',
      });
    }

    return errorJson('Unknown CRM action.', 400);
  } catch (err: any) {
    console.error('[reseller-crm MUTATION] error:', err);
    return errorJson('CRM operation failed safely.', 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleCrmMutation(context);
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  return handleCrmMutation(context);
}

