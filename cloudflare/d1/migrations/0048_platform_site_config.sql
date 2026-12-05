-- ============================================================================
-- VIJAY VISUALS — D1 MIGRATION 0048: OFFICIAL WEBSITE SITE CONFIGURATION
--
-- Strictly additive. Creates platform_site_config (singleton row id=1) plus
-- platform_site_config_versions for snapshot/rollback support.
--
-- This table controls ONLY the official VIJAY VISUALS website branding and
-- content. It is scoped by platform (singleton), NOT per tenant website_id.
-- Customer tenant websites are never touched by this table.
--
-- Draft/publish semantics:
--   - Drafts are edited via PATCH /api/platform-owner/site-config (draft = 1).
--   - Publish creates a version snapshot in platform_site_config_versions and
--     flips draft = 0, published_at = now.
--   - Public website reads only the published (draft = 0) row.
--   - Rollback restores a prior version as the new published row.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Official website site configuration (singleton: id = 1).
CREATE TABLE IF NOT EXISTS platform_site_config (
  id INTEGER NOT NULL CHECK (id = 1),
  site_name TEXT NOT NULL DEFAULT 'VIJAY VISUALS',
  tagline TEXT NOT NULL DEFAULT 'Premium Website Marketplace',
  logo_url TEXT NOT NULL DEFAULT '',
  mobile_logo_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT '',
  brand_primary_color TEXT NOT NULL DEFAULT '#D4AF37',
  brand_accent_color TEXT NOT NULL DEFAULT '#C62828',
  brand_bg_color TEXT NOT NULL DEFAULT '#0A0A0F',
  brand_font_family TEXT NOT NULL DEFAULT 'Cinzel',
  header_nav_json TEXT NOT NULL DEFAULT '[]',
  announcement_bar_json TEXT NOT NULL DEFAULT '{}',
  homepage_sections_json TEXT NOT NULL DEFAULT '[]',
  footer_content_json TEXT NOT NULL DEFAULT '{}',
  contact_info_json TEXT NOT NULL DEFAULT '{}',
  seo_meta_json TEXT NOT NULL DEFAULT '{}',
  banners_json TEXT NOT NULL DEFAULT '[]',
  draft INTEGER NOT NULL DEFAULT 1 CHECK (draft IN (0, 1)),
  published_at TEXT NULL,
  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (id)
);

-- Seed the initial draft row.
INSERT OR IGNORE INTO platform_site_config (
  id, site_name, tagline, logo_url, mobile_logo_url, favicon_url,
  brand_primary_color, brand_accent_color, brand_bg_color, brand_font_family,
  header_nav_json, announcement_bar_json, homepage_sections_json,
  footer_content_json, contact_info_json, seo_meta_json, banners_json,
  draft, published_at, version_number
) VALUES (
  1,
  'VIJAY VISUALS',
  'Premium Website Marketplace',
  '', '', '',
  '#D4AF37', '#C62828', '#0A0A0F', 'Cinzel',
  '[]', '{}', '[]', '{}', '{}', '{}', '[]',
  1, NULL, 1
);

-- 2. Version history for rollback support.
CREATE TABLE IF NOT EXISTS platform_site_config_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_config_id INTEGER NOT NULL DEFAULT 1,
  version_number INTEGER NOT NULL,
  site_name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  logo_url TEXT NOT NULL,
  mobile_logo_url TEXT NOT NULL,
  favicon_url TEXT NOT NULL,
  brand_primary_color TEXT NOT NULL,
  brand_accent_color TEXT NOT NULL,
  brand_bg_color TEXT NOT NULL,
  brand_font_family TEXT NOT NULL,
  header_nav_json TEXT NOT NULL,
  announcement_bar_json TEXT NOT NULL,
  homepage_sections_json TEXT NOT NULL,
  footer_content_json TEXT NOT NULL,
  contact_info_json TEXT NOT NULL,
  seo_meta_json TEXT NOT NULL,
  banners_json TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  actor_user_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL DEFAULT 'publish',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (site_config_id) REFERENCES platform_site_config(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_site_config_versions_version
  ON platform_site_config_versions(site_config_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_site_config_versions_actor
  ON platform_site_config_versions(actor_user_id, created_at DESC);

-- 3. Public website content delivery reads only published config.
--    No migration needed beyond the tables above; the public endpoint
--    /api/public/site-config reads draft = 0 rows.
