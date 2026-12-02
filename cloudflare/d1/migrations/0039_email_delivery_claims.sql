-- ============================================================================
-- VIJAY VISUALS — D1 MIGRATION 0039: EMAIL DELIVERY CLAIMS
-- STRICTLY ADDITIVE — PREVIEW ONLY. DO NOT APPLY TO PRODUCTION.
-- Atomic, durable idempotency for keyed transactional emails. A claim row is
-- unique per idempotency key; only the worker that owns the current claim token
-- may contact the provider. Failed claims remain retryable, and a stalled claim
-- can be reclaimed after the short timeout below.
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS email_delivery_claims (
  idempotency_key TEXT PRIMARY KEY,
  recipient_contact TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'claimed'
    CHECK (status IN ('claimed', 'sent', 'failed')),
  claim_token TEXT NOT NULL DEFAULT '',
  claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_email_delivery_claims_status
  ON email_delivery_claims(status, claimed_at);
