# Stage 2 — two-storefront tenant isolation report

- **Generated:** 2026-11-29
- **Scope:** Stage 2 verification from the latest verified Preview deployment, using the already-audited deployed source package plus local-only synthetic fixtures.
- **Preview alias:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`
- **Deployed Preview ID:** `631a927d-916f-4de6-b22b-11ca6df79d1f`
- **Audited source HEAD:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`
- **Verdict:** **LOCAL ISOLATION PASS**. The Stage 1 live two-storefront BLOCKED item is **not cleared** and remains precisely documented below. External launch readiness remains **DO NOT LAUNCH**.

## Scorecard

| Verification area | PASS | FAIL | BLOCKED | Evidence |
|---|---:|---:|---:|---|
| Dedicated local two-storefront isolation harness | 36 | 0 | 0 | `stage2-isolation-results.json`, `stage2-isolation-run.log` |
| Existing local regression / security suites | 301 | 0 | 0 | Suite logs listed below |
| Stage 1 live two-storefront pair, re-probed read-only | 0 | 0 | 1 | `alias-verification-after-wl-fix.json` plus fresh read-only `/api/tenants` probe |
| **Stage 2 aggregate** | **337** | **0** | **1** | **338 named checks** |

The dedicated harness itself recorded `TOTAL=37 PASS=36 FAIL=0 BLOCKED=1`; its one BLOCKED check is the same live-pair gate counted separately above. No FAIL was produced by any Stage 2 check.

## Stage 1 BLOCKED item — status

Stage 1 ended at `279 PASS / 0 FAIL / 1 BLOCKED`. The single BLOCKED item was the controlled live two-storefront isolation check.

This stage did **not** clear it. It remains BLOCKED because the live Preview public tenant directory still exposes only one tenant:

- `tenant_count=1`
- `distinct_public_slugs=1`
- Live published-storefront data is externally controlled.
- No live customer account, permanent tenant, owner session, D1 write or publication was created to manufacture a second storefront.

The only live network call made by the Stage 2 harness was a read-only `GET /api/tenants` against the approved Preview alias. It returned one tenant and one distinct public slug.

### Exact approval required to unblock

To execute the live cross-tenant matrix, approval is required for all of the following:

1. Create two temporary published Preview storefronts through the normal provisioning/publication flow.
2. Perform the necessary Preview D1 writes for those fixtures.
3. Use approved temporary Preview owner/auth sessions for Tenant A and Tenant B.
4. Define the cleanup lifecycle for those temporary fixtures and sessions.

None of those actions was performed here. Live authenticated cross-tenant success is therefore **not claimed**.

## Boundaries observed

- Preview environment only; no Production access.
- No deployment, build upload, DNS change, secret change, or wrangler write action.
- No Production migration, D1 write, SQL write, account creation, customer creation, or real tenant creation.
- No real customer PII. All fixture identities use synthetic `.invalid` addresses and local-only labels.
- No Cashfree, payment, refund, payout, OTP, or email action.
- No token, secret, OTP, or credential value is disclosed in this report.
- No commit, push, merge, reset, clean, stash, discard, or overwrite of existing work.
- The audited worktree remains dirty/uncommitted at the verified HEAD.
- No live server was started; no source file in the audited worktree was modified.

## Local harness design

The dedicated harness is isolated at:

`C:\Users\vijay\AppData\Local\Temp\opencode\stage2-isolation-verification\run-two-storefront-isolation.ts`

It imports the exact deployed verification copy at:

`C:\Users\vijay\AppData\Local\Temp\opencode\preview-deploy-verify-20261129`

Safety properties:

- `DatabaseSync(':memory:')` only; 30 local migrations applied to an ephemeral in-memory database.
- Two synthetic publications: `stage2-tenant-a` and `stage2-tenant-b`.
- Two synthetic owners, two synthetic customers, and one synthetic super-admin subject.
- Supabase auth and profile lookups are mocked; no real login occurred.
- The harness tracked 42 mocked external calls and **0** external write calls.
- The real `fetch` was used only for the single read-only Preview tenant-directory probe.

All `200`/`201` owner and admin results below are **simulated local authorization contexts only**. They are not live Preview authenticated results.

## Tenant isolation coverage

| Boundary | Local result | Evidence |
|---|---|---|
| Anonymous product mutation | PASS — `401` | owner route rejected before any write |
| Anonymous CRM read | PASS — `401` | no tenant lead data returned |
| Anonymous tenant-scoped asset metadata read | PASS — `401` | `media-support` rejected before website access |
| Anonymous customer order read | PASS — `401` | customer orders endpoint rejected |
| Anonymous admin API read | PASS — `401` | `admin/overview` rejected |
| Owner A CRM | PASS — `200`, only Tenant A lead | `Local Lead A` present, `Local Lead B` absent |
| Owner B CRM | PASS — `200`, only Tenant B lead | `Local Lead B` present, `Local Lead A` absent |
| Cross-tenant CRM reads, both directions | PASS — `403` | Tenant A and Tenant B owners each denied the other tenant |
| Owner A creates product in own tenant | PASS — `201`, row written to `site_stage2_a` | Cross-tenant row not created |
| Cross-tenant product creation, both directions | PASS — `403` | Tenant A product count unchanged after Tenant B attempt |
| Cross-tenant product mutation by direct ID | PASS — `403` | product name unchanged |
| Customer A order visibility | PASS — only `STAGE2-A-001` | Tenant B order absent |
| Customer B order visibility | PASS — only `STAGE2-B-001` | Tenant A order absent |
| Cross-tenant owner order mutation by direct ID | PASS — `403` | original order status unchanged |
| Cross-tenant settings PATCH, both directions | PASS — `403` | `website_json` unchanged |
| Public settings A/B | PASS — `200` | own tagline present, other tenant tagline absent |
| Owner A asset metadata | PASS — `200`, only Tenant A file | `stage2-a-local.png` present, Tenant B file absent |
| Owner B asset metadata | PASS — `200`, only Tenant B file | `stage2-b-local.png` present, Tenant A file absent |
| Cross-tenant asset metadata, both directions | PASS — `403` | no cross-tenant file list returned |
| Tenant owner / customer to admin API | PASS — `403` | admin overview denied to non-admin |
| Simulated super admin to admin API | PASS — `200` | mocked local subject only; not a live admin proof |
| Delivery host A / B resolution | PASS | `X-VV-Tenant-Slug` matched only the owning tenant; other business name absent |
| Platform `/site/{slug}` A / B resolution | PASS | `X-VV-Tenant-Slug` matched only the owning tenant; other business name absent |
| Unknown delivery host | PASS — `200`, no tenant header | platform shell preserved, no tenant identity emitted |
| Foreign slug path on tenant host | PASS — `301` | redirects to tenant A root, not to tenant B |

Asset coverage is limited to tenant-scoped asset **metadata** through `/api/platform/media-support?websiteId=...` plus the existing validated image-source controls. No dedicated owner binary asset/file route was found, so binary file isolation is not claimed.

## Existing local regression suites

| Script | PASS | FAIL | BLOCKED | Log |
|---|---:|---:|---:|---|
| `run-local-integration-tests.ts` | 15 | 0 | 0 | `run-local-integration-tests.log` |
| `test-command-center.ts` | 54 | 0 | 0 | `test-command-center.log` |
| `test-business-owner-dashboard.ts` | 109 | 0 | 0 | `test-business-owner-dashboard.log` |
| `test-priority-fix-13.ts` | 41 | 0 | 0 | `test-priority-fix-13.log` |
| `test-priority-fix-14-atomic-quota.ts` | 16 | 0 | 0 | `test-priority-fix-14-atomic-quota.log` |
| `test-whatsapp-enquiry.ts` | 22 | 0 | 0 | `test-whatsapp-enquiry.log` |
| `test-admin-overview-pii-redaction.ts` | 2 | 0 | 0 | `test-admin-overview-pii-redaction.log` |
| `test-seo-regressions.ts` | 20 | 0 | 0 | `test-seo-regressions.log` |
| `test-security-blockers.ts` | 10 | 0 | 0 | `test-security-blockers.log` |
| `test-security-audit-fixes.ts` | 12 | 0 | 0 | `test-security-audit-fixes.log` |
| **Total** | **301** | **0** | **0** | All logs in the Stage 2 evidence directory |

Notes:

- `test-command-center.ts` printed non-fatal local-mock warnings because its mock D1 statement does not implement `run()`. The script's own summary was `54 PASSED, 0 FAILED`; no assertion failed.
- `test-admin-overview-pii-redaction.ts` passed its two local mocked checks and explicitly states that live PII verification remains BLOCKED. That live check was not counted as a PASS and is not part of the aggregate.
- `run-local-integration-tests.ts` includes a local TypeScript/Vite build in the temporary verification copy. Nothing from that build was deployed.

## Preservation and change control

Audited deployed-source worktree:

- Path: `C:\Users\vijay\AppData\Local\Temp\opencode\vvv-latest-preview-owner`
- HEAD: `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`
- Preservation: `BASELINE=230 CURRENT=272 MISSING=0 NEW=42`
- All 230 baseline changed paths, including the Owner Dashboard work, remain present.
- The worktree remains uncommitted; no git state was altered.

Primary workspace:

- Path: `D:\VIJAY_VISUALS_PROJECTS\vvv`
- HEAD: `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`
- Pre-report inventory: `BASELINE=230 CURRENT=234 MISSING=12 NEW=16`
- Post-report inventory: `BASELINE=230 CURRENT=235 MISSING=12 NEW=17`
- The 12 missing paths are pre-existing primary-workspace differences and were not touched by Stage 2. They are not present in the audited deployed-source worktree.
- The only file added by Stage 2 to the primary workspace is this report; it accounts for the single NEW-path increase from 16 to 17.

## Remaining blockers

1. **Live two-storefront proof — BLOCKED.** Only one live Preview tenant exists. Exact approval for temporary Preview fixture provisioning, Preview D1 writes, and approved owner sessions is required.
2. **Live authenticated cross-tenant matrix — not executed.** All owner/admin subjects used here are mocked local fixtures. No live authenticated success is claimed.
3. **Live PII verification — BLOCKED.** Only synthetic local redaction checks were run.
4. **Tenant-scoped binary assets — not proven.** No dedicated owner asset/file API was found; only metadata and image-source validation were covered.
5. **External launch — DO NOT LAUNCH.** Production, Cashfree Live, live-auth, DNS/cutover, migration/schema, backup/restore and the previously recorded external gates remain open.

## Next stage

**Stage 3 — approved live two-storefront Preview isolation**, gated on the explicit approvals listed above. Until those approvals exist, no Preview fixture creation, D1 write, account creation, or live authenticated cross-tenant test should be attempted.

External launch readiness remains separately blocked and should not be treated as cleared by this Stage 2 local PASS.

## Evidence locations

- `C:\Users\vijay\AppData\Local\Temp\opencode\stage2-isolation-verification\run-two-storefront-isolation.ts`
- `C:\Users\vijay\AppData\Local\Temp\opencode\stage2-isolation-verification\stage2-isolation-results.json`
- `C:\Users\vijay\AppData\Local\Temp\opencode\stage2-isolation-verification\stage2-isolation-run.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\stage2-isolation-verification\*.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-deploy-verify-20261129\alias-verification-after-wl-fix.json`
- `C:\Users\vijay\AppData\Local\Temp\opencode\launch-readiness\exact-change-inventory-717f7e9.txt`
- `reports/preview-white-label-fix-live-verification.md`
