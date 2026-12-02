# VIJAY VISUALS — Verified Customer Fixes: Preview Deployment Report

**Generated:** 2026-11-29  
**Requested target:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`  
**Cloudflare Pages project:** `vijay-visuals-site`  
**Deployment branch / alias source:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**Final deployment ID:** `d7a0f699-2321-41b5-9c7c-7cef459ba912`  
**Final deployment URL:** `https://d7a0f699.vijay-visuals-site.pages.dev`  
**Alias URL after deployment:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev`  
**Source worktree:** `C:\Users\vijay\AppData\Local\Temp\opencode\vvv-latest-preview-owner`  
**Source HEAD:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`  
**Commit metadata attached to deployment:** `717f7e9`, `--commit-dirty true` (no new commit was created)  
**Earlier audited deployment replaced at this alias:** `71fb8dd1-2119-4511-b430-2d575a14cfa2`

## Verdict

**Preview deployment verdict: PASS — exact Preview alias verified on the corrected build.**  
**Customer launch verdict: BLOCKED — the 14 external checks remain open.**

This report does **not** claim Production readiness, customer launch readiness, real payment readiness, or completion of the externally gated audit items.

---

## 1. What was deployed

The deploy was made from the audited integration worktree at baseline commit `717f7e9`, with all uncommitted customer fixes present and explicitly marked dirty. No commit, push, merge, reset, stash, discard, or overwrite was performed.

Two Preview deployments were made during this task:

1. `9b283a95-7c13-4007-8e16-893f2b7040a1` — first deploy of the 21 fixes. Live verification found that the public tenant mapper still emitted `razorpayOnlineReady: false`.
2. `d7a0f699-2321-41b5-9c7c-7cef459ba912` — **final/current deploy** after removing that alias from the public tenant payload and type, tightening the regression assertion, and re-running all gates. The exact Preview alias now resolves to this deployment.

The deploy command used the Preview branch only:

```text
npx wrangler pages deploy dist \
  --project-name vijay-visuals-site \
  --branch preview/vijay-visuals-p0-safe-2026-11-26 \
  --commit-hash 717f7e93ddee31da9da98f72c4cce5ef6bcaca6c \
  --commit-message "Verified customer experience fixes with SEC-F9 alias removed" \
  --commit-dirty true
```

Wrangler reported `Deployment alias URL: https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev`. A subsequent `wrangler pages deployment list --project-name vijay-visuals-site --environment preview --json` confirmed the newest deployment as `d7a0f699...`, branch `preview/vijay-visuals-p0-safe-2026-11-26`, source `717f7e9`.

---

## 2. Pre-deploy gates

| Gate | Result | Evidence |
|---|---|---|
| Baseline HEAD | PASS | Worktree HEAD = `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`; branch `integration/latest-preview-owner-20261129`. |
| 230-path inventory preservation | PASS | Set-diff against `exact-change-inventory-717f7e9.txt`: `BASELINE=230`, `MISSING=0`, `CATEGORY_CHANGED=0`, `DELETED=0`. Current expanded status: `65 tracked modified + 206 untracked = 271 paths`; additions beyond baseline: `37` modified + `4` new regression scripts. |
| `git diff --check` | PASS | Exit `0`; no whitespace errors. Only existing LF→CRLF working-copy warnings. |
| `npm.cmd run lint` | PASS | Exit `0` (`tsc --noEmit`). |
| `npm.cmd run build` | PASS | Exit `0`; PWA generated; only non-fatal Vite config/chunk-size warnings. |
| Full regression | PASS | `Script count: 36`, `PASS_COUNT=36`, `FAIL_COUNT=0`; log dir `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\regression-final-deploy`. |
| Replay honesty fixes | PASS | `test-cashfree-replay-honesty.ts`: `11/11`. |
| Backend security fixes | PASS | `test-security-audit-fixes.ts`: `12/12`, including the tightened SEC-F9 alias-removal assertion. |
| Express/Supabase auth fix | PASS | `test-express-supabase-auth.ts`: `6/6`. |
| Admin PII redaction fix | PASS | `test-admin-overview-pii-redaction.ts`: `2/2` local mocked. |
| Local template visual QA | PASS | `36/36` templates × `5` widths = `180/180` in the full regression. |

The first deploy passed the same gate set before the SEC-F9 live gap was found; the final deploy re-passed all gates after the correction.

---

## 3. Deployed asset verification

Direct HTTP checks were made against the **exact alias URL**, not only the deployment-specific URL.

| Asset | SHA-256 | Result |
|---|---|---|
| `/index.html` | `9b165ea4ea78074c970fd2d71d0523ac0f963d8a0a748a027177c9ca50e779fe` | Deployed hash = local build hash |
| `/assets/index-BKgOu8P0.js` | `014d6b15f0433a8155e7365046c4b16a2f5595daaccf0b9f010f8cc3dc8a74ba` | Deployed hash = local build hash |
| `/assets/index-D7zCqyji.css` | `ba7400895a59a1cb2625bc909f6e4efd5fdf75e244eb1057f27042152cbf1308` | Deployed hash = local build hash |
| `/sw.js` | `d4c5b5a2f1ff883fccaa73ddcc16ff4bf52a3b0b4f2ff154342ce993e542a6be` | Local build hash |
| `/workbox-835c8c05.js` | `09fac2e643b2b4eb60ec4b0a4281c196c5942051e2229aec09fb99df59424315` | Local build hash |

The deployed HTML references `index-BKgOu8P0.js` and `index-D7zCqyji.css`; both fetched from the exact alias with HTTP `200` and byte-identical hashes. The stable Preview origin literal is present in the deployed client bundle, and no server-secret markers were found in the bundle or critical API responses.

Evidence: `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\preview-verification-final.json`.

---

## 4. Live re-test of journeys and APIs on the exact Preview URL

### 4.1 Direct HTTP verification

`verify-preview-deployment.mjs` against the exact alias produced:

```text
TOTAL=26 PASS=25 FAIL=0 BLOCKED=1
```

PASS results include:

- exact alias HTML `200`;
- deployed HTML and hashed asset hashes match local build;
- customer routes `/marketplace`, `/privacy`, `/terms`, `/refund`, `/shipping`, `/cancellation` return `200`;
- `/api/health` online, Cashfree-only, mode `sandbox`;
- `/api/payments/config` reports `gateway: Cashfree Payments` and honest RiskShield state `not_activated`;
- `/api/payments/razorpay/config` remains `404`;
- `/api/auth/config` is public-safe and configured;
- `/api/webhooks/cashfree` GET remains active with no secret markers;
- unauthenticated `/api/admin/overview` and `/api/delivery/portal` both return `401`;
- public tenant directory readable;
- live tenant payload no longer contains `razorpayOnlineReady`;
- no secret markers in health, payments or tenants responses.

The single **BLOCKED** live check was the two-storefront isolation pair: the Preview D1 currently exposes `distinct_public_slugs=1`, so a live two-tenant cross-leakage comparison cannot be performed without externally controlled published-storefront data. Source-level tenant isolation regressions passed.

### 4.2 Rendered-browser verification

After clearing a stale service-worker cache in the in-app browser only, the exact alias loaded the new `index-BKgOu8P0.js` bundle and produced:

- homepage `main#main-content` count = `1`;
- marketplace `article` count = `36`;
- title `Live Business Storefronts | VIJAY VISUALS`;
- browser-fetched `/api/tenants` reported `razorpayAliasPresent=false`;
- browser-fetched `/api/payments/config` reported `gateway=Cashfree Payments`, `riskShieldActivation=not_activated`;
- browser-fetched protected endpoints returned `401`.

**Service-worker note:** the in-app browser initially served the previously audited cached assets (`index-CTJvfzOZ.js` / `index-CN_zWp8j.css`) from an installed service worker. Direct HTTP verification was unaffected and showed the correct new assets. After unregistering that browser’s service worker and clearing its caches, the exact alias rendered the new build correctly. No deployed change was made for this client-cache behavior.

---

## 5. Verification of the 21 original FAIL fixes in the deployed source

| ID | Deployed-source status |
|---|---|
| `LH-02` | Homepage rendered `main#main-content` after fresh asset load. |
| `LANG-02` | Scoped EN/TE public surface and honest partial-translation notice present in deployed bundle/source. |
| `CUR-02` | INR authoritative; converted amounts indicative only; checkout payloads remain INR. |
| `PAY-04` | Template activation gate uses `purchaseTemplate`/`purchaseServerPrice`. |
| `CF-08` | PAID replay/duplicate verification derives identity from durable ledger. |
| `CF-09` | `activationComplete`/`entitlementStatus`/`retryMessage` gate success wording. |
| `CF-12` | Seller-order refund finalization uses existing schema, fail-closed, with webhook linkage. |
| `RSK-01` | Live `/api/payments/config` confirms `enabled=false`, `terms=UNKNOWN`, `activation=not_activated`, `ownerDecisionRequired=true`. |
| `TEST-01` | GST regression reads production formula/server seed data. |
| `TEST-02` | Webhook timestamp/signature test uses 13-digit epoch-ms. |
| `TEST-03` | Integration test paths are worktree-relative. |
| `TEST-04` | Razorpay scan audits disarmed adapters and 410 guards; no active gateway. |
| `SEC-F1` | Consent binds authenticated email only. |
| `SEC-F2` | Generic Cashfree/proposal error responses. |
| `SEC-F3` | Constant-time proposal token comparison. |
| `SEC-F4` | Uniform OTP failure wording; no provider/config fields. |
| `SEC-F5` | Express verifies Supabase Bearer tokens via GoTrue; no Firebase fallback. |
| `SEC-F6` | Owner contact PII fallbacks removed from payment/shipping paths. |
| `SEC-F7` | Stable admin IDs; no list-index mutations. |
| `SEC-F8` | Delivery portal resolves real publication rowid tenant context. |
| `SEC-F9` | Live tenant payload confirms `razorpayOnlineReady` absent; only `cashfreeOnlineReady` remains. |

Supporting fix report: `reports/customer-experience-audit-fix-report.md`.

---

## 6. Remaining 14 external BLOCKED checks

These remain **BLOCKED** and are not promoted to PASS by this deployment:

| ID | Reason |
|---|---|
| `FORM-03` | Real contact/newsletter/proposal/project-inquiry submissions need controlled data and approval. |
| `POL-02` | Refund/cancellation policies remain draft; Owner/legal approval absent. |
| `PAY-02` | Paid package E2E intentionally blocked until policy approval. |
| `PAY-03` | No active `tpl-*` SKUs verified; Owner/DB activation required. |
| `AUTH-02` | Real OTP delivery and full registration→dashboard→publish journey need controlled account and destination. |
| `AUTH-04` | Authenticated role matrix and cross-tenant access need controlled users. |
| `SEC-06` | Live Supabase RLS/policy/trigger state not verifiable locally. |
| `SEC-07` | `PLATFORM_ENQUIRY_TENANT_SLUG` missing from deployed config; form fails closed. |
| `SEC-08` | Server-side revocation of issued Bearer tokens after logout not proven. |
| `CF-06` | Provider-signed webhook replay and real SUCCESS/FAILED/CANCELLED states not executed. |
| `CF-14` | Real refund, payout, settlement and Easy Split state not executed. |
| `SEC-09` | Live Super Admin overview PII verification requires controlled data/session; only local mocked redaction is proven. |
| `PROD-01` | Production schema/migrations incomplete; migration/deploy unauthorised. |
| `DNS-01` | Custom domain DNS/SSL untested and unauthorised. |

Additional live limitation from this deployment verification: a two-published-storefront tenant-isolation pair is unavailable in current Preview data (`distinct_public_slugs=1`).

---

## 7. Safety and non-action statement

- No Production deploy, Production D1 access, migration, DNS/registrar change, secret change, or Cashfree setting change was performed.
- No real payment, refund, payout, settlement, OTP email, or real customer-data action was performed.
- No commit, push, merge, reset, stash, discard, or forced deletion was performed.
- All worktree changes remain uncommitted.
- The only browser-side cleanup was unregistering a cached service worker and deleting caches in the in-app browser session; this did not change the deployed site.
- The report workspace already contained pre-existing changes. This task added the two report Markdown files and did not intentionally delete or overwrite unrelated work.

---

## 8. Final statement

The exact Preview URL `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/` is verified as serving deployment `d7a0f699-2321-41b5-9c7c-7cef459ba912` from branch `preview/vijay-visuals-p0-safe-2026-11-26` with source `717f7e9` and the verified customer fixes. All local gates and all non-blocked live checks pass.

Customer launch readiness is **not** claimed while the 14 external BLOCKED checks remain open.
