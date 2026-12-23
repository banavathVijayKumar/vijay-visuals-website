// ============================================================================
// P0-1 customer registration offline regression suite.
// Uses synthetic credentials and injected fake admin clients only. No real
// Supabase user, email, payment, or Production resource is touched.
// ============================================================================

import { readFileSync } from 'node:fs';
import {
  getSupabaseAdminConfig,
  probeSupabaseAdminClient,
  provisionVerifiedCustomer,
} from '../functions/api/auth/_supabaseAdmin';
import { onRequestGet } from '../functions/api/auth/config';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean): void {
  if (condition) {
    passed++;
    console.log(`PASS ${name}`);
  } else {
    failed++;
    console.error(`FAIL ${name}`);
  }
}

// Clearly synthetic. It resembles the supported secret-key prefix only so the
// format detector can be exercised; it is not a credential and is never sent.
const SYNTHETIC_KEY = `sb_secret_${'x'.repeat(60)}`;
const env = {
  VITE_SUPABASE_URL: 'https://synthetic-preview.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'synthetic-anon-key-for-offline-tests',
  SUPABASE_SERVICE_ROLE_KEY: SYNTHETIC_KEY,
  // Server-side callers without an inbound Request still have the platform
  // branch; Production branch + non-Preview URL is Production context.
  CF_PAGES_BRANCH: 'release/vijay-visuals-37-template-20261205',
  APP_BASE_URL: 'https://vijay-visuals-site.pages.dev',
} as any;

const input = {
  email: 'preview.test@example.invalid',
  password: 'SyntheticPass123!',
  fullName: 'Preview Test Customer',
  phone: '+910000000000',
};

interface FakeClientOptions {
  users?: Array<{
    id?: string;
    email?: string;
    email_confirmed_at?: string | null;
    confirmed_at?: string | null;
    new_email?: string | null;
    identities?: Array<{ email?: string; identity_data?: Record<string, unknown> }>;
    user_metadata?: Record<string, unknown>;
    app_metadata?: Record<string, unknown>;
  }>;
  listError?: { message?: string; status?: number } | null;
  createUser?: (attributes: Record<string, unknown>) => Promise<any>;
  updateUser?: (id: string, attributes: Record<string, unknown>) => Promise<any>;
}

function makeFakeClient(options: FakeClientOptions = {}) {
  const calls = {
    listUsers: 0,
    createUser: 0,
    updateUserById: [] as Array<{ id: string; attributes: Record<string, unknown> }>,
  };
  const client = {
    auth: {
      admin: {
        async listUsers() {
          calls.listUsers++;
          if (options.listError) return { data: { users: [] }, error: options.listError };
          return { data: { users: options.users || [] }, error: null };
        },
        async createUser(attributes: Record<string, unknown>) {
          calls.createUser++;
          if (options.createUser) return options.createUser(attributes);
          return { data: { user: { id: 'new-synthetic-uid' } }, error: null };
        },
        async updateUserById(id: string, attributes: Record<string, unknown>) {
          calls.updateUserById.push({ id, attributes });
          if (options.updateUser) return options.updateUser(id, attributes);
          return { data: { user: { id } }, error: null };
        },
      },
    },
  } as any;
  return { client, calls };
}

const config = getSupabaseAdminConfig(env);
check('P0-1 server admin config is detected from Preview secret name', Boolean(config));
check('P0-1 configured secret-key format is recognized', config?.keyFormat === 'secret_text');

const success = makeFakeClient();
const successResult = await provisionVerifiedCustomer(env, input, { client: success.client, profileRoles: new Map() });
check(
  'P0-1 successful registration creates a confirmed Supabase identity',
  successResult.ok && successResult.created && successResult.userId === 'new-synthetic-uid'
);
check(
  'P0-1 successful registration sends no browser signUp confirmation email',
  success.calls.createUser === 1 && success.calls.updateUserById.length === 0
);

const duplicate = makeFakeClient({
  users: [{ id: 'existing-synthetic-uid', email: input.email.toUpperCase() }],
});
const duplicateResult = await provisionVerifiedCustomer(env, input, { client: duplicate.client, profileRoles: new Map() });
check(
  'P0-1 duplicate email is completed idempotently',
  duplicateResult.ok && !duplicateResult.created && duplicateResult.userId === 'existing-synthetic-uid'
);
check(
  'P0-1 duplicate email updates password and confirmed metadata',
  duplicate.calls.createUser === 0 &&
    duplicate.calls.updateUserById.length === 1 &&
    duplicate.calls.updateUserById[0].attributes.email_confirm === true &&
    duplicate.calls.updateUserById[0].attributes.password === input.password
);

const confirmedDuplicate = makeFakeClient({
  users: [
    {
      id: 'confirmed-existing-uid',
      email: input.email,
      email_confirmed_at: '2026-01-01T00:00:00Z',
    },
  ],
});
const confirmedResult = await provisionVerifiedCustomer(env, input, {
  client: confirmedDuplicate.client,
  profileRoles: new Map(),
});
check(
  'P0-1 confirmed existing account is never overwritten by registration OTP',
  !confirmedResult.ok &&
    confirmedResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    confirmedResult.status === 409 &&
    confirmedDuplicate.calls.createUser === 0 &&
    confirmedDuplicate.calls.updateUserById.length === 0
);

const privilegedDuplicate = makeFakeClient({
  users: [
    {
      id: 'privileged-existing-uid',
      email: input.email,
      user_metadata: { role: 'shop_owner' },
    },
  ],
});
const privilegedResult = await provisionVerifiedCustomer(env, input, {
  client: privilegedDuplicate.client,
  profileRoles: new Map(),
});
check(
  'P0-1 privileged existing identity is never downgraded by registration OTP',
  !privilegedResult.ok &&
    privilegedResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    privilegedResult.status === 409 &&
    privilegedDuplicate.calls.createUser === 0 &&
    privilegedDuplicate.calls.updateUserById.length === 0
);

const mixedRoleSources = makeFakeClient({
  users: [
    {
      id: 'mixed-role-uid',
      email: input.email,
      user_metadata: { role: 'customer' },
      app_metadata: { role: 'super_admin' },
    },
  ],
});
const mixedRoleResult = await provisionVerifiedCustomer(env, input, {
  client: mixedRoleSources.client,
  profileRoles: new Map(),
});
check(
  'P0-1 conflicting role sources never allow a privileged identity overwrite',
  !mixedRoleResult.ok &&
    mixedRoleResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    mixedRoleSources.calls.createUser === 0 &&
    mixedRoleSources.calls.updateUserById.length === 0
);

const appMetadataPrivileged = makeFakeClient({
  users: [{ id: 'app-role-uid', email: input.email, app_metadata: { role: 'shop_owner' } }],
});
const appMetadataResult = await provisionVerifiedCustomer(env, input, {
  client: appMetadataPrivileged.client,
  profileRoles: new Map(),
});
check(
  'P0-1 privileged app_metadata role is rejected when user_metadata says customer',
  !appMetadataResult.ok &&
    appMetadataResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    appMetadataPrivileged.calls.updateUserById.length === 0
);

const profilePrivileged = makeFakeClient({
  users: [{ id: 'profile-role-uid', email: input.email, user_metadata: { role: 'customer' } }],
});
const profileResult = await provisionVerifiedCustomer(env, input, {
  client: profilePrivileged.client,
  profileRoles: new Map([['profile-role-uid', 'super_admin']]),
});
check(
  'P0-1 authoritative privileged profiles.role is never downgraded by registration OTP',
  !profileResult.ok &&
    profileResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    profilePrivileged.calls.updateUserById.length === 0
);

const confirmedAtOnly = makeFakeClient({
  users: [{ id: 'phone-confirmed-uid', email: input.email, confirmed_at: '2026-02-01T00:00:00Z' }],
});
const confirmedAtResult = await provisionVerifiedCustomer(env, input, {
  client: confirmedAtOnly.client,
  profileRoles: new Map(),
});
check(
  'P0-1 confirmed_at identity is rejected even without email_confirmed_at',
  !confirmedAtResult.ok &&
    confirmedAtResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    confirmedAtOnly.calls.updateUserById.length === 0
);

const pendingEmail = makeFakeClient({
  users: [{ id: 'pending-email-uid', email: 'different@example.invalid', new_email: input.email }],
});
const pendingEmailResult = await provisionVerifiedCustomer(env, input, {
  client: pendingEmail.client,
  profileRoles: new Map(),
});
check(
  'P0-1 pending email change is rejected instead of attaching a new identity',
  !pendingEmailResult.ok &&
    pendingEmailResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    pendingEmail.calls.createUser === 0 &&
    pendingEmail.calls.updateUserById.length === 0
);

const pendingEmailAway = makeFakeClient({
  users: [{ id: 'pending-away-uid', email: input.email, new_email: 'moved@example.invalid' }],
});
const pendingEmailAwayResult = await provisionVerifiedCustomer(env, input, {
  client: pendingEmailAway.client,
  profileRoles: new Map(),
});
check(
  'P0-1 pending email change away from the registering address is rejected',
  !pendingEmailAwayResult.ok &&
    pendingEmailAwayResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    pendingEmailAway.calls.updateUserById.length === 0
);

const ambiguous = makeFakeClient({
  users: [
    { id: 'ambiguous-uid-1', email: input.email },
    { id: 'ambiguous-uid-2', email: input.email.toUpperCase() },
  ],
});
const ambiguousResult = await provisionVerifiedCustomer(env, input, {
  client: ambiguous.client,
  profileRoles: new Map(),
});
check(
  'P0-1 ambiguous duplicate identity lookup fails closed',
  !ambiguousResult.ok &&
    ambiguousResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    ambiguous.calls.createUser === 0 &&
    ambiguous.calls.updateUserById.length === 0
);

const wrongUpdateIdentity = makeFakeClient({
  users: [{ id: 'expected-uid', email: input.email }],
  updateUser: async () => ({ data: { user: { id: 'unexpected-uid' } }, error: null }),
});
const wrongUpdateResult = await provisionVerifiedCustomer(env, input, {
  client: wrongUpdateIdentity.client,
  profileRoles: new Map(),
});
check(
  'P0-1 provider update returning a different user id fails closed',
  !wrongUpdateResult.ok &&
    wrongUpdateResult.code === 'IDENTITY_CONFLICT' &&
    wrongUpdateIdentity.calls.updateUserById.length === 1
);

const confirmedRetry = makeFakeClient({
  createUser: async () => ({
    data: { user: null },
    error: { message: 'A user with this email address has already been registered', status: 422 },
  }),
});
let confirmedListCall = 0;
confirmedRetry.client.auth.admin.listUsers = async () => {
  confirmedListCall++;
  if (confirmedListCall === 1) return { data: { users: [] }, error: null };
  return {
    data: { users: [{ id: 'race-confirmed-uid', email: input.email, email_confirmed_at: '2026-03-01T00:00:00Z' }] },
    error: null,
  };
};
const confirmedRetryResult = await provisionVerifiedCustomer(env, input, {
  client: confirmedRetry.client,
  profileRoles: new Map(),
});
check(
  'P0-1 duplicate-create retry rechecks confirmed identity before updating',
  !confirmedRetryResult.ok &&
    confirmedRetryResult.code === 'ACCOUNT_ALREADY_EXISTS' &&
    confirmedRetry.calls.updateUserById.length === 0
);

const raceDuplicate = makeFakeClient({
  createUser: async () => ({
    data: { user: null },
    error: { message: 'A user with this email address has already been registered', status: 422 },
  }),
});
let raceListCall = 0;
raceDuplicate.client.auth.admin.listUsers = async () => {
  raceListCall++;
  if (raceListCall === 1) return { data: { users: [] }, error: null };
  return { data: { users: [{ id: 'race-existing-uid', email: input.email }] }, error: null };
};
const raceResult = await provisionVerifiedCustomer(env, input, { client: raceDuplicate.client, profileRoles: new Map() });
check(
  'P0-1 create/update race resolves to the existing identity',
  raceResult.ok && !raceResult.created && raceResult.userId === 'race-existing-uid'
);

const retryLookupFailure = makeFakeClient({
  createUser: async () => ({
    data: { user: null },
    error: { message: 'A user with this email address has already been registered', status: 422 },
  }),
});
let retryListCall = 0;
retryLookupFailure.client.auth.admin.listUsers = async () => {
  retryListCall++;
  if (retryListCall === 1) return { data: { users: [] }, error: null };
  return { data: { users: [] }, error: { message: 'admin service unavailable', status: 500 } };
};
const retryLookupResult = await provisionVerifiedCustomer(env, input, {
  client: retryLookupFailure.client,
  profileRoles: new Map(),
});
check(
  'P0-1 failed duplicate-create recheck fails closed without updating any identity',
  !retryLookupResult.ok &&
    retryLookupResult.code === 'PROVISIONING_FAILED' &&
    retryLookupFailure.calls.updateUserById.length === 0
);

const emailFailure = makeFakeClient({
  createUser: async () => ({
    data: { user: null },
    error: { message: 'email rate limit exceeded', status: 429 },
  }),
});
const emailFailureResult = await provisionVerifiedCustomer(env, input, {
  client: emailFailure.client,
  profileRoles: new Map(),
});
check(
  'P0-1 Supabase email failure is surfaced as a safe retryable code',
  !emailFailureResult.ok &&
    emailFailureResult.code === 'SUPABASE_RATE_LIMITED' &&
    emailFailureResult.status === 429
);

const provisioningFailure = makeFakeClient({
  createUser: async () => ({
    data: { user: null },
    error: { message: 'upstream provisioning failed', status: 500 },
  }),
});
const provisioningFailureResult = await provisionVerifiedCustomer(env, input, {
  client: provisioningFailure.client,
  profileRoles: new Map(),
});
check(
  'P0-1 generic provisioning failure is fail-closed',
  !provisioningFailureResult.ok &&
    provisioningFailureResult.code === 'PROVISIONING_FAILED' &&
    provisioningFailureResult.status === 502
);

const missingCredentialResult = await provisionVerifiedCustomer({}, input, {
  client: makeFakeClient().client,
  profileRoles: new Map(),
});
check(
  'P0-1 missing admin credential never attempts provisioning',
  !missingCredentialResult.ok &&
    missingCredentialResult.code === 'ADMIN_CREDENTIAL_MISSING' &&
    missingCredentialResult.status === 503
);

const accepted = makeFakeClient();
const acceptedProbe = await probeSupabaseAdminClient(env, { client: accepted.client });
check(
  'P0-1 existing Supabase Admin client accepts the recognized key format',
  acceptedProbe.ok && acceptedProbe.keyFormat === 'secret_text'
);

const rejected = makeFakeClient({ listError: { message: 'invalid key', status: 401 } });
const rejectedProbe = await probeSupabaseAdminClient(env, { client: rejected.client });
check(
  'P0-1 rejected admin client is reported without leaking provider text',
  !rejectedProbe.ok &&
    rejectedProbe.code === 'ADMIN_CLIENT_REJECTED' &&
    !JSON.stringify(rejectedProbe).includes('invalid key')
);

const configResponse = await onRequestGet({
  request: new Request('https://preview.example.test/api/auth/config'),
  env,
} as any);
const configBody = await configResponse.text();
let configPayload: Record<string, unknown> = {};
try {
  configPayload = JSON.parse(configBody);
} catch {}
check(
  'P0-1 browser config is public-only (no admin diagnostics/service-role leak)',
  !('hasServerAdminCredential' in configPayload) &&
    !('serverAdminKeyFormat' in configPayload) &&
    !('serverAdminProjectMatches' in configPayload) &&
    configPayload.configured === true &&
    configPayload.mode === 'production' &&
    typeof configPayload.supabaseUrl === 'string' &&
    typeof configPayload.supabaseAnonKey === 'string' &&
    !configBody.includes(SYNTHETIC_KEY) &&
    !configBody.includes('SUPABASE_SERVICE_ROLE_KEY')
);

const authModal = readFileSync('src/components/auth/AuthModal.tsx', 'utf8');
const verifySource = readFileSync('functions/api/auth/otp/verify.ts', 'utf8');
const adminSource = readFileSync('functions/api/auth/_supabaseAdmin.ts', 'utf8');
check(
  'P0-1 browser registration never calls auth.signUp',
  !authModal.includes('auth.signUp')
);
check(
  'P0-1 registration sends the password only after OTP verification',
  /purpose:\s*'registration',\r?\n\s*password,/.test(authModal)
);
check(
  'P0-1 server verifies password and provisions only in the registration OTP path',
  verifySource.includes("const purpose = 'registration' as const") &&
    verifySource.includes('password.length < 6 || password.length > 128') &&
    verifySource.includes("if (purpose === 'registration')") &&
    verifySource.includes('provisionVerifiedCustomer(env, {') &&
    verifySource.includes(
      "ACCOUNT_ALREADY_EXISTS: 'An account already exists for this email. Please sign in instead.'"
    )
);
check(
  'P0-1 identity checks cover profile role, pending email, D1 conflicts, and update id',
  adminSource.includes('fetchProfileRoles') &&
    adminSource.includes('user.new_email') &&
    adminSource.includes('identity_data?.role') &&
    adminSource.includes("code: 'IDENTITY_CONFLICT'") &&
    verifySource.includes('inspectD1RegistrationIdentity') &&
    verifySource.includes("role = 'customer' AND status = 'active'") &&
    verifySource.includes("IDENTITY_VERIFICATION_UNAVAILABLE")
);

console.log(`\nTOTAL passed=${passed} failed=${failed}`);
if (failed) process.exit(1);
