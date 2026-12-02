// ============================================================================
// VIJAY VISUALS — PACKAGE ACTIVATION EMAIL (SERVER-ONLY, IDEMPOTENT)
// - Called only after a durable one-time package entitlement exists.
// - One idempotency key per platform payment => at most one successful email.
// - Email failure is audited separately and never reverses payment/entitlement.
// - The webhook is the only activation path; the checkout verify endpoint never
//   sends this email.
// ============================================================================

import type { CloudflareEnv } from '../_shared';
import { randomHex, sanitizeText, writeAuditLog } from '../_shared';
import { buildPackageActivationEmailHtml, sendTransactionalEmail } from '../_email';

export interface PackageActivationEmailInput {
  ownerId: string;
  websiteId: string;
  platformPaymentId: number;
  orderId: string;
  paymentId: string;
  planCode: string;
  planName: string;
  amountInr: number;
  gstAmountInr?: number;
  entitlementId?: number | null;
  appBaseUrl: string;
}

export interface PackageActivationEmailResult {
  status: 'sent' | 'failed' | 'skipped';
  reason?: string;
  providerMessageId?: string;
}

/** Stable key so a webhook retry cannot produce a second successful email. */
export function buildPackageActivationIdempotencyKey(input: {
  platformPaymentId: number;
  orderId: string;
  paymentId: string;
}): string {
  return `package_activation:${input.platformPaymentId}:${input.orderId}:${input.paymentId}`.slice(
    0,
    240
  );
}

function formatInr(value: number): string {
  return `₹${Math.max(0, Number(value) || 0).toLocaleString('en-IN')}`;
}

export async function sendPackageActivationEmail(
  env: CloudflareEnv,
  input: PackageActivationEmailInput
): Promise<PackageActivationEmailResult> {
  const ownerId = sanitizeText(input.ownerId, 120);
  const websiteId = sanitizeText(input.websiteId, 120);
  const orderId = sanitizeText(input.orderId, 120);
  const paymentId = sanitizeText(input.paymentId, 120);
  const platformPaymentId = Number(input.platformPaymentId || 0);
  const planCode = sanitizeText(input.planCode, 80);
  const planName = sanitizeText(input.planName || planCode || 'Vijay Visuals Package', 160);
  const amountInr = Number(input.amountInr || 0);
  const gstAmountInr = Number.isFinite(Number(input.gstAmountInr))
    ? Number(input.gstAmountInr)
    : 0;

  const skipped = async (reason: string): Promise<PackageActivationEmailResult> => {
    await writeAuditLog(env, {
      actorId: ownerId || 'system',
      actorRole: 'system',
      action: 'package_activation_email_skipped',
      targetType: 'platform_payments',
      targetId: String(platformPaymentId || orderId || paymentId || 'unknown'),
      details: { websiteId, orderId, paymentId, planCode, reason },
    });
    return { status: 'skipped', reason };
  };

  if (!env.DB) return skipped('database_unavailable');
  if (!ownerId || !websiteId || !orderId || !paymentId || !platformPaymentId) {
    return skipped('missing_identity');
  }
  if (!Number.isFinite(amountInr) || amountInr <= 0) {
    return skipped('invalid_amount');
  }

  let customerEmail = '';
  let customerName = '';
  try {
    const userRow = await env.DB.prepare(
      `SELECT email, full_name FROM vv_users
       WHERE id = ? OR auth_subject = ?
       LIMIT 1`
    )
      .bind(ownerId, ownerId)
      .first<{ email?: string; full_name?: string }>();
    customerEmail = String(userRow?.email || '').trim();
    customerName = String(userRow?.full_name || '').trim();
  } catch {
    return skipped('customer_lookup_failed');
  }

  if (!customerEmail) return skipped('customer_email_missing');

  const idempotencyKey = buildPackageActivationIdempotencyKey({
    platformPaymentId,
    orderId,
    paymentId,
  });
  const dashboardUrl = `${String(input.appBaseUrl || '').replace(/\/+$/, '')}/dashboards`;
  const amountFormatted = formatInr(amountInr);
  const gstFormatted = formatInr(gstAmountInr);

  try {
    const result = await sendTransactionalEmail(env, {
      to: customerEmail,
      subject: `Package activated: ${planName}`,
      html: buildPackageActivationEmailHtml({
        customerName: customerName || 'Customer',
        packageName: planName,
        amountFormatted,
        gstFormatted,
        paymentId,
        activatedAt: new Date().toISOString(),
        dashboardUrl,
      }),
      text: `Package activated: ${planName}. Amount paid: ${amountFormatted}. Payment ID: ${paymentId}. Open the customer dashboard to continue.`,
      eventType: 'package_activation',
      websiteId,
      recipientUserId: ownerId,
      idempotencyKey,
      // Platform package mail must use the platform sender, never a tenant or
      // neutral storefront identity.
      audience: 'platform',
    });

    // Another worker already owns the atomic send claim. This attempt must not
    // contact the provider, and it is a skip rather than a delivery failure.
    if (result.status === 'in_progress') {
      return skipped('email_dispatch_in_progress');
    }

    if (!result.ok) {
      await writeAuditLog(env, {
        actorId: ownerId,
        actorRole: 'system',
        action: 'package_activation_email_failed',
        targetType: 'platform_payments',
        targetId: String(platformPaymentId),
        details: {
          websiteId,
          orderId,
          paymentId,
          planCode,
          entitlementId: input.entitlementId || null,
          deliveryStatus: result.status,
          reason: sanitizeText(result.error || result.notice || 'email_delivery_failed', 200),
        },
      });
      return {
        status: 'failed',
        reason: result.error || result.notice || 'email_delivery_failed',
      };
    }

    // A delivered/idempotent duplicate is already a truthful success. Do not
    // write a second "sent" audit row for the duplicate.
    if (result.status !== 'idempotent_duplicate') {
      await writeAuditLog(env, {
        actorId: ownerId,
        actorRole: 'system',
        action: 'package_activation_email_sent',
        targetType: 'platform_payments',
        targetId: String(platformPaymentId),
        details: {
          websiteId,
          orderId,
          paymentId,
          planCode,
          entitlementId: input.entitlementId || null,
          providerMessageId: result.providerMessageId || '',
        },
      });
    }

    return { status: 'sent', providerMessageId: result.providerMessageId };
  } catch {
    await writeAuditLog(env, {
      actorId: ownerId || 'system',
      actorRole: 'system',
      action: 'package_activation_email_failed',
      targetType: 'platform_payments',
      targetId: String(platformPaymentId || orderId),
      details: {
        websiteId,
        orderId,
        paymentId,
        planCode,
        entitlementId: input.entitlementId || null,
        reason: 'email_dispatch_exception',
      },
    });
    return { status: 'failed', reason: 'email_dispatch_exception' };
  }
}
