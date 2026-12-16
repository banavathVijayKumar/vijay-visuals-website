// ============================================================================
// POST /api/webhooks/razorpay — Preview-only Razorpay webhook processor
// - Verifies HMAC SHA-256 on the EXACT raw body with RAZORPAY_WEBHOOK_SECRET.
// - Strict event-id idempotency + payment-id entitlement guard.
// - Only a verified webhook may move a ledger row to PAID / failed / refunded.
// - Production is blocked before any secret is read or any database call is made.
// ============================================================================

import { CINEBHARAT_PLAN_CODE, isRazorpayTestPackageCode, isTemplatePlanCode } from '../_planTiers';
import type { PagesContext } from '../_shared';
import { errorJson, json, sanitizeText, writeAuditLog } from '../_shared';
import { provisionCineBharatAfterPaidPayment, type ProvisionCineBharatResult } from '../cinebharat/_core';
import {
  ensureWebsiteForPaidTemplateOrder,
  hasDurableWebsitePackageEntitlement,
  isPaidOneTimeWebsitePackage,
  provisionPaidWebsitePackage,
} from '../payments/_websitePackageProvisioning';
import {
  sendPackageActivationEmail,
  type PackageActivationEmailResult,
} from '../payments/_packageActivationEmail';
import {
  getRazorpayPreviewStatus,
  isRazorpayProductionRequest,
  isRazorpayRequest,
  isRazorpayPreviewRequest,
  verifyRazorpayWebhookSignature,
} from '../razorpay/_shared';

interface LedgerRow {
  id: number;
  owner_id?: string;
  website_id?: string | null;
  billing_cycle?: string;
  purpose?: string;
  plan_code?: string;
  plan_name?: string;
  status: string;
  razorpay_payment_id: string | null;
  amount_inr?: number;
  gst_amount_inr?: number;
  currency?: string;
  notes_json?: string | null;
}

function changesOf(result: unknown): number {
  const changes = (result as { meta?: { changes?: number } } | undefined)?.meta?.changes;
  return Number.isFinite(changes) ? Number(changes) : 1;
}

/**
 * Validates captured payment amount, currency, capture status, order binding,
 * and owner presence against the server-side ledger row.
 */
function getCreditRejectionReason(
  ledger: LedgerRow,
  paymentDetails: Record<string, unknown> | undefined,
  orderEntity: Record<string, unknown> | undefined
): string {
  const providerAmount = Number(paymentDetails?.amount ?? orderEntity?.amount ?? NaN);
  const providerCurrency = sanitizeText(
    String(paymentDetails?.currency || orderEntity?.currency || ''),
    12
  ).toUpperCase();
  const providerPaymentStatus = sanitizeText(
    String(paymentDetails?.status || ''),
    20
  ).toLowerCase();
  const paymentEntityOrderId = sanitizeText(String(paymentDetails?.order_id || ''), 120);
  const orderEntityId = sanitizeText(String(orderEntity?.id || ''), 120);
  const ledgerAmountPaise = Number.isFinite(Number(ledger.amount_inr))
    ? Math.round(Number(ledger.amount_inr) * 100)
    : NaN;
  const ledgerCurrency = sanitizeText(String(ledger.currency || 'INR'), 12).toUpperCase();

  if (!Number.isFinite(providerAmount) || providerAmount !== ledgerAmountPaise) {
    return 'amount_mismatch';
  }
  if (!providerCurrency || providerCurrency !== ledgerCurrency) {
    return 'currency_mismatch';
  }
  if (providerPaymentStatus && providerPaymentStatus !== 'captured') {
    return 'payment_not_captured';
  }
  if (paymentEntityOrderId && orderEntityId && paymentEntityOrderId !== orderEntityId) {
    return 'order_payload_mismatch';
  }
  if (!ledger.owner_id) {
    return 'ledger_owner_missing';
  }
  return '';
}

/**
 * Atomically records a verified credit webhook event (`payment.captured` or
 * `order.paid`) without a read-then-write race: SQLite/D1 executes the
 * `NOT EXISTS` guard and `INSERT` inside a single serialized write statement,
 * alongside the primary key (`event_id`) and `idx_cf_webhook_payment_identity`.
 */
async function recordVerifiedCreditWebhookEvent(
  db: NonNullable<PagesContext['env']['DB']>,
  input: {
    eventId: string;
    eventType: string;
    orderId: string;
    paymentId: string;
    recordedAfterPaidLedger: boolean;
  }
): Promise<{ inserted: boolean }> {
  const payloadJson = JSON.stringify(
    input.recordedAfterPaidLedger
      ? {
          eventType: input.eventType,
          orderId: input.orderId,
          paymentId: input.paymentId,
          recordedAfterPaidLedger: true,
        }
      : {
          eventType: input.eventType,
          orderId: input.orderId,
          paymentId: input.paymentId,
        }
  );
  const result = input.orderId
    ? await db
        .prepare(
          `INSERT OR IGNORE INTO payment_webhook_events (
            event_id, provider, event_type, flow_type, reference_id,
            signature_verified, payment_id_normalized, payload_json, processed_at
          )
          SELECT
            ?, 'razorpay', ?, 'platform_subscription', ?,
            1, ?, ?, datetime('now')
          WHERE NOT EXISTS (
            SELECT 1 FROM payment_webhook_events
            WHERE provider = 'razorpay'
              AND reference_id = ?
              AND event_type IN ('payment.captured', 'order.paid')
              AND COALESCE(json_extract(payload_json, '$.rejectionReason'), '') = ''
          )`
        )
        .bind(
          input.eventId,
          input.eventType,
          input.orderId,
          input.paymentId,
          payloadJson,
          input.orderId
        )
        .run()
    : await db
        .prepare(
          `INSERT OR IGNORE INTO payment_webhook_events (
            event_id, provider, event_type, flow_type, reference_id,
            signature_verified, payment_id_normalized, payload_json, processed_at
          ) VALUES (
            ?, 'razorpay', ?, 'platform_subscription', '',
            1, ?, ?, datetime('now')
          )`
        )
        .bind(input.eventId, input.eventType, input.paymentId, payloadJson)
        .run();
  return { inserted: changesOf(result) > 0 };
}

/**
 * Retries the package activation email for an already-paid, already-entitled
 * one-time package. Safe for duplicate event ids and concurrent deliveries
 * because the email service enforces a database-level atomic send claim.
 * Never grants an entitlement and never reverses payment state.
 */
async function retryActivationEmailForPaidPackage(
  context: PagesContext,
  ledger: LedgerRow,
  eventType: string,
  orderId: string,
  paymentId: string
): Promise<PackageActivationEmailResult | null> {
  const isCreditEvent = eventType === 'payment.captured' || eventType === 'order.paid';
  if (!isCreditEvent) return null;
  if (ledger.status !== 'paid' || ledger.razorpay_payment_id !== paymentId) return null;
  if (!ledger.owner_id || !ledger.website_id || !orderId || !paymentId) return null;

  const oneTimePackage = isPaidOneTimeWebsitePackage({
    entityType: 'platform_package',
    purpose: ledger.purpose,
    billingCycle: ledger.billing_cycle,
    planCode: ledger.plan_code,
  });
  if (!oneTimePackage) return null;

  const hasEntitlement = await hasDurableWebsitePackageEntitlement(context.env, {
    websiteId: ledger.website_id,
    ownerId: ledger.owner_id,
    planCode: ledger.plan_code || '',
    razorpayPaymentId: paymentId,
    platformPaymentId: ledger.id,
  });
  if (!hasEntitlement) return null;

  const appBaseUrl =
    String(context.env.APP_BASE_URL || '').trim() ||
    new URL(context.request.url).origin;
  return sendPackageActivationEmail(context.env, {
    ownerId: ledger.owner_id,
    websiteId: ledger.website_id,
    platformPaymentId: ledger.id,
    orderId,
    paymentId,
    planCode: ledger.plan_code || '',
    planName: ledger.plan_name || ledger.plan_code || 'Vijay Visuals Package',
    amountInr: Number(ledger.amount_inr || 0),
    gstAmountInr: Number(ledger.gst_amount_inr || 0),
    appBaseUrl,
  });
}

/**
 * Secret-free diagnostics for webhook rejection gates. Only the gate name,
 * HTTP status, safe enum fields, and the deployment hostname are emitted —
 * never request bodies, signatures, secrets, keys, or customer details.
 */
function logWebhookRejection(
  context: PagesContext,
  gate: string,
  httpStatus: number,
  fields: Record<string, string | boolean> = {}
): void {
  let hostname = 'unknown';
  try {
    hostname = new URL(context.request.url).hostname;
  } catch {
    hostname = 'unknown';
  }
  console.warn(
    JSON.stringify({
      event: 'razorpay_webhook_rejected',
      gate,
      httpStatus,
      host: hostname,
      ...fields,
    })
  );
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isRazorpayRequest(context.env, context.request)) {
    logWebhookRejection(context, 'host_not_allowed', 410);
    return errorJson('Razorpay webhook is unavailable on this host.', 410);
  }

  const status = getRazorpayPreviewStatus(context.env);
  if (!isRazorpayPreviewRequest(context.env, context.request) && status.mode === 'test') {
    logWebhookRejection(context, 'test_key_blocked', 410, { mode: status.mode });
    return json({ status: 'test_key_blocked', message: 'Test keys are blocked in Production.' }, 410);
  }
  if (status.mode === 'live' && !isRazorpayProductionRequest(context.env, context.request)) {
    logWebhookRejection(context, 'live_host_blocked', 410, { mode: status.mode });
    return json(
      { status: 'live_host_blocked', message: 'Razorpay Live Mode webhooks are accepted only on the Production host.' },
      410
    );
  }
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    logWebhookRejection(context, 'setup_required', 503, { mode: status.mode, configured: status.configured });
    return json({ status: 'setup_required', message: status.message }, 503);
  }
  if (!context.env.DB) {
    logWebhookRejection(context, 'db_unbound', 503, { mode: status.mode });
    return errorJson('Database binding is not configured.', 503);
  }

  const signatureHeader = (context.request.headers.get('x-razorpay-signature') || '').trim();
  if (!signatureHeader) {
    logWebhookRejection(context, 'missing_signature', 401, { mode: status.mode });
    return errorJson('Missing x-razorpay-signature header.', 401);
  }

  const rawBody = await context.request.text();
  const signatureValid = await verifyRazorpayWebhookSignature(
    context.env,
    rawBody,
    signatureHeader
  );
  if (!signatureValid) {
    logWebhookRejection(context, 'invalid_signature', 401, { mode: status.mode });
    return errorJson('Invalid Razorpay webhook signature.', 401);
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return errorJson('Invalid Razorpay webhook JSON payload.', 400);
  }

  const eventType = sanitizeText(String(event.event || 'unknown'), 80) || 'unknown';
  const payloadObj = (event?.payload as Record<string, unknown> | undefined) || undefined;
  const paymentEntity = payloadObj?.payment as Record<string, unknown> | undefined;
  const paymentDetails = paymentEntity?.entity as Record<string, unknown> | undefined;
  const orderEntity = (payloadObj?.order as Record<string, unknown> | undefined)?.entity as
    | Record<string, unknown>
    | undefined;
  const refundEntity = payloadObj?.refund as Record<string, unknown> | undefined;
  const refundDetails = refundEntity?.entity as Record<string, unknown> | undefined;
  const refundId = sanitizeText(String(refundDetails?.id || ''), 120);
  const orderId = sanitizeText(String(paymentDetails?.order_id || orderEntity?.id || ''), 120);
  const paymentId = sanitizeText(
    String(paymentDetails?.id || refundDetails?.payment_id || ''),
    120
  );
  const headerEventId = (context.request.headers.get('x-razorpay-event-id') || '').trim();
  const eventId = sanitizeText(
    headerEventId || `${eventType}:${refundId || paymentId || orderId || 'unknown'}`,
    200
  );

  const ledger = orderId
    ? await context.env.DB.prepare(
        `SELECT id, owner_id, website_id, purpose, plan_code, plan_name,
                billing_cycle, status, razorpay_payment_id, amount_inr,
                gst_amount_inr, currency, notes_json
         FROM platform_payments
         WHERE razorpay_order_id = ? LIMIT 1`
      )
        .bind(orderId)
        .first<LedgerRow>()
    : paymentId
      ? await context.env.DB.prepare(
          `SELECT id, owner_id, website_id, purpose, plan_code, plan_name,
                  billing_cycle, status, razorpay_payment_id, amount_inr,
                  gst_amount_inr, currency, notes_json
           FROM platform_payments
           WHERE razorpay_payment_id = ? LIMIT 1`
        )
          .bind(paymentId)
          .first<LedgerRow>()
      : null;

  const isCreditEvent = eventType === 'payment.captured' || eventType === 'order.paid';

  const existingEvent = await context.env.DB.prepare(
    'SELECT event_id FROM payment_webhook_events WHERE event_id = ? LIMIT 1'
  )
    .bind(eventId)
    .first<{ event_id: string }>();
  if (existingEvent) {
    // The same event id is a duplicate for entitlement purposes, but a failed
    // activation email must still be retryable. The email service owns the
    // atomic claim, so concurrent duplicates cannot send twice.
    const activationEmail =
      ledger && isCreditEvent
        ? await retryActivationEmailForPaidPackage(context, ledger, eventType, orderId, paymentId)
        : null;
    return json({
      ok: true,
      duplicate: true,
      eventId,
      eventType,
      reason: 'event_already_processed',
      ...(activationEmail ? { activationEmail: activationEmail.status } : {}),
    });
  }

  // A different event id for the same already-paid payment must not grant the
  // package twice or mutate payment status. When appropriate (verified payload
  // matching the ledger and no prior non-rejected credit webhook exists for the
  // order), record one atomic verified event row before returning HTTP 200.
  if (isCreditEvent && ledger?.status === 'paid' && ledger.razorpay_payment_id === paymentId) {
    const rejectionReason = getCreditRejectionReason(ledger, paymentDetails, orderEntity);
    if (rejectionReason) {
      await writeAuditLog(context.env, {
        actorId: ledger.owner_id || 'system',
        actorRole: 'system',
        action: 'razorpay_webhook_rejected',
        targetType: 'platform_payments',
        targetId: String(ledger.id),
        details: { eventId, eventType, orderId, paymentId, reason: rejectionReason },
      });
      return json(
        {
          ok: false,
          duplicate: false,
          eventId,
          eventType,
          entitlementApplied: false,
          reason: rejectionReason,
          message: 'Verified webhook rejected before recording.',
        },
        409
      );
    }

    const recorded = await recordVerifiedCreditWebhookEvent(context.env.DB, {
      eventId,
      eventType,
      orderId,
      paymentId,
      recordedAfterPaidLedger: true,
    });
    const activationEmail = await retryActivationEmailForPaidPackage(
      context,
      ledger,
      eventType,
      orderId,
      paymentId
    );
    return json({
      ok: true,
      duplicate: true,
      eventId,
      eventType,
      reason: 'payment_already_entitled',
      ...(recorded.inserted ? { webhookRecorded: true } : {}),
      ...(activationEmail ? { activationEmail: activationEmail.status } : {}),
    });
  }

  let insertChanges = 0;
  if (isCreditEvent && orderId && paymentId && ledger) {
    // Reject mismatched payloads before writing any verified credit record so
    // an earlier tampered/rejected attempt never blocks a subsequent valid capture.
    const rejectionReason = getCreditRejectionReason(ledger, paymentDetails, orderEntity);
    if (rejectionReason) {
      await context.env.DB.prepare(
        `INSERT OR IGNORE INTO payment_webhook_events (
          event_id, provider, event_type, flow_type, reference_id,
          signature_verified, payload_json, processed_at
        ) VALUES (
          ?, 'razorpay', ?, 'platform_subscription', ?,
          1, ?, datetime('now')
        )`
      )
        .bind(
          eventId,
          eventType,
          orderId,
          JSON.stringify({ eventType, orderId, paymentId, rejectionReason })
        )
        .run();
      await writeAuditLog(context.env, {
        actorId: ledger.owner_id || 'system',
        actorRole: 'system',
        action: 'razorpay_webhook_rejected',
        targetType: 'platform_payments',
        targetId: String(ledger.id),
        details: { eventId, eventType, orderId, paymentId, reason: rejectionReason },
      });
      return json(
        {
          ok: false,
          duplicate: false,
          eventId,
          eventType,
          entitlementApplied: false,
          reason: rejectionReason,
          message: 'Verified webhook rejected before any entitlement transition.',
        },
        409
      );
    }

    const recorded = await recordVerifiedCreditWebhookEvent(context.env.DB, {
      eventId,
      eventType,
      orderId,
      paymentId,
      recordedAfterPaidLedger: false,
    });
    insertChanges = recorded.inserted ? 1 : 0;
  } else {
    const insert = await context.env.DB.prepare(
      `INSERT OR IGNORE INTO payment_webhook_events (
        event_id, provider, event_type, flow_type, reference_id,
        signature_verified, payload_json, processed_at
      ) VALUES (
        ?, 'razorpay', ?, 'platform_subscription', ?,
        1, ?, datetime('now')
      )`
    )
      .bind(
        eventId,
        eventType,
        orderId,
        JSON.stringify({ eventType, orderId, paymentId })
      )
      .run();
    insertChanges = changesOf(insert);
  }
  if (insertChanges === 0) {
    return json({ ok: true, duplicate: true, eventId, eventType, reason: 'event_already_processed' });
  }

  let entitlementApplied = false;
  let cinebharatInstall: ProvisionCineBharatResult | null = null;
  let activationEmail: PackageActivationEmailResult | null = null;
  if ((eventType === 'payment.captured' || eventType === 'order.paid') && orderId && paymentId && ledger) {
    // Credit payload integrity was verified via getCreditRejectionReason() above.

    const update = await context.env.DB.prepare(
      `UPDATE platform_payments
       SET razorpay_payment_id = ?, signature_verified = 1, status = 'paid',
           paid_at = datetime('now'), updated_at = datetime('now')
       WHERE razorpay_order_id = ? AND status <> 'paid'`
    )
      .bind(paymentId, orderId)
      .run();
    entitlementApplied = changesOf(update) > 0;
    if (entitlementApplied && ledger.plan_code === CINEBHARAT_PLAN_CODE) {
      try {
        cinebharatInstall = await provisionCineBharatAfterPaidPayment(context.env, {
          orderId,
          paymentId,
          ownerId: ledger.owner_id,
          source: 'razorpay_webhook',
          customizationJson: ledger.notes_json || undefined,
        });
      } catch {
        cinebharatInstall = { ok: false, reason: 'webhook_auto_install_deferred' };
      }
    } else if (entitlementApplied && isRazorpayTestPackageCode(ledger.plan_code || '')) {
      // TEST ONLY packages: activation is the verified paid ledger itself.
      // Test payments must never provision website/package entitlements.
      await writeAuditLog(context.env, {
        actorId: ledger.owner_id || 'system',
        actorRole: 'system',
        action: 'razorpay_test_package_activated',
        targetType: 'platform_payments',
        targetId: String(ledger.id),
        details: {
          orderId,
          paymentId,
          planCode: ledger.plan_code,
          amountInr: Number(ledger.amount_inr || 0),
          testOnly: true,
        },
      });
    } else if (entitlementApplied && ledger.owner_id && (ledger.website_id || isTemplatePlanCode(ledger.plan_code || ''))) {
      const ownerId = ledger.owner_id;
      let provisioningResult: Awaited<ReturnType<typeof provisionPaidWebsitePackage>> | null =
        null;
      let provisionedWebsiteId = String(ledger.website_id || '').trim();

      try {
        if (!provisionedWebsiteId && isTemplatePlanCode(ledger.plan_code || '')) {
          provisionedWebsiteId =
            (await ensureWebsiteForPaidTemplateOrder(context.env, {
              platformPaymentId: ledger.id,
              ownerId,
              planCode: ledger.plan_code || '',
              planName: ledger.plan_name,
              orderId,
              razorpayPaymentId: paymentId,
              notesJson: ledger.notes_json,
              existingWebsiteId: ledger.website_id,
            })) || '';
        }
        if (provisionedWebsiteId) {
          provisioningResult = await provisionPaidWebsitePackage(context.env, {
            entityType: 'platform_package',
            purpose: ledger.purpose,
            billingCycle: ledger.billing_cycle,
            planCode: ledger.plan_code,
            referenceId: ledger.plan_code,
            websiteId: provisionedWebsiteId,
            ownerId,
            orderId,
            razorpayPaymentId: paymentId,
            platformPaymentId: ledger.id,
            source: 'razorpay_webhook',
            publishWebsite: false,
          });
        }
      } catch (error) {
        await writeAuditLog(context.env, {
          actorId: ownerId,
          actorRole: 'system',
          action: 'package_entitlement_provision_failed',
          targetType: 'platform_payments',
          targetId: String(ledger.id),
          details: {
            orderId,
            paymentId,
            planCode: ledger.plan_code,
            reason: error instanceof Error ? error.message : 'unknown',
          },
        });
      }

      // Email is attempted only after a durable one-time package entitlement
      // was actually created/re-read. Recurring or non-package flows never send
      // this package-activation mail.
      if (
        provisionedWebsiteId &&
        provisioningResult?.handled &&
        provisioningResult.oneTimePackage &&
        provisioningResult.entitlementId
      ) {
        const appBaseUrl =
          String(context.env.APP_BASE_URL || '').trim() ||
          new URL(context.request.url).origin;
        try {
          activationEmail = await sendPackageActivationEmail(context.env, {
            ownerId,
            websiteId: provisionedWebsiteId,
            platformPaymentId: ledger.id,
            orderId,
            paymentId,
            planCode: ledger.plan_code || '',
            planName: ledger.plan_name || ledger.plan_code || 'Vijay Visuals Package',
            amountInr: Number(ledger.amount_inr || 0),
            gstAmountInr: Number(ledger.gst_amount_inr || 0),
            entitlementId: provisioningResult.entitlementId,
            appBaseUrl,
          });
        } catch {
          await writeAuditLog(context.env, {
            actorId: ownerId,
            actorRole: 'system',
            action: 'package_activation_email_failed',
            targetType: 'platform_payments',
            targetId: String(ledger.id),
            details: {
              orderId,
              paymentId,
              planCode: ledger.plan_code,
              reason: 'unexpected_exception',
            },
          });
          activationEmail = { status: 'failed', reason: 'unexpected_exception' };
        }
      }
    }
  } else if (eventType === 'payment.failed' && orderId && ledger) {
    await context.env.DB.prepare(
      `UPDATE platform_payments
       SET status = 'failed', updated_at = datetime('now')
       WHERE razorpay_order_id = ? AND status = 'created'`
    )
      .bind(orderId)
      .run();
  } else if (eventType.startsWith('refund.') && ledger) {
    if (orderId) {
      await context.env.DB.prepare(
        `UPDATE platform_payments
         SET status = 'refunded', updated_at = datetime('now')
         WHERE razorpay_order_id = ? AND status = 'paid'`
      )
        .bind(orderId)
        .run();
    } else if (paymentId) {
      await context.env.DB.prepare(
        `UPDATE platform_payments
         SET status = 'refunded', updated_at = datetime('now')
         WHERE razorpay_payment_id = ? AND status = 'paid'`
      )
        .bind(paymentId)
        .run();
    }
  }

  return json({
    ok: true,
    duplicate: false,
    eventId,
    eventType,
    matched: Boolean(ledger),
    entitlementApplied,
    ...(activationEmail ? { activationEmail: activationEmail.status } : {}),
    ...(cinebharatInstall ? { cinebharatInstall } : {}),
    message: entitlementApplied
      ? 'Verified Razorpay webhook applied the Test payment entitlement.'
      : 'Verified Razorpay webhook recorded. No new entitlement was applied.',
  });
}
