-- ============================================================================
-- VIJAY VISUALS — D1 MIGRATION 0059: MASTER PLATFORM OWNER IDENTITY SYNC & TENANTS
-- Non-destructive & idempotent:
-- 1. Ensures the SaaS `tenants` table exists cleanly for foreign-key parity.
-- 2. Aligns the singleton `platform_owner` full_name to 'Vijay kumar Banavath'.
-- 3. Ensures the official Platform Owner's `vv_users` record never remains
--    assigned an accidental `'customer'` role (`role = 'admin'`, `status = 'active'`).
-- Safe for both Preview and Production because all updates resolve the active
-- singleton row in `platform_owner` dynamically without overwriting UUIDs across
-- environments.
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tenants_owner ON tenants(owner_id);

UPDATE platform_owner
SET full_name = 'Vijay kumar Banavath',
    updated_at = datetime('now')
WHERE singleton_id = 1
  AND LOWER(email) = 'vk66278@gmail.com';

UPDATE vv_users
SET role = 'admin',
    status = 'active',
    full_name = COALESCE(NULLIF(TRIM(full_name), ''), 'Vijay kumar Banavath'),
    updated_at = datetime('now')
WHERE (
  id IN (SELECT user_id FROM platform_owner WHERE singleton_id = 1 AND status = 'active')
  OR auth_subject IN (SELECT user_id FROM platform_owner WHERE singleton_id = 1 AND status = 'active')
  OR LOWER(email) = 'vk66278@gmail.com'
)
  AND (role <> 'admin' OR status <> 'active');
