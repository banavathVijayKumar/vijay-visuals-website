# Owner Dashboard — Read-Only QA Report

- Date: 2026-11-29
- Environment: Preview only — `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev`
- Route audited: `/dashboards/platform-owner`
- Production URL was not opened or modified: `https://vijay-visuals-site.pages.dev/`
- Deployment/commit under test: `1544d591-2f69-4404-a624-c0c4aa57fda8` / `51bfa337ee4cd915d70ac000aa70797688be8519`

## Overall verdict

**FAIL — acceptance blocker: sandbox/test vs live payment distinction is missing.**

All eight sections opened, rendered non-empty content, stayed on the Preview host, produced no app-generated console errors, and exposed no write action that was executed. However, the Business Overview and Financial Management sections present Cashfree revenue/payment figures without any sandbox/live label, and the API neither filters nor returns the payment `environment`. Preview Cashfree mode is confirmed `sandbox`, so the displayed revenue must be treated as **test-mode D1 aggregate data**, not verified live revenue.

## Section results

| # | Section | Status | Evidence / issue |
|---:|---|---|---|
| 1 | Business Overview | **FAIL** | Opens and renders KPIs plus `Revenue trajectory`. Observed: Customers 6, Websites 8, Stores 1, Active Subs 2, Revenue ₹3,544, Pending 25, Growth 0%, Published 1; one monthly bar `2026-11 ₹3,544`. Required sandbox/live distinction is absent: no “Sandbox”/“Test”/“Live” text in UI and `cashfree_payments.environment` is not used in the revenue SQL. |
| 2 | Financial Management | **FAIL** | Opens and renders finance KPIs plus 12-row `Cashfree records` table. Observed: Cashfree paid 6, Failed 1, Refunds 0, Net profit ₹3,544, Expenses ₹0, Settled ₹0, Pending settle ₹8, Refund value ₹0. Table exposes only id/type/amount/status/created; no `environment`, gateway mode, or sandbox/live badge. `refunds` counts all statuses and `netProfit` subtracts tenant expenses/all refund rows from platform revenue. |
| 3 | Customers | **PASS** | Opens; two panels render: `Customer portfolio` (Total 6, Website 8, Store 3, Open support 0) and `Customer status` (ACTIVE 8). No section-local buttons, inputs, links, blank state, or crash. Aggregate-only data. |
| 4 | Websites | **PASS** | Opens; `Website portfolio` (Total 8, Published 1, Unpublished 7, Requests 1) and `Website status` render. No section-local actions or errors. |
| 5 | E-Commerce | **PASS** | Opens; Stores 1, Orders 19, Paid orders 5, and explanatory text render. No customer PII shown. No section-local actions or errors. |
| 6 | Team & Staff | **PASS** | Opens; Super Admins 2, Staff 0, `No records yet.` for staff-role distribution (expected with zero active staff), and recent audit metadata render. No section-local actions or errors. |
| 7 | Pricing & Offers | **PASS** | Opens; plan/offer counts and the 36-template pricing manager render. Read-only `Refresh` was observed; 36 edit disclosures and 36 `Save template pricing` buttons were inventoried but **not clicked**. No console errors. Issues listed below. |
| 8 | Security | **PASS** | Opens; Owner name/email/designation, `Email verified: true`, `MFA: managed_by_supabase_auth`, audit totals, backup status, and critical-setting readiness render. No section-local actions or errors. MFA/password text is static, not live verification. |

## Cross-cutting verification

### Owner-only enforcement — PASS

- Live Owner route access succeeded after the operator signed in through the app; no role/account data was altered by QA.
- Authenticated `/api/me` returned: top-level `isPlatformOwner=true`, `user.role=platform_owner`, `user.isPlatformOwner=true`, while `user.supabaseRole=customer`. This proves the Owner grant is server-derived, not a localStorage/string escalation.
- `vv_current_user.role` in localStorage remains `customer`; the app correctly ignores it for Owner authorization.
- Unauthenticated GETs to `/api/platform-owner/dashboard` and `/api/platform-owner/template-pricing` both returned HTTP 401.
- Source guards: `requireOwner` in `functions/api/_auth.ts:374-389` rejects anyone without `auth.user.isOwner`; Super Admin/admin/staff guards are separate. `/api/me` emits the flag from server auth. Client gate `canAccessBusinessOwnerDashboard()` is UX-only.
- Regression command `npx tsx scripts/test-owner-role-and-dashboard.ts` passed 8/8, including: raw profile string cannot escalate; unprovisioned owner denied; Owner recognized by `/api/me`; Owner denied Super Admin/staff guards; Customer stays `end_customer`; dashboard returns aggregate-only fields.
- Live role-switch denial for a separate Super Admin/Customer browser identity was **not executed** because changing accounts/roles is outside the read-only scope. Static guards and regression tests cover this requirement.

### Data/revenue sources — PASS with caveat

Source: `functions/api/platform-owner/dashboard.ts`.

- Customers: `vv_users` counts/status groups.
- Websites: `customer_website_publications`, `website_change_requests`.
- E-Commerce: `store_products` store proxy, `store_orders` totals/paid counts.
- Team/staff: `vv_users WHERE role='admin'`, `platform_staff`, `vv_audit_log`.
- Pricing/offers: `subscription_plans`, `tenant_lifetime_entitlements`, `platform_proposals`.
- Security: singleton owner constants, Supabase `email_confirmed_at`, `backup_audit_records`, `vv_audit_log`, environment booleans.
- Revenue/finance: `cashfree_payments.status='PAID'` sums/counts, `cashfree_seller_settlements`, `refunds`, `finance_ledger`, grouped monthly revenue from `cashfree_payments`.
- Preview D1 binding is `vijay-visuals-preview` (`wrangler.toml:5-10`), separate from Production D1 (`wrangler.toml:12-18`).

Caveat: `scalar()`/`rows()` swallow DB errors and return `0`/`[]`, so a missing migration could silently render zeros instead of a visible failure.

### Sandbox/test vs live payment distinction — FAIL

- `GET /api/health` returned `cashfreeMode: "sandbox"`.
- `GET /api/payments/cashfree/config` returned `cashfree.configured: true`, `mode: "sandbox"`, `message: "Cashfree Sandbox Mode active on Cloudflare Pages Functions."`
- Dashboard SQL (`dashboard.ts:125-131, 161-172`) does not select or group by `environment`.
- Dashboard response `finance.recentPayments[0]` keys were only `id`, `entityType`, `amount`, `currency`, `status`, `createdAt`.
- Rendered page text contains `Cashfree` but no `sandbox`, `test`, or `live` wording.

Therefore the displayed revenue is likely sandbox/test payment data and must not be reported as live revenue.

### Buttons/actions inventory — PASS (no writes executed)

- Global dashboard controls: `Refresh` (read GET `/api/platform-owner/dashboard`), eight tab buttons (local state only), denied-state sign-in/back buttons (not reached in Owner session).
- Sections 1–6 and 8: no section-local buttons, inputs, selects, textareas, or anchors.
- Pricing & Offers: 2 `Refresh` buttons (header + pricing manager), 36 disclosure triangles, 36 `Save template pricing` buttons, and 10 local draft controls per expanded SKU (number, checkbox, number, number, checkbox, 4 textareas, Save). Disclosure expansion was done via local DOM state only.
- Network capture during the final UI pass: 44 requests, **0 non-GET requests**. No PATCH/POST/DELETE, no payment, refund, pricing save, staff change, security change, password/role/account change, publishing action, commit, push, or deployment occurred.

### Blank pages / crashes / links / console — PASS

- All eight tabs were clicked on desktop; each produced non-empty section content and at least one rendered panel.
- No ErrorBoundary/crash state was observed.
- Final clean reload showed 8 nav buttons, the Owner Dashboard heading, and **0 console errors**. One earlier 401 console entry was intentionally induced by an unauthenticated diagnostic `fetch('/api/me')`; it disappeared after a clean app reload and is not an app defect.
- No `<a href>` links exist inside the dashboard sections. All 9 global navbar links returned HTTP 200 on Preview.

### Mobile responsiveness — PASS

- Tested in a 390×844 iframe at the same Preview route.
- All eight tabs opened successfully; page-level horizontal overflow was `false` in every section (`document.scrollWidth` 378 vs `window.innerWidth` 386).
- The eight-tab strip scrolls horizontally inside its own container (`scrollWidth 1055`, `clientWidth 352`) rather than breaking page width.
- Minor UX weaknesses: hidden scrollbar reduces tab discoverability; revenue chart uses a fixed `grid-cols-[64px_1fr_100px]` that can crowd large amounts; security rows use `flex justify-between gap-4` without wrapping.

## Issues to address

1. **High — payment-mode labeling missing.** Add `environment`/`mode` to owner dashboard data and display Sandbox/Live in Business Overview and Financial Management. Current Preview mode is sandbox.
2. **Medium — pricing write path is not exclusively Owner-only.** `/api/platform/subscriptions` PUT (`requireAdmin`) and `/api/admin/plans/:id` PATCH (`requireAdmin`) can edit the same `tpl-*` SKUs, bypassing Owner-only term validation/audit semantics (`functions/api/platform/subscriptions.ts:175-219`, `functions/api/admin/plans/[id].ts:100-182`).
3. **Medium — accounting semantics are not reconciled.** `netProfit = paidRevenue - (all expense rows + all refund rows)` mixes platform Cashfree revenue with tenant-scoped expenses and non-final refund statuses (`dashboard.ts:132-135, 193-194`).
4. **Low — static security text.** `mfaStatus` and `passwordHandling` are hard-coded strings (`dashboard.ts:292`); they are informational, not proof of live MFA/password controls.
5. **Low — pricing form/server mismatch.** Client permits 10 disclosure lines; server silently truncates to 8 (`OwnerTemplatePricing.tsx:45-50`, `template-pricing.ts:121-126, 246-251`).
6. **Low — stale outer summary after pricing save.** Pricing Save refreshes only the pricing manager, not the outer plan/active-plan cards (`OwnerTemplatePricing.tsx:164`, `BusinessOwnerDashboard.tsx:223-241`).
7. **Low — silent DB degradation.** `scalar()`/`rows()` convert DB errors into `0`/`[]`, hiding missing migrations or query failures (`dashboard.ts:35-63`).

## Exact next task

Implement payment-environment labeling in the Owner Dashboard read path:

1. In `functions/api/platform-owner/dashboard.ts`, return the active Cashfree mode/environment and include `environment` (or explicit mode) in `finance.recentPayments`; compute at minimum a labeled sandbox vs live split for `paidRevenue`, monthly revenue, and recent payments.
2. In `src/components/BusinessOwnerDashboard.tsx`, label the Business Overview `Revenue` card + `Revenue trajectory` panel and the Financial Management KPI/table with the returned `Sandbox` or `Live` mode; do not change values or add write actions.
3. Keep all writes disabled during verification. Redeploy Preview only, then rerun this exact read-only QA. Acceptance: Business Overview and Financial Management move from **FAIL** to **PASS**, with no non-GET requests and no console errors.

## Preservation statement

Only this report file was created. No database writes, customer/pricing/staff/security changes, publishing, payments/refunds, commits, pushes, deployments, Production access, OTPs, recovery emails, password/role/account changes, or unrelated file modifications were made during this QA pass.
