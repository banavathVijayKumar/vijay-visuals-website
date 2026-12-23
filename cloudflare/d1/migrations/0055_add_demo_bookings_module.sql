-- ============================================================================
-- VIJAY VISUALS — Migration 0055: Add demo-bookings to saas_tenant_modules
-- ============================================================================
-- SQLite does not support ALTER TABLE to modify CHECK constraints.
-- This migration performs a safe table rebuild preserving all existing rows,
-- indexes, foreign keys, and constraints.
-- D1 does not support BEGIN/COMMIT in SQL API; each statement auto-commits.

-- Create SaaS tenants anchor table if absent so foreign keys on saas_* tables resolve cleanly
CREATE TABLE IF NOT EXISTS tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tenants_owner ON tenants(owner_id);

-- Create new table with 'demo-bookings' added to CHECK constraint
CREATE TABLE IF NOT EXISTS saas_tenant_modules_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  module_code TEXT NOT NULL CHECK (module_code IN (
    'vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'website-builder', 'demo-bookings'
  )),
  is_enabled INTEGER NOT NULL DEFAULT 0 CHECK (is_enabled IN (0, 1)),
  subscribed_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tenant_id, module_code),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

-- Copy all existing data (preserves every row)
INSERT OR IGNORE INTO saas_tenant_modules_new (id, tenant_id, module_code, is_enabled, subscribed_at, updated_at)
SELECT id, tenant_id, module_code, is_enabled, subscribed_at, updated_at FROM saas_tenant_modules;

-- Drop old table
DROP TABLE IF EXISTS saas_tenant_modules;

-- Rename new table to original name
ALTER TABLE saas_tenant_modules_new RENAME TO saas_tenant_modules;

-- Recreate indexes
CREATE INDEX IF NOT EXISTS idx_saas_tenant_modules_tenant ON saas_tenant_modules(tenant_id);
