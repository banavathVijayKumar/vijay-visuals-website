# VIJAY VISUALS — Final Remaining Work & Preview QA

**Date:** 2026-11-28  
**Scope:** Preview/source only. No Production, `main`, Production D1, Preview D1 writes, migrations, DNS, domains, SSL, secrets, Cashfree credentials, orders, payments, emails, customers, commits, pushes, merges, or deployments were performed.

**Stable Preview alias:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`  
**Latest Preview deployment (unchanged):** `fb85b9e4-1554-4576-8df4-543a198e9a32`  
**Deployment branch:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**Deployment source commit:** `dfb2e64`  
**Preview deployment still pending:** YES — all new source fixes below are local/uncommitted and are not on the stable alias.

---

## 1. Completed items (not repeated in this pass)

- **Draft policy source published.** `src/components/PolicyView.tsx:28-108`, `:150`, `:172`, `:181-195` now render the owner-supplied “Refund, Cancellation & Payment Policy” on `/refund` and `/cancellation` with the visible banner **“Policy status: Draft — Owner Approval Required”** and an explicit “not binding / Cashfree checkout remains blocked” notice.
- **Checkout remains hard-blocked.** `src/lib/customerPricing.ts:77-83` keeps `PAYMENT_READINESS.refundPolicyApproved = false`; `src/lib/cashfreeClient.ts:107-108` throws before any Cashfree order is created.
- **Template copy and inactive-SKU gating.** `src/components/TemplateMarketplace.tsx:68-95`, `:174`, `:365-381`, `:497-520`, `:642-666` remove “verified” wording and replace actionable buy CTAs with `Preview / Request Activation` or `Request Activation / Owner Review` until an Owner-activated price matches the approved schedule.
- **Price clarity.** `functions/api/plans.ts:220-221` and `src/types/platform.ts:367-368` expose server `setupFeeInr`/`gstPercent`; `src/lib/customerPricing.ts:100-145` mirrors `functions/api/payments/cashfree/create-order.ts:118-122` for base, setup fee, template add-on ₹0, server-configured GST, and final payable.
- **Checkout surfaces and prompts.** `src/components/PackagePurchaseGuide.tsx:251-299`, `src/components/StudioLanding.tsx:1347-1388`, `src/components/WebsiteBuilder.tsx:2764-2828` show the final payable and payment-readiness block.
- **Requirement Form duplicate handling.** `src/components/PackagePurchaseGuide.tsx:159-184`, `:440-442` produce a duplicate-aware confirmation with no false “new row” claim.
- **Existing dedupe/visibility retained.** `functions/api/public/platform/project-inquiry.ts:68`, `:111-176` and `functions/api/owner/tenants/[tenantId]/enquiries.ts:43-101` retain rate limiting, fingerprint dedupe, owner scoping, and phone masking.
- **Cashfree/entitlement protections retained.** Signed verification, webhook signature checks, idempotency, and entitlement-before-publication were not modified in this pass; prior deployed evidence remains valid for `vv_cf_mx0h8se4_b881f0fd`.
- **Razorpay not reintroduced.** Legacy Express handlers are hard-disabled with HTTP 410 (`src/routes/ecosystem.ts:79-90`), and the legacy `razorpay_online` request alias maps to `cashfree_online` (`functions/api/orders.ts:121-127`). No Razorpay credential, active gateway, or new checkout path was added.

---

## 2. Feature status

| Feature | Status | Evidence / boundary |
| --- | --- | --- |
| Refund/cancellation draft pages | **PASS (source)** / **FAIL (deployed)** / **BLOCKED (approval)** | Rendered-source test passes (`test:support-policy` 7/7). Live alias still shows old placeholder copy, not the draft banner. Owner approval + legal review still required. |
| Cashfree checkout blocked until approval | **PASS (source)** / **FAIL (deployed)** / **BLOCKED (approval)** | `PAYMENT_READINESS.refundPolicyApproved=false`; central guard before order creation. Live alias still serves pre-fix bundle. |
| 36-template wording | **PASS (source)** / **FAIL (deployed)** / **PENDING (evidence)** | Source says `36 industry templates`. Live still says `36 verified industry templates`. “Verified” cannot return without documented evidence for all 36. |
| Template activation / pricing / disabled CTA | **PASS (source gating)** / **FAIL (deployed)** / **PENDING (Owner activation)** | Inactive/conflicting SKUs are non-purchasable in source. Live has 36 enabled `Buy / Customize` buttons. 36 SKUs remain inactive/zero price; no prices were invented or written. |
| ₹7,999 package, ₹0 template add-on, server GST, final payable | **PASS (source/mocked)** / **FAIL (deployed)** / **BLOCKED (GST legality)** | Frontend formula matches server create-order formula; 27/27 customer-experience checks. 18% is shown only as server-configured, not legally confirmed. |
| Customer Requirement Form validation/duplicate/owner visibility | **PASS (source/mocked)** / **BLOCKED (live E2E)** | Client required fields, server validation, rate limit, fingerprint dedupe, `duplicateEnquiry`, owner-scoped read, phone masking all pass locally. No live submission was made because it would create a CRM/DB row. |
| Owner / Super Admin / Customer / E-commerce Shop Owner permissions and isolation | **PASS (local/mocked)** / **BLOCKED (live RBAC matrix)** | 47/47 Supabase role lockdown, 8 Owner checks, 27/27 template role checks, delivery role suites, 22/22 WhatsApp enquiry suite pass. No live cross-user/tenant matrix was executed. |
| Online payment and COD workflows | **PASS (local/mocked)** / **BLOCKED (live)** | Cashfree security 36/36, architecture 9/9, integration 26/26, idempotency suite pass, sandbox suite 34/34, COD separation covered. No order/payment/COD mutation was created. |
| Cashfree verification / webhook signature / idempotency / entitlement-before-publication | **PASS (local + prior deployed evidence)** / **BLOCKED (signed live replay)** | Webhook 16/16, hardening 15/15, freshness 11/11, entitlement 9/9, idempotency suite pass. Live signed replay forbidden by constraint. |
| Razorpay absence | **PASS (source control)** / **PENDING (deployed confirmation)** | Decommissioned handlers return 410; `test:razorpay-test-mode` delegates to Cashfree-only suite (9/9). Legacy symbols remain only as disabled compatibility code; none were activated. |
| Mobile layouts 360/375/390/768/1280 | **PASS** | 20/20 route×width combinations on the live alias had no horizontal overflow. Exact values below. |
| Broken links / navigation / console | **PASS (sampled read-only)** | Home: 26 anchors, 13 unique internal paths, 12 SPA routes rendered; `/sitemap.xml` is XML (no HTML body, expected). Marketplace: 9 anchors, 2 internal paths rendered. Zero console errors on `/`, `/marketplace`, `/refund`, `/cancellation`. |
| Stale QA suites | **FAIL (pre-existing, not product regressions)** | `test:preview-targeted-fixes` and `scripts/test-customer-delivery-order-workflow.ts` still assert the old `SPA_SHELL_EXACT_ROUTES` set. `functions/_middleware.ts:66` intentionally includes `/marketplace`. No middleware change was made. |
| Preview deployment | **PENDING** | Latest deployment remains `fb85b9e4...`; source fixes are uncommitted. |
| Production / external infrastructure | **BLOCKED** | No Production access, DNS, SSL, secrets, migration, domain purchase, or deployment was authorized. |

---

## 3. Final QA executed — exact results

### 3.1 Source gates

| Gate | Result |
| --- | --- |
| `npm run lint` | PASS (`tsc --noEmit`, no output) |
| `npm run build` | PASS; Vite `configLoader` warning at `vite.config.ts:143` and chunk-size warning only |
| `git diff --check` | PASS; LF→CRLF warnings only, no whitespace errors |

### 3.2 Live Preview read-only browser QA

**Mobile overflow (document/body scrollWidth vs innerWidth):**

| Width | `/` | `/marketplace` | `/refund` | `/cancellation` | Overflow |
| --- | --- | --- | --- | --- | --- |
| 360 | 352 / 352 | 352 / 352 | 352 / 352 | 352 / 352 | None |
| 375 | 367 / 367 | 367 / 367 | 367 / 367 | 367 / 367 | None |
| 390 | 382 / 382 | 382 / 382 | 382 / 382 | 382 / 382 | None |
| 768 | 760 / 760 | 760 / 760 | 760 / 760 | 760 / 760 | None |
| 1280 | 1272 / 1272 | 1272 / 1272 | 1272 / 1272 | 1272 / 1272 | None |

**Navigation/console:**

- Home anchors: 26 total; 13 unique same-origin internal paths; 12 rendered SPA routes with no `Page Not Found`; `/sitemap.xml` returned XML with no HTML body (expected, not a broken SPA route).
- Marketplace anchors: 9 total; `/` and `/demo-builder` rendered without `Page Not Found`.
- Console error entries: 0 on `/marketplace`, `/`, `/refund`, `/cancellation`.

**Deployed-state observations (confirming deployment gap):**

- `/marketplace`: `verified industry templates` = present; `36 industry templates` = absent; enabled `Buy / Customize` buttons = 36; “not active yet”/“Preview display only” text = present; final-payable/draft-policy notice = absent.
- `/refund` and `/cancellation`: still show old placeholder summaries; `Draft — Owner Approval Required` = absent.
- The draft policy source change is therefore **not live**.

### 3.3 Regression suites

All suites below were executed locally with mocks/in-memory D1 only. No live writes, orders, payments, emails, or provider calls.

| Suite | Exact result |
| --- | --- |
| `npm test` (`test-seo-regressions.ts`) | `20 passed, 0 failed, 20 total` |
| `npm run test:webhooks` | `RESULT: 16 passed, 0 failed` |
| `npm run test:website` | `Website workflow regressions: 19 passed, 0 failed, 19 total` |
| `npm run test:whatsapp` | `WhatsApp enquiry regressions: 22 passed, 0 failed, 22 total` |
| `npm run test:preview` | `RESULT: 9 passed, 0 failed` |
| `npm run test:template-pricing` | `RESULT: 27 passed, 0 failed` |
| `npm run check:template-pricing-schedule` | `RESULT: 11 passed, 0 failed` |
| `npm run test:customer-experience` | `RESULT: 27 passed, 0 failed` |
| `npm run test:email-verification` | `TOTAL passed=19 failed=0` |
| `npm run test:gmail-oauth` | `TOTAL passed=10 failed=0` |
| `npm run test:cashfree-safety` | `RESULT: 13 passed, 0 failed` |
| `npm run test:cashfree-webhook-freshness` | `RESULT: 11 passed, 0 failed` |
| `npm run test:cashfree-hardening` | `RESULT: 15 passed, 0 failed` |
| `npm run test:cashfree-security` | `TEST SUMMARY: 36 PASSED, 0 FAILED (TOTAL: 36)` |
| `npm run test:cashfree-architecture` | `TOTAL TESTS: 9 / PASSED: 9 / FAILED: 0` |
| `npm run test:sandbox-payment` | `SANDBOX PAYMENT TEST SUITE COMPLETED: 34 PASSED, 0 FAILED` |
| `npm run test:preview-targeted-fixes` | **FAIL**, exit 1; `AssertionError` at `scripts/test-preview-targeted-fixes.ts:61`: expected `false`, actual `true` for `shouldServeSpaShellDirectly('/marketplace')` |
| `npm run test:supabase-role-lockdown` | `RESULT: 47 passed, 0 failed` |
| `npm run test:backup-restore` | `RESULT: 4 passed, 0 failed — no Production or remote D1 access` |
| `npm run test:delivery-eligibility` | `PASS — 10 delivery eligibility checks.` |
| `npm run test:delivery-automation` | `10 checks passed. No network, remote D1, payment, payout, or Production calls were made.` |
| `npm run test:delivery-scanner` | `4 checks passed. No network, remote D1, camera, payment, or Production calls were made.` |
| `npm run test:delivery-otp-photo` | `4 checks passed. No email, SMS, external provider, remote D1, payment, payout, or Production calls were made.` |
| `npm run test:delivery-payouts-design` | `4 checks passed. No network, provider call, migration, payout, or Production access was used.` |
| `npm run test:delivery-eta` | `11/11 delivery ETA checks passed.` |
| `npm run test:video-showcase` | `22/22 video showcase checks passed.` |
| `npm run test:our-platform` | `9/9 Our Platform section checks passed.` |
| `npm run test:support-policy` | `7 passed, 0 failed` |
| `npm run test:custom-pages` | `7 passed, 0 failed` |
| `npm run test:service-return` | `8 passed, 0 failed` |
| `scripts/test-website-package-entitlement.ts` | `RESULT: 9 passed, 0 failed` |
| `scripts/test-owner-role-and-dashboard.ts` | `PASS — 8 platform Owner checks.` |
| `scripts/test-business-owner-dashboard.ts` | `TEST SUITE RESULTS: 109 PASSED, 0 FAILED` |
| `scripts/test-customer-delivery-order-workflow.ts` | **FAIL**, exit 1; 11 checks passed, then `AssertionError` at line 521 against the old `SPA_SHELL_EXACT_ROUTES` expectation |
| `scripts/test-command-center.ts` | `COMMAND CENTER RESULTS: 54 PASSED, 0 FAILED` (mock D1 warnings only) |
| `scripts/test-cashfree-integration.ts` | `TEST SUMMARY: 26 PASSED / 0 FAILED` |
| `scripts/test-cashfree-idempotency.ts` | `ALL CASHFREE IDEMPOTENCY REGRESSION CHECKS PASSED.` |
| `scripts/test-lifetime-entitlements.ts` | `LIFETIME ENTITLEMENT TEST: 12 passed, 0 failed` |
| `scripts/test-security-blockers.ts` | `Passed: 10  Failed: 0` |
| `scripts/test-local-d1-migrations.ts` | `LOCAL D1 MIGRATION TEST COMPLETED SUCCESSFULLY WITH 100% PASS` |
| `scripts/test-p0-launch-fixes.ts` | `TOTAL passed=22 failed=0` |
| `scripts/test-razorpay-test-mode.ts` | Delegates to Cashfree-only suite: `TOTAL TESTS: 9 / PASSED: 9 / FAILED: 0` |
| `scripts/test-preview-completion-regressions.ts` | `17/17 Preview completion regression checks passed.` |
| `scripts/test-delivery-security-fixes.ts` | `9 checks passed. No network, email, SMS, provider, payment, payout, remote D1, or Production calls were made.` |
| `scripts/test-three-revisions.ts` | `PASS — 7 revision checks.` |
| `scripts/run-local-integration-tests.ts` | `TOTAL: 15 / PASS: 15 / FAIL: 0 / BLOCKED: 0` |

**Suite totals:** 45 suites executed — **43 PASS**, **2 FAIL**. Both failures are the pre-existing stale middleware-route assertions described above, not failures in the scoped customer, payment, policy, template, role, or mobile work.

Historical suites explicitly marked stale in earlier reports (`test-master-audit`, `test-purchase-system`, etc.) were not used as current gates.

---

## 4. Remaining Owner / CA / Legal decisions

1. **Owner + legal:** approve or amend the draft refund/cancellation policy; specify exact windows, request channel, and processing timelines. Keep checkout blocked until approval is explicit.
2. **CA/legal:** confirm whether 18% GST legally applies to these services; supply GSTIN, legal entity name, registered address, grievance contact, and jurisdiction.
3. **Owner:** decide template SKU activation and server-validated prices. Do not activate or invent prices without approval.
4. **Owner:** provide verification evidence for all 36 templates if the word “verified” is ever restored.
5. **Owner/product:** decide whether template and package SKUs may stack under `tenant_lifetime_entitlements`, and whether `one_time_purchase` uniqueness must include `plan_code`.
6. **Owner/Cashfree:** complete KYC, VCIP, merchant approval, PG activation, settlement routing, and refund-event readiness. Live payment/refund authorization is still separate.
7. **Owner:** confirm merchant online-payment routing and COD availability per storefront.
8. **Approval:** commit/review/deploy the current source to Preview; authorize live Requirement Form E2E with disposable test identities and signed webhook replay only if explicitly permitted.
9. **Production:** separate authorization required for Production deploy, Production D1, secrets, DNS/TLS, custom domains, and rollback drill.

---

## 5. Exact files changed in the working tree

All changes are **uncommitted and unpushed**.

**Modified source/feature files**
- `functions/api/_tenantAccess.ts`
- `functions/api/admin/deliveries.ts`
- `functions/api/customer/package-status.ts`
- `functions/api/payments/cashfree/verify.ts`
- `functions/api/payments/platform/[id]/retry-delivery.ts`
- `functions/api/plans.ts`
- `functions/api/tenants.ts`
- `functions/api/webhooks/cashfree.ts`
- `src/App.tsx`
- `src/components/PackagePurchaseGuide.tsx`
- `src/components/PolicyView.tsx`
- `src/components/StudioLanding.tsx`
- `src/components/TemplateMarketplace.tsx`
- `src/components/WebsiteBuilder.tsx`
- `src/lib/cashfreeClient.ts`
- `src/lib/customerPricing.ts`
- `src/types/platform.ts`

**Untracked source/backing files**
- `cloudflare/d1/migrations/0030_website_package_entitlement_idempotency.sql`
- `functions/api/payments/_websitePackageProvisioning.ts`
- `scripts/test-website-package-entitlement.ts`

**Modified test/report files**
- `scripts/test-cashfree-safety-fixes.ts`
- `scripts/test-customer-pricing-experience.ts`
- `scripts/test-support-policy-completion.ts`
- `reports/final-production-readiness-report.md`
- `reports/final-vijay-visuals-implementation-completion.md`
- `reports/vijay-visuals-complete-requirements-audit.md`

**Untracked report files**
- `reports/complete-customer-workflow-qa.md`
- `reports/customer-ecommerce-journey-live-qa-report.md`
- `reports/customer-journey-scoped-audit.md`
- `reports/preview-checkout-deployment-verification.md`
- `reports/preview-checkout-entitlement-fix-qa.md`
- `reports/vijay-visuals-final-preview-qa.md` (this report)

---

## 6. Genuine launch blockers

1. **Approved refund/cancellation terms do not exist.** The published text is explicitly a draft; checkout remains intentionally blocked.
2. **GST legal applicability is unconfirmed.** The UI only reports server-configured values; no legal claim is made.
3. **Template activation and verification evidence are missing.** Inactive SKUs cannot become purchasable, and “verified” wording is not supported.
4. **Preview deployment is pending.** The stable alias still serves `dfb2e64`, so all new customer-facing fixes are invisible live.
5. **Live end-to-end proof is blocked by safety constraints.** Requirement Form submission, cross-role matrix, signed webhook replay, real payment/COD, and published-storefront workflows were not executed.
6. **Cashfree external activation/settlement is incomplete.** KYC, VCIP, PG activation, merchant approval, and settlement routing remain Owner/provider decisions.
7. **Two stale QA assertions remain red.** They are pre-existing and unrelated to the scoped changes, but they were not hidden or fixed in this pass.

---

## 7. Stop / approval request

Stopping here. **No deployment, commit, push, merge, D1 write, migration, order, payment, policy approval, GST approval, template activation, external email, or customer contact was performed.**

Explicit approval is required before any deployment or other external action.
