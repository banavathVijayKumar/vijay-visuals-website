-- PREVIEW ONLY — DO NOT APPLY TO PRODUCTION (glfeuwzaaazeqcbcsckm).
-- Reverses exactly supabase/migrations/0003_revoke_truncate_preview.sql.
-- Restores ONLY the four role grants removed by migration 0003. This intentionally
-- restores the prior unsafe TRUNCATE privilege; use only to reverse a Preview
-- application. No data change, no policy/trigger/service_role change.

GRANT TRUNCATE ON TABLE
  public.profiles,
  public.customer_websites,
  public.orders,
  public.shop_orders
TO anon, authenticated;
