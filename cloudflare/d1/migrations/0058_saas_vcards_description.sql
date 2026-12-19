-- Migration 0058: add description to saas_vcards and default new module
-- records to DRAFT (not publicly visible) until the owner publishes them.
-- SQLite supports ADD COLUMN without rebuilding the table (non-destructive).
ALTER TABLE saas_vcards ADD COLUMN description TEXT NOT NULL DEFAULT '';

-- New V-Cards / loyalty programs / restaurants are created as drafts by the
-- API handlers (explicit is_public=0 / is_active=0). This documents and
-- reinforces that default for any future inserts that omit the flag.
-- (SQLite cannot ALTER a column default in place without a table rebuild, so
-- the create handlers set the flag explicitly; existing rows are untouched.)