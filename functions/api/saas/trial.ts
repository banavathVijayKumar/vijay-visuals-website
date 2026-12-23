// ============================================================================
// API routes for 7-Day Free Trial Grant
// POST /api/saas/trial — Start the one-time 7-day free trial for the authenticated customer
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  CloudflareEnv,
  handleOptions,
  jsonResponse,
  errorJson,
} from '../_shared';
import {
  ensureSaasTrialGrant,
  getSaasEntitlementStatus,
  resolveOrProvisionSaasTenantId,
} from '../_saasEntitlements';

function noTenantResponse() {
  return jsonResponse({
    error: 'No tenant associated with this account. Complete onboarding before starting a trial.',
    code: 'NO_TENANT',
  }, 400);
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  // Any authenticated customer can start a trial (not platform-owner only).
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.', code: 'DB_UNAVAILABLE' }, 503);
  }

  const tenantId = await resolveOrProvisionSaasTenantId(env, auth.user.id, Boolean(auth.user.isOwner));
  if (tenantId === null) return noTenantResponse();

  if (auth.user.isOwner) {
    return jsonResponse({
      ok: true,
      trialGranted: false,
      ownerFree: true,
      trial: {
        status: 'owner_free',
        startedAt: null,
        expiresAt: null,
        remainingDays: null,
        consumed: false,
        eligible: false,
      },
      message: 'Platform Owner has full complimentary access to all SaaS modules — no trial is needed.',
    }, 200);
  }

  // Pre-check: trial already exists for this owner (one trial per customer).
  const preExisting = await env.DB.prepare(
    `SELECT 1 FROM saas_trial_grants WHERE owner_user_id = ? LIMIT 1`
  )
    .bind(auth.user.id)
    .first<{}>().then(r => Boolean(r));

  // Idempotent insert: UNIQUE(owner_user_id) + INSERT OR IGNORE ensures
  // only one trial is ever created per owner, even under concurrent requests.
  await ensureSaasTrialGrant(env, auth.user.id, tenantId);

  // Read the resulting entitlement state.
  const entitlement = await getSaasEntitlementStatus(env, auth.user.id, tenantId, undefined, Boolean(auth.user.isOwner));

  const trialGranted = !preExisting;

  return jsonResponse({
    ok: true,
    trialGranted,
    trial: {
      status: entitlement.trialActive ? 'active' : entitlement.trialConsumed ? 'consumed' : 'none',
      startedAt: entitlement.trialStartedAt,
      expiresAt: entitlement.trialExpiresAt,
      remainingDays: entitlement.trialRemainingDays,
      consumed: entitlement.trialConsumed,
      eligible: entitlement.trialEligible,
    },
    message: trialGranted
      ? 'Your 7-day free trial has started. No payment required — enable any module to begin.'
      : 'You already have a 7-day free trial. It cannot be reset or extended.',
  }, trialGranted ? 201 : 200);
}
