-- ============================================================================
-- Migration 0047: Add 'owner_comp' entitlement type for Platform Owner
-- complimentary template access (CineBharat Premium standalone).
--
-- Strictly additive data change: no existing rows modified or deleted.
-- SQLite does not support ALTER TABLE to modify a CHECK constraint, so the
-- tenant_lifetime_entitlements table is recreated with the expanded CHECK
-- constraint and all existing rows are preserved.
-- ============================================================================

PRAGMA foreign_keys = OFF;

-- 1. Create the new table with the expanded CHECK constraint.
CREATE TABLE IF NOT EXISTS tenant_lifetime_entitlements_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  plan_code TEXT NOT NULL,
  entitlement_type TEXT NOT NULL
    CHECK (entitlement_type IN ('free_start', 'one_time_purchase', 'owner_comp')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked')),
  source TEXT NOT NULL DEFAULT 'manual',
  source_reference TEXT NOT NULL DEFAULT '',
  payment_reference TEXT NOT NULL DEFAULT '',
  acquired_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE,
  FOREIGN KEY (plan_code) REFERENCES subscription_plans(code)
);

-- 2. Copy all existing rows.
INSERT INTO tenant_lifetime_entitlements_new
  (id, website_id, owner_id, plan_code, entitlement_type, status, source,
   source_reference, payment_reference, acquired_at, created_at, updated_at)
SELECT
  id, website_id, owner_id, plan_code, entitlement_type, status, source,
  source_reference, payment_reference, acquired_at, created_at, updated_at
FROM tenant_lifetime_entitlements;

-- 3. Drop the old table.
DROP TABLE tenant_lifetime_entitlements;

-- 4. Rename the new table.
ALTER TABLE tenant_lifetime_entitlements_new RENAME TO tenant_lifetime_entitlements;

-- 5. Recreate indexes.
CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_lifetime_free_owner
  ON tenant_lifetime_entitlements(owner_id)
  WHERE entitlement_type = 'free_start';

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_lifetime_purchase_website
  ON tenant_lifetime_entitlements(website_id)
  WHERE entitlement_type = 'one_time_purchase' AND status = 'active';

CREATE INDEX IF NOT EXISTS idx_tenant_lifetime_lookup
  ON tenant_lifetime_entitlements(website_id, owner_id, status);

CREATE INDEX IF NOT EXISTS idx_tenant_lifetime_owner
  ON tenant_lifetime_entitlements(owner_id, entitlement_type, status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_lifetime_payment_reference
  ON tenant_lifetime_entitlements(payment_reference)
  WHERE payment_reference <> '';

PRAGMA foreign_keys = ON;
