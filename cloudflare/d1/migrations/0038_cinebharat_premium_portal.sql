-- ============================================================================
-- VIJAY VISUALS — D1 MIGRATION 0038: CINEBHARAT PREMIUM ENTERTAINMENT PORTAL
--
-- Strictly additive migration. Does NOT alter or duplicate the 36 tpl-* SKUs
-- from Migration 0029. Seeds 'portal-cinebharat-premium' at ₹8,999 one-time
-- with is_active = 0 (requires explicit Owner approval before customer purchase).
-- All customer portal tables are isolated per website_id with CASCADE cleanup.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Standalone Premium Template Portal SKU in subscription_plans (Owner-controlled)
INSERT OR IGNORE INTO subscription_plans (
  code, name, monthly_price_inr, yearly_price_inr, setup_fee_inr, gst_percent,
  max_websites, max_custom_domains, max_products, max_staff, storage_quota_mb,
  monthly_ai_credits, features_json, is_active
) VALUES (
  'portal-cinebharat-premium',
  'CineBharat – Premium Movie & Entertainment Portal',
  8999,
  8999,
  0,
  18,
  1,
  1,
  500,
  10,
  1024,
  100,
  '{"productId":"cinebharat-premium","category":"Entertainment / Media","purchaseType":"one_time_template","version":"1.0.0","updatePeriodMonths":12,"supportPeriodMonths":12,"paidMaintenanceAfterSupport":true,"ownerApproved":false,"included":["One-time CineBharat Premium template licence for 1 independent portal","10-step guided setup wizard and zero-code homepage editor","Dedicated Movie Database, 0-10 Reviews & Moderation, Box Office (source + date verified), Upcoming Calendar, Verified OTT Directory, and Cinema News CMS","Role-based portal admin (Super Admin, Admin, Editor, Reviewer, News Writer, Advertiser, User)","Monetization tools (AdSense setup, banners, sponsored tags, affiliate links, advertiser enquiries)","Dynamic sitemap.xml, Open Graph/Movie SEO schema, backups and health diagnostics"],"excluded":["Domain registration & renewal fees","Paid hosting beyond platform allowance","Paid movie/box-office third-party data APIs","Paid image/poster licences","AdSense approval, advertising revenue, or search ranking guarantees","Ongoing content writing or manual movie data entry","Custom development beyond included portal features"]}',
  0
);

-- 2. Template Purchase Licences & Automatic Installation Tracking (1 order => 1 licence)
CREATE TABLE IF NOT EXISTS cinebharat_template_licenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  license_key TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  template_slug TEXT NOT NULL DEFAULT 'cinebharat-premium',
  plan_code TEXT NOT NULL DEFAULT 'portal-cinebharat-premium',
  template_version TEXT NOT NULL DEFAULT '1.0.0',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'suspended')),
  platform_payment_id INTEGER,
  payment_reference TEXT NOT NULL,
  order_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL DEFAULT '',
  website_id TEXT NOT NULL UNIQUE,
  wizard_step INTEGER NOT NULL DEFAULT 1 CHECK (wizard_step >= 1 AND wizard_step <= 10),
  wizard_completed INTEGER NOT NULL DEFAULT 0 CHECK (wizard_completed IN (0, 1)),
  purchased_at TEXT NOT NULL DEFAULT (datetime('now')),
  installed_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cinebharat_licenses_payment_ref
  ON cinebharat_template_licenses(payment_reference)
  WHERE payment_reference <> '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_cinebharat_licenses_order_id
  ON cinebharat_template_licenses(order_id)
  WHERE order_id <> '';
CREATE INDEX IF NOT EXISTS idx_cinebharat_licenses_owner
  ON cinebharat_template_licenses(owner_id, created_at DESC);

-- 3. Customer-Scoped Zero-Code Portal Configuration & Revisions
CREATE TABLE IF NOT EXISTS cinebharat_site_config (
  website_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  site_name TEXT NOT NULL DEFAULT 'CineBharat Portal',
  tagline TEXT NOT NULL DEFAULT 'One India. Every Cinema. Every Review.',
  logo_url TEXT NOT NULL DEFAULT '',
  primary_color TEXT NOT NULL DEFAULT '#D4AF37',
  accent_color TEXT NOT NULL DEFAULT '#C62828',
  bg_color TEXT NOT NULL DEFAULT '#101010',
  font_family TEXT NOT NULL DEFAULT 'Cinzel',
  primary_language TEXT NOT NULL DEFAULT 'en',
  regional_languages_json TEXT NOT NULL DEFAULT '["Telugu","Hindi","Tamil","Kannada","Malayalam","Bengali","Marathi","Punjabi","English Cinema"]',
  hero_config_json TEXT NOT NULL DEFAULT '{}',
  nav_items_json TEXT NOT NULL DEFAULT '[]',
  homepage_sections_json TEXT NOT NULL DEFAULT '[]',
  contact_info_json TEXT NOT NULL DEFAULT '{}',
  social_links_json TEXT NOT NULL DEFAULT '{}',
  adsense_client_id TEXT NOT NULL DEFAULT '',
  adsense_enabled INTEGER NOT NULL DEFAULT 0 CHECK (adsense_enabled IN (0, 1)),
  adsense_status TEXT NOT NULL DEFAULT 'setup_required' CHECK (adsense_status IN ('setup_required', 'configured')),
  seo_settings_json TEXT NOT NULL DEFAULT '{}',
  monetization_disclaimer TEXT NOT NULL DEFAULT 'Sponsored placements and affiliate links are labelled clearly. Earnings depend on verified third-party networks and are never guaranteed.',
  backup_retention_days INTEGER NOT NULL DEFAULT 30,
  last_backup_at TEXT,
  revision_history_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

-- 4. Dedicated Movie Database
CREATE TABLE IF NOT EXISTS cinebharat_movies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  poster_url TEXT NOT NULL DEFAULT '',
  backdrop_url TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'Telugu',
  industry TEXT NOT NULL DEFAULT 'Tollywood',
  release_date TEXT NOT NULL DEFAULT '',
  release_year INTEGER,
  genre TEXT NOT NULL DEFAULT 'Drama',
  runtime_minutes INTEGER DEFAULT 0,
  certification TEXT NOT NULL DEFAULT 'U/A',
  director TEXT NOT NULL DEFAULT '',
  producer TEXT NOT NULL DEFAULT '',
  cast_crew_json TEXT NOT NULL DEFAULT '[]',
  music_director TEXT NOT NULL DEFAULT '',
  production_company TEXT NOT NULL DEFAULT '',
  trailer_url TEXT NOT NULL DEFAULT '',
  synopsis TEXT NOT NULL DEFAULT '',
  official_website TEXT NOT NULL DEFAULT '',
  ott_platform TEXT NOT NULL DEFAULT '',
  ott_release_date TEXT NOT NULL DEFAULT '',
  ott_watch_url TEXT NOT NULL DEFAULT '',
  ott_verified INTEGER NOT NULL DEFAULT 0 CHECK (ott_verified IN (0, 1)),
  critic_rating REAL CHECK (critic_rating IS NULL OR (critic_rating >= 0 AND critic_rating <= 10)),
  audience_rating REAL CHECK (audience_rating IS NULL OR (audience_rating >= 0 AND audience_rating <= 10)),
  status TEXT NOT NULL DEFAULT 'released' CHECK (status IN ('released', 'upcoming', 'draft', 'archived')),
  featured_slot TEXT NOT NULL DEFAULT 'none' CHECK (featured_slot IN ('none', 'hero', 'trending', 'top_rated')),
  is_sponsored INTEGER NOT NULL DEFAULT 0 CHECK (is_sponsored IN (0, 1)),
  sponsor_label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(website_id, slug),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cinebharat_movies_website ON cinebharat_movies(website_id, status, release_year DESC);

-- 5. Verified Box Office Figures (Source URL + Date Required When Data Present)
CREATE TABLE IF NOT EXISTS cinebharat_box_office (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  movie_id INTEGER NOT NULL UNIQUE,
  opening_day_inr REAL,
  first_weekend_inr REAL,
  daily_collections_json TEXT NOT NULL DEFAULT '[]',
  domestic_collection_inr REAL,
  overseas_collection_inr REAL,
  worldwide_collection_inr REAL,
  budget_inr REAL,
  verdict TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  verified_date TEXT NOT NULL DEFAULT '',
  data_status TEXT NOT NULL DEFAULT 'not_available' CHECK (data_status IN ('verified', 'not_available')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE,
  FOREIGN KEY (movie_id) REFERENCES cinebharat_movies(id) ON DELETE CASCADE
);

-- 6. Dedicated 0-10 Movie Reviews & Moderation
CREATE TABLE IF NOT EXISTS cinebharat_movie_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  movie_id INTEGER NOT NULL,
  reviewer_user_id TEXT NOT NULL,
  reviewer_name TEXT NOT NULL,
  review_type TEXT NOT NULL DEFAULT 'audience' CHECK (review_type IN ('critic', 'audience')),
  rating REAL NOT NULL CHECK (rating >= 0 AND rating <= 10),
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  spoiler_warning INTEGER NOT NULL DEFAULT 0 CHECK (spoiler_warning IN (0, 1)),
  verified_user INTEGER NOT NULL DEFAULT 0 CHECK (verified_user IN (0, 1)),
  moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected', 'flagged')),
  reported_count INTEGER NOT NULL DEFAULT 0,
  report_reasons_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(website_id, movie_id, reviewer_user_id, review_type),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE,
  FOREIGN KEY (movie_id) REFERENCES cinebharat_movies(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cinebharat_reviews_movie ON cinebharat_movie_reviews(website_id, movie_id, moderation_status);

-- 7. Cinema News & Editorial CMS
CREATE TABLE IF NOT EXISTS cinebharat_news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  author_name TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'announcements' CHECK (
    category IN ('announcements', 'trailers', 'casting', 'production', 'music', 'awards', 'events', 'industry')
  ),
  featured_image TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  is_sponsored INTEGER NOT NULL DEFAULT 0 CHECK (is_sponsored IN (0, 1)),
  sponsor_label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(website_id, slug),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cinebharat_news_website ON cinebharat_news(website_id, status, category);

-- 8. Advertising & Affiliate Slots (Zero Fabricated Impressions/Revenue)
CREATE TABLE IF NOT EXISTS cinebharat_ads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  title TEXT NOT NULL,
  placement TEXT NOT NULL DEFAULT 'banner' CHECK (
    placement IN ('hero_banner', 'sidebar', 'in_feed', 'movie_detail', 'footer', 'sponsored_article', 'banner')
  ),
  ad_type TEXT NOT NULL DEFAULT 'banner' CHECK (
    ad_type IN ('banner', 'sponsored_movie', 'sponsored_article', 'ticket_affiliate', 'ott_affiliate', 'youtube_embed', 'adsense_slot')
  ),
  sponsor_name TEXT NOT NULL DEFAULT '',
  sponsor_label TEXT NOT NULL DEFAULT 'Sponsored',
  media_url TEXT NOT NULL DEFAULT '',
  target_url TEXT NOT NULL DEFAULT '',
  youtube_url TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  verified_revenue_inr REAL NOT NULL DEFAULT 0 CHECK (verified_revenue_inr >= 0),
  revenue_status TEXT NOT NULL DEFAULT 'none' CHECK (revenue_status IN ('none', 'pending', 'estimated', 'received')),
  revenue_source_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

-- 9. Manual Advertiser Enquiries
CREATE TABLE IF NOT EXISTS cinebharat_advertiser_enquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL DEFAULT '',
  campaign_type TEXT NOT NULL DEFAULT 'banner',
  budget_note TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewing', 'approved', 'declined')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

-- 10. Portal Role-Based Access Control (7 Roles Strictly Per Website)
CREATE TABLE IF NOT EXISTS cinebharat_portal_roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT '',
  user_email TEXT NOT NULL,
  portal_role TEXT NOT NULL DEFAULT 'registered_user' CHECK (
    portal_role IN ('super_admin', 'admin', 'editor', 'movie_reviewer', 'news_writer', 'advertiser', 'registered_user')
  ),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  assigned_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(website_id, user_email),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

-- 11. User Watchlist, Favourites, Reminders & Newsletter Subscriptions
CREATE TABLE IF NOT EXISTS cinebharat_user_watchlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  movie_id INTEGER NOT NULL,
  list_type TEXT NOT NULL DEFAULT 'watchlist' CHECK (list_type IN ('watchlist', 'favourite', 'reminder')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(website_id, user_id, movie_id, list_type),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE,
  FOREIGN KEY (movie_id) REFERENCES cinebharat_movies(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cinebharat_newsletter_subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  email TEXT NOT NULL,
  consent_granted INTEGER NOT NULL DEFAULT 1 CHECK (consent_granted IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(website_id, email),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

-- 12. Customer Website Configuration & Content Backups
CREATE TABLE IF NOT EXISTS cinebharat_backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  website_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  snapshot_label TEXT NOT NULL DEFAULT 'Manual Backup',
  snapshot_json TEXT NOT NULL,
  item_counts_json TEXT NOT NULL DEFAULT '{}',
  checksum_sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cinebharat_backups_website ON cinebharat_backups(website_id, created_at DESC);
