-- ============================================================================
-- Migration 0056: SaaS trial + module subscription entitlement records
-- Additive only. Preserves all existing data/tables.
-- ============================================================================
PRAGMA foreign_keys = ON;

-- One-time 7-day trial per authenticated owner/customer (server-enforced).
CREATE TABLE IF NOT EXISTS saas_trial_grants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_user_id TEXT NOT NULL UNIQUE,
  tenant_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked')),
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  consumed_at TEXT NOT NULL DEFAULT (datetime('now')),
  source TEXT NOT NULL DEFAULT 'self_service',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_trial_grants_tenant ON saas_trial_grants(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_saas_trial_grants_expiry ON saas_trial_grants(expires_at);

-- Paid/manual module subscription records (genuine verified payment activation only).
CREATE TABLE IF NOT EXISTS saas_module_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  owner_user_id TEXT NOT NULL,
  module_code TEXT NOT NULL,
  plan_code TEXT NOT NULL DEFAULT '',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly', 'one_time')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'cancelled', 'failed')),
  amount_inr INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  platform_payment_id INTEGER,
  razorpay_order_id TEXT NOT NULL DEFAULT '',
  razorpay_payment_id TEXT NOT NULL DEFAULT '',
  starts_at TEXT,
  ends_at TEXT,
  activated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_module_subscriptions_tenant ON saas_module_subscriptions(tenant_id, module_code, status);
CREATE INDEX IF NOT EXISTS idx_saas_module_subscriptions_owner ON saas_module_subscriptions(owner_user_id, status);
CREATE INDEX IF NOT EXISTS idx_saas_module_subscriptions_payment ON saas_module_subscriptions(platform_payment_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_saas_module_subscriptions_payment_active
  ON saas_module_subscriptions(platform_payment_id, module_code)
  WHERE platform_payment_id IS NOT NULL AND status = 'active';
