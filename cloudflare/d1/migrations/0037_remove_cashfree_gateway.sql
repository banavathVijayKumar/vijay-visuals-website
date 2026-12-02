-- ============================================================================
-- VIJAY VISUALS - D1 MIGRATION 0037: CASHFREE REMOVAL
-- Deletes the five audited unpaid/failed legacy attempts and removes
-- Cashfree runtime objects. No archival table is created.
-- ============================================================================

DELETE FROM platform_payments
WHERE (
  razorpay_order_id LIKE 'cf_%'
  OR LOWER(TRIM(COALESCE(notes_json, ''))) LIKE '%cashfree%'
)
AND status IN ('created', 'failed');

DELETE FROM cashfree_payments;

DROP TRIGGER IF EXISTS trg_cashfree_settlements_require_idempotency_key;
DROP TRIGGER IF EXISTS trg_cashfree_settlements_keep_idempotency_key;

DROP INDEX IF EXISTS idx_cashfree_payments_user;
DROP INDEX IF EXISTS idx_cashfree_payments_website;
DROP INDEX IF EXISTS idx_cashfree_payments_status;
DROP INDEX IF EXISTS idx_cashfree_payments_session;
DROP INDEX IF EXISTS idx_cf_settlements_website;
DROP INDEX IF EXISTS idx_cf_settlements_order;
DROP INDEX IF EXISTS idx_cf_settlements_status;
DROP INDEX IF EXISTS idx_cf_settlements_idempotency_key;

DROP TABLE IF EXISTS cashfree_seller_settlements;
DROP TABLE IF EXISTS cashfree_payments;
DROP TABLE IF EXISTS seller_owned_gateways;
DROP TABLE IF EXISTS legacy_cashfree_payments_archive;
DROP TABLE IF EXISTS legacy_cashfree_seller_settlements_archive;
DROP TABLE IF EXISTS legacy_cashfree_proposal_refs_archive;

ALTER TABLE platform_proposals DROP COLUMN cashfree_order_id;

UPDATE subscription_plans
SET features_json = REPLACE(REPLACE(features_json, 'Cashfree', 'Razorpay'), 'cashfree', 'razorpay')
WHERE LOWER(features_json) LIKE '%cashfree%';
