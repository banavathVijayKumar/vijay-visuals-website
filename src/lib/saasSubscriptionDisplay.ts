// ============================================================================
// VIJAY VISUALS — SAAS SUBSCRIPTION DISPLAY HELPERS
// Pure, testable derivations only. Every entitlement value shown by the UI
// comes from the server; this module never grants, activates or infers access.
// ============================================================================

export type SaasSubscriptionStatus = 'active' | 'pending' | 'failed' | 'expired' | 'cancelled' | string;

/** Four SaaS modules with genuine FREE core entitlement — mirrors server FREE_MODULE_CODES. */
export const FREE_MODULE_CODES = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews'] as const;

export function isFreeModuleCode(moduleCode: string | undefined): moduleCode is (typeof FREE_MODULE_CODES)[number] {
  return Boolean(moduleCode) && FREE_MODULE_CODES.includes(moduleCode as (typeof FREE_MODULE_CODES)[number]);
}

/** Statuses the platform owner may correct manually. 'active' is intentionally excluded. */
export const ADMIN_CORRECTABLE_STATUSES = ['pending', 'failed', 'expired', 'cancelled'] as const;

export function canCorrectSubscriptionStatus(status: unknown): boolean {
  const value = String(status || '').trim().toLowerCase();
  return (ADMIN_CORRECTABLE_STATUSES as readonly string[]).includes(value);
}

export function isActiveSubscriptionStatus(status: unknown): boolean {
  return String(status || '').trim().toLowerCase() === 'active';
}

export function isPaidEntitlementSource(source: unknown): boolean {
  return String(source || '').trim().toLowerCase() === 'paid_subscription';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

export interface TrialDisplayState {
  label: 'active' | 'expired' | 'unused' | 'unavailable';
  startedAt: string | null;
  expiresAt: string | null;
  remainingDays: number | null;
}

/**
 * Derives the one-time 7-day trial card from server-computed entitlement data.
 * The browser never calculates trial eligibility or extends a trial window.
 */
export function getTrialDisplayState(entitlement: unknown, now = Date.now()): TrialDisplayState {
  const data = asRecord(entitlement);
  if (!data) return { label: 'unavailable', startedAt: null, expiresAt: null, remainingDays: null };
  const startedAt = typeof data.trialStartedAt === 'string' ? data.trialStartedAt : null;
  const expiresAt = typeof data.trialExpiresAt === 'string' ? data.trialExpiresAt : null;
  const trialConsumed = Boolean(data.trialConsumed);
  const trialActive = Boolean(data.trialActive);
  const serverRemaining = typeof data.trialRemainingDays === 'number' ? data.trialRemainingDays : null;

  if (trialActive && expiresAt) {
    const parsedExpiry = Date.parse(expiresAt);
    const expired = Number.isFinite(parsedExpiry) && parsedExpiry <= now;
    return {
      label: expired ? 'expired' : 'active',
      startedAt,
      expiresAt,
      remainingDays: expired ? 0 : serverRemaining,
    };
  }
  if (trialConsumed) return { label: 'expired', startedAt, expiresAt, remainingDays: 0 };
  return { label: 'unused', startedAt: null, expiresAt: null, remainingDays: null };
}

export type ModuleEntitlementState = 'paid' | 'trial' | 'free' | 'none';

/** Entitlement is read only from the server resolver and active subscription rows. */
export function getModuleEntitlementState(
  moduleCode: string,
  entitlement: unknown,
  activeModuleCodes: readonly string[] = []
): ModuleEntitlementState {
  const code = String(moduleCode || '').trim().toLowerCase();
  const data = asRecord(entitlement);
  const rawCodes = Array.isArray(data?.activeModuleCodes)
    ? data!.activeModuleCodes as readonly string[]
    : activeModuleCodes;
  const activeCodes = rawCodes.map((value) => String(value || '').trim().toLowerCase());
  // Only verified paid subscriptions produce per-module codes.
  if (activeCodes.includes(code)) return 'paid';
  // A 7-day trial is platform-wide for the authenticated owner, not per module.
  if (Boolean(data?.ok) && String(data?.source || '').toLowerCase() === 'trial') return 'trial';
  // Genuine FREE core entitlement — server-recognized for approved modules only, not paid or trial.
  if (isFreeModuleCode(code) && Boolean(data?.ok) && String(data?.source || '').toLowerCase() === 'free') return 'free';
  return 'none';
}

export type ModuleAccessState = 'paid-active' | 'trial-enabled' | 'trial-disabled' | 'free-active' | 'not-entitled';

/**
 * Combines server-computed entitlement with the customer-controlled
 * is_enabled flag to derive the module's access state for display.
 * Never trusts client-provided entitlement; all values come from the server.
 */
export function getModuleAccessState(
  moduleCode: string,
  entitlement: unknown,
  isEnabled: boolean,
  activeModuleCodes: readonly string[] = []
): ModuleAccessState {
  const code = String(moduleCode || '').trim().toLowerCase();
  const data = asRecord(entitlement);
  const rawCodes = Array.isArray(data?.activeModuleCodes)
    ? data!.activeModuleCodes as readonly string[]
    : activeModuleCodes;
  const activeCodes = rawCodes.map((value) => String(value || '').trim().toLowerCase());
  // Paid subscription takes precedence over trial.
  if (activeCodes.includes(code)) return 'paid-active';
  // A 7-day trial is platform-wide for the authenticated owner, not per module.
  if (Boolean(data?.ok) && String(data?.source || '').toLowerCase() === 'trial') {
    return isEnabled ? 'trial-enabled' : 'trial-disabled';
  }
  // Genuine FREE core entitlement — server-recognized for approved modules only.
  if (isFreeModuleCode(code) && Boolean(data?.ok) && String(data?.source || '').toLowerCase() === 'free') {
    return 'free-active';
  }
  return 'not-entitled';
}

/** The browser sends intent only — never an amount, tenant, owner or entitlement value. */
export function buildSaasOrderRequest(
  moduleCode: string,
  billingCycle: 'monthly' | 'yearly',
  action: 'renew' | 'recharge' | 'upgrade'
): { moduleCode: string; billingCycle: 'monthly' | 'yearly'; action: 'renew' | 'recharge' | 'upgrade' } {
  return {
    moduleCode: String(moduleCode || '').trim().toLowerCase(),
    billingCycle: billingCycle === 'yearly' ? 'yearly' : 'monthly',
    action: action === 'renew' || action === 'upgrade' ? action : 'recharge',
  };
}

export function formatSubscriptionPeriod(startsAt: unknown, endsAt: unknown): string {
  const start = typeof startsAt === 'string' && startsAt ? new Date(startsAt) : null;
  const end = typeof endsAt === 'string' && endsAt ? new Date(endsAt) : null;
  const fmt = (d: Date) => Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN');
  return `${start ? fmt(start) : '—'} → ${end ? fmt(end) : '—'}`;
}
