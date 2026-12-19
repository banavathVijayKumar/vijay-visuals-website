-- ============================================================================
-- Migration 0057: Owner-controlled SaaS recurring price configuration
-- Additive only. Preserves all existing data/tables.
--
-- Stores Owner-published monthly/yearly prices per eligible package.
-- A row with published=0 means the price is withdrawn from checkout.
-- plan_code is 'saas:<moduleCode>:<billingCycle>'. NULL resolution falls
-- back to the hardcoded defaults in functions/api/_saasPlans.ts.
-- ============================================================================
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS saas_price_config (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_code TEXT NOT NULL,
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  price_inr INTEGER NOT NULL CHECK (price_inr >= 0),
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1)),
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (module_code, billing_cycle)
);

CREATE INDEX IF NOT EXISTS idx_saas_price_config_module ON saas_price_config(module_code, billing_cycle, published);

-- Seed the hardcoded defaults as published so the catalog stays available.
INSERT OR IGNORE INTO saas_price_config (module_code, billing_cycle, price_inr, published)
VALUES ('vcard', 'monthly', 299, 1),
       ('vcard', 'yearly', 2999, 1),
       ('qr-loyalty', 'monthly', 499, 1),
       ('qr-loyalty', 'yearly', 4999, 1),
       ('restaurant-menu', 'monthly', 699, 1),
       ('restaurant-menu', 'yearly', 6999, 1),
       ('ai-reviews', 'monthly', 799, 1),
       ('ai-reviews', 'yearly', 7999, 1),
       ('demo-bookings', 'monthly', 599, 1),
       ('demo-bookings', 'yearly', 5999, 1);
