// ============================================================================
// VIJAY VISUALS — STAFF PERMISSION ENFORCEMENT
// Staff accounts are scoped to a single tenant and can only hold the
// permissions explicitly assigned by that tenant's Business Owner.
// Staff from one tenant must never access another tenant.
// Permissions are enforced on every API, not only the dashboard UI.
// ============================================================================

import { AuthenticatedUser, TenantRole } from './_auth';
import { CloudflareEnv, errorJson } from './_shared';
import { PublicationRow } from './_tenantMapper';
import { requireTenantOwnerAccess } from './_tenantAccess';

export type StaffAccessResult =
  | {
      ok: true;
      user: AuthenticatedUser;
      row: PublicationRow;
      effectiveRole: TenantRole | 'platform_owner' | 'super_admin' | 'platform_staff';
      hasPermission: (permission: string) => boolean;
    }
  | {
      ok: false;
      response: Response;
    };

/**
 * Required staff permissions by API operation.
 * Business Owners implicitly have all permissions.
 * Business Managers have a default broad set.
 * Business Staff and Delivery Partners have only explicitly assigned permissions.
 */
export const STAFF_PERMISSIONS: Record<string, string[]> = {
  'product:read': ['product:read', 'product:write', 'product:delete', 'tenant:manage'],
  'product:write': ['product:write', 'product:delete', 'tenant:manage'],
  'product:delete': ['product:delete', 'tenant:manage'],
  'order:read': ['order:read', 'order:write', 'tenant:manage'],
  'order:write': ['order:write', 'tenant:manage'],
  'order:cancel': ['order:write', 'tenant:manage'],
  'customer:read': ['customer:read', 'customer:write', 'tenant:manage'],
  'customer:write': ['customer:write', 'tenant:manage'],
  'domain:read': ['domain:read', 'domain:write', 'tenant:manage'],
  'domain:write': ['domain:write', 'tenant:manage'],
  'analytics:read': ['analytics:read', 'tenant:manage'],
  'tenant:manage': ['tenant:manage'],
  'staff:manage': ['staff:manage', 'tenant:manage'],
  'payment:read': ['payment:read', 'payment:write', 'tenant:manage'],
  'payment:write': ['payment:write', 'tenant:manage'],
  'backup:read': ['backup:read', 'tenant:manage'],
  'backup:write': ['backup:write', 'tenant:manage'],
};

/**
 * Default permissions for Business Manager (broad operational access).
 */
export const BUSINESS_MANAGER_DEFAULT_PERMISSIONS = [
  'product:read', 'product:write', 'product:delete',
  'order:read', 'order:write', 'order:cancel',
  'customer:read', 'customer:write',
  'domain:read', 'domain:write',
  'analytics:read',
  'payment:read', 'payment:write',
  'backup:read',
];

/**
 * Enforces staff-level permissions on a tenant-scoped API operation.
 * - Calls requireTenantOwnerAccess to verify tenant membership
 * - Business Owner: all permissions (implicit)
 * - Business Manager: default broad permissions
 * - Business Staff / Delivery Partner: only explicitly assigned permissions
 * - Staff from another tenant: 403 (handled by requireTenantOwnerAccess)
 */
export async function requireTenantStaffAccess(
  env: CloudflareEnv,
  user: AuthenticatedUser,
  identifier: string,
  requiredPermission: string,
  allowedRoles: ('business_owner' | 'business_manager' | 'business_staff' | 'delivery_partner')[] = [
    'business_owner', 'business_manager', 'business_staff', 'delivery_partner'
  ]
): Promise<StaffAccessResult> {
  const access = await requireTenantOwnerAccess(env, user, identifier, allowedRoles);
  if (!access.ok) return { ok: false, response: access.response };

  const { row, effectiveRole } = access;

  // Business Owner and Platform Owner have all permissions implicitly.
  if (effectiveRole === 'business_owner' || effectiveRole === 'platform_owner') {
    return {
      ok: true,
      user,
      row,
      effectiveRole,
      hasPermission: () => true,
    };
  }

  // Resolve the user's staff permissions for this tenant.
  let userPermissions: string[] = [];

  if (effectiveRole === 'business_manager') {
    // Business Managers get default broad permissions unless explicitly restricted.
    userPermissions = [...BUSINESS_MANAGER_DEFAULT_PERMISSIONS];
  } else {
    // Business Staff / Delivery Partner: use platform_staff permissions if available,
    // otherwise empty (no access until Business Owner assigns permissions).
    userPermissions = (user.staffPermissions || []).filter(Boolean);
  }

  const hasPermission = (permission: string): boolean => {
    if (userPermissions.includes('tenant:manage')) return true;
    if (userPermissions.includes(permission)) return true;
    // Check broader permission groups
    const broader = STAFF_PERMISSIONS[permission] || [];
    return broader.some((p) => userPermissions.includes(p));
  };

  if (!hasPermission(requiredPermission)) {
    return {
      ok: false,
      response: errorJson(
        `Insufficient staff permission: ${requiredPermission} is required for this operation.`,
        403
      ),
    };
  }

  return {
    ok: true,
    user,
    row,
    effectiveRole,
    hasPermission,
  };
}
