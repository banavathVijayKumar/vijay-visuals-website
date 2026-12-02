# VIJAY VISUALS — Preview Fix Verification Readiness

**Prepared:** 2026-11-29  
**Scope:** Controlled Preview verification of `WL-RESID-01`; exact-source package preparation only.  
**Audited source:** `C:\Users\vijay\AppData\Local\Temp\opencode\vvv-latest-preview-owner`, HEAD `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`, branch `integration/latest-preview-owner-20261129`.  
**Verified deployed Preview:** `d7a0f699-2321-41b5-9c7c-7cef459ba912`, exact alias `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`.  
**Verdict:** **SOURCE READY / DEPLOYMENT BLOCKED.** All local verification passes. Deployment is intentionally not performed pending explicit owner approval.

No Preview deploy, Production deploy, commit, push, merge, DNS change, secret change, Cashfree Live action, payment, refund, payout, OTP email, database write or migration was performed.

---

## 1. Executive counts

This report's evidence matrix contains:

| Verdict | Count |
|---|---:|
| PASS | 16 |
| FAIL | 2 |
| BLOCKED | 3 |
| **Total** | **21** |

The two FAIL rows are **deployment-provenance mismatches**, not new product regressions: the deployed alias still serves the older bundle, so the new white-label guard is not live. They convert to PASS only after an approved exact-source Preview deploy and re-verification.

The prior consolidated audit remains unchanged at **66 PASS / 8 FAIL / 22 BLOCKED across 96 checks**. These counts are for this continuation only and are not added to that matrix.

---

## 2. `WL-RESID-01` verification

### 2.1 Source guard

`src/App.tsx` lines 589–593 now pass the demo-storefront template handoff only on platform/preview hosts with an active slug:

```tsx
onUseTemplate={
  !publicStorefront && activeSlug
    ? () => startTemplateHandoff({ source: 'demo-storefront', slug: activeSlug })
    : undefined
}
```

Effect:

- `publicStorefront === true` → `onUseTemplate` is `undefined`; no “Use This Template” handoff is offered to a customer tenant host.
- Platform and preview hosts with `activeSlug` keep the previous behaviour.
- `/site` fallthrough compatibility is unchanged.

### 2.2 Regression assertion

`scripts/test-preview-blocker-fixes.ts` lines 169–175 assert the exact normalized source pattern and also assert that the old unconditional `onUseTemplate={ activeSlug ?` form is absent.

Result: `npm.cmd run test:preview` passed **10/10**, including the new assertion.

---

## 3. Preservation

| Item | Evidence |
|---|---|
| Baseline inventory | `C:\Users\vijay\AppData\Local\Temp\opencode\launch-readiness\exact-change-inventory-717f7e9.txt` |
| Baseline paths | **230** |
| Current paths | **272** |
| Missing baseline paths | **0** |
| New paths vs baseline | **42** |
| HEAD | `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` |
| Branch | `integration/latest-preview-owner-20261129` |
| Owner Dashboard work | Preserved inside the 230-path baseline; no deletion or overwrite |
| `git diff --check` | Exit `0`; only pre-existing LF/CRLF notices |
| Git state | No commit, push, merge, reset, clean, stash, discard or overwrite |

The 42 new paths are accumulated audit/test files from the prior work plus the one modified `src/App.tsx` guard and its assertion. No baseline path was removed.

---

## 4. Local verification runs

| Check | Result | Evidence |
|---|---|---|
| Lint | **PASS** | `npm.cmd run lint`, exit `0` |
| Build | **PASS** | `npm.cmd run build`, exit `0`; `dist/assets/index-DGTQGBLf.js`, `dist/assets/index-D7zCqyji.css` |
| Core regression runner | **PASS** | `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\run-all-regressions.ps1`; 36 `test:`/`check:` scripts; `PASS_COUNT=36`, `FAIL_COUNT=0` |
| SEO regression | **PASS** | `npm.cmd test`; `20 passed, 0 failed, 20 total` |
| Total script invocations | **PASS** | 37/37 package test scripts (36 runner scripts + `npm test`) |
| Visual QA | **PASS** | 36 templates × 5 widths = **180/180** entries; CDP port `9336`; isolated output directory |
| Local server | **STOPPED** | `LISTENER_3000=0` after QA |
| Local DB note | Not a product failure | Static server logged Postgres `ECONNREFUSED` because no local DB was configured; static visual QA still passed |

Evidence files:

- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-fix-verification\lint.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-fix-verification\build.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-fix-verification\diff-check.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\regression-final-preview-fix\summary.txt`
- `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\regression-final-preview-fix\test_seo-regressions.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\visual-qa-isolated-launch\reports\template-visual-qa-results.json`

---

## 5. Exact-alias provenance

The latest read-only verifier run against the exact Preview alias returned:

`TOTAL=26 PASS=23 FAIL=2 BLOCKED=1`

| Result | Detail |
|---|---|
| FAIL | Deployed `index.html` hash `9b165ea4...` does not match the new local build hash `2e64562d...` |
| FAIL | Deployed JS asset `/assets/index-BKgOu8P0.js` is not present in the new local `dist` (local build is `/assets/index-DGTQGBLf.js`) |
| BLOCKED | Live two-storefront isolation pair unavailable (`distinct_public_slugs=1`) |
| PASS | Alias reachable, customer routes 200, Cashfree-only sandbox config, honest RiskShield `not_activated`, legacy Razorpay endpoint 404, auth guards 401, no `razorpayOnlineReady` alias, no secret markers |

These two FAILs are the expected result before deployment. They confirm that `WL-RESID-01` is **source-only PASS** and must not be claimed as live.

Evidence:

- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-fix-verification\exact-alias-verification.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-fix-verification\exact-alias-verification.json`

---

## 6. Exact-source Preview deployment package

**Prepared, not deployed:**

- Directory: `C:\Users\vijay\AppData\Local\Temp\opencode\preview-fix-verification-package-717f7e9`
- Zip: `C:\Users\vijay\AppData\Local\Temp\opencode\preview-fix-verification-package-717f7e9.zip`
- Files: **1,022**
- Total bytes: **73,293,999**
- Zip bytes: **65,126,392**
- Manifest: `MANIFEST.sha256.csv` (all files: relative path, byte size, SHA-256)

Key hashes:

| File | SHA-256 |
|---|---|
| `src/App.tsx` | `74aa4c50a8dd2a871d6debb161ecda540a891d505c32985157538b26bc271a55` |
| `scripts/test-preview-blocker-fixes.ts` | `df7dc4634614c6d2fe3bb11ee1f230d06058cb1dc8861df9256e198f4daad1a1` |
| `wrangler.toml` | `82d11433d8763bca6072fad2fe22cf9c1692be4f54263c755bedb125036fcd82` |
| `dist/index.html` | `2e64562d2f7f9c2ff91e24bc5e238f1560108084dbd53f0b1b09984595f4b9ae` |
| `dist/assets/index-DGTQGBLf.js` | `82f1d4b45869295639e4a9e710621e9eac9cf284c8d9f3cd2d8d16e72c981eb2` |
| `dist/assets/index-D7zCqyji.css` | `ba7400895a59a1cb2625bc909f6e4efd5fdf75e244eb1057f27042152cbf1308` |

Included: exact code, config, functions, public assets, scripts, SQL sources and `dist` output.  
Excluded: `.git`, `node_modules`, `.wrangler` local state, audit reports, and local environment files except `.env.example`. No secret value was copied or printed.

---

## 7. Approval-gated Preview runbook — not executed

Only after explicit owner approval:

1. Deploy the exact package or exact audited worktree to a controlled Preview branch.
2. Publish the new deployment ID, branch and exact alias URL.
3. Re-run `verify-preview-deployment.mjs`; require `deployed index.html hash matches local build` and the new JS asset hash to PASS.
4. Re-run the 37 script invocations and 180-entry isolated visual QA against the new alias/build.
5. Verify `publicStorefront` tenant-host behaviour using a controlled second published storefront; never fabricate a tenant.
6. Record the new deployment ID and asset hashes as the single authoritative Preview record, superseding the conflicting historical report.

Do not redeploy the current dirty work without approval. Do not deploy Production.

---

## 8. Evidence matrix

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| P-01 | Latest final external audit reviewed | PASS | `reports/final-external-launch-readiness-audit.md` read at start | None | None | Preserve its verdict |
| P-02 | Exact audited source identity | PASS | HEAD `717f7e9`; branch `integration/latest-preview-owner-20261129` | None | None | Keep source intact |
| P-03 | `WL-RESID-01` source guard | PASS | `src/App.tsx:589-593` uses `!publicStorefront && activeSlug` | None locally | None | Do not claim live |
| P-04 | `WL-RESID-01` regression assertion | PASS | `scripts/test-preview-blocker-fixes.ts:169-175`; `test:preview` 10/10 | None locally | None | Preserve assertion |
| P-05 | 230 baseline paths preserved | PASS | `BASELINE=230 CURRENT=272 MISSING=0 NEW=42` | None | None | Keep all work uncommitted |
| P-06 | Owner Dashboard work preserved | PASS | Baseline path set complete; owner dashboard/admin source paths still present | None | None | Do not overwrite owner files |
| P-07 | `git diff --check` | PASS | Exit `0`; only CRLF/LF notices | None | None | Keep line endings untouched |
| P-08 | Lint | PASS | `npm.cmd run lint`, exit `0` | None | None | Re-run after future changes |
| P-09 | Build | PASS | `npm.cmd run build`, exit `0`; new JS/CSS hashes recorded | New bundle not deployed | Preview deploy approval | Keep package ready |
| P-10 | 36 `test:`/`check:` scripts | PASS | `PASS_COUNT=36 FAIL_COUNT=0` | None locally | None | Preserve runner evidence |
| P-11 | SEO test script | PASS | `20 passed, 0 failed, 20 total` | None locally | None | Preserve test |
| P-12 | 180-entry visual QA | PASS | 36 templates × 5 widths = 180/180; isolated CDP `9336` | None locally | None | Keep isolated QA method |
| P-13 | Exact Preview alias reachable | PASS | Verifier `status=200`; all customer routes 200 | None for current snapshot | None | Re-verify after deploy |
| P-14 | Deployed HTML matches new local build | FAIL | Deployed `9b165ea4...`; local `2e64562d...` | Approve exact-source deploy | Explicit Preview deploy approval | Do not claim fix is live |
| P-15 | Deployed JS asset exists in new local build | FAIL | Alias serves `index-BKgOu8P0.js`; local build `index-DGTQGBLf.js` | Approve exact-source deploy | Explicit Preview deploy approval | Publish new assets after deploy |
| P-16 | Deployed config remains Cashfree-only and safe | PASS | Sandbox config, RiskShield `not_activated`, Razorpay 404, auth guards 401, no secret markers | None for current alias | None | Keep Cashfree-only |
| P-17 | Two-storefront live isolation pair | BLOCKED | `distinct_public_slugs=1` | Publish controlled second storefront | Controlled publication action | Keep source-level PASS only |
| P-18 | Exact-source package prepared | PASS | 1,022 files; SHA-256 manifest; zip created | None | None | Do not deploy without approval |
| P-19 | Controlled Preview deployment executed | BLOCKED | Intentionally not performed | Owner approval and named deploy window | Explicit Preview deploy approval | Wait for approval |
| P-20 | Post-deploy alias verification | BLOCKED | New deployment ID/hashes unavailable | Deploy, then verify exact alias | Approval plus controlled QA window | Re-run verifier and QA |
| P-21 | No commit/push/merge/Production change | PASS | Git state unchanged; no deployment executed | None | Separate approval required before any commit | Preserve state |

---

## 9. Final statement

`WL-RESID-01` is verified in source and covered by a passing regression assertion. All requested local gates pass: lint, build, 37/37 script invocations, and 180/180 visual QA entries. The exact-source deployment package is prepared, but the deployed Preview alias still serves the older bundle. Therefore the fix remains **source-PASS / live-BLOCKED**.

**Next required approval:** one explicit owner authorization for a controlled exact-source Preview deployment, publication of the new deployment ID and asset hashes, and post-deploy verification. No Production action is authorized.
