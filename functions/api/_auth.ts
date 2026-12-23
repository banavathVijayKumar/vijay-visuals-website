// ============================================================================
// VIJAY VISUALS — PRODUCTION SUPABASE AUTH & 7-ROLE RBAC FOR CLOUDFLARE PAGES
// Compatible with existing Supabase Auth + vv_users + additive 7-role tables
// ============================================================================

import { CloudflareEnv, errorJson } from './_shared';
import { resolveSupabaseBootstrap } from './_previewSupabase';
import { isAuthorizedPlatformOwnerRow, PlatformOwnerRow } from './_ownerRole';

export type PlatformRole =
  | 'platform_owner'
  | 'super_admin'
  | 'platform_staff'
  | 'business_owner'
  | 'business_manager'
  | 'business_staff'
  | 'end_customer'
  | 'delivery_partner';

export type TenantRole =
  | 'business_owner'
  | 'business_manager'
  | 'business_staff'
  | 'delivery_partner';

export interface AuthenticatedUser {
  id: string;
  authSubject: string;
  email: string;
  fullName: string;
  phone?: string;
  supabaseRole: string;
  platformRole: PlatformRole;
  /** True only from the verified singleton D1 platform_owner row. */
  isOwner: boolean;
  isSuperAdmin: boolean;
  isPlatformStaff: boolean;
  staffPermissions: string[];
  status: 'active' | 'suspended';
  /** True only when the identity provider has confirmed the email address. */
  emailVerified?: boolean;
}

export interface AuthSuccess {
  ok: true;
  user: AuthenticatedUser;
}

export interface AuthFailure {
  ok: false;
  response: Response;
}

export type AuthResult = AuthSuccess | AuthFailure;

export interface WebsiteRow {
  website_id: string;
  owner_id: string;
  public_slug: string;
  business_name: string;
  website_json: string;
  status: 'published' | 'unpublished';
}

export interface WebsiteAccessSuccess {
  ok: true;
  website: WebsiteRow;
  effectiveRole: PlatformRole;
}

export type WebsiteAccessResult = WebsiteAccessSuccess | AuthFailure;

export function getSupabaseConfig(
  env: CloudflareEnv,
  requestOrHost?: Request | string
): { url: string; anonKey: string } | null {
  const bootstrap = resolveSupabaseBootstrap(env, requestOrHost);
  const rawUrl = bootstrap.url.trim();
  let url = rawUrl.replace(/\/+$/, '');
  try {
    if (rawUrl) url = new URL(rawUrl).origin;
  } catch {
    url = rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/auth\/v1\/?$/i, '').replace(/\/+$/, '');
  }
  const anonKey = bootstrap.anonKey.trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function mapSupabaseRoleToPlatformRole(rawRole: string): PlatformRole {
  const role = (rawRole || 'customer').trim().toLowerCase();
  // A raw Supabase profile string can never grant platform Owner. The only
  // authoritative grant is the singleton D1 row checked in requireUser().
  if (role === 'platform_owner') return 'end_customer';
  if (role === 'admin' || role === 'super_admin') return 'super_admin';
  if (role === 'platform_staff' || role === 'support_staff') return 'platform_staff';
  if (role === 'shop_owner' || role === 'business_owner' || role === 'owner') return 'business_owner';
  if (role === 'business_manager' || role === 'manager') return 'business_manager';
  if (role === 'business_staff' || role === 'staff') return 'business_staff';
  if (role === 'delivery_boy' || role === 'delivery_partner') return 'delivery_partner';
  return 'end_customer';
}

export function getBearerToken(request: Request): string {
  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || '';
}

export function resolveLinkedAuthSubject(
  existing: { id: string; auth_subject: string },
  supaUserId: string
): string {
  if (existing.id === supaUserId || existing.auth_subject === supaUserId) {
    return supaUserId;
  }
  return existing.auth_subject || supaUserId;
}

export function buildAuthSubjectSync(
  existing: { id: string; auth_subject: string },
  supaUserId: string,
  values: { email: string; fullName: string; role: string }
): { sql: string; params: unknown[] } {
  const linkedSubject = resolveLinkedAuthSubject(existing, supaUserId);
  const needsSubjectReconciliation =
    existing.id === supaUserId && existing.auth_subject !== supaUserId;

  if (needsSubjectReconciliation) {
    return {
      sql: `UPDATE vv_users SET auth_subject = ?, updated_at = datetime('now') WHERE id = ? AND auth_subject = ?`,
      params: [supaUserId, existing.id, existing.auth_subject],
    };
  }

  return {
    sql: `UPDATE vv_users SET email = ?, full_name = ?, role = ?, auth_subject = ?, updated_at = datetime('now') WHERE id = ?`,
    params: [values.email, values.fullName, values.role, linkedSubject, existing.id],
  };
}

export async function requireUser(request: Request, env: CloudflareEnv): Promise<AuthResult> {
  const token = getBearerToken(request);
  if (!token) {
    return {
      ok: false,
      response: errorJson('Authentication required. Provide a valid Supabase Bearer token.', 401),
    };
  }

  const supa = getSupabaseConfig(env, request);
  if (!supa) {
    return {
      ok: false,
      response: errorJson(
        'Supabase Auth environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured on Cloudflare Pages.',
        503
      ),
    };
  }

  // 1. Verify Bearer token directly with Supabase Auth GoTrue API
  let supaUser: {
    id?: string;
    email?: string;
    email_confirmed_at?: string | null;
    user_metadata?: { full_name?: string; name?: string; phone?: string };
  };
  try {
    const userRes = await fetch(`${supa.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: supa.anonKey,
      },
    });
    if (!userRes.ok) {
      return {
        ok: false,
        response: errorJson('Invalid or expired session token. Please sign in again.', 401),
      };
    }
    supaUser = (await userRes.json()) as typeof supaUser;
  } catch {
    return {
      ok: false,
      response: errorJson('Unable to verify session with Supabase Auth.', 503),
    };
  }

  if (!supaUser?.id) {
    return {
      ok: false,
      response: errorJson('Authenticated user subject is missing.', 401),
    };
  }

  // 2. Fetch authoritative role from Supabase `profiles` table (preserving live production logic)
  let profileRole = 'customer';
  let fullName = supaUser.user_metadata?.full_name || supaUser.user_metadata?.name || '';
  try {
    const profileRes = await fetch(
      `${supa.url}/rest/v1/profiles?id=eq.${encodeURIComponent(supaUser.id)}&select=id,full_name,role`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: supa.anonKey,
          Accept: 'application/json',
        },
      }
    );
    if (profileRes.ok) {
      const rows = (await profileRes.json()) as Array<{
        id?: string;
        full_name?: string;
        role?: string;
      }>;
      if (Array.isArray(rows) && rows[0]) {
        if (rows[0].role) profileRole = String(rows[0].role).toLowerCase();
        if (rows[0].full_name) fullName = String(rows[0].full_name);
      }
    }
  } catch {
    // Fallback to customer role if profiles table is temporarily unreachable
  }

  const mappedRole = mapSupabaseRoleToPlatformRole(profileRole);
  const vvRole: 'admin' | 'customer' = mappedRole === 'super_admin' ? 'admin' : 'customer';
  const normalizedEmail = (supaUser.email || '').trim().toLowerCase();

  // 3. Resolve the platform Owner from the singleton D1 table. This is the only
  // Owner grant: Supabase profile strings and client input cannot create one.
  let isOwner = false;
  let ownerFullName = '';
  if (env.DB) {
    try {
      const ownerRow = await env.DB.prepare(
        `SELECT singleton_id, user_id, email, full_name, status FROM platform_owner WHERE singleton_id = 1 LIMIT 1`
      ).first<PlatformOwnerRow>();
      isOwner = isAuthorizedPlatformOwnerRow(ownerRow, supaUser.id, normalizedEmail);
      if (isOwner && ownerRow?.full_name) ownerFullName = String(ownerRow.full_name);
    } catch {
      // Missing migration/table means Owner access fails closed. Normal users
      // continue through the unchanged vv_users path below.
    }
  }
  if (isOwner && !fullName && ownerFullName) fullName = ownerFullName;

  // 4. Synchronize with existing D1 `vv_users` table and check suspension status.
  // The Owner never falls back to `'customer'` in `vv_users`: if a matching
  // D1 mirror row already exists for the verified Owner, ensure it stays
  // aligned with `role = 'admin'`, `status = 'active'`, and the Supabase UID.
  let status: 'active' | 'suspended' = 'active';
  let userId = supaUser.id;
  let isPlatformStaff = !isOwner && mappedRole === 'platform_staff';
  let staffPermissions: string[] = [];

  if (env.DB && isOwner) {
    try {
      const existingOwnerMirror = await env.DB.prepare(
        `SELECT id, auth_subject, role, status, full_name FROM vv_users
         WHERE auth_subject = ? OR id = ? OR (? <> '' AND LOWER(email) = LOWER(?))
         ORDER BY CASE WHEN auth_subject = ? THEN 0 WHEN id = ? THEN 1 ELSE 2 END
         LIMIT 1`
      )
        .bind(supaUser.id, supaUser.id, normalizedEmail, normalizedEmail, supaUser.id, supaUser.id)
        .first<{
          id: string;
          auth_subject: string;
          role: string;
          status: string;
          full_name: string;
        }>();

      if (
        existingOwnerMirror &&
        (existingOwnerMirror.role !== 'admin' ||
          existingOwnerMirror.status !== 'active' ||
          existingOwnerMirror.auth_subject !== supaUser.id)
      ) {
        const syncedName = fullName || existingOwnerMirror.full_name || 'Vijay kumar Banavath';
        await env.DB.prepare(
          `UPDATE vv_users
           SET email = ?, full_name = ?, role = 'admin', status = 'active', auth_subject = ?, updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(supaUser.email || '', syncedName, supaUser.id, existingOwnerMirror.id)
          .run();
      }
    } catch {
      // Non-fatal: the singleton platform_owner table remains authoritative for Owner.
    }
  }

  if (env.DB && !isOwner) {
    let existing: {
      id: string;
      auth_subject: string;
      role: string;
      status: string;
      full_name: string;
    } | null = null;

    // The suspension read is security-critical: a transient ledger failure must
    // never downgrade a suspended account to active.
    try {
      existing = await env.DB.prepare(
        `SELECT id, auth_subject, role, status, full_name FROM vv_users
         WHERE auth_subject = ? OR id = ? OR (? <> '' AND LOWER(email) = LOWER(?))
         ORDER BY CASE WHEN auth_subject = ? THEN 0 WHEN id = ? THEN 1 ELSE 2 END
         LIMIT 1`
      )
        .bind(supaUser.id, supaUser.id, normalizedEmail, normalizedEmail, supaUser.id, supaUser.id)
        .first<{
          id: string;
          auth_subject: string;
          role: string;
          status: string;
          full_name: string;
        }>();
    } catch (err) {
      console.error('Failed to read vv_users during authentication:', err);
      return {
        ok: false,
        response: errorJson('Account verification is temporarily unavailable.', 503),
      };
    }

    if (existing) {
      userId = existing.id;
      if (existing.status === 'suspended') {
        status = 'suspended';
      }
      if (existing.full_name && existing.full_name.trim()) {
        fullName = existing.full_name.trim();
      }
      // OTP registration creates the D1 row before Supabase issues a UID. Link
      // that row to the real identity so roles and suspensions cannot diverge.
      const sync = buildAuthSubjectSync(
        existing,
        supaUser.id,
        { email: supaUser.email || '', fullName, role: vvRole }
      );
      try {
        await env.DB.prepare(sync.sql)
          .bind(...sync.params)
          .run();
      } catch (err) {
        // Role sync is non-fatal; the verified Supabase role still applies.
        console.error('Failed to sync vv_users role during authentication:', err);
      }
    } else {
      try {
        await env.DB.prepare(
          `INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status, created_at, updated_at)
           VALUES (?, 'supabase', ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))`
        )
          .bind(supaUser.id, supaUser.id, supaUser.email || '', fullName, vvRole)
          .run();
      } catch (err) {
        console.error('Failed to create vv_users record during authentication:', err);
      }
    }

    // Check additive `platform_staff` table for Vijay Visuals Support/Operations Staff role
    try {
      const staffRow = await env.DB.prepare(
        'SELECT staff_role, permissions_json, is_active FROM platform_staff WHERE user_id = ? AND is_active = 1 LIMIT 1'
      )
        .bind(userId)
        .first<{ staff_role: string; permissions_json: string; is_active: number }>();
      if (staffRow && staffRow.is_active === 1) {
        isPlatformStaff = true;
        try {
          const parsed = JSON.parse(staffRow.permissions_json || '[]');
          if (Array.isArray(parsed)) staffPermissions = parsed.map(String);
        } catch {
          staffPermissions = [];
        }
      }
    } catch {
      // Additive migration 0003 may not be applied yet; continue cleanly
    }
  }

  if (status === 'suspended') {
    return {
      ok: false,
      response: errorJson('Your account has been suspended. Please contact platform support.', 403),
    };
  }

  const finalPlatformRole: PlatformRole = isOwner
    ? 'platform_owner'
    : mappedRole === 'super_admin'
      ? 'super_admin'
      : isPlatformStaff
        ? 'platform_staff'
        : mappedRole;

  return {
    ok: true,
    user: {
      id: userId,
      authSubject: supaUser.id,
      email: supaUser.email || '',
      fullName: fullName || supaUser.email || 'User',
      phone: String(supaUser.user_metadata?.phone || ''),
      supabaseRole: profileRole,
      platformRole: finalPlatformRole,
      isOwner: finalPlatformRole === 'platform_owner',
      isSuperAdmin: !isOwner && finalPlatformRole === 'super_admin',
      isPlatformStaff:
        !isOwner && (finalPlatformRole === 'platform_staff' || finalPlatformRole === 'super_admin'),
      staffPermissions,
      status,
      emailVerified: Boolean(supaUser.email_confirmed_at),
    },
  };
}

export function hasPlatformAdminAccess(user: Pick<AuthenticatedUser, 'isOwner' | 'isSuperAdmin'>): boolean {
  return Boolean(user.isOwner || user.isSuperAdmin);
}

export function hasPlatformStaffAccess(
  user: Pick<AuthenticatedUser, 'isOwner' | 'isSuperAdmin' | 'isPlatformStaff'>
): boolean {
  return Boolean(user.isOwner || user.isSuperAdmin || user.isPlatformStaff);
}

export async function requireAdmin(request: Request, env: CloudflareEnv): Promise<AuthResult> {
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth;
  if (!hasPlatformAdminAccess(auth.user)) {
    return {
      ok: false,
      response: errorJson('Platform Owner or Super Admin privileges are required for this action.', 403),
    };
  }
  return auth;
}

export async function requirePlatformStaff(
  request: Request,
  env: CloudflareEnv
): Promise<AuthResult> {
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth;
  if (!hasPlatformStaffAccess(auth.user)) {
    return {
      ok: false,
      response: errorJson('Vijay Visuals Platform Staff, Super Admin, or Platform Owner access is required.', 403),
    };
  }
  return auth;
}

/**
 * Owner-only guard. Deliberately stricter than requireAdmin: a Super Admin or
 * platform staff member never passes this check, while the verified Platform
 * Owner passes requireOwner, requireAdmin, and requirePlatformStaff.
 */
export async function requireOwner(request: Request, env: CloudflareEnv): Promise<AuthResult> {
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth;
  if (!auth.user.isOwner) {
    return {
      ok: false,
      response: errorJson('Platform Owner privileges are required for this action.', 403),
    };
  }
  return auth;
}

/**
 * Verified-email enforcement. Money-movement and entitlement-changing routes
 * must opt in explicitly. A verified Supabase session is required before any
 * payment or activation state can be created.
 */
export function verifiedEmailGuard(user: AuthenticatedUser): boolean {
  return user.emailVerified === true;
}

export async function requireVerifiedEmail(
  request: Request,
  env: CloudflareEnv
): Promise<AuthResult> {
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth;
  if (!verifiedEmailGuard(auth.user)) {
    return {
      ok: false,
      response: errorJson('A verified email address is required for this action.', 403),
    };
  }
  return auth;
}

/**
 * Enforces strict multi-tenant website isolation across all 7 roles.
 * Never trusts client-supplied owner_id; always resolves ownership and membership from D1.
 */
export async function requireWebsiteAccess(
  env: CloudflareEnv,
  user: AuthenticatedUser,
  websiteId: string,
  allowedTenantRoles: TenantRole[] = ['business_owner', 'business_manager']
): Promise<WebsiteAccessResult> {
  if (!env.DB) {
    return { ok: false, response: errorJson('Database binding is not configured.', 503) };
  }

  const trimmedId = websiteId.trim();
  const isNumeric = /^\d+$/.test(trimmedId);
  let website: WebsiteRow | null = null;
  try {
    if (isNumeric) {
      website = await env.DB.prepare(
        `SELECT website_id, owner_id, public_slug, business_name, website_json, status
         FROM customer_website_publications
         WHERE rowid = ? OR website_id = ? OR public_slug = ? LIMIT 1`
      )
        .bind(Number(trimmedId), trimmedId, trimmedId.toLowerCase())
        .first<WebsiteRow>();
    } else {
      website = await env.DB.prepare(
        `SELECT website_id, owner_id, public_slug, business_name, website_json, status
         FROM customer_website_publications
         WHERE website_id = ? OR public_slug = ? LIMIT 1`
      )
        .bind(trimmedId, trimmedId.toLowerCase())
        .first<WebsiteRow>();
    }
  } catch {
    website = await env.DB.prepare(
      `SELECT website_id, owner_id, public_slug, business_name, website_json, status
       FROM customer_website_publications
       WHERE website_id = ? OR public_slug = ? LIMIT 1`
    )
      .bind(trimmedId, trimmedId.toLowerCase())
      .first<WebsiteRow>();
  }

  if (!website) {
    return { ok: false, response: errorJson('Website not found.', 404) };
  }

  if (user.isOwner) {
    return { ok: true, website, effectiveRole: 'platform_owner' };
  }

  if (user.isSuperAdmin) {
    return { ok: true, website, effectiveRole: 'super_admin' };
  }

  if (website.owner_id === user.id || website.owner_id === user.authSubject) {
    return { ok: true, website, effectiveRole: 'business_owner' };
  }

  // Check additive tenant_memberships for Business Manager, Business Staff, Delivery Partner
  try {
    const membership = await env.DB.prepare(
      `SELECT role, status FROM tenant_memberships
       WHERE website_id = ? AND (user_id = ? OR user_id = ?) AND status = 'active' LIMIT 1`
    )
      .bind(website.website_id, user.id, user.authSubject)
      .first<{ role: TenantRole; status: string }>();

    if (membership && allowedTenantRoles.includes(membership.role)) {
      return { ok: true, website, effectiveRole: membership.role };
    }
  } catch {
    // Table may not be migrated yet
  }

  return {
    ok: false,
    response: errorJson('Forbidden: you do not have permission to access this business website.', 403),
  };
}
