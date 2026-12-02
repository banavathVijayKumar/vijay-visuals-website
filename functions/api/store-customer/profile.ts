// ============================================================================
// Store Customer Profile APIs
// GET    /api/store-customer/profile?websiteId=  — Get own shopper profile
// PATCH  /api/store-customer/profile?websiteId=  — Update own shopper profile
// Store Customers (end_customer) only. Business Owners and Platform Admins are
// explicitly denied. Never trusts client-supplied owner_id/tenant_id.
// ============================================================================

import { requireUser } from '../_auth';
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
  isMissingTableError,
  requireStoreCustomerAccess,
} from './_access';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const access = await requireStoreCustomerAccess(env, auth.user, websiteId);
  if (!access.ok) return access.response;

  try {
    const profile = await env.DB.prepare(
      `SELECT id, website_id, user_id, name, phone, email, address_line1,
              address_line2, city, state, pincode, is_default, created_at, updated_at
       FROM customer_addresses
       WHERE website_id = ? AND user_id = ?
       ORDER BY is_default DESC, created_at DESC LIMIT 1`
    )
      .bind(websiteId, auth.user.id)
      .first<Record<string, any>>();

    return jsonResponse({
      ok: true,
      websiteId,
      user: {
        id: auth.user.id,
        email: auth.user.email,
        fullName: auth.user.fullName,
        role: auth.user.platformRole,
      },
      profile: profile || null,
    });
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({
        ok: true,
        websiteId,
        user: { id: auth.user.id, email: auth.user.email, fullName: auth.user.fullName, role: auth.user.platformRole },
        profile: null,
        migrationRequired: true,
      });
    }
    return errorJson('Unable to load profile.', 500);
  }
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const access = await requireStoreCustomerAccess(env, auth.user, websiteId);
  if (!access.ok) return access.response;

  const body = await parseJsonBody<{
    name?: string;
    phone?: string;
    address_line1?: string;
    address_line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
  }>(request);
  if (!body) return errorJson('Invalid JSON body.', 400);

  const name = body.name !== undefined ? sanitizeText(body.name, 160) : undefined;
  const phone = body.phone !== undefined ? sanitizeText(body.phone, 30) : undefined;
  const addressLine1 = body.address_line1 !== undefined ? sanitizeText(body.address_line1, 200) : undefined;
  const addressLine2 = body.address_line2 !== undefined ? sanitizeText(body.address_line2, 200) : undefined;
  const city = body.city !== undefined ? sanitizeText(body.city, 100) : undefined;
  const state = body.state !== undefined ? sanitizeText(body.state, 100) : undefined;
  const pincode = body.pincode !== undefined ? sanitizeText(body.pincode, 20) : undefined;

  // Upsert the default address for this customer+website
  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM customer_addresses
       WHERE website_id = ? AND user_id = ?
       ORDER BY is_default DESC, created_at DESC LIMIT 1`
    )
      .bind(websiteId, auth.user.id)
      .first<{ id: number }>();

    if (existing) {
      const sets: string[] = [];
      const values: unknown[] = [];
      if (name !== undefined) { sets.push('name = ?'); values.push(name); }
      if (phone !== undefined) { sets.push('phone = ?'); values.push(phone); }
      if (addressLine1 !== undefined) { sets.push('address_line1 = ?'); values.push(addressLine1); }
      if (addressLine2 !== undefined) { sets.push('address_line2 = ?'); values.push(addressLine2); }
      if (city !== undefined) { sets.push('city = ?'); values.push(city); }
      if (state !== undefined) { sets.push('state = ?'); values.push(state); }
      if (pincode !== undefined) { sets.push('pincode = ?'); values.push(pincode); }

      if (sets.length > 0) {
        sets.push('updated_at = datetime(\'now\')');
        values.push(existing.id);
        await env.DB.prepare(
          `UPDATE customer_addresses SET ${sets.join(', ')} WHERE id = ?`
        ).bind(...values).run();
      }
    } else {
      await env.DB.prepare(
        `INSERT INTO customer_addresses
         (website_id, user_id, name, phone, address_line1, address_line2, city, state, pincode,
          is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))`
      )
        .bind(
          websiteId, auth.user.id,
          name || '', phone || '', addressLine1 || '', addressLine2 || '',
          city || '', state || '', pincode || ''
        )
        .run();
    }

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'store_customer_profile_updated',
      targetType: 'store_customer_profile',
      targetId: auth.user.id,
      details: { websiteId },
    });

    return jsonResponse({ ok: true, websiteId, message: 'Profile updated.' });
  } catch (err) {
    if (isMissingTableError(err)) {
      return errorJson('Profile storage is not available.', 503);
    }
    return errorJson('Unable to update profile.', 500);
  }
}
