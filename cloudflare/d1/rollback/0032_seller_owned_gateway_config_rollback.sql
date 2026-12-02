-- Rollback for 0032_seller_owned_gateway_config.sql (local/Preview only).
DROP TABLE IF EXISTS seller_owned_gateways;
DELETE FROM d1_migrations WHERE name = '0032_seller_owned_gateway_config.sql';
