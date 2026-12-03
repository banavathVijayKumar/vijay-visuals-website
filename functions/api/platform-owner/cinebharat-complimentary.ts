// ============================================================================
// GET & POST /api/platform-owner/cinebharat-complimentary
// Platform Owner-only complimentary CineBharat Premium standalone entitlement.
// - Requires Owner authorization via requireOwner (singleton D1 platform_owner row).
// - Customer and Super Admin are denied (403).
// - No Razorpay order, payment, or fake transaction is created.
// - Grants only the CineBharat standalone template entitlement (no website package,
//   domain, hosting or maintenance).
// - Idempotent: duplicate grants return the existing entitlement.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  CINEBHARAT_PLAN_CODE,
  CINEBHARAT_TEMPLATE_ID,
} from '../_planTiers';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  randomHex,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import {
  provisionLifetimeEntitlement,
  type LifetimeEntitlementType,
  type ProvisionLifetimeEntitlementInput,
} from '../_tenantAccess';
import { sanitizeSlug } from '../cinebharat/_core';
import { sanitizeImageUrl } from '../cinebharat/_core';

const COMPLIMENTARY_REASON = 'Platform Owner complimentary access';
const COMPLIMENTARY_SOURCE = 'owner_comp';
const COMPLIMENTARY_SOURCE_REF = 'owner_comp_cinebharat_premium';
const COMPLIMENTARY_PAYMENT_REF = 'owner_comp';
const COMPLIMENTARY_ORDER_ID = 'owner_comp_cinebharat_premium';
const COMPLIMENTARY_INVOICE = 'INV-OWNER-COMP-00001';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  // Find any active owner_comp entitlement for this Owner on the CineBharat plan.
  const existing = await env.DB.prepare(
    `SELECT le.id, le.website_id, le.owner_id, le.plan_code, le.entitlement_type,
            le.status, le.source, le.source_reference, le.payment_reference,
            le.created_at, le.updated_at,
            p.public_slug, p.business_name, p.status AS website_status
     FROM tenant_lifetime_entitlements le
     LEFT JOIN customer_website_publications p ON p.website_id = le.website_id
     WHERE le.owner_id = ? AND le.plan_code = ? AND le.entitlement_type = 'owner_comp'
       AND le.status = 'active'
     ORDER BY le.id DESC LIMIT 1`
  )
    .bind(auth.user.id, CINEBHARAT_PLAN_CODE)
    .first<{
      id: number;
      website_id: string;
      owner_id: string;
      plan_code: string;
      entitlement_type: string;
      status: string;
      source: string;
      source_reference: string;
      payment_reference: string;
      created_at: string;
      updated_at: string;
      public_slug: string | null;
      business_name: string | null;
      website_status: string | null;
    }>();

  if (!existing) {
    return jsonResponse({
      ok: true,
      granted: false,
      planCode: CINEBHARAT_PLAN_CODE,
      planName: 'CineBharat – Premium Movie & Entertainment Portal',
      priceInr: 8999,
      entitlementType: 'owner_comp',
      message: 'No complimentary CineBharat entitlement has been granted to this Owner account.',
    });
  }

  return jsonResponse({
    ok: true,
    granted: true,
    entitlementId: existing.id,
    websiteId: existing.website_id,
    publicSlug: existing.public_slug || '',
    businessName: existing.business_name || '',
    websiteStatus: existing.website_status || '',
    planCode: existing.plan_code,
    planName: 'CineBharat – Premium Movie & Entertainment Portal',
    entitlementType: existing.entitlement_type,
    source: existing.source,
    reason: COMPLIMENTARY_REASON,
    paymentReference: existing.payment_reference,
    createdAt: existing.created_at,
    updatedAt: existing.updated_at,
    message: 'Complimentary CineBharat Premium entitlement is active for this Owner account.',
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    siteName?: string;
    preferredSlug?: string;
  }>(request);

  const siteName = sanitizeText(
    String(body?.siteName || "Vijay's CineBharat Portal"),
    100
  );
  const preferredSlug = typeof body?.preferredSlug === 'string'
    ? sanitizeText(body.preferredSlug, 60)
    : '';

  // Idempotency: if an active owner_comp entitlement already exists, return it.
  const existing = await env.DB.prepare(
    `SELECT le.id, le.website_id, p.public_slug FROM tenant_lifetime_entitlements le
     LEFT JOIN customer_website_publications p ON p.website_id = le.website_id
     WHERE le.owner_id = ? AND le.plan_code = ? AND le.entitlement_type = 'owner_comp'
       AND le.status = 'active'
     ORDER BY le.id DESC LIMIT 1`
  )
    .bind(auth.user.id, CINEBHARAT_PLAN_CODE)
    .first<{ id: number; website_id: string; public_slug: string | null }>();

  if (existing) {
    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'owner_cinebharat_comp_duplicate_grant',
      targetType: 'tenant_lifetime_entitlements',
      targetId: String(existing.id),
      details: {
        planCode: CINEBHARAT_PLAN_CODE,
        websiteId: existing.website_id,
        reason: 'idempotent_repeat_grant_request',
      },
    });
    return jsonResponse({
      ok: true,
      granted: true,
      duplicate: true,
      entitlementId: existing.id,
      websiteId: existing.website_id,
      publicSlug: existing.public_slug || '',
      planCode: CINEBHARAT_PLAN_CODE,
      entitlementType: 'owner_comp',
      reason: COMPLIMENTARY_REASON,
      message: 'Complimentary CineBharat entitlement already exists for this Owner account.',
    });
  }

  // Derive website identity.
  let publicSlug = preferredSlug
    ? sanitizeSlug(preferredSlug, 'cinebharat')
    : sanitizeSlug(siteName, 'cinebharat');

  const slugClash = await env.DB.prepare(
    'SELECT website_id FROM customer_website_publications WHERE public_slug = ? LIMIT 1'
  )
    .bind(publicSlug)
    .first();
  if (slugClash) {
    const suffixed = `${publicSlug.slice(0, 48)}-${randomHex(3)}`;
    const clash2 = await env.DB.prepare(
      'SELECT website_id FROM customer_website_publications WHERE public_slug = ? LIMIT 1'
    )
      .bind(suffixed)
      .first();
    if (clash2) {
      return errorJson('Unable to allocate a unique portal slug. Please try a different site name.', 409);
    }
    publicSlug = suffixed;
  }

  const websiteId = `cb_owner_comp_${randomHex(8)}`;
  const licenseKey = `CB-OWNER-COMP-${randomHex(4).toUpperCase()}`;

  const websiteJson = JSON.stringify({
    name: siteName,
    slug: publicSlug,
    category: 'Entertainment / Media',
    templateId: CINEBHARAT_TEMPLATE_ID,
    templateName: 'CineBharat – Premium Movie & Entertainment Portal',
    packageCode: CINEBHARAT_PLAN_CODE,
    packageName: 'CineBharat – Premium Movie & Entertainment Portal',
    entitlementScope: 'standalone_template',
    packageActivated: false,
    hostingIncluded: false,
    domainIncluded: false,
    draftStatus: 'purchased',
    planTier: 'standalone_template',
    tagline: 'One India. Every Cinema. Every Review.',
    heroHeadline: siteName,
    heroSubheadline: 'One India. Every Cinema. Every Review.',
    ctaText: 'Explore Latest Releases',
    primaryColor: '#D4AF37',
    accentColor: '#C62828',
    bgColor: '#101010',
    fontFamily: 'Cinzel',
    modules: {
      ecommerce: false,
      cartCheckout: false,
      gallery: true,
      bookings: false,
      whatsappOrder: false,
      reviews: true,
      wishlist: true,
      coupons: false,
      wholesale: false,
    },
    licenseKey,
    ownerComplimentary: true,
  });

  // Create the website publication (unpublished; Owner controls publishing).
  await env.DB.prepare(
    `INSERT INTO customer_website_publications (
      website_id, owner_id, public_slug, business_name, website_json, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'unpublished', datetime('now'), datetime('now'))`
  )
    .bind(websiteId, auth.user.id, publicSlug, siteName, websiteJson)
    .run();

  // Create the CineBharat template license (no payment reference — complimentary).
  await env.DB.prepare(
    `INSERT INTO cinebharat_template_licenses (
      license_key, owner_id, template_slug, plan_code, template_version, status,
      platform_payment_id, payment_reference, order_id, invoice_number, website_id,
      wizard_step, wizard_completed, purchased_at, installed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, '1.0.0', 'active', NULL, ?, ?, ?, ?, 1, 0, datetime('now'), datetime('now'), datetime('now'), datetime('now'))`
  )
    .bind(
      licenseKey,
      auth.user.id,
      CINEBHARAT_TEMPLATE_ID,
      CINEBHARAT_PLAN_CODE,
      COMPLIMENTARY_PAYMENT_REF,
      COMPLIMENTARY_ORDER_ID,
      COMPLIMENTARY_INVOICE,
      websiteId
    )
    .run();

  // Provision the durable lifetime entitlement (entitlement_type = 'owner_comp').
  const entInput: ProvisionLifetimeEntitlementInput = {
    websiteId,
    ownerId: auth.user.id,
    planCode: CINEBHARAT_PLAN_CODE,
    entitlementType: 'owner_comp' as LifetimeEntitlementType,
    source: COMPLIMENTARY_SOURCE,
    sourceReference: COMPLIMENTARY_SOURCE_REF,
    paymentId: null,
    paymentReference: COMPLIMENTARY_PAYMENT_REF,
  };
  const ent = await provisionLifetimeEntitlement(env, entInput);
  if (!ent.ok) {
    // Rollback: remove the website and license we just created.
    await env.DB.prepare(
      'DELETE FROM cinebharat_template_licenses WHERE website_id = ?'
    ).bind(websiteId).run();
    await env.DB.prepare(
      'DELETE FROM customer_website_publications WHERE website_id = ?'
    ).bind(websiteId).run();
    return ent.error ?? errorJson('Unable to provision complimentary entitlement.', 500);
  }

  // Create site config.
  await env.DB.prepare(
    `INSERT INTO cinebharat_site_config (
      website_id, owner_id, site_name, tagline, logo_url, primary_color, accent_color,
      bg_color, font_family, primary_language, nav_items_json, homepage_sections_json,
      hero_config_json, contact_info_json, social_links_json, seo_settings_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'en', ?, ?, ?, ?, '{}', ?, datetime('now'))`
  )
    .bind(
      websiteId,
      auth.user.id,
      siteName,
      'One India. Every Cinema. Every Review.',
      '',
      '#D4AF37',
      '#C62828',
      '#101010',
      'Cinzel',
      JSON.stringify([
        'Home', 'Latest Movies', 'Movie Reviews', 'Upcoming Movies', 'Box Office',
        'OTT Releases', 'Cinema News', 'Telugu', 'Hindi', 'Tamil', 'Kannada',
        'Malayalam', 'Marathi', 'Punjabi', 'Regional', 'About', 'Contact', 'Advertise',
      ]),
      JSON.stringify([
        { id: 'hero', title: 'Cinematic Hero', enabled: true },
        { id: 'latest', title: 'Latest Movies', enabled: true },
        { id: 'trending', title: 'Trending & Top Rated', enabled: true },
        { id: 'reviews', title: 'Critic & Audience Reviews', enabled: true },
        { id: 'upcoming', title: 'Upcoming Releases', enabled: true },
        { id: 'box_office', title: 'Weekly Box Office', enabled: true },
        { id: 'ott', title: 'Verified OTT Releases', enabled: true },
        { id: 'news', title: 'Cinema News', enabled: true },
        { id: 'regional', title: 'Regional Cinema Highlights', enabled: true },
        { id: 'trailers', title: 'Trailers & Stars', enabled: true },
        { id: 'newsletter', title: 'Newsletter & Advertise', enabled: true },
      ]),
      JSON.stringify({
        headline: siteName,
        subheadline: 'One India. Every Cinema. Every Review.',
        ctaLabel: 'Explore Latest Releases',
        bannerUrl: '',
        bannerAlt: '',
        focalX: 50,
        focalY: 50,
        faviconUrl: '',
        aboutText: '',
        footerText: '',
      }),
      JSON.stringify({ email: '', phone: '', address: '' }),
      JSON.stringify({
        metaTitle: `${siteName} | Indian Cinema, Reviews & Box Office`,
        metaDescription: 'Independent cinema portal for verified reviews, release calendars, OTT directories, and entertainment news.',
        faviconUrl: '',
      }),
    )
    .run();

  // Assign Owner as super_admin on the CineBharat portal.
  await env.DB.prepare(
    `INSERT OR IGNORE INTO cinebharat_portal_roles (
      website_id, user_id, user_email, portal_role, status, assigned_by
    ) VALUES (?, ?, ?, 'super_admin', 'active', 'owner_comp_grant')`
  )
    .bind(websiteId, auth.user.id, auth.user.email || auth.user.id)
    .run();

  // Audit trail.
  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole,
    action: 'owner_cinebharat_comp_granted',
    targetType: 'tenant_lifetime_entitlements',
    targetId: String(ent.entitlementId),
    details: {
      planCode: CINEBHARAT_PLAN_CODE,
      planName: 'CineBharat – Premium Movie & Entertainment Portal',
      customerPriceInr: 8999,
      entitlementType: 'owner_comp',
      reason: COMPLIMENTARY_REASON,
      websiteId,
      publicSlug,
      licenseKey,
      invoiceNumber: COMPLIMENTARY_INVOICE,
      noPaymentRecord: true,
    },
  });

  return jsonResponse({
    ok: true,
    granted: true,
    duplicate: false,
    entitlementId: ent.entitlementId,
    websiteId,
    publicSlug,
    businessName: siteName,
    websiteStatus: 'unpublished',
    planCode: CINEBHARAT_PLAN_CODE,
    planName: 'CineBharat – Premium Movie & Entertainment Portal',
    entitlementType: 'owner_comp',
    source: COMPLIMENTARY_SOURCE,
    reason: COMPLIMENTARY_REASON,
    paymentReference: COMPLIMENTARY_PAYMENT_REF,
    licenseKey,
    invoiceNumber: COMPLIMENTARY_INVOICE,
    noPaymentRecord: true,
    message: 'Complimentary CineBharat Premium entitlement granted to this Owner account. No payment or Razorpay order was created.',
  });
}
