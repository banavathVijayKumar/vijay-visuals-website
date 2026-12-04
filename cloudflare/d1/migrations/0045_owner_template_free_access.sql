-- ============================================================================
-- Migration 0045: Owner Template Free Access, Demos, Delivery Jobs
-- Strictly additive. No existing tables modified. No destructive operations.
-- ============================================================================

-- Owner's customized template versions (draft saves, multiple versions per template).
-- Owner never pays for template access. customer_selling_price_inr is the price
-- the owner charges the customer, not what the owner pays.
CREATE TABLE IF NOT EXISTS owner_template_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  version_name TEXT NOT NULL DEFAULT 'Untitled Version',
  website_json TEXT NOT NULL DEFAULT '{}',
  customer_selling_price_inr INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_owner_template_versions_owner
  ON owner_template_versions(owner_id, template_id, status);

CREATE INDEX IF NOT EXISTS idx_owner_template_versions_template
  ON owner_template_versions(template_id, status);

-- Customer delivery jobs: owner-customer delivery workflow with payment/delivery states.
-- Payment states: pending, received. Delivery states: pending, delivered.
-- Never marks pending money as received without an authorized, auditable action.
CREATE TABLE IF NOT EXISTS customer_delivery_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  version_id INTEGER,
  quoted_amount_inr INTEGER NOT NULL DEFAULT 0,
  gst_percent INTEGER NOT NULL DEFAULT 0,
  gst_amount_inr INTEGER NOT NULL DEFAULT 0,
  discount_inr INTEGER NOT NULL DEFAULT 0,
  final_payable_inr INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT '',
  payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'received')),
  delivery_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (delivery_status IN ('pending', 'delivered')),
  agreed_amount_inr INTEGER NOT NULL DEFAULT 0,
  due_date TEXT,
  payment_received_by TEXT,
  payment_received_at TEXT,
  payment_reference TEXT,
  delivery_evidence TEXT,
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  customer_authorized INTEGER NOT NULL DEFAULT 0 CHECK (customer_authorized IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_customer_delivery_jobs_owner
  ON customer_delivery_jobs(owner_id, payment_status, delivery_status);

CREATE INDEX IF NOT EXISTS idx_customer_delivery_jobs_customer
  ON customer_delivery_jobs(customer_id, delivery_status);

-- Template demo configuration: owner-controlled demo activation per template.
-- Demos are client-side rendered from TEMPLATES_DATA; this table only gates
-- public visibility. No customer prices are activated just to make demos visible.
CREATE TABLE IF NOT EXISTS template_demo_config (
  template_id TEXT PRIMARY KEY,
  demo_active INTEGER NOT NULL DEFAULT 0 CHECK (demo_active IN (0, 1)),
  demo_slug TEXT NOT NULL DEFAULT '',
  demo_website_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Backfill demo config for all 36 tpl-* templates from subscription_plans.
-- All start inactive; owner activates demos individually via PATCH endpoint.
INSERT OR IGNORE INTO template_demo_config (template_id, demo_active, demo_slug, updated_at)
SELECT
  SUBSTR(code, 5),
  0,
  '',
  datetime('now')
FROM subscription_plans
WHERE code LIKE 'tpl-%';
