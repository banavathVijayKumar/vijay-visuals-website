-- Rollback for additive migration 0033 (local/preview safety only)
DROP TABLE IF EXISTS service_renewal_history;
DROP TABLE IF EXISTS owner_commission_ledger;
DROP TABLE IF EXISTS reseller_service_orders;
DROP TABLE IF EXISTS tenant_hosting_accounts;
DROP TABLE IF EXISTS tenant_domain_reseller_meta;
DROP TABLE IF EXISTS domain_registrant_profiles;
DROP TABLE IF EXISTS hosting_plans_catalog;
DROP TABLE IF EXISTS reseller_commission_rules;
DROP TABLE IF EXISTS reseller_provider_configs;
