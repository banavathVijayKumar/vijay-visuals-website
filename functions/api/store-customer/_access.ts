// ============================================================================
// VIJAY VISUALS — STORE CUSTOMER ACCESS CONTROL
// Strictly separates Store Customer (shopper) accounts from platform accounts.
// Store Customers have role 'end_customer' and are scoped to a single tenant
// (website). They must NEVER access Business Owner or Platform Admin APIs.
// ============================================================================

import { AuthenticatedUser, PlatformRole } from '../_auth';
import { CloudflareEnv, errorJson } from '../_shared';
import { isMissingTableError } from '../_tenantAccess';
export { isMissingTableError };

export type StoreCustomerAccessResult =
  | {
      ok: true;
      user: AuthenticatedUser;
      websiteId: string;
      publicationRow: { website_id: string; owner_id: string; business_name: string; status: string };
    }
  | {
      ok: false;
      response: Response;
    };

/**
 * Enforces Store Customer (end_customer) access to a specific tenant.
 * - Authenticated user must have platformRole === 'end_customer'
 * - Business Owners, Super Admins, and Platform Staff are explicitly DENIED
 *   from Store Customer APIs (separate account types).
 * - Verifies the customer has orders/addresses in the target tenant.
 * - Never trusts client-supplied owner_id or tenant_id.
 */
export async function requireStoreCustomerAccess(
  env: CloudflareEnv,
  user: AuthenticatedUser,
  websiteId: string
): Promise<StoreCustomerAccessResult> {
  if (!env.DB) {
    return { ok: false, response: errorJson('Database binding is not configured.', 503) };
  }

  // Store Customer role is the ONLY allowed role for these APIs.
  // Business Owners, Super Admins, and Platform Staff are explicitly blocked
  // to maintain account-type separation.
  if (user.platformRole !== 'end_customer') {
    return {
      ok: false,
      response: errorJson(
        'Store Customer APIs are for shopper accounts only. Business Owner and Platform Admin accounts are not permitted.',
        403
      ),
    };
  }

  // Resolve the publication by website_id (never trust client owner_id).
  let publication: { website_id: string; owner_id: string; business_name: string; status: string } | null = null;
  try {
    publication = await env.DB.prepare(
      `SELECT website_id, owner_id, business_name, status
       FROM customer_website_publications
       WHERE website_id = ? LIMIT 1`
    )
      .bind(websiteId)
      .first<{ website_id: string; owner_id: string; business_name: string; status: string }>();
  } catch (err) {
    if (isMissingTableError(err)) {
      return { ok: false, response: errorJson('Tenant storage is not available.', 503) };
    }
    return { ok: false, response: errorJson('Unable to resolve tenant.', 500) };
  }

  if (!publication) {
    return { ok: false, response: errorJson('Store not found.', 404) };
  }

  // Verify the Store Customer has a relationship with this tenant (has placed
  // an order or has an address). This prevents enumeration of stores the
  // customer has never interacted with.
  let hasTenantRelationship = false;
  try {
    const order = await env.DB.prepare(
      `SELECT id FROM store_orders
       WHERE website_id = ? AND (customer_user_id = ? OR LOWER(customer_email) = LOWER(?))
       LIMIT 1`
    )
      .bind(websiteId, user.id, user.email.toLowerCase())
      .first<{ id: number }>();
    if (order) hasTenantRelationship = true;
  } catch {
    // If store_orders doesn't exist yet, fall back to allowing access (graceful
    // degradation for pre-migration databases). The order-scoped APIs will
    // handle missing-table errors individually.
  }

  if (!hasTenantRelationship) {
    try {
      const address = await env.DB.prepare(
        `SELECT id FROM customer_addresses
         WHERE website_id = ? AND user_id = ? LIMIT 1`
      )
        .bind(websiteId, user.id)
        .first<{ id: number }>();
      if (address) hasTenantRelationship = true;
    } catch {
      // Ignore missing table
    }
  }

  if (!hasTenantRelationship) {
    return {
      ok: false,
      response: errorJson(
        'You do not have access to this store. Place an order or create an address here first.',
        403
      ),
    };
  }

  return {
    ok: true,
    user,
    websiteId,
    publicationRow: publication,
  };
}

/**
 * Verifies that a Store Customer owns a specific order within a tenant.
 * Prevents IDOR: Customer A cannot read Customer B's order even within the
 * same store.
 */
export async function requireStoreCustomerOrderAccess(
  env: CloudflareEnv,
  user: AuthenticatedUser,
  websiteId: string,
  orderId: number
): Promise<{ ok: true; order: Record<string, any> } | { ok: false; response: Response }> {
  if (!env.DB) {
    return { ok: false, response: errorJson('Database binding is not configured.', 503) };
  }

  let order: Record<string, any> | null = null;
  try {
    order = await env.DB.prepare(
      `SELECT * FROM store_orders
       WHERE id = ? AND website_id = ?
         AND (customer_user_id = ? OR LOWER(customer_email) = LOWER(?))
       LIMIT 1`
    )
      .bind(orderId, websiteId, user.id, user.email.toLowerCase())
      .first<Record<string, any>>();
  } catch (err) {
    if (isMissingTableError(err)) {
      return { ok: false, response: errorJson('Order storage is not available.', 503) };
    }
    return { ok: false, response: errorJson('Unable to load order.', 500) };
  }

  if (!order) {
    return { ok: false, response: errorJson('Order not found or you do not own it.', 404) };
  }

  return { ok: true, order };
}
