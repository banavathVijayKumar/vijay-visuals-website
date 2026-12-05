-- ============================================================================
-- VIJAY VISUALS - D1 MIGRATION 0037_RECONCILE: CACHFREE REMOVAL RECONCILIATION
-- 
-- PURPOSE: Reconcile the migration history divergence between Production and RC
-- regarding Cashfree removal.
--
-- BACKGROUND:
-- - Production applied: 0037_remove_cashfree_gateway.sql (destructive, drops tables)
-- - RC contains:       0037_cashfree_runtime_retirement_preserve_history.sql (non-destructive placeholder)
-- - Preview has both applied (incorrectly)
--
-- RECONCILIATION STRATEGY:
-- This migration is a no-op on all environments. It exists solely to:
-- 1. Acknowledge the historical divergence in the migration ledger
-- 2. Provide a single, canonical migration at sequence 0037 that can be
--    referenced by subsequent migrations (0038+)
-- 3. Ensure no destructive operations are re-attempted
-- 4. Maintain migration chain continuity for 0038+
--
-- The actual Cashfree cleanup was completed by the Production 0037 migration.
-- Cashfree runtime code, UI, and configuration have been removed from the
-- application layer. Historical payment records were deleted per the
-- original destructive migration (Production decision).
--
-- No SQL statements needed - this is a ledger reconciliation marker only.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- Verify Cashfree runtime tables are absent (should be true on Production)
-- These SELECTs will return empty results if tables were properly dropped
-- SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%cashfree%';

-- Verify seller_owned_gateways is absent
-- SELECT name FROM sqlite_master WHERE type='table' AND name='seller_owned_gateways';

-- Verify platform_proposals has no cashfree_order_id column
-- PRAGMA table_info(platform_proposals);

-- Migration ledger entry will be inserted by D1 migration system
-- No data changes performed by this reconciliation migration.
