// ============================================================================
// Seller-owned gateway configuration guard (DESIGN ONLY — DISABLED)
// - Never falls back to global legacy provider credentials.
// - Never stores or returns secret values.
// - Always resolves configuration by website_id + owner_id from D1.
// ============================================================================

// Deliberate kill switch. Seller checkout stays disabled until a separate,
// approved provider adapter, written provider confirmation and CA/legal review
// exist. This constant must not be flipped by a client request or a migration.
export const SELLER_OWNED_CHECKOUT_ENABLED = false;

const RESERVED_GLOBAL_RAZORPAY_ENV_NAMES = new Set([
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
]);

// No seller-owned provider adapter is approved in this build. This set stays
// empty on purpose: a row that names an unapproved or legacy provider must
// never be accepted just because it exists. Add a provider here only with a
// written adapter, provider confirmation and CA/legal review.
const APPROVED_SELLER_GATEWAY_PROVIDERS = new Set<string>();

export function getTrimmedEnvVar(env: Record<string, any> | undefined | null, key: string): string | null {
  const value = env?.[key];
  if (value === undefined || value === null) return null;
  return String(value).trim() || null;
}

export interface SellerOwnedGatewayAuthorization {
  authorized: boolean;
  configurationValid: boolean;
  reasons: string[];
  websiteId: string;
  ownerId: string;
  envPrefix: string;
}

interface MinimalD1Database {
  prepare(sql: string): {
    bind(...values: any[]): {
      first<T>(): Promise<T | null>;
    };
  };
}

interface SellerOwnedGatewayRow {
  website_id: string;
  owner_id: string;
  provider: string;
  status: string;
  merchant_account_ref: string;
  environment: string;
  api_version: string;
  client_id_env_name: string;
  client_secret_env_name: string;
  webhook_secret_env_name: string;
  onboarding_verified: number | boolean;
  bank_verified: number | boolean;
  legal_verified: number | boolean;
  live_authorized: number | boolean;
  provider_verification_required: number | boolean;
  server_confirmation_required: number | boolean;
  checkout_enabled: number | boolean;
}

/** Tenant-derived prefix for seller-specific secret names. */
export function sellerGatewayEnvPrefix(websiteId: string): string {
  const token = String(websiteId || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `RAZORPAY_SELLER_${token || 'UNCONFIGURED'}`;
}

function isFlagTrue(value: number | boolean | undefined | null): boolean {
  return value === 1 || value === true;
}

function isSellerScopedEnvName(name: string, prefix: string): boolean {
  const value = String(name || '').trim();
  if (!/^[A-Z0-9_]+$/.test(value)) return false;
  if (RESERVED_GLOBAL_RAZORPAY_ENV_NAMES.has(value)) return false;
  return value.startsWith(`${prefix}_`);
}

/**
 * Validates a seller-owned gateway without returning any credential value.
 * A valid configuration is still not authorized while the adapter kill switch
 * is false, so seller checkout remains fail-closed in this Preview build.
 */
export async function getSellerOwnedGatewayAuthorization(
  env: Record<string, any> | undefined | null,
  websiteId: string,
  ownerId: string
): Promise<SellerOwnedGatewayAuthorization> {
  const normalizedWebsiteId = String(websiteId || '').trim();
  const normalizedOwnerId = String(ownerId || '').trim();
  const envPrefix = sellerGatewayEnvPrefix(normalizedWebsiteId);
  const reasons: string[] = [];
  const db = env && typeof env === 'object' ? (env.DB as MinimalD1Database | undefined) : undefined;

  if (!normalizedWebsiteId) reasons.push('Missing website identity for seller gateway lookup.');
  if (!normalizedOwnerId) reasons.push('Missing owner identity for seller gateway lookup.');
  if (!db) {
    reasons.push('D1 database binding is unavailable for seller gateway verification.');
  }

  let row: SellerOwnedGatewayRow | null = null;
  if (reasons.length === 0 && db) {
    try {
      // Strict tenant isolation: both identities are part of the lookup key.
      // A row belonging to another owner is never read for this storefront.
      row = await db.prepare(
        `SELECT website_id, owner_id, provider, status, merchant_account_ref, environment, api_version,
                client_id_env_name, client_secret_env_name, webhook_secret_env_name,
                onboarding_verified, bank_verified, legal_verified, live_authorized,
                provider_verification_required, server_confirmation_required, checkout_enabled
         FROM seller_owned_gateways
         WHERE website_id = ? AND owner_id = ? LIMIT 1`
      )
        .bind(normalizedWebsiteId, normalizedOwnerId)
        .first<SellerOwnedGatewayRow>();
    } catch {
      reasons.push('Seller-owned gateway configuration table is unavailable; fail closed.');
    }
  }

  if (reasons.length === 0 && !row) {
    reasons.push('No seller-owned gateway is configured for this website.');
  }

  if (row) {
    if (String(row.website_id || '').trim() !== normalizedWebsiteId) {
      reasons.push('Seller gateway website identity does not match the storefront publication.');
    }
    if (String(row.owner_id || '').trim() !== normalizedOwnerId) {
      reasons.push('Seller gateway owner does not match the storefront publication owner.');
    }
    if (!APPROVED_SELLER_GATEWAY_PROVIDERS.has(String(row.provider || '').trim().toLowerCase())) {
      reasons.push('Seller-owned gateway provider is not approved for this build.');
    }
    if (String(row.status || '').trim().toLowerCase() !== 'verified') {
      reasons.push('Seller-owned gateway status is not verified.');
    }
    if (!String(row.merchant_account_ref || '').trim()) {
      reasons.push('Seller-owned merchant account reference is missing.');
    }
    if (!isFlagTrue(row.onboarding_verified)) {
      reasons.push('Seller provider onboarding is not verified.');
    }
    if (!isFlagTrue(row.bank_verified)) {
      reasons.push('Seller bank account is not verified.');
    }
    if (!isFlagTrue(row.legal_verified)) {
      reasons.push('Seller legal requirements are not verified.');
    }
    if (!isFlagTrue(row.provider_verification_required)) {
      reasons.push('Provider verification is not explicitly required.');
    }
    if (!isFlagTrue(row.server_confirmation_required)) {
      reasons.push('Server-side payment confirmation is not explicitly required.');
    }
    if (!isFlagTrue(row.checkout_enabled)) {
      reasons.push('Seller-owned checkout is not enabled for this website.');
    }

    const environment = String(row.environment || '').trim().toLowerCase();
    if (environment !== 'sandbox' && environment !== 'production') {
      reasons.push('Seller gateway environment is invalid.');
    } else if (environment === 'production' && !isFlagTrue(row.live_authorized)) {
      reasons.push('Seller gateway Live mode is not authorized.');
    }

    const secretNames = [
      String(row.client_id_env_name || '').trim(),
      String(row.client_secret_env_name || '').trim(),
      String(row.webhook_secret_env_name || '').trim(),
    ];
    for (const name of secretNames) {
      if (!isSellerScopedEnvName(name, envPrefix)) {
        reasons.push('Seller gateway secret names must be tenant-scoped and must not reference global Razorpay credentials.');
        break;
      }
    }

    if (reasons.length === 0 && env) {
      const values = secretNames.map((name) => getTrimmedEnvVar(env, name));
      if (!values.every(Boolean)) {
        reasons.push('Seller-owned provider credentials or webhook secret are not configured.');
      }
    }
  }

  const configurationValid = reasons.length === 0;
  if (!SELLER_OWNED_CHECKOUT_ENABLED) {
    reasons.push('Seller-owned provider adapter is disabled in this Preview build.');
  }

  return {
    authorized: SELLER_OWNED_CHECKOUT_ENABLED && configurationValid,
    configurationValid,
    reasons,
    websiteId: normalizedWebsiteId,
    ownerId: normalizedOwnerId,
    envPrefix,
  };
}
