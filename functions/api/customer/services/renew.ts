// ============================================================================
// POST /api/customer/services/renew
// Domain & Hosting Renewal Workflow (Manual or Consented Auto-Renew):
//   - Prevents duplicate renewal charges via unique idempotencyKey.
//   - Checks Razorpay Test Mode & Owner refund policy before payment.
//   - Never marks renewal complete or logs commission until provider confirms.
//   - Updates expiry_date & preserves full service_renewal_history.
// ============================================================================

import { requireVerifiedEmail } from '../../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  randomHex,
  sanitizeText,
  writeAuditLog,
} from '../../_shared';
import { getPlatformGstConfig } from '../../_gst';
import { getPaymentReadiness } from '../../payments/_readiness';
import {
  getRazorpayPreviewStatus,
  isRazorpayPreviewRequest,
  razorpayPreviewBlockedResponse,
} from '../../razorpay/_shared';
import { resellerClubDomainProvider } from '../../reseller/_domainProvider';
import { getHostingProvider } from '../../reseller/_hostingProvider';
import { recordOwnerCommissionEntry } from '../../reseller/_commission';
import { domainKind } from '../../domains/_helpers';
import { resolveEffectiveGstPercent } from '../../../../src/lib/gstConfig';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!isRazorpayPreviewRequest(env, request)) {
    return razorpayPreviewBlockedResponse();
  }

  const auth = await requireVerifiedEmail(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    serviceCategory?: 'domain' | 'hosting';
    targetId?: number;
    years?: number;
    months?: number;
    renewalMode?: 'manual' | 'auto_consented';
    idempotencyKey?: string;
    paymentConfirmed?: boolean;
    gatewayPaymentId?: string;
  }>(request);

  if (!body || !body.serviceCategory || !Number.isInteger(body.targetId)) {
    return errorJson('serviceCategory ("domain" | "hosting") and targetId are required.', 400);
  }

  const category = body.serviceCategory;
  const targetId = Number(body.targetId);
  const renewalMode = body.renewalMode === 'auto_consented' ? 'auto_consented' : 'manual';
  const idempotencyKey = sanitizeText(
    body.idempotencyKey || `ren_${category}_${targetId}_${new Date().toISOString().slice(0, 10)}_${randomHex(4)}`,
    120
  );

  // Prevent duplicate renewal charges
  const existingHist = await env.DB.prepare(
    'SELECT * FROM service_renewal_history WHERE idempotency_key = ? LIMIT 1'
  )
    .bind(idempotencyKey)
    .first<Record<string, unknown>>();
  if (existingHist) {
    return jsonResponse({ ok: true, duplicate: true, renewal: existingHist });
  }

  const readiness = getPaymentReadiness(env);
  if (!readiness.refundPolicyApproved) {
    return jsonResponse(
      {
        status: 'checkout_blocked_refund_policy',
        error:
          'Online service renewals are disabled until Owner-approved refund terms are published.',
      },
      403
    );
  }

  const rzpStatus = getRazorpayPreviewStatus(env);
  if (!rzpStatus.configured || rzpStatus.mode !== 'test') {
    return jsonResponse(
      { status: rzpStatus.mode, error: rzpStatus.message },
      rzpStatus.mode === 'live_locked' ? 403 : 503
    );
  }

  const gstConfig = await getPlatformGstConfig(env);
  const gstPct = resolveEffectiveGstPercent(gstConfig.registrationStatus, gstConfig.taxRatePercent);

  if (category === 'domain') {
    const dom = await env.DB.prepare('SELECT * FROM tenant_domains WHERE id = ? LIMIT 1')
      .bind(targetId)
      .first<Record<string, unknown>>();
    if (!dom) return errorJson('Domain not found.', 404);
    if (
      dom.owner_id !== auth.user.id &&
      dom.owner_id !== auth.user.authSubject &&
      !auth.user.isOwner &&
      !auth.user.isSuperAdmin
    ) {
      return errorJson('Forbidden: cannot renew another customer’s domain.', 403);
    }

    const meta = await env.DB.prepare(
      'SELECT * FROM tenant_domain_reseller_meta WHERE domain_id = ? LIMIT 1'
    )
      .bind(dom.id)
      .first<Record<string, unknown>>();

    if (
      renewalMode === 'auto_consented' &&
      (Number(dom.auto_renew) !== 1 || !meta?.auto_renew_consent_at || !meta?.auto_renew_payment_auth_ref)
    ) {
      return errorJson(
        'Auto-renew cannot run without explicit customer consent and valid payment authorization.',
        400
      );
    }

    const { extension } = domainKind(String(dom.domain_name || ''));
    const tldRule = await env.DB.prepare(
      'SELECT * FROM reseller_commission_rules WHERE item_code = ? LIMIT 1'
    )
      .bind(extension)
      .first<Record<string, unknown>>();
    const years = Math.max(1, Math.min(5, Math.round(Number(body.years || 1))));
    const baseRenewalInr = Number(tldRule?.customer_renewal_price_inr || meta?.renewal_price_inr || 0) * years;
    const wholesaleRenewalInr = Number(tldRule?.wholesale_renewal_inr || 0) * years;
    const taxInr = Math.round((baseRenewalInr * gstPct) / 100);
    const totalInr = baseRenewalInr + taxInr;

    const providerOrderId = String(meta?.provider_order_id || dom.registrar_order_id || '');
    if (!providerOrderId) {
      return errorJson(
        'External customer-owned domains without a ResellerClub order ID must be renewed directly at your registrar.',
        400
      );
    }

    // Require verified payment ID before calling registrar renewal
    const gatewayPaymentId = sanitizeText(body.gatewayPaymentId || '', 120);
    if (!body.paymentConfirmed || !gatewayPaymentId) {
      return jsonResponse({
        ok: true,
        quoteOnly: true,
        serviceCategory: 'domain',
        domainName: dom.domain_name,
        years,
        renewalSubtotalInr: baseRenewalInr,
        gstPercent: gstPct,
        taxInr,
        totalPayableInr: totalInr,
        message: 'Advance renewal quote ready. Complete verified Razorpay Test payment before executing renewal.',
      });
    }

    const prevExpiry = String(dom.expiry_date || new Date().toISOString().slice(0, 10));
    const expEpochSec = Math.floor((Date.parse(prevExpiry) || Date.now()) / 1000);
    const provRes = await resellerClubDomainProvider.renewDomain(env, {
      providerOrderId,
      domainName: String(dom.domain_name),
      years,
      currentExpiryEpochSec: expEpochSec,
    });

    if (!provRes.confirmed) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO service_renewal_history (
          idempotency_key, service_category, target_id, owner_id, previous_expiry_date,
          renewal_amount_inr, renewal_mode, provider_ref, provider_confirmed, payment_status, status
        ) VALUES (?, 'domain', ?, ?, ?, ?, ?, ?, 0, 'paid', 'failed')`
      )
        .bind(idempotencyKey, dom.id, dom.owner_id, prevExpiry, totalInr, renewalMode, provRes.providerTransactionRef)
        .run();

      return jsonResponse({ ok: false, status: provRes.status, error: provRes.message }, 503);
    }

    const nextDate = new Date(Date.parse(prevExpiry) || Date.now());
    nextDate.setFullYear(nextDate.getFullYear() + years);
    const newExpiryIso = nextDate.toISOString().slice(0, 10);

    await env.DB.prepare(
      `UPDATE tenant_domains
       SET expiry_date = ?, renewal_date = ?, status = 'live', updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(newExpiryIso, newExpiryIso, dom.id)
      .run();

    await env.DB.prepare(
      `INSERT OR IGNORE INTO service_renewal_history (
        idempotency_key, service_category, target_id, owner_id, previous_expiry_date, new_expiry_date,
        renewal_amount_inr, renewal_mode, provider_ref, provider_confirmed, payment_status, status
      ) VALUES (?, 'domain', ?, ?, ?, ?, ?, ?, ?, 1, 'paid', 'completed')`
    )
      .bind(
        idempotencyKey,
        dom.id,
        dom.owner_id,
        prevExpiry,
        newExpiryIso,
        totalInr,
        renewalMode,
        provRes.providerTransactionRef
      )
      .run();

    await recordOwnerCommissionEntry(env.DB, {
      idempotencyKey: `comm:${idempotencyKey}`,
      providerTransactionRef: provRes.providerTransactionRef,
      customerId: String(dom.owner_id),
      customerName: auth.user.fullName || auth.user.email,
      revenueGroup: 'domain',
      serviceType: 'domain_renewal',
      planOrDomain: String(dom.domain_name),
      providerName: 'ResellerClub',
      revenueModel: 'reseller_margin',
      providerWholesaleCostInr: wholesaleRenewalInr,
      customerSellingPriceInr: baseRenewalInr,
      renewalDate: newExpiryIso,
      paymentStatus: 'paid',
      settlementStatus: 'pending',
      environment: provRes.environment,
    });

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'domain_renewed',
      targetType: 'tenant_domains',
      targetId: String(dom.id),
      details: { domainName: dom.domain_name, newExpiryIso, renewalMode },
    });

    return jsonResponse({
      ok: true,
      serviceCategory: 'domain',
      domainId: dom.id,
      previousExpiryDate: prevExpiry,
      newExpiryDate: newExpiryIso,
      providerConfirmed: true,
    });
  }

  // Hosting renewal
  const host = await env.DB.prepare('SELECT * FROM tenant_hosting_accounts WHERE id = ? LIMIT 1')
    .bind(targetId)
    .first<Record<string, unknown>>();
  if (!host) return errorJson('Hosting account not found.', 404);
  if (
    host.owner_id !== auth.user.id &&
    host.owner_id !== auth.user.authSubject &&
    !auth.user.isOwner &&
    !auth.user.isSuperAdmin
  ) {
    return errorJson('Forbidden: cannot renew another customer’s hosting.', 403);
  }

  if (
    renewalMode === 'auto_consented' &&
    (Number(host.auto_renew) !== 1 || !host.auto_renew_consent_at || !host.auto_renew_payment_auth_ref)
  ) {
    return errorJson(
      'Hosting auto-renew requires explicit customer consent and valid payment authorization.',
      400
    );
  }

  const plan = await env.DB.prepare('SELECT * FROM hosting_plans_catalog WHERE plan_code = ? LIMIT 1')
    .bind(host.plan_code)
    .first<Record<string, unknown>>();
  const months = Math.max(1, Math.min(36, Math.round(Number(body.months || (host.billing_cycle === 'monthly' ? 1 : 12)))));
  const baseRenewalInr = Number(plan?.customer_renewal_inr || host.renewal_price_inr || 0);
  const wholesaleRenewalInr = Number(plan?.wholesale_renewal_inr || 0);
  const taxInr = Math.round((baseRenewalInr * gstPct) / 100);
  const totalInr = baseRenewalInr + taxInr;

  const gatewayPaymentId = sanitizeText(body.gatewayPaymentId || '', 120);
  if (!body.paymentConfirmed || !gatewayPaymentId) {
    return jsonResponse({
      ok: true,
      quoteOnly: true,
      serviceCategory: 'hosting',
      planCode: host.plan_code,
      months,
      renewalSubtotalInr: baseRenewalInr,
      gstPercent: gstPct,
      taxInr,
      totalPayableInr: totalInr,
      message: 'Advance hosting renewal quote ready.',
    });
  }

  const provider = getHostingProvider(String(host.provider_key || ''));
  if (!provider || !String(host.provider_order_id || '')) {
    return errorJson('No external reseller hosting order is configured for this record.', 400);
  }

  const provRes = await provider.renewAccount(env, {
    providerOrderId: String(host.provider_order_id),
    months,
  });
  if (!provRes.confirmed) {
    return jsonResponse({ ok: false, status: provRes.status, error: provRes.message }, 503);
  }

  const prevExpiry = String(host.expiry_date || new Date().toISOString().slice(0, 10));
  const nextDate = new Date(Date.parse(prevExpiry) || Date.now());
  nextDate.setMonth(nextDate.getMonth() + months);
  const newExpiryIso = nextDate.toISOString().slice(0, 10);

  await env.DB.prepare(
    `UPDATE tenant_hosting_accounts SET expiry_date = ?, status = 'active', updated_at = datetime('now') WHERE id = ?`
  )
    .bind(newExpiryIso, host.id)
    .run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO service_renewal_history (
      idempotency_key, service_category, target_id, owner_id, previous_expiry_date, new_expiry_date,
      renewal_amount_inr, renewal_mode, provider_ref, provider_confirmed, payment_status, status
    ) VALUES (?, 'hosting', ?, ?, ?, ?, ?, ?, ?, 1, 'paid', 'completed')`
  )
    .bind(
      idempotencyKey,
      host.id,
      host.owner_id,
      prevExpiry,
      newExpiryIso,
      totalInr,
      renewalMode,
      provRes.providerOrderId
    )
    .run();

  await recordOwnerCommissionEntry(env.DB, {
    idempotencyKey: `comm:${idempotencyKey}`,
    providerTransactionRef: provRes.providerOrderId,
    customerId: String(host.owner_id),
    customerName: auth.user.fullName || auth.user.email,
    revenueGroup: 'hosting',
    serviceType: 'hosting_renewal',
    planOrDomain: String(host.plan_code),
    providerName: String(host.provider_key),
    revenueModel: 'reseller_margin',
    providerWholesaleCostInr: wholesaleRenewalInr,
    customerSellingPriceInr: baseRenewalInr,
    renewalDate: newExpiryIso,
    paymentStatus: 'paid',
    settlementStatus: 'pending',
    environment: provRes.environment,
  });

  return jsonResponse({
    ok: true,
    serviceCategory: 'hosting',
    hostingId: host.id,
    previousExpiryDate: prevExpiry,
    newExpiryDate: newExpiryIso,
    providerConfirmed: true,
  });
}
