-- ============================================================================
-- Migration 0030: Website-package entitlement idempotency
-- Preview code-fix companion. Strictly additive; historical rows keep the
-- empty default key and are never rewritten or deleted.
-- ============================================================================

ALTER TABLE tenant_lifetime_entitlements ADD COLUMN payment_reference TEXT NOT NULL DEFAULT '';
ALTER TABLE tenant_subscriptions ADD COLUMN idempotency_key TEXT NOT NULL DEFAULT '';

-- One durable lifetime entitlement per verified Cashfree payment.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_lifetime_payment_reference
  ON tenant_lifetime_entitlements(payment_reference)
  WHERE payment_reference <> '';

-- One recurring subscription per verified Cashfree payment. Historical
-- duplicate subscriptions keep an empty key and remain untouched.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_subscriptions_idempotency_key
  ON tenant_subscriptions(idempotency_key)
  WHERE idempotency_key <> '';
