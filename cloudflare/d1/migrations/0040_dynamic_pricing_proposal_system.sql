-- ============================================================================
-- VIJAY VISUALS — MIGRATION 0040: DYNAMIC PRICING & PROPOSAL SYSTEM
-- STRICTLY ADDITIVE — NO DROP, NO DATA-DESTRUCTIVE DDL
-- Creates supporting tables for the centralized pricing engine and proposal builder.
-- Reuses existing tables: subscription_plans, platform_proposals, domain_pricing_config,
-- hosting_plans_catalog, website_templates, tenant_lifetime_entitlements, tenant_subscriptions.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Proposal versions — preserves every version when customer requests changes
CREATE TABLE IF NOT EXISTS proposal_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proposal_id INTEGER NOT NULL,
  version_number INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL DEFAULT '{}',
  base_package_inr INTEGER NOT NULL DEFAULT 0 CHECK (base_package_inr >= 0),
  template_add_on_inr INTEGER NOT NULL DEFAULT 0 CHECK (template_add_on_inr >= 0),
  domain_registration_inr INTEGER NOT NULL DEFAULT 0 CHECK (domain_registration_inr >= 0),
  hosting_inr INTEGER NOT NULL DEFAULT 0 CHECK (hosting_inr >= 0),
  add_ons_inr INTEGER NOT NULL DEFAULT 0 CHECK (add_ons_inr >= 0),
  discount_inr INTEGER NOT NULL DEFAULT 0 CHECK (discount_inr >= 0),
  taxable_subtotal_inr INTEGER NOT NULL DEFAULT 0 CHECK (taxable_subtotal_inr >= 0),
  gst_percent INTEGER NOT NULL DEFAULT 0 CHECK (gst_percent >= 0 AND gst_percent <= 28),
  gst_amount_inr INTEGER NOT NULL DEFAULT 0 CHECK (gst_amount_inr >= 0),
  final_payable_inr INTEGER NOT NULL DEFAULT 0 CHECK (final_payable_inr >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired', 'revised')),
  accepted_at TEXT,
  accepted_by_owner_id TEXT,
  accepted_by_customer_email TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (proposal_id) REFERENCES platform_proposals(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_proposal_versions_proposal ON proposal_versions(proposal_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_proposal_versions_status ON proposal_versions(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_proposal_versions_unique ON proposal_versions(proposal_id, version_number);

-- 2. Price snapshots — frozen price at proposal acceptance (for checkout verification)
CREATE TABLE IF NOT EXISTS price_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  snapshot_key TEXT NOT NULL UNIQUE,
  proposal_id INTEGER,
  proposal_version_id INTEGER,
  owner_id TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  package_code TEXT NOT NULL DEFAULT '',
  package_name TEXT NOT NULL DEFAULT '',
  template_id TEXT NOT NULL DEFAULT '',
  domain_extension TEXT NOT NULL DEFAULT '',
  domain_owned INTEGER NOT NULL DEFAULT 0 CHECK (domain_owned IN (0, 1)),
  hosting_plan_code TEXT NOT NULL DEFAULT '',
  add_on_codes_json TEXT NOT NULL DEFAULT '[]',
  coupon_code TEXT NOT NULL DEFAULT '',
  discount_inr INTEGER NOT NULL DEFAULT 0 CHECK (discount_inr >= 0),
  base_package_inr INTEGER NOT NULL DEFAULT 0 CHECK (base_package_inr >= 0),
  template_add_on_inr INTEGER NOT NULL DEFAULT 0 CHECK (template_add_on_inr >= 0),
  domain_registration_inr INTEGER NOT NULL DEFAULT 0 CHECK (domain_registration_inr >= 0),
  hosting_inr INTEGER NOT NULL DEFAULT 0 CHECK (hosting_inr >= 0),
  add_ons_inr INTEGER NOT NULL DEFAULT 0 CHECK (add_ons_inr >= 0),
  taxable_subtotal_inr INTEGER NOT NULL DEFAULT 0 CHECK (taxable_subtotal_inr >= 0),
  gst_percent INTEGER NOT NULL DEFAULT 0 CHECK (gst_percent >= 0 AND gst_percent <= 28),
  gst_amount_inr INTEGER NOT NULL DEFAULT 0 CHECK (gst_amount_inr >= 0),
  final_payable_inr INTEGER NOT NULL DEFAULT 0 CHECK (final_payable_inr >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  breakdown_json TEXT NOT NULL DEFAULT '{}',
  verified_at TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (proposal_id) REFERENCES platform_proposals(id) ON DELETE SET NULL,
  FOREIGN KEY (proposal_version_id) REFERENCES proposal_versions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_price_snapshots_key ON price_snapshots(snapshot_key);
CREATE INDEX IF NOT EXISTS idx_price_snapshots_proposal ON price_snapshots(proposal_id);
CREATE INDEX IF NOT EXISTS idx_price_snapshots_owner ON price_snapshots(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_snapshots_verified ON price_snapshots(is_verified);

-- 3. Pricing configuration history — audit trail of Owner pricing changes
CREATE TABLE IF NOT EXISTS pricing_configuration_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  config_type TEXT NOT NULL CHECK (config_type IN ('package', 'template', 'domain', 'hosting', 'addon', 'gst', 'currency')),
  config_key TEXT NOT NULL,
  previous_value_json TEXT NOT NULL DEFAULT '{}',
  new_value_json TEXT NOT NULL DEFAULT '{}',
  changed_by_owner_id TEXT NOT NULL,
  changed_by_owner_email TEXT NOT NULL DEFAULT '',
  effective_date TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_pricing_config_history_type ON pricing_configuration_history(config_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pricing_config_history_key ON pricing_configuration_history(config_key, created_at DESC);

-- 4. Add service catalog entries if not present (add-ons)
CREATE TABLE IF NOT EXISTS service_addons (
  code TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'addon',
  price_inr INTEGER NOT NULL DEFAULT 0 CHECK (price_inr >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  description TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed default add-ons (Owner can modify via pricing management)
INSERT OR IGNORE INTO service_addons (code, name, category, price_inr, description) VALUES
  ('pwa', 'Progressive Web App (PWA)', 'addon', 5000, 'Branded installable PWA for Android & iOS'),
  ('additional-pages', 'Additional Website Pages (per 5 pages)', 'addon', 1999, 'Up to 5 extra pages beyond package scope'),
  ('additional-languages', 'Additional Languages (per language)', 'addon', 999, 'Multi-language website support'),
  ('seo-setup', 'SEO Setup & Configuration', 'addon', 2999, 'Advanced SEO configuration and sitemap'),
  ('maintenance', 'Annual Maintenance Plan', 'addon', 4999, '12 months of technical support and updates'),
  ('priority-support', 'Priority Support', 'addon', 2499, 'Priority email and chat support');

-- 5. Add currency configuration to platform settings if table exists
-- (uses existing platform_tax_settings pattern; no new table needed)
