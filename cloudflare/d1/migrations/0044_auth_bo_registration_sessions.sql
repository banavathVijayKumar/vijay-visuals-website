-- ============================================================================
-- Migration 0044: BO registration session table (additive, idempotent)
-- Creates auth_bo_registration_sessions used by OTP send/resend/verify endpoints
-- for Business Owner dual OTP registration flow.
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS auth_bo_registration_sessions (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  sms_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_bo_registration_sessions_phone
  ON auth_bo_registration_sessions(phone, sms_verified);
CREATE INDEX IF NOT EXISTS idx_auth_bo_registration_sessions_email
  ON auth_bo_registration_sessions(email);
CREATE INDEX IF NOT EXISTS idx_auth_bo_registration_sessions_expires
  ON auth_bo_registration_sessions(expires_at);
