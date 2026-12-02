# VIJAY VISUALS — FINAL CUSTOMER WORKFLOW QA (PREVIEW ONLY)

**Audit date:** 2026-11-28
**Commit under test:** `0e25857067f8b1a70a11741d1f179c08a2675611`
**Branch:** `preview/vijay-visuals-p0-safe-2026-11-26`
**Stable Preview URL:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`
**Deployed asset observed:** `index-WKJ9OBW8.js`
**Mode:** Read-only live Preview checks plus local mocked/in-memory regression suites. No Production action, database write, migration, payment, order, OTP delivery, external communication, template activation, price change, policy approval, commit, push or deployment was performed.

## Overall verdict

**NOT LAUNCH READY.** No live product failure was observed, but the complete authenticated customer journey cannot be verified under the current no-write/no-payment/no-OTP constraints. Most end-to-end workflows are **BLOCKED**, not FAIL. Safety invariants that can be verified without writes or payments are **PASS** in local/source tests and live public checks.

| Count | Result |
| ---: | --- |
| PASS | 3 |
| FAIL | 0 product failures; 1 stale test-harness assertion |
| BLOCKED | 10 |
| PENDING | 0 |

## Per-workflow report

| # | Workflow | Verdict | Evidence and exact stopping point |
| ---: | --- | --- | --- |
| 1 | Customer registration and OTP verification | **BLOCKED** | Live registration UI is correct: **Create Your Account** requests name, mobile, email, password and shows **SEND 6-DIGIT VERIFICATION CODE**; no admin role can be selected. Stopped before clicking send: OTP delivery creates identity/email state and needs an approved Preview-only test inbox/number. Local mocked suites PASS: `test-p0-registration.ts` 16/16, `test-email-verification-reliability.ts` 19/19, `test-gmail-oauth-provider.ts` 10/10. Evidence: `reports/visual-evidence/workflow/02-create-account-modal.png`. |
| 2 | Customer login and logout | **BLOCKED** | Live **Sign In** modal presents email/password and the correct notice that admin access is assigned by the platform administrator. No login/logout was attempted because no approved test credentials exist; an auth attempt would create session/rate-limit state. Evidence: `reports/visual-evidence/workflow/01-sign-in-modal.png`. |
| 3 | Customer Dashboard access and data isolation | **BLOCKED** | Unauthenticated `/dashboards` shows **Sign In to Access Role Workspaces**, not customer data. `/api/me`, `/api/customer/orders` and `/api/customer/package-status` all return HTTP 401. Live role/data isolation needs authenticated Customer sessions and isolated tenant fixtures. Local/source role suites PASS: `test-supabase-role-lockdown.ts` 47/47, `test-business-owner-dashboard.ts` 109/109. |
| 4 | Owner Dashboard login and permissions | **BLOCKED** | `/dashboards/platform-owner` renders **Owner access required**; `/api/platform-owner/dashboard` and `/api/owner/tenants/1/enquiries` return HTTP 401. Local Owner suites PASS: `test-owner-role-and-dashboard.ts` 8/8, `test-business-owner-dashboard.ts` 109/109. Live verification needs an approved Owner session. Evidence: `reports/visual-evidence/workflow/03-platform-owner-access-required.png`. |
| 5 | Super Admin and Customer role separation | **BLOCKED** | Local regression PASS: `test-supabase-role-lockdown.ts` 47/47 verifies server-side role guards; client dashboard tabs derive from server-verified auth state. `/api/admin/overview` and `/api/platform/admin-summary` return HTTP 401. Separate live Super Admin and Customer sessions were not provided, so cross-role runtime access was not exercised. |
| 6 | Valid website requirement form submission | **BLOCKED** | Live client-side validation was checked: clicking **Submit Requirement for Owner Review** with empty required fields produced 4 native validation messages and **0** `/api/public/platform/project-inquiry` network requests. A valid submission was not executed because it writes a CRM lead and may trigger external notification. Required approval: isolated Preview test lead plus controlled notification recipient/opt-in. Evidence: `reports/visual-evidence/workflow/04-requirement-form-validation.png`. |
| 7 | Confirm the enquiry appears correctly in Owner Dashboard | **BLOCKED** | Depends on workflow 6 and an authenticated Owner session. No test enquiry was created, and Owner-facing APIs are 401 unauthenticated. No Owner Dashboard receipt was observed. |
| 8 | Owner review and customer enquiry status updates | **BLOCKED** | Requires authenticated Owner/Customer sessions and Preview writes to enquiry/change-request state. Local `test:website` 19/19 covers customer-approval gating and change-request decisions in memory, but no live status transition was executed. |
| 9 | Website creation and delivery workflow | **BLOCKED** (local partial PASS; 1 stale harness assertion) | Local mocked evidence: `test:website` 19/19, `test:delivery-otp-photo` 4 checks, `test:delivery-automation` 10 checks. `scripts/test-customer-delivery-order-workflow.ts` passed its 11 functional checks (assignment isolation, owner assignment persistence, rider portal scoping, status transitions, consented GPS, fresh location, POD retirement), then failed its final source-guard check. Exact failing assertion: it expects `SPA_SHELL_EXACT_ROUTES = new Set(['/demo', '/demo-builder', '/dashboards', '/builder'])` and rejects `/marketplace`. Current `functions/_middleware.ts` intentionally includes `/marketplace`, `/ai`, `/admin`, `/payments/cashfree/return`, `/privacy`, `/terms`, `/refund`, `/shipping` and `/cancellation`. Root cause is stale test-fixture expectations, not a product regression. Live creation/delivery remains BLOCKED because it needs authenticated sessions and D1 writes. |
| 10 | Domain/hosting setup status and customer visibility | **BLOCKED** | Domain APIs exist (`/api/domains/...`, owner/tenant domain endpoints, admin overview) but admin/owner endpoints are 401 without a session. No domain, DNS, SSL or hosting fixture was created or changed because domain/hosting purchases and writes are outside permission. Customer visibility could not be verified at runtime. |
| 11 | Website publication must require a durable active entitlement | **PASS** (source/local); live payment path BLOCKED | `scripts/test-website-package-entitlement.ts` PASS 9/9: failed provisioning never publishes, publication requires an active durable entitlement, entitlement precedes publication, replay is idempotent, and storefront seller orders never enter the website-entitlement path. `test:website` 19/19 also verifies approval gating. No payment, order or publish was executed live. |
| 12 | White-label verification for customer websites | **PASS** for public/sample surfaces; real customer publication BLOCKED | Live alias checked `/site/deccan-royal-couture`, `/site/nocturne-audio-tech`, `/site/nizam-heritage-kitchen` and `/site/vv-checkout-proof-mx0h8235`: no `VIJAY VISUALS` text in body/main and 0 broken images on all four. Three are clearly marked sample storefronts; no real published customer website exists to test authenticated white-label isolation. |
| 13 | Mobile and desktop responsive checks | **PASS** | Live visual harness against the deployed alias: 36 templates × 5 widths (360, 375, 390, 768, 1280 px) = **180/180 PASS**, 180 screenshots, 0 failures. Checks include no horizontal overflow, no broken/remote images, alt text, labelled controls, search, sample disclosure, photo attribution and no unexpected console/failed-request errors. Evidence: `reports/template-visual-qa-results.json` and `reports/visual-evidence/{360,375,390,768,1280}/`. |

## Customer and Owner role verification

- **Customer role:** Sign-up/Sign-in UI is present and correctly refuses browser-selected admin privileges. Live Customer Dashboard and data-isolation checks remain BLOCKED pending an approved authenticated Customer session and isolated tenant fixture. Local role-lockdown and dashboard suites PASS.
- **Owner role:** Live platform-owner route correctly gates unauthenticated users with **Owner access required**; all Owner APIs returned HTTP 401. Local Owner dashboard/permission suites PASS. Live Owner login and enquiry receipt remain BLOCKED pending an approved Owner session.
- **Super Admin role:** Server guards are verified locally (47/47 role-lockdown checks). Live admin APIs returned HTTP 401. Separate Super Admin runtime verification remains BLOCKED pending an approved Super Admin session.
- **No secret exposure:** No password, OTP, bearer token, API key or Cashfree credential was captured or printed.

## Enquiry-to-delivery workflow result

The live chain is not complete: no valid enquiry was submitted, no Owner session received it, no status was updated, and no website was created or delivered. Local mocked suites verify the individual safety gates (client validation, OTP honesty, approval-before-publish, assignment isolation, consented GPS, POD retirement and durable-entitlement gating), but these are not substitutes for an authenticated Preview end-to-end run.

## Safety and scope confirmation

- Production was not accessed or changed; latest Production deployment remains `951fe1cb-3be9-44a9-88ce-2f90bf611734` from branch `master`.
- No D1 write, migration, seed, payment, order, checkout, webhook replay, template activation, price change, legal-policy approval, domain/hosting purchase, email or customer contact occurred.
- `/api/payments/config` still reports Cashfree `sandbox`; no transaction was initiated.
- Checkout remains blocked and refund/cancellation text remains draft/non-binding.
- No source code was edited by this audit. Only QA evidence/report files were written; unrelated uncommitted work was preserved.

## Remaining launch blockers

1. Provision dedicated Preview-only verified test sessions for Customer, Owner, Super Admin and delivery rider, with clearly identified test data.
2. Obtain written authorization for controlled OTP delivery to a Preview-only test inbox/number and for isolated Preview writes required by workflows 1, 6–10.
3. Obtain separate explicit approval for any Sandbox payment/checkout if the entitlement-after-payment path must be verified live; current rules prohibit it.
4. Update the stale assertion in `scripts/test-customer-delivery-order-workflow.ts` lines 521–522 so the source-guard test reflects the intentional expanded SPA shell route set.
5. Provide an approved non-real Preview publication fixture to complete real-storefront white-label and tenant-isolation verification.
6. Complete Owner and legal approval before any checkout unblocking or policy publication; neither occurred here.

## Recommended next action

After the approvals above, resume from workflow 1 with the dedicated Preview accounts, then run workflows 6–8 with a clearly marked test lead, workflows 9–10 with isolated Preview fixtures, and workflow 11 only under separate Sandbox-payment authorization. Re-run the full suite and this QA before making any Launch Ready claim.

**Final verdict: NOT LAUNCH READY — no confirmed product failure, but the authenticated end-to-end journey is not verified.**
