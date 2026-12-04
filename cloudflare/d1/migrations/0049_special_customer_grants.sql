-- ============================================================================
-- Migration 0049: Special Customer / Friend Free Access grants
-- Platform Owner can grant complimentary package/template access to verified customers.
-- No fake payments, no Razorpay transactions. Uses entitlement_type = 'owner_comp'.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- Special customer grants tracking table
CREATE TABLE IF NOT EXISTS special_customer_grants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entitlement_id INTEGER NOT NULL,
  customer_user_id TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  granted_by_owner_id TEXT NOT NULL,
  granted_by_owner_email TEXT NOT NULL,
  plan_code TEXT NOT NULL,
  template_id TEXT,
  access_type TEXT NOT NULL CHECK (access_type IN ('package', 'template', 'both')),
  duration_months INTEGER,
  is_lifetime INTEGER NOT NULL DEFAULT 0,
  expiry_date TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked')),
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT,
  revoked_by TEXT,
  FOREIGN KEY (entitlement_id) REFERENCES tenant_lifetime_entitlements(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_code) REFERENCES subscription_plans(code)
);

CREATE INDEX IF NOT EXISTS idx_special_customer_grants_customer ON special_customer_grants(customer_user_id);
CREATE INDEX IF NOT EXISTS idx_special_customer_grants_entitlement ON special_customer_grants(entitlement_id);
CREATE INDEX IF NOT EXISTS idx_special_customer_grants_status ON special_customer_grants(status);
CREATE INDEX IF NOT EXISTS idx_special_customer_grants_expiry ON special_customer_grants(expiry_date);

-- Grant history table for audit trail
CREATE TABLE IF NOT EXISTS special_customer_grant_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grant_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('granted', 'renewed', 'extended', 'revoked', 'expired')),
  previous_status TEXT,
  new_status TEXT,
  performed_by_owner_id TEXT NOT NULL,
  performed_by_owner_email TEXT NOT NULL,
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (grant_id) REFERENCES special_customer_grants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_special_customer_grant_history_grant ON special_customer_grant_history(grant_id);
CREATE INDEX IF NOT EXISTS idx_special_customer_grant_history_created ON special_customer_grant_history(created_at);