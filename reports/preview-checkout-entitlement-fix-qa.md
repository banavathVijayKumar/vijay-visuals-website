# Preview checkout entitlement fix — QA report

Date: 2026-11-28
Scope: Preview source, Preview D1, and local regression suites only.
Stop condition honoured: no deploy, no push, no Production access, no live Cashfree calls, no new orders or payments, no secrets exposed.

## Status

| Scope | Result |
| --- | --- |
| Scoped checkout entitlement/provisioning code fixes | **PASS** |
| Preview D1 migration + targeted existing-order repair | **PASS** |
| Checkout-related regression suites | **PASS** |
| Deployment / end-to-end live replay | **BLOCKED** by instruction and unavailable signed-secret replay |
| Unrelated `test:preview-targeted-fixes` suite | **FAIL (pre-existing, unchanged middleware)** |

I am not claiming the full deployed checkout is fixed until the Preview build is deployed and a signed duplicate webhook can be replayed against it. All scoped code-level and local regression evidence is green.

## Root causes found

1. **One-time packages could fall through to the recurring path.** Classification depended on a narrow plan-code check in separate webhook and verify implementations. A nonmatching/stale package reference created `tenant_subscriptions` rows instead of a `tenant_lifetime_entitlements` row.
2. **No payment-identity uniqueness for subscription provisioning.** The old guards only checked `gateway_subscription_id` at insert time. Webhook, checkout verification, and retry paths had no shared stable key, so the same Cashfree payment could be provisioned more than once.
3. **Webhook flow label was path-dependent.** `flow_type` started as `seller_order` and was only overwritten in selected branches. Some paths therefore persisted website-package events with the wrong label. Event identity was also not consistently written from the canonical payment identity.
4. **`package-status` used a fallback-capable entitlement check.** A verified paid `platform_payments` row or Super Admin bypass could make `canPublish` true while `tenant_lifetime_entitlements` was empty.
5. **Publication was not gated on a durable entitlement re-read.** Evidence showed the site published before the erroneous subscription rows and webhook processing were recorded.

## Fixes implemented

- Added shared `functions/api/payments/_websitePackageProvisioning.ts` used by both webhook and checkout verification:
  - authoritative one-time package classification from persisted entity type, purpose, plan code, and billing cycle;
  - one verified payment maps to one durable lifetime entitlement;
  - entitlement is provisioned, re-read from D1, and only then may publication occur;
  - recurring plans keep real monthly/yearly subscriptions with a stable per-payment idempotency key;
  - storefront seller orders never enter the website-entitlement path.
- `functions/api/_tenantAccess.ts`:
  - added stable `paymentReference` support to `provisionLifetimeEntitlement`;
  - re-read-by-payment-identity on retries/replays;
  - added `checkDurablePackageEntitlement` with no Super Admin bypass, no paid-ledger fallback, and no acceptance of website package codes as subscriptions.
- `functions/api/customer/package-status.ts` now derives `canPublish`, `packageStatus`, `isLifetime`, and validity copy from durable entitlement rows. A verified payment without a durable entitlement is pending/none, never active.
- `functions/api/webhooks/cashfree.ts` resolves `flow_type` from the persisted payment row before dedupe, records canonical `payment_id_normalized`, and uses the shared provisioning path.
- `functions/api/payments/cashfree/verify.ts` uses the same shared path and reports `entitlementId`.
- Added `paymentReference` to the other one-time entitlement callers (`admin/deliveries.ts`, `tenants.ts`, `payments/platform/[id]/retry-delivery.ts`).

## Migration and Preview D1 repair

New migration: `cloudflare/d1/migrations/0030_website_package_entitlement_idempotency.sql`
- Adds `tenant_lifetime_entitlements.payment_reference` with a partial unique index.
- Adds `tenant_subscriptions.idempotency_key` with a partial unique index.
- Historical rows keep the empty default key and are not rewritten or deleted.

Applied to Preview D1 only (`vijay-visuals-preview`): 4 additive queries, succeeded.

Targeted repair for the existing verified order:
- One active `one_time_purchase` entitlement created for the already-verified starter website package payment; customer/tenant/package were taken from the authoritative ledger row, not from a client payload.
- Cashfree payment ID stored as both `source_reference` and `payment_reference`.
- One `platform_payment_entitlements` link created.
- Verification query: `durable_entitlements=1`, `payment_links=1`, `historical_subscriptions=2`.
- The two pre-existing duplicate subscription rows were deliberately left untouched as historical records; the new unique key prevents future duplicates.

## Changes made

Code / migration:
- `functions/api/_tenantAccess.ts`
- `functions/api/customer/package-status.ts`
- `functions/api/payments/cashfree/verify.ts`
- `functions/api/webhooks/cashfree.ts`
- `functions/api/payments/_websitePackageProvisioning.ts` (new)
- `functions/api/admin/deliveries.ts`
- `functions/api/tenants.ts`
- `functions/api/payments/platform/[id]/retry-delivery.ts`
- `cloudflare/d1/migrations/0030_website_package_entitlement_idempotency.sql` (new)

Tests / reports:
- `scripts/test-website-package-entitlement.ts` (new)
- `scripts/test-cashfree-safety-fixes.ts` (updated ordering assertion for the shared helper)
- `reports/preview-checkout-entitlement-fix-qa.md` (new)
- Earlier evidence-phase report files remain in the working tree: `reports/final-production-readiness-report.md`, `reports/final-vijay-visuals-implementation-completion.md`, `reports/vijay-visuals-complete-requirements-audit.md`, `reports/complete-customer-workflow-qa.md`, `reports/customer-ecommerce-journey-live-qa-report.md`.

## Test results

| Suite | Result |
| --- | ---: |
| `tsc --noEmit` (`npm run lint`) | PASS |
| `vite build` (`npm run build`) | PASS |
| New website-package entitlement regressions | 9/9 PASS |
| Lifetime entitlements | 12/12 PASS |
| Cashfree idempotency | 41 checks PASS |
| Cashfree money/access safety | 13/13 PASS |
| Cashfree payment hardening | 15/15 PASS |
| Cashfree webhook freshness | 11/11 PASS |
| Webhook signature security | 16/16 PASS |
| Cashfree-only architecture | 9/9 PASS |
| Cashfree security | 36/36 PASS |
| Cashfree integration | 26/26 PASS |
| Sandbox payment flow | 34/34 PASS |
| Website workflow regressions | 19/19 PASS |
| Consolidated priority fixes | 46/46 PASS |
| Preview blocker fixes | 9/9 PASS |
| Preview completion regressions | 17/17 PASS |
| Purchase system | 70/70 PASS |
| Launch blocker security | 10/10 PASS |
| P0 launch fixes | 22/22 PASS |
| Priority fix 9 workflows | 8/8 PASS |
| Priority fix 10 Cashfree wishlist | 21/21 PASS |
| Master priority fix 3 | 79/79 PASS |
| Preview targeted fixes | **FAIL — pre-existing unrelated stale assertion** |

`git diff --check` produced no errors (only existing CRLF normalization warnings).

## Blockers / remaining work

- **Deployment blocked by instruction:** stop after Preview fixes and QA; no deploy or push was performed.
- **Live signed duplicate-webhook replay blocked:** Cloudflare exposes the Cashfree webhook secret masked/unavailable through authorised tooling; no dashboard resend was performed and no secret was unmasked, logged, or used. Duplicate safety is proven by local idempotency and webhook suites instead.
- **Unrelated pre-existing suite failure:** `scripts/test-preview-targeted-fixes.ts` stops at `/marketplace` expected `false` while the unchanged `functions/_middleware.ts` intentionally includes `/marketplace` in its SPA-shell route set. This file was not modified by this work and is not part of the checkout flow.
- Historical duplicate subscription rows remain in Preview D1 by design; they were not deleted or rewritten.
