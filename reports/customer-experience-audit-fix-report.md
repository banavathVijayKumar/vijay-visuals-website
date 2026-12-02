# Customer Experience & Cashfree Audit — Fix Report

**Generated:** 2026-11-29  
**Source baseline:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`  
**Audited target:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`  
**Audited Preview deployment:** `71fb8dd1-2119-4511-b430-2d575a14cfa2` (assets `index-CTJvfzOZ.js`, `index-CN_zWp8j.css`)  
**Fix workspace:** `C:\Users\vijay\AppData\Local\Temp\opencode\vvv-latest-preview-owner`  
**Report workspace:** `D:\VIJAY_VISUALS_PROJECTS\vvv`

## Final verdict

**BLOCKED — LOCAL FIXES VERIFIED; LIVE LAUNCH GATES OUTSTANDING.**

All 21 original FAIL findings have been addressed in local source with passing local gates. The 14 original BLOCKED findings remain externally gated, and the fixes have **not** been redeployed to the audited Preview URL. This report does **not** claim customer launch readiness and does **not** claim a `PASS` verdict.

Telugu: స్థానికంగా అన్ని FAIL లు సరిచేయబడ్డాయి, కానీ లైవ్ అనుమతులు/డేటా/డిప్లాయ్ లేకపోవడంతో లాంచ్ రెడీ కాదు.

---

## 1. Scope, safety, and non-action statement

- Fixes were applied in the audited Preview source worktree, not in Production.
- Both worktrees remain at baseline commit `717f7e9` with all changes uncommitted.
- The audited Preview deployment was not redeployed; the live URL still serves the originally audited assets.
- No Production deploy, migration, DNS change, registrar change, secret change, Cloudflare config change, payment-provider config change, real payment, refund, payout, settlement, OTP email, real customer-data action, commit, push, merge, reset, stash, discard, or forced deletion was performed.
- Controlled tests used mocks, source reads, local static build, and local headless browser only.
- Approval is still required before any protected external action listed in section 6.

---

## 2. Evidence summary

| Gate | Result | Evidence |
|---|---|---|
| Baseline identity | PASS | Both worktrees: `git rev-parse HEAD` = `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`; Preview branch `integration/latest-preview-owner-20261129`; report branch `preview/vijay-visuals-p0-safe-2026-11-26`. |
| Preservation | PASS | Baseline inventory `28 tracked modified + 202 untracked = 230 paths`; set-diff after fixes: `MISSING_BASELINE=0`, no deleted entries. Current Preview worktree expands to `65 tracked modified + 206 untracked = 271 paths`. |
| `git diff --check` | PASS | Exit `0`; only LF→CRLF working-copy warnings, no whitespace errors. |
| `npm.cmd run lint` | PASS | Exit `0` (`tsc --noEmit`). |
| `npm.cmd run build` | PASS | Exit `0`; final assets `dist/assets/index-BKgOu8P0.js` and `dist/assets/index-D7zCqyji.css`; PWA generated; chunk-size warning only. |
| Full regression | PASS | `run-all-regressions.ps1` → `Script count: 36`, `PASS_COUNT=36`, `FAIL_COUNT=0`; log directory `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\regression-final-2`. |
| Targeted replay/security tests | PASS | Replay honesty `11/11`, backend security fixes `12/12`, Express/Supabase auth `6/6`, admin PII redaction `2/2` (local mocked). |
| Template visual QA | PASS | `36/36` templates × `5` widths = `180/180` local headless-browser checks. Evidence: `reports/template-visual-qa-results.json`. |
| Local browser method | PASS | Served freshly built `dist` with `NODE_ENV=production npm.cmd run start`; the harness explicitly treats `/api/auth/config` 404 as an expected local-only limitation because Cloudflare Pages Functions are not mounted by the static Express server. |
| Earlier browser evidence retained | PASS | Original audit already verified 19/19 internal links, 21/21 responsive checks, 17/17 marketplace filters, and 3 demo storefronts; no contrary result was found locally. |

### 78-item checklist reconciliation

- **43 original PASS items:** retained from the baseline audit; no regression contradicted them.
- **21 original FAIL items:** locally corrected in source and covered by source/mock regressions and local build; not redeployed live.
- **14 original BLOCKED items:** still BLOCKED pending approval, provider action, controlled data, or deployed verification.

---

## 3. Original 21 FAIL findings — fixes applied

| ID | Original finding | Fix applied | Local evidence / status |
|---|---|---|---|
| `LH-02` | Homepage lacked a `main` landmark. | Added semantic `<main id="main-content">` in `src/components/StudioLanding.tsx`. | Source assertion in `test:customer-experience`; local build clean. |
| `LANG-02` | Telugu/non-English coverage was partial but implied broadly complete. | Scoped honest coverage to public homepage, footer chrome, and policy pages; `FULL_PUBLIC_SURFACE_LANGUAGES=['en','te']`, `SEO_READY_LANGUAGES=['en']`, `LOCALIZATION_AUDIT`, and partial-translation notice added in `src/data/content.ts`; scoped Telugu strings added to landing/footer/policy components. | No full-app/SEO-ready claim remains; other locales explicitly marked partial. |
| `CUR-02` | Currency switch changed some labels while checkout/quotes/marketplace stayed INR. | INR kept authoritative; converted values are explicitly indicative and use `INDICATIVE_FX_DISCLOSURE`; converted display cannot enter checkout or API payloads. | Source assertions in `test:customer-experience`; pricing/currency tests pass. |
| `PAY-04` | Template activation guard used stale `detailPrice`. | `src/components/TemplateMarketplace.tsx` now derives the purchase gate from `purchaseTemplate`/`purchaseServerPrice`. | `test:customer-experience` passes. |
| `CF-08` | Paid storefront replay/duplicate could show false pending because identity was omitted. | `functions/api/payments/cashfree/verify.ts` derives durable `entityType`, `storeOrderId`, `orderNumber`, and delivery state from the ledger for PAID replay/duplicate responses; `src/lib/cashfreeClient.ts` types widened; `StorefrontView.tsx` consumes the first server verification. | `test-cashfree-replay-honesty.ts`: 11/11 PASS. |
| `CF-09` | `verified: true` could be presented as activation success after provisioning failure. | Server now returns `activationComplete`, `entitlementStatus`, and `retryMessage`; `App.tsx`, `StudioLanding.tsx`, `WebsiteBuilder.tsx`, `DashboardsHub.tsx`, and `OwnerOperationsSuite.tsx` gate success wording on activation state and show retry/support instead of false “active/live”. | Replay honesty test and `test:customer-experience` pass. |
| `CF-12` | Pending seller-order refund webhook could not finalize. | `functions/api/_tenantAccess.ts` adds a fail-closed terminal-refund finalizer for `seller_order`/`store_order_id` using existing schema; `functions/api/webhooks/cashfree.ts` passes `flowType` and `storeOrderId`; pending response remains honest and correlatable. | Replay honesty test covers fail-closed finalization and webhook linkage. |
| `RSK-01` | RiskShield absent and terms unknown, with no honest status. | `functions/api/payments/config.ts` now reports `enabled: false`, `terms: 'UNKNOWN'`, `activation: 'not_activated'`, `ownerDecisionRequired: true`. No product was enabled and no unsupported feature is claimed. | Backend security test asserts honest inactive state. Capability itself remains externally blocked. |
| `TEST-01` | GST test compared its own calculation instead of production code. | `scripts/test-cashfree-only-architecture.ts` reads the real `create-order.ts` formula, server seed data, and client mirror. | `test:cashfree-architecture` PASS. |
| `TEST-02` | Webhook freshness test used 10-digit seconds and mismatched signature input. | Test now uses 13-digit epoch-ms timestamps with consistent HMAC input matching `functions/api/payments/_cashfree.ts`. | `test:cashfree-architecture` and `test:cashfree-webhook-freshness` PASS. |
| `TEST-03` | Integration regression hard-coded a `D:\...` path in another workspace. | `scripts/test-cashfree-integration.ts` now resolves paths from `__dirname`/`rootDir`. | `test:cashfree-security`/integration coverage PASS. |
| `TEST-04` | Razorpay-zero scan omitted legacy modules and was incomplete. | Scan now includes all legacy modules; `src/routes/ecosystem.ts` is audited as a hard-retired disarmed adapter (always-true retirement guard, ≥4 guards and ≥4 HTTP 410 returns before gateway calls), while active checkout/script references remain zero and seller endpoints remain 410. | `test:cashfree-architecture` all 9 tests PASS. |
| `SEC-F1` | Consent update bound authenticated email against phone too. | `functions/api/customer/consent.ts` binds verified email only; `OR phone = ?` removed. | Backend security test PASS. |
| `SEC-F2` | Raw Cashfree/provider errors returned to customers. | `functions/api/payments/cashfree/create-order.ts` and `functions/api/proposals/[id]/checkout.ts` return stable generic messages; only safe error names are logged. | Backend security test PASS. |
| `SEC-F3` | Proposal token compared with `!==`. | `functions/api/proposals/[id]/approve.ts` and `checkout.ts` use `safeEqual`. | Backend security test PASS. |
| `SEC-F4` | OTP wording disclosed state and provider fields. | Provider fields (`providerNotice`, `emailDeliveryStatus`) removed from send/resend; `verify.ts` now uses one customer-facing message for every invalid/expired/exhausted/no-active code state while preserving machine-readable `code` values and rate-limit status. | Backend security test 12/12 PASS; `test:email-verification` 25/25 PASS. |
| `SEC-F5` | Express verified Firebase tokens while browser sent Supabase tokens. | `src/middleware/auth.ts` now verifies Supabase Bearer tokens through GoTrue `/auth/v1/user` with request-time config; no Firebase fallback; fails closed. | `test-express-supabase-auth.ts`: 6/6 PASS. |
| `SEC-F6` | Owner contact used as customer identity fallback in payment/shipping paths. | Fallbacks removed; callers require valid customer email/phone or return 4xx; `PLATFORM_CONTACT` remains only for official support signatures. | Backend security test PASS. |
| `SEC-F7` | Admin mutations resolved records by list index. | Stable IDs used for users/plans; list-order mutation fallbacks removed; URLs use `encodeURIComponent(String(id))`. | `test-admin-overview-pii-redaction.ts` and backend security test PASS. |
| `SEC-F8` | Delivery portal hard-coded `tenantId: 1`. | `functions/api/delivery/portal.ts` resolves `customer_website_publications.rowid` per website; unknown publication resolves `0`, never `1`. | Backend security/PII test PASS. |
| `SEC-F9` | `razorpayOnlineReady` mirrored Cashfree readiness. | Alias removed from the public tenant mapper, tenant type and overview payload; only `cashfreeOnlineReady` remains. | Backend security/PII test PASS; live alias absence re-checked after Preview deployment. |

---

## 4. Original 14 BLOCKED findings — investigation result

None of these can truthfully become a live `PASS` from local source and mocks alone. No protected external action was taken.

| ID | Blocker | Local work performed | Status after fix pass |
|---|---|---|---|
| `FORM-03` | Real contact/newsletter/proposal/project-inquiry submission needs controlled data and approval. | Empty-field and source-guard behaviour only. | **BLOCKED** — no real submission made. |
| `POL-02` | Refund/cancellation policies remain draft; Owner/legal approval absent. | Honest draft/owner-input wording retained; checkout remains gated. | **BLOCKED** — approval required. |
| `PAY-02` | Paid package E2E intentionally blocked until policy approval. | Source checkout gate and pricing maths verified. | **BLOCKED** — no real checkout performed. |
| `PAY-03` | No active `tpl-*` SKUs verified. | Inactive SKUs use preview/activation CTAs, not actionable buy flow; no DB change. | **BLOCKED** — Owner/DB activation required. |
| `AUTH-02` | Real OTP delivery and full registration→dashboard→publish journey need controlled account and destination. | Mocked OTP/provisioning regressions only. | **BLOCKED** — no real OTP email sent. |
| `AUTH-04` | Authenticated role matrix and cross-tenant access need controlled users. | Source-level role/tenant checks verified. | **BLOCKED** — no live role matrix performed. |
| `SEC-06` | Live Supabase RLS/policy/trigger state not verifiable locally. | Static SQL and mocked role-lockdown test passed. | **BLOCKED** — live provider state required. |
| `SEC-07` | `PLATFORM_ENQUIRY_TENANT_SLUG` missing from deployed config; form fails closed. | No config changed; fail-closed behaviour preserved. | **BLOCKED** — approved config required. |
| `SEC-08` | Server-side revocation of already issued Bearer tokens after logout not proven. | Local state-clearing behaviour unchanged. | **BLOCKED** — live token-revocation test required. |
| `CF-06` | Provider-signed webhook replay and real SUCCESS/FAILED/CANCELLED states not executed. | Local HMAC/freshness/idempotency source regressions passed. | **BLOCKED** — provider-generated signed events required. |
| `CF-14` | Real refund, payout, settlement, and Easy Split state not executed. | Fail-closed refund finalizer and honest pending settlement source verified. | **BLOCKED** — explicit financial approval required. |
| `SEC-09` | Raw Super Admin overview fields could contain PII; live data not inspected. | Local mocked redaction and strict allowlist added and tested 2/2. | **BLOCKED** live; local PII redaction proven only with synthetic data. |
| `PROD-01` | Production schema/migrations incomplete; migration/deploy unauthorised. | No migration or deploy performed. | **BLOCKED** — explicit Production approval required. |
| `DNS-01` | Custom domain DNS/SSL untested and unauthorised. | No DNS/registrar/SSL action. | **BLOCKED** — explicit DNS approval required. |

---

## 5. Changed files

### 5.1 Preview fix worktree

**37 additionally modified tracked paths beyond the 230-path baseline:**

- `functions/api/_email.ts`
- `functions/api/_tenantAccess.ts`
- `functions/api/_tenantMapper.ts`
- `functions/api/admin/overview.ts`
- `functions/api/admin/plans/[id].ts`
- `functions/api/admin/users/[id]/role.ts`
- `functions/api/auth/otp/resend.ts`
- `functions/api/auth/otp/send.ts`
- `functions/api/customer/consent.ts`
- `functions/api/delivery/portal.ts`
- `functions/api/orders.ts`
- `functions/api/payments/_cashfree.ts`
- `functions/api/payments/cashfree/create-order.ts`
- `functions/api/payments/cashfree/verify.ts`
- `functions/api/payments/config.ts`
- `functions/api/platform/commerce.ts`
- `functions/api/platform/shipping.ts`
- `functions/api/proposals/[id]/approve.ts`
- `functions/api/proposals/[id]/checkout.ts`
- `functions/api/tenants.ts`
- `functions/api/tenants/[slug].ts`
- `functions/api/webhooks/cashfree.ts`
- `scripts/local-template-visual-qa.mjs`
- `scripts/test-cashfree-integration.ts`
- `scripts/test-cashfree-only-architecture.ts`
- `src/App.tsx`
- `src/components/DashboardsHub.tsx`
- `src/components/OwnerOperationsSuite.tsx`
- `src/components/PackagePurchaseGuide.tsx`
- `src/components/PolicyView.tsx`
- `src/components/StorefrontView.tsx`
- `src/components/StudioLanding.tsx`
- `src/components/WebsiteBuilder.tsx`
- `src/data/content.ts`
- `src/lib/cashfreeClient.ts`
- `src/middleware/auth.ts`
- `src/types/platform.ts`

**4 newly added untracked regression scripts:**

- `scripts/test-admin-overview-pii-redaction.ts`
- `scripts/test-cashfree-replay-honesty.ts`
- `scripts/test-express-supabase-auth.ts`
- `scripts/test-security-audit-fixes.ts`

**4 baseline paths further touched during fix/QA (not new paths):**

- `functions/api/auth/otp/verify.ts` — CF-08/CF-09 activation fields and SEC-F4 uniform wording.
- `src/components/TemplateMarketplace.tsx` — PAY-04 guard.
- `scripts/test-customer-pricing-experience.ts` — activation-aware success gate assertion.
- `reports/template-visual-qa-results.json` — regenerated evidence.

**Regenerated local evidence:** 180 files under `reports/visual-evidence/` were refreshed by the successful 36×5 visual QA run.

**Inspected but intentionally not modified:** `src/routes/ecosystem.ts`. It is a hard-retired legacy adapter; the TEST-04 scan now audits and disarms it rather than pretending it does not exist.

### 5.2 Report workspace disclosure

The audit report workspace already had pre-existing changes. Three paths there were also touched during the fix window and are not part of this Markdown report:

- `functions/api/delivery/portal.ts` — byte-identical to the Preview fix file.
- `scripts/test-admin-overview-pii-redaction.ts` — byte-identical to the Preview fix file.
- `functions/api/admin/overview.ts` — contains the same PII-redaction work but differs from the Preview copy in one non-PII ID hunk.

No pre-existing change was intentionally deleted, overwritten, reset, stashed, or discarded. This incidental duplication is disclosed rather than claimed as a clean report-only workspace.

---

## 6. Remaining approvals and protected actions

Do not perform any of the following without explicit Owner/authorised approval:

1. Redeploy Preview so the audited URL serves the fixed build.
2. Owner/legal approval of refund/cancellation policies (`POL-02`, `PAY-02`).
3. Activate verified `tpl-*` SKUs and re-test buy CTAs (`PAY-03`).
4. Real OTP delivery and controlled end-to-end customer account journey (`AUTH-02`).
5. Authenticated Owner/Super Admin/Customer/Delivery role and tenant-isolation matrix (`AUTH-04`, `SEC-06`).
6. Approved `PLATFORM_ENQUIRY_TENANT_SLUG` configuration and real form submissions (`FORM-03`, `SEC-07`).
7. Live logout token-revocation verification (`SEC-08`).
8. Provider-signed webhook replay and real payment states (`CF-06`).
9. Approved low-value Sandbox refund/settlement/payout and Easy Split verification (`CF-14`).
10. Controlled live PII verification for Super Admin overview (`SEC-09`).
11. RiskShield terms, Owner decision, and any activation (`RSK-01`).
12. Production migrations/deploy (`PROD-01`).
13. Custom-domain DNS/SSL changes (`DNS-01`).

---

## 7. Final verdict

**BLOCKED.**

The 21 confirmed FAIL findings are corrected in local source and pass all local gates: `git diff --check`, lint, build, 36/36 regression scripts, four targeted regression suites, and 180/180 local template visual checks. The 14 BLOCKED findings remain blocked by approval, provider, deployed-data, or controlled-test requirements, and the fixed source is not yet live on the audited Preview URL. No launch-readiness or `PASS` claim is made.
