# Direct Seller Payment Architecture Audit

**Status:** LOCAL / PREVIEW VERIFICATION COMPLETE — **NO PRODUCTION ACTION**  
**Cashfree ticket update:** `9083076` — current application **REJECTED — current LOB ineligible**. No reapplication or account circumvention. Cashfree remains disabled for platform checkout.  
**Production launch decision:** **NOT READY — DO NOT LAUNCH**  
**Date:** 2026-11-30  
**Branch:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**HEAD at start and end of pass:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`  
**Master at end of pass:** `36177bcf277edd46e3cd116035db21c4c6577aa3`  
**Staged changes:** `0`  
**Uncommitted files before this report file:** `185` (baseline was `182`; three new status lines from this pass)  
**Uncommitted files after this report file:** `186`  
**Commit / push / merge / stash / rebase / master change:** NONE  
**Preview deploy / Production deploy in this pass:** NONE  
**Payment activation / provider reapplication / account circumvention in this pass:** NONE  

This is an engineering and control audit, not legal, tax, or provider advice. No GSTIN, legal entity, registered address, tax rate, invoice series, policy term, approval, or Owner/Operator/Observer selection was invented. No secret, credential, token, OTP, customer PII, production value, or provider key is reproduced here.

---

## 1. Scope and final verdict

The audit used only local source inspection, local mocked/static suites, and prior local-only evidence. No provider dashboard, provider API, Production database, DNS, secret store, payment setting, real payment, refund, payout, or settlement was accessed or changed.

**Exact ticket update recorded in this report:** Cashfree ticket `9083076`: **current application REJECTED — current LOB ineligible**. Do not attempt reapplication or account circumvention. Keep Cashfree disabled for platform checkout. Audit Razorpay independently; Razorpay Live approval must remain **PENDING** until written provider confirmation. Audit seller-owned direct gateway architecture separately. Do not activate payments or deploy. These facts are recorded as supplied; no provider call was made to re-open, reapply, verify, activate, or bypass any account.

**Headline verdict:** the requested Direct Seller model is **not implemented**. Active storefront online checkout creates Cashfree orders through one global credential pair and the same order helper used for platform package payments. The seller is currently D1 ownership metadata, not a payment destination. Settlement rows are zero-fee reconciliation records with `pending_activation` / `cashfree_split_pending`; no provider split, vendor transfer, payout, or beneficiary routing call exists.

| Final area | Verdict |
|---|---|
| Local checkout input, amount, currency and tenant ownership derivation | **PASS** |
| Local authenticated tenant isolation and Cashfree webhook trust | **PASS** |
| Direct-to-seller default payment destination | **FAIL** |
| Vijay Visuals earning only package/template fees with no default seller routing | **FAIL** |
| Provider merchant identity, Easy Split activation, Live capability and deployment parity | **PENDING / BLOCKED** |
| Cashfree current application — ticket `9083076` | **REJECTED — current LOB ineligible** |
| Cashfree platform checkout | **DISABLED — do not activate or circumvent** |
| Razorpay Live approval | **PENDING — written provider confirmation required** |
| Seller-owned direct gateway architecture | **PENDING — separate audit recorded below** |
| Overall Production launch readiness | **NOT READY — DO NOT LAUNCH** |

### 1.1 Required 13-check matrix

| # | Audit check | Status | Evidence and limits |
|---:|---|---|---|
| 1 | Trace active storefront checkout from browser to server | **PASS** | `StorefrontView.tsx` posts `tenantId`, items, customer details, coupon and method only; `/api/orders` resolves a published publication from D1. Local source only. |
| 2 | Confirm amount, currency, seller ID and payout account are not client-controlled | **PASS** | `/api/orders` derives `total`, hard-codes `INR`, uses `pub.website_id` / `pub.owner_id`; browser body contains no amount, currency, seller, beneficiary, gateway account or payout field. |
| 3 | Confirm order-to-tenant mapping is server-side and scoped | **PASS** | `findPublicationByIdentifier()` + `pub.status === 'published'`; products validated with `WHERE id = ? AND website_id = ?`; order and ledger written with `pub.website_id`. |
| 4 | Confirm authenticated tenant/seller isolation | **PASS** | Owner, customer, commerce, delivery and payment history paths resolve ownership from D1; no reviewed authenticated path allows ID substitution to cross tenants. Live two-storefront proof remains PENDING. |
| 5 | Confirm platform package/template payments are separate from seller storefront collection | **PASS** | `cashfree/create-order.ts` uses platform GST and `recipient: 'Vijay Visuals'`; `/api/orders` uses tenant GST only. Refund-policy gate remains closed. |
| 6 | Confirm payments go directly to each approved seller account by default | **FAIL** | Both flows call global `createEdgeCashfreeOrder()`. Payload has no seller account selector, beneficiary, sub-account, split, vendor or transfer field. Ticket `9083076` says the current Cashfree application is REJECTED, so this path cannot be made Live via that account. |
| 7 | Confirm Vijay Visuals earns only package/template fees and seller proceeds do not pass through it by default | **FAIL** | Seller settlement is a zero-fee D1 ledger with `pending_activation`; no provider settlement executes. A seller fee/split policy is not connected to collection or payout. |
| 8 | Confirm seller onboarding produces a usable provider account | **PENDING / BLOCKED** | `seller_payout_accounts` holds local KYC/bank metadata keyed by `website_id`; no provider credentials are stored and `linked_account_id` is not consumed by order creation or settlement. Cashfree ticket `9083076` is REJECTED; no reapplication or circumvention was attempted. |
| 9 | Confirm webhooks cannot falsely mark paid or grant entitlement | **PASS (local Cashfree controls) / PENDING (Razorpay Live)** | Cashfree HMAC, freshness, provider confirmation, exact amount/currency and idempotency pass locally, but the application is REJECTED. Razorpay was audited independently: forged/unsigned webhooks are rejected; a validly signed Preview webhook can still mark a legacy row paid without amount/provider recheck. Live approval remains PENDING until written provider confirmation. |
| 10 | Confirm refund state cannot be falsified by an authorized tenant user | **PASS after local fix** | Generic owner order PATCH can no longer set `refunded`; it returns `409 VERIFIED_REFUND_REQUIRED`. Verified refund paths still require provider `SUCCESS`. |
| 11 | Confirm GST status does not unlock payment, settlement, entitlement or permissions | **PASS** | Platform/tenant GST reads are scoped; unregistered resolves to zero tax and commercial document; no GST-derived authorization path was found. Registered seller storefront display remains a separate defect (check 12). |
| 12 | Confirm seller GST/invoice/TCS behavior for the direct-seller model | **FAIL** | Registered-seller server total includes tenant GST while the browser shows a GST-exclusive total. TCS has no field, rate, base, GSTR-8 workflow or reconciliation. Direct seller routing must not be assumed to remove e-commerce operator obligations. |
| 13 | Confirm Production/provider readiness and no Production/real-money action | **PENDING / safety PASS** | No Production, provider, activation or real-money action occurred. Production remains blocked by B1–B19, ticket `9083076` rejection, absent written Razorpay Live confirmation, zero signed O/A decisions, and absent Live proof. |

**Matrix result:** 7 PASS, 3 FAIL, 3 PENDING. The ticket update hardens the blocker set and does not change these counts. The three FAIL items are requirement/architecture gaps or a tax-display defect, not local test failures introduced by this pass. The refund-integrity defect found during tracing was fixed locally and its regression suite passes. No payment was activated and no deploy occurred.

---

## 2. Actual verified payment flow

### 2.1 Buyer checkout is server-authoritative

`src/components/StorefrontView.tsx:917-939` sends the publication identifier, cart items, customer details, coupon and selected method. It does **not** send `amountInr`, `currency`, `sellerId`, `ownerId`, `gatewayAccountId`, `beneficiary` or `payoutAccount`.

`functions/api/orders.ts:79-92` resolves `tenantId ?? tenantSlug ?? websiteId` through `findPublicationByIdentifier()` and requires `pub.status === 'published'`. Tenant GST is read with `getTenantGstConfig(env, pub.website_id)`; platform GST is never applied to store orders.

`functions/api/orders.ts:250-267` validates every cart product against `store_products WHERE id = ? AND website_id = ?`. `functions/api/orders.ts:341-362` computes discount, GST and final total server-side and stores the canonical `tax_snapshot_json`. `functions/api/orders.ts:432-503` writes `store_orders` with `pub.website_id` and `pub.owner_id`, and writes the Cashfree ledger with the same website scope.

### 2.2 Online storefront collection uses one global Cashfree account

`functions/api/orders.ts:376-408` calls `createEdgeCashfreeOrder(env, ...)` with:

- `amountInr: total`
- `currency: 'INR'`
- `website_id: pub.website_id` and `order_number` as order tags only

`functions/api/payments/_cashfree.ts:48-100` reads one global credential set:

- `CASHFREE_CLIENT_ID`
- `CASHFREE_CLIENT_SECRET`
- `CASHFREE_WEBHOOK_SECRET`
- `CASHFREE_ENV`
- `CASHFREE_API_VERSION`

`functions/api/payments/_cashfree.ts:308-341` builds one provider payload containing order id, amount, currency, customer details, return URL, notify URL, methods, note and optional tags. It contains no seller beneficiary, vendor, sub-account, split or payout field. The same helper is used by platform package checkout in `functions/api/payments/cashfree/create-order.ts:191-216`.

**Verified consequence:** provider-side collection goes to whichever Cashfree merchant account the global credentials identify. Source cannot prove whether that legal account is Vijay Visuals or a seller account. Either way, there is no per-seller destination selection, so the requested default direct-to-seller routing is not implemented.

**Ticket `9083076` update:** the current Cashfree application is **REJECTED — current LOB ineligible**. This source path is therefore blocked for Live use. Do not attempt reapplication or account circumvention. Cashfree remains disabled for platform checkout; no key, setting, readiness flag, merchant selector or deploy state was changed to activate it. Existing local fail-closed gates remain in place.

### 2.3 Platform package/template collection is explicitly separate

`functions/api/payments/cashfree/create-order.ts:170-185` uses `getPlatformGstConfig()` and `resolveEffectiveGstPercent()`. `functions/api/payments/config.ts:24-28` declares `platformPaymentsRecipient: 'Vijay Visuals Official Accounts'`. `functions/api/platform/payments.ts:45-64` separates `flow1PlatformBilling` (`recipient: 'Vijay Visuals'`) from `flow2SellerStorePayouts` (`routeEnabled: false`, `settlementStatus: 'pending_activation'`).

Package checkout remains fail-closed without refund-policy approval; no payment setting or policy was changed in this pass. Per ticket `9083076`, Cashfree also remains disabled for platform checkout: no activation, reapplication, alternate account, or circumvention was attempted or authorized.

### 2.4 Webhook and verification do not create fake seller settlement

Cashfree controls verified locally:

- `functions/api/webhooks/cashfree.ts:229-264`: signature and timestamp headers required; stale/future timestamps rejected before business logic.
- `functions/api/payments/_cashfree.ts:540-605`: dedicated webhook secret, raw-body HMAC, constant-time compare; client secret cannot be used as webhook secret.
- `functions/api/webhooks/cashfree.ts:614-670`, `:753-892`: authoritative provider `SUCCESS`, payment-ID consistency, INR-only, exact amount match, conditional PAID transition.
- `functions/api/webhooks/cashfree.ts:417-598`: refund events are separated from success events and require known refund identity, local refund row and amount match.

After a verified store order is paid, `functions/api/webhooks/cashfree.ts:1026-1057` and `functions/api/payments/cashfree/verify.ts:587-609` insert into `cashfree_seller_settlements` with:

- `platform_fee_inr = 0`
- `seller_payable_inr = total`
- `settlement_status = 'pending_activation'`
- `settlement_mode = 'cashfree_split_pending'`

`functions/api/payments/seller/transfers.ts:18-94` reads `CASHFREE_SPLIT_ENABLED` only for reporting; it does not alter order creation or execute a provider split. No `payouts`, `transfers`, `splits`, vendor or beneficiary provider call exists in `functions/api/payments/_cashfree.ts`.

### 2.5 Seller onboarding is local metadata only

`functions/api/owner/tenants/[tenantId]/payout-account.ts` writes seller KYC/bank metadata keyed by `website_id`, with `provider='cashfree_split'`, empty `linked_account_id`, `kyc_status='under_review'` and `settlement_mode='direct_seller_account'`. No active order or settlement path consumes `linked_account_id`. `cashfreeOnlineReady` in `functions/api/tenants/[slug].ts:195-203`, `functions/api/tenants.ts:68-81` and `functions/api/admin/overview.ts:123-133` is derived only from global Cashfree configuration, so it is misleading as a seller-specific readiness signal.

### 2.6 Razorpay independent audit

Legacy Express Razorpay/seller routes return HTTP `410`; Pages Razorpay endpoints are Preview/test-key only and reject `rzp_live_` keys. `functions/api/razorpay/create-order.ts` has no transfer payload. However, `functions/api/webhooks/razorpay.ts:122-149` can mark a legacy `platform_payments` row paid on a validly signed Preview webhook without amount/currency/provider recheck; deployment exposure is PENDING even though local production access is blocked.

Razorpay was audited separately from Cashfree. Local signature checks reject forged and unsigned webhooks, and Live keys are blocked in source. **Razorpay Live approval remains PENDING until written provider confirmation is supplied.** No Razorpay account, key, webhook, Live mode, product activation, payout or transfer was enabled, contacted or changed in this pass.

### 2.7 Seller-owned direct gateway architecture separate audit

The seller-owned model — each approved seller collected through its own provider account while Vijay Visuals receives only package/template fees — was audited separately from both Cashfree and Razorpay platform checkout.

Local findings:

- No code path selects a seller-owned gateway account, sub-account, vendor, beneficiary or split from `website_id`.
- `seller_payout_accounts` stores local KYC/bank metadata only; `linked_account_id` is not consumed by order creation or settlement.
- `cashfreeOnlineReady` is global configuration, not seller-specific approval.
- Settlement rows record `seller_payable_inr` but do not move money.
- The current rejected Cashfree application must not be reused, reapplied, replaced through an alternate entity, or circumvented for this model.

**Verdict:** seller-owned direct gateway architecture is **PENDING** externally and **not implemented** locally. It requires a separate approved provider/legal design, per-seller account proof, webhook ownership, refund/dispute ownership, platform-fee charging mechanics, and CA determination before any code or setting change. No such architecture was activated or deployed.

---

## 3. Files changed in this pass

All changes are local and uncommitted. Existing uncommitted work was preserved; no removed baseline status lines were observed.

| File | Change | Reason |
|---|---|---|
| `functions/api/owner/orders/[id].ts` | Removed `refunded` from `UI_TO_DB_PAYMENT_STATUS`; `action === 'refund'` now returns HTTP `409` with `code: 'VERIFIED_REFUND_REQUIRED'` and points to the verified Cashfree refund flow. | Reversible local financial-integrity defect: an authorized owner/manager/staff member could previously mark an order refunded with no provider refund, refund ledger row, or provider `SUCCESS`. |
| `scripts/test-business-owner-dashboard.ts` | Scenario 21 now models a verified refund with provider `SUCCESS` before the local `refunded` write; labels/assertions updated. | Removed the stale mock expectation that a manual local refund write was sufficient. |
| `scripts/test-direct-seller-payment-architecture.ts` | New local source-guard suite: 12 PASS / 0 FAIL plus 4 explicit PENDING architecture/tax items. | Keeps the traced boundaries enforced and prevents accidental introduction of browser-supplied payment destinations or provider transfer calls. |
| `package.json` | Added `"test:direct-seller-architecture": "tsx scripts/test-direct-seller-payment-architecture.ts"`. | Registers the new local suite. Other script lines in this file were already part of the pre-existing uncommitted baseline. |
| `reports/DIRECT-SELLER-PAYMENT-ARCHITECTURE-AUDIT.md` | New report; updated with Cashfree ticket `9083076`, independent Razorpay findings, and the separate seller-owned direct gateway audit. | Records this local-only audit and the exact provider-status constraints. |

The ticket update modified only this report. No legal document, pricing table, GST rate, payment setting, migration, producer API authorization policy, provider routing setting, reapplication, circumvention, activation, or deploy was changed.

---

## 4. Exact local test results

### 4.1 Post-fix focused verification

Every command below exited `0`. No provider call, network payment, real refund, payout or settlement occurred.

| Command | Result |
|---|---|
| `npm.cmd run test:direct-seller-architecture` | `DIRECT SELLER ARCHITECTURE GUARDS: 12 PASS / 0 FAIL` |
| `npm.cmd run test:gst-unregistered` | `GST CONFIG TESTS: 15 PASS / 0 FAIL` |
| `npm.cmd run test:webhooks` | `RESULT: 16 passed, 0 failed` |
| `npm.cmd run test:cashfree-hardening` | `RESULT: 15 passed, 0 failed` |
| `npm.cmd run test:cashfree-security` | `TEST SUMMARY: 36 PASSED, 0 FAILED (TOTAL: 36)` |
| `npm.cmd run test:sandbox-payment` | `SANDBOX PAYMENT TEST SUITE COMPLETED: 34 PASSED, 0 FAILED` |
| `npm.cmd run test:cashfree-architecture` | `TOTAL TESTS: 9 \| PASSED: 9 \| FAILED: 0` |
| `npm.cmd run test:customer-experience` | `RESULT: 28 passed, 0 failed` |
| `npm.cmd run test:preview-targeted-fixes` | `PASS — 15/15 targeted preview regression groups.` |
| `npm.cmd exec -- tsx scripts/test-business-owner-dashboard.ts` | `TEST SUITE RESULTS: 110 PASSED, 0 FAILED` |
| `npm.cmd run lint` | exit `0`; `tsc --noEmit` produced no errors |
| `npm.cmd run build` | exit `0`; `✓ built in 500ms`, `224` precache entries. Only chunk-size and ineffective-dynamic-import warnings were printed. |
| `git diff --check` | exit `0`; only pre-existing LF→CRLF warning text, no whitespace errors |

### 4.2 Baseline focused loop before the narrow refund fix

All 18 scripts exited `0`:

```text
test:webhooks                  16 passed, 0 failed
test:cashfree-safety           22 passed, 0 failed
test:cashfree-webhook-freshness 11 passed, 0 failed
test:cashfree-hardening        15 passed, 0 failed
test:cashfree-security         36 passed, 0 failed
test:cashfree-architecture     9 passed, 0 failed
test:sandbox-payment           34 passed, 0 failed
test:razorpay-preview          55 passed, 0 failed
test:razorpay-checkout         21 passed, 0 failed
test:preview-targeted-fixes    15/15 groups passed
test:customer-experience       28 passed, 0 failed
test:template-pricing          27 passed, 0 failed
check:template-pricing-schedule 11 passed, 0 failed
test:gst-unregistered          15 passed, 0 failed
test:website                   20 passed, 0 failed
test:supabase-role-lockdown    51 passed, 0 failed
test:delivery-payouts-design   4 checks passed
test:preview                   9 passed, 0 failed
```

These suites are local static/mocked evidence only. They cannot validate live merchant ownership, provider account status, deployed branch/host, secret values, actual provider payment truth, or Production D1 state.

No new executable test was run for the ticket `9083076` documentation update because no code or setting changed. The exact results above remain the final local evidence; ticket rejection, Razorpay Live approval and seller-owned gateway approval are external facts that local tests cannot create or override.

---

## 5. Defects and gaps found

### 5.1 Direct seller architecture gap — FAIL, not locally fixed

There is no per-seller payment destination. The same global Cashfree helper handles storefront and platform orders. Seller settlement is a reconciliation ledger, not an executed split or payout. Cashfree ticket `9083076` now states the current application is **REJECTED — current LOB ineligible**, so the existing Cashfree path cannot be treated as a route to Live enablement. Do not reapply or circumvent. Implementing a compliant model requires Owner/provider decisions about a separate merchant model, seller account identity, written provider approval, fee policy, refund ownership and legal recipient. No such setting was invented or changed.

### 5.2 Manual refund state falsification — FAIL found, fixed locally

`functions/api/owner/orders/[id].ts` previously accepted `action: 'refund'` and arbitrary `paymentStatus: 'refunded'`, writing `payment_status` directly to the tenant’s `store_orders` row without provider verification. It was not cross-tenant, but it could make a false refund appear authoritative in audit logs. The narrow fix now rejects that transition with `409 VERIFIED_REFUND_REQUIRED`. The verified flows remain `functions/api/platform/commerce.ts:627-705` and `functions/api/payments/platform/[id]/refund.ts:125-251`.

### 5.3 Seller readiness misreporting — FAIL, not fixed

`cashfreeOnlineReady` means only “global Cashfree credentials exist.” It does not mean a seller is KYC-approved, bank-verified, split-enabled, Live-capable or entitled to receive funds. Changing readiness semantics is a product/authorization decision and was not made here.

### 5.4 Registered-seller storefront tax display — FAIL, not fixed

`functions/api/orders.ts:341-362` adds tenant GST to the gateway total when the seller is explicitly `REGISTERED`, but `src/components/StorefrontView.tsx:858-874` and `:2591-2610` display `grandTotal` without GST. A buyer can therefore see a lower amount than the amount sent to Cashfree. Fixing this requires a CA/Owner decision on disclosure wording and document type; no tax behavior was changed.

### 5.5 Razorpay Preview webhook residual — PENDING

Signed Preview webhooks can mark a legacy `platform_payments` row paid without amount/currency/provider recheck. Local Pages gates and legacy `410` handlers block production-style use, but deployed branch/host exposure was not verified and no Razorpay settings were changed.

### 5.6 Additional local inconsistencies requiring separate decisions — PENDING

- Stale “Tax Invoice” labels remain in some UI paths while unregistered sellers must receive commercial documents.
- Platform Cashfree notes use flat GST keys (`gstRegistrationStatus`, `gstPercent`, etc.) that do not match the canonical snapshot parser keys (`registrationStatus`, `taxRegistrationId`, etc.).
- `orders.ts` may assign `documentType='tax_invoice'` before payment verification in its snapshot object.
- Admin seller-account display reads legacy/nonexistent columns and hard-codes `tenantId: 0` in settlement reporting.
- No TCS field, rate, base, GSTR-8 workflow or reconciliation exists.

These were not changed because they touch tax wording, provider/policy semantics, or reporting design that requires approval.

### 5.7 Cashfree ticket `9083076` — REJECTED, hard blocker

Exact recorded finding: **Cashfree current application REJECTED — current LOB ineligible.** No reapplication or account circumvention was attempted, requested, or performed. Cashfree remains disabled for platform checkout; no activation, key rotation, alternate account, readiness flag, merchant selector, webhook subscription, deploy or setting change was made. This is an external provider blocker that local code changes cannot lawfully or safely bypass.

### 5.8 Razorpay independent audit — Live PENDING

Razorpay was assessed independently of Cashfree. Local Preview/test-only gates and signature validation are present; forged or unsigned webhooks are rejected. A validly signed Preview webhook can still mark a legacy `platform_payments` row paid without amount/currency/provider recheck. **Razorpay Live approval remains PENDING until written provider confirmation is supplied.** No Live key, Live mode, account approval, transfer or payout was activated.

### 5.9 Seller-owned direct gateway — separate PENDING audit

A seller-owned direct gateway model was audited separately from platform-owned Cashfree and Razorpay flows. No seller-specific payment destination exists in current source, and the rejected Cashfree application must not be reused or worked around. This model remains **PENDING** until a distinct Owner/CA/provider-approved design defines each seller’s account, legal recipient, fee mechanics, webhook trust, refunds, disputes and reporting. No implementation or deploy was performed.

---

## 6. CA / legal questions still open

No answers are invented here. These require a qualified CA/legal decision:

1. Does Section 24 apply to this marketplace/direct-seller model, and from what date?
2. Is the platform an e-commerce operator for Section 52/TCS purposes after direct seller routing is introduced?
3. If TCS applies: what rate, what base, which seller/provider reconciliation trail, and GSTR-8 process?
4. Correct SAC/HSN and GST rate for each package, template and seller product category.
5. Invoice/receipt wording, series, GSTIN display, and whether a commercial invoice or tax invoice is correct for each registration status.
6. Evidence and verification process for each tenant/seller registration status and GSTIN.
7. Treatment of historical records that assumed 18% GST.
8. Required settlement/TCS audit trail linking order, provider capture, seller payable, platform fee and tax documents.
9. Required registered-seller storefront GST disclosure and inclusive/exclusive price presentation.
10. Whether COD confirmation may say “Total Paid,” “Total Due,” or another neutral phrase before delivery.
11. Removal or correction of stale “Tax Invoice” labels for unregistered documents.
12. Canonical snapshot key migration and reconciliation for platform receipts.
13. Whether cash and UPI-reference orders need explicit “payment not yet verified” wording at every confirmation step.
14. For a seller-owned direct gateway model, how Vijay Visuals charges package/template fees without becoming the default recipient of seller proceeds, and what invoice/receipt/TCS trail applies.

Direct Seller payment routing must **not** be treated as automatically removing e-commerce operator GST/TCS obligations.

---

## 7. Provider approvals still needed

No provider call or dashboard action was made. The following remain external blockers:

1. Cashfree ticket `9083076`: current application **REJECTED — current LOB ineligible**. This is the controlling provider-status finding; do not attempt reapplication or account circumvention.
2. Cashfree platform checkout stays **disabled**. No activation, alternate account, merchant selector, readiness flag, key change, webhook subscription or deploy is authorized by this audit.
3. Conflicting historical status reports such as `Account Disabled` versus `active with limited access` are not authority to proceed; no reapplication or account circumvention is authorized by this audit.
4. Razorpay Live approval remains **PENDING** until written provider confirmation is supplied. Current Razorpay code is Preview/test-only and has no seller transfer payload.
5. Seller-owned direct gateway approval must be handled separately: per-seller provider account, legal owner, KYC/bank/UPI verification, webhook signing identity, refund/dispute ownership, and seller-to-platform fee mechanics.
6. Cashfree Easy Split and Split Settlement Addendum are not provider-approved for the rejected application; no split or payout may be assumed.
7. RiskShield status and signed terms remain unresolved; it is not integrated.
8. Live low-value payment proof for at least two isolated storefronts remains absent.
9. Production parity of fail-closed gates, deployed branch/host and secret identity remains unverified.
10. Any future provider change requires a new explicit Owner decision; this audit does not grant or imply approval.

---

## 8. Production blockers

- Prior launch evidence remains `overall=PRE-LAUNCH READY (LOCAL PREPARATION)`, `localReady=True`, `productionLaunchReady=false`, with launch checks `0 PASS / 11 FAIL / 18 BLOCKED / 0 NOT_EXECUTED`.
- `reports/OWNER-DECISIONS-CHECKLIST-TE-EN.md` still shows `0/26 signed` across `O-01`–`O-09` and `A-01`–`A-17`.
- Cashfree ticket `9083076`: current application **REJECTED — current LOB ineligible**. No reapplication or account circumvention.
- Cashfree remains disabled for platform checkout; payment activation is not authorized.
- Razorpay Live approval remains **PENDING** until written provider confirmation.
- Seller-owned direct gateway architecture is a separate PENDING design/approval track and is not implemented.
- B1–B19 Production blockers remain open.
- No per-seller provider destination or executed settlement exists.
- Merchant account legal owner is unprovable from source.
- Easy Split, vendor KYC/bank/UPI and addendum are not verified.
- Live transacting capability, refund events, disputes and provider settlement proof are absent.
- GST/TCS and document determinations are unresolved.
- `cashfreeOnlineReady` and registered-seller total display are misleading.
- Production parity of the local fail-closed gates is unverified.
- Existing prior Preview/Production deployment identifiers were not changed in this pass.

**Decision remains:** **NOT READY — DO NOT LAUNCH. DO NOT ACTIVATE. DO NOT DEPLOY.**

---

## 9. Safety and preservation confirmation

Confirmed at the end of this pass:

- No Production deploy, Production D1/remote access, DNS change, secret change, or payment-setting change.
- No provider call, provider dashboard mutation, real payment, real refund, payout, transfer or settlement.
- Cashfree ticket `9083076` was recorded only as supplied provider-status information; no ticket was opened, reopened, replied to, reapplied to, or circumvented.
- No payment activation and no deploy occurred. Razorpay Live remains PENDING without written provider confirmation.
- Seller-owned direct gateway findings were recorded separately; no seller gateway was created, selected, activated or deployed.
- No GSTIN, legal entity, address, rate, invoice series, policy term or approval was invented.
- No legal, pricing, GST-rate, payment-setting or authorization-policy change was made.
- No commit, push, merge, stash, rebase, force operation or master change occurred.
- `HEAD` remained `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`; branch remained `preview/vijay-visuals-p0-safe-2026-11-26`; staged count remained `0`.
- Baseline had `182` uncommitted status lines. This pass added `functions/api/owner/orders/[id].ts`, `scripts/test-business-owner-dashboard.ts`, `scripts/test-direct-seller-payment-architecture.ts`, and this report. No baseline status line was removed.
- All pre-existing uncommitted work was preserved.
