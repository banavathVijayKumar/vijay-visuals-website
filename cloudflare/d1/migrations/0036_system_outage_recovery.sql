-- ============================================================================
-- VIJAY VISUALS — MIGRATION 0036: SYSTEM OUTAGE RECOVERY TABLES
-- Tracks API failures, outage detection, and incident status for disaster recovery.
-- Additive only: CREATE TABLE IF NOT EXISTS. No DROP, no data-destructive DDL.
-- ============================================================================

-- API failure log: records every failed external/API call for outage detection
CREATE TABLE IF NOT EXISTS api_failure_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'GET',
  status_code INTEGER,
  error_message TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'unknown',
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  occurred_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  resolution_note TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_api_failure_log_endpoint ON api_failure_log(endpoint, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_failure_log_provider ON api_failure_log(provider, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_failure_log_unresolved ON api_failure_log(occurred_at DESC) WHERE resolved_at IS NULL;

-- System incident log: tracks declared outages and recovery actions
CREATE TABLE IF NOT EXISTS system_incident (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  incident_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','mitigated','resolved','postmortem')),
  detected_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  affected_systems TEXT NOT NULL DEFAULT '[]',
  recovery_action TEXT NOT NULL DEFAULT '',
  owner_notified INTEGER NOT NULL DEFAULT 0 CHECK (owner_notified IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_system_incident_status ON system_incident(status, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_incident_id ON system_incident(incident_id);

-- Payment reconciliation queue: tracks successful payments with incomplete orders
CREATE TABLE IF NOT EXISTS payment_reconciliation_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  amount_inr INTEGER NOT NULL CHECK (amount_inr >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reconciled','skipped','manual_review')),
  detected_at TEXT NOT NULL DEFAULT (datetime('now')),
  reconciled_at TEXT,
  reconciliation_note TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_queue_status ON payment_reconciliation_queue(status, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_queue_payment ON payment_reconciliation_queue(payment_id);
