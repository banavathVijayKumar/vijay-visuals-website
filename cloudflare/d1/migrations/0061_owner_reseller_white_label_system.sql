-- ============================================================================
-- VIJAY VISUALS — Migration 0061: Owner Website Reseller & White-Label System
-- Additive only. Preserves all existing tables, rows, and payment records.
-- Supports Owner website creation/resale pricing, cost/margin calculation,
-- explicit auto-renew consent, genuine post-payment invoices, and per-website
-- customer editing & publishing access governance.
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS owner_reseller_deals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_number TEXT NOT NULL UNIQUE,
  website_id TEXT NOT NULL UNIQUE,
  customer_user_id TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  template_id TEXT NOT NULL DEFAULT 'starter',
  package_name TEXT NOT NULL DEFAULT 'Custom Website Package',
  billing_cycle TEXT NOT NULL DEFAULT 'one_time'
    CHECK (billing_cycle IN ('one_time', 'monthly', 'yearly')),
  base_package_inr INTEGER NOT NULL DEFAULT 0,
  design_charge_inr INTEGER NOT NULL DEFAULT 0,
  development_charge_inr INTEGER NOT NULL DEFAULT 0,
  domain_charge_inr INTEGER NOT NULL DEFAULT 0,
  hosting_charge_inr INTEGER NOT NULL DEFAULT 0,
  maintenance_charge_inr INTEGER NOT NULL DEFAULT 0,
  addons_json TEXT NOT NULL DEFAULT '[]',
  addons_total_inr INTEGER NOT NULL DEFAULT 0,
  discount_inr INTEGER NOT NULL DEFAULT 0,
  selling_price_inr INTEGER NOT NULL DEFAULT 0,
  actual_domain_cost_inr INTEGER NOT NULL DEFAULT 0,
  actual_hosting_cost_inr INTEGER NOT NULL DEFAULT 0,
  estimated_margin_inr INTEGER NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'complimentary'
    CHECK (payment_mode IN ('complimentary', 'razorpay', 'manual_external')),
  payment_status TEXT NOT NULL DEFAULT 'complimentary'
    CHECK (payment_status IN ('complimentary', 'unpaid', 'order_created', 'paid', 'suspended', 'refunded')),
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  platform_payment_id INTEGER,
  auto_renew INTEGER NOT NULL DEFAULT 0 CHECK (auto_renew IN (0, 1)),
  auto_renew_consent_at TEXT,
  auto_renew_consent_note TEXT NOT NULL DEFAULT '',
  renewal_date TEXT,
  expiry_date TEXT,
  customer_edit_access INTEGER NOT NULL DEFAULT 1 CHECK (customer_edit_access IN (0, 1)),
  customer_publish_permission INTEGER NOT NULL DEFAULT 1 CHECK (customer_publish_permission IN (0, 1)),
  deal_status TEXT NOT NULL DEFAULT 'active'
    CHECK (deal_status IN ('draft', 'active', 'suspended', 'revoked')),
  notes TEXT NOT NULL DEFAULT '',
  created_by_owner_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_owner_reseller_deals_customer
  ON owner_reseller_deals(customer_user_id, deal_status);

CREATE INDEX IF NOT EXISTS idx_owner_reseller_deals_email
  ON owner_reseller_deals(LOWER(customer_email));

CREATE INDEX IF NOT EXISTS idx_owner_reseller_deals_payment
  ON owner_reseller_deals(payment_status, deal_status);

CREATE TABLE IF NOT EXISTS owner_reseller_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  deal_id INTEGER NOT NULL,
  website_id TEXT NOT NULL,
  customer_user_id TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  platform_payment_id INTEGER UNIQUE,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  subtotal_inr INTEGER NOT NULL DEFAULT 0,
  discount_inr INTEGER NOT NULL DEFAULT 0,
  gst_percent REAL NOT NULL DEFAULT 0,
  gst_amount_inr INTEGER NOT NULL DEFAULT 0,
  total_inr INTEGER NOT NULL DEFAULT 0,
  line_items_json TEXT NOT NULL DEFAULT '[]',
  payment_method TEXT NOT NULL DEFAULT 'razorpay',
  external_receipt_ref TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'refunded')),
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (deal_id) REFERENCES owner_reseller_deals(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_owner_reseller_invoices_deal
  ON owner_reseller_invoices(deal_id, issued_at DESC);

CREATE INDEX IF NOT EXISTS idx_owner_reseller_invoices_customer
  ON owner_reseller_invoices(customer_user_id, issued_at DESC);
