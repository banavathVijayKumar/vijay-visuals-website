-- Rollback: Banner Studio extensions
-- Reverses migration 0042. Preview environment only.

-- Drop indexes first
DROP INDEX IF EXISTS idx_platform_banner_media_active;
DROP INDEX IF EXISTS idx_platform_banner_media_uploaded;
DROP INDEX IF EXISTS idx_platform_banner_media_type;
DROP INDEX IF EXISTS idx_platform_banner_versions_published;
DROP INDEX IF EXISTS idx_platform_banner_versions_version;
DROP INDEX IF EXISTS idx_platform_banner_versions_banner;
DROP INDEX IF EXISTS idx_platform_promotional_banners_version;
DROP INDEX IF EXISTS idx_platform_promotional_banners_published;
DROP INDEX IF EXISTS idx_platform_promotional_banners_draft;

-- Drop new tables
DROP TABLE IF EXISTS platform_banner_media;
DROP TABLE IF EXISTS platform_banner_versions;

-- SQLite does not support DROP COLUMN cleanly in older versions; the added
-- columns remain on platform_promotional_banners but are simply unused after
-- rollback. To fully reverse, recreate the table without the new columns.
