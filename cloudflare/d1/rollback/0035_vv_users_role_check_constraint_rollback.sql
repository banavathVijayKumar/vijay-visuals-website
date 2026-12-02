-- ============================================================================
-- VIJAY VISUALS — D1 ROLLBACK 0035: VV_USERS ROLE CHECK CONSTRAINT
-- DOCUMENTED NO-OP — NEVER DROPS vv_users, NEVER DELETES USER RECORDS
-- PREVIEW ONLY. DO NOT APPLY TO PRODUCTION.
--
-- PURPOSE: Rollback for migration 0035 (vv_users.role CHECK constraint widening).
--
-- SAFETY RATIONALE:
--   Narrowing the CHECK constraint back to CHECK (role IN ('customer','admin'))
--   AFTER rows with roles business_owner, staff, or delivery_partner exist would
--   either:
--     (a) Fail with a CHECK constraint violation, or
--     (b) Require deleting or modifying those user rows (DATA DESTRUCTION).
--
--   Since vv_users is a mirror of Supabase Auth and its rows must be preserved,
--   there is no safe automated rollback that narrows the CHECK constraint.
--   This rollback is a documented NO-OP.
--
-- ROLLBACK PROCEDURE (manual, Owner-approved only):
--   1. Audit vv_users for any rows with role IN ('business_owner','staff','delivery_partner').
--   2. If any such rows exist, they must be migrated back to 'customer' or 'admin'
--      in Supabase Auth (authoritative) and D1 mirror before narrowing.
--   3. Only after zero non-customer/non-admin rows remain, the CHECK constraint
--      can be narrowed via the same D1 limitation path as migration 0035 (i.e.,
--      not automatable; requires Owner-approved manual D1 operation).
--   4. Never execute DROP TABLE vv_users. Never delete user records.
-- ============================================================================

-- PRE-ROLLBACK VALIDATION (read-only)
SELECT id, auth_subject, email, role, status
FROM vv_users
WHERE role NOT IN ('customer', 'admin')
ORDER BY id;

-- If the above returns any rows, narrowing is unsafe. Stop and contact Owner.

-- NO EXECUTABLE DDL — intentionally empty.
-- DROP TABLE vv_users is NEVER executed here.
-- DELETE FROM vv_users is NEVER executed here.
-- ALTER TABLE to narrow CHECK is NOT automatable in D1.

-- POST-ROLLBACK VALIDATION (read-only)
SELECT id, auth_subject, email, role, status
FROM vv_users
ORDER BY id;

PRAGMA foreign_key_check;

-- ============================================================================
-- END OF ROLLBACK 0035 (DOCUMENTED NO-OP)
-- ============================================================================
