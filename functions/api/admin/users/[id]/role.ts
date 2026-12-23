// ============================================================================
// PATCH /api/admin/users/:id/role — Super Admin user role change
// Ported from server.ts (Express) to Cloudflare Pages + D1 vv_users.
// The id is the stable vv_users.id; numeric rowid is explicit legacy support only.
// ============================================================================

import { requireAdmin } from '../../../_auth';
import {
  UI_ROLE_TO_SUPABASE_PROFILE_ROLE,
  updateSupabaseProfileRole,
} from '../../../auth/_supabaseAdmin';
import {
  PagesContext,
  errorJson,
  jsonResponse,
  parseJsonBody,
  writeAuditLog,
} from '../../../_shared';

const ALLOWED_ROLES = new Set([
  'super_admin',
  'business_owner',
  'staff',
  'delivery_partner',
  'customer',
]);

// vv_users is a mirror. Supabase `profiles.role` stays authoritative and is
// rewritten from it on every authenticated request.
// D1 vv_users.role CHECK constraint permits only 'customer' and 'admin'.
// Privileged UI roles (business_owner, staff, delivery_partner) are stored
// in Supabase profiles and read via platformRole; the D1 mirror collapses
// them to 'customer' to satisfy the CHECK constraint.
const D1_ROLE_BY_UI_ROLE: Record<string, string> = {
  super_admin: 'admin',
  business_owner: 'customer',
  staff: 'customer',
  delivery_partner: 'customer',
  customer: 'customer',
};

interface UserRow {
  d1_rowid?: number;
  id: string;
  auth_subject?: string;
  email: string;
  full_name?: string;
  role: string;
  status?: string;
  created_at?: string;
}

function parseId(raw: string): string | null {
  const id = decodeURIComponent(raw).trim();
  return /^[A-Za-z0-9_-]{3,120}$/.test(id) ? id : null;
}

async function resolveUserById(
  env: PagesContext['env'],
  id: string
): Promise<UserRow | null> {
  try {
    const byId = await env.DB!.prepare(
      `SELECT rowid AS d1_rowid, id, auth_subject, email, full_name, role, status, created_at
       FROM vv_users WHERE id = ? LIMIT 1`
    )
      .bind(id)
      .first<UserRow>();
    if (byId) return byId;
  } catch {
    try {
      const narrow = await env.DB!.prepare(
        'SELECT rowid AS d1_rowid, id, email, full_name, role, status, created_at FROM vv_users WHERE id = ? LIMIT 1'
      )
        .bind(id)
        .first<UserRow>();
      if (narrow) return narrow;
    } catch {
      // Fall through to explicit legacy rowid compatibility.
    }
  }

  // Explicit legacy rowid compatibility only. Never resolve by list index.
  if (/^\d+$/.test(id)) {
    try {
      return await env.DB!.prepare(
        'SELECT rowid AS d1_rowid, id, email, full_name, role, status, created_at FROM vv_users WHERE rowid = ? LIMIT 1'
      )
        .bind(Number(id))
        .first<UserRow>();
    } catch {}
  }
  return null;
}

function mapUser(row: UserRow, role: string): Record<string, unknown> {
  return {
    id: String(row.id || ''),
    uid: String(row.id || ''),
    email: String(row.email || ''),
    name: String(row.full_name || row.email || 'User'),
    phone: '',
    role,
    preferredLang: 'en',
    savedAddressesJson: '[]',
    createdAt: String(row.created_at || ''),
  };
}

export async function onRequestPatch(
  context: PagesContext<{ id: string }>
): Promise<Response> {
  const { request, env, params } = context;
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const id = parseId(params.id || '');
  const body = await parseJsonBody<{ role?: unknown }>(request);
  const role = String(body?.role || '');

  if (id === null || !ALLOWED_ROLES.has(role)) {
    return errorJson('Invalid role.', 400);
  }

  try {
    const existing = await resolveUserById(env, id);
    if (!existing) return errorJson('User not found.', 404);
    if (!existing.id) return errorJson('User not found.', 404);

    try {
      const ownerRow = await env.DB.prepare(
        `SELECT user_id, email FROM platform_owner WHERE singleton_id = 1 LIMIT 1`
      ).first<{ user_id?: string; email?: string }>();
      const ownerUserId = String(ownerRow?.user_id || '').trim();
      const ownerEmail = String(ownerRow?.email || '').trim().toLowerCase();
      const targetEmail = String(existing.email || '').trim().toLowerCase();
      if (
        (ownerUserId && (existing.id === ownerUserId || existing.auth_subject === ownerUserId)) ||
        (ownerEmail && targetEmail === ownerEmail)
      ) {
        return errorJson('The official Platform Owner account role is protected and cannot be modified.', 403);
      }
    } catch {
      // Optional platform_owner table on partial local test schemas
    }

    const authSubject =
      existing.auth_subject ||
      (/^[A-Za-z0-9_-]{3,80}$/.test(String(existing.id)) ? String(existing.id) : '');
    if (!authSubject) {
      return errorJson('This user has no linked identity; role change was not saved.', 409);
    }

    const supabaseRole =
      UI_ROLE_TO_SUPABASE_PROFILE_ROLE[role as keyof typeof UI_ROLE_TO_SUPABASE_PROFILE_ROLE];
    const identityUpdate = await updateSupabaseProfileRole(env, authSubject, supabaseRole);
    if (!identityUpdate.ok) {
      return errorJson(
        `Unable to update the authoritative identity role (${identityUpdate.code}). No role change was saved.`,
        identityUpdate.status
      );
    }

    await env.DB.prepare(
      'UPDATE vv_users SET role = ?, updated_at = datetime(\'now\') WHERE id = ?'
    )
      .bind(D1_ROLE_BY_UI_ROLE[role] || 'customer', existing.id)
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id || auth.user.email,
      actorRole: auth.user.platformRole,
      action: 'USER_ROLE_CHANGED',
      targetType: 'vv_users',
      targetId: String(existing.id),
      details: { email: existing.email, role, supabaseRole, source: 'supabase_profile' },
    });

    return jsonResponse({ user: mapUser(existing, role) });
  } catch {
    return errorJson('Failed to update user role.', 500);
  }
}
