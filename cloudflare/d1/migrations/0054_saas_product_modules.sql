-- ============================================================================
-- Migration 0054: White-Label SaaS Product Modules
-- Additive only. No existing table, row, customer data, tenant data or payment
-- record is modified or deleted.
--
-- Creates tables for the five white-label SaaS product modules:
--   1. Digital V-Card + NFC System
--   2. QR Loyalty & Rewards System
--   3. Restaurant QR Menu & Ordering
--   4. AI Google Reviews & GMB Automation
--   5. Free Live Demo Booking Leads
--
-- Also creates a saas_product_modules table to track which modules each tenant
-- has enabled, and a saas_demo_bookings table for demo lead capture.
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Digital V-Card + NFC System
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saas_vcards (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  owner_user_id INTEGER NOT NULL,
  business_name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  profile_photo_url TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  brand_primary_color TEXT NOT NULL DEFAULT '#0D0D13',
  brand_accent_color TEXT NOT NULL DEFAULT '#D4AF37',
  template_style TEXT NOT NULL DEFAULT 'modern',
  social_links_json TEXT NOT NULL DEFAULT '{}',
  nfc_url TEXT NOT NULL DEFAULT '',
  qr_code_url TEXT NOT NULL DEFAULT '',
  is_public INTEGER NOT NULL DEFAULT 1 CHECK (is_public IN (0, 1)),
  total_views INTEGER NOT NULL DEFAULT 0,
  total_clicks INTEGER NOT NULL DEFAULT 0,
  vcard_downloads INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_vcards_tenant ON saas_vcards(tenant_id);
CREATE INDEX IF NOT EXISTS idx_saas_vcards_owner ON saas_vcards(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_saas_vcards_nfc_url ON saas_vcards(nfc_url);

CREATE TABLE IF NOT EXISTS saas_vcard_analytics (
  id TEXT PRIMARY KEY,
  vcard_id TEXT NOT NULL,
  tenant_id INTEGER NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('view', 'click', 'download', 'nfc_tap')),
  target TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (vcard_id) REFERENCES saas_vcards(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_vcard_analytics_vcard ON saas_vcard_analytics(vcard_id);
CREATE INDEX IF NOT EXISTS idx_saas_vcard_analytics_tenant ON saas_vcard_analytics(tenant_id);

-- ------------------------------------------------------------
-- 2. QR Loyalty & Rewards System
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saas_loyalty_programs (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  owner_user_id INTEGER NOT NULL,
  program_name TEXT NOT NULL,
  program_tagline TEXT NOT NULL DEFAULT '',
  points_per_rupee INTEGER NOT NULL DEFAULT 1 CHECK (points_per_rupee > 0),
  rupee_per_point INTEGER NOT NULL DEFAULT 100 CHECK (rupee_per_point > 0),
  welcome_points INTEGER NOT NULL DEFAULT 0,
  tier_bronze_threshold INTEGER NOT NULL DEFAULT 0,
  tier_silver_threshold INTEGER NOT NULL DEFAULT 500,
  tier_gold_threshold INTEGER NOT NULL DEFAULT 1500,
  tier_platinum_threshold INTEGER NOT NULL DEFAULT 5000,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  qr_code_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_loyalty_programs_tenant ON saas_loyalty_programs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_saas_loyalty_programs_owner ON saas_loyalty_programs(owner_user_id);

CREATE TABLE IF NOT EXISTS saas_loyalty_customers (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  program_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  current_points INTEGER NOT NULL DEFAULT 0,
  lifetime_points_earned INTEGER NOT NULL DEFAULT 0,
  lifetime_points_redeemed INTEGER NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT 'bronze' CHECK (tier IN ('bronze', 'silver', 'gold', 'platinum')),
  join_date TEXT NOT NULL DEFAULT (datetime('now')),
  last_activity_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (program_id) REFERENCES saas_loyalty_programs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_loyalty_customers_tenant ON saas_loyalty_customers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_saas_loyalty_customers_phone ON saas_loyalty_customers(customer_phone);
CREATE INDEX IF NOT EXISTS idx_saas_loyalty_customers_program ON saas_loyalty_customers(program_id);

CREATE TABLE IF NOT EXISTS saas_loyalty_transactions (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  customer_id TEXT NOT NULL,
  program_id TEXT NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('earn', 'redeem', 'adjust')),
  points INTEGER NOT NULL,
  rupee_amount INTEGER NOT NULL DEFAULT 0,
  reference_type TEXT NOT NULL DEFAULT '' CHECK (reference_type IN ('order', 'manual', 'referral', 'welcome')),
  reference_id TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  balance_after INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES saas_loyalty_customers(id) ON DELETE CASCADE,
  FOREIGN KEY (program_id) REFERENCES saas_loyalty_programs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_loyalty_transactions_customer ON saas_loyalty_transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_saas_loyalty_transactions_tenant ON saas_loyalty_transactions(tenant_id);

CREATE TABLE IF NOT EXISTS saas_loyalty_rewards (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  program_id TEXT NOT NULL,
  reward_name TEXT NOT NULL,
  reward_description TEXT NOT NULL DEFAULT '',
  points_cost INTEGER NOT NULL CHECK (points_cost > 0),
  rupee_value INTEGER NOT NULL DEFAULT 0,
  reward_type TEXT NOT NULL CHECK (reward_type IN ('coupon', 'discount', 'freebie', 'service')),
  coupon_code TEXT NOT NULL DEFAULT '',
  max_redemptions INTEGER NOT NULL DEFAULT 0,
  total_redeemed INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (program_id) REFERENCES saas_loyalty_programs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_loyalty_rewards_program ON saas_loyalty_rewards(program_id);

-- ------------------------------------------------------------
-- 3. Restaurant QR Menu & Ordering
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saas_restaurants (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  owner_user_id INTEGER NOT NULL,
  restaurant_name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  cuisine_type TEXT NOT NULL DEFAULT '',
  operating_hours_json TEXT NOT NULL DEFAULT '{}',
  table_count INTEGER NOT NULL DEFAULT 1 CHECK (table_count > 0),
  brand_primary_color TEXT NOT NULL DEFAULT '#0D0D13',
  brand_accent_color TEXT NOT NULL DEFAULT '#D4AF37',
  logo_url TEXT NOT NULL DEFAULT '',
  banner_url TEXT NOT NULL DEFAULT '',
  qr_code_url TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  allow_online_ordering INTEGER NOT NULL DEFAULT 1 CHECK (allow_online_ordering IN (0, 1)),
  allow_table_booking INTEGER NOT NULL DEFAULT 0 CHECK (allow_table_booking IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_restaurants_tenant ON saas_restaurants(tenant_id);
CREATE INDEX IF NOT EXISTS idx_saas_restaurants_owner ON saas_restaurants(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_saas_restaurants_qr_url ON saas_restaurants(qr_code_url);

CREATE TABLE IF NOT EXISTS saas_restaurant_categories (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  restaurant_id TEXT NOT NULL,
  category_name TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (restaurant_id) REFERENCES saas_restaurants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_restaurant_categories_restaurant ON saas_restaurant_categories(restaurant_id);

CREATE TABLE IF NOT EXISTS saas_restaurant_menu_items (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  restaurant_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  item_description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  image_url TEXT NOT NULL DEFAULT '',
  is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
  is_veg INTEGER NOT NULL DEFAULT 1 CHECK (is_veg IN (0, 1)),
  is_spicy INTEGER NOT NULL DEFAULT 0 CHECK (is_spicy IN (0, 1)),
  allergens_json TEXT NOT NULL DEFAULT '[]',
  preparation_time_minutes INTEGER NOT NULL DEFAULT 15,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (restaurant_id) REFERENCES saas_restaurants(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES saas_restaurant_categories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_restaurant_menu_items_restaurant ON saas_restaurant_menu_items(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_saas_restaurant_menu_items_category ON saas_restaurant_menu_items(category_id);

CREATE TABLE IF NOT EXISTS saas_restaurant_orders (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  restaurant_id TEXT NOT NULL,
  table_number TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '[]',
  subtotal INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'served', 'cancelled')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  payment_reference TEXT NOT NULL DEFAULT '',
  kitchen_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (restaurant_id) REFERENCES saas_restaurants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_restaurant_orders_restaurant ON saas_restaurant_orders(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_saas_restaurant_orders_status ON saas_restaurant_orders(status);
CREATE INDEX IF NOT EXISTS idx_saas_restaurant_orders_table ON saas_restaurant_orders(table_number);

-- ------------------------------------------------------------
-- 4. AI Google Reviews & GMB Automation
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saas_gmb_connections (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  owner_user_id INTEGER NOT NULL,
  business_name TEXT NOT NULL DEFAULT '',
  google_place_id TEXT NOT NULL DEFAULT '',
  google_business_account_id TEXT NOT NULL DEFAULT '',
  access_token TEXT NOT NULL DEFAULT '',
  refresh_token TEXT NOT NULL DEFAULT '',
  token_expires_at TEXT NOT NULL DEFAULT '',
  locations_json TEXT NOT NULL DEFAULT '[]',
  is_connected INTEGER NOT NULL DEFAULT 0 CHECK (is_connected IN (0, 1)),
  ai_reply_enabled INTEGER NOT NULL DEFAULT 0 CHECK (ai_reply_enabled IN (0, 1)),
  owner_approval_required INTEGER NOT NULL DEFAULT 1 CHECK (owner_approval_required IN (0, 1)),
  connected_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_gmb_connections_tenant ON saas_gmb_connections(tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_saas_gmb_connections_place_id ON saas_gmb_connections(google_place_id);

CREATE TABLE IF NOT EXISTS saas_google_reviews (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  gmb_connection_id TEXT NOT NULL,
  google_review_id TEXT NOT NULL DEFAULT '',
  reviewer_name TEXT NOT NULL DEFAULT '',
  reviewer_photo_url TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  review_text TEXT NOT NULL DEFAULT '',
  review_url TEXT NOT NULL DEFAULT '',
  review_time TEXT NOT NULL DEFAULT '',
  owner_reply TEXT NOT NULL DEFAULT '',
  owner_replied_at TEXT NOT NULL DEFAULT '',
  ai_suggested_reply TEXT NOT NULL DEFAULT '',
  ai_reply_approved INTEGER NOT NULL DEFAULT 0 CHECK (ai_reply_approved IN (0, 1)),
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (gmb_connection_id) REFERENCES saas_gmb_connections(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_google_reviews_tenant ON saas_google_reviews(tenant_id);
CREATE INDEX IF NOT EXISTS idx_saas_google_reviews_connection ON saas_google_reviews(gmb_connection_id);
CREATE INDEX IF NOT EXISTS idx_saas_google_reviews_published ON saas_google_reviews(is_published);

-- ------------------------------------------------------------
-- 5. Free Live Demo Booking Leads
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saas_demo_bookings (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER,
  full_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  email_address TEXT NOT NULL,
  current_profession TEXT NOT NULL DEFAULT '',
  starting_budget TEXT NOT NULL DEFAULT '',
  product_interests_json TEXT NOT NULL DEFAULT '[]',
  preferred_date TEXT NOT NULL,
  preferred_time TEXT NOT NULL,
  consent_given INTEGER NOT NULL DEFAULT 0 CHECK (consent_given IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'scheduled', 'completed', 'not_interested')),
  admin_notes TEXT NOT NULL DEFAULT '',
  google_meet_link TEXT NOT NULL DEFAULT '',
  notification_sent INTEGER NOT NULL DEFAULT 0 CHECK (notification_sent IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_saas_demo_bookings_status ON saas_demo_bookings(status);
CREATE INDEX IF NOT EXISTS idx_saas_demo_bookings_email ON saas_demo_bookings(email_address);
CREATE INDEX IF NOT EXISTS idx_saas_demo_bookings_phone ON saas_demo_bookings(phone_number);
CREATE INDEX IF NOT EXISTS idx_saas_demo_bookings_created ON saas_demo_bookings(created_at DESC);

-- ------------------------------------------------------------
-- 6. SaaS Product Module Entitlements per Tenant
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saas_tenant_modules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  module_code TEXT NOT NULL CHECK (module_code IN (
    'vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'website-builder'
  )),
  is_enabled INTEGER NOT NULL DEFAULT 0 CHECK (is_enabled IN (0, 1)),
  subscribed_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tenant_id, module_code),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saas_tenant_modules_tenant ON saas_tenant_modules(tenant_id);
