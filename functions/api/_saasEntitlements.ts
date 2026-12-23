import { CloudflareEnv, jsonResponse } from './_shared';
import { isMissingTableError } from './_tenantAccess';

export type SaasEntitlementSource = 'paid_subscription' | 'trial' | 'free' | 'owner_free' | 'none';

/** Four SaaS modules with genuine FREE core entitlement — server-recognized, not faked as paid. */
export const FREE_MODULE_CODES = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews'] as const;

export function isFreeModuleCode(moduleCode: string | undefined): moduleCode is (typeof FREE_MODULE_CODES)[number] {
  return Boolean(moduleCode) && FREE_MODULE_CODES.includes(moduleCode as (typeof FREE_MODULE_CODES)[number]);
}

export interface SaasEntitlementStatus {
  ok: boolean;
  source: SaasEntitlementSource;
  reason: string;
  trialEligible: boolean;
  trialActive: boolean;
  trialConsumed: boolean;
  trialStartedAt: string | null;
  trialExpiresAt: string | null;
  trialRemainingDays: number | null;
  paidActive: boolean;
  activeModuleCodes: string[];
}

function isoNow(): string {
  return new Date().toISOString();
}

function addDaysIso(startIso: string, days: number): string {
  const d = new Date(startIso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

export function daysRemaining(expiresAtIso: string | null, now = new Date()): number | null {
  if (!expiresAtIso) return null;
  const end = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(end)) return null;
  const ms = end - now.getTime();
  return ms > 0 ? Math.ceil(ms / 86400000) : 0;
}

export function isExpired(expiresAtIso: string | null, now = new Date()): boolean {
  if (!expiresAtIso) return true;
  const end = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(end)) return true;
  return end <= now.getTime();
}

async function tableExists(env: CloudflareEnv, name: string): Promise<boolean> {
  if (!env.DB) return false;
  try {
    const row = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=? LIMIT 1`).bind(name).first<{name:string}>();
    return Boolean(row?.name);
  } catch {
    return false;
  }
}

export async function ensureSaasTrialGrant(env: CloudflareEnv, ownerUserId: string, tenantId: number): Promise<void> {
  if (!env.DB) return;
  const now = isoNow();
  const expiresAt = addDaysIso(now, 7);
  // Race-safe: UNIQUE(owner_user_id) means only first insert wins.
  await env.DB.prepare(
    `INSERT OR IGNORE INTO saas_trial_grants (owner_user_id, tenant_id, status, started_at, expires_at, consumed_at, source, created_at, updated_at)
     VALUES (?, ?, 'active', ?, ?, ?, 'self_service', ?, ?)`
  ).bind(ownerUserId, tenantId, now, expiresAt, now, now, now).run();
}

async function expireTrialIfNeeded(env: CloudflareEnv, ownerUserId: string, expiresAt: string | null): Promise<boolean> {
  if (!env.DB || !expiresAt) return false;
  if (!isExpired(expiresAt)) return false;
  await env.DB.prepare(`UPDATE saas_trial_grants SET status='expired', updated_at=datetime('now') WHERE owner_user_id=? AND status='active' AND expires_at <= datetime('now')`).bind(ownerUserId).run();
  return true;
}

export async function resolveOrProvisionSaasTenantId(
  env: CloudflareEnv,
  ownerUserId: string,
  allowOwnerAutoProvision = false,
  ownerName = 'Vijay Visuals Official Workspace'
): Promise<number | null> {
  if (!env.DB || !ownerUserId) return null;
  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM tenants WHERE owner_id = ? ORDER BY id ASC LIMIT 1`
    )
      .bind(ownerUserId)
      .first<{ id: number }>();
    if (existing?.id) return Number(existing.id);
    if (!allowOwnerAutoProvision) return null;

    let inserted: { meta?: { last_row_id?: number } } | undefined;
    try {
      inserted = await env.DB.prepare(
        `INSERT INTO tenants (owner_id, name, status, created_at) VALUES (?, ?, 'active', datetime('now'))`
      )
        .bind(ownerUserId, ownerName)
        .run();
    } catch {
      inserted = await env.DB.prepare(
        `INSERT INTO tenants (owner_id, status, created_at) VALUES (?, 'active', datetime('now'))`
      )
        .bind(ownerUserId)
        .run();
    }
    if (inserted?.meta?.last_row_id) return Number(inserted.meta.last_row_id);

    const retry = await env.DB.prepare(
      `SELECT id FROM tenants WHERE owner_id = ? ORDER BY id ASC LIMIT 1`
    )
      .bind(ownerUserId)
      .first<{ id: number }>();
    return retry?.id ?? null;
  } catch {
    return null;
  }
}

async function isVerifiedSaasOwner(env: CloudflareEnv, ownerUserId: string): Promise<boolean> {
  if (!env.DB || !ownerUserId) return false;
  try {
    const row = await env.DB.prepare(
      `SELECT 1 FROM platform_owner WHERE singleton_id = 1 AND status = 'active' AND user_id = ? LIMIT 1`
    )
      .bind(ownerUserId)
      .first();
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function getSaasEntitlementStatus(
  env: CloudflareEnv,
  ownerUserId: string,
  tenantId: number,
  moduleCode?: string,
  isPlatformOwner = false
): Promise<SaasEntitlementStatus> {
  const empty: SaasEntitlementStatus = {
    ok: false, source: 'none', reason: 'NO_ENTITLEMENT', trialEligible: false, trialActive: false, trialConsumed: false,
    trialStartedAt: null, trialExpiresAt: null, trialRemainingDays: null, paidActive: false, activeModuleCodes: [],
  };
  if (!env.DB) return { ...empty, reason: 'DB_UNAVAILABLE' };

  const ownerUnlocked = isPlatformOwner || (await isVerifiedSaasOwner(env, ownerUserId));
  if (ownerUnlocked) {
    return {
      ok: true,
      source: 'owner_free',
      reason: 'PLATFORM_OWNER_FREE',
      trialEligible: false,
      trialActive: false,
      trialConsumed: false,
      trialStartedAt: null,
      trialExpiresAt: null,
      trialRemainingDays: null,
      paidActive: true,
      activeModuleCodes: ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'demo-bookings'],
    };
  }

  const hasTrialTable = await tableExists(env, 'saas_trial_grants');
  const hasSubsTable = await tableExists(env, 'saas_module_subscriptions');

  // Paid active module subscriptions (verified/activated records only; status active + not expired).
  let activeModuleCodes: string[] = [];
  let paidActive = false;
  if (hasSubsTable) {
    try {
      const rows = await env.DB.prepare(
        `SELECT DISTINCT module_code FROM saas_module_subscriptions
         WHERE tenant_id = ? AND owner_user_id = ? AND status = 'active'
           AND (ends_at IS NULL OR ends_at > datetime('now'))
           AND (starts_at IS NULL OR starts_at <= datetime('now'))`
      ).bind(tenantId, ownerUserId).all<{module_code:string}>();
      activeModuleCodes = (rows.results || []).map(r => String(r.module_code || '')).filter(Boolean);
      paidActive = moduleCode ? activeModuleCodes.includes(moduleCode) : activeModuleCodes.length > 0;
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
    }
  }

  // Trial state (one-time per owner). Auto-consume/record trial on first eligible authenticated access.
  let trial: {status:string; started_at:string; expires_at:string} | null = null;
  if (hasTrialTable) {
    try {
      trial = await env.DB.prepare(`SELECT status, started_at, expires_at FROM saas_trial_grants WHERE owner_user_id=? LIMIT 1`).bind(ownerUserId).first<{status:string;started_at:string;expires_at:string}>();
      if (!trial) {
        // One-time trial eligibility: create only if never consumed.
        await ensureSaasTrialGrant(env, ownerUserId, tenantId);
        trial = await env.DB.prepare(`SELECT status, started_at, expires_at FROM saas_trial_grants WHERE owner_user_id=? LIMIT 1`).bind(ownerUserId).first<{status:string;started_at:string;expires_at:string}>();
      } else if (trial.status === 'active') {
        const expired = await expireTrialIfNeeded(env, ownerUserId, trial.expires_at);
        if (expired) trial = { ...trial, status: 'expired' };
      }
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
      // Missing migration: fail closed for trial path.
      return { ...empty, reason: 'MIGRATION_REQUIRED', paidActive, activeModuleCodes, ok: paidActive, source: paidActive ? 'paid_subscription' : 'none' };
    }
  } else {
    // No trial table => no trial grant possible (fail closed) unless paid active.
    return { ...empty, reason: paidActive ? 'PAID_ACTIVE' : 'MIGRATION_REQUIRED', paidActive, activeModuleCodes, ok: paidActive, source: paidActive ? 'paid_subscription' : 'none' };
  }

  const trialConsumed = Boolean(trial);
  const trialActive = Boolean(trial && trial.status === 'active' && !isExpired(trial.expires_at));
  const trialExpired = Boolean(trial && (trial.status === 'expired' || (trial.status === 'active' && isExpired(trial.expires_at))));
  const trialEligible = !trialConsumed; // permanent one-time eligibility
  const trialRemainingDays = trialActive ? daysRemaining(trial?.expires_at || null) : 0;

  if (paidActive) {
    return {
      ok: true, source: 'paid_subscription', reason: 'PAID_ACTIVE', trialEligible: false, trialActive,
      trialConsumed, trialStartedAt: trial?.started_at || null, trialExpiresAt: trial?.expires_at || null,
      trialRemainingDays, paidActive: true, activeModuleCodes,
    };
  }
  if (trialActive) {
    return {
      ok: true, source: 'trial', reason: 'TRIAL_ACTIVE', trialEligible: false, trialActive: true,
      trialConsumed: true, trialStartedAt: trial?.started_at || null, trialExpiresAt: trial?.expires_at || null,
      trialRemainingDays, paidActive: false, activeModuleCodes: [],
    };
  }
  // FREE core entitlement — platform policy for approved modules only.
  // Paid and trial take precedence; FREE is the fallback for approved modules.
  if (isFreeModuleCode(moduleCode)) {
    return {
      ok: true, source: 'free', reason: 'FREE_ACCESS', trialEligible: false, trialActive: false,
      trialConsumed, trialStartedAt: trial?.started_at || null, trialExpiresAt: trial?.expires_at || null,
      trialRemainingDays: 0, paidActive: false, activeModuleCodes: [],
    };
  }
  return {
    ok: false, source: 'none', reason: trialExpired ? 'TRIAL_EXPIRED' : 'NO_ENTITLEMENT', trialEligible,
    trialActive: false, trialConsumed, trialStartedAt: trial?.started_at || null, trialExpiresAt: trial?.expires_at || null,
    trialRemainingDays: 0, paidActive: false, activeModuleCodes: [],
  };
}

export function saasEntitlementDeniedResponse(status: SaasEntitlementStatus, moduleCode?: string): Response {
  const message = status.reason === 'TRIAL_EXPIRED'
    ? 'Your 7-day free trial has expired. Recharge or purchase a package to continue using this module.'
    : status.reason === 'MIGRATION_REQUIRED'
      ? 'Subscription entitlement storage is not available on this deployment.'
      : 'An active paid subscription or eligible 7-day trial is required to access this module.';
  return jsonResponse({
    error: message,
    code: status.reason,
    entitlement: {
      source: status.source,
      trialActive: status.trialActive,
      trialConsumed: status.trialConsumed,
      trialStartedAt: status.trialStartedAt,
      trialExpiresAt: status.trialExpiresAt,
      trialRemainingDays: status.trialRemainingDays,
      paidActive: status.paidActive,
      activeModuleCodes: status.activeModuleCodes,
      moduleCode: moduleCode || null,
    },
  }, status.reason === 'MIGRATION_REQUIRED' ? 503 : 403);
}
