-- ============================================================================
-- VIJAY VISUALS — Migration 0060: Owner Hosting Grants & Entitlement Alignment
-- Additive only. Preserves all existing tables, rows, and payment records.
-- Supports free, paid (with explicit auto-renew consent), and manually
-- granted customer hosting entitlements with full auditability.
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS owner_hosting_grants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_user_id TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  website_id TEXT,
  domain_name TEXT NOT NULL DEFAULT '',
  hosting_plan_code TEXT NOT NULL,
  grant_mode TEXT NOT NULL DEFAULT 'free' CHECK (grant_mode IN ('free', 'paid', 'manual')),
  status TEXT NOT NULL DEFAULT 'configured'
    CHECK (status IN ('configured', 'pending', 'active', 'expired', 'revoked', 'unavailable')),
  provider_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (provider_confirmed IN (0, 1)),
  hosting_account_id INTEGER,
  storage_limit_gb REAL NOT NULL DEFAULT 0.25,
  bandwidth_limit_gb REAL NOT NULL DEFAULT 50,
  backup_enabled INTEGER NOT NULL DEFAULT 1 CHECK (backup_enabled IN (0, 1)),
  auto_renew INTEGER NOT NULL DEFAULT 0 CHECK (auto_renew IN (0, 1)),
  auto_renew_consent_at TEXT,
  expiry_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  granted_by_owner_id TEXT NOT NULL,
  granted_by_owner_email TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (hosting_account_id) REFERENCES tenant_hosting_accounts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_owner_hosting_grants_customer
  ON owner_hosting_grants(customer_user_id, status);

CREATE INDEX IF NOT EXISTS idx_owner_hosting_grants_website
  ON owner_hosting_grants(website_id, status);

CREATE INDEX IF NOT EXISTS idx_owner_hosting_grants_expiry
  ON owner_hosting_grants(expiry_date);
