-- ============================================================================
-- VIJAY VISUALS — D1 MIGRATION 0050: GMAIL PROVIDER VERIFICATION CACHE
-- STRICTLY ADDITIVE — PREVIEW ONLY. DO NOT APPLY TO PRODUCTION.
-- Stores only safe, non-secret verification metadata for the Gmail OAuth
-- sender. The refresh token itself is never stored; token_fingerprint is a
-- truncated SHA-256 used only to invalidate the cache when the token changes.
-- Idempotent via CREATE TABLE IF NOT EXISTS; safe to re-run. The runtime
-- adapter also creates this table lazily on first check.
-- ============================================================================

CREATE TABLE IF NOT EXISTS gmail_provider_health_checks (
  provider TEXT PRIMARY KEY,
  ok INTEGER NOT NULL DEFAULT 0,
  sender_verified INTEGER NOT NULL DEFAULT 0,
  failure TEXT NOT NULL DEFAULT '',
  http_status INTEGER,
  error_description TEXT NOT NULL DEFAULT '',
  token_shape TEXT NOT NULL DEFAULT '',
  token_fingerprint TEXT NOT NULL DEFAULT '',
  client_project TEXT NOT NULL DEFAULT '',
  checked_at TEXT NOT NULL,
  checked_at_epoch INTEGER NOT NULL
);
