-- Migration: Create platform_promotional_banners table
-- Owner-managed promotional banners for homepage slider.
-- Preview environment only — do not apply to Production without approval.

CREATE TABLE IF NOT EXISTS platform_promotional_banners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  subtitle TEXT,
  image_url TEXT NOT NULL,
  cta_label TEXT NOT NULL DEFAULT 'Learn More',
  cta_href TEXT NOT NULL DEFAULT '/',
  start_date TEXT,
  end_date TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_platform_promotional_banners_active ON platform_promotional_banners(active);
CREATE INDEX IF NOT EXISTS idx_platform_promotional_banners_display_order ON platform_promotional_banners(display_order);
CREATE INDEX IF NOT EXISTS idx_platform_promotional_banners_dates ON platform_promotional_banners(start_date, end_date);
