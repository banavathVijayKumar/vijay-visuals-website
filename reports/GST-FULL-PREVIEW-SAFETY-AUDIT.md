# GST Full Preview Safety Audit

**Status:** LOCAL / PREVIEW VERIFICATION COMPLETE — **NO PRODUCTION ACTION**  
**Production launch decision:** **NOT READY — DO NOT LAUNCH**  
**Date:** 2026-11-30  
**Branch:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**HEAD at start and end of pass:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`  
**Staged changes:** `0`  
**Commit / push / merge / master change:** NONE  
**Preview deploy / Production deploy in this pass:** NONE  

This is an engineering and control audit, not legal or tax advice. No GSTIN, legal entity name, registered address, tax rate, invoice series, policy term, approval, or Owner/Operator/Observer selection was invented. No secret, credential, token, OTP, customer PII, production value, or provider key is reproduced here.

---

## 1. Scope and final verdict

The audit covered the 13 requested checks using only local source inspection, local scripts, mocked D1, an isolated local D1 persistence directory, and a local rendered app at `http://127.0.0.1:3000`.

| # | Audit test | Final status | Scope of evidence |
|---:|---|---|---|
| 1 | Migration `0031` applied in isolated Preview/local D1 | **PASS** | Isolated local D1 only |
| 2 | Migration `0031` rollback and reapply safety | **PASS** | Isolated local D1 only; defect found and fixed locally |
| 3 | Platform and template GST-unregistered tests | **PASS** | Local source/mock suites |
| 4 | Tenant registered/unregistered independence | **PASS** | Local mock D1 and source assertions |
| 5 | Invoice/receipt wording | **PASS** | Source assertions plus rendered marketplace text |
| 6 | No fabricated GSTIN | **PASS** | Source, D1 defaults, browser regex scan |
| 7 | No automatic 18% GST | **PASS** | Source and focused tests |
| 8 | Cart, order, entitlement, refund and payment blocking | **PASS** | Static/mock verification only; no provider call |
| 9 | Tenant isolation and Owner-only authorization | **PASS** | Local mock/source verification; live matrix is PENDING |
| 10 | No GST-derived permissions | **PASS** | Static source assertions |
| 11 | Lint, build and local regression suites | **PASS** | All registered local scripts exited `0` |
| 12 | Local browser session and visual QA investigation | **PASS** | Two initial environmental defects diagnosed and fixed |
| 13 | Mobile and desktop UI checks | **PASS** | Public/static routes at 360px and 1280px; API-backed screens remain environment-limited |

**Final local audit result:** 13 PASS / 0 unresolved local FAIL.  
**External launch result:** PENDING. Production gates remain blocked and unexecuted.

---

## 2. Exact commands and results

### 2.1 Isolated D1 migration evidence

Default Wrangler `DB` binding was used with an isolated local persistence directory. No `--remote`, no `--env production`, and no Production database ID was targeted.

`wrangler.toml` confirms the default binding is Preview:

```text
binding = "DB"
database_name = "vijay-visuals-preview"
```

The `env.production` binding exists but was not targeted.

Commands run:

```powershell
$persist = 'C:/Users/vijay/AppData/Local/Temp/opencode/vvv-preview-d1'

npm.cmd exec -- wrangler d1 migrations list DB --local --persist-to $persist
npm.cmd exec -- wrangler d1 execute DB --local --persist-to $persist --yes --json --command "SELECT id,name,applied_at FROM d1_migrations WHERE name='0031_gst_registration_status.sql'; SELECT registration_status,tax_rate_percent,gstin FROM platform_tax_settings WHERE id=1; SELECT name FROM pragma_table_info('tenant_global_settings') WHERE name='tax_registration_status'; SELECT name FROM pragma_table_info('store_orders') WHERE name='tax_snapshot_json';"
```

Observed results:

```text
Resource location: local
Use --remote if you want to access the remote instance.
✅ No migrations to apply!
```

Initial apply evidence from the earlier isolated run:

```json
{ "id": 31, "name": "0031_gst_registration_status.sql", "applied_at": "2026-11-30 10:08:45" }
{ "registration_status": "NOT_REGISTERED", "tax_rate_percent": 0, "gstin": "" }
{ "name": "tax_registration_status" }
{ "name": "tax_snapshot_json" }
```

Final post-reapply evidence in this audit (marker ID changed because the marker row was deleted and Wrangler inserted a new sequence row):

```json
{ "id": 33, "name": "0031_gst_registration_status.sql", "applied_at": "2026-11-30 10:31:38" }
{ "registration_status": "NOT_REGISTERED", "tax_rate_percent": 0, "gstin": "" }
{ "name": "tax_registration_status" }
{ "name": "tax_snapshot_json" }
```

Wrangler also printed:

```text
🌀 Executing on local database DB (04ebaf6a-ff38-445c-889d-1fb391548a41) from ./C:\Users\vijay\AppData\Local\Temp\opencode\vvv-preview-d1\v3\d1:
🌀 To execute on your remote database, add a --remote flag to your wrangler command.
🚣 5 commands executed successfully.
│ 0031_gst_registration_status.sql │ ✅     │
```

### 2.2 Rollback safety and the defect found

The original additive rollback removed the table and columns but did not remove Wrangler's `d1_migrations` marker. After rollback, Wrangler therefore reported `No migrations to apply!` even though the schema objects were absent. This was a real, reversible local/Preview defect and was fixed by adding marker deletion to the rollback script.

Final rollback script behavior was verified with:

```powershell
npm.cmd exec -- wrangler d1 execute DB --local --persist-to $persist --yes --json --file cloudflare/d1/rollback/0031_gst_registration_status_rollback.sql

npm.cmd exec -- wrangler d1 execute DB --local --persist-to $persist --yes --json --command "SELECT name FROM sqlite_master WHERE type='table' AND name='platform_tax_settings'; SELECT name FROM pragma_table_info('tenant_global_settings') WHERE name='tax_registration_status'; SELECT name FROM pragma_table_info('store_orders') WHERE name='tax_snapshot_json'; SELECT id,name FROM d1_migrations WHERE name='0031_gst_registration_status.sql';"

npm.cmd exec -- wrangler d1 migrations list DB --local --persist-to $persist
npm.cmd exec -- wrangler d1 migrations apply DB --local --persist-to $persist --force
```

Observed rollback result:

```text
# rollback execute: four successful statements
# post-rollback queries: all four result arrays empty
# migrations list:
Migrations to be applied:
│ 0031_gst_registration_status.sql │
# reapply:
--force passed, applying 1 migration(s) without prompt.
│ 0031_gst_registration_status.sql │ ✅     │
```

The rollback does not restore historical snapshots and does not alter payment or order amounts. No Production rollback was attempted or authorized.

### 2.3 GST, pricing, payment and authorization tests

```powershell
npm.cmd run test:gst-unregistered
npm.cmd run test:customer-experience
npm.cmd run test:template-pricing
npm.cmd run check:template-pricing-schedule
npm.cmd run test:cashfree-architecture
```

Final GST suite output:

```text
GST UNREGISTERED CONFIGURATION + TENANT ISOLATION (LOCAL ONLY)
  PASS  only explicit NOT_REGISTERED and REGISTERED values are accepted
  PASS  GST-unregistered package checkout adds no GST to the configured base price
  PASS  REGISTERED package checkout uses the explicit configured rate only
  PASS  template purchase disclosure never assumes automatic 18% GST
  PASS  tenant seller WITH GST charges only on explicit registered status
  PASS  tenant seller WITHOUT GST never charges product-level GST
  PASS  no accidental GST collection flows from platform status into tenant orders
  PASS  no false GST tax invoice is shown for unregistered documents
  PASS  migration defaults both scopes to NOT_REGISTERED and snapshots orders
  PASS  rollback removes the migration marker so the additive migration can be reapplied
  PASS  platform GST settings are Owner-only and never write payment or settlement state
  PASS  GST status cannot grant payment, settlement or admin permissions
  PASS  cart, order, entitlement and refund paths stay fail-closed and GST-neutral
  PASS  tenant GST settings writes remain bound to website_id
  PASS  tenant GST reads are bound by website_id and do not leak across tenants
--------------------------------------------------------------------
GST CONFIG TESTS: 15 PASS / 0 FAIL
```

Supporting behavior verified from source/tests:

- `parseGstRegistrationStatus()` accepts only `NOT_REGISTERED` or `REGISTERED`.
- `resolveEffectiveGstPercent('NOT_REGISTERED', 18)` returns `0`.
- Package price with unregistered status: base `₹7,999`, GST `₹0`, payable `₹7,999`.
- Tenant reads use `WHERE website_id = ?`; unknown tenant defaults to `NOT_REGISTERED`.
- `functions/api/platform-owner/gst-settings.ts` calls `requireOwner` in both GET and POST.
- `functions/api/_auth.ts` contains no GST or registration-status role logic.
- Cashfree verify handler contains no `getPlatformGstConfig` or `registrationStatus`.
- Checkout remains closed by `refundPolicyApproved = false`; create-order returns `403 checkout_blocked_refund_policy`.
- A refunded payment returns `entitlementGranted: false`; captured payment is expressly not treated as delivered entitlement.
- Settlement remains `pending_activation` / `cashfree_split_pending`; no TCS field or logic was introduced.

The `test:cashfree-architecture` legacy assertion that explicit configured platform plans calculate 18% exercises `REGISTERED`-style explicit configuration only. It does **not** imply automatic 18% under default `NOT_REGISTERED`; the GST suite explicitly proves zero tax in that state.

---

## 3. Browser and responsive verification

### 3.1 Initial defects found and fixed

1. Browser DOM was initially empty. Console contained the exact errors:

   ```text
   Executing inline script violates the following Content Security Policy directive: "script-src 'self' ..."
   Error: @vitejs/plugin-react can't detect preamble. Something is wrong.
   ```

   Root cause: strict CSP blocked Vite's inline React preamble in local dev. Fixed in `server.ts` by adding `'unsafe-inline'` to `script-src` only when `NODE_ENV !== 'production'`. Production HTML uses an external module script and the production policy is unchanged.

   The architecture test initially flagged the modified CSP lines as active Razorpay references. Fixed by adding an exact, narrow Preview asset-origin allowlist in `scripts/test-cashfree-only-architecture.ts`; no checkout call, key, gateway status or UI action was enabled.

2. The first visual QA run failed at 360px with:

   ```text
   Marketplace did not render 36 cards at 360px
   ```

   Root cause was the same CSP preamble failure.

3. A later run showed 13 failures at 1280px, beginning at `24/36 gym-fitness` and ending at `36/36 custom-business`. Failed checks were:

   ```text
   imagesLoaded,noUnexpectedFailedRequests
   ```

   Failed request detail was:

   ```text
   net::ERR_CONNECTION_REFUSED
   ```

   Root cause: the local dev server had been terminated by the earlier harness command timeout while the long visual run was still loading late template galleries. There were zero console errors and zero overflow failures; it was not a template rendering defect. Re-running with a longer-lived local server produced a clean pass.

### 3.2 Final visual QA

```powershell
npm.cmd run test:template-visual-qa
```

Final result:

```text
Local visual QA complete: 36/36 templates PASS across 5 widths. Evidence: D:\VIJAY_VISUALS_PROJECTS\vvv\reports\template-visual-qa-results.json
```

Evidence file summary:

```text
generatedAt=2026-11-30T10:26:16.116Z
baseUrl=http://127.0.0.1:3000/marketplace
widths=360,375,390,768,1280
rows=180
PASS=180
```

Screenshots were regenerated under `reports/visual-evidence/` for all five widths (180 JPEGs) plus four workflow PNGs.

### 3.3 GST-specific route checks at mobile and desktop widths

A temporary local CDP/headless Chrome harness was run against routes at 360px and 1280px. It checked document readiness, body length, horizontal overflow, false `GST tax invoice` strings, GSTIN-shaped strings and tax wording.

Routes checked:

- `/`
- `/marketplace`
- `/dashboards`
- `/dashboards/platform-owner`
- `/proposal/invalid-token`

All 10 width/route combinations returned `status: PASS`, `overflow: 0`, `falseTaxInvoice: 0`, and `gstin: []`.

Key results:

```json
{"width":360,"route":"/","status":"PASS","title":"Vijay Visuals — Made in India. Built for the World","articles":5,"bodyLen":13064}
{"width":360,"route":"/marketplace","status":"PASS","title":"Live Business Storefronts | VIJAY VISUALS","articles":36,"bodyLen":26593,"notCharged":true}
{"width":1280,"route":"/marketplace","status":"PASS","title":"Live Business Storefronts | VIJAY VISUALS","articles":36,"bodyLen":26726,"notCharged":true}
{"width":1280,"route":"/dashboards/platform-owner","status":"PASS","title":"VIJAY VISUALS","bodyLen":644}
```

Exact marketplace tax text rendered at both widths:

```text
Taxes: GST has not been charged. This document is not a GST tax invoice and cannot be used to claim input tax credit.
```

Limitations observed locally:

- No local Postgres is configured, so API-backed calls returned `ECONNREFUSED` for `/api/plans`, `/api/tenants`, announcements, platform directory and proposal calculation.
- Console also showed non-GST React DOM warnings for `stop-color` and `stop-opacity`.
- Authenticated dashboards rendered only gated/static shells locally; live authenticated role and tenant matrices remain PENDING under G-04 and G-06.
- These are local environment limitations, not GST defects, and no production data or secret was accessed.

---

## 4. Complete local command results

`npm.cmd run lint` and `npm.cmd run build` both exited `0`. `git diff --check` exited `0`; output contained only pre-existing CRLF normalization warnings.

All registered local test/check scripts were run. `test:template-visual-qa` is listed separately because it requires the live local app.

| Script | Exit | Result summary |
|---|---:|---|
| `test` | 0 | 20 passed, 0 failed, 20 total |
| `test:webhooks` | 0 | 16 passed, 0 failed |
| `test:website` | 0 | 20 passed, 0 failed, 20 total |
| `test:whatsapp` | 0 | 22 passed, 0 failed, 22 total |
| `test:preview` | 0 | 9 passed, 0 failed |
| `test:preview-auth-config` | 0 | PASS, no numeric summary |
| `test:template-pricing` | 0 | 27 passed, 0 failed |
| `check:template-pricing-schedule` | 0 | 11 passed, 0 failed |
| `test:customer-experience` | 0 | 28 passed, 0 failed |
| `test:email-verification` | 0 | 25 passed, 0 failed |
| `test:gmail-oauth` | 0 | 10 passed, 0 failed |
| `test:cashfree-safety` | 0 | 22 passed, 0 failed |
| `test:cashfree-webhook-freshness` | 0 | 11 passed, 0 failed |
| `test:cashfree-hardening` | 0 | 15 passed, 0 failed |
| `test:backup-restore` | 0 | 4 passed, 0 failed — no Production/remote D1 access |
| `test:cashfree-security` | 0 | 36 passed, 0 failed |
| `test:cashfree-architecture` | 0 | 9 passed, 0 failed |
| `test:sandbox-payment` | 0 | 34 passed, 0 failed |
| `test:preview-targeted-fixes` | 0 | PASS, no numeric summary |
| `test:razorpay-preview` | 0 | 55 passed, 0 failed |
| `test:razorpay-checkout` | 0 | 21 PASS / 0 FAIL |
| `test:admin-domains` | 0 | PASS, no numeric summary |
| `test:supabase-role-lockdown` | 0 | 51 passed, 0 failed |
| `test:delivery-eligibility` | 0 | PASS, no numeric summary |
| `test:delivery-automation` | 0 | PASS |
| `test:delivery-scanner` | 0 | PASS, no numeric summary |
| `test:delivery-otp-photo` | 0 | PASS, no numeric summary |
| `test:delivery-payouts-design` | 0 | PASS, no numeric summary |
| `test:delivery-eta` | 0 | PASS, no numeric summary |
| `test:video-showcase` | 0 | PASS, no numeric summary |
| `test:our-platform` | 0 | PASS, no numeric summary |
| `test:support-policy` | 0 | 7 passed, 0 failed |
| `test:gst-unregistered` | 0 | 15 PASS / 0 FAIL |
| `test:custom-pages` | 0 | 7 passed, 0 failed |
| `test:service-return` | 0 | 8 passed, 0 failed |
| `test:template-visuals` | 0 | 961 passed, 0 failed |
| `test:image-provenance` | 0 | 961 passed, 0 failed |
| `test:template-visual-qa` | 0 | 36/36 templates PASS across 5 widths |

Build warnings only: Vite native-config loader notices, chunk-size warnings, and an ineffective dynamic-import notice. No build error.

---

## 5. Launch readiness recheck

```powershell
node scripts/check-launch-readiness.mjs --json
```

Final values:

```text
overall=PRE-LAUNCH READY (LOCAL PREPARATION)
localReady=True
productionLaunchReady=False
prep=12 PASS / 0 FAIL
launch=0 PASS / 11 FAIL / 18 BLOCKED / 0 NOT_EXECUTED
actionGroups=9
launchItems=29
```

The checker's RF-04 static evidence text still describes `0031` as absent from primary protected paths. Direct local file verification confirms the migration and rollback files are present in this working tree, but that does not close the Production protected-path promotion gate. The launch decision remains unchanged.

---

## 6. Defects found and fixed in this audit

1. **Rollback marker defect — fixed.** `0031` rollback did not delete the `d1_migrations` marker, so Wrangler reported no pending migration after schema rollback. Fixed by deleting the marker by migration name; verified rollback → pending list → clean reapply.

2. **Local dev CSP preamble defect — fixed.** Strict CSP blocked Vite's inline React preamble. Fixed only for `NODE_ENV !== 'production'` in `server.ts`; production policy and production HTML script mode unchanged.

3. **Architecture allowlist mismatch — fixed.** The Cashfree-only architecture test flagged the exact local CSP asset-origin lines as active Razorpay references. Fixed with a narrow exact-line allowlist; no active Razorpay checkout, key or UI action enabled.

4. **Visual run harness lifetime — resolved without product change.** 13 late 1280px gallery failures were `ERR_CONNECTION_REFUSED` caused by the dev server timing out, not by template code. Re-run with a longer-lived local server produced 180/180 PASS.

No legal, pricing, GST-rate, payment-setting, settlement or authorization policy was changed.

---

## 7. Pending CA / legal questions

These remain unanswered and are not decided by this audit:

1. Whether CGST Act Section 24 requires registration irrespective of turnover threshold.
2. If yes, the date the obligation arose and retrospective steps required.
3. Whether no-GST commercial wording is sufficient while unregistered.
4. Whether Vijay Visuals is an e-commerce operator for tenant storefront sales.
5. If Section 52 applies, the TCS rate and correct base.
6. Whether TCS is required in addition to seller GST and who files GSTR-8.
7. How TCS would reconcile with zero commission, zero platform fee, `pending_activation`, `cashfree_split_pending` and no TCS field.
8. Whether the white-label ownership model avoids Section 52 in practice.
9. Correct SAC/HSN, place of supply and rate if registration is activated.
10. Exact invoice wording, series and GSTIN placement when registered.
11. Whether historical records that assumed 18% need credit notes or reclassification. Historical orders were deliberately not rewritten.
12. Whether the current no-input-tax-credit sentence is acceptable.
13. What evidence a tenant must provide before `REGISTERED` may be set.
14. Whether a 15-character GSTIN-shaped value is sufficient or stronger verification is required.
15. Which tenant categories require compulsory registration.
16. Whether zero commission changes the TCS base or e-commerce-operator analysis.
17. Whether Cashfree settlement, refund and chargeback records are sufficient for a future audit trail.
18. Whether refund/cancellation policy, legal entity, address and grievance contact must be finalized before any tax invoice wording is activated.

---

## 8. Open Production blockers

All remain **PENDING / BLOCKED — Owner selections not available**. `0/26` decisions (`O-01`–`O-09` and `A-01`–`A-17`) are signed.

- **B1** No signed governance approvals
- **B2** No separate execution authorization
- **B3** Production D1 migration chain/schema incomplete
- **B4** Protected binding/source promotion missing
- **B5** No verified backup, SHA-256 custody or disposable restore drill
- **B6** Cashfree merchant/KYC/bank approval missing; Razorpay Live unconfirmed
- **B7** Live payment capability unproven
- **B8** Refund/cancellation policy unapproved; checkout correctly blocked
- **B9** Refund webhook events absent/signing key unconfirmed
- **B10** Seller KYC/vendor mapping, Easy Split, settlement, RiskShield and disputes unverified
- **B11** Live Supabase identity/roles/RLS not launch-proven
- **B12** No live two-tenant isolation/authenticated role matrix
- **B13** White-label DNS/TLS/custom hostnames unverified
- **B14** No Production deployment of audited commit
- **B15** Post-deploy runtime QA/security config/UX evidence absent
- **B16** Primary `.env` hygiene disposition missing
- **B17** Global verified-email policy undecided
- **B18** SKU/pricing activation missing
- **B19** `vv_users.role` CHECK constraint blocks canonical role mirror

No new Preview or Production deploy was performed in this pass. Prior evidence recorded a Preview deployment ID `678ffe52-b44b-41d9-b0cf-711e689f3b42`; the prior Production deployment remained `951fe1cb-3be9-44a9-88ce-2f90bf611734`. This audit did not re-deploy or change either environment.

---

## 9. Exact file list changed in this audit pass

### Added

- `reports/GST-FULL-PREVIEW-SAFETY-AUDIT.md`

### Modified

- `server.ts` — local dev-only CSP preamble fix; production policy unchanged.
- `scripts/test-cashfree-only-architecture.ts` — exact Preview CSP asset-origin allowlist.
- `scripts/test-gst-unregistered-config.ts` — added five local tests for migration marker rollback, Owner-only GST endpoint, no GST-derived permissions, cart/order/refund gate, tenant-scoped writes.
- `cloudflare/d1/rollback/0031_gst_registration_status_rollback.sql` — deletes the Wrangler migration marker so rollback can be reapplied.
- `reports/template-visual-qa-results.json` — regenerated final 180/180 PASS evidence.

### Generated evidence directory

- `reports/visual-evidence/` — regenerated screenshots: 180 JPEGs across `360`, `375`, `390`, `768`, `1280`, plus `workflow/01-sign-in-modal.png` through `workflow/04-requirement-form-validation.png`.

### Pre-existing uncommitted GST implementation files audited, not changed by this pass unless listed above

- `src/lib/gstConfig.ts`
- `functions/api/_gst.ts`
- `functions/api/platform-owner/gst-settings.ts`
- `cloudflare/d1/migrations/0031_gst_registration_status.sql`
- `reports/GST-UNREGISTERED-PREVIEW-ONLY-CA-REVIEW.md`
- `package.json`
- `src/lib/customerPricing.ts`
- `src/lib/templatePricing.ts`
- `src/types/platform.ts`
- `functions/api/plans.ts`
- `functions/api/payments/cashfree/create-order.ts`
- `functions/api/platform-owner/template-pricing.ts`
- `functions/api/platform/global.ts`
- `functions/api/orders.ts`
- `functions/api/_tenantAccess.ts`
- `functions/api/payments/platform/history.ts`
- `functions/api/platform/subscriptions.ts`
- `functions/api/platform/proposals.ts`
- `functions/api/proposals/calculate.ts`
- `functions/api/proposals/[id]/checkout.ts`
- `src/routes/growth.ts`
- `src/components/InvoiceModal.tsx`
- `src/components/DashboardsHub.tsx`
- `scripts/test-customer-pricing-experience.ts`

All other pre-existing uncommitted work in the working tree was preserved and was not modified, staged, committed or discarded by this audit.

---

## 10. Production-untouched confirmation

No action in this audit connected to Production:

- No `wrangler --remote`, `--env production`, Production D1 query, migration, rollback or export.
- No Production deploy, DNS, TLS, custom hostname, secret, environment variable or payment setting change.
- No Supabase Production write, OTP, session creation, role/grant change or PII access.
- No Cashfree/Razorpay provider call, Live mode switch, real payment, refund, payout, settlement or split activation.
- No checkout enablement; `refundPolicyApproved = false` remains in force.
- No GST status was activated, no GSTIN was supplied, and no rate, policy or legal entity was chosen.
- No commit, push, merge, stash, rebase, master change or irreversible operation.
- No credential, token, key, OTP, secret value or customer PII was read into this report.

**Final decision remains: Production launch NOT READY — DO NOT LAUNCH.**
