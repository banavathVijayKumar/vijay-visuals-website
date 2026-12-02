-- ============================================================================
-- VIJAY VISUALS — CLOUDFLARE D1 MIGRATION 0033
-- DOMAIN + HOSTING RESELLER & COMMISSION MANAGEMENT PLATFORM
-- Strictly additive & idempotent. Preserves all historical financial records.
-- No secrets are stored here; only environment variable NAMES.
-- No unlimited hosting, lifetime free domain/hosting, or hardcoded 18% GST.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Provider-Independent Reseller Provider Configurations (Domain & Hosting)
CREATE TABLE IF NOT EXISTS reseller_provider_configs (
  provider_key TEXT PRIMARY KEY,
  service_category TEXT NOT NULL CHECK (service_category IN ('domain', 'hosting')),
  display_name TEXT NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 0 CHECK (is_enabled IN (0, 1)),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  api_base_url TEXT NOT NULL,
  auth_userid_env_name TEXT NOT NULL DEFAULT '',
  api_key_env_name TEXT NOT NULL DEFAULT '',
  commission_model TEXT NOT NULL CHECK (commission_model IN ('reseller_margin', 'affiliate_commission', 'shared_platform')),
  supports_registration INTEGER NOT NULL DEFAULT 0 CHECK (supports_registration IN (0, 1)),
  supports_renewal INTEGER NOT NULL DEFAULT 0 CHECK (supports_renewal IN (0, 1)),
  supports_transfer INTEGER NOT NULL DEFAULT 0 CHECK (supports_transfer IN (0, 1)),
  supports_dns INTEGER NOT NULL DEFAULT 0 CHECK (supports_dns IN (0, 1)),
  supports_provisioning INTEGER NOT NULL DEFAULT 0 CHECK (supports_provisioning IN (0, 1)),
  supports_suspension INTEGER NOT NULL DEFAULT 0 CHECK (supports_suspension IN (0, 1)),
  supports_cancellation INTEGER NOT NULL DEFAULT 0 CHECK (supports_cancellation IN (0, 1)),
  supports_usage INTEGER NOT NULL DEFAULT 0 CHECK (supports_usage IN (0, 1)),
  notes TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO reseller_provider_configs (
  provider_key, service_category, display_name, is_enabled, is_default, environment,
  api_base_url, auth_userid_env_name, api_key_env_name, commission_model,
  supports_registration, supports_renewal, supports_transfer, supports_dns,
  supports_provisioning, supports_suspension, supports_cancellation, supports_usage, notes
) VALUES
  (
    'resellerclub_domains',
    'domain',
    'ResellerClub Domain Reseller API (HTTP v1 / REST v2)',
    0,
    1,
    'sandbox',
    'https://test.httpapi.com/api',
    'RESELLERCLUB_AUTH_USER_ID',
    'RESELLERCLUB_API_KEY',
    'reseller_margin',
    1, 1, 1, 1, 0, 0, 0, 0,
    'Requires ResellerClub Reseller ID, API Key, IP whitelist, and customer contact/registrant creation so the customer stays the legal registrant.'
  ),
  (
    'resellerclub_hosting',
    'hosting',
    'ResellerClub Multi-Domain Linux Hosting API',
    0,
    1,
    'sandbox',
    'https://test.httpapi.com/api',
    'RESELLERCLUB_AUTH_USER_ID',
    'RESELLERCLUB_API_KEY',
    'reseller_margin',
    0, 1, 0, 0, 1, 1, 1, 0,
    'Requires active ResellerClub reseller account & prepaid balance/slab pricing. Provisioning uses multidomainhosting HTTP API.'
  ),
  (
    'cloudflare_pages_shared',
    'hosting',
    'Cloudflare Pages Shared Multi-Tenant Edge Runtime (Static / Builder Sites)',
    1,
    0,
    'production',
    'https://api.cloudflare.com/client/v4',
    'CLOUDFLARE_ACCOUNT_ID',
    'CLOUDFLARE_API_TOKEN',
    'shared_platform',
    0, 0, 0, 1, 0, 0, 0, 0,
    'Suitable ONLY for Vijay Visuals built static/catalog websites on shared platform infrastructure. Cloudflare Pages itself does not pay reseller commissions; revenue is the Vijay Visuals website package/service fee. Does not support PHP/WordPress/cPanel mailboxes.'
  ),
  (
    'partner_affiliate_hosting',
    'hosting',
    'External Hosting Affiliate / Partner Referral Adapter',
    0,
    0,
    'sandbox',
    '',
    '',
    'HOSTING_AFFILIATE_WEBHOOK_SECRET',
    'affiliate_commission',
    0, 0, 0, 0, 0, 0, 0, 0,
    'Placeholder adapter for external hosting affiliate programs where automated API provisioning is unavailable. Never counted alongside reseller_margin for the same order.'
  );

-- 2. Owner-Configured Commission & Pricing Rules (Domain TLDs, Hosting, Services)
CREATE TABLE IF NOT EXISTS reseller_commission_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_scope TEXT NOT NULL CHECK (rule_scope IN ('domain_tld', 'hosting_plan', 'website_package', 'service_addon')),
  item_code TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  wholesale_initial_inr INTEGER NOT NULL DEFAULT 0 CHECK (wholesale_initial_inr >= 0),
  wholesale_renewal_inr INTEGER NOT NULL DEFAULT 0 CHECK (wholesale_renewal_inr >= 0),
  wholesale_transfer_inr INTEGER NOT NULL DEFAULT 0 CHECK (wholesale_transfer_inr >= 0),
  markup_type TEXT NOT NULL DEFAULT 'fixed' CHECK (markup_type IN ('fixed', 'percentage')),
  initial_markup_value REAL NOT NULL DEFAULT 0 CHECK (initial_markup_value >= 0),
  renewal_markup_value REAL NOT NULL DEFAULT 0 CHECK (renewal_markup_value >= 0),
  upgrade_markup_value REAL NOT NULL DEFAULT 0 CHECK (upgrade_markup_value >= 0),
  affiliate_commission_pct REAL NOT NULL DEFAULT 0 CHECK (affiliate_commission_pct >= 0 AND affiliate_commission_pct <= 100),
  customer_initial_price_inr INTEGER NOT NULL DEFAULT 0 CHECK (customer_initial_price_inr >= 0),
  customer_renewal_price_inr INTEGER NOT NULL DEFAULT 0 CHECK (customer_renewal_price_inr >= 0),
  billing_cycle TEXT NOT NULL DEFAULT 'yearly' CHECK (billing_cycle IN ('monthly', 'yearly', 'one_time')),
  included_features_json TEXT NOT NULL DEFAULT '[]',
  exclusions_json TEXT NOT NULL DEFAULT '[]',
  mandatory_third_party_note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO reseller_commission_rules (
  rule_scope, item_code, display_name, provider_key, is_active,
  wholesale_initial_inr, wholesale_renewal_inr, wholesale_transfer_inr,
  markup_type, initial_markup_value, renewal_markup_value, upgrade_markup_value,
  affiliate_commission_pct, customer_initial_price_inr, customer_renewal_price_inr,
  billing_cycle, included_features_json, exclusions_json, mandatory_third_party_note
) VALUES
  (
    'domain_tld', '.com', '.com Domain (1 Year)', 'resellerclub_domains', 1,
    899, 999, 899, 'fixed', 200, 200, 0, 0, 1099, 1199, 'yearly',
    '["Customer listed as legal domain registrant","DNS & Nameserver control","WHOIS privacy where supported by registry"]',
    '["External email mailboxes not included","No lifetime free domain"]',
    'Registrar wholesale slab & ICANN fee included in provider wholesale rate; renewal price applies from Year 2.'
  ),
  (
    'domain_tld', '.in', '.in India Business Domain (1 Year)', 'resellerclub_domains', 1,
    499, 599, 499, 'fixed', 150, 150, 0, 0, 649, 749, 'yearly',
    '["Customer listed as legal domain registrant","DNS & Nameserver management","Ideal for Indian businesses"]',
    '["External email mailboxes not included","No lifetime free domain"]',
    'NIXI registry rules apply; valid Indian/verified registrant details required.'
  ),
  (
    'domain_tld', '.co.in', '.co.in Commercial India Domain (1 Year)', 'resellerclub_domains', 1,
    399, 499, 399, 'fixed', 150, 150, 0, 0, 549, 649, 'yearly',
    '["Customer listed as legal domain registrant","DNS & Nameserver management"]',
    '["External email mailboxes not included","No lifetime free domain"]',
    'Renewal charges apply yearly from Year 2.'
  ),
  (
    'domain_tld', '.net', '.net Network Domain (1 Year)', 'resellerclub_domains', 1,
    1049, 1149, 1049, 'fixed', 200, 200, 0, 0, 1249, 1349, 'yearly',
    '["Customer listed as legal domain registrant","DNS & Nameserver management"]',
    '["External email mailboxes not included"]',
    'ICANN/registry fees apply on renewals and transfers.'
  ),
  (
    'domain_tld', '.org', '.org Organization Domain (1 Year)', 'resellerclub_domains', 1,
    949, 1099, 949, 'fixed', 200, 200, 0, 0, 1149, 1299, 'yearly',
    '["Customer listed as legal domain registrant","DNS & Nameserver management"]',
    '["External email mailboxes not included"]',
    'Registry renewal pricing applies yearly.'
  ),
  (
    'hosting_plan', 'host-cf-edge-shared', 'Shared Multi-Tenant Builder Hosting (Edge)', 'cloudflare_pages_shared', 1,
    0, 0, 0, 'fixed', 0, 0, 0, 0, 0, 0, 'yearly',
    '["Shared Cloudflare Pages delivery for Vijay Visuals builder websites","Automatic Edge HTTPS when custom domain DNS verifies"]',
    '["No cPanel/SSH/PHP/MySQL","No business email mailboxes","Subject to Vijay Visuals fair-use catalog & media limits (250 MB)"]',
    'Bundled infrastructure for active Vijay Visuals website packages only. Cloudflare Pages does not pay reseller commission.'
  ),
  (
    'hosting_plan', 'host-rc-linux-starter', 'Reseller Linux Web Hosting — Starter (10 GB)', 'resellerclub_hosting', 0,
    1499, 1799, 0, 'fixed', 500, 500, 300, 0, 1999, 2299, 'yearly',
    '["10 GB SSD Storage (bounded)","100 GB Monthly Bandwidth (bounded)","Standard SSL Certificate","Up to 5 Email Accounts","2 Databases"]',
    '["Not unlimited storage or bandwidth","Dedicated IP not included","Requires ResellerClub API activation"]',
    'Provisioned via ResellerClub Multi-Domain Linux Hosting API once reseller credentials are active.'
  ),
  (
    'hosting_plan', 'host-rc-linux-business', 'Reseller Linux Web Hosting — Business (25 GB)', 'resellerclub_hosting', 0,
    2499, 2999, 0, 'fixed', 750, 750, 400, 0, 3249, 3749, 'yearly',
    '["25 GB SSD Storage (bounded)","250 GB Monthly Bandwidth (bounded)","Standard SSL Certificate","Up to 25 Email Accounts","10 Databases","Weekly automated backups if enabled by provider"]',
    '["Not unlimited storage or bandwidth","Requires ResellerClub API activation"]',
    'Provisioned via ResellerClub Multi-Domain Linux Hosting API once reseller credentials are active.'
  );

-- 3. Provider-Independent Hosting Plans Catalogue (No Unlimited/Lifetime Claims)
CREATE TABLE IF NOT EXISTS hosting_plans_catalog (
  plan_code TEXT PRIMARY KEY,
  provider_key TEXT NOT NULL,
  provider_plan_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  hosting_type TEXT NOT NULL CHECK (hosting_type IN ('shared_edge_static', 'cpanel_linux', 'multi_domain_linux', 'cloud_vps', 'affiliate_referral')),
  billing_cycle TEXT NOT NULL DEFAULT 'yearly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  storage_gb REAL NOT NULL CHECK (storage_gb > 0),
  bandwidth_gb REAL NOT NULL CHECK (bandwidth_gb > 0),
  email_accounts_limit INTEGER NOT NULL DEFAULT 0,
  databases_limit INTEGER NOT NULL DEFAULT 0,
  ssl_included INTEGER NOT NULL DEFAULT 1 CHECK (ssl_included IN (0, 1)),
  backup_frequency TEXT NOT NULL DEFAULT 'none',
  uptime_sla_note TEXT NOT NULL DEFAULT 'Subject to upstream provider terms (no unverified uptime guarantee).',
  suitable_for_json TEXT NOT NULL DEFAULT '[]',
  exclusions_json TEXT NOT NULL DEFAULT '[]',
  wholesale_initial_inr INTEGER NOT NULL DEFAULT 0,
  wholesale_renewal_inr INTEGER NOT NULL DEFAULT 0,
  customer_initial_inr INTEGER NOT NULL DEFAULT 0,
  customer_renewal_inr INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  requires_provider_credentials INTEGER NOT NULL DEFAULT 1 CHECK (requires_provider_credentials IN (0, 1)),
  cancellation_policy_note TEXT NOT NULL DEFAULT 'Cancellable before next billing cycle; provider refund terms apply.',
  refund_policy_note TEXT NOT NULL DEFAULT 'Subject to Owner-published refund policy and upstream provider eligibility.',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO hosting_plans_catalog (
  plan_code, provider_key, provider_plan_id, name, hosting_type, billing_cycle,
  storage_gb, bandwidth_gb, email_accounts_limit, databases_limit, ssl_included,
  backup_frequency, uptime_sla_note, suitable_for_json, exclusions_json,
  wholesale_initial_inr, wholesale_renewal_inr, customer_initial_inr, customer_renewal_inr,
  is_active, requires_provider_credentials
) VALUES
  (
    'host-cf-edge-shared',
    'cloudflare_pages_shared',
    'cf-pages-shared',
    'Shared Builder Edge Hosting (Static & Catalog Storefronts)',
    'shared_edge_static',
    'yearly',
    0.25,
    50,
    0,
    0,
    1,
    'snapshot_revisions',
    'Cloudflare Pages standard edge delivery; no contractual enterprise SLA claimed on Free/Shared tier.',
    '["Vijay Visuals 36-template websites","Static business landing pages","Multi-tenant catalog storefronts"]',
    '["No PHP/WordPress/cPanel","No email hosting","No SSH/FTP access"]',
    0, 0, 0, 0,
    1, 0
  ),
  (
    'host-rc-linux-starter',
    'resellerclub_hosting',
    'multidomainhosting_starter',
    'Managed Linux Hosting — Starter (10 GB SSD)',
    'multi_domain_linux',
    'yearly',
    10,
    100,
    5,
    2,
    1,
    'manual_cpanel',
    'Per ResellerClub standard hosting terms (not an independent Vijay Visuals guarantee).',
    '["Custom WordPress / PHP websites","Businesses needing @yourdomain.com email mailboxes","Dedicated cPanel account ownership"]',
    '["Not unlimited storage or bandwidth","Requires ResellerClub credentials before live purchase"]',
    1499, 1799, 1999, 2299,
    0, 1
  ),
  (
    'host-rc-linux-business',
    'resellerclub_hosting',
    'multidomainhosting_business',
    'Managed Linux Hosting — Business (25 GB SSD)',
    'multi_domain_linux',
    'yearly',
    25,
    250,
    25,
    10,
    1,
    'weekly_if_supported',
    'Per ResellerClub standard hosting terms (not an independent Vijay Visuals guarantee).',
    '["High-traffic custom sites & WordPress stores","Multi-mailbox teams (up to 25 mailboxes)","Dedicated cPanel isolation"]',
    '["Not unlimited storage or bandwidth","Requires ResellerClub credentials before live purchase"]',
    2499, 2999, 3249, 3749,
    0, 1
  );

-- 4. Verified Customer Domain Registrant Profiles (Customer Owns Domain)
CREATE TABLE IF NOT EXISTS domain_registrant_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  phone_cc TEXT NOT NULL DEFAULT '91',
  phone TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'IN',
  zipcode TEXT NOT NULL,
  provider_customer_id TEXT NOT NULL DEFAULT '',
  provider_contact_id TEXT NOT NULL DEFAULT '',
  ownership_terms_accepted_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_domain_registrant_owner
  ON domain_registrant_profiles(owner_id, updated_at DESC);

-- 5. Reseller Metadata Companion for tenant_domains (keeps tenant_domains untouched & migration 100% idempotent)
CREATE TABLE IF NOT EXISTS tenant_domain_reseller_meta (
  domain_id INTEGER PRIMARY KEY,
  website_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  registrant_profile_id INTEGER,
  registrant_name TEXT NOT NULL DEFAULT '',
  registrant_email TEXT NOT NULL DEFAULT '',
  registration_date TEXT,
  nameservers_json TEXT NOT NULL DEFAULT '[]',
  transfer_status TEXT NOT NULL DEFAULT 'not_requested' CHECK (transfer_status IN ('not_requested', 'requested', 'in_progress', 'completed', 'failed')),
  initial_price_inr INTEGER NOT NULL DEFAULT 0,
  renewal_price_inr INTEGER NOT NULL DEFAULT 0,
  auto_renew_consent_at TEXT,
  auto_renew_payment_auth_ref TEXT NOT NULL DEFAULT '',
  provider_key TEXT NOT NULL DEFAULT '',
  provider_order_id TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (domain_id) REFERENCES tenant_domains(id) ON DELETE CASCADE
);

-- 6. Customer Hosting Accounts
CREATE TABLE IF NOT EXISTS tenant_hosting_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT,
  owner_id TEXT NOT NULL,
  domain_name TEXT NOT NULL DEFAULT '',
  plan_code TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  provider_order_id TEXT NOT NULL DEFAULT '',
  provider_account_ref TEXT NOT NULL DEFAULT '',
  control_panel_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'provisioning', 'active', 'suspended', 'cancelled', 'expired', 'failed')),
  ssl_status TEXT NOT NULL DEFAULT 'pending',
  backup_status TEXT NOT NULL DEFAULT 'not_enabled',
  storage_used_mb REAL NOT NULL DEFAULT 0,
  bandwidth_used_gb REAL NOT NULL DEFAULT 0,
  billing_cycle TEXT NOT NULL DEFAULT 'yearly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  initial_price_inr INTEGER NOT NULL DEFAULT 0,
  renewal_price_inr INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  expiry_date TEXT,
  auto_renew INTEGER NOT NULL DEFAULT 0 CHECK (auto_renew IN (0, 1)),
  auto_renew_consent_at TEXT,
  auto_renew_payment_auth_ref TEXT NOT NULL DEFAULT '',
  last_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tenant_hosting_owner
  ON tenant_hosting_accounts(owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_tenant_hosting_expiry
  ON tenant_hosting_accounts(expiry_date);

-- 7. Unified Idempotent Reseller Service Orders (Domain / Hosting / Combined Flow)
CREATE TABLE IF NOT EXISTS reseller_service_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idempotency_key TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  website_id TEXT,
  order_type TEXT NOT NULL CHECK (order_type IN ('domain_register', 'domain_renew', 'domain_transfer', 'hosting_new', 'hosting_renew', 'hosting_upgrade', 'combined_package')),
  domain_name TEXT NOT NULL DEFAULT '',
  hosting_plan_code TEXT NOT NULL DEFAULT '',
  website_plan_code TEXT NOT NULL DEFAULT '',
  template_id TEXT NOT NULL DEFAULT '',
  billing_years INTEGER NOT NULL DEFAULT 1,
  registrant_profile_id INTEGER,
  provider_key TEXT NOT NULL DEFAULT '',
  provider_transaction_ref TEXT NOT NULL DEFAULT '',
  provider_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (provider_confirmed IN (0, 1)),
  payment_gateway TEXT NOT NULL DEFAULT 'razorpay' CHECK (payment_gateway IN ('razorpay', 'none')),
  gateway_order_id TEXT NOT NULL DEFAULT '',
  gateway_payment_id TEXT NOT NULL DEFAULT '',
  payment_status TEXT NOT NULL DEFAULT 'created' CHECK (payment_status IN ('created', 'paid', 'failed', 'refunded', 'cancelled')),
  service_status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (service_status IN ('pending_payment', 'provider_processing', 'completed', 'failed', 'refunded', 'cancelled')),
  subtotal_inr INTEGER NOT NULL DEFAULT 0,
  tax_inr INTEGER NOT NULL DEFAULT 0,
  total_payable_inr INTEGER NOT NULL DEFAULT 0,
  renewal_price_inr INTEGER NOT NULL DEFAULT 0,
  tax_snapshot_json TEXT NOT NULL DEFAULT '',
  pricing_breakdown_json TEXT NOT NULL DEFAULT '{}',
  environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'live')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_reseller_orders_owner
  ON reseller_service_orders(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reseller_orders_gateway
  ON reseller_service_orders(gateway_order_id);

-- 8. Auditable Owner Commission & Reseller Margin Ledger
CREATE TABLE IF NOT EXISTS owner_commission_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idempotency_key TEXT NOT NULL UNIQUE,
  provider_transaction_ref TEXT NOT NULL DEFAULT '',
  service_order_id INTEGER,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  revenue_group TEXT NOT NULL CHECK (revenue_group IN ('domain', 'hosting', 'other')),
  service_type TEXT NOT NULL CHECK (service_type IN (
    'domain_registration',
    'domain_renewal',
    'domain_transfer',
    'hosting_activation',
    'hosting_renewal',
    'hosting_upgrade',
    'hosting_affiliate',
    'website_package',
    'additional_service'
  )),
  plan_or_domain TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  revenue_model TEXT NOT NULL CHECK (revenue_model IN ('reseller_margin', 'affiliate_commission', 'direct_service')),
  provider_wholesale_cost_inr REAL NOT NULL DEFAULT 0,
  customer_selling_price_inr REAL NOT NULL DEFAULT 0,
  provider_commission_inr REAL NOT NULL DEFAULT 0,
  vijay_visuals_markup_inr REAL NOT NULL DEFAULT 0,
  gross_margin_inr REAL NOT NULL DEFAULT 0,
  payment_processing_cost_inr REAL NOT NULL DEFAULT 0,
  refunds_adjustments_inr REAL NOT NULL DEFAULT 0,
  net_earnings_inr REAL NOT NULL DEFAULT 0,
  transaction_date TEXT NOT NULL DEFAULT (datetime('now')),
  renewal_date TEXT,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  settlement_status TEXT NOT NULL DEFAULT 'pending' CHECK (settlement_status IN ('pending', 'settled', 'voided', 'refunded')),
  environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'live')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_commission_order_service
  ON owner_commission_ledger(service_order_id, service_type)
  WHERE service_order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_owner_commission_filters
  ON owner_commission_ledger(revenue_group, service_type, payment_status, settlement_status, transaction_date DESC);

-- 9. Domain & Hosting Renewal History (Idempotent)
CREATE TABLE IF NOT EXISTS service_renewal_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idempotency_key TEXT NOT NULL UNIQUE,
  service_category TEXT NOT NULL CHECK (service_category IN ('domain', 'hosting')),
  target_id INTEGER NOT NULL,
  owner_id TEXT NOT NULL,
  previous_expiry_date TEXT,
  new_expiry_date TEXT,
  renewal_amount_inr INTEGER NOT NULL DEFAULT 0,
  renewal_mode TEXT NOT NULL CHECK (renewal_mode IN ('manual', 'auto_consented')),
  provider_ref TEXT NOT NULL DEFAULT '',
  provider_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (provider_confirmed IN (0, 1)),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_service_renewal_target
  ON service_renewal_history(service_category, target_id, created_at DESC);
