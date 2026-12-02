// ============================================================================
// GET & POST /api/cinebharat/install
// - GET: Lists authenticated user's own CineBharat licences & installed portals.
// - POST: Idempotent post-payment installation after verified Razorpay payment.
//   Rejects unverified, pending, failed, refunded, or other-customer orders.
// ============================================================================

import { requireUser, requireVerifiedEmail } from '../_auth';
import { PagesContext, errorJson, handleOptions, jsonResponse, parseJsonBody, sanitizeText } from '../_shared';
import { provisionCineBharatAfterPaidPayment } from './_core';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    const res = await env.DB.prepare(
      `SELECT l.*, p.public_slug, p.business_name, p.status AS publication_status,
              c.site_name, c.tagline, c.logo_url
       FROM cinebharat_template_licenses l
       LEFT JOIN customer_website_publications p ON p.website_id = l.website_id
       LEFT JOIN cinebharat_site_config c ON c.website_id = l.website_id
       WHERE l.owner_id = ? OR l.owner_id = ?
       ORDER BY l.created_at DESC`
    )
      .bind(auth.user.id, auth.user.authSubject)
      .all<Record<string, unknown>>();

    return jsonResponse({
      ok: true,
      licenses: (res.results || []).map((row) => ({
        id: Number(row.id),
        licenseKey: String(row.license_key || ''),
        templateSlug: String(row.template_slug || 'cinebharat-premium'),
        planCode: String(row.plan_code || 'portal-cinebharat-premium'),
        templateVersion: String(row.template_version || '1.0.0'),
        status: String(row.status || 'active'),
        paymentReference: String(row.payment_reference || ''),
        orderId: String(row.order_id || ''),
        invoiceNumber: String(row.invoice_number || ''),
        websiteId: String(row.website_id || ''),
        publicSlug: String(row.public_slug || ''),
        businessName: String(row.site_name || row.business_name || ''),
        tagline: String(row.tagline || ''),
        logoUrl: String(row.logo_url || ''),
        publicationStatus: String(row.publication_status || 'unpublished'),
        wizardStep: Number(row.wizard_step || 1),
        wizardCompleted: Number(row.wizard_completed) === 1,
        purchasedAt: String(row.purchased_at || ''),
        installedAt: String(row.installed_at || ''),
      })),
    });
  } catch {
    return jsonResponse({ ok: true, licenses: [], migrationRequired: true });
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireVerifiedEmail(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    orderId?: string;
    paymentId?: string;
    siteName?: string;
    preferredSlug?: string;
  }>(request);

  const orderId = sanitizeText(body?.orderId || '', 120);
  const paymentId = sanitizeText(body?.paymentId || '', 120);
  if (!orderId || !paymentId) {
    return errorJson('orderId and paymentId are required to install CineBharat.', 400);
  }

  const payment = await env.DB.prepare(
    `SELECT id, owner_id, status, signature_verified, razorpay_payment_id, plan_code
     FROM platform_payments
     WHERE razorpay_order_id = ? LIMIT 1`
  )
    .bind(orderId)
    .first<{
      id: number;
      owner_id: string;
      status: string;
      signature_verified: number;
      razorpay_payment_id: string | null;
      plan_code: string;
    }>();

  if (!payment) {
    return errorJson('No matching Razorpay order record found.', 404);
  }
  if (payment.owner_id !== auth.user.id && payment.owner_id !== auth.user.authSubject) {
    return errorJson('Forbidden: cannot install a template purchased by another account.', 403);
  }
  if (payment.status !== 'paid' || Number(payment.signature_verified) !== 1) {
    return errorJson(
      `Payment is not server-verified as PAID (current status: ${payment.status}). Entitlement and installation are blocked.`,
      402,
      { code: 'PAYMENT_NOT_VERIFIED_PAID', paymentStatus: payment.status }
    );
  }

  const result = await provisionCineBharatAfterPaidPayment(env, {
    orderId,
    paymentId,
    ownerId: payment.owner_id,
    siteName: body?.siteName,
    preferredSlug: body?.preferredSlug,
    source: 'customer_post_payment_install',
  });

  if (!result.ok) {
    return errorJson(`Installation blocked: ${result.reason || 'verification_failed'}`, 400);
  }

  return jsonResponse({
    ok: true,
    duplicate: Boolean(result.duplicate),
    licenseKey: result.licenseKey,
    invoiceNumber: result.invoiceNumber,
    websiteId: result.websiteId,
    publicSlug: result.publicSlug,
  }, result.duplicate ? 200 : 201);
}
