// ============================================================================
// SERVER-SIDE GST CONFIGURATION ACCESS
// Platform status is a singleton owned by Vijay Visuals. Tenant status is
// keyed only by website_id. Neither is inferred from GSTIN-shaped strings,
// payment credentials, provider approval or KYC notes.
// ============================================================================

import {
  GstRegistrationStatus,
  parseGstRegistrationStatus,
} from '../../src/lib/gstConfig';

export interface PlatformGstConfig {
  registrationStatus: GstRegistrationStatus;
  taxRatePercent: number;
  gstin: string;
}

export interface TenantGstConfig {
  websiteId: string;
  registrationStatus: GstRegistrationStatus;
  taxRegistrationId: string;
  taxRatePercent: number;
  taxProviderVerified: boolean;
}

export const DEFAULT_PLATFORM_GST_CONFIG: PlatformGstConfig = {
  registrationStatus: 'NOT_REGISTERED',
  taxRatePercent: 0,
  gstin: '',
};

export function defaultTenantGstConfig(websiteId: string): TenantGstConfig {
  return {
    websiteId: String(websiteId || ''),
    registrationStatus: 'NOT_REGISTERED',
    taxRegistrationId: '',
    taxRatePercent: 0,
    taxProviderVerified: false,
  };
}

function safePercent(value: unknown): number {
  const raw = Number(value);
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(28, Math.round(raw)));
}

/** Returns NOT_REGISTERED whenever the settings table or row is unavailable. */
export async function getPlatformGstConfig(env: any): Promise<PlatformGstConfig> {
  if (!env?.DB) return { ...DEFAULT_PLATFORM_GST_CONFIG };
  try {
    const row = await env.DB.prepare(
      `SELECT registration_status, tax_rate_percent, gstin
       FROM platform_tax_settings
       WHERE id = 1 LIMIT 1`
    ).first() as Record<string, any> | null;
    if (!row) return { ...DEFAULT_PLATFORM_GST_CONFIG };
    return {
      registrationStatus:
        parseGstRegistrationStatus(row.registration_status) || 'NOT_REGISTERED',
      taxRatePercent: safePercent(row.tax_rate_percent),
      gstin: String(row.gstin || ''),
    };
  } catch {
    return { ...DEFAULT_PLATFORM_GST_CONFIG };
  }
}

/** Tenant read is always scoped by website_id; no platform fallback is used. */
export async function getTenantGstConfig(env: any, websiteId: unknown): Promise<TenantGstConfig> {
  const scopedWebsiteId = String(websiteId || '').trim();
  if (!env?.DB || !scopedWebsiteId) return defaultTenantGstConfig(scopedWebsiteId);
  try {
    const row = await env.DB.prepare(
      `SELECT tax_registration_status, tax_registration_id, tax_rate_percent, tax_provider_verified
       FROM tenant_global_settings
       WHERE website_id = ? LIMIT 1`
    )
      .bind(scopedWebsiteId)
      .first() as Record<string, any> | null;
    if (!row) return defaultTenantGstConfig(scopedWebsiteId);
    return {
      websiteId: scopedWebsiteId,
      registrationStatus:
        parseGstRegistrationStatus(row.tax_registration_status) || 'NOT_REGISTERED',
      taxRegistrationId: String(row.tax_registration_id || ''),
      taxRatePercent: safePercent(row.tax_rate_percent),
      taxProviderVerified: Number(row.tax_provider_verified) === 1,
    };
  } catch {
    return defaultTenantGstConfig(scopedWebsiteId);
  }
}
