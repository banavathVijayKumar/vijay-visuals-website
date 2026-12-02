# VIJAY VISUALS — Complete Customer Workflow QA (Preview, Read-Only)

**Audit date:** 2026-11-28  
**Environment:** Preview only  
**Stable Preview URL:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`  
**Repository branch:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**HEAD audited:** `61640241e6491d1e76748c7e7e9e6fede5762e1b`  
**Preview D1:** `vijay-visuals-preview` (`04ebaf6a-ff38-445c-889d-1fb391548a41`)  
**Mode:** READ-ONLY end-to-end audit. No code, database, settings, configuration, deployment, migration, OTP, email, real order, payment, refund, payout, or Production action was performed.

---

## Verdict summary

| Metric | Count |
|---|---:|
| **PASS** | **2** |
| **FAIL** | **0** |
| **PENDING** | **13** |
| **BLOCKED** | **0** |
| **Total PENDING/BLOCKED** | **13** |

**Exact failed step:** None. No step was tested and confirmed to fail.

**Exact stopping point:** Step 3 — Registration + OTP verification. It is **PENDING**, not FAIL, because the audit constraints prohibit creating a Supabase identity, dispatching an OTP email, or using an external mailbox. Steps 4–15 are therefore **PENDING** because their prerequisite was never completed.

**Single most important next action:** Provide a dedicated, already-verified Preview-only customer account plus separate Owner and Super Admin Preview test sessions, with explicit authorization to perform isolated Preview writes and a Cashfree Sandbox payment. Then resume at step 4. No Production credentials or Production data should be used.

---

## Read-only boundary and safety evidence

- All D1 commands were `SELECT` or `PRAGMA` only. Cloudflare returned `changed_db: false`, `rows_written: 0`, and `changes: 0`.
- No deploy, migration, merge, commit, push, code edit, config edit, setting change, DNS change, or Production request was made.
- No OTP was requested or verified. No email, SMS, WhatsApp message, or external notification was sent.
- No order, payment, refund, payout, settlement, or proposal-creation API was called.
- The only write-shaped browser request was `POST /api/proposals/calculate`, which is a server-side price calculator with no `INSERT`, `UPDATE`, or `DELETE`; it returned HTTP 200 three times.
- No Supabase bearer token, API key, private key, OTP, password, bank detail, personal document, or secret was read from storage or printed in this report.
- The report file itself is the only filesystem artifact created.

---

## Environment evidence

### HTTP smoke checks (Preview)

| Path | Result | Evidence |
|---|---|---|
| `/` | HTTP 200 | Title `Vijay Visuals — Made in India. Built for the World`; H1 `Empowering Every Business to Go Digital.` |
| `/marketplace` | HTTP 200 | Published-store directory; `GET /api/tenants` returned `{"tenants":[]}` |
| `/demo` | HTTP 200 | Public interactive simulator |
| `/demo-builder` | HTTP 200 | Public builder/preview shell |
| `/site/deccan-royal-couture` | HTTP 200 | Public demo storefront |
| `/site/nocturne-audio-tech` | HTTP 200 | Public demo storefront |
| `/site/nizam-heritage-kitchen` | HTTP 200 | Public demo storefront |
| `/api/health` | HTTP 200 | `status: online`, `paymentGateway: Cashfree Payments`, `cashfreeMode: sandbox`, `databaseReachable: true`, `serverTime: 2026-11-28T09:46:26.786Z` |
| `/api/auth/config` | HTTP 200 | Supabase auth configured; publishable client config only |
| `/api/me` | HTTP 401 | `Authentication required. Provide a valid Supabase Bearer token.` |
| `/api/customer/wishlist` | HTTP 401 | Authentication required |
| `/api/admin/overview` | HTTP 401 | Authentication required |
| `/api/payments/config` | HTTP 200 | Cashfree `configured: true`, `mode: sandbox`, webhook configured; seller split settlement pending activation |

### Preview D1 baseline (read-only)

| Table / state | Count |
|---|---:|
| `platform_proposals` | 2 (`draft` 1, `sent` 1) |
| `customer_website_publications` | 6; **0 published**, 6 unpublished |
| `website_change_requests` | 0 |
| `website_revisions` | 1 |
| `platform_payments` | 14 (`created` 13, `failed` 1, **0 signature-verified paid**) |
| `cashfree_payments` | 31, all `sandbox` |
| `cashfree_payments` platform_package | 10 `CREATED`, 1 `FAILED`, 3 `PENDING`, **0 `PAID`** |
| `cashfree_payments` storefront_order | 11 `CREATED`, 5 `PAID`, 1 `PENDING` |
| `store_products` | 1 |
| `store_orders` | 18 |
| `tenant_services` | 0 |
| `platform_owner` | 1 singleton row |

The five `PAID` sandbox Cashfree rows are `storefront_order` records. They are not platform-package payments and are not evidence that this workflow's package payment/status transition was tested.

---

## Step-by-step result

Legend: **PASS** = tested successfully. **FAIL** = tested and failed. **PENDING** = not tested or blocked by external approval. **BLOCKED** = cannot proceed because an earlier step failed.

### 1. Customer visits the official website — **PASS**

**Evidence**

- Loaded the stable Preview host in the browser: `/` returned HTTP 200.
- Rendered title: `Vijay Visuals — Made in India. Built for the World`.
- Rendered H1: `Empowering Every Business to Go Digital.`
- Public package cards and navigation were visible without authentication.

**Conclusion:** The customer entry point works on Preview.

---

### 2. Selects a service/package — **PASS**

**Evidence**

- Package cards present: Free Start, Starter, Business Website, E-Commerce, Website-Only, Website + PWA, Enterprise.
- Business Website Package was selected by default.
- Added E-Commerce Website Package to the quote using the local `+ Add to Quote` control.
- UI then showed both items in the server-validated quotation:
  - Business Website Package — ₹7,999
  - E-Commerce Website Package — ₹14,999
  - One-time subtotal ₹22,998
  - GST ₹4,140
  - Grand total ₹27,138
- Browser network capture showed three `POST /api/proposals/calculate` requests, all HTTP 200.
- Code review of `functions/api/proposals/calculate.ts` confirmed the endpoint performs a D1 `SELECT` and returns a calculation; it has no `INSERT`, `UPDATE`, or `DELETE`.

**Conclusion:** Package selection and server-validated pricing work. No quotation/proposal record was created; `POST /api/proposals` was deliberately not called.

**Note:** The automation pointer could not hit the off-screen control, so the same React `onClick` handler was activated through DOM evaluation. The subsequent network and UI state confirm the handler ran.

---

### 3. Registers and verifies OTP — **PENDING**

**Evidence**

- `src/components/auth/AuthModal.tsx` shows registration requires:
  - `POST /api/auth/otp/send` with email, name, phone, and `purpose: 'registration'`
  - `POST /api/auth/otp/verify` with a 6-digit code and password
  - server-side Supabase identity provisioning after verification
- `GET /api/auth/config` confirms Supabase auth is configured.
- `GET /api/me` returned HTTP 401, so there is no usable authenticated session.
- No approved Preview test identity, email inbox, or OTP code was available.

**Why not tested:** Requesting an OTP would send an external email and create/provision identity state. Both are prohibited by the read-only/no-external-messaging audit constraints.

**Conclusion:** Registration and OTP verification were not executed. This is the workflow stopping point.

---

### 4. Logs in to Customer Dashboard — **PENDING**

**Evidence**

- `GET /api/me` → HTTP 401: `Authentication required. Provide a valid Supabase Bearer token.`
- `GET /api/customer/wishlist` → HTTP 401.
- Customer dashboard APIs are gated by `requireUser` in `functions/api/_auth.ts`.

**Conclusion:** Login was not completed because step 3 did not produce an authenticated customer session.

---

### 5. Selects business category and website template — **PENDING**

**Evidence from code only**

- `src/data/content.ts` defines 16 business categories.
- `src/data/demoBuilder.ts` defines 16 demo category profiles.
- `src/lib/templatesData.ts` defines 36 public templates with `demo_slug` values.
- `/demo-builder` is publicly reachable (HTTP 200), but it is a local/builder preview flow and does not prove a logged-in customer selected and persisted a template.

**Conclusion:** Category/template selection was not executed in an authenticated customer workflow.

---

### 6. Adds business details, logo, images, products/services and prices — **PENDING**

**Evidence from code only**

- `src/components/WebsiteBuilder.tsx` builds a website payload containing name, slug, category, template, description, phone, WhatsApp, address, colors, and plan identity.
- `src/components/CustomerWebsiteEditor.tsx` builds editor payloads containing business details, colors, modules, and banner image.
- Product/service entry uses owner-scoped APIs such as `/api/products` and `/api/tenants/:slug`.

**Conclusion:** No authenticated customer session was available, so no details, logo, images, products, services, or prices were entered or persisted.

---

### 7. Saves the website draft — **PENDING**

**Evidence from code only**

- `src/components/CustomerWebsiteEditor.tsx` `handleSaveDraft()` calls:
  - `PATCH /api/tenants/:slug`
  - `POST /api/owner/tenants/:tenantId/versions`
- These calls mutate D1 and create a rollback snapshot.
- Preview D1 currently has `website_revisions = 1`, but no new revision was created during this audit.

**Conclusion:** Draft save was not executed because it requires authentication and is a database write.

---

### 8. Opens and checks the website preview — **PENDING**

**Evidence**

- Public `/demo-builder` renders a customer-branded preview shell with `Preview only — requests are not submitted from this preview` and disabled demo checkout.
- The existing public proposal page rendered an interactive illustrative preview labelled `ILLUSTRATIVE DEMO DATA`; it explicitly states no payment is taken until authorization.
- Three public sample storefronts render through the real `StorefrontView` component and are clearly marked as demo samples.

**Conclusion:** Preview *surfaces* exist and are publicly reachable, but the authenticated customer's saved-website preview from step 7 was never opened because step 7 was not executed. The observed previews are sample/builder/proposal previews, not a verified customer draft preview.

---

### 9. Submits the website for review/approval — **PENDING**

**Evidence from code only**

- `functions/api/_tenantAccess.ts` implements `customerApprovalBlockedResponse()`: any open `website_change_requests` row blocks publishing with `CUSTOMER_APPROVAL_REQUIRED`.
- `functions/api/owner/tenants/:tenantId/change-requests.ts` supports customer-side change requests under owner-scoped access.
- Preview D1 has `website_change_requests = 0`.

**Conclusion:** No review/approval request was submitted by a customer. No new request row was created.

---

### 10. Owner reviews the request and manages it — **PENDING**

**Evidence from code only**

- Owner-side change-request management exists at `/api/owner/tenants/:tenantId/change-requests`.
- Staff/admin-side management exists at `/api/admin/change-requests` and is guarded by `isSuperAdmin || isPlatformStaff`.
- `GET /api/me` → HTTP 401, so no Owner session was available.
- Preview D1 has `website_change_requests = 0`, so there was no request to review.

**Conclusion:** Owner review/management was not executed.

---

### 11. Customer payment flow — Cashfree SANDBOX only — **PENDING**

**Evidence**

- `GET /api/health` reported `cashfreeMode: sandbox` and `hasCashfreeConfig: true`.
- `GET /api/payments/config` reported:
  - gateway `Cashfree Payments`
  - `configured: true`
  - `mode: sandbox`
  - webhook configured for the Preview host
  - seller split settlement pending activation
- Code review shows proposal checkout/payment handoff flows exist, but they are authenticated and mutate proposal/payment state.
- Preview D1 shows platform-package Cashfree rows only as `CREATED`, `FAILED`, or `PENDING`; **0 platform-package `PAID`** rows.

**Why not tested:** Creating a checkout order would create a fake order/payment record. The instructions explicitly prohibit fake orders and real money movement. No approved sandbox test transaction authorization was provided.

**Conclusion:** Configuration was verified; the payment flow itself was not executed.

---

### 12. After verified payment, check the correct order/package status — **PENDING**

**Evidence from code and D1**

- `functions/api/customer/package-status.ts` states payment ledger status is reported separately and is never treated as proof of entitlement; entitlement rows are authoritative.
- `GET /api/customer/package-status` requires authentication.
- Preview D1:
  - `platform_payments`: 14 rows, 13 `created`, 1 `failed`, **0 signature-verified paid**
  - `cashfree_payments` platform_package: **0 `PAID`**
  - 5 `PAID` sandbox rows exist only for `storefront_order`, not platform packages

**Conclusion:** No verified platform-package payment existed to validate the post-payment status transition. Status-after-payment was not tested.

---

### 13. Check website publishing workflow and customer dashboard access — **PENDING**

**Evidence from code only**

- `functions/api/sites/publish.ts` requires `requireUser`, checks `customerApprovalBlockedResponse()`, and enforces entitlement. Without an active package/subscription or an explicit Free Start request it returns HTTP 402 `PAYMENT_REQUIRED`.
- `src/components/WebsiteBuilder.tsx` calls `/api/sites/publish` for Free Start and uses Cashfree verification for paid publishing.
- `src/components/CustomerWebsiteEditor.tsx` publishes via `PATCH /api/tenants/:slug` with `published: true`.
- Preview D1 has 6 publications and **0 published**; `GET /api/tenants` returned `{"tenants":[]}`.
- Customer dashboard access requires a valid session; `/api/me` returned HTTP 401.

**Conclusion:** Publishing workflow and customer dashboard access were not executed.

---

### 14. Verify white-label branding and customer data isolation — **PENDING**

**Read-only evidence**

- Public demo storefronts `/site/deccan-royal-couture`, `/site/nocturne-audio-tech`, and `/site/nizam-heritage-kitchen` render through `StorefrontView` with demo-branded titles and no visible `VIJAY VISUALS` text/link inside the sample storefront body.
- `src/data/demo.ts` fixtures use negative IDs, `ownerUserId: null`, `status: 'demo_sample'`, `published: false`, `codEnabled: false`, and `cashfreeOnlineReady: false`.
- `functions/api/_auth.ts` `requireWebsiteAccess()` resolves ownership/membership from D1 and never trusts client-supplied `owner_id`.
- `functions/api/sites/publish.ts` rejects reuse of a slug owned by another user (HTTP 409) unless the user is a super admin.
- All 6 Preview publications are unpublished, so no real customer storefront was available for a white-label runtime check.

**Conclusion:** White-label and isolation are supported by code and sample-storefront evidence, but the authenticated customer-dashboard/storefront isolation path was not runtime-tested.

---

### 15. Check Super Admin and Owner permissions separately — **PENDING**

**Evidence from code and unauthenticated probes**

- `functions/api/_auth.ts` deliberately separates:
  - `requireAdmin` — Super Admin only
  - `requirePlatformStaff` — staff/Super Admin
  - `requireOwner` — singleton D1 Owner only; the comment states a Super Admin or staff member never passes it and an Owner never passes the admin/staff guards
- `functions/api/me.ts` maps a raw Supabase `platform_owner` role to UI role `customer`; the privileged Owner grant comes from the singleton D1 `platform_owner` row.
- Preview D1 has `platform_owner = 1`.
- `GET /api/admin/overview` → HTTP 401.
- No Owner or Super Admin session/credentials were provided.

**Conclusion:** Role separation is implemented in code, but separate runtime permission checks were not performed.

---

## Final answer to requested summary items

1. **Total PASS count:** 2 — steps 1 and 2.
2. **Total FAIL count:** 0.
3. **Total PENDING/BLOCKED count:** 13 — all PENDING; 0 BLOCKED because no earlier step was tested and failed.
4. **Exact failed step and reason:** None. The workflow stopped at step 3 (Registration + OTP) because executing it would require an approved OTP channel/identity and would create external/email/identity state, which this read-only audit prohibits.
5. **Single most important next action:** Provision dedicated Preview-only verified customer, Owner, and Super Admin test sessions and authorize isolated Preview writes plus one Cashfree Sandbox transaction; then resume the workflow from step 4.

---

## Key code references used

- `src/components/StudioLanding.tsx` — package selection, server quote calculation, proposal creation boundary.
- `functions/api/proposals/calculate.ts` — SELECT-only package price calculation.
- `src/components/auth/AuthModal.tsx` — OTP send/verify registration flow.
- `functions/api/_auth.ts` — `requireUser`, `requireAdmin`, `requirePlatformStaff`, `requireOwner`, `requireWebsiteAccess`.
- `functions/api/me.ts` — UI role mapping; D1 Owner singleton precedence.
- `src/components/WebsiteBuilder.tsx` — category/template/details payload and publish/payment handoff.
- `src/components/CustomerWebsiteEditor.tsx` — draft save, snapshot, and publish actions.
- `functions/api/sites/publish.ts` — authentication, approval gate, entitlement, and publishing.
- `functions/api/_tenantAccess.ts` — tenant isolation and customer approval gate.
- `functions/api/owner/tenants/[tenantId]/change-requests.ts` — owner-scoped change requests.
- `functions/api/admin/change-requests.ts` — staff-only admin change requests.
- `functions/api/customer/package-status.ts` — entitlement-authoritative package status.
- `src/data/demo.ts` — frontend-only isolated demo storefront fixtures.

**Audit result: no confirmed product failure in the tested portion, but the complete customer workflow is NOT verified. The end-to-end verdict remains PENDING at step 3.**
