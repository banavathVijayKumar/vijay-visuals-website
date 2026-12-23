// ============================================================================
// VIJAY VISUALS — CINEBHARAT SERVER HELPERS (TENANT ISOLATION + RBAC + PROVISION)
// - Strictly isolates every CineBharat portal by website_id.
// - Enforces 7 portal RBAC roles server-side.
// - Provisions licenses & isolated tenant websites ONLY after verified payment.
// ============================================================================

import type { AuthenticatedUser } from '../_auth';
import { CINEBHARAT_PLAN_CODE, CINEBHARAT_TEMPLATE_ID } from '../_planTiers';
import {
  CloudflareEnv,
  errorJson,
  randomHex,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { provisionLifetimeEntitlement } from '../_tenantAccess';

export type CineBharatPortalRole =
  | 'super_admin'
  | 'admin'
  | 'editor'
  | 'movie_reviewer'
  | 'news_writer'
  | 'advertiser'
  | 'registered_user';

export type CineBharatPermission =
  | 'view_workspace'
  | 'edit_config'
  | 'publish_site'
  | 'manage_movies'
  | 'manage_box_office'
  | 'moderate_reviews'
  | 'write_critic_review'
  | 'manage_news'
  | 'manage_ads'
  | 'manage_enquiries'
  | 'manage_roles'
  | 'manage_backups'
  | 'view_health';

const ROLE_PERMISSIONS: Record<CineBharatPortalRole, ReadonlySet<CineBharatPermission>> = {
  super_admin: new Set<CineBharatPermission>([
    'view_workspace',
    'edit_config',
    'publish_site',
    'manage_movies',
    'manage_box_office',
    'moderate_reviews',
    'write_critic_review',
    'manage_news',
    'manage_ads',
    'manage_enquiries',
    'manage_roles',
    'manage_backups',
    'view_health',
  ]),
  admin: new Set<CineBharatPermission>([
    'view_workspace',
    'edit_config',
    'publish_site',
    'manage_movies',
    'manage_box_office',
    'moderate_reviews',
    'write_critic_review',
    'manage_news',
    'manage_ads',
    'manage_enquiries',
    'manage_roles',
    'manage_backups',
    'view_health',
  ]),
  editor: new Set<CineBharatPermission>([
    'view_workspace',
    'edit_config',
    'manage_movies',
    'manage_box_office',
    'moderate_reviews',
    'write_critic_review',
    'manage_news',
    'view_health',
  ]),
  movie_reviewer: new Set<CineBharatPermission>([
    'view_workspace',
    'moderate_reviews',
    'write_critic_review',
  ]),
  news_writer: new Set<CineBharatPermission>(['view_workspace', 'manage_news']),
  advertiser: new Set<CineBharatPermission>(['view_workspace', 'manage_ads', 'manage_enquiries']),
  registered_user: new Set<CineBharatPermission>([]),
};

export function hasPortalPermission(
  role: CineBharatPortalRole,
  permission: CineBharatPermission
): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function sanitizeSlug(raw: unknown, fallbackPrefix = 'cinebharat'): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  if (cleaned.length >= 3) return cleaned;
  return `${fallbackPrefix}-${randomHex(3)}`;
}

export function isSafeHttpUrl(raw: unknown): boolean {
  const value = String(raw || '').trim();
  if (!value) return true;
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isStrictHttpsUrl(raw: unknown): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeImageUrl(raw: unknown): string {
  const value = String(raw || '').trim().slice(0, 800);
  if (!value) return '';
  if (value.startsWith('/assets/') || value.startsWith('/')) {
    return value.startsWith('//') ? '' : value;
  }
  return isStrictHttpsUrl(value) ? value : '';
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface CineBharatAccessResult {
  ok: true;
  websiteId: string;
  ownerId: string;
  publicSlug: string;
  businessName: string;
  status: string;
  isSiteOwner: boolean;
  portalRole: CineBharatPortalRole;
}

export async function resolveCineBharatPortalAccess(
  env: CloudflareEnv,
  user: AuthenticatedUser,
  websiteId: string
): Promise<CineBharatAccessResult | { ok: false; response: Response }> {
  if (!env.DB) {
    return { ok: false, response: errorJson('Database binding is not configured.', 503) };
  }
  const wid = sanitizeText(websiteId, 120);
  if (!wid) {
    return { ok: false, response: errorJson('websiteId is required.', 400) };
  }

  const pub = await env.DB.prepare(
    `SELECT website_id, owner_id, public_slug, business_name, status, website_json
     FROM customer_website_publications
     WHERE website_id = ? LIMIT 1`
  )
    .bind(wid)
    .first<{
      website_id: string;
      owner_id: string;
      public_slug: string;
      business_name: string;
      status: string;
      website_json: string;
    }>();

  if (!pub) {
    return { ok: false, response: errorJson('CineBharat portal not found.', 404) };
  }

  const isOwner =
    pub.owner_id === user.id ||
    pub.owner_id === user.authSubject ||
    (Boolean(user.email) && pub.owner_id.toLowerCase() === user.email.toLowerCase()) ||
    user.isOwner ||
    user.isSuperAdmin;

  if (isOwner) {
    return {
      ok: true,
      websiteId: pub.website_id,
      ownerId: pub.owner_id,
      publicSlug: pub.public_slug,
      businessName: pub.business_name,
      status: pub.status,
      isSiteOwner: true,
      portalRole: 'super_admin',
    };
  }

  try {
    const roleRow = await env.DB.prepare(
      `SELECT portal_role, status
       FROM cinebharat_portal_roles
       WHERE website_id = ?
         AND status = 'active'
         AND (user_id = ? OR user_id = ? OR LOWER(user_email) = LOWER(?))
       LIMIT 1`
    )
      .bind(wid, user.id, user.authSubject, user.email)
      .first<{ portal_role: CineBharatPortalRole; status: string }>();

    if (roleRow && roleRow.portal_role in ROLE_PERMISSIONS) {
      return {
        ok: true,
        websiteId: pub.website_id,
        ownerId: pub.owner_id,
        publicSlug: pub.public_slug,
        businessName: pub.business_name,
        status: pub.status,
        isSiteOwner: false,
        portalRole: roleRow.portal_role,
      };
    }
  } catch {
    // Missing table fails closed below
  }

  return {
    ok: false,
    response: errorJson(
      'Forbidden: tenant isolation enforced. You do not have access to this CineBharat portal.',
      403
    ),
  };
}

export interface ProvisionCineBharatResult {
  ok: boolean;
  duplicate?: boolean;
  reason?: string;
  websiteId?: string;
  publicSlug?: string;
  licenseKey?: string;
  invoiceNumber?: string;
}

/**
 * Authoritative idempotent provisioning after verified Razorpay payment.
 * Creates exactly ONE licence, ONE durable lifetime entitlement, and ONE
 * isolated CineBharat customer portal per paid payment reference.
 */
export async function provisionCineBharatAfterPaidPayment(
  env: CloudflareEnv,
  input: {
    orderId: string;
    paymentId: string;
    ownerId?: string;
    siteName?: string;
    preferredSlug?: string;
    source?: string;
    customizationJson?: string;
  }
): Promise<ProvisionCineBharatResult> {
  if (!env.DB) return { ok: false, reason: 'database_unavailable' };
  const orderId = sanitizeText(input.orderId, 120);
  const paymentId = sanitizeText(input.paymentId, 120);
  if (!orderId || !paymentId) {
    return { ok: false, reason: 'missing_payment_reference' };
  }

  const payment = await env.DB.prepare(
    `SELECT id, owner_id, plan_code, plan_name, status, signature_verified, razorpay_order_id, razorpay_payment_id, amount_inr, created_at, notes_json
     FROM platform_payments
     WHERE razorpay_order_id = ? LIMIT 1`
  )
    .bind(orderId)
    .first<{
      id: number;
      owner_id: string;
      plan_code: string;
      plan_name: string;
      status: string;
      signature_verified: number;
      razorpay_order_id: string;
      razorpay_payment_id: string | null;
      amount_inr: number;
      created_at: string;
      notes_json: string | null;
    }>();

  if (!payment) {
    return { ok: false, reason: 'payment_not_found' };
  }
  if (payment.plan_code !== CINEBHARAT_PLAN_CODE) {
    return { ok: false, reason: 'not_cinebharat_plan' };
  }
  if (input.ownerId && payment.owner_id !== input.ownerId) {
    return { ok: false, reason: 'payment_owner_mismatch' };
  }
  if (payment.status !== 'paid' || Number(payment.signature_verified) !== 1) {
    return { ok: false, reason: 'payment_not_verified_paid' };
  }
  const verifiedPaymentRef = String(payment.razorpay_payment_id || paymentId).trim();
  if (!verifiedPaymentRef || verifiedPaymentRef !== paymentId) {
    return { ok: false, reason: 'payment_reference_mismatch' };
  }

  // Extract customization: prefer explicit input, fall back to payment notes
  let customization: Record<string, unknown> | null = null;
  const customizationSource = input.customizationJson || payment.notes_json;
  if (customizationSource) {
    try {
      const parsed = JSON.parse(customizationSource);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        customization = parsed as Record<string, unknown>;
      }
    } catch {
      // Ignore malformed customization JSON; defaults will be used
    }
  }

  // Idempotency check: existing license for same payment or order returns cleanly
  const existingLicense = await env.DB.prepare(
    `SELECT l.license_key, l.website_id, l.invoice_number, p.public_slug
     FROM cinebharat_template_licenses l
     LEFT JOIN customer_website_publications p ON p.website_id = l.website_id
     WHERE l.payment_reference = ? OR l.order_id = ?
     LIMIT 1`
  )
    .bind(verifiedPaymentRef, orderId)
    .first<{
      license_key: string;
      website_id: string;
      invoice_number: string;
      public_slug: string | null;
    }>();

  if (existingLicense) {
    return {
      ok: true,
      duplicate: true,
      websiteId: existingLicense.website_id,
      publicSlug: existingLicense.public_slug || '',
      licenseKey: existingLicense.license_key,
      invoiceNumber: existingLicense.invoice_number,
    };
  }

  const websiteId = `cb_${randomHex(8)}`;
  const siteName = sanitizeText(input.siteName || 'My CineBharat Portal', 100) || 'My CineBharat Portal';
  let publicSlug = sanitizeSlug(input.preferredSlug || siteName, 'cinebharat');

  const slugClash = await env.DB.prepare(
    'SELECT website_id FROM customer_website_publications WHERE public_slug = ? LIMIT 1'
  )
    .bind(publicSlug)
    .first();
  if (slugClash) {
    publicSlug = `${publicSlug.slice(0, 48)}-${randomHex(3)}`;
  }

  const licenseKey = `CB-${new Date().getFullYear()}-${randomHex(4).toUpperCase()}`;
  const invoiceNumber = `INV-CB-${String(payment.id).padStart(5, '0')}`;

  const websiteJson = JSON.stringify({
    name: siteName,
    slug: publicSlug,
    category: 'Entertainment / Media',
    templateId: CINEBHARAT_TEMPLATE_ID,
    templateName: 'CineBharat – Premium Movie & Entertainment Portal',
    packageCode: CINEBHARAT_PLAN_CODE,
    packageName: 'CineBharat – Premium Movie & Entertainment Portal',
    planTier: 'ecommerce_website',
    tagline: customization?.tagline ? String(customization.tagline) : 'One India. Every Cinema. Every Review.',
    primaryColor: customization?.primaryColor ? String(customization.primaryColor) : '#D4AF37',
    accentColor: customization?.accentColor ? String(customization.accentColor) : '#C62828',
    bgColor: customization?.accentColor ? String(customization.accentColor) : '#101010',
    fontFamily: 'Cinzel',
    logoUrl: customization?.logoUrl ? String(customization.logoUrl) : '',
    contactEmail: customization?.contactEmail ? String(customization.contactEmail) : '',
    contactPhone: customization?.contactPhone ? String(customization.contactPhone) : '',
    address: customization?.address ? String(customization.address) : '',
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
    templateVersion: '1.0.0',
    licenseKey,
  });

  await env.DB.prepare(
    `INSERT INTO customer_website_publications (
      website_id, owner_id, public_slug, business_name, website_json, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'unpublished', datetime('now'), datetime('now'))`
  )
    .bind(websiteId, payment.owner_id, publicSlug, siteName, websiteJson)
    .run();

  const ent = await provisionLifetimeEntitlement(env, {
    websiteId,
    ownerId: payment.owner_id,
    planCode: CINEBHARAT_PLAN_CODE,
    entitlementType: 'one_time_purchase',
    source: input.source || 'cinebharat_razorpay_verified',
    sourceReference: verifiedPaymentRef,
    paymentId: payment.id,
    paymentReference: verifiedPaymentRef,
  });
  if (!ent.ok) {
    throw new Error('Failed to persist durable lifetime entitlement for CineBharat.');
  }

  await env.DB.prepare(
    `INSERT INTO cinebharat_template_licenses (
      license_key, owner_id, template_slug, plan_code, template_version, status,
      platform_payment_id, payment_reference, order_id, invoice_number, website_id,
      wizard_step, wizard_completed, purchased_at, installed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, '1.0.0', 'active', ?, ?, ?, ?, ?, 1, 0, COALESCE(?, datetime('now')), datetime('now'), datetime('now'), datetime('now'))`
  )
    .bind(
      licenseKey,
      payment.owner_id,
      CINEBHARAT_TEMPLATE_ID,
      CINEBHARAT_PLAN_CODE,
      payment.id,
      verifiedPaymentRef,
      orderId,
      invoiceNumber,
      websiteId,
      payment.created_at
    )
    .run();

  const defaultNav = JSON.stringify([
    'Home',
    'Latest Movies',
    'Movie Reviews',
    'Upcoming Movies',
    'Box Office',
    'OTT Releases',
    'Cinema News',
    'Telugu',
    'Hindi',
    'Tamil',
    'Kannada',
    'Malayalam',
    'Bengali',
    'Marathi',
    'Punjabi',
    'English Cinema',
    'About',
    'Contact',
    'Advertise',
  ]);
  const defaultSections = JSON.stringify([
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
  ]);

  await env.DB.prepare(
    `INSERT INTO cinebharat_site_config (
      website_id, owner_id, site_name, tagline, logo_url, primary_color, accent_color, bg_color,
      font_family, primary_language, nav_items_json, homepage_sections_json,
      hero_config_json, contact_info_json, social_links_json, seo_settings_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Cinzel', 'en', ?, ?, ?, '{}', '{}', ?, datetime('now'))`
  )
    .bind(
      websiteId,
      payment.owner_id,
      siteName,
      customization?.tagline ? String(customization.tagline) : 'One India. Every Cinema. Every Review.',
      customization?.logoUrl ? String(customization.logoUrl) : '',
      customization?.primaryColor ? String(customization.primaryColor) : '#D4AF37',
      customization?.accentColor ? String(customization.accentColor) : '#C62828',
      customization?.accentColor ? String(customization.accentColor) : '#101010',
      defaultNav,
      defaultSections,
      JSON.stringify({
        headline: siteName,
        subheadline: customization?.tagline ? String(customization.tagline) : 'One India. Every Cinema. Every Review.',
        ctaLabel: 'Explore Latest Releases',
      }),
      JSON.stringify({
        metaTitle: `${siteName} | Indian Cinema, Reviews & Box Office`,
        metaDescription: 'Independent cinema portal for verified reviews, release calendars, OTT directories, and entertainment news.',
      })
    )
    .run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO cinebharat_portal_roles (
      website_id, user_id, user_email, portal_role, status, assigned_by
    ) VALUES (?, ?, ?, 'super_admin', 'active', 'system_install')`
  )
    .bind(websiteId, payment.owner_id, payment.owner_id)
    .run();

  await writeAuditLog(env, {
    actorId: payment.owner_id,
    actorRole: 'customer',
    action: 'cinebharat_template_installed',
    targetType: 'cinebharat_license',
    targetId: websiteId,
    details: { licenseKey, orderId, invoiceNumber, templateVersion: '1.0.0' },
  });

  return {
    ok: true,
    duplicate: false,
    websiteId,
    publicSlug,
    licenseKey,
    invoiceNumber,
  };
}
