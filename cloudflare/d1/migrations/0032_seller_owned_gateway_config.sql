-- ============================================================================
-- Seller-owned gateway configuration (DESIGN ONLY — DISABLED BY DEFAULT)
-- Local/Preview additive migration. No rows are inserted.
-- Secrets are never stored here; only non-secret environment-variable NAMES.
-- ============================================================================

CREATE TABLE IF NOT EXISTS seller_owned_gateways (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'cashfree' CHECK (provider IN ('cashfree')),
  status TEXT NOT NULL DEFAULT 'disabled' CHECK (status IN ('disabled', 'pending_verification', 'verified')),
  merchant_account_ref TEXT NOT NULL DEFAULT '',
  environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  api_version TEXT NOT NULL DEFAULT '2023-08-01',
  client_id_env_name TEXT NOT NULL DEFAULT '',
  client_secret_env_name TEXT NOT NULL DEFAULT '',
  webhook_secret_env_name TEXT NOT NULL DEFAULT '',
  onboarding_verified INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_verified IN (0, 1)),
  bank_verified INTEGER NOT NULL DEFAULT 0 CHECK (bank_verified IN (0, 1)),
  legal_verified INTEGER NOT NULL DEFAULT 0 CHECK (legal_verified IN (0, 1)),
  live_authorized INTEGER NOT NULL DEFAULT 0 CHECK (live_authorized IN (0, 1)),
  provider_verification_required INTEGER NOT NULL DEFAULT 1 CHECK (provider_verification_required IN (0, 1)),
  server_confirmation_required INTEGER NOT NULL DEFAULT 1 CHECK (server_confirmation_required IN (0, 1)),
  checkout_enabled INTEGER NOT NULL DEFAULT 0 CHECK (checkout_enabled IN (0, 1)),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_seller_owned_gateways_website
  ON seller_owned_gateways(website_id);

CREATE INDEX IF NOT EXISTS idx_seller_owned_gateways_owner
  ON seller_owned_gateways(owner_id);
