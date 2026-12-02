-- ============================================================================
-- ADDITIVE MIGRATION 0031 — EXPLICIT GST REGISTRATION STATUS
-- Preview/local only until separately authorized. No GSTIN, rate or approval is
-- invented. Existing ledgers and historical orders are not rewritten.
-- ============================================================================

-- Platform-owned singleton. Vijay Visuals status is never stored in a tenant row.
CREATE TABLE IF NOT EXISTS platform_tax_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  registration_status TEXT NOT NULL DEFAULT 'NOT_REGISTERED'
    CHECK (registration_status IN ('NOT_REGISTERED', 'REGISTERED')),
  tax_rate_percent REAL NOT NULL DEFAULT 0 CHECK (tax_rate_percent >= 0 AND tax_rate_percent <= 28),
  gstin TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO platform_tax_settings
  (id, registration_status, tax_rate_percent, gstin, updated_by)
VALUES (1, 'NOT_REGISTERED', 0, '', 'system_default');

-- Tenant/seller status is per website. Default is NOT_REGISTERED; an existing
-- tax_registration_id is never used to infer REGISTERED status.
ALTER TABLE tenant_global_settings
  ADD COLUMN tax_registration_status TEXT NOT NULL DEFAULT 'NOT_REGISTERED'
    CHECK (tax_registration_status IN ('NOT_REGISTERED', 'REGISTERED'));

-- Orders snapshot the status and identity used at purchase time so later
-- configuration changes never rewrite a historical document.
ALTER TABLE store_orders
  ADD COLUMN tax_snapshot_json TEXT NOT NULL DEFAULT '';
