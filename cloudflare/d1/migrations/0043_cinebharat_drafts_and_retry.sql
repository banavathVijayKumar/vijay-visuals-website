-- ============================================================================
-- Migration 0043: Forward-only idempotent repair for migration 0030 blocker
-- + CineBharat pre-purchase drafts table
--
-- Root cause: Migration 0030 uses ALTER TABLE ... ADD COLUMN without IF NOT
-- EXISTS. D1/SQLite does not support ADD COLUMN IF NOT EXISTS. If any column
-- already exists from a prior partial application or manual SQL, the migration
-- throws "duplicate column" and blocks all subsequent migrations.
--
-- Migrations with ALTER TABLE ADD COLUMN (all lack IF NOT EXISTS):
--   0030: tenant_lifetime_entitlements.payment_reference
--   0030: tenant_subscriptions.idempotency_key
--   0031: tenant_global_settings.tax_registration_status
--   0031: store_orders.tax_snapshot_json
--   0042: platform_promotional_banners (17 columns: layout, text_alignment,
--         font_size, text_color, background_color, overlay_opacity,
--         button_text_color, button_bg_color, focal_x, focal_y, crop_mode,
--         slide_duration, transition_style, is_draft, published_at,
--         version_number)
--
-- Migration with ALTER TABLE DROP COLUMN:
--   0037: platform_proposals.cashfree_order_id (fails if column missing)
--
-- This migration is strictly additive and idempotent:
-- 1. Documents idempotent column repair steps (must be run by admin after
--    PRAGMA table_info confirmation).
-- 2. Creates cinebharat_drafts table for server-side pre-purchase draft
--    persistence (authenticated, owner-scoped).
-- 3. Creates cinebharat_activation_retries table for idempotent retry tracking.
-- 4. Does NOT modify historical migrations 0030-0042.
-- 5. Does NOT delete or modify customer data.
-- 6. Does NOT run destructive SQL.
--
-- REPAIR ORDER: Apply 0030-0042 in order. For each ALTER TABLE that fails with
-- "duplicate column", skip that statement and continue. Then apply 0043.
--
-- VERIFICATION COMMANDS (run before applying each ALTER TABLE):
--   PRAGMA table_info(tenant_lifetime_entitlements);
--   PRAGMA table_info(tenant_subscriptions);
--   PRAGMA table_info(tenant_global_settings);
--   PRAGMA table_info(store_orders);
--   PRAGMA table_info(platform_promotional_banners);
--   PRAGMA table_info(platform_proposals);
--
-- CONDITIONAL REPAIR STEPS (apply ONLY if column confirmed missing):
--   ALTER TABLE tenant_lifetime_entitlements ADD COLUMN payment_reference TEXT NOT NULL DEFAULT '';
--   ALTER TABLE tenant_subscriptions ADD COLUMN idempotency_key TEXT NOT NULL DEFAULT '';
--   ALTER TABLE tenant_global_settings ADD COLUMN tax_registration_status TEXT NOT NULL DEFAULT 'NOT_REGISTERED' CHECK (tax_registration_status IN ('NOT_REGISTERED', 'REGISTERED'));
--   ALTER TABLE store_orders ADD COLUMN tax_snapshot_json TEXT NOT NULL DEFAULT '';
--   ALTER TABLE platform_promotional_banners ADD COLUMN layout TEXT DEFAULT 'hero';
--   ALTER TABLE platform_promotional_banners ADD COLUMN text_alignment TEXT DEFAULT 'center';
--   ALTER TABLE platform_promotional_banners ADD COLUMN font_size TEXT DEFAULT 'lg';
--   ALTER TABLE platform_promotional_banners ADD COLUMN text_color TEXT DEFAULT '#FFFFFF';
--   ALTER TABLE platform_promotional_banners ADD COLUMN background_color TEXT DEFAULT '#05050A';
--   ALTER TABLE platform_promotional_banners ADD COLUMN overlay_opacity REAL DEFAULT 0.5;
--   ALTER TABLE platform_promotional_banners ADD COLUMN button_text_color TEXT DEFAULT '#08080A';
--   ALTER TABLE platform_promotional_banners ADD COLUMN button_bg_color TEXT DEFAULT '#D4AF37';
--   ALTER TABLE platform_promotional_banners ADD COLUMN focal_x REAL DEFAULT 50;
--   ALTER TABLE platform_promotional_banners ADD COLUMN focal_y REAL DEFAULT 50;
--   ALTER TABLE platform_promotional_banners ADD COLUMN crop_mode TEXT DEFAULT 'cover';
--   ALTER TABLE platform_promotional_banners ADD COLUMN slide_duration INTEGER DEFAULT 5000;
--   ALTER TABLE platform_promotional_banners ADD COLUMN transition_style TEXT DEFAULT 'slide';
--   ALTER TABLE platform_promotional_banners ADD COLUMN is_draft INTEGER NOT NULL DEFAULT 1;
--   ALTER TABLE platform_promotional_banners ADD COLUMN published_at TEXT;
--   ALTER TABLE platform_promotional_banners ADD COLUMN version_number INTEGER NOT NULL DEFAULT 1;
--
-- DROP COLUMN (apply ONLY if column confirmed present):
--   ALTER TABLE platform_proposals DROP COLUMN cashfree_order_id;
--
-- DO NOT apply 0043 before 0030-0042 are resolved.
-- ============================================================================

-- Step 1: Idempotent column repair for migration 0030.
-- D1 migration files are plain SQL executed sequentially; we cannot use
-- procedural IF/ELSE here. The repair steps below must be executed by an
-- admin after confirming column absence via PRAGMA table_info.
--
-- Verification commands (run before applying):
--   PRAGMA table_info(tenant_lifetime_entitlements);
--   PRAGMA table_info(tenant_subscriptions);
--
-- If payment_reference is missing from tenant_lifetime_entitlements:
--   ALTER TABLE tenant_lifetime_entitlements ADD COLUMN payment_reference TEXT NOT NULL DEFAULT '';
-- If idempotency_key is missing from tenant_subscriptions:
--   ALTER TABLE tenant_subscriptions ADD COLUMN idempotency_key TEXT NOT NULL DEFAULT '';

-- Step 2: CineBharat pre-purchase drafts table (authenticated, owner-scoped).
-- Created only after 0030-0042 are resolved and this migration (0043) is
-- applied. Drafts persist across browser/device changes and are never
-- accessible across customers.
CREATE TABLE IF NOT EXISTS cinebharat_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  template_id TEXT NOT NULL DEFAULT 'cinebharat-premium',
  draft_json TEXT NOT NULL DEFAULT '{}',
  draft_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL DEFAULT (datetime('now', '+30 days')),
  FOREIGN KEY (owner_id) REFERENCES vv_users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cinebharat_drafts_owner_template
  ON cinebharat_drafts(owner_id, template_id)
  WHERE owner_id IS NOT NULL AND template_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cinebharat_drafts_owner_updated
  ON cinebharat_drafts(owner_id, updated_at DESC);

-- Step 3: CineBharat activation retry tracking table.
CREATE TABLE IF NOT EXISTS cinebharat_activation_retries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL,
  payment_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TEXT,
  last_status TEXT NOT NULL DEFAULT 'pending',
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (owner_id) REFERENCES vv_users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cinebharat_retries_order_payment
  ON cinebharat_activation_retries(order_id, payment_id)
  WHERE order_id IS NOT NULL AND payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cinebharat_retries_owner
  ON cinebharat_activation_retries(owner_id, created_at DESC);
