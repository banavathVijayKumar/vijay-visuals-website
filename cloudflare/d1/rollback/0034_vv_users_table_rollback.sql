-- Rollback for additive migration 0034 (local/preview safety only)
-- Drops the vv_users table and its indexes. Safe because vv_users is a
-- mirror table: Supabase Auth remains authoritative and can repopulate it.

DROP INDEX IF EXISTS idx_vv_users_role_status;
DROP INDEX IF EXISTS idx_vv_users_email;
DROP INDEX IF EXISTS idx_vv_users_auth_subject;
DROP TABLE IF EXISTS vv_users;
