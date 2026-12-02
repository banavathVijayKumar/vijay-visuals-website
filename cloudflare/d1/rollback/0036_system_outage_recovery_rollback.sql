-- ============================================================================
-- VIJAY VISUALS — ROLLBACK FOR MIGRATION 0036 (SYSTEM OUTAGE RECOVERY TABLES)
-- Additive rollback: drops only the tables created by migration 0036.
-- ============================================================================

DROP TABLE IF EXISTS payment_reconciliation_queue;
DROP TABLE IF EXISTS system_incident;
DROP TABLE IF EXISTS api_failure_log;
