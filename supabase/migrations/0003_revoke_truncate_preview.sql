-- PREVIEW ONLY — DO NOT APPLY TO PRODUCTION (glfeuwzaaazeqcbcsckm).
-- Target: verified Preview Supabase project nflqxcrgwxoqvqbveisq.
-- Purpose: remove unsafe TRUNCATE privileges evidenced in
-- reports/final-external-launch-readiness-audit.md (H-07 / SEC-06) and
-- reports/PRE-LAUNCH-REMAINING-BLOCKERS.md. RLS does not protect TRUNCATE.
-- Scope: only the four tables with explicit live TRUE evidence. No data change,
-- no policy/trigger/service_role change, no Production resource touched.
-- Reversible by supabase/rollback/0003_revoke_truncate_preview_rollback.sql.

REVOKE TRUNCATE ON TABLE
  public.profiles,
  public.customer_websites,
  public.orders,
  public.shop_orders
FROM anon, authenticated;
