-- ============================================================================
-- VIJAY VISUALS — Migration 0064: Owner Reseller CRM, Business Intake,
-- Contact History, Customer Approval & Website Delivery Tracking
-- Additive only. Preserves all existing tables, customers, and payment rows.
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS owner_customer_crm (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_key TEXT NOT NULL UNIQUE,
  customer_user_id TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  collected_phone TEXT NOT NULL DEFAULT '',
  collected_whatsapp TEXT NOT NULL DEFAULT '',
  whatsapp_consent INTEGER NOT NULL DEFAULT 0 CHECK (whatsapp_consent IN (0, 1)),
  whatsapp_consent_note TEXT NOT NULL DEFAULT '',
  contact_status TEXT NOT NULL DEFAULT 'new_lead'
    CHECK (contact_status IN (
      'new_lead',
      'contacted',
      'interested',
      'proposal_sent',
      'negotiating',
      'won',
      'on_hold',
      'not_interested'
    )),
  follow_up_date TEXT,
  last_contacted_at TEXT,
  business_intake_json TEXT NOT NULL DEFAULT '{}',
  assigned_website_id TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT 'pending_preview'
    CHECK (approval_status IN ('pending_preview', 'changes_requested', 'approved')),
  approval_note TEXT NOT NULL DEFAULT '',
  approved_at TEXT,
  approved_by_customer_name TEXT NOT NULL DEFAULT '',
  delivery_status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (delivery_status IN ('not_started', 'in_development', 'preview_ready', 'approved', 'delivered')),
  delivered_at TEXT,
  updated_by_owner_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_owner_customer_crm_email
  ON owner_customer_crm(LOWER(customer_email));

CREATE INDEX IF NOT EXISTS idx_owner_customer_crm_status_followup
  ON owner_customer_crm(contact_status, follow_up_date);

CREATE INDEX IF NOT EXISTS idx_owner_customer_crm_delivery
  ON owner_customer_crm(delivery_status, approval_status);

CREATE TABLE IF NOT EXISTS owner_customer_crm_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_key TEXT NOT NULL,
  customer_user_id TEXT NOT NULL DEFAULT '',
  website_id TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'call'
    CHECK (channel IN ('call', 'whatsapp', 'email', 'in_person', 'system', 'approval', 'delivery')),
  outcome TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL,
  follow_up_date TEXT,
  created_by_owner_id TEXT NOT NULL,
  created_by_owner_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_owner_customer_crm_notes_lead
  ON owner_customer_crm_notes(lead_key, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_owner_customer_crm_notes_website
  ON owner_customer_crm_notes(website_id, created_at DESC);
