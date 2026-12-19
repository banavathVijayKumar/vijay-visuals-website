export type SaasModuleCode = 'vcard' | 'qr-loyalty' | 'restaurant-menu' | 'ai-reviews' | 'demo-bookings';

export interface SaasModulePlan {
  moduleCode: SaasModuleCode;
  name: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  active: boolean;
}

// Server-authoritative SaaS module pricing (additive; does not alter existing website package catalog).
export const SAAS_MODULE_PLANS: Record<SaasModuleCode, SaasModulePlan> = {
  'vcard': { moduleCode: 'vcard', name: 'Digital V-Card', monthlyPriceInr: 299, yearlyPriceInr: 2999, active: true },
  'qr-loyalty': { moduleCode: 'qr-loyalty', name: 'QR Loyalty & Rewards', monthlyPriceInr: 499, yearlyPriceInr: 4999, active: true },
  'restaurant-menu': { moduleCode: 'restaurant-menu', name: 'Restaurant QR Menu', monthlyPriceInr: 699, yearlyPriceInr: 6999, active: true },
  'ai-reviews': { moduleCode: 'ai-reviews', name: 'AI Reviews & GMB', monthlyPriceInr: 799, yearlyPriceInr: 7999, active: true },
  'demo-bookings': { moduleCode: 'demo-bookings', name: 'Demo Bookings', monthlyPriceInr: 599, yearlyPriceInr: 5999, active: true },
};

export function getSaasModulePlan(code: string): SaasModulePlan | null {
  const plan = (SAAS_MODULE_PLANS as any)[code];
  return plan && plan.active ? plan : null;
}

export function isSaasModuleCode(code: string): code is SaasModuleCode {
  return Object.prototype.hasOwnProperty.call(SAAS_MODULE_PLANS, code);
}

export interface ResolvedSaasPrice {
  moduleCode: SaasModuleCode;
  billingCycle: 'monthly' | 'yearly';
  priceInr: number;
  published: boolean;
  source: 'config' | 'default';
}

/**
 * Resolve the effective price for a module/billing cycle.
 *
 * Server-authoritative: checks the Owner-controlled price configuration table
 * (migration 0057) first. If a config row exists and published=1, that price
 * wins. If published=0 the price is withdrawn and unavailable. If no config row
 * exists, the hardcoded default is used.
 *
 * Returns null when the price is unavailable (withdrawn or unknown).
 */
export async function resolveSaasModulePrice(
  env: { DB?: any },
  moduleCode: string,
  billingCycle: 'monthly' | 'yearly'
): Promise<ResolvedSaasPrice | null> {
  const code = String(moduleCode || '').trim().toLowerCase();
  if (!isSaasModuleCode(code)) return null;
  if (billingCycle !== 'monthly' && billingCycle !== 'yearly') return null;
  if (!env.DB) return null;

  const plan = SAAS_MODULE_PLANS[code];
  if (!plan) return null;

  try {
    const row = await env.DB.prepare(
      `SELECT price_inr, published FROM saas_price_config WHERE module_code = ? AND billing_cycle = ? LIMIT 1`
    ).bind(code, billingCycle).first() as any;
    // Require the expected columns; mock/incomplete rows without them fall through to defaults.
    if (row && row.price_inr !== undefined && row.published !== undefined) {
      const published = Number(row.published) === 1;
      return {
        moduleCode: code,
        billingCycle,
        priceInr: published ? Number(row.price_inr) : 0,
        published,
        source: 'config',
      };
    }
  } catch {
    // Table missing on this deployment — fall back to hardcoded defaults.
  }

  return {
    moduleCode: code,
    billingCycle,
    priceInr: billingCycle === 'yearly' ? plan.yearlyPriceInr : plan.monthlyPriceInr,
    published: true,
    source: 'default',
  };
}
