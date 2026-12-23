-- 0060_create_tenants_if_missing.sql
-- Additive, idempotent creation of the tenants table referenced by 0054/0055 FKs.
-- Safe for both Preview and Production: CREATE TABLE IF NOT EXISTS only.
CREATE TABLE IF NOT EXISTS tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
