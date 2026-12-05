-- ============================================================================
-- Migration 0046: Customer Backup Logs
-- Strictly additive. Creates backup_logs table for tracking backup/restore
-- operations. No existing tables modified. No destructive operations.
-- Actual backup file storage requires R2 bucket (not yet configured in
-- wrangler.toml). This migration only creates the metadata/logging table.
-- ============================================================================

CREATE TABLE IF NOT EXISTS backup_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  operation TEXT NOT NULL DEFAULT 'backup'
    CHECK (operation IN ('backup', 'restore')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'failed')),
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  size_bytes INTEGER,
  backup_data_json TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_backup_logs_website
  ON backup_logs(website_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_backup_logs_owner
  ON backup_logs(owner_id, started_at DESC);
