-- ============================================================================
-- VIJAY VISUALS — D1 MIGRATION 0050: PREMIUM PORTFOLIO TEMPLATE (37th TEMPLATE)
-- Strictly additive & backward-compatible. Preserves all 36 existing tpl-*
-- SKUs, CineBharat, and package rows untouched.
-- Seeds 'tpl-premium-portfolio-37' at ₹2,999 one-time base price with
-- is_active = 0 (requires explicit Owner approval/activation in Owner Dashboard
-- before customer checkout is permitted).
-- Rollback: SET is_active = 0 or DELETE FROM subscription_plans WHERE code = 'tpl-premium-portfolio-37';
-- ============================================================================

PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO subscription_plans (
  code,
  name,
  monthly_price_inr,
  yearly_price_inr,
  setup_fee_inr,
  gst_percent,
  max_websites,
  max_custom_domains,
  max_products,
  max_staff,
  storage_quota_mb,
  monthly_ai_credits,
  features_json,
  is_active
) VALUES (
  'tpl-premium-portfolio-37',
  'Premium Personal & Professional Portfolio',
  2999,
  2999,
  0,
  18,
  1,
  1,
  50,
  1,
  512,
  25,
  '{"templateId":"premium-portfolio-37","category":"Portfolio / Personal Branding / Creative Professional","purchaseType":"one_time_template","updatePeriodMonths":12,"supportPeriodMonths":12,"paidMaintenanceAfterSupport":true,"renewal":"none; optional paid maintenance after support","included":["One-time Portfolio template design licence for one personal/professional website","12 editable portfolio pages & sections (Home, About Me, Skills, Services, Projects, Project Details, Gallery, Resume/CV PDF, Testimonials, Articles, Contact, Privacy Policy)","Dark charcoal-violet & clean light theme switching","No-code visual portfolio editor (projects, skills, services, testimonials, PDF resume & section reorder/visibility)","Responsive preview on desktop, tablet & mobile and explicit publish confirmation","White-label published customer site under your own brand only"],"excluded":["Complete website hosting package beyond starter draft storage (upgrade options shown separately)","Custom domain registration, renewal & business email hosting fees","Third-party paid integrations, video streaming hosting or paid analytics","Ongoing content writing, photography or unlimited custom software development","Lifetime support or guaranteed search rankings"]}',
  0
);

INSERT OR IGNORE INTO template_demo_config (template_id, demo_active, demo_slug, updated_at)
VALUES ('premium-portfolio-37', 1, 'premium-portfolio-37', datetime('now'));
