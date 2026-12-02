# VIJAY VISUALS — SELLER-OWNED PAYMENT ARCHITECTURE REMEDIATION

**Status:** LOCAL / PREVIEW REMEDIATION COMPLETE — **NO PRODUCTION ACTION**  
**Production launch decision:** **NOT READY — DO NOT LAUNCH / DO NOT ACTIVATE / DO NOT DEPLOY**  
**Date:** 2026-11-30  
**Branch:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**HEAD at start and end of pass:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`  
**Master at end of pass:** `36177bcf277edd46e3cd116035db21c4c6577aa3`  
**Staged changes:** `0`  
**Uncommitted files before this report file:** `191` (baseline `186` + five changes from this pass)  
**Uncommitted files after this report file:** `192`  
**Commit / push / merge / stash / rebase / master change:** NONE  
**Preview / Production deploy in this pass:** NONE  
**Production, remote D1, DNS, secret, payment-setting or payment activation in this pass:** NONE  
**Provider call, reapplication, account circumvention, real payment/refund/payout/settlement:** NONE  

## 1. Scope and controlling constraints

This pass changed only local/Preview source, local test code, local migration files, and this report. It did not access a provider dashboard/API, Production D1, Production DNS, Production secrets, or any Live payment setting.

Controlling provider facts recorded from the user-supplied ticket information:

- Cashfree ticket `9083076`: **REJECTED — current LOB ineligible**.
- No reapplication or account circumvention was attempted, authorized, or performed.
- Cashfree must remain disabled for platform checkout and is now also removed from storefront checkout.
- Razorpay Live approval remains **PENDING** until written provider confirmation.
- Seller-owned direct gateway architecture is a separate, currently unimplemented design track.

No GSTIN, legal entity, address, GST rate, invoice series, policy term, provider approval, or O/A decision was invented.

## 2. Exact changes

### 2.1 Storefront global Cashfree path disabled

| File | Change |
|---|---|
| `functions/api/orders.ts` | Removed `createEdgeCashfreeOrder`, notify/return URL helpers, gateway order creation, Cashfree payment-ledger insertion, and gateway fields from the order response. Any normalized `cashfree_online` / `online` / `cashfree` / `razorpay_online` storefront request now fails closed with HTTP `503` and `code: SELLER_GATEWAY_NOT_READY` before stock reservation. Store orders are written with an empty `gateway_order_id`. |
| `src/components/StorefrontView.tsx` | Removed Cashfree online-payment selection, auto-selection, popup initiation, response fields, method badges, and the Cashfree client import. Storefront checkout now exposes only COD and seller-verified UPI reference. |
| `functions/api/webhooks/cashfree.ts` | Added a storefront-order owner lookup and seller-gateway authorization guard before production readiness checks and before any authoritative provider confirmation. A valid signed Cashfree success webhook for a storefront order now returns `503 SELLER_GATEWAY_NOT_READY` and cannot mark seller proceeds paid through global credentials. Platform package/template webhook behavior is unchanged. |
| `functions/api/payments/cashfree/verify.ts` | Added the same fail-closed storefront guard after existing ownership checks and before any Cashfree order/payment lookup. Platform package verification is unchanged. |

**Result:** no active storefront code path can call the rejected global Cashfree merchant account, create a storefront Cashfree ledger, or confirm storefront proceeds from that account.

### 2.2 Seller-owned gateway design — strict tenant isolation, disabled by default

| File | Change |
|---|---|
| `cloudflare/d1/migrations/0032_seller_owned_gateway_config.sql` | New additive, local/Preview migration. Creates `seller_owned_gateways` keyed by `website_id` and `owner_id`. Defaults are `status='disabled'`, `checkout_enabled=0`, `provider_verification_required=1`, `server_confirmation_required=1`, `onboarding_verified=0`, `bank_verified=0`, `legal_verified=0`, and `live_authorized=0`. Stores only non-secret environment-variable names. No rows are inserted. |
| `cloudflare/d1/rollback/0032_seller_owned_gateway_config_rollback.sql` | New local rollback that drops the table and removes the migration record. |
| `functions/api/payments/_sellerGateway.ts` | New server-only guard. `SELLER_OWNED_CHECKOUT_ENABLED = false` is a hardcoded Preview kill switch. Configuration is looked up by `website_id` **and** `owner_id`; a row belonging to another owner is never read. Global Cashfree env names such as `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, and `CASHFREE_WEBHOOK_SECRET` are explicitly rejected. The guard requires verified onboarding, bank, legal, provider verification, server confirmation, and Live authorization where applicable. It returns reasons only — never secret values. |

**Result:** the seller-owned model is designed but **not enabled**. A verified row still cannot authorize checkout while the local kill switch is false. No seller credentials, webhook, onboarding record, legal decision, or Live capability was created or verified.

### 2.3 Platform package/template checkout preserved

No production platform package/template checkout file was modified. Specifically, these remained unchanged in this pass:

- `functions/api/payments/cashfree/create-order.ts`
- `functions/api/payments/cashfree/refund.ts`
- `functions/api/payments/_readiness.ts`
- platform GST and plan-pricing sources

Existing platform gates were verified by regression: platform Cashfree order creation still requires webhook secret configuration and `getPaymentReadiness().readyForLivePayments`; the webhook and verify endpoints still require authoritative provider `SUCCESS`, exact amount/currency checks, and idempotency. Platform checkout files were not given any seller-gateway import or fallback.

### 2.4 No fake split, payout, or settlement

The seller-owned design contains no transfer, split, payout, vendor, or beneficiary provider route. No code was added to call `/splits`, `/payouts`, `/transfers`, or to create a Cashfree split/transfer. No settlement ledger was activated. Existing zero-fee `pending_activation` reconciliation rows remain local ledger evidence only.

### 2.5 Razorpay

No Razorpay code, key, account, webhook, or Live setting was changed. Local source gates still reject `rzp_live_` keys and non-Preview branch/host usage. **Razorpay Live approval remains PENDING until written provider confirmation.**

### 2.6 Test and tooling changes

| File | Change |
|---|---|
| `scripts/test-seller-owned-payment-remediation.ts` | New local-only suite: 9 static guards and 4 runtime guards using in-memory SQLite. Covers cross-tenant access, global-credential fallback, payment ownership, kill-switch behavior, webhook signature verification, platform-gate preservation, Razorpay Live blocking, and absence of fake money routes. |
| `package.json` | Added `test:seller-owned-payment`. |
| `scripts/test-direct-seller-payment-architecture.ts` | Updated the old storefront gateway-order assertions to assert the new fail-closed path; pending evidence now states that `cashfreeOnlineReady` still exists in tenant mapping but is no longer used by storefront checkout. |
| `scripts/test-cashfree-only-architecture.ts` | Updated active-checkout assertion to verify storefront no longer brokers global Cashfree instead of expecting `createEdgeCashfreeOrder`. |
| `scripts/test-cashfree-safety-fixes.ts` | Updated the readiness test: platform Live paths still require readiness; storefront must fail closed with `SELLER_GATEWAY_NOT_READY`. |
| `scripts/test-p0-launch-fixes.ts` | Updated stock-reservation ordering assertion to require the seller-gateway guard before the atomic D1 batch and no `createEdgeCashfreeOrder` in storefront order creation. |

These are test-only updates aligned with the required architecture change; no test was weakened to hide a FAIL.

## 3. Verification results

All commands were run locally on the current branch. No `--remote`, `--env production`, provider endpoint, Live key, or real-money command was used.

### 3.1 Local suites

| Command / script | Result |
|---|---|
| `npm.cmd run test:seller-owned-payment` | **13 PASS / 0 FAIL** |
| `npm.cmd run test:direct-seller-architecture` | **12 PASS / 0 FAIL** |
| `npm.cmd run test:gst-unregistered` | **15 PASS / 0 FAIL** |
| `npm.cmd run test:webhooks` | **16 PASS / 0 FAIL** |
| `npm.cmd run test:cashfree-hardening` | **15 PASS / 0 FAIL** |
| `npm.cmd run test:cashfree-security` | **36 PASS / 0 FAIL** |
| `npm.cmd run test:cashfree-safety` | **22 PASS / 0 FAIL** |
| `npx.cmd tsx scripts/test-cashfree-webhook-freshness.ts` | **11 PASS / 0 FAIL** |
| `npm.cmd run test:cashfree-architecture` | **9 PASS / 0 FAIL** |
| `npx.cmd tsx scripts/test-cashfree-only-architecture.ts` | **9 PASS / 0 FAIL** |
| `npm.cmd run test:sandbox-payment` | **34 PASS / 0 FAIL** |
| `npm.cmd run test:customer-experience` | **28 PASS / 0 FAIL** |
| `npm.cmd run test:preview-targeted-fixes` | **15/15 PASS** |
| `npx.cmd tsx scripts/test-preview-blocker-fixes.ts` | **9 PASS / 0 FAIL** |
| `npm.cmd run test:razorpay-preview` | **55 PASS / 0 FAIL** |
| `npx.cmd tsx scripts/test-razorpay-checkout-ui.ts` | **21 PASS / 0 FAIL** |
| `npx.cmd tsx scripts/test-p0-launch-fixes.ts` | **22 PASS / 0 FAIL** |
| `npx.cmd tsx scripts/test-business-owner-dashboard.ts` | **110 PASS / 0 FAIL** |

### 3.2 Build and source integrity

| Check | Result |
|---|---|
| `npm.cmd run lint` (`tsc --noEmit`) | exit `0` |
| `npm.cmd run build` | exit `0` |
| `git diff --check` | exit `0` |
| Staged changes | `0` |
| Baseline uncommitted lines removed | `0` |

### 3.3 Local-only D1 verification

The new migration was applied, rolled back, and reapplied against the isolated local database only:

- `npx.cmd wrangler d1 migrations apply vijay-visuals-preview --local` — exit `0`
- `npx.cmd wrangler d1 execute vijay-visuals-preview --local --file=cloudflare/d1/rollback/0032_seller_owned_gateway_config_rollback.sql` — exit `0`
- reapply with `--local` — exit `0`

Wrangler output explicitly reported `Resource location: local` and instructed that `--remote` is required for the remote instance. No `--remote` and no `--env production` flag was used.

### 3.4 Evidence limits

These are local static/mocked evidence results. They cannot prove live merchant ownership, provider approval, provider account status, deployed branch/host parity, Production D1 state, or actual payment truth. Local tests do not create or override external approvals.

## 4. Finding matrix

| Finding | Status | Evidence / limit |
|---|---|---|
| Storefront uses rejected global Cashfree credentials | **FAIL (removed locally)** | The path existed before this pass; it is now removed and fails closed locally. Production parity is unverified. |
| Storefront COD / UPI-reference remains available | **PASS (local)** | UI and order endpoint retain only COD and seller-verified UPI. UPI remains pending until seller verification. |
| Seller-owned gateway strict tenant isolation | **PASS (design/local)** | Lookup uses `website_id + owner_id`; cross-tenant runtime guard passes. No seller checkout is enabled. |
| Global credential fallback | **FAIL / BLOCKED** | Runtime guard rejects global env names; order/webhook/verify paths no longer fall back. Cashfree ticket `9083076` remains rejected. |
| Payment ownership / per-seller merchant account | **FAIL (architecture gap)** | No seller-owned provider account is verified or selected. No per-seller destination exists in active code. |
| Provider verification and server-side confirmation | **PENDING** | Design requires them; no provider evidence or Live confirmation exists. |
| Seller checkout disabled until seller verification | **PASS (local)** | Hardcoded `SELLER_OWNED_CHECKOUT_ENABLED = false`; fully configured mock row still cannot authorize checkout. |
| Fake split / payout / settlement | **PASS (absent)** | No split, payout, transfer, vendor or beneficiary route was added. |
| Webhook signature and authoritative confirmation | **PASS (local controls) / PENDING (Live)** | HMAC, timestamp, client-secret fallback, and storefront fail-closed guards pass locally. Production exposure and Live provider truth remain PENDING. |
| Razorpay Live approval | **PENDING** | Source gates pass locally; written provider confirmation is absent. |
| GST Section 24 / Section 52 determination | **PENDING** | CA review required; no tax conclusion was invented. |
| Overall Production launch readiness | **NOT READY — DO NOT LAUNCH** | B1–B19, 0/26 signed O/A decisions, rejected Cashfree ticket, pending Razorpay approval, and unresolved GST/legal/provider facts remain. |

## 5. GST Section 24 / Section 52 questions for CA review

These questions are recorded for CA review only. This pass did not answer, implement, or assume any conclusion.

1. **Section 24 registration:** In the seller-owned model, is each seller separately liable to register under Section 24 based on its own aggregate turnover, and does any COD/UPI-reference or gateway collection change that analysis?
2. **E-commerce operator definition:** Is Vijay Visuals an “e-commerce operator” under Section 2(43) for marketplace facilitation even when seller proceeds are not collected or settled by Vijay Visuals?
3. **Section 52 TCS:** If Section 52 applies, what is the correct TCS rate, taxable base, collection point, and timing for seller proceeds?
4. **UPI-reference / COD:** Does Section 52 TCS apply where payment is transferred directly to a seller UPI ID or paid in cash, and what evidence must the seller/operator retain?
5. **GSTR-8:** Who files GSTR-8, with what periodicity, and how are direct-to-seller UPI-reference and COD orders reconciled if no operator collection occurs?
6. **Supplier/invoice identity:** Who is the supplier of record for the customer invoice/receipt — the seller for goods, Vijay Visuals for package/template fees, or both — and what document wording and series apply?
7. **Registered vs unregistered sellers:** What disclosure, invoice, and tax-display treatment is required when a seller is registered, and how should the server-added tenant GST be shown to the customer?
8. **Exemption/threshold evidence:** What written evidence is required before treating any transaction or seller as outside TCS or registration obligations?
9. **Historical records:** Existing historical records contain 18% references and mixed “Tax Invoice” wording. What remediation, if any, is permitted without rewriting historical documents?
10. **Settlement audit trail:** If no split/payout is implemented, what local ledger evidence is sufficient to demonstrate that Vijay Visuals never received seller proceeds?

Direct-to-seller routing must **not** be treated as automatically removing e-commerce operator GST/TCS obligations.

## 6. Remaining blockers

1. Cashfree ticket `9083076` remains **REJECTED — current LOB ineligible**. No reapplication or circumvention is permitted.
2. No seller-owned provider credentials, merchant account, onboarding proof, bank/UPI verification, legal-owner verification, or written provider confirmation exists.
3. `SELLER_OWNED_CHECKOUT_ENABLED` is false by design; enabling it requires a separately approved provider adapter and written approvals.
4. Razorpay Live approval remains **PENDING** until written provider confirmation.
5. No split/payout/settlement was implemented; no seller fee mechanics were approved.
6. Merchant-account legal owner remains unprovable from source.
7. B1–B19 Production blockers remain open.
8. `reports/OWNER-DECISIONS-CHECKLIST-TE-EN.md` still shows `0/26 signed` across `O-01`–`O-09` and `A-01`–`A-17`.
9. Section 24 / Section 52 / GSTR-8 / invoice / registered-seller display questions remain unresolved by the CA.
10. Production parity of the local fail-closed gates and deployed branch/host is unverified.

## 7. Safety confirmation

- No Production deploy, Production D1/remote access, DNS change, secret change, or payment-setting change.
- No provider dashboard mutation, provider API call, real payment, real refund, payout, transfer, or settlement.
- Cashfree ticket `9083076` was recorded only as supplied status information; no ticket was opened, reopened, replied to, reapplied to, or circumvented.
- No payment activation occurred. Razorpay Live remains PENDING without written provider confirmation.
- No seller-owned gateway was created, selected, activated, or deployed.
- No GSTIN, legal entity, address, rate, invoice series, policy term, or approval was invented.
- No legal, pricing, GST-rate, payment-setting, or authorization-policy change was made.
- No commit, push, merge, stash, rebase, force operation, or master change occurred.
- All pre-existing uncommitted work was preserved; no baseline status line was removed.

**Final decision:** **NOT READY — DO NOT LAUNCH. DO NOT ACTIVATE. DO NOT DEPLOY.**
