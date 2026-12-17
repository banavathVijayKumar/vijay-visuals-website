-- ============================================================================
-- Migration 0053: Refund Policy Approval Record
-- Additive only. No existing table, row, entitlement or payment is modified.
-- Records genuine Owner approval of the refund/cancellation policy with
-- policy hash, timestamp, Owner identity and audit trail.
-- ============================================================================

CREATE TABLE IF NOT EXISTS refund_policy_approvals (
  id TEXT PRIMARY KEY,
  policy_version TEXT NOT NULL,
  policy_hash TEXT NOT NULL,
  policy_title TEXT NOT NULL DEFAULT '',
  approved_by_user_id TEXT NOT NULL,
  approved_by_email TEXT NOT NULL,
  approved_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  revoked_at TEXT,
  revoked_by_user_id TEXT,
  revoked_by_email TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_refund_policy_approvals_active_hash
  ON refund_policy_approvals(policy_hash) WHERE is_active = 1;

CREATE INDEX IF NOT EXISTS idx_refund_policy_approvals_active_lookup
  ON refund_policy_approvals(is_active, approved_at DESC);

CREATE INDEX IF NOT EXISTS idx_refund_policy_approvals_owner
  ON refund_policy_approvals(approved_by_email, approved_at DESC);
