# Seller-Owned Payment Remediation — Local/Preview Verification

**Date:** 2026-11-30  
**Scope:** Local/Preview only. No deploy, activation, Production access, provider Live call, real payment, refund, payout, settlement, DNS change, or secret change.  
**Baseline branch:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**Baseline HEAD:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`  
**Baseline master:** `36177bcf277edd46e3cd116035db21c4c6577aa3`  

---

## 1. Final verdict

| Scope | Verdict |
| --- | --- |
| Seller-owned payment remediation, local/Preview verification | **PASS** |
| Production launch / Live payment activation | **BLOCKED — NOT READY. DO NOT LAUNCH / DO NOT ACTIVATE / DO NOT DEPLOY.** |

The scoped local/Preview remediation is verified: migration is safe and repeatable locally, tenant isolation fails closed, the seller-owned adapter remains hard-disabled, COD and seller-verified UPI remain pending-only, all online/storefront Cashfree paths fail closed, and the platform package gate still blocks checkout. No source defect requiring a reversible local fix was demonstrated.

This does **not** prove provider truth, seller merchant approval, Live capability, Production parity, real payment confirmation, refund/payout/settlement behavior, GST/legal readiness, or signed business approval. Those remain PENDING/BLOCKED as listed in §8.

---

## 2. Preservation and non-deployment confirmation

| Check | Result |
| --- | --- |
| Branch before/after | `preview/vijay-visuals-p0-safe-2026-11-26` — unchanged |
| HEAD before/after | `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` — unchanged |
| master before/after | `36177bcf277edd46e3cd116035db21c4c6577aa3` — unchanged |
| Staged files before/after | `0` / `0` |
| Uncommitted entries before | `192` |
| Uncommitted entries after this report | `193` — the only added repo file is this report |
| Existing baseline file hashes | `188` regular files re-hashed: `0` mismatches; `4` baseline entries are directories and their status entries remain unchanged |
| Commit / push / merge / stash / rebase / master change | **None performed** |
| Deploy / branch-host parity change | **None performed** |
| Production D1 / remote D1 / Production database access | **None performed** |
| DNS / secrets / payment settings | **No reads or writes to real configuration** |
| Provider calls | **None. No Cashfree/Razorpay/Supabase/Live endpoint was called by the verification harness.** |
| Real payments / refunds / payouts / settlements | **None performed** |

Baseline preservation sources:

- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-verification-baseline-status.txt`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-verification-baseline-hashes.txt`

The four directory status entries (`functions/api/razorpay/`, `reports/assets/`, `reports/visual-evidence/`, `supabase/rollback/`) were intentionally not SHA-256 hashed because they are directories; they were unchanged in `git status --short`.

---

## 3. Migration evidence — isolated local Preview D1 only

All Wrangler commands used the explicit `--local` flag and targeted `vijay-visuals-preview`. The local D1 UUID shown by Wrangler was `04ebaf6a-ff38-445c-889d-1fb391548a41` under `.wrangler\state\v3\d1`. No `--remote`, no `--env production`, no deploy.

Evidence log: `C:\Users\vijay\AppData\Local\Temp\opencode\preview-verification-migration.log`

| Step | Command / action | Result |
| --- | --- | --- |
| LIST_BEFORE | `npx.cmd wrangler d1 migrations list vijay-visuals-preview --local` | **PASS** — `No migrations to apply!`, exit `0` |
| ROLLBACK | `npx.cmd wrangler d1 execute vijay-visuals-preview --local --file=cloudflare/d1/rollback/0032_seller_owned_gateway_config_rollback.sql` | **PASS** — `2 commands executed successfully`, exit `0` |
| LIST_AFTER_ROLLBACK | `npx.cmd wrangler d1 migrations list vijay-visuals-preview --local` | **PASS** — exactly `0032_seller_owned_gateway_config.sql` pending, exit `0` |
| APPLY | `npx.cmd wrangler d1 migrations apply vijay-visuals-preview --local` | **PASS** — `4 commands executed successfully`; migration status `✅`, exit `0` |
| LIST_AFTER_APPLY | `npx.cmd wrangler d1 migrations list vijay-visuals-preview --local` | **PASS** — `No migrations to apply!`, exit `0` |
| QUERY | `npx.cmd wrangler d1 execute vijay-visuals-preview --local --file=...preview-verification-0032-query.sql` | **PASS** — `3 commands executed successfully`, exit `0` |

Post-apply query facts:

- `seller_owned_gateways` table exists with `website_id TEXT NOT NULL UNIQUE` and `FOREIGN KEY (website_id) REFERENCES customer_website_publications(website_id) ON DELETE CASCADE`.
- `seller_gateway_rows = 0` — the migration seeds no seller gateway rows.
- Migration ledger contains `0032_seller_owned_gateway_config.sql`.

Verified defaults from the applied table SQL:

| Column | Default |
| --- | --- |
| `provider` | `'cashfree'` |
| `status` | `'disabled'` |
| `environment` | `'sandbox'` |
| `api_version` | `'2023-08-01'` |
| `onboarding_verified` | `0` |
| `bank_verified` | `0` |
| `legal_verified` | `0` |
| `live_authorized` | `0` |
| `provider_verification_required` | `1` |
| `server_confirmation_required` | `1` |
| `checkout_enabled` | `0` |

An independent in-memory replay of all schema/migrations also confirmed zero seeded rows and the same disabled defaults.

---

## 4. Runtime isolation and fail-closed evidence — local mocked harness

Harness: `C:\Users\vijay\AppData\Local\Temp\opencode\preview-verification-runtime.mjs`  
Log: `C:\Users\vijay\AppData\Local\Temp\opencode\preview-verification-runtime.log`  
Final result: **13 PASS / 0 FAIL**.

The harness imported the real handlers, used an in-memory SQLite/D1 shim, stubbed Supabase auth with `.invalid` URLs, and threw on any unexpected network call. It never contacted a provider or Production service.

One initial harness probe failed because the test signature used a seconds timestamp while the webhook handler requires a millisecond `x-webhook-timestamp`. This was a harness defect, not a product defect. The harness timestamp was corrected and the full suite was rerun: 13 PASS / 0 FAIL.

| # | Probe | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Migration 0032 leaves zero seeded rows in in-memory replay; disabled defaults intact | PASS | `seller_owned_gateways` count `0`; default assertions |
| 2 | Seed two isolated sellers, products, and one historical global storefront ledger row | PASS | 2 publications, 2 gateway rows |
| 3 | Seller A/B gateway isolation: mismatched owner never reads the other row | PASS | Wrong-owner lookups return `authorized=false`, `configurationValid=false`, reason `No seller-owned gateway...` |
| 4 | Seller A default configuration is disabled and fails closed | PASS | Reasons include not verified, onboarding, bank, legal, not enabled, adapter disabled |
| 5 | COD checkout creates a pending order with no gateway ledger | PASS | HTTP `201`; `paymentMethod=cod`; `payment_status=pending`; `gateway_order_id=''`; stock `5→4`; no `fetch`; no `cashfree_payments` row |
| 6 | Seller-verified UPI checkout records only a reference and stays pending | PASS | HTTP `201`; `paymentMethod=upi_reference`; `payment_status=pending`; reference stored in `gateway_payment_id`; no gateway ledger; no `fetch` |
| 7 | Seller B checkout uses only Seller B product and stock | PASS | Order `website_id=seller-b-site`, `owner_id=owner-b`; Seller B stock `5→4`; Seller A stock unchanged from prior probes |
| 8 | Cross-tenant product access rejected for Seller A | PASS | HTTP `400`, `no longer available`; no order created |
| 9 | Online Cashfree checkout returns `SELLER_GATEWAY_NOT_READY` before stock reservation | PASS | HTTP `503`, `code=SELLER_GATEWAY_NOT_READY`; reason includes adapter disabled; no order, no stock change, no ledger row, no `fetch` |
| 10 | Signed global Cashfree success webhook cannot mark storefront order paid | PASS | HTTP `503`, `status=SELLER_GATEWAY_NOT_READY`; no `fetch`; store order remains `pending`; ledger remains `CREATED` |
| 11 | Cashfree verify cannot mark storefront order paid or grant entitlement | PASS | HTTP `503`, `status=SELLER_GATEWAY_NOT_READY`, `verified=false`, `paymentCompleted=false`, `entitlementGranted=false`; no `fetch`; order/ledger unchanged |
| 12 | Platform package checkout remains refund-policy gated and seller-gateway-free | PASS | HTTP `403`, `status=checkout_blocked_refund_policy`; no Cashfree call; source has no `_sellerGateway` import |
| 13 | All locally created orders remain pending and uncollected by global Cashfree | PASS | COD, UPI, and Seller B orders all `pending`; zero matching `cashfree_payments` rows |

### Source guards confirmed by direct inspection

| Guard | Evidence |
| --- | --- |
| Seller adapter hard-disabled | `functions/api/payments/_sellerGateway.ts:13` — `SELLER_OWNED_CHECKOUT_ENABLED = false`; `:190-195` — disabled reason and `authorized = false` |
| Tenant-scoped lookup | `functions/api/payments/_sellerGateway.ts:108-117` — `WHERE website_id = ? AND owner_id = ?`; `:128-132` — identity rechecking |
| Global credential rejection | `functions/api/payments/_sellerGateway.ts:169-179` — tenant-scoped env-name requirement |
| Online method normalization | `functions/api/orders.ts:93-98` — `cashfree_online`, `online`, `cashfree`, `razorpay_online` all normalize to `cashfree_online` |
| Storefront online 503 | `functions/api/orders.ts:151-169` — `SELLER_GATEWAY_NOT_READY`, HTTP `503`, before stock reservation |
| Webhook fail-closed | `functions/api/webhooks/cashfree.ts:608-630` — storefront order lookup, `SELLER_GATEWAY_NOT_READY`, HTTP `503`, before ledger mutation path |
| Verify fail-closed | `functions/api/payments/cashfree/verify.ts:292-311` — `verified=false`, `paymentCompleted=false`, `entitlementGranted=false`, HTTP `503` |
| Platform refund-policy gate | `functions/api/payments/cashfree/create-order.ts:47-55` — `checkout_blocked_refund_policy`, HTTP `403` |
| Platform dedicated webhook secret gate | `functions/api/payments/cashfree/create-order.ts:72-80` — `webhook_setup_required`, HTTP `503` |
| Platform Live authorization gate | `functions/api/payments/cashfree/create-order.ts:83-95` — `live_payment_authorization_required`, HTTP `403` |
| Storefront payment UI | `src/components/StorefrontView.tsx:384`, `:2721`, `:2733-2739`, `:2783-2799` — only `cod` and `upi_reference`; UPI remains Pending until owner verification |
| Demo disabled-message fallback | `src/components/StorefrontView.tsx:2741-2746` — exact "Payment methods (COD / seller-verified UPI) are not enabled by this business yet..." message |

---

## 5. Regression suite matrix — every executed test

All commands exited `0`. Logs are under `C:\Users\vijay\AppData\Local\Temp\opencode\`.

| Command | Result | Log |
| --- | --- | --- |
| `npm run test:seller-owned-payment` | **PASS** — `13 PASS / 0 FAIL` | `preview-verification-test-seller-owned-payment.log` |
| `npm run test:direct-seller-architecture` | **PASS** — `12 PASS / 0 FAIL` | `preview-verification-test-direct-seller-architecture.log` |
| `npm run test:gst-unregistered` | **PASS** — `15 PASS / 0 FAIL` | `preview-verification-test-gst-unregistered.log` |
| `npm run test:webhooks` | **PASS** — `16 passed, 0 failed` | `preview-verification-test-webhooks.log` |
| `npm run test:cashfree-hardening` | **PASS** — `15 passed, 0 failed` | `preview-verification-test-cashfree-hardening.log` |
| `npm run test:cashfree-security` | **PASS** — `36 PASSED, 0 FAILED` | `preview-verification-test-cashfree-security.log` |
| `npm run test:cashfree-safety` | **PASS** — `22 passed, 0 failed` | `preview-verification-test-cashfree-safety.log` |
| `npm run test:cashfree-webhook-freshness` | **PASS** — `11 passed, 0 failed` | `preview-verification-test-cashfree-webhook-freshness.log` |
| `npm run test:cashfree-architecture` | **PASS** — `9 passed, 0 failed` | `preview-verification-test-cashfree-architecture.log` |
| `npm run test:sandbox-payment` | **PASS** — `34 PASSED, 0 FAILED` | `preview-verification-test-sandbox-payment.log` |
| `npm run test:customer-experience` | **PASS** — `28 passed, 0 failed` | `preview-verification-test-customer-experience.log` |
| `npm run test:preview-targeted-fixes` | **PASS** — `15/15 groups` | `preview-verification-test-preview-targeted-fixes.log` |
| `npm run test:preview` | **PASS** — `9 passed, 0 failed` | `preview-verification-test-preview.log` |
| `npm run test:preview-auth-config` | **PASS** — `17/17` | `preview-verification-test-preview-auth-config.log` |
| `npm run test:razorpay-preview` | **PASS** — `55 passed, 0 failed` | `preview-verification-test-razorpay-preview.log` |
| `npm run test:razorpay-checkout` | **PASS** — `21 PASS / 0 FAIL` | `preview-verification-test-razorpay-checkout.log` |
| `npx tsx scripts/test-p0-launch-fixes.ts` | **PASS** — `22 passed, 0 failed` | `preview-verification-test-p0-launch-fixes.ts.log` |
| `npx tsx scripts/test-business-owner-dashboard.ts` | **PASS** — `110 PASSED, 0 FAILED` | `preview-verification-test-business-owner-dashboard.ts.log` |
| `npx tsx scripts/test-owner-role-and-dashboard.ts` | **PASS** — `12 platform Owner checks` | `preview-verification-test-owner-role-and-dashboard.ts.log` |
| `npx tsx scripts/test-customer-delivery-order-workflow.ts` | **PASS** — `12 local checks` | `preview-verification-test-customer-delivery-order-workflow.ts.log` |
| `npx tsx scripts/test-cashfree-idempotency.ts` | **PASS** — `41 [PASS], 0 [FAIL]` | `preview-verification-test-cashfree-idempotency.ts.log` |
| `npx tsx scripts/test-cashfree-integration.ts` | **PASS** — `26 PASSED, 0 FAILED` | `preview-verification-test-cashfree-integration.ts.log` |
| `npx tsx scripts/test-razorpay-test-mode.ts` | **PASS** — `9 passed, 0 failed` | `preview-verification-test-razorpay-test-mode.ts.log` |
| `npx tsx scripts/test-preview-completion-regressions.ts` | **PASS** — `18/18` | `preview-verification-test-preview-completion-regressions.ts.log` |
| Local runtime probes (§4) | **PASS** — `13 PASS / 0 FAIL` | `preview-verification-runtime.log` |

Totals: **25 suites, 591 PASS assertions, 0 FAIL** in the final reruns.

### Build and static checks

| Check | Result | Log |
| --- | --- | --- |
| `npm run lint` (`tsc --noEmit` + lint) | **PASS** — exit `0` | `preview-verification-lint.log` |
| `npm run build` | **PASS** — exit `0` | `preview-verification-build.log` |
| `git diff --check` | **PASS** — exit `0`; only pre-existing LF→CRLF warnings, no whitespace errors | shell output in §2 verification |
| Preservation hash comparison | **PASS** — `188` regular baseline files unchanged, `4` directory status entries unchanged | `preview-verification-baseline-hashes.txt` |

---

## 6. Browser / visual evidence — local Vite only

The local Vite server was started on `127.0.0.1:5173` with intentionally invalid Supabase values (`https://supabase.invalid`, `local-anon-key`) so no real backend could be reached. No deployed or Production browser tab was used for this verification.

Screenshot artifacts (outside the repository):

| Artifact | Path |
| --- | --- |
| Desktop storefront cart/payment panel | `C:\Users\vijay\AppData\Local\Temp\opencode\preview-visual-evidence\storefront-desktop-cart.png` |
| 390×844 storefront cart/payment panel | `C:\Users\vijay\AppData\Local\Temp\opencode\preview-visual-evidence\storefront-mobile-390-cart.png` |
| Owner dashboard local access gate | `C:\Users\vijay\AppData\Local\Temp\opencode\preview-visual-evidence\owner-dashboard-local.png` |
| Customer/workspace dashboard hub local gate | `C:\Users\vijay\AppData\Local\Temp\opencode\preview-visual-evidence\customer-dashboard-hub-local.png` |

### Storefront (`/site/deccan-royal-couture`)

Observed local UI:

- Demo banner: `ILLUSTRATIVE DEMO — NOT A REAL BUSINESS`; entire storefront is sample data; orders, payments, messages, and form submissions are disabled.
- Cart panel after adding a local sample item: `Shopping Cart & Checkout`, subtotal `₹18,900`, delivery fee `₹0`.
- Payment panel includes `256-Bit SSL Encrypted` but shows:
  `Payment methods (COD / seller-verified UPI) are not enabled by this business yet. Please place your order via WhatsApp below.`
- No Cashfree/Razorpay/online payment option is shown in this demo storefront.
- Narrow-viewport evidence used a same-origin 390×844 iframe; the embedded document reported `window.innerWidth = 390`, and the same disabled-payment message was present.

Result: **PASS** for local/Preview visual fail-closed behavior. No real order or payment was placed.

### Dashboards

| Route | Observed local UI | Result |
| --- | --- | --- |
| `/dashboards/platform-owner` | `Owner access required`; workspace restricted to the verified Business Owner account; Super Admin and customer sessions cannot access it | **PASS** — local Owner gate visible without using real auth |
| `/dashboards` | `Sign In to Access Role Workspaces` | **PASS** — local workspace hub gate visible |

Local console observations, recorded honestly and not treated as payment defects:

- `/api/auth/config` returned `404` because the standalone Vite server has no attached Cloudflare Functions API.
- `Failed to load platform directory: API endpoint is unavailable or returned HTML instead of JSON` appeared for local Vite pages.
- The dashboard hub showed React warnings for `stop-color`/`stop-opacity` DOM properties.
- These are local harness/UI observations. They do not authorize payments or alter the payment gates. Authenticated Owner/Customer dashboard data rendering remains **PENDING** because no real auth/backend was used.

---

## 7. Exact files changed by this verification

**Repository files changed/added:**

| File | Change |
| --- | --- |
| `reports/SELLER-PAYMENT-PREVIEW-VERIFICATION.md` | **Added** — this report |

No existing repository file was edited by this verification. All harness scripts, logs, and screenshots live outside the repository under `C:\Users\vijay\AppData\Local\Temp\opencode\`.

Important pre-existing modified/untracked files from the preserved baseline were not touched; they include, among 192 entries, `functions/api/orders.ts`, `functions/api/payments/cashfree/create-order.ts`, `functions/api/payments/_readiness.ts`, and `src/components/StorefrontView.tsx`. Their hashes remain unchanged.

---

## 8. PENDING / BLOCKED items — no exaggeration of readiness

| Item | Status |
| --- | --- |
| Seller-owned provider credentials, onboarding proof, bank verification, legal verification | **PENDING** — no real seller-owned gateway can authorize checkout |
| `SELLER_OWNED_CHECKOUT_ENABLED` | **HARD DISABLED** in this Preview build (`false`) |
| Cashfree ticket `9083076` | **REJECTED** — current LOB ineligible; no reapplication or circumvention |
| Cashfree for platform checkout | Remains disabled by refund-policy/readiness gates |
| Cashfree for storefront proceeds | Removed/blocked; global merchant credential fallback is rejected |
| Razorpay Live approval | **PENDING** until written provider confirmation; no Live activation |
| GST Section 24/52, GSTR-8, invoice identity, registered-seller display | **PENDING** — CA review required; GST status does not unlock payments, webhook trust, entitlements, Live readiness, payouts, or admin permissions |
| B1–B19 production blockers | **OPEN** |
| Signed O/A decisions | **0/26 signed** — open |
| Production parity / deployed branch-host parity | **UNVERIFIED** locally; no deploy was performed |
| Live authenticated provider verification | **PENDING** — no provider call was made |
| Real payment / refund / payout / settlement truth | **NOT TESTED** — no real money movement |
| UPI-reference confirmation | **PENDING seller verification** — local order remains pending; a UTR/reference alone is not payment verification |
| Authenticated Owner/Customer dashboard data QA | **PENDING** — only unauthenticated local gate screens were captured |
| Production launch | **BLOCKED — NOT READY / DO NOT LAUNCH / DO NOT ACTIVATE / DO NOT DEPLOY** |

---

## 9. Conclusion

The local/Preview seller-payment remediation is complete and verified to the extent possible without provider credentials, Live authorization, Production parity, or signed business approval. The failure modes are safe: no global Cashfree fallback, no seller cross-tenant leakage, no online storefront checkout, no false paid state from webhook/verify, and no entitlement grant from a storefront order.

**Scoped verdict: PASS.**  
**Launch/Live verdict: BLOCKED.** Production, Live providers, real payments, refunds, payouts, settlements, DNS, secrets, commits, pushes, merges, stashes, and master were untouched.
