-- Rollback for additive migration 0031. Does not restore historical snapshots
-- or alter any payment/order amounts. Apply only with explicit authorization.
DROP TABLE IF EXISTS platform_tax_settings;
ALTER TABLE tenant_global_settings DROP COLUMN tax_registration_status;
ALTER TABLE store_orders DROP COLUMN tax_snapshot_json;

-- Wrangler records applied migrations in d1_migrations. Remove this row so a
-- repaired Preview/local database can apply 0031 again; without it,
-- `migrations list` reports no pending migration while the schema is rolled back.
DELETE FROM d1_migrations
WHERE name = '0031_gst_registration_status.sql';
