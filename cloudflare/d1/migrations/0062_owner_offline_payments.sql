-- ============================================================================
-- Migration 0059: Owner-controlled offline/manual payment records + audit
-- Additive only. Preserves existing Razorpay/platform_payments data.
--
-- Stores OWNER-recorded offline payments (cash/UPI/bank transfer/etc.).
-- No Razorpay IDs, no fake receipts, no fake webhooks.
-- Only owner-verified records may activate a paid entitlement.
-- Complimentary grants remain separate (special_customer_grants / owner_comp).
-- ============================================================================
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS offline_payment_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  plan_code TEXT NOT NULL DEFAULT '',
  plan_name TEXT NOT NULL DEFAULT '',
  expected_amount_inr INTEGER NOT NULL DEFAULT 0 CHECK (expected_amount_inr >= 0),
  amount_inr INTEGER NOT NULL CHECK (amount_inr > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  method TEXT NOT NULL CHECK (method IN ('cash', 'upi', 'google_pay', 'phonepe', 'bank_transfer', 'other')),
  payment_date TEXT NOT NULL,
  reference_number TEXT NOT NULL DEFAULT '',
  receipt_note TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  payment_kind TEXT NOT NULL DEFAULT 'full' CHECK (payment_kind IN ('full', 'partial')),
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'verified', 'rejected')),
  recorded_by_owner_id TEXT NOT NULL,
  recorded_by_owner_email TEXT NOT NULL DEFAULT '',
  verified_by_owner_id TEXT,
  verified_by_owner_email TEXT,
  verified_at TEXT,
  rejected_by_owner_id TEXT,
  rejected_by_owner_email TEXT,
  rejected_at TEXT,
  entitlement_id INTEGER,
  entitlement_activated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE,
  FOREIGN KEY (entitlement_id) REFERENCES tenant_lifetime_entitlements(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_offline_payment_records_owner ON offline_payment_records(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offline_payment_records_website ON offline_payment_records(website_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offline_payment_records_status ON offline_payment_records(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offline_payment_records_reference ON offline_payment_records(reference_number) WHERE reference_number <> '';

CREATE TABLE IF NOT EXISTS offline_payment_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('recorded', 'verified', 'rejected', 'entitlement_activated', 'corrected')),
  previous_status TEXT,
  new_status TEXT,
  performed_by_owner_id TEXT NOT NULL,
  performed_by_owner_email TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (payment_id) REFERENCES offline_payment_records(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_offline_payment_audit_payment ON offline_payment_audit(payment_id, created_at DESC);
