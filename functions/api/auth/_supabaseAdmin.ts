// ============================================================================
// SERVER-ONLY SUPABASE ADMIN PROVISIONING
// This module must never be imported from browser/client code. The service
// role/secret key is read only from Cloudflare Pages secrets and is never
// returned in API responses, logs, or error details.
// ============================================================================

import { createClient } from '@supabase/supabase-js';
import { CloudflareEnv } from '../_shared';
import { resolveSupabaseBootstrap } from '../_previewSupabase';

export type AdminKeyFormat = 'jwt' | 'secret_text' | 'opaque';

export interface SupabaseAdminConfig {
  url: string;
  key: string;
  keyFormat: AdminKeyFormat;
}

export interface ProvisionCustomerInput {
  email: string;
  password: string;
  fullName: string;
  phone: string;
}

export type ProvisionCustomerResult =
  | { ok: true; userId: string; created: boolean }
  | { ok: false; code: string; status: number };

export interface AdminUserRef {
  id?: string;
  email?: string;
  new_email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
  identities?: Array<{
    email?: string;
    identity_data?: Record<string, unknown>;
  }>;
}

export interface AdminError {
  message?: string;
  status?: number;
}

interface AdminClientLike {
  auth: {
    admin: {
      createUser: (attributes: Record<string, unknown>) => Promise<{
        data: { user?: AdminUserRef } | null;
        error: AdminError | null;
      }>;
      updateUserById: (
        id: string,
        attributes: Record<string, unknown>
      ) => Promise<{
        data: { user?: AdminUserRef } | null;
        error: AdminError | null;
      }>;
      listUsers: (params?: { page?: number; perPage?: number }) => Promise<{
        data: { users?: AdminUserRef[] };
        error: AdminError | null;
      }>;
      inviteUserByEmail?: (
        email: string,
        options?: { redirectTo?: string; data?: Record<string, unknown> }
      ) => Promise<{
        data: { user?: AdminUserRef } | null;
        error: AdminError | null;
      }>;
    };
  };
}

interface AdminDeps {
  client?: AdminClientLike;
  /**
   * Test-only injection for authoritative `profiles.role` values. Production
   * always reads them with the service-role key over Supabase REST.
   */
  profileRoles?: Map<string, string>;
  requestOrHost?: Request | string;
}

export function getSupabaseAdminConfig(
  env: CloudflareEnv,
  requestOrHost?: Request | string
): SupabaseAdminConfig | null {
  const rawUrl = resolveSupabaseBootstrap(env, requestOrHost).url.trim();
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!rawUrl || !key || key.length < 20) return null;
  if (/your[-_]?(service|secret|role)[-_]?key/i.test(key)) return null;
  let url = rawUrl.replace(/\/+$/, '');
  try {
    url = new URL(url).origin;
  } catch {
    url = rawUrl.replace(/\/(auth|rest)\/v1\/?$/i, '').replace(/\/+$/, '');
  }
  const keyFormat = getSupabaseAdminKeyFormat(key);
  if (!keyFormat) return null;
  return { url, key, keyFormat };
}

export function getSupabaseAdminKeyFormat(key: string): AdminKeyFormat | null {
  const clean = String(key || '').trim();
  if (clean.length < 20) return null;
  if (clean.startsWith('sb_secret_')) return 'secret_text';
  return clean.split('.').length === 3 ? 'jwt' : 'opaque';
}

export function createSupabaseAdminClient(config: SupabaseAdminConfig): AdminClientLike {
  const client = createClient(config.url, config.key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: globalThis.fetch },
  });
  return client as unknown as AdminClientLike;
}

function providerFailure(error: AdminError | null): ProvisionCustomerResult {
  const status = Number(error?.status || 0);
  const message = String(error?.message || '').toLowerCase();
  if (status === 429 || message.includes('rate limit') || message.includes('over_email_send')) {
    return { ok: false, code: 'SUPABASE_RATE_LIMITED', status: 429 };
  }
  if (message.includes('email') && (message.includes('invalid') || message.includes('address'))) {
    return { ok: false, code: 'EMAIL_ADDRESS_INVALID', status: 400 };
  }
  if (message.includes('password')) {
    return { ok: false, code: 'PASSWORD_REJECTED', status: 400 };
  }
  return { ok: false, code: 'PROVISIONING_FAILED', status: 502 };
}

function isDuplicateEmailError(error: AdminError | null): boolean {
  const message = String(error?.message || '').toLowerCase();
  return (
    message.includes('already registered') ||
    message.includes('already been registered') ||
    message.includes('already exists') ||
    message.includes('email_exists') ||
    message.includes('duplicate key') ||
    Number(error?.status || 0) === 409
  );
}

interface ExistingIdentityLookup {
  users: AdminUserRef[];
  error: AdminError | null;
  truncated: boolean;
}

interface ProfileRoleLookup {
  ok: true;
  roles: Map<string, string>;
}

function accountExistsConflict(): ProvisionCustomerResult {
  return { ok: false, code: 'ACCOUNT_ALREADY_EXISTS', status: 409 };
}

function normalizedEmail(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

/**
 * Auth Admin listUsers has no documented email filter in the pinned SDK. The
 * bounded scan matches current email, pending new_email, and identity emails;
 * a truncated scan fails closed instead of silently creating a second identity.
 */
async function findExistingIdentity(
  client: AdminClientLike,
  email: string
): Promise<ExistingIdentityLookup> {
  const matches: AdminUserRef[] = [];
  const seen = new Set<string>();

  for (let page = 1; page <= 5; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return { users: [], error, truncated: false };
    const users = Array.isArray(data?.users) ? data.users : [];
    users.forEach((user, index) => {
      const candidateEmails = [
        user.email,
        user.new_email,
        ...(Array.isArray(user.identities) ? user.identities.map((identity) => identity.email) : []),
      ];
      if (!candidateEmails.some((candidate) => normalizedEmail(candidate) === email)) return;
      const key = String(user.id || candidateEmails.find(Boolean) || `${page}:${index}`);
      if (seen.has(key)) return;
      seen.add(key);
      matches.push(user);
    });
    if (users.length < 1000) {
      return { users: matches, error: null, truncated: false };
    }
  }

  return { users: matches, error: null, truncated: true };
}

async function fetchProfileRoles(
  config: SupabaseAdminConfig,
  userIds: string[]
): Promise<ProfileRoleLookup | ProvisionCustomerResult> {
  const roles = new Map<string, string>();
  const unavailable = (): ProvisionCustomerResult => ({
    ok: false,
    code: 'IDENTITY_VERIFICATION_UNAVAILABLE',
    status: 503,
  });

  for (const id of userIds) {
    let response: Response;
    try {
      response = await fetch(
        `${config.url}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=id,role`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${config.key}`,
            apikey: config.key,
            Accept: 'application/json',
          },
        }
      );
    } catch {
      return unavailable();
    }
    if (!response.ok) return unavailable();
    const rows = await response.json().catch(() => null);
    if (!Array.isArray(rows) || rows.length > 1) return unavailable();
    const role = rows[0]?.role;
    if (role) roles.set(id, String(role).trim().toLowerCase());
  }
  return { ok: true, roles };
}

/**
 * Registration OTP must never overwrite a confirmed account, an account with
 * a pending email change to this address, or any identity whose role is
 * privileged in metadata, provider identities, or the authoritative profile
 * table. Ambiguous duplicate lookups fail closed. Only a single unconfirmed
 * customer-role registration may be completed idempotently.
 */
async function registrationIdentityConflict(
  users: AdminUserRef[],
  config: SupabaseAdminConfig,
  deps: AdminDeps
): Promise<ProvisionCustomerResult | null> {
  if (users.length === 0) return null;

  const distinct = new Map<string, AdminUserRef>();
  for (const user of users) {
    const id = String(user.id || '');
    if (!id || distinct.has(id)) continue;
    distinct.set(id, user);
  }
  if (distinct.size !== 1) return accountExistsConflict();

  const user = distinct.values().next().value as AdminUserRef;
  if (!user.id) return { ok: false, code: 'PROVISIONING_FAILED', status: 502 };
  if (user.email_confirmed_at || user.confirmed_at) return accountExistsConflict();
  // Any pending email change means this identity belongs to another flow.
  if (user.new_email) return accountExistsConflict();

  const roleSources: unknown[] = [
    user.user_metadata?.role,
    user.app_metadata?.role,
    ...(Array.isArray(user.identities)
      ? user.identities.map((identity) => identity.identity_data?.role)
      : []),
  ];
  const roles = roleSources
    .map((role) => String(role || '').trim().toLowerCase())
    .filter(Boolean);
  if (roles.some((role) => role !== 'customer')) return accountExistsConflict();

  const profileRoles: ProfileRoleLookup | ProvisionCustomerResult = deps.profileRoles
    ? { ok: true, roles: deps.profileRoles }
    : await fetchProfileRoles(config, [String(user.id)]);
  if (!('roles' in profileRoles)) return profileRoles;
  const profileRole = profileRoles.roles.get(String(user.id));
  if (profileRole && profileRole !== 'customer') return accountExistsConflict();
  return null;
}

async function updateExistingCustomer(
  client: AdminClientLike,
  id: string,
  attributes: Record<string, unknown>
): Promise<ProvisionCustomerResult> {
  const { data, error } = await client.auth.admin.updateUserById(id, attributes);
  if (error || !data?.user?.id || String(data.user.id) !== id) {
    if (error) return providerFailure(error);
    return { ok: false, code: 'IDENTITY_CONFLICT', status: 409 };
  }
  return { ok: true, userId: id, created: false };
}

/**
 * Creates or completes a Supabase identity after first-party OTP validation.
 * `email_confirm: true` prevents a second confirmation email. Only an
 * unconfirmed customer-role registration may be completed idempotently:
 * confirmed accounts and privileged identities are never modified.
 */
export async function provisionVerifiedCustomer(
  env: CloudflareEnv,
  input: ProvisionCustomerInput,
  deps: AdminDeps = {}
): Promise<ProvisionCustomerResult> {
  const config = getSupabaseAdminConfig(env, deps.requestOrHost);
  if (!config) {
    return { ok: false, code: 'ADMIN_CREDENTIAL_MISSING', status: 503 };
  }

  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  const fullName = String(input.fullName || '').trim().slice(0, 100);
  const phone = String(input.phone || '').trim().slice(0, 20);
  if (!email.includes('@') || email.length > 254) {
    return { ok: false, code: 'EMAIL_ADDRESS_INVALID', status: 400 };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false, code: 'PASSWORD_REJECTED', status: 400 };
  }

  const client = deps.client || createSupabaseAdminClient(config);
  const existing = await findExistingIdentity(client, email);
  if (existing.error) {
    return providerFailure(existing.error);
  }
  if (existing.truncated) {
    return { ok: false, code: 'IDENTITY_VERIFICATION_UNAVAILABLE', status: 503 };
  }
  const existingConflict = await registrationIdentityConflict(existing.users, config, deps);
  if (existingConflict) {
    return existingConflict;
  }

  const metadata = { full_name: fullName, phone, role: 'customer', email_verified: true };
  const attributes = {
    email,
    password,
    email_confirm: true,
    user_metadata: metadata,
  };

  const existingUser = existing.users[0];
  if (existingUser?.id) {
    return updateExistingCustomer(client, String(existingUser.id), attributes);
  }

  const { data, error } = await client.auth.admin.createUser(attributes);
  if (error) {
    if (isDuplicateEmailError(error)) {
      const retry = await findExistingIdentity(client, email);
      if (retry.error) {
        return providerFailure(retry.error);
      }
      if (retry.truncated) {
        return { ok: false, code: 'IDENTITY_VERIFICATION_UNAVAILABLE', status: 503 };
      }
      const retryConflict = await registrationIdentityConflict(retry.users, config, deps);
      if (retryConflict) {
        return retryConflict;
      }
      const retryUser = retry.users[0];
      if (retryUser?.id) {
        return updateExistingCustomer(client, String(retryUser.id), attributes);
      }
    }
    return providerFailure(error);
  }
  if (!data?.user?.id) {
    return { ok: false, code: 'PROVISIONING_FAILED', status: 502 };
  }
  return { ok: true, userId: String(data.user.id), created: true };
}

export interface InviteShopCustomerInput {
  email: string;
  fullName: string;
  phone?: string;
  redirectTo?: string;
  customerConsentAt: string;
  whatsappConsent?: boolean;
}

/**
 * Provisions an unverified customer account via Supabase invite email so the
 * customer proves email ownership and sets their own password. Never sets
 * email_confirm: true and never accepts or stores a plaintext password.
 */
export async function provisionInvitedShopCustomer(
  env: CloudflareEnv,
  input: InviteShopCustomerInput,
  deps: AdminDeps = {}
): Promise<ProvisionCustomerResult> {
  const config = getSupabaseAdminConfig(env, deps.requestOrHost);
  if (!config) {
    return { ok: false, code: 'ADMIN_CREDENTIAL_MISSING', status: 503 };
  }

  const email = String(input.email || '').trim().toLowerCase();
  const fullName = String(input.fullName || '').trim().slice(0, 100);
  const phone = String(input.phone || '').trim().slice(0, 20);
  if (!email.includes('@') || email.length > 254) {
    return { ok: false, code: 'EMAIL_ADDRESS_INVALID', status: 400 };
  }
  if (!input.customerConsentAt) {
    return { ok: false, code: 'CUSTOMER_CONSENT_REQUIRED', status: 400 };
  }

  const client = deps.client || createSupabaseAdminClient(config);
  const existing = await findExistingIdentity(client, email);
  if (existing.error) return providerFailure(existing.error);
  if (existing.truncated) {
    return { ok: false, code: 'IDENTITY_VERIFICATION_UNAVAILABLE', status: 503 };
  }
  if (existing.users.length > 0) {
    return accountExistsConflict();
  }

  if (typeof client.auth.admin.inviteUserByEmail !== 'function') {
    return { ok: false, code: 'INVITE_UNSUPPORTED', status: 503 };
  }

  const { data, error } = await client.auth.admin.inviteUserByEmail(email, {
    ...(input.redirectTo ? { redirectTo: input.redirectTo } : {}),
    data: {
      full_name: fullName,
      ...(phone ? { phone } : {}),
      role: 'customer',
      email_verified: false,
      invited_by_owner: true,
      customer_consent_at: input.customerConsentAt,
      whatsapp_consent: Boolean(input.whatsappConsent),
    },
  });

  if (error) {
    if (isDuplicateEmailError(error)) return accountExistsConflict();
    return providerFailure(error);
  }
  if (!data?.user?.id) {
    return { ok: false, code: 'PROVISIONING_FAILED', status: 502 };
  }
  return { ok: true, userId: String(data.user.id), created: true };
}

/**
 * Returns only boolean email-confirmation state keyed by provider user id and
 * normalized email. No raw provider profile, token, or secret is returned.
 */
export async function listSupabaseEmailVerification(
  env: CloudflareEnv,
  deps: AdminDeps = {}
): Promise<{ available: boolean; byId: Map<string, boolean>; byEmail: Map<string, boolean> }> {
  const byId = new Map<string, boolean>();
  const byEmail = new Map<string, boolean>();
  const config = getSupabaseAdminConfig(env, deps.requestOrHost);
  if (!config) return { available: false, byId, byEmail };

  try {
    const client = deps.client || createSupabaseAdminClient(config);
    for (let page = 1; page <= 5; page++) {
      const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return { available: false, byId, byEmail };
      const users = Array.isArray(data?.users) ? data.users : [];
      for (const user of users) {
        const verified = Boolean(user.email_confirmed_at);
        if (user.id) byId.set(String(user.id), verified);
        if (user.email) byEmail.set(String(user.email).trim().toLowerCase(), verified);
      }
      if (users.length < 1000) break;
    }
    return { available: true, byId, byEmail };
  } catch {
    return { available: false, byId, byEmail };
  }
}

/**
 * Safe boolean-only capability probe for the configured admin credential.
 * Never returns the key, user data, or raw provider error text.
 */
export async function probeSupabaseAdminClient(
  env: CloudflareEnv,
  deps: AdminDeps = {}
): Promise<{ ok: boolean; keyFormat: AdminKeyFormat | null; code?: string }> {
  const config = getSupabaseAdminConfig(env, deps.requestOrHost);
  if (!config) return { ok: false, keyFormat: null, code: 'ADMIN_CREDENTIAL_MISSING' };
  try {
    const client = deps.client || createSupabaseAdminClient(config);
    const { error } = await client.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (error) return { ok: false, keyFormat: config.keyFormat, code: 'ADMIN_CLIENT_REJECTED' };
    return { ok: true, keyFormat: config.keyFormat };
  } catch {
    return { ok: false, keyFormat: config.keyFormat, code: 'ADMIN_CLIENT_REJECTED' };
  }
}

/**
 * UI role labels are translated to the exact Supabase `profiles.role` values
 * understood by requireUser(). A raw client string is never written directly.
 */
export const UI_ROLE_TO_SUPABASE_PROFILE_ROLE = {
  super_admin: 'super_admin',
  business_owner: 'shop_owner',
  staff: 'business_staff',
  delivery_partner: 'delivery_partner',
  customer: 'customer',
} as const;

export type SupabaseProfileRoleUpdateResult =
  | { ok: true }
  | { ok: false; code: string; status: number };

/**
 * Updates the authoritative Supabase profile role via the service-role key.
 * D1 is only a mirror; callers must not report success unless this succeeds.
 * No key, profile payload, or provider error text is returned to the client.
 */
export async function updateSupabaseProfileRole(
  env: CloudflareEnv,
  authSubject: string,
  supabaseRole: string
): Promise<SupabaseProfileRoleUpdateResult> {
  const config = getSupabaseAdminConfig(env);
  if (!config) return { ok: false, code: 'ADMIN_CREDENTIAL_MISSING', status: 503 };

  const subject = String(authSubject || '').trim();
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(subject)) {
    return { ok: false, code: 'INVALID_USER_SUBJECT', status: 400 };
  }
  const allowedRoles = new Set<string>(Object.values(UI_ROLE_TO_SUPABASE_PROFILE_ROLE));
  if (!allowedRoles.has(supabaseRole)) {
    return { ok: false, code: 'INVALID_ROLE', status: 400 };
  }

  try {
    const response = await fetch(
      `${config.url}/rest/v1/profiles?id=eq.${encodeURIComponent(subject)}&select=id,role`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${config.key}`,
          apikey: config.key,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({ role: supabaseRole }),
      }
    );

    if (!response.ok) {
      const status = response.status;
      const code =
        status === 401 || status === 403
          ? 'PROFILE_UPDATE_FORBIDDEN'
          : status === 404
            ? 'PROFILE_NOT_FOUND'
            : 'PROFILE_UPDATE_FAILED';
      return { ok: false, code, status };
    }

    const rows = await response.json().catch(() => []);
    if (!Array.isArray(rows) || rows.length === 0) {
      return { ok: false, code: 'PROFILE_NOT_FOUND', status: 404 };
    }
    return { ok: true };
  } catch {
    return { ok: false, code: 'PROFILE_UPDATE_FAILED', status: 502 };
  }
}
