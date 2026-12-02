-- ============================================================================
-- VIJAY VISUALS — D1 MIGRATION 0035: VV_USERS ROLE CONSTRAINT VALIDATION
-- PREVIEW ONLY. DO NOT APPLY TO PRODUCTION.
-- ============================================================================
-- PURPOSE: Validate that the vv_users.role CHECK constraint remains
--   CHECK (role IN ('customer','admin'))
--   — Only customer and admin roles are permitted in D1.
--   — Supabase profiles.role remains authoritative for Owner/Super Admin.
--   — No widening, no weakening, no data destruction.
--
-- SECURITY: This migration intentionally does NOT widen the CHECK constraint.
--   Privileged roles (platform_owner, super_admin, business_owner, staff,
--   delivery_partner) are managed in Supabase profiles and separate tenant
--   tables, never in vv_users.role. Widening the D1 constraint would allow
--   privileged roles to be written directly to D1, bypassing Supabase authority.
--
-- This migration is idempotent and read-only: it confirms the existing
-- constraint without modifying the table or destroying any data.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- VALIDATION: Confirm the current CHECK constraint on vv_users.role
-- Only 'customer' and 'admin' are permitted. No other roles.
-- ---------------------------------------------------------------------------
SELECT sql FROM sqlite_master
WHERE type = 'table' AND name = 'vv_users';

-- ---------------------------------------------------------------------------
-- VALIDATION: Confirm foreign_keys is enforced (expected: ON)
-- ---------------------------------------------------------------------------
PRAGMA foreign_keys;

-- ---------------------------------------------------------------------------
-- VALIDATION: Confirm FK integrity on vv_users and its child tables
-- ---------------------------------------------------------------------------
PRAGMA foreign_key_check;

-- ============================================================================
-- END OF MIGRATION 0035 (VALIDATION ONLY — NO EXECUTABLE DDL)
-- ============================================================================
