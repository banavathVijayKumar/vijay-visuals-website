-- ============================================================================
-- VIJAY VISUALS — D1 MIGRATION 0034: VV_USERS TABLE (ADDITIVE, IDEMPOTENT)
-- STRICTLY ADDITIVE — PREVIEW ONLY. DO NOT APPLY TO PRODUCTION.
-- The vv_users table already exists on remote Preview D1 (provisioned outside
-- numbered migrations). This migration matches the existing remote schema
-- exactly: NOT NULL constraints, CHECK constraints on role/status, and
-- CURRENT_TIMESTAMP defaults. Idempotent via CREATE TABLE IF NOT EXISTS;
-- safe to re-run. Never drops or rewrites existing rows — vv_users is a
-- mirror of Supabase Auth and its 8 existing rows are preserved.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- Canonical D1 user mirror. Supabase Auth stays authoritative; vv_users is a
-- read/write mirror used by Cloudflare Pages Functions for suspension checks,
-- role lookups, and session synchronization. No secrets are stored here.
CREATE TABLE IF NOT EXISTS vv_users (
  id TEXT PRIMARY KEY,
  auth_provider TEXT NOT NULL DEFAULT 'supabase',
  auth_subject TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Index for authentication lookups by Supabase subject (used by requireUser).
-- Note: auth_subject already has a UNIQUE constraint (autoindex exists on
-- remote); this named index is explicit and redundant with that autoindex.
CREATE INDEX IF NOT EXISTS idx_vv_users_auth_subject ON vv_users(auth_subject);

-- Index for email-based identity inspection (used by OTP verification).
CREATE INDEX IF NOT EXISTS idx_vv_users_email ON vv_users(LOWER(email));

-- Index for owner/customer listing by role (used by admin dashboards).
CREATE INDEX IF NOT EXISTS idx_vv_users_role_status ON vv_users(role, status);
