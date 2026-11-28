// ============================================================================
// VIJAY VISUALS — SHARED CASHFREE WEBSITE-PACKAGE PROVISIONING
// - One verified one-time payment => exactly one durable lifetime entitlement.
// - Entitlement is persisted and re-read BEFORE any publication update.
// - Webhook and checkout verification share the same idempotent code path.
// - Storefront seller orders never enter this module's entitlement path.
// ============================================================================

import { FREE_START_PLAN_CODE, isAuthorizedWebsitePackageCode } from '../_planTiers';
import {
  checkDurablePackageEntitlement,
  customerApprovalBlockedResponse,
  provisionLifetimeEntitlement,
} from '../_tenantAccess';
import { CloudflareEnv } from '../_shared';
import { normalizeCashfreePaymentId } from './_cashfreeIdentity';

export type CashfreeWebhookFlowType = 'platform_subscription' | 'seller_order' | 'domain_service';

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
  cfPaymentId: string;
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

/** Free Start is a lifetime entitlement, but it is never a paid Cashfree package. */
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
export function resolveCashfreeWebhookFlow(input: WebsitePackageClassificationInput): CashfreeWebhookFlowType {
  if (text(input.purpose) === 'domain_service' || text(input.entityType) === 'domain_service') {
    return 'domain_service';
  }
  // Storefront identity is authoritative even when a product was selected from
  // a website catalog; a seller order must never be promoted to a platform
  // package because its reference code happens to match a package code.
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
export async function resolveCashfreeWebhookFlowForOrder(
  env: CloudflareEnv,
  orderId: string
): Promise<CashfreeWebhookFlowType> {
  if (!env.DB || !orderId) return 'seller_order';
  try {
    const row = await env.DB.prepare(
      `SELECT cp.entity_type, cp.reference_id, pp.purpose, pp.billing_cycle
       FROM cashfree_payments cp
       LEFT JOIN platform_payments pp ON pp.razorpay_order_id = ?
       WHERE cp.order_id = ? LIMIT 1`
    )
      .bind(`cf_${orderId}`, orderId)
      .first<{
        entity_type: string;
        reference_id: string;
        purpose: string;
        billing_cycle: string;
      }>();
    if (!row) return 'seller_order';
    return resolveCashfreeWebhookFlow({
      entityType: row.entity_type,
      referenceId: row.reference_id,
      purpose: row.purpose,
      billingCycle: row.billing_cycle,
    });
  } catch {
    return 'seller_order';
  }
}

export async function findCashfreeWebhookEvent(
  env: CloudflareEnv,
  input: { eventId: string; eventType: string; paymentIdentity: string }
): Promise<boolean> {
  if (!env.DB) return false;
  const identity = String(input.paymentIdentity || '');
  const existing = await env.DB.prepare(
    `SELECT event_id FROM payment_webhook_events
     WHERE event_id = ?
        OR (provider = 'cashfree' AND event_type = ? AND payment_id_normalized <> '' AND payment_id_normalized = ?)
     LIMIT 1`
  )
    .bind(input.eventId, input.eventType, identity)
    .first<{ event_id: string }>();
  return Boolean(existing);
}

export async function insertCashfreeWebhookEvent(
  env: CloudflareEnv,
  input: {
    eventId: string;
    eventType: string;
    flowType: CashfreeWebhookFlowType;
    orderId: string;
    cfPaymentId: string;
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
     VALUES (?, 'cashfree', ?, ?, ?, ?, ?, ?, datetime('now'))`
  )
    .bind(
      input.eventId,
      input.eventType,
      input.flowType,
      input.orderId,
      input.signatureVerified === false ? 0 : 1,
      String(input.paymentIdentity ?? input.cfPaymentId ?? ''),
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
    cfPaymentId: string;
    platformPaymentId?: number | null;
  }
): Promise<boolean> {
  if (!env.DB) return false;
  const cfPaymentId = normalizeCashfreePaymentId(input.cfPaymentId);
  if (!cfPaymentId) return false;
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
      .bind(input.websiteId, input.ownerId, planCode, cfPaymentId, cfPaymentId, platformPaymentId)
      .first<{ id: number }>();
    return Boolean(row);
  } catch {
    // Backward-compatible check on databases before migration 0030.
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
      .bind(input.websiteId, input.ownerId, planCode, cfPaymentId, platformPaymentId)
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
  const cfPaymentId = normalizeCashfreePaymentId(input.cfPaymentId);
  if (!cfPaymentId) throw new Error('Unsafe Cashfree payment ID; refusing to provision.');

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
    sourceReference: cfPaymentId,
    paymentId: platformPaymentId,
    paymentReference: cfPaymentId,
  });
  if (!provision.ok || !provision.entitlementId) {
    throw new Error('Lifetime entitlement provisioning failed for this payment.');
  }

  const durable = await hasDurableWebsitePackageEntitlement(env, {
    websiteId: input.websiteId,
    ownerId: input.ownerId,
    planCode,
    cfPaymentId,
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
export async function provisionRecurringCashfreeSubscription(
  env: CloudflareEnv,
  input: {
    websiteId: string;
    ownerId: string;
    planCode: string;
    orderId: string;
    cfPaymentId: string;
    billingCycle?: string | null;
    baseAmountInr: number;
    gstAmountInr: number;
    amountInr: number;
  }
): Promise<{ subscriptionId: number | null }> {
  if (!env.DB) throw new Error('Database unavailable for subscription provisioning.');
  const cfPaymentId = normalizeCashfreePaymentId(input.cfPaymentId);
  if (!cfPaymentId) throw new Error('Unsafe Cashfree payment ID; refusing subscription provisioning.');
  const cycle = input.billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const durationExpr = cycle === 'yearly' ? '+365 days' : '+30 days';
  const idempotencyKey = `cf_sub:${input.orderId}:${cfPaymentId}`.slice(0, 240);

  try {
    const result = await env.DB.prepare(
      `INSERT OR IGNORE INTO tenant_subscriptions
        (website_id, owner_id, plan_code, billing_cycle, status, base_amount_inr, gst_amount_inr,
         total_amount_inr, setup_fee_inr, payment_gateway, gateway_subscription_id,
         idempotency_key, current_period_start, current_period_end, created_at, updated_at)
       SELECT ?, ?, ?, ?, 'active', ?, ?, ?, 0, 'cashfree', ?, ?,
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
        cfPaymentId,
        idempotencyKey,
        durationExpr,
        cfPaymentId,
        cfPaymentId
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
     SELECT ?, ?, ?, ?, 'active', ?, ?, ?, 0, 'cashfree', ?,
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
      cfPaymentId,
      durationExpr,
      cfPaymentId,
      cfPaymentId
    )
    .run();

  const existing = await env.DB.prepare(
    `SELECT id FROM tenant_subscriptions WHERE gateway_subscription_id = ? ORDER BY id DESC LIMIT 1`
  )
    .bind(cfPaymentId)
    .first<{ id: number }>();
  return { subscriptionId: existing ? Number(existing.id) : null };
}

/** Kept for status endpoints that must never infer access from a paid row. */
export async function durablePackageEntitlementForStatus(env: CloudflareEnv, websiteId: string, ownerId: string) {
  return checkDurablePackageEntitlement(env, websiteId, ownerId);
}
