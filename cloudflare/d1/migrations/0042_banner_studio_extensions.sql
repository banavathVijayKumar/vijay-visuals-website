-- Migration: Banner Studio extensions for platform_promotional_banners
-- Adds draft/publish workflow, version history, media library, and extended
-- design controls. Preview environment only — do not apply to Production
-- without approval.

-- 1. Extended design & behavior fields on the existing banners table
ALTER TABLE platform_promotional_banners ADD COLUMN layout TEXT DEFAULT 'hero';
ALTER TABLE platform_promotional_banners ADD COLUMN text_alignment TEXT DEFAULT 'center';
ALTER TABLE platform_promotional_banners ADD COLUMN font_size TEXT DEFAULT 'lg';
ALTER TABLE platform_promotional_banners ADD COLUMN text_color TEXT DEFAULT '#FFFFFF';
ALTER TABLE platform_promotional_banners ADD COLUMN background_color TEXT DEFAULT '#05050A';
ALTER TABLE platform_promotional_banners ADD COLUMN overlay_opacity REAL DEFAULT 0.5;
ALTER TABLE platform_promotional_banners ADD COLUMN button_text_color TEXT DEFAULT '#08080A';
ALTER TABLE platform_promotional_banners ADD COLUMN button_bg_color TEXT DEFAULT '#D4AF37';
ALTER TABLE platform_promotional_banners ADD COLUMN focal_x REAL DEFAULT 50;
ALTER TABLE platform_promotional_banners ADD COLUMN focal_y REAL DEFAULT 50;
ALTER TABLE platform_promotional_banners ADD COLUMN crop_mode TEXT DEFAULT 'cover';
ALTER TABLE platform_promotional_banners ADD COLUMN slide_duration INTEGER DEFAULT 5000;
ALTER TABLE platform_promotional_banners ADD COLUMN transition_style TEXT DEFAULT 'slide';
ALTER TABLE platform_promotional_banners ADD COLUMN is_draft INTEGER NOT NULL DEFAULT 1;
ALTER TABLE platform_promotional_banners ADD COLUMN published_at TEXT;
ALTER TABLE platform_promotional_banners ADD COLUMN version_number INTEGER NOT NULL DEFAULT 1;

-- Indexes for new query patterns
CREATE INDEX IF NOT EXISTS idx_platform_promotional_banners_draft ON platform_promotional_banners(is_draft);
CREATE INDEX IF NOT EXISTS idx_platform_promotional_banners_published ON platform_promotional_banners(published_at);
CREATE INDEX IF NOT EXISTS idx_platform_promotional_banners_version ON platform_promotional_banners(version_number);

-- 2. Version history table — every publication creates a recoverable snapshot
CREATE TABLE IF NOT EXISTS platform_banner_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  banner_id INTEGER NOT NULL,
  version_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  image_url TEXT NOT NULL,
  video_url TEXT,
  cta_label TEXT NOT NULL DEFAULT 'Learn More',
  cta_href TEXT NOT NULL DEFAULT '/',
  start_date TEXT,
  end_date TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL DEFAULT 0,
  layout TEXT DEFAULT 'hero',
  text_alignment TEXT DEFAULT 'center',
  font_size TEXT DEFAULT 'lg',
  text_color TEXT DEFAULT '#FFFFFF',
  background_color TEXT DEFAULT '#05050A',
  overlay_opacity REAL DEFAULT 0.5,
  button_text_color TEXT DEFAULT '#08080A',
  button_bg_color TEXT DEFAULT '#D4AF37',
  focal_x REAL DEFAULT 50,
  focal_y REAL DEFAULT 50,
  crop_mode TEXT DEFAULT 'cover',
  slide_duration INTEGER DEFAULT 5000,
  transition_style TEXT DEFAULT 'slide',
  created_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT,
  status TEXT DEFAULT 'published',
  FOREIGN KEY (banner_id) REFERENCES platform_promotional_banners(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_platform_banner_versions_banner ON platform_banner_versions(banner_id);
CREATE INDEX IF NOT EXISTS idx_platform_banner_versions_version ON platform_banner_versions(banner_id, version_number);
CREATE INDEX IF NOT EXISTS idx_platform_banner_versions_published ON platform_banner_versions(published_at);

-- 3. Media library table — tracks uploaded images and videos
CREATE TABLE IF NOT EXISTS platform_banner_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  original_name TEXT NOT NULL,
  storage_url TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('image', 'video')),
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  duration_seconds REAL,
  uploaded_by TEXT,
  uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP,
  replaced_by INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (replaced_by) REFERENCES platform_banner_media(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_banner_media_type ON platform_banner_media(file_type);
CREATE INDEX IF NOT EXISTS idx_platform_banner_media_uploaded ON platform_banner_media(uploaded_at);
CREATE INDEX IF NOT EXISTS idx_platform_banner_media_active ON platform_banner_media(is_active);
