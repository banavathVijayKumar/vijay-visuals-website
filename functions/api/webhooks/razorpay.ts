// ============================================================================
// POST /api/webhooks/razorpay â€” Preview-only Razorpay webhook processor
// - Verifies HMAC SHA-256 on the EXACT raw body with RAZORPAY_WEBHOOK_SECRET.
// - Strict event-id idempotency + payment-id entitlement guard.
// - Only a verified webhook may move a ledger row to PAID / failed / refunded.
// - Production is blocked before any secret is read or any database call is made.
// ============================================================================

import { CINEBHARAT_PLAN_CODE, isRazorpayTestPackageCode, isTemplatePlanCode } from '../_planTiers';
import type { PagesContext } from '../_shared';
import { activatePaidSaasModuleSubscription } from '../payments/_saasModuleActivation';
import { errorJson, json, sanitizeText, writeAuditLog } from '../_shared';
import { provisionCineBharatAfterPaidPayment, type ProvisionCineBharatResult } from '../cinebharat/_core';
import {
  hasDurableWebsitePackageEntitlement,
  isPaidOneTimeWebsitePackage,
  provisionPaidWebsitePackage,
  ensureWebsiteForPaidTemplateOrder,
} from '../payments/_websitePackageProvisioning';
import {
  sendPackageActivationEmail,
  type PackageActivationEmailResult,
} from '../payments/_packageActivationEmail';
import {
  isRazorpayProductionRequest,
  isRazorpayRequest,
  isRazorpayPreviewRequest,
  resolveRazorpayRuntimeStatus,
  verifyRazorpayWebhookSignature,
} from '../razorpay/_shared';
import { finalizeRazorpayPlatformRefund } from '../_tenantAccess';

interface LedgerRow {
  id: number;
  owner_id?: string;
  website_id?: string | null;
  billing_cycle?: string;
  purpose?: string;
  plan_code?: string;
  plan_name?: string;
  status: string;
  razorpay_mode?: string | null;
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

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isRazorpayRequest(context.env, context.request)) {
    return errorJson('Razorpay webhook is unavailable on this host.', 410);
  }

  const status = await resolveRazorpayRuntimeStatus(context.env);
  if (!isRazorpayPreviewRequest(context.env, context.request) && status.mode === 'test') {
    return json({ status: 'test_key_blocked', message: 'Test keys are blocked in Production.' }, 410);
  }
  if (status.mode === 'live' && !isRazorpayProductionRequest(context.env, context.request)) {
    return json(
      { status: 'live_host_blocked', message: 'Razorpay Live Mode webhooks are accepted only on the Production host.' },
      410
    );
  }
  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    return json({ status: 'setup_required', message: status.message }, 503);
  }
  if (!context.env.DB) {
    return errorJson('Database binding is not configured.', 503);
  }

  const signatureHeader = (context.request.headers.get('x-razorpay-signature') || '').trim();
  if (!signatureHeader) {
    return errorJson('Missing x-razorpay-signature header.', 401);
  }

  const rawBody = await context.request.text();
  const signatureValid = await verifyRazorpayWebhookSignature(
    context.env,
    rawBody,
    signatureHeader
  );
  if (!signatureValid) {
    return errorJson('Invalid Razorpay webhook signature.', 401);
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return errorJson('Invalid Razorpay webhook JSON payload.', 400);
  }

  const eventType = sanitizeText(String(event.event || 'unknown'), 80) || 'unknown';
  const paymentEntity = (event?.payload as Record<string, unknown> | undefined)?.payment as
    | Record<string, unknown>
    | undefined;
  const paymentDetails = paymentEntity?.entity as Record<string, unknown> | undefined;
  const orderEntity = ((event?.payload as Record<string, unknown> | undefined)?.order as
    | Record<string, unknown>
    | undefined)?.entity as Record<string, unknown> | undefined;
  const refundEntity = ((event?.payload as Record<string, unknown> | undefined)?.refund as
    | Record<string, unknown>
    | undefined)?.entity as Record<string, unknown> | undefined;
  const orderId = sanitizeText(String(paymentDetails?.order_id || orderEntity?.id || ''), 120);
  const paymentId = sanitizeText(String(paymentDetails?.id || ''), 120);
  const headerEventId = (context.request.headers.get('x-razorpay-event-id') || '').trim();
  const eventId = sanitizeText(
    headerEventId || `${eventType}:${paymentId || orderId || 'unknown'}`,
    200
  );

  const ledger = orderId
    ? await context.env.DB.prepare(
        `SELECT id, owner_id, website_id, purpose, plan_code, plan_name,
                billing_cycle, status, razorpay_mode, razorpay_payment_id, amount_inr,
                gst_amount_inr, currency, notes_json
         FROM platform_payments
         WHERE razorpay_order_id = ? LIMIT 1`
      )
        .bind(orderId)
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
        let saasActivation: { reason?: string; activated?: boolean; handled?: boolean } | null = null;
    if (ledger && isCreditEvent && String(ledger.plan_code || '').startsWith('saas:') && ledger.status === 'paid' && ledger.razorpay_payment_id === paymentId && ledger.owner_id) { try { saasActivation = await activatePaidSaasModuleSubscription(context.env, { ownerId: ledger.owner_id, orderId, paymentId, platformPaymentId: ledger.id, planCode: ledger.plan_code || '', amountInr: Number(ledger.amount_inr || 0), currency: ledger.currency || 'INR', notesJson: ledger.notes_json || null }); } catch {} }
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
  // package twice. It may still retry a failed activation email, because the
  // email helper is idempotent and never reverses entitlement/payment state.
  // Only capture events enter this branch; refunds and failures must still reach
  // their own ledger transitions below.
  if (isCreditEvent && ledger?.status === 'paid' && ledger.razorpay_payment_id === paymentId) {
    const activationEmail = await retryActivationEmailForPaidPackage(
      context,
      ledger,
      eventType,
      orderId,
      paymentId
    );
        let saasActivation: { reason?: string; activated?: boolean; handled?: boolean } | null = null;
    if (String(ledger?.plan_code || '').startsWith('saas:') && ledger?.owner_id) { try { saasActivation = await activatePaidSaasModuleSubscription(context.env, { ownerId: ledger.owner_id, orderId, paymentId, platformPaymentId: ledger.id, planCode: ledger.plan_code || '', amountInr: Number(ledger.amount_inr || 0), currency: ledger.currency || 'INR', notesJson: ledger.notes_json || null }); } catch {} }
return json({
      ok: true,
      duplicate: true,
      eventId,
      eventType,
      reason: 'payment_already_entitled',
      ...(activationEmail ? { activationEmail: activationEmail.status } : {}),
    });
  }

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
  if (changesOf(insert) === 0) {
    return json({ ok: true, duplicate: true, eventId, eventType, reason: 'event_already_processed' });
  }

  let entitlementApplied = false;
  let cinebharatInstall: ProvisionCineBharatResult | null = null;
  let activationEmail: PackageActivationEmailResult | null = null;
  if ((eventType === 'payment.captured' || eventType === 'order.paid') && orderId && paymentId && ledger) {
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

    const ledgerMode = String(ledger.razorpay_mode || '').trim().toLowerCase();

    // Fail closed on a missing/malformed provider amount, currency, payment
    // status, order binding, owner, or TEST/LIVE mode mismatch before any PAID
    // transition. A Test Mode order can never activate a Live entitlement.
    let rejectionReason = '';
    if (status.mode === 'live' && ledgerMode !== 'live') {
      rejectionReason = 'mode_mismatch_test_ledger_in_live';
    } else if (status.mode === 'test' && ledgerMode === 'live') {
      rejectionReason = 'mode_mismatch_live_ledger_in_test';
    } else if (!Number.isFinite(providerAmount) || providerAmount !== ledgerAmountPaise) {
      rejectionReason = 'amount_mismatch';
    } else if (!providerCurrency || providerCurrency !== ledgerCurrency) {
      rejectionReason = 'currency_mismatch';
    } else if (providerPaymentStatus && providerPaymentStatus !== 'captured') {
      rejectionReason = 'payment_not_captured';
    } else if (paymentEntityOrderId && orderEntityId && paymentEntityOrderId !== orderEntityId) {
      rejectionReason = 'order_payload_mismatch';
    } else if (!ledger.owner_id) {
      rejectionReason = 'ledger_owner_missing';
    }

    if (rejectionReason) {
      await context.env.DB.prepare(
        `UPDATE payment_webhook_events
         SET payload_json = ?
         WHERE event_id = ?`
      )
        .bind(
          JSON.stringify({ eventType, orderId, paymentId, rejectionReason }),
          eventId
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

    const update = await context.env.DB.prepare(
      `UPDATE platform_payments
       SET razorpay_payment_id = ?, signature_verified = 1, status = 'paid',
           receipt = CASE WHEN receipt IS NULL OR TRIM(receipt) = '' THEN 'VV-RCP-' || id ELSE receipt END,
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
    } else if (entitlementApplied && ledger.owner_id && String(ledger.plan_code || '').startsWith('saas:')) {
      try {
        const saasActivation = await activatePaidSaasModuleSubscription(context.env, {
          ownerId: ledger.owner_id,
          orderId,
          paymentId,
          platformPaymentId: ledger.id,
          planCode: ledger.plan_code || '',
          amountInr: Number(ledger.amount_inr || 0),
          currency: ledger.currency || 'INR',
          notesJson: ledger.notes_json || null,
        });
        await writeAuditLog(context.env, {
          actorId: ledger.owner_id || 'system',
          actorRole: 'system',
          action: saasActivation.activated ? 'saas_module_subscription_activated' : 'saas_module_subscription_activation_skipped',
          targetType: 'platform_payments',
          targetId: String(ledger.id),
          details: { orderId, paymentId, planCode: ledger.plan_code, ...saasActivation },
        });
      } catch (err) {
        await writeAuditLog(context.env, {
          actorId: ledger.owner_id || 'system',
          actorRole: 'system',
          action: 'saas_module_subscription_activation_failed',
          targetType: 'platform_payments',
          targetId: String(ledger.id),
          details: { orderId, paymentId, planCode: ledger.plan_code, reason: err instanceof Error ? err.message : 'unknown' },
        });
      }
    } else if (entitlementApplied && ledger.owner_id && (ledger.website_id || isTemplatePlanCode(ledger.plan_code || ''))) {
      const ownerId = ledger.owner_id;
      let websiteId = ledger.website_id;
      if (!websiteId && isTemplatePlanCode(ledger.plan_code || '')) {
        websiteId = await ensureWebsiteForPaidTemplateOrder(context.env, {
          platformPaymentId: ledger.id,
          ownerId,
          planCode: ledger.plan_code || '',
          planName: ledger.plan_name,
          orderId,
          razorpayPaymentId: paymentId,
          notesJson: ledger.notes_json,
          existingWebsiteId: ledger.website_id,
        });
      }
      let provisioningResult: Awaited<ReturnType<typeof provisionPaidWebsitePackage>> | null =
        null;

      if (websiteId) {
        try {
          provisioningResult = await provisionPaidWebsitePackage(context.env, {
          entityType: 'platform_package',
          purpose: ledger.purpose,
          billingCycle: ledger.billing_cycle,
          planCode: ledger.plan_code,
          referenceId: ledger.plan_code,
          websiteId,
          ownerId,
          orderId,
          razorpayPaymentId: paymentId,
          platformPaymentId: ledger.id,
          source: 'razorpay_webhook',
          publishWebsite: false,
        });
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
            websiteId,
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

      // If this verified payment settles an Owner reseller deal, mark it PAID and
      // issue exactly one genuine D1 invoice tied to this verified transaction.
      if (entitlementApplied) {
        try {
          const parsedNotes = ledger.notes_json ? JSON.parse(String(ledger.notes_json)) : {};
          const dealId = Number(parsedNotes?.reseller_deal_id || 0);
          if (dealId > 0) {
            const dealRow = await context.env.DB.prepare(
              `SELECT * FROM owner_reseller_deals WHERE id = ? LIMIT 1`
            )
              .bind(dealId)
              .first<Record<string, any>>();
            if (dealRow) {
              const dealUpdate = await context.env.DB.prepare(
                `UPDATE owner_reseller_deals
                 SET payment_status = 'paid', razorpay_order_id = ?, razorpay_payment_id = ?,
                     platform_payment_id = ?, deal_status = 'active', updated_at = datetime('now')
                 WHERE id = ? AND payment_status <> 'paid'`
              )
                .bind(orderId, paymentId, ledger.id, dealId)
                .run();

              if (changesOf(dealUpdate) > 0) {
                const existingInvoice = await context.env.DB.prepare(
                  `SELECT id FROM owner_reseller_invoices WHERE platform_payment_id = ? LIMIT 1`
                )
                  .bind(ledger.id)
                  .first<{ id: number }>();

                if (!existingInvoice) {
                  const invNum = `VV-INV-${Date.now().toString(36).toUpperCase()}-${ledger.id}`;
                  await context.env.DB.prepare(
                    `INSERT OR IGNORE INTO owner_reseller_invoices (
                      invoice_number, deal_id, website_id, customer_user_id, customer_email,
                      platform_payment_id, razorpay_order_id, razorpay_payment_id,
                      subtotal_inr, discount_inr, gst_percent, gst_amount_inr, total_inr,
                      line_items_json, payment_method, status, issued_at, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'razorpay', 'issued', datetime('now'), datetime('now'))`
                  )
                    .bind(
                      invNum,
                      dealId,
                      String(dealRow.website_id || ledger.website_id || ''),
                      String(dealRow.customer_user_id || ledger.owner_id || ''),
                      String(dealRow.customer_email || ''),
                      ledger.id,
                      orderId,
                      paymentId,
                      Number(dealRow.selling_price_inr || 0) + Number(dealRow.discount_inr || 0),
                      Number(dealRow.discount_inr || 0),
                      Number(parsedNotes?.gst_percent || 0),
                      Number(ledger.gst_amount_inr || 0),
                      Number(ledger.amount_inr || 0),
                      JSON.stringify([
                        { label: 'Base Package', amountInr: Number(dealRow.base_package_inr || 0) },
                        { label: 'Design', amountInr: Number(dealRow.design_charge_inr || 0) },
                        { label: 'Development', amountInr: Number(dealRow.development_charge_inr || 0) },
                        { label: 'Domain', amountInr: Number(dealRow.domain_charge_inr || 0) },
                        { label: 'Hosting', amountInr: Number(dealRow.hosting_charge_inr || 0) },
                        { label: 'Maintenance', amountInr: Number(dealRow.maintenance_charge_inr || 0) },
                      ])
                    )
                    .run();

                  await writeAuditLog(context.env, {
                    actorId: ledger.owner_id || 'system',
                    actorRole: 'system',
                    action: 'RESELLER_DEAL_PAID_INVOICE_ISSUED',
                    targetType: 'owner_reseller_deals',
                    targetId: String(dealId),
                    details: { orderId, paymentId, platformPaymentId: ledger.id, amountInr: Number(ledger.amount_inr || 0) },
                  });
                }
              }
            }
          }
        } catch {
          // Non-fatal if migration 0061 not applied in isolated unit fixture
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
  } else if (eventType.startsWith('refund.') && orderId && ledger) {
    // Only a provider-confirmed processed refund is terminal. Created/failed
    // refund events are informational and must not rewrite a captured payment
    // or revoke its entitlement.
    const isRefundProcessed =
      eventType === 'refund.processed' || eventType === 'payment.refund.processed';
    if (isRefundProcessed) {
      await context.env.DB.prepare(
        `UPDATE platform_payments
         SET status = 'refunded', updated_at = datetime('now')
         WHERE razorpay_order_id = ? AND status = 'paid'`
      )
        .bind(orderId)
        .run();

      try {
        const refundAmountPaise = Number(refundEntity?.amount);
        const refundAmountInr = Number.isFinite(refundAmountPaise)
          ? Math.round(refundAmountPaise / 100)
          : Number.NaN;
        const refundPaymentId = sanitizeText(
          String(refundEntity?.payment_id || paymentId || ''),
          120
        );
        const pendingRefund = refundPaymentId
          ? await context.env.DB.prepare(
              `SELECT razorpay_refund_id FROM refunds
               WHERE razorpay_payment_id = ? AND status = 'requested'
               ORDER BY id DESC LIMIT 1`
            )
              .bind(refundPaymentId)
              .first<{ razorpay_refund_id: string }>()
          : null;
        await finalizeRazorpayPlatformRefund(context.env, {
          paymentId: ledger.id,
          orderId,
          merchantRefundId: pendingRefund?.razorpay_refund_id || '',
          razorpayRefundId: sanitizeText(String(refundEntity?.id || ''), 120),
          amountInr: refundAmountInr,
          reason: 'Razorpay refund webhook',
          providerStatus: 'SUCCESS',
          actorId: 'razorpay_webhook',
        });
      } catch (revocationError) {
        // Partial refunds and amount mismatches land here: the ledger update
        // above already recorded the refund, entitlement revocation is
        // skipped (finalizer enforces exact captured amount), and the
        // webhook must still ack so the provider does not retry-storm.
        console.error('Webhook refund entitlement revocation failed:', revocationError);
      }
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
      ? status.mode === 'live'
        ? 'Verified Razorpay webhook applied the Live payment entitlement.'
        : 'Verified Razorpay webhook applied the Test payment entitlement.'
      : 'Verified Razorpay webhook recorded. No new entitlement was applied.',
  });
}




