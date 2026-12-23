// ============================================================================
// API routes for Digital V-Card + NFC System
// GET    /api/saas/vcards           — List tenant's vCards (auth required)
// POST   /api/saas/vcards           — Create a vCard (auth required)
// GET    /api/saas/vcards/:id       — Get a vCard by ID (auth required)
// PATCH  /api/saas/vcards/:id       — Update a vCard (auth required)
// DELETE /api/saas/vcards/:id       — Delete a vCard (auth required)
// GET    /api/saas/vcards/public/:nfcUrl  — Public vCard page data (no auth)
// GET    /api/saas/vcards/:id/analytics — V-Card analytics (auth required)
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  CloudflareEnv,
  checkRateLimit,
  getClientIp,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';
import {
  getSaasEntitlementStatus,
  resolveOrProvisionSaasTenantId,
  saasEntitlementDeniedResponse,
} from '../_saasEntitlements';

const SOCIAL_KEYS = ['instagram', 'facebook', 'youtube', 'website', 'linkedin', 'twitter'];

function noTenantResponse() {
  return jsonResponse({
    error: 'No tenant associated with this account. Complete onboarding before managing modules.',
    code: 'NO_TENANT',
  }, 403);
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

function mapVcardRow(row: Record<string, any>): Record<string, unknown> {
  let socialLinks: Record<string, string> = {};
  try {
    socialLinks = JSON.parse(row.social_links_json || '{}');
  } catch {
    socialLinks = {};
  }
  return {
    id: row.id,
    tenantId: row.tenant_id,
    ownerUserId: row.owner_user_id,
    businessName: row.business_name,
    tagline: row.tagline,
    description: row.description,
    firstName: row.first_name,
    lastName: row.last_name,
    title: row.title,
    email: row.email,
    phone: row.phone,
    whatsapp: row.whatsapp,
    website: row.website,
    address: row.address,
    city: row.city,
    country: row.country,
    profilePhotoUrl: row.profile_photo_url,
    logoUrl: row.logo_url,
    brandPrimaryColor: row.brand_primary_color,
    brandAccentColor: row.brand_accent_color,
    templateStyle: row.template_style,
    socialLinks,
    nfcUrl: row.nfc_url,
    qrCodeUrl: row.qr_code_url,
    isPublic: Boolean(row.is_public),
    totalViews: Number(row.total_views) || 0,
    totalClicks: Number(row.total_clicks) || 0,
    vcardDownloads: Number(row.vcard_downloads) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const publicMatch = url.pathname.match(/^\/api\/saas\/vcards\/public\/([^/]+)$/);

  // Public vCard lookup by NFC URL — no auth required.
  if (publicMatch) {
    if (!env.DB) {
      return jsonResponse({ error: 'Database binding is not configured.' }, 503);
    }
    try {
      const segment = publicMatch[1];
      let row = await env.DB.prepare(
        `SELECT * FROM saas_vcards WHERE nfc_url = ? AND is_public = 1 LIMIT 1`
      )
        .bind(segment)
        .first<Record<string, any>>();
      if (!row) {
        row = await env.DB.prepare(
          `SELECT * FROM saas_vcards WHERE id = ? AND is_public = 1 LIMIT 1`
        )
          .bind(segment)
          .first<Record<string, any>>();
      }
      if (!row) {
        return jsonResponse({ error: 'V-Card not found or not public.' }, 404);
      }
      return jsonResponse({ vcard: mapVcardRow(row) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'V-Card storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to load public vCard.' }, 500);
    }
  }

  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const id = url.pathname.split('/').pop();
  const analyticsMatch = url.pathname.match(/^\/api\/saas\/vcards\/([^/]+)\/analytics$/);

  const tenantId = await resolveOrProvisionSaasTenantId(env, auth.user.id, Boolean(auth.user.isOwner));

  // Analytics — owner only.
  if (analyticsMatch) {
    try {
      const rows = await env.DB.prepare(
        `SELECT event_type, COUNT(*) as cnt, SUM(CASE WHEN event_type = 'click' THEN 1 ELSE 0 END) as clicks
         FROM saas_vcard_analytics
         WHERE vcard_id = ? AND tenant_id = ?
         GROUP BY event_type`
      )
        .bind(analyticsMatch[1], tenantId)
        .all<Record<string, any>>();
      const analytics = (rows.results || []).map((r: Record<string, any>) => ({
        eventType: r.event_type,
        count: Number(r.cnt) || 0,
      }));
      return jsonResponse({ vcardId: analyticsMatch[1], analytics }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'Analytics storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to load analytics.' }, 500);
    }
  }

  // List or single vCard. When the last path segment is 'vcards' itself,
  // this is the list endpoint (GET /api/saas/vcards), not a detail request.
  if (id && id !== 'vcards') {
    try {
      const row = await env.DB.prepare(
        `SELECT * FROM saas_vcards WHERE id = ? AND tenant_id = ? LIMIT 1`
      )
        .bind(id, tenantId)
        .first<Record<string, any>>();
      if (!row) {
        return jsonResponse({ error: 'V-Card not found.' }, 404);
      }
      return jsonResponse({ vcard: mapVcardRow(row) }, 200);
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse({ error: 'V-Card storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
      }
      return jsonResponse({ error: 'Unable to load V-Card.' }, 500);
    }
  }

  const limit = Math.min(Number(url.searchParams.get('limit') || '50'), 200);
  const offset = Math.max(Number(url.searchParams.get('offset') || '0'), 0);
  try {
    const res = await env.DB.prepare(
      `SELECT * FROM saas_vcards WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT ? OFFSET ?`
    )
      .bind(tenantId, limit, offset)
      .all<Record<string, any>>();
    return jsonResponse({
      vcards: (res.results || []).map(mapVcardRow),
      count: res.results?.length || 0,
    }, 200);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'V-Card storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to load V-Cards.' }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const clientIp = getClientIp(request);
  const rl = await checkRateLimit(env, `vcard_create:${auth.user.id}:${clientIp || 'unknown'}`, 10, 3600);
  if (!rl.allowed) {
    return rateLimitResponse(rl, 'Too many V-Card creation requests. Please try again later.');
  }

  let body: {
    businessName?: string;
    tagline?: string;
    firstName?: string;
    lastName?: string;
    title?: string;
    email?: string;
    phone?: string;
    whatsapp?: string;
    website?: string;
    address?: string;
    city?: string;
    country?: string;
    profilePhotoUrl?: string;
    logoUrl?: string;
    brandPrimaryColor?: string;
    brandAccentColor?: string;
    templateStyle?: string;
    description?: string;
    socialLinks?: Record<string, string>;
  };
  try {
    const parsed = await parseJsonBody<{
      businessName?: string;
      tagline?: string;
      firstName?: string;
      lastName?: string;
      title?: string;
      email?: string;
      phone?: string;
      whatsapp?: string;
      website?: string;
      address?: string;
      city?: string;
      country?: string;
      profilePhotoUrl?: string;
      logoUrl?: string;
      brandPrimaryColor?: string;
      brandAccentColor?: string;
      templateStyle?: string;
      socialLinks?: Record<string, string>;
    }>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }

  const businessName = sanitizeText(body.businessName || '', 120).trim();
  const firstName = sanitizeText(body.firstName || '', 60).trim();
  const lastName = sanitizeText(body.lastName || '', 60).trim();
  const email = sanitizeText(body.email || '', 200).trim().toLowerCase();
  const phone = sanitizeText(body.phone || '', 30).trim();

  if (!businessName) return jsonResponse({ error: 'Business name is required.' }, 400);
  if (!firstName) return jsonResponse({ error: 'First name is required.' }, 400);
  if (!lastName) return jsonResponse({ error: 'Last name is required.' }, 400);
  if (!email || !email.includes('@')) return jsonResponse({ error: 'Valid email is required.' }, 400);
  if (!phone) return jsonResponse({ error: 'Phone number is required.' }, 400);

  const vcardId = `vcard_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const nfcUrl = `${new URL(request.url).origin}/vcard/${vcardId}`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(nfcUrl)}`;

  const socialLinks = body.socialLinks && typeof body.socialLinks === 'object'
    ? Object.fromEntries(
        Object.entries(body.socialLinks as Record<string, string>).filter(([k]) => SOCIAL_KEYS.includes(k))
      )
    : {};

  const tenantId = await resolveOrProvisionSaasTenantId(env, auth.user.id, Boolean(auth.user.isOwner));
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, 'vcard', Boolean(auth.user.isOwner));
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'vcard');

  try {
    await env.DB.prepare(
      `INSERT INTO saas_vcards (
        id, tenant_id, owner_user_id, business_name, tagline, description, first_name, last_name,
        title, email, phone, whatsapp, website, address, city, country,
        profile_photo_url, logo_url, brand_primary_color, brand_accent_color,
        template_style, social_links_json, nfc_url, qr_code_url, is_public,
        total_views, total_clicks, vcard_downloads, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0,
        datetime('now'), datetime('now'))`
    )
      .bind(
        vcardId,
        tenantId,
        tenantId,
        businessName,
        sanitizeText(body.tagline || '', 200),
        sanitizeText(body.description || '', 1000),
        firstName,
        lastName,
        sanitizeText(body.title || '', 100),
        email,
        phone,
        sanitizeText(body.whatsapp || '', 30),
        sanitizeText(body.website || '', 200),
        sanitizeText(body.address || '', 300),
        sanitizeText(body.city || '', 100),
        sanitizeText(body.country || '', 100),
        sanitizeText(body.profilePhotoUrl || '', 500),
        sanitizeText(body.logoUrl || '', 500),
        sanitizeText(body.brandPrimaryColor || '#0D0D13', 20),
        sanitizeText(body.brandAccentColor || '#D4AF37', 20),
        sanitizeText(body.templateStyle || 'modern', 40),
        JSON.stringify(socialLinks),
        nfcUrl,
        qrCodeUrl
      )
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'V-Card storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to create V-Card.' }, 500);
  }

  try {
    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole || 'business_owner',
      action: 'saas_vcard_created',
      targetType: 'saas_vcard',
      targetId: vcardId,
      details: { businessName, email, nfcUrl },
    });
  } catch {
    // Non-fatal.
  }

  return jsonResponse({
    vcard: { id: vcardId, nfcUrl, qrCodeUrl, businessName },
    message: 'V-Card created successfully.',
  }, 201);
}

export async function onRequestPut(context: PagesContext): Promise<Response> {
  return onRequestPatch(context);
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const id = new URL(request.url).pathname.split('/').pop();
  if (!id) {
    return jsonResponse({ error: 'V-Card ID is required.' }, 400);
  }

  const tenantId = await resolveOrProvisionSaasTenantId(env, auth.user.id, Boolean(auth.user.isOwner));
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, 'vcard', Boolean(auth.user.isOwner));
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'vcard');

  // Verify ownership.
  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM saas_vcards WHERE id = ? AND tenant_id = ? LIMIT 1`
    )
      .bind(id, tenantId)
      .first<{ id: string }>();
    if (!existing) {
      return jsonResponse({ error: 'V-Card not found.' }, 404);
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'V-Card storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to verify V-Card ownership.' }, 500);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await parseJsonBody<Record<string, unknown>>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }
  if (!body) {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }

  const updates: string[] = [];
  const values: unknown[] = [];

  const setField = (dbCol: string, val: unknown) => {
    updates.push(`${dbCol} = ?`);
    values.push(val);
  };

  if (typeof body.businessName === 'string') setField('business_name', sanitizeText(body.businessName, 120));
  if (typeof body.tagline === 'string') setField('tagline', sanitizeText(body.tagline, 200));
  if (typeof body.description === 'string') setField('description', sanitizeText(body.description, 1000));
  if (typeof body.firstName === 'string') setField('first_name', sanitizeText(body.firstName, 60));
  if (typeof body.lastName === 'string') setField('last_name', sanitizeText(body.lastName, 60));
  if (typeof body.title === 'string') setField('title', sanitizeText(body.title, 100));
  if (typeof body.email === 'string') setField('email', sanitizeText(body.email, 200).toLowerCase());
  if (typeof body.phone === 'string') setField('phone', sanitizeText(body.phone, 30));
  if (typeof body.whatsapp === 'string') setField('whatsapp', sanitizeText(body.whatsapp, 30));
  if (typeof body.website === 'string') setField('website', sanitizeText(body.website, 200));
  if (typeof body.address === 'string') setField('address', sanitizeText(body.address, 300));
  if (typeof body.city === 'string') setField('city', sanitizeText(body.city, 100));
  if (typeof body.country === 'string') setField('country', sanitizeText(body.country, 100));
  if (typeof body.profilePhotoUrl === 'string') setField('profile_photo_url', sanitizeText(body.profilePhotoUrl, 500));
  if (typeof body.logoUrl === 'string') setField('logo_url', sanitizeText(body.logoUrl, 500));
  if (typeof body.brandPrimaryColor === 'string') setField('brand_primary_color', sanitizeText(body.brandPrimaryColor, 20));
  if (typeof body.brandAccentColor === 'string') setField('brand_accent_color', sanitizeText(body.brandAccentColor, 20));
  if (typeof body.templateStyle === 'string') setField('template_style', sanitizeText(body.templateStyle, 40));
  if (typeof body.socialLinks === 'object' && body.socialLinks !== null) {
    setField('social_links_json', JSON.stringify(body.socialLinks));
  }
  if (typeof body.isPublic === 'boolean') setField('is_public', body.isPublic ? 1 : 0);

  if (updates.length === 0) {
    return jsonResponse({ error: 'No fields to update.' }, 400);
  }

  updates.push('updated_at = datetime(\'now\')');
  values.push(id, tenantId);

  try {
    await env.DB.prepare(
      `UPDATE saas_vcards SET ${updates.join(', ')} WHERE id = ? AND tenant_id = ?`
    )
      .bind(...values)
      .run();
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'V-Card storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to update V-Card.' }, 500);
  }

  return jsonResponse({ vcardId: id, message: 'V-Card updated successfully.' }, 200);
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const id = new URL(request.url).pathname.split('/').pop();
  if (!id) {
    return jsonResponse({ error: 'V-Card ID is required.' }, 400);
  }

  const tenantId = await resolveOrProvisionSaasTenantId(env, auth.user.id, Boolean(auth.user.isOwner));
  if (tenantId === null) return noTenantResponse();
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, 'vcard', Boolean(auth.user.isOwner));
  if (!entitlement.ok) return saasEntitlementDeniedResponse(entitlement, 'vcard');

  try {
    const res = await env.DB.prepare(
      `DELETE FROM saas_vcards WHERE id = ? AND tenant_id = ?`
    )
      .bind(id, tenantId)
      .run();
    const changes = res?.meta?.changes || 0;
    if (changes === 0) {
      return jsonResponse({ error: 'V-Card not found.' }, 404);
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ error: 'V-Card storage not available.', code: 'MIGRATION_REQUIRED' }, 503);
    }
    return jsonResponse({ error: 'Unable to delete V-Card.' }, 500);
  }

  return jsonResponse({ vcardId: id, message: 'V-Card deleted successfully.' }, 200);
}
