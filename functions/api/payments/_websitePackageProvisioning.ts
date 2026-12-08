// ============================================================================
// VIJAY VISUALS — SHARED WEBSITE-PACKAGE PROVISIONING
// - One verified one-time payment => exactly one durable lifetime entitlement.
// - Entitlement is persisted and re-read BEFORE any publication update.
// - Webhook and checkout verification share the same idempotent code path.
// - Storefront seller orders never enter this module's entitlement path.
// - Razorpay is the sole platform payment gateway.
// ============================================================================

import {
  FREE_START_PLAN_CODE,
  isAuthorizedWebsitePackageCode,
  isTemplatePlanCode,
} from '../_planTiers';
import {
  checkDurablePackageEntitlement,
  customerApprovalBlockedResponse,
  provisionLifetimeEntitlement,
} from '../_tenantAccess';
import { APPROVED_PACKAGE_CODES, getTemplatePackage } from '../../../src/lib/templatePackageMapping';
import { CloudflareEnv, sanitizeText } from '../_shared';

export type WebhookFlowType = 'platform_subscription' | 'seller_order' | 'domain_service';

export interface WebsitePackageClassificationInput {
  entityType?: string | null;
  purpose?: string | null;
  billingCycle?: string | null;
  planCode?: string | null;
  referenceId?: string | null;
}

export interface WebsitePackageProvisionInput extends WebsitePackageClassificationInput {
  websiteId: string;
  ownerId: string;
  orderId: string;
  razorpayPaymentId: string;
  platformPaymentId?: number | null;
  source: string;
  publishWebsite?: boolean;
}

export interface WebsitePackageProvisionResult {
  handled: boolean;
  oneTimePackage: boolean;
  entitlementId?: number;
  published?: boolean;
  approvalRequired?: boolean;
  entitlementCreatedAt?: string | null;
  publishedAt?: string | null;
}

function text(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function sanitizeSlugSegment(raw: unknown, fallback = 'site'): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || fallback;
}

function parseTemplateNotes(raw: unknown): {
  templateId: string;
  businessName: string;
  packageCode: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
} {
  let notesObj: Record<string, unknown> = {};
  let customObj: Record<string, unknown> = {};
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        notesObj = parsed as Record<string, unknown>;
        const nested = notesObj.customization;
        if (typeof nested === 'string' && nested.trim()) {
          const parsedNested = JSON.parse(nested);
          if (parsedNested && typeof parsedNested === 'object' && !Array.isArray(parsedNested)) {
            customObj = parsedNested as Record<string, unknown>;
          }
        } else if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
          customObj = nested as Record<string, unknown>;
        }
      }
    } catch {
      // Ignore malformed notes JSON and use safe SKU defaults.
    }
  }
  return {
    templateId: sanitizeText(String(customObj.templateId || notesObj.template_id || ''), 80).toLowerCase(),
    businessName: sanitizeText(String(customObj.businessName || notesObj.business_name || ''), 100),
    packageCode: sanitizeText(String(customObj.packageCode || notesObj.package_code || ''), 60).toLowerCase(),
    tagline: sanitizeText(String(customObj.tagline || ''), 160),
    primaryColor: sanitizeText(String(customObj.primaryColor || ''), 20),
    accentColor: sanitizeText(String(customObj.accentColor || ''), 20),
  };
}

export interface PaidTemplateWebsiteInput {
  platformPaymentId: number;
  ownerId: string;
  planCode: string;
  planName?: string | null;
  orderId: string;
  razorpayPaymentId: string;
  notesJson?: string | null;
  existingWebsiteId?: string | null;
}

/**
 * Idempotently resolves or creates an unpublished website draft for a verified
 * pre-website `tpl-*` purchase (`platform_payments.website_id` was NULL) and
 * links `platform_payments.website_id` so entitlement provisioning and customer
 * dashboard status work seamlessly after verified webhook settlement.
 */
export async function ensureWebsiteForPaidTemplateOrder(
  env: CloudflareEnv,
  input: PaidTemplateWebsiteInput
): Promise<string | null> {
  const existing = String(input.existingWebsiteId || '').trim();
  if (existing) return existing;

  const planCode = text(input.planCode);
  if (!env.DB || !input.platformPaymentId || !input.ownerId || !isTemplatePlanCode(planCode)) {
    return null;
  }

  // 1. Re-read platform_payments in case a concurrent worker linked it first.
  const currentLedger = await env.DB.prepare(
    'SELECT website_id FROM platform_payments WHERE id = ? LIMIT 1'
  )
    .bind(input.platformPaymentId)
    .first<{ website_id: string | null }>();
  if (currentLedger?.website_id && String(currentLedger.website_id).trim()) {
    return String(currentLedger.website_id).trim();
  }

  // 2. Check durable entitlement tables by payment identity before creating a site.
  const paymentRef = String(input.razorpayPaymentId || '').trim();
  let linkedWebsiteId = '';
  try {
    const viaLink = await env.DB.prepare(
      `SELECT le.website_id
       FROM platform_payment_entitlements ppe
       INNER JOIN tenant_lifetime_entitlements le ON le.id = ppe.entitlement_id
       WHERE ppe.payment_id = ? AND le.website_id <> ''
       LIMIT 1`
    )
      .bind(input.platformPaymentId)
      .first<{ website_id: string }>();
    if (viaLink?.website_id) linkedWebsiteId = viaLink.website_id;
  } catch {
    // Ignore optional join if schema is minimal.
  }

  if (!linkedWebsiteId && paymentRef) {
    try {
      const viaEnt = await env.DB.prepare(
        `SELECT website_id FROM tenant_lifetime_entitlements
         WHERE (payment_reference = ? OR source_reference = ?) AND website_id <> ''
         LIMIT 1`
      )
        .bind(paymentRef, paymentRef)
        .first<{ website_id: string }>();
      if (viaEnt?.website_id) linkedWebsiteId = viaEnt.website_id;
    } catch {
      const viaEnt = await env.DB.prepare(
        `SELECT website_id FROM tenant_lifetime_entitlements
         WHERE source_reference = ? AND website_id <> ''
         LIMIT 1`
      )
        .bind(paymentRef)
        .first<{ website_id: string }>();
      if (viaEnt?.website_id) linkedWebsiteId = viaEnt.website_id;
    }
  }

  if (linkedWebsiteId) {
    await env.DB.prepare(
      `UPDATE platform_payments
       SET website_id = ?, updated_at = datetime('now')
       WHERE id = ? AND (website_id IS NULL OR website_id = '')`
    )
      .bind(linkedWebsiteId, input.platformPaymentId)
      .run();
    return linkedWebsiteId;
  }

  // 3. Deterministic draft website creation (safe against concurrent replays).
  const parsedNotes = parseTemplateNotes(input.notesJson);
  const templateId = parsedNotes.templateId || planCode.slice(4);
  const assignment = getTemplatePackage(templateId);
  const packageCode =
    assignment?.packageCode ||
    (parsedNotes.packageCode && parsedNotes.packageCode in APPROVED_PACKAGE_CODES
      ? parsedNotes.packageCode
      : 'business-website');
  const packageMeta =
    APPROVED_PACKAGE_CODES[packageCode as keyof typeof APPROVED_PACKAGE_CODES];
  const planTier =
    packageCode === 'starter-website'
      ? 'starter_website'
      : packageCode === 'ecommerce-website'
        ? 'ecommerce_website'
        : 'website_only';
  const businessName =
    parsedNotes.businessName ||
    sanitizeText(String(input.planName || ''), 100) ||
    `${packageMeta?.name || 'Website'} — ${templateId}`;

  const orderTag =
    String(input.orderId || '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(-10)
      .toLowerCase() || 'ord';
  const websiteId = `tpl_${input.platformPaymentId}_${orderTag}`.slice(0, 60);
  const slugBase = sanitizeSlugSegment(businessName, sanitizeSlugSegment(templateId, 'site'));

  let publicSlug = `${slugBase}-${input.platformPaymentId}`.slice(0, 60);
  const clash = await env.DB.prepare(
    'SELECT website_id FROM customer_website_publications WHERE public_slug = ? LIMIT 1'
  )
    .bind(publicSlug)
    .first<{ website_id: string }>();
  if (clash && clash.website_id !== websiteId) {
    publicSlug = `${slugBase.slice(0, 36)}-${input.platformPaymentId}-${orderTag.slice(-4)}`.slice(0, 60);
  }

  const websiteJson = JSON.stringify({
    name: businessName,
    slug: publicSlug,
    templateId,
    templateName: sanitizeText(String(input.planName || packageMeta?.name || templateId), 120),
    packageCode,
    planCode,
    planTier,
    tagline: parsedNotes.tagline,
    primaryColor: parsedNotes.primaryColor || '#D4AF37',
    accentColor: parsedNotes.accentColor || '#0D0D12',
    templateVersion: '1.0.0',
  });

  await env.DB.prepare(
    `INSERT OR IGNORE INTO customer_website_publications (
      website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'unpublished', '', datetime('now'), datetime('now'))`
  )
    .bind(websiteId, input.ownerId, publicSlug, businessName, websiteJson)
    .run();

  // If a racing insert took the candidate slug concurrently, fall back once to websiteId slug.
  const createdPub = await env.DB.prepare(
    'SELECT website_id FROM customer_website_publications WHERE website_id = ? LIMIT 1'
  )
    .bind(websiteId)
    .first<{ website_id: string }>();
  if (!createdPub) {
    const fallbackSlug = `${slugBase.slice(0, 24)}-${websiteId}`.slice(0, 60);
    await env.DB.prepare(
      `INSERT OR IGNORE INTO customer_website_publications (
        website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'unpublished', '', datetime('now'), datetime('now'))`
    )
      .bind(websiteId, input.ownerId, fallbackSlug, businessName, websiteJson)
      .run();
  }

  await env.DB.prepare(
    `UPDATE platform_payments
     SET website_id = ?, updated_at = datetime('now')
     WHERE id = ? AND (website_id IS NULL OR website_id = '')`
  )
    .bind(websiteId, input.platformPaymentId)
    .run();

  const finalLedger = await env.DB.prepare(
    'SELECT website_id FROM platform_payments WHERE id = ? LIMIT 1'
  )
    .bind(input.platformPaymentId)
    .first<{ website_id: string | null }>();
  return String(finalLedger?.website_id || websiteId).trim() || null;
}

/** Free Start is a lifetime entitlement, but it is never a paid package. */
export function isPaidOneTimeWebsitePackage(input: WebsitePackageClassificationInput): boolean {
  const planCode = text(input.planCode ?? input.referenceId);
  if (!planCode || planCode === FREE_START_PLAN_CODE) return false;
  if (!isAuthorizedWebsitePackageCode(planCode)) return false;
  return (
    text(input.billingCycle) === 'one_time' ||
    text(input.purpose) === 'website_purchase' ||
    text(input.entityType) === 'platform_package'
  );
}

/**
 * payment_webhook_events.flow_type is CHECK-constrained to three legacy labels.
 * Website packages use the platform-package label (never seller_order); their
 * real product type is recorded separately as a one_time_purchase entitlement.
 */
export function resolveWebhookFlow(input: WebsitePackageClassificationInput): WebhookFlowType {
  if (text(input.purpose) === 'domain_service' || text(input.entityType) === 'domain_service') {
    return 'domain_service';
  }
  if (
    text(input.entityType) === 'storefront_order' ||
    text(input.purpose) === 'storefront_order' ||
    text(input.purpose) === 'seller_order'
  ) {
    return 'seller_order';
  }
  if (
    text(input.entityType) === 'platform_package' ||
    text(input.purpose) === 'website_purchase' ||
    isAuthorizedWebsitePackageCode(text(input.planCode ?? input.referenceId))
  ) {
    return 'platform_subscription';
  }
  return 'seller_order';
}

/** Resolve flow from the persisted payment row before the event is deduped/recorded. */
export async function resolveWebhookFlowForOrder(
  env: CloudflareEnv,
  orderId: string
): Promise<WebhookFlowType> {
  if (!env.DB || !orderId) return 'seller_order';
  try {
    const row = await env.DB.prepare(
      `SELECT pp.purpose, pp.billing_cycle
       FROM platform_payments pp
       WHERE pp.razorpay_order_id = ? LIMIT 1`
    )
      .bind(orderId)
      .first<{
        purpose: string;
        billing_cycle: string;
      }>();
    if (!row) return 'seller_order';
    return resolveWebhookFlow({
      referenceId: orderId,
      purpose: row.purpose,
      billingCycle: row.billing_cycle,
    });
  } catch {
    return 'seller_order';
  }
}

export async function findWebhookEvent(
  env: CloudflareEnv,
  input: { eventId: string; eventType: string; paymentIdentity: string }
): Promise<boolean> {
  if (!env.DB) return false;
  const identity = String(input.paymentIdentity || '');
  const existing = await env.DB.prepare(
    `SELECT event_id FROM payment_webhook_events
     WHERE event_id = ?
        OR (provider = 'razorpay' AND event_type = ? AND payment_id_normalized <> '' AND payment_id_normalized = ?)
     LIMIT 1`
  )
    .bind(input.eventId, input.eventType, identity)
    .first<{ event_id: string }>();
  return Boolean(existing);
}

export async function insertWebhookEvent(
  env: CloudflareEnv,
  input: {
    eventId: string;
    eventType: string;
    flowType: WebhookFlowType;
    orderId: string;
    razorpayPaymentId: string;
    paymentIdentity?: string;
    rawBody: string;
    signatureVerified?: boolean;
  }
): Promise<{ inserted: boolean }> {
  if (!env.DB) return { inserted: false };
  const result = await env.DB.prepare(
    `INSERT OR IGNORE INTO payment_webhook_events
      (event_id, provider, event_type, flow_type, reference_id, signature_verified,
       payment_id_normalized, payload_json, processed_at)
     VALUES (?, 'razorpay', ?, ?, ?, ?, ?, ?, datetime('now'))`
  )
    .bind(
      input.eventId,
      input.eventType,
      input.flowType,
      input.orderId,
      input.signatureVerified === false ? 0 : 1,
      String(input.paymentIdentity ?? input.razorpayPaymentId ?? ''),
      input.rawBody
    )
    .run();
  return { inserted: Number(result?.meta?.changes || 0) > 0 };
}

/**
 * Durable proof that this exact website has an active one-time entitlement.
 * No subscription fallback and no paid-ledger fallback are accepted here.
 */
export async function hasDurableWebsitePackageEntitlement(
  env: CloudflareEnv,
  input: {
    websiteId: string;
    ownerId: string;
    planCode: string;
    razorpayPaymentId: string;
    platformPaymentId?: number | null;
  }
): Promise<boolean> {
  if (!env.DB) return false;
  const razorpayPaymentId = String(input.razorpayPaymentId || '').trim();
  if (!razorpayPaymentId) return false;
  const platformPaymentId = Number(input.platformPaymentId || 0) || 0;
  const planCode = String(input.planCode || '').toLowerCase();

  try {
    const row = await env.DB.prepare(
      `SELECT le.id
       FROM tenant_lifetime_entitlements le
       WHERE le.website_id = ? AND le.owner_id = ? AND le.plan_code = ?
         AND le.entitlement_type = 'one_time_purchase' AND le.status = 'active'
         AND (
           le.payment_reference = ?
           OR le.source_reference = ?
           OR EXISTS (
             SELECT 1 FROM platform_payment_entitlements ppe
             WHERE ppe.entitlement_id = le.id AND ppe.payment_id = ?
           )
         )
       LIMIT 1`
    )
      .bind(input.websiteId, input.ownerId, planCode, razorpayPaymentId, razorpayPaymentId, platformPaymentId)
      .first<{ id: number }>();
    return Boolean(row);
  } catch {
    const row = await env.DB.prepare(
      `SELECT le.id
       FROM tenant_lifetime_entitlements le
       WHERE le.website_id = ? AND le.owner_id = ? AND le.plan_code = ?
         AND le.entitlement_type = 'one_time_purchase' AND le.status = 'active'
         AND (
           le.source_reference = ?
           OR EXISTS (
             SELECT 1 FROM platform_payment_entitlements ppe
             WHERE ppe.entitlement_id = le.id AND ppe.payment_id = ?
           )
         )
       LIMIT 1`
    )
      .bind(input.websiteId, input.ownerId, planCode, razorpayPaymentId, platformPaymentId)
      .first<{ id: number }>();
    return Boolean(row);
  }
}

/**
 * Single authoritative provisioning path for paid one-time website packages.
 * Publication is performed only after the entitlement row is written AND
 * re-read from durable storage. Retries with the same payment are safe.
 */
export async function provisionPaidWebsitePackage(
  env: CloudflareEnv,
  input: WebsitePackageProvisionInput
): Promise<WebsitePackageProvisionResult> {
  if (!isPaidOneTimeWebsitePackage(input)) {
    return { handled: false, oneTimePackage: false };
  }
  if (!env.DB) throw new Error('Database unavailable for website-package provisioning.');
  if (!input.websiteId || !input.ownerId || !input.orderId) {
    throw new Error('Website, owner and order identity are required for provisioning.');
  }

  const planCode = String(input.planCode ?? input.referenceId ?? '').toLowerCase();
  const razorpayPaymentId = String(input.razorpayPaymentId || '').trim();
  if (!razorpayPaymentId) throw new Error('Unsafe Razorpay payment ID; refusing to provision.');

  const platformPaymentId = Number(input.platformPaymentId || 0) || 0;
  if (!platformPaymentId) {
    throw new Error('Verified platform payment ledger row is required before entitlement provisioning.');
  }

  const provision = await provisionLifetimeEntitlement(env, {
    websiteId: input.websiteId,
    ownerId: input.ownerId,
    planCode,
    entitlementType: 'one_time_purchase',
    source: input.source,
    sourceReference: razorpayPaymentId,
    paymentId: platformPaymentId,
    paymentReference: razorpayPaymentId,
  });
  if (!provision.ok || !provision.entitlementId) {
    throw new Error('Lifetime entitlement provisioning failed for this payment.');
  }

  const durable = await hasDurableWebsitePackageEntitlement(env, {
    websiteId: input.websiteId,
    ownerId: input.ownerId,
    planCode,
    razorpayPaymentId,
    platformPaymentId,
  });
  if (!durable) {
    throw new Error('Durable entitlement verification failed; website was not published.');
  }

  const entitlementRow = await env.DB.prepare(
    `SELECT created_at FROM tenant_lifetime_entitlements WHERE id = ? LIMIT 1`
  )
    .bind(provision.entitlementId)
    .first<{ created_at: string }>();

  let approvalRequired = false;
  let published = false;
  let publishedAt: string | null = null;

  if (input.publishWebsite) {
    approvalRequired = Boolean(await customerApprovalBlockedResponse(env, input.websiteId));
    if (!approvalRequired) {
      await env.DB.prepare(
        `UPDATE customer_website_publications
         SET status = 'published',
             published_at = CASE WHEN published_at IS NULL OR published_at = '' THEN datetime('now') ELSE published_at END,
             updated_at = datetime('now')
         WHERE website_id = ?`
      )
        .bind(input.websiteId)
        .run();
      const publication = await env.DB.prepare(
        'SELECT status, published_at FROM customer_website_publications WHERE website_id = ? LIMIT 1'
      )
        .bind(input.websiteId)
        .first<{ status: string; published_at: string | null }>();
      published = publication?.status === 'published';
      publishedAt = publication?.published_at || null;
    }
  }

  return {
    handled: true,
    oneTimePackage: true,
    entitlementId: provision.entitlementId,
    published,
    approvalRequired,
    entitlementCreatedAt: entitlementRow?.created_at || null,
    publishedAt,
  };
}

/**
 * Legacy recurring SaaS plans keep monthly/yearly subscriptions. The partial
 * unique idempotency key prevents a replayed webhook from minting a second row.
 * Historical duplicate rows keep the empty default key and are not rewritten.
 */
export async function provisionRecurringSubscription(
  env: CloudflareEnv,
  input: {
    websiteId: string;
    ownerId: string;
    planCode: string;
    orderId: string;
    razorpayPaymentId: string;
    billingCycle?: string | null;
    baseAmountInr: number;
    gstAmountInr: number;
    amountInr: number;
  }
): Promise<{ subscriptionId: number | null }> {
  if (!env.DB) throw new Error('Database unavailable for subscription provisioning.');
  const razorpayPaymentId = String(input.razorpayPaymentId || '').trim();
  if (!razorpayPaymentId) throw new Error('Unsafe Razorpay payment ID; refusing subscription provisioning.');
  const cycle = input.billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const durationExpr = cycle === 'yearly' ? '+365 days' : '+30 days';
  const idempotencyKey = `rzp_sub:${input.orderId}:${razorpayPaymentId}`.slice(0, 240);

  try {
    const result = await env.DB.prepare(
      `INSERT OR IGNORE INTO tenant_subscriptions
        (website_id, owner_id, plan_code, billing_cycle, status, base_amount_inr, gst_amount_inr,
         total_amount_inr, setup_fee_inr, payment_gateway, gateway_subscription_id,
         idempotency_key, current_period_start, current_period_end, created_at, updated_at)
       SELECT ?, ?, ?, ?, 'active', ?, ?, ?, 0, 'razorpay', ?, ?,
              datetime('now'), datetime('now', ?), datetime('now'), datetime('now')
       WHERE ? <> ''
         AND NOT EXISTS (
           SELECT 1 FROM tenant_subscriptions
           WHERE gateway_subscription_id = ? AND gateway_subscription_id <> ''
         )`
    )
      .bind(
        input.websiteId,
        input.ownerId,
        input.planCode,
        cycle,
        input.baseAmountInr,
        input.gstAmountInr,
        input.amountInr,
        razorpayPaymentId,
        idempotencyKey,
        durationExpr,
        razorpayPaymentId,
        razorpayPaymentId
      )
      .run();

    if (Number(result?.meta?.changes || 0) > 0) {
      return { subscriptionId: Number(result?.meta?.last_row_id || 0) || null };
    }
  } catch {
    // Pre-migration 0030 database: fall through to the legacy guarded insert.
  }

  await env.DB.prepare(
    `INSERT INTO tenant_subscriptions
      (website_id, owner_id, plan_code, billing_cycle, status, base_amount_inr, gst_amount_inr,
       total_amount_inr, setup_fee_inr, payment_gateway, gateway_subscription_id,
       current_period_start, current_period_end, created_at, updated_at)
     SELECT ?, ?, ?, ?, 'active', ?, ?, ?, 0, 'razorpay', ?,
            datetime('now'), datetime('now', ?), datetime('now'), datetime('now')
     WHERE ? <> ''
       AND NOT EXISTS (
         SELECT 1 FROM tenant_subscriptions
         WHERE gateway_subscription_id = ? AND gateway_subscription_id <> ''
       )`
  )
    .bind(
      input.websiteId,
      input.ownerId,
      input.planCode,
      cycle,
      input.baseAmountInr,
      input.gstAmountInr,
      input.amountInr,
      razorpayPaymentId,
      durationExpr,
      razorpayPaymentId,
      razorpayPaymentId
    )
    .run();

  const existing = await env.DB.prepare(
    `SELECT id FROM tenant_subscriptions WHERE gateway_subscription_id = ? ORDER BY id DESC LIMIT 1`
  )
    .bind(razorpayPaymentId)
    .first<{ id: number }>();
  return { subscriptionId: existing ? Number(existing.id) : null };
}

/** Kept for status endpoints that must never infer access from a paid row. */
export async function durablePackageEntitlementForStatus(env: CloudflareEnv, websiteId: string, ownerId: string) {
  return checkDurablePackageEntitlement(env, websiteId, ownerId);
}
