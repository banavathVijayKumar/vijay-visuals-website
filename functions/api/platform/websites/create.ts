// ============================================================================
// POST /api/platform/websites/create — Self-Service Tenant Website Creation
// Customer registers, selects a package and template, enters business details,
// and an independent tenant website is auto-generated.
// ============================================================================

import { requireUser } from '../../_auth';
import {
  PagesContext,
  errorJson,
  json,
  parseJsonBody,
  sanitizeText,
  toSlug,
  isValidSlug,
  randomHex,
} from '../../_shared';

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204 });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    templateId?: string;
    packageCode?: string;
    businessName?: string;
    publicSlug?: string;
    category?: string;
    description?: string;
    phone?: string;
    whatsappNumber?: string;
    email?: string;
    gstNumber?: string;
    addressLine?: string;
    city?: string;
    state?: string;
    pincode?: string;
    latitude?: number | null;
    longitude?: number | null;
  }>(request);

  if (!body) {
    return errorJson('Request body is required.', 400);
  }

  const templateId = sanitizeText(body.templateId || '', 120);
  if (!templateId) {
    return errorJson('Template selection is required.', 400);
  }

  const packageCode = sanitizeText(body.packageCode || '', 60);
  if (!packageCode) {
    return errorJson('Package selection is required.', 400);
  }

  const businessName = sanitizeText(body.businessName || '', 140);
  if (businessName.length < 2) {
    return errorJson('Business name must be at least 2 characters.', 400);
  }

  const normalizedSlug = toSlug(body.publicSlug || businessName);
  if (!isValidSlug(normalizedSlug)) {
    return errorJson(
      'Invalid website slug. Use only lowercase letters, numbers, and hyphens.',
      400,
      { suggestedSlug: toSlug(businessName) }
    );
  }

  const slugConflict = await env.DB.prepare(
    'SELECT website_id FROM customer_website_publications WHERE public_slug = ? LIMIT 1'
  )
    .bind(normalizedSlug)
    .first();
  if (slugConflict) {
    return errorJson(`The slug "${normalizedSlug}" is already taken. Choose another slug.`, 409);
  }

  const templateRow = await env.DB.prepare(
    'SELECT id, name, category, description, default_sections_json FROM website_templates WHERE id = ? AND is_active = 1 LIMIT 1'
  )
    .bind(templateId)
    .first<{ id: string; name: string; category: string; description: string; default_sections_json: string }>();
  if (!templateRow) {
    return errorJson('Selected template is not available.', 404);
  }

  const planRow = await env.DB.prepare(
    'SELECT code, name, monthly_price_inr, setup_fee_inr, max_websites FROM subscription_plans WHERE code = ? AND is_active = 1 LIMIT 1'
  )
    .bind(packageCode)
    .first<{ code: string; name: string; monthly_price_inr: number; setup_fee_inr: number; max_websites: number }>();
  if (!planRow) {
    return errorJson('Selected package is not available.', 404);
  }

  const websiteId = `web_${randomHex(12)}`;
  const now = new Date().toISOString();

  const websiteJson = JSON.stringify({
    templateId,
    templateName: templateRow.name,
    templateCategory: templateRow.category,
    packageCode,
    packageName: planRow.name,
    createdAt: now,
    sections: templateRow.default_sections_json || '[]',
    modules: {
      ecommerce: true,
      cartCheckout: true,
      gallery: true,
      bookings: false,
      whatsappOrder: true,
      reviews: false,
      wishlist: false,
      coupons: false,
      wholesale: false,
    },
    branding: {
      primaryColor: '#D4AF37',
      accentColor: '#D4AF37',
      fontFamily: 'Inter',
    },
  });

  try {
    await env.DB.prepare(
      `INSERT INTO customer_website_publications (
        website_id, owner_id, public_slug, business_name, website_json,
        status, published_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'unpublished', datetime('now'), datetime('now'), datetime('now'))`
    )
      .bind(websiteId, auth.user.id, normalizedSlug, businessName, websiteJson)
      .run();

    await env.DB.prepare(
      `INSERT INTO tenant_subscriptions (
        website_id, owner_id, plan_code, billing_cycle, status,
        base_amount_inr, gst_amount_inr, total_amount_inr, setup_fee_inr,
        payment_gateway, created_at, updated_at
      ) VALUES (?, ?, ?, 'monthly', 'trial', 0, 0, 0, 0, 'razorpay', datetime('now'), datetime('now'))`
    )
      .bind(websiteId, auth.user.id, packageCode)
      .run();
  } catch (err: any) {
    console.error('Failed to create tenant website:', err);
    return errorJson('Website creation failed. Please try again.', 500);
  }

  return json({
    ok: true,
    websiteId,
    publicSlug: normalizedSlug,
    businessName,
    templateId,
    templateName: templateRow.name,
    packageCode,
    packageName: planRow.name,
    status: 'unpublished',
    message: 'Your website has been created. Complete business details and publish when ready.',
    createdAt: now,
  });
}
