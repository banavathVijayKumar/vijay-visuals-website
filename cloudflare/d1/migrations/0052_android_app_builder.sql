-- ============================================================================
-- Migration 0052: Android App Builder
-- Additive only. No existing table, row, entitlement or payment is modified.
-- This migration is intentionally NOT applied by this worktree.
-- ============================================================================

CREATE TABLE IF NOT EXISTS android_app_projects (
  id TEXT PRIMARY KEY,
  website_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  app_name TEXT NOT NULL,
  package_id TEXT NOT NULL,
  template_id TEXT NOT NULL DEFAULT '',
  adapter_kind TEXT NOT NULL DEFAULT 'catalogue'
    CHECK (adapter_kind IN ('ecommerce', 'catalogue')),
  icon_url TEXT NOT NULL DEFAULT '',
  primary_color TEXT NOT NULL DEFAULT '#D4AF37',
  accent_color TEXT NOT NULL DEFAULT '#0D0D12',
  business_name TEXT NOT NULL DEFAULT '',
  business_phone TEXT NOT NULL DEFAULT '',
  business_email TEXT NOT NULL DEFAULT '',
  business_address TEXT NOT NULL DEFAULT '',
  api_base_url TEXT NOT NULL,
  connection_mode TEXT NOT NULL DEFAULT 'website_api'
    CHECK (connection_mode IN ('website_api', 'manual_api')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'archived')),
  plan_code TEXT NOT NULL DEFAULT 'app-basic',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_android_app_projects_package
  ON android_app_projects(package_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_android_app_projects_website
  ON android_app_projects(website_id);
CREATE INDEX IF NOT EXISTS idx_android_app_projects_owner
  ON android_app_projects(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS android_app_builds (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  website_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'preparing', 'building', 'completed', 'failed', 'cancelled')),
  artifact_type TEXT NOT NULL DEFAULT 'aab'
    CHECK (artifact_type IN ('apk', 'aab')),
  profile TEXT NOT NULL DEFAULT 'production',
  build_plan TEXT NOT NULL DEFAULT 'app-basic',
  version_code INTEGER NOT NULL DEFAULT 1,
  version_name TEXT NOT NULL DEFAULT '1.0.0',
  eas_build_id TEXT NOT NULL DEFAULT '',
  artifact_url TEXT NOT NULL DEFAULT '',
  error_code TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  requested_by TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  started_at TEXT,
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES android_app_projects(id) ON DELETE CASCADE,
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_android_app_builds_project
  ON android_app_builds(project_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_android_app_builds_owner
  ON android_app_builds(owner_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_android_app_builds_status
  ON android_app_builds(status);

CREATE TABLE IF NOT EXISTS android_app_publishing (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  website_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'setup_required'
    CHECK (state IN (
      'setup_required',
      'in_preparation',
      'submitted',
      'in_review',
      'published',
      'rejected',
      'paused'
    )),
  play_track TEXT NOT NULL DEFAULT 'internal'
    CHECK (play_track IN ('internal', 'closed', 'open', 'production')),
  checklist_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (project_id) REFERENCES android_app_projects(id) ON DELETE CASCADE,
  FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_android_app_publishing_project
  ON android_app_publishing(project_id);
CREATE INDEX IF NOT EXISTS idx_android_app_publishing_owner
  ON android_app_publishing(owner_id, updated_at DESC);
