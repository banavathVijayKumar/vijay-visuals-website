// ============================================================================
// GET, POST /api/platform-owner/special-customers — OWNER SPECIAL CUSTOMER GRANTS
// Platform Owner can grant complimentary package/template access to verified customers.
// - Requires Owner authorization via requireOwner (singleton D1 platform_owner row).
// - Customer and Super Admin are denied (403).
// - No Razorpay order, payment, or fake transaction is created.
// - Uses entitlement_type = 'owner_comp' in tenant_lifetime_entitlements.
// - Tracks grants in special_customer_grants with expiry, duration, audit history.
// ============================================================================

import { requireOwner } from '../_auth';
import { isAuthorizedWebsitePackageCode, isTemplatePlanCode, planCodeForTemplate } from '../_planTiers';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import {
  provisionLifetimeEntitlement,
  type LifetimeEntitlementType,
  type ProvisionLifetimeEntitlementInput,
} from '../_tenantAccess';

interface GrantBody {
  customerEmail?: unknown;
  customerPhone?: unknown;
  planCode?: unknown;
  templateId?: unknown;
  accessType?: unknown;
  durationMonths?: unknown;
  isLifetime?: unknown;
  expiryDate?: unknown;
  reason?: unknown;
  /** Optional: grant against an existing customer-owned website (preferred for existing sites). */
  websiteId?: unknown;
  /** Optional alternate selector for existing website. */
  publicSlug?: unknown;
}

interface UpdateGrantBody {
  action?: 'renew' | 'extend' | 'revoke' | 'restore';
  newExpiryDate?: unknown;
  additionalMonths?: unknown;
  durationMonths?: unknown;
  reason?: unknown;
}

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validatePhone(phone: string): boolean {
  return /^\+?91?[6-9]\d{9}$/.test(phone.replace(/\s+/g, ''));
}

function parseExpiryDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get('status');
  const customerEmail = url.searchParams.get('customerEmail');

  try {
    // Keep expired limited-duration complimentary grants synced before listing.
    try {
      await env.DB.prepare(
        `UPDATE special_customer_grants
         SET status = 'expired', updated_at = datetime('now')
         WHERE status = 'active' AND is_lifetime = 0
           AND expiry_date IS NOT NULL AND expiry_date < date('now')`
      ).run();
    } catch {
      // Non-fatal if table or date filter is not applicable on empty fixtures
    }

    let query = `
      SELECT scg.id, scg.entitlement_id, scg.customer_user_id, scg.customer_email,
             scg.granted_by_owner_id, scg.granted_by_owner_email, scg.plan_code,
             scg.template_id, scg.access_type, scg.duration_months, scg.is_lifetime,
             scg.expiry_date, scg.status, scg.reason, scg.created_at, scg.updated_at,
             scg.revoked_at, scg.revoked_by,
             sp.name as plan_name, sp.monthly_price_inr as plan_price,
             le.status as entitlement_status
      FROM special_customer_grants scg
      LEFT JOIN subscription_plans sp ON sp.code = scg.plan_code
      LEFT JOIN tenant_lifetime_entitlements le ON le.id = scg.entitlement_id
      WHERE 1=1
    `;
    const binds: unknown[] = [];

    if (statusFilter && ['active', 'expired', 'revoked'].includes(statusFilter)) {
      query += ` AND scg.status = ?`;
      binds.push(statusFilter);
    }
    if (customerEmail) {
      query += ` AND scg.customer_email = ?`;
      binds.push(customerEmail.toLowerCase());
    }

    query += ` ORDER BY scg.created_at DESC LIMIT 100`;

    const result = await env.DB.prepare(query).bind(...binds).all<Record<string, unknown>>();
    const grants = (result.results || []).map((row) => ({
      id: Number(row.id),
      entitlementId: Number(row.entitlement_id),
      customerUserId: String(row.customer_user_id),
      customerEmail: String(row.customer_email),
      grantedByOwnerId: String(row.granted_by_owner_id),
      grantedByOwnerEmail: String(row.granted_by_owner_email),
      planCode: String(row.plan_code),
      planName: String(row.plan_name || ''),
      planPriceInr: Number(row.plan_price || 0),
      templateId: row.template_id ? String(row.template_id) : null,
      accessType: String(row.access_type),
      durationMonths: row.duration_months ? Number(row.duration_months) : null,
      isLifetime: Boolean(row.is_lifetime),
      expiryDate: row.expiry_date ? String(row.expiry_date) : null,
      status: String(row.status),
      reason: row.reason ? String(row.reason) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      revokedAt: row.revoked_at ? String(row.revoked_at) : null,
      revokedBy: row.revoked_by ? String(row.revoked_by) : null,
      entitlementStatus: String(row.entitlement_status || ''),
    }));

    return jsonResponse({ ok: true, grants });
  } catch (err) {
    console.error('Failed to load special customer grants:', err);
    return errorJson('Unable to load special customer grants.', 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<GrantBody>(request);
  if (!body) return errorJson('Valid request body is required.', 400);

  // Find customer by email or phone
  const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim().toLowerCase() : '';
  const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';

  if (!customerEmail && !customerPhone) {
    return errorJson('Customer email or phone is required.', 400);
  }
  if (customerEmail && !validateEmail(customerEmail)) {
    return errorJson('Invalid customer email format.', 400);
  }
  if (customerPhone && !validatePhone(customerPhone)) {
    return errorJson('Invalid customer phone format. Use +91XXXXXXXXXX or 91XXXXXXXXXX.', 400);
  }

  let customer: { id: string; email: string; auth_subject: string } | null = null;
  if (customerEmail) {
    customer = await env.DB.prepare(
      `SELECT id, email, auth_subject FROM vv_users WHERE email = ? AND role = 'customer' AND status = 'active' LIMIT 1`
    ).bind(customerEmail).first<{ id: string; email: string; auth_subject: string }>();
  }
  if (!customer && customerPhone) {
    // Note: vv_users doesn't store phone, would need to join with business_profiles or auth_sms_otps
    // For now, email is the primary lookup
    return errorJson('Customer lookup by phone not yet supported. Please use email.', 400);
  }
  if (!customer) {
    return errorJson('Verified customer account not found. The customer must have an active account.', 404);
  }

  // Self-grant prevention: Owner cannot grant to their own account.
  // Compare immutable Supabase UIDs (auth.user.id is the Owner's Supabase UID,
  // customer.auth_subject is the target customer's Supabase UID).
  if (customer.auth_subject === auth.user.id) {
    return errorJson('Cannot grant special access to your own account.', 403);
  }

  // Validate plan code
  const planCode = typeof body.planCode === 'string' ? body.planCode.trim().toLowerCase() : '';
  if (!planCode) {
    return errorJson('Plan code is required.', 400);
  }
  if (!isAuthorizedWebsitePackageCode(planCode)) {
    return errorJson('Invalid or unauthorized plan code.', 400);
  }

  // Validate template ID if provided
  let templateId: string | null = null;
  if (body.templateId) {
    templateId = typeof body.templateId === 'string' ? body.templateId.trim().toLowerCase() : '';
    if (templateId && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(templateId)) {
      return errorJson('Invalid template identifier.', 400);
    }
    if (templateId) {
      const tplCode = planCodeForTemplate(templateId);
      if (!isTemplatePlanCode(tplCode)) {
        return errorJson('Template ID does not correspond to a valid template SKU.', 400);
      }
    }
  }

  // Validate access type
  const accessType = typeof body.accessType === 'string' ? body.accessType.toLowerCase() : '';
  if (!['package', 'template', 'both'].includes(accessType)) {
    return errorJson('accessType must be "package", "template", or "both".', 400);
  }
  if (accessType === 'template' && !templateId) {
    return errorJson('templateId is required when accessType is "template" or "both".', 400);
  }
  if (accessType === 'both' && !templateId) {
    return errorJson('templateId is required when accessType is "both".', 400);
  }

  // Validate duration and expiry
  const isLifetime = Boolean(body.isLifetime);
  const durationMonths = body.durationMonths !== undefined ? Math.round(Number(body.durationMonths)) : null;
  const expiryDate = parseExpiryDate(body.expiryDate);

  if (!isLifetime) {
    if (!durationMonths && !expiryDate) {
      return errorJson('Either durationMonths, expiryDate, or isLifetime=true is required.', 400);
    }
    if (durationMonths !== null && (durationMonths < 1 || durationMonths > 120)) {
      return errorJson('durationMonths must be between 1 and 120.', 400);
    }
    if (expiryDate) {
      const expiry = new Date(expiryDate);
      const now = new Date();
      if (expiry <= now) {
        return errorJson('expiryDate must be in the future.', 400);
      }
    }
  }

  // Validate reason
  const reason = typeof body.reason === 'string' ? sanitizeText(body.reason, 500) : null;

  // Check for existing active grant for same customer + plan + template
  const existingGrant = await env.DB.prepare(
    `SELECT scg.id FROM special_customer_grants scg
     JOIN tenant_lifetime_entitlements le ON le.id = scg.entitlement_id
     WHERE scg.customer_user_id = ? AND scg.plan_code = ? AND COALESCE(scg.template_id, '') = ?
       AND scg.status = 'active' AND le.status = 'active'
       AND (scg.is_lifetime = 1 OR scg.expiry_date IS NULL OR scg.expiry_date >= date('now'))
     LIMIT 1`
  ).bind(customer.id, planCode, templateId || '').first<{ id: number }>();

  if (existingGrant) {
    return errorJson('An active grant already exists for this customer with the same plan and template.', 409);
  }

  // Grant target: existing owned website (preferred) or create a new unpublished draft.
  let websiteId = '';
  let publicSlug = '';
  let businessName = '';
  const requestedWebsiteId = typeof body.websiteId === 'string' ? body.websiteId.trim() : '';
  const requestedSlug = typeof body.publicSlug === 'string' ? body.publicSlug.trim().toLowerCase() : '';

  if (requestedWebsiteId || requestedSlug) {
    const existing = await env.DB.prepare(
      `SELECT website_id, owner_id, public_slug, business_name FROM customer_website_publications
       WHERE (website_id = ? OR public_slug = ?) LIMIT 1`
    )
      .bind(requestedWebsiteId || requestedSlug, requestedSlug || requestedWebsiteId)
      .first<{ website_id: string; owner_id: string; public_slug: string; business_name: string }>();
    if (!existing) return errorJson('Target website not found for complimentary grant.', 404);
    if (existing.owner_id !== customer.id && existing.owner_id !== customer.auth_subject) {
      return errorJson('Target website does not belong to the selected customer. Customer isolation enforced.', 403);
    }
    websiteId = existing.website_id;
    publicSlug = existing.public_slug;
    businessName = existing.business_name;
  } else if (accessType === 'package' || accessType === 'both') {
    // Create a website publication for the package
    websiteId = `sc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    publicSlug = `special-${customerEmail.split('@')[0]}-${Date.now().toString(36)}`.slice(0, 60);
    businessName = `Special Customer - ${customerEmail.split('@')[0]}`;

    const websiteJson = JSON.stringify({
      name: businessName,
      category: 'Special Access',
      templateId: templateId || 'custom-business',
      planCode,
      planTier: planCode,
      packageActivated: true,
      draftStatus: 'active',
      ownerComplimentary: true,
      specialCustomerGrant: true,
    });

    await env.DB.prepare(
      `INSERT INTO customer_website_publications (
        website_id, owner_id, public_slug, business_name, website_json, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'unpublished', datetime('now'), datetime('now'))`
    ).bind(websiteId, customer.id, publicSlug, businessName, websiteJson).run();
  } else {
    // Template only - need a website to attach entitlement to
    // Find customer's existing website or create a placeholder
    const existingSite = await env.DB.prepare(
      `SELECT website_id FROM customer_website_publications WHERE owner_id = ? LIMIT 1`
    ).bind(customer.id).first<{ website_id: string }>();

    if (existingSite) {
      websiteId = existingSite.website_id;
    } else {
      websiteId = `sc_tpl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      publicSlug = `special-tpl-${customerEmail.split('@')[0]}-${Date.now().toString(36)}`.slice(0, 60);
      businessName = `Special Customer Template - ${customerEmail.split('@')[0]}`;

      const websiteJson = JSON.stringify({
        name: businessName,
        category: 'Special Access',
        templateId,
        planCode: planCodeForTemplate(templateId!),
        planTier: 'template_only',
        packageActivated: false,
        draftStatus: 'active',
        ownerComplimentary: true,
        specialCustomerGrant: true,
      });

      await env.DB.prepare(
        `INSERT INTO customer_website_publications (
          website_id, owner_id, public_slug, business_name, website_json, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'unpublished', datetime('now'), datetime('now'))`
      ).bind(websiteId, customer.id, publicSlug, businessName, websiteJson).run();
    }
  }

  // Provision the lifetime entitlement with owner_comp type
  const entInput: ProvisionLifetimeEntitlementInput = {
    websiteId,
    ownerId: customer.id,
    planCode,
    entitlementType: 'owner_comp' as LifetimeEntitlementType,
    source: 'owner_special_customer',
    sourceReference: `special_customer_${customerEmail}_${planCode}${templateId ? '_' + templateId : ''}`,
    paymentId: null,
    paymentReference: 'owner_special_customer',
  };

  const ent = await provisionLifetimeEntitlement(env, entInput);
  if (!ent.ok) {
    // Rollback website creation
    await env.DB.prepare('DELETE FROM customer_website_publications WHERE website_id = ?').bind(websiteId).run();
    return ent.error ?? errorJson('Unable to provision complimentary entitlement.', 500);
  }

  // Determine expiry date
  let finalExpiryDate: string | null = null;
  if (!isLifetime) {
    if (expiryDate) {
      finalExpiryDate = expiryDate;
    } else if (durationMonths) {
      const date = new Date();
      date.setMonth(date.getMonth() + durationMonths);
      finalExpiryDate = date.toISOString().slice(0, 10);
    }
  }

  // Create the grant record
  const grantResult = await env.DB.prepare(
    `INSERT INTO special_customer_grants (
      entitlement_id, customer_user_id, customer_email, granted_by_owner_id, granted_by_owner_email,
      plan_code, template_id, access_type, duration_months, is_lifetime, expiry_date, status, reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
  ).bind(
    ent.entitlementId,
    customer.id,
    customer.email,
    auth.user.id,
    auth.user.email || auth.user.id,
    planCode,
    templateId,
    accessType,
    durationMonths,
    isLifetime ? 1 : 0,
    finalExpiryDate,
    reason
  ).run();

  const grantId = Number(grantResult.meta?.last_row_id || 0);

  // Create history entry
  await env.DB.prepare(
    `INSERT INTO special_customer_grant_history (grant_id, action, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
     VALUES (?, 'granted', 'active', ?, ?, ?)`
  ).bind(
    grantId,
    auth.user.id,
    auth.user.email || auth.user.id,
    JSON.stringify({
      planCode,
      templateId,
      accessType,
      durationMonths,
      isLifetime,
      expiryDate: finalExpiryDate,
      reason,
      customerEmail: customer.email,
    })
  ).run();

  // Audit log
  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole,
    action: 'SPECIAL_CUSTOMER_GRANTED',
    targetType: 'special_customer_grants',
    targetId: String(grantId),
    details: {
      customerEmail: customer.email,
      customerUserId: customer.id,
      planCode,
      templateId,
      accessType,
      durationMonths,
      isLifetime,
      expiryDate: finalExpiryDate,
      entitlementId: ent.entitlementId,
      websiteId,
      reason,
      noPaymentRecord: true,
    },
  });

  return jsonResponse({
    ok: true,
    granted: true,
    grantId,
    entitlementId: ent.entitlementId,
    websiteId,
    customerEmail: customer.email,
    customerUserId: customer.id,
    planCode,
    planName: (await env.DB.prepare('SELECT name FROM subscription_plans WHERE code = ? LIMIT 1').bind(planCode).first<{ name: string }>())?.name || '',
    templateId,
    accessType,
    isLifetime,
    expiryDate: finalExpiryDate,
    status: 'active',
    reason,
    noPaymentRecord: true,
    message: 'Complimentary access granted to customer. No payment or Razorpay transaction was created.',
  }, 201);
}

export async function onRequestPatch(context: PagesContext<{ id: string }>): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const grantId = Number(params.id);
  if (!Number.isInteger(grantId) || grantId <= 0) {
    return errorJson('Invalid grant ID.', 400);
  }

  const body = await parseJsonBody<UpdateGrantBody>(request);
  if (!body || !body.action) {
    return errorJson('Action is required: "renew", "extend", "restore", or "revoke".', 400);
  }

  const action = body.action === 'restore' ? 'renew' : body.action;

  // Fetch the grant
  const grant = await env.DB.prepare(
    `SELECT scg.*, le.status as entitlement_status, le.website_id
     FROM special_customer_grants scg
     JOIN tenant_lifetime_entitlements le ON le.id = scg.entitlement_id
     WHERE scg.id = ? LIMIT 1`
  ).bind(grantId).first<Record<string, unknown>>();

  if (!grant) {
    return errorJson('Grant not found.', 404);
  }

  const currentStatus = String(grant.status);
  const entitlementId = Number(grant.entitlement_id);
  const websiteId = String(grant.website_id);

  if (action === 'revoke') {
    if (currentStatus === 'revoked') {
      return errorJson('Grant is already revoked.', 400);
    }
    if (currentStatus === 'expired') {
      return errorJson('Cannot revoke an expired grant.', 400);
    }

    // Revoke the entitlement
    await env.DB.prepare(
      `UPDATE tenant_lifetime_entitlements SET status = 'revoked', updated_at = datetime('now') WHERE id = ?`
    ).bind(entitlementId).run();

    // Unpublish the granted website so a revoked complimentary grant cannot remain live.
    await env.DB.prepare(
      `UPDATE customer_website_publications SET status = 'unpublished', updated_at = datetime('now') WHERE website_id = ? AND owner_id = ?`
    ).bind(websiteId, String(grant.customer_user_id || '')).run();

    // Update grant status
    await env.DB.prepare(
      `UPDATE special_customer_grants SET status = 'revoked', revoked_at = datetime('now'), revoked_by = ?, updated_at = datetime('now') WHERE id = ?`
    ).bind(auth.user.id, grantId).run();

    // History entry
    await env.DB.prepare(
      `INSERT INTO special_customer_grant_history (grant_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
       VALUES (?, 'revoked', ?, 'revoked', ?, ?, ?)`
    ).bind(grantId, currentStatus, auth.user.id, auth.user.email || auth.user.id, JSON.stringify({ reason: body.reason || '' })).run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'SPECIAL_CUSTOMER_REVOKED',
      targetType: 'special_customer_grants',
      targetId: String(grantId),
      details: { customerEmail: grant.customer_email, reason: body.reason || '' },
    });

    return jsonResponse({ ok: true, revoked: true, grantId, previousStatus: currentStatus });
  }

  if (action === 'extend') {
    if (currentStatus !== 'active') {
      return errorJson('Can only extend active grants.', 400);
    }
    if (Boolean(grant.is_lifetime)) {
      return errorJson('Lifetime grants cannot be extended.', 400);
    }

    const additionalMonths = body.additionalMonths !== undefined ? Math.round(Number(body.additionalMonths)) : null;
    const newExpiryDate = parseExpiryDate(body.newExpiryDate);

    if (!additionalMonths && !newExpiryDate) {
      return errorJson('Either additionalMonths or newExpiryDate is required for extend.', 400);
    }
    if (additionalMonths !== null && (additionalMonths < 1 || additionalMonths > 120)) {
      return errorJson('additionalMonths must be between 1 and 120.', 400);
    }
    if (newExpiryDate) {
      const expiry = new Date(newExpiryDate);
      const now = new Date();
      if (expiry <= now) {
        return errorJson('newExpiryDate must be in the future.', 400);
      }
    }

    let finalExpiryDate: string;
    if (newExpiryDate) {
      finalExpiryDate = newExpiryDate;
    } else {
      const baseDate = grant.expiry_date ? new Date(grant.expiry_date as string) : new Date();
      baseDate.setMonth(baseDate.getMonth() + (additionalMonths || 0));
      finalExpiryDate = baseDate.toISOString().slice(0, 10);
    }

    await env.DB.prepare(
      `UPDATE special_customer_grants SET expiry_date = ?, updated_at = datetime('now') WHERE id = ?`
    ).bind(finalExpiryDate, grantId).run();

    await env.DB.prepare(
      `INSERT INTO special_customer_grant_history (grant_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
       VALUES (?, 'extended', 'active', 'active', ?, ?, ?)`
    ).bind(grantId, auth.user.id, auth.user.email || auth.user.id, JSON.stringify({
      additionalMonths,
      newExpiryDate: finalExpiryDate,
      reason: body.reason || '',
    })).run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'SPECIAL_CUSTOMER_EXTENDED',
      targetType: 'special_customer_grants',
      targetId: String(grantId),
      details: { customerEmail: grant.customer_email, newExpiryDate: finalExpiryDate, reason: body.reason || '' },
    });

    return jsonResponse({ ok: true, extended: true, grantId, newExpiryDate: finalExpiryDate });
  }

  if (action === 'renew') {
    if (Boolean(grant.is_lifetime)) {
      // Lifetime grants have no expiry; restore is allowed for revoked lifetime grants.
      if (currentStatus !== 'revoked') {
        return errorJson('Cannot renew a lifetime grant.', 400);
      }
      await env.DB.prepare(
        `UPDATE special_customer_grants SET status = 'active', revoked_at = NULL, revoked_by = NULL, updated_at = datetime('now') WHERE id = ?`
      ).bind(grantId).run();
      await env.DB.prepare(
        `UPDATE tenant_lifetime_entitlements SET status = 'active', updated_at = datetime('now') WHERE id = ?`
      ).bind(entitlementId).run();
      await env.DB.prepare(
        `INSERT INTO special_customer_grant_history (grant_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
         VALUES (?, 'renewed', ?, 'active', ?, ?, ?)`
      ).bind(grantId, currentStatus, auth.user.id, auth.user.email || auth.user.id, JSON.stringify({ reason: body.reason || null, restore: true, lifetime: true })).run();
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'SPECIAL_CUSTOMER_RESTORED',
        targetType: 'special_customer_grants',
        targetId: String(grantId),
        details: { customerEmail: grant.customer_email, planCode: grant.plan_code, previousStatus: currentStatus, lifetime: true },
      });
      return jsonResponse({ ok: true, restored: true, grantId, status: 'active', expiryDate: grant.expiry_date, action: 'renewed' });
    }
    const isRestoringRevoked = currentStatus === 'revoked';
    if (currentStatus !== 'active' && currentStatus !== 'expired' && !isRestoringRevoked) {
      return errorJson('Can only renew or restore active, expired, or revoked grants.', 400);
    }

    const durationMonths = body.durationMonths !== undefined ? Math.round(Number(body.durationMonths)) : null;
    const newExpiryDate = parseExpiryDate(body.newExpiryDate);
    const existingFutureExpiry =
      isRestoringRevoked &&
      typeof grant.expiry_date === 'string' &&
      grant.expiry_date.trim().length > 0 &&
      new Date(grant.expiry_date) > new Date()
        ? grant.expiry_date.trim().slice(0, 10)
        : null;

    if (!durationMonths && !newExpiryDate && !(body.action === 'restore' && existingFutureExpiry)) {
      return errorJson('Either durationMonths or newExpiryDate is required for renew.', 400);
    }
    if (durationMonths !== null && (durationMonths < 1 || durationMonths > 120)) {
      return errorJson('durationMonths must be between 1 and 120.', 400);
    }
    if (newExpiryDate) {
      const expiry = new Date(newExpiryDate);
      const now = new Date();
      if (expiry <= now) {
        return errorJson('newExpiryDate must be in the future.', 400);
      }
    }

    let finalExpiryDate: string;
    if (newExpiryDate) {
      finalExpiryDate = newExpiryDate;
    } else if (durationMonths) {
      const baseDate = currentStatus === 'expired' && grant.expiry_date ? new Date(grant.expiry_date as string) : new Date();
      baseDate.setMonth(baseDate.getMonth() + durationMonths);
      finalExpiryDate = baseDate.toISOString().slice(0, 10);
    } else {
      finalExpiryDate = existingFutureExpiry as string;
    }

    const newStatus = 'active';

    await env.DB.prepare(
      `UPDATE special_customer_grants
       SET status = ?, expiry_date = ?, revoked_at = NULL, revoked_by = NULL, updated_at = datetime('now')
       WHERE id = ?`
    ).bind(newStatus, finalExpiryDate, grantId).run();

    // If entitlement was revoked, reactivate it
    if (String(grant.entitlement_status) === 'revoked') {
      await env.DB.prepare(
        `UPDATE tenant_lifetime_entitlements SET status = 'active', updated_at = datetime('now') WHERE id = ?`
      ).bind(entitlementId).run();
    }

    await env.DB.prepare(
      `INSERT INTO special_customer_grant_history (grant_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
       VALUES (?, 'renewed', ?, ?, ?, ?, ?)`
    ).bind(grantId, currentStatus, newStatus, auth.user.id, auth.user.email || auth.user.id, JSON.stringify({
      durationMonths,
      newExpiryDate: finalExpiryDate,
      restore: isRestoringRevoked,
      reason: body.reason || '',
    })).run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: isRestoringRevoked ? 'SPECIAL_CUSTOMER_RESTORED' : 'SPECIAL_CUSTOMER_RENEWED',
      targetType: 'special_customer_grants',
      targetId: String(grantId),
      details: { customerEmail: grant.customer_email, newExpiryDate: finalExpiryDate, restored: isRestoringRevoked, reason: body.reason || '' },
    });

    return jsonResponse({
      ok: true,
      renewed: true,
      ...(isRestoringRevoked ? { restored: true } : {}),
      grantId,
      newExpiryDate: finalExpiryDate,
      status: newStatus,
    });
  }

  return errorJson('Invalid action. Must be "renew", "extend", or "revoke".', 400);
}

export async function onRequestDelete(context: PagesContext<{ id: string }>): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const grantId = Number(params.id);
  if (!Number.isInteger(grantId) || grantId <= 0) {
    return errorJson('Invalid grant ID.', 400);
  }

  // Soft delete via revoke action
  const url = new URL(request.url);
  const force = url.searchParams.get('force') === 'true';

  const grant = await env.DB.prepare(
    `SELECT scg.*, le.status as entitlement_status
     FROM special_customer_grants scg
     JOIN tenant_lifetime_entitlements le ON le.id = scg.entitlement_id
     WHERE scg.id = ? LIMIT 1`
  ).bind(grantId).first<Record<string, unknown>>();

  if (!grant) {
    return errorJson('Grant not found.', 404);
  }

  const currentStatus = String(grant.status);
  if (currentStatus === 'revoked' && !force) {
    return errorJson('Grant is already revoked. Use force=true to delete history.', 400);
  }

  const entitlementId = Number(grant.entitlement_id);

  // Revoke entitlement if active
  if (String(grant.entitlement_status) === 'active') {
    await env.DB.prepare(
      `UPDATE tenant_lifetime_entitlements SET status = 'revoked', updated_at = datetime('now') WHERE id = ?`
    ).bind(entitlementId).run();
  }

  await env.DB.prepare(
    `UPDATE special_customer_grants SET status = 'revoked', revoked_at = datetime('now'), revoked_by = ?, updated_at = datetime('now') WHERE id = ?`
  ).bind(auth.user.id, grantId).run();

  await env.DB.prepare(
    `INSERT INTO special_customer_grant_history (grant_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
     VALUES (?, 'revoked', ?, 'revoked', ?, ?, ?)`
  ).bind(grantId, currentStatus, auth.user.id, auth.user.email || auth.user.id, JSON.stringify({ force })).run();

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole,
    action: 'SPECIAL_CUSTOMER_DELETED',
    targetType: 'special_customer_grants',
    targetId: String(grantId),
    details: { customerEmail: grant.customer_email, force },
  });

  return jsonResponse({ ok: true, deleted: true, grantId });
}