# Preview white-label fix live verification

- **Generated:** 2026-11-29
- **Scope:** Approved one-time, Preview-only deployment of the exact verified source package to the existing Preview alias.
- **Approved alias:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`
- **Verdict:** **PASS** for the approved Preview deployment and for `WL-RESID-01` being live on the exact alias. External launch readiness remains **DO NOT LAUNCH** because the previously recorded Production, Cashfree, live-auth and external gates are still open.

## Scorecard

| Verification area | PASS | FAIL | BLOCKED | Evidence |
|---|---:|---:|---:|---|
| Source/package integrity and preservation gates | 10 | 0 | 0 | Manifest verification output; baseline preservation check |
| Deployment record and exact alias | 5 | 0 | 0 | Wrangler deployment list and deploy log |
| Live exact-alias verifier | 25 | 0 | 1 | `alias-verification-after-wl-fix.json` |
| `WL-RESID-01` live bundle semantic check | 3 | 0 | 0 | `check-live-wl-resid-01-guard.log` |
| Regression scripts | 36 | 0 | 0 | `regression-after-preview-deploy-verified/summary.txt` |
| SEO regressions | 20 | 0 | 0 | `test_seo-regressions.log` |
| Visual QA | 180 | 0 | 0 | `template-visual-qa-results.json` |
| **Total** | **279** | **0** | **1** | **280 named checks** |

The single BLOCKED check is the controlled two-storefront live isolation check. It was not executed because the live public tenant directory still has only one distinct public slug (`tenant_count=1`, `distinct_public_slugs=1`) and no new fixtures were created.

## Boundaries observed

- Only the existing Preview branch/alias was deployed.
- No Production deployment was performed.
- No D1 writes, migrations, DNS changes, secret changes, Cashfree actions, real payments, refunds or OTP emails were performed.
- No commit, push, merge, reset, clean, stash or discard was performed.
- The audited worktree remained at HEAD `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` and uncommitted.

## Source and package integrity before deployment

The approved package was:

`C:\Users\vijay\AppData\Local\Temp\opencode\preview-fix-verification-package-717f7e9.zip`

| Check | Result |
|---|---|
| ZIP SHA-256 | `8e5ff2d66f19254a2c03f1ed2772cedd16fbb9800099963f81d7fae8a4c70ced` |
| `MANIFEST.sha256.csv` rows | 1,022 |
| Extracted files whose SHA-256 differs from manifest | 0 |
| Manifest files missing on disk | 0 |
| Extra files on disk beyond manifest | 0 |
| Package files differing from audited worktree | 0 |
| Package source files missing from audited worktree | 0 |
| `WL-RESID-01` source guard present | PASS |
| Regression assertion present | PASS |
| Production D1 binding config unchanged | PASS |
| Preservation baseline | `BASELINE=230 CURRENT=272 MISSING=0 NEW=42` |
| Audited worktree HEAD | `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` |

Because all integrity gates passed, deployment proceeded as approved.

### Key source hashes

| Path | SHA-256 |
|---|---|
| `src/App.tsx` | `74aa4c50a8dd2a871d6debb161ecda540a891d505c32985157538b26bc271a55` |
| `scripts/test-preview-blocker-fixes.ts` | `df7dc4634614c6d2fe3bb11ee1f230d06058cb1dc8861df9256e198f4daad1a1` |
| `wrangler.toml` | `82d11433d8763bca6072fad2fe22cf9c1692be4f54263c755bedb125036fcd82` |
| `dist/index.html` | `2e64562d2f7f9c2ff91e24bc5e238f1560108084dbd53f0b1b09984595f4b9ae` |
| `dist/assets/index-DGTQGBLf.js` | `82f1d4b45869295639e4a9e710621e9eac9cf284c8d9f3cd2d8d16e72c981eb2` |
| `dist/assets/index-D7zCqyji.css` | `ba7400895a59a1cb2625bc909f6e4efd5fdf75e244eb1057f27042152cbf1308` |

## Deployment record

A first Wrangler invocation failed during local Functions bundling because the extracted verification package had no `node_modules`. It produced no upload and no deployment: the latest deployment ID was re-checked and remained the previous baseline `d7a0f699-2321-41b5-9c7c-7cef459ba912`. A local dependency junction was then added only to the temporary verification copy, not to the source package or audited worktree, and the approved deployment was executed once successfully.

| Field | Value |
|---|---|
| Deployment ID | `631a927d-916f-4de6-b22b-11ca6df79d1f` |
| Environment | Preview |
| Branch | `preview/vijay-visuals-p0-safe-2026-11-26` |
| Deployment URL | `https://631a927d.vijay-visuals-site.pages.dev` |
| Exact alias | `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/` |
| Previous baseline deployment | `d7a0f699-2321-41b5-9c7c-7cef459ba912` |
| Deploy exit code | 0 |

Wrangler logged: `Deployment complete!` and `Deployment alias URL: https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev`. The deployment list confirms Environment `Preview` and the exact Preview branch. The `Source` column was blank for this direct upload; source identity is established by the pre-deploy SHA-256 manifest verification against the audited worktree and by the byte-identical deployed assets recorded below.

## Live exact-alias verification

The exact-alias verifier returned **25 PASS / 0 FAIL / 1 BLOCKED** across 26 checks.

### Deployed asset identity

| Asset | Deployed SHA-256 | Local build SHA-256 | Result |
|---|---|---|---|
| `/` HTML | `2e64562d2f7f9c2ff91e24bc5e238f1560108084dbd53f0b1b09984595f4b9ae` | `2e64562d2f7f9c2ff91e24bc5e238f1560108084dbd53f0b1b09984595f4b9ae` | Exact match |
| `/assets/index-DGTQGBLf.js` | `82f1d4b45869295639e4a9e710621e9eac9cf284c8d9f3cd2d8d16e72c981eb2` | `82f1d4b45869295639e4a9e710621e9eac9cf284c8d9f3cd2d8d16e72c981eb2` | Exact match |
| `/assets/index-D7zCqyji.css` | `ba7400895a59a1cb2625bc909f6e4efd5fdf75e244eb1057f27042152cbf1308` | `ba7400895a59a1cb2625bc909f6e4efd5fdf75e244eb1057f27042152cbf1308` | Exact match |

The live HTML references `/assets/index-DGTQGBLf.js` and `/assets/index-D7zCqyji.css`. It does **not** reference the previous baseline JS asset `index-BKgOu8P0.js`. The stale object itself may still be directly addressable by URL, but it is no longer used by the deployed application entrypoint.

### Other live checks passed

- Exact alias serves SPA HTML with HTTP 200.
- Stable Preview origin is compiled into the client bundle.
- No server-secret markers are present in the client bundle.
- Customer routes `/marketplace`, `/privacy`, `/terms`, `/refund`, `/shipping` and `/cancellation` return HTTP 200.
- Health API is online and reports `mode=sandbox`.
- Payment config reports Cashfree and honest RiskShield state (`riskShield=not_activated`).
- Legacy Razorpay config endpoint remains HTTP 404.
- Auth config endpoint is public-safe.
- Cashfree webhook GET remains active without secret markers.
- `/api/admin/overview` and `/api/delivery/portal` remain auth-guarded with HTTP 401.
- Public tenant directory is readable.
- No `razorpayOnlineReady` alias is present in the tenant directory.
- No secret markers are present in health, payments or tenants API responses.

## `WL-RESID-01` live confirmation

The deployed JS asset was fetched directly from the exact Preview alias and checked against the minified white-label guard:

- Live asset status: HTTP 200.
- Guarded handoff present: `onUseTemplate:!p&&l?()=>H({source:`demo-storefront`,slug:l}):void 0`
- Unguarded form absent: no `onUseTemplate:l?` or `onUseTemplate:l ?`.
- Live verdict: **PASS**.

In the minified bundle, `p` corresponds to `publicHost` and `l` to the active slug. Therefore a public tenant host receives `undefined` for `onUseTemplate`; the demo-storefront template handoff is available only on platform/preview hosts. The source expression remains exactly:

```tsx
onUseTemplate={
  !publicStorefront && activeSlug
    ? () => startTemplateHandoff({ source: 'demo-storefront', slug: activeSlug })
    : undefined
}
```

The bundle still contains the `demo-storefront` literal for platform handoff and demo seed flows. That is expected; the live check proves the public-storefront path is guarded, not that the literal is globally absent.

## Regression, SEO and visual QA after deployment

### Regression scripts

Final run: 2026-11-29T12:59:35+05:30.

- Script count: 36
- `PASS_COUNT=36`
- `FAIL_COUNT=0`
- Exit: 0

Two earlier local attempts failed only because the deployment package intentionally excluded the `reports/` directory and two source tests read `reports/vijay-visuals-36-template-pricing-schedule.md`. The fixture was restored into the temporary verification copy, and the final full suite was clean. No deployed asset or source file was changed by that fixture restoration.

### SEO

- `PASS=20`
- `FAIL=0`
- `TOTAL=20`

### Visual QA

- Templates: 36
- Widths per template: 5
- Entries: 180
- `PASS=180`
- `FAIL=0`

## Controlled two-storefront isolation

The controlled live isolation check remained **BLOCKED** and was not executed with new fixtures.

- `tenant_count=1`
- `distinct_public_slugs=1`
- Live published-storefront data is externally controlled.

The alias verifier did confirm that the existing tenant directory has no `razorpayOnlineReady` alias. No tenant, storefront or database fixture was created for this verification.

## Preservation and change control

- The audited worktree remained at HEAD `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`.
- All 230 baseline changed paths were still present: `MISSING=0`.
- The worktree had 272 changed/untracked paths at the deployment-time check, comprising the 230 preserved baseline paths plus 42 existing additional paths.
- No commit, push, merge, reset, clean, stash or discard occurred.
- The only new file added in the primary workspace by this verification is this report.

## Remaining external launch gates

This report clears only the approved Preview white-label deployment objective. It does not clear external launch readiness. The previously recorded blockers still apply, including unresolved Production D1 migrations/schema gates, committed Production-to-Preview migration config, backup/restore drill, Cashfree Live activation/webhooks/settlement gates, live auth gates, DNS/production cutover gates, and the open items in `reports/final-launch-blockers-checklist.md`.

## Evidence locations

- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-deploy-verify-20261129\deploy-preview-retry.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-deploy-verify-20261129\deployment-list-after.txt`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-deploy-verify-20261129\alias-verification-after-wl-fix.json`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-deploy-verify-20261129\check-live-white-label-bundle.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-deploy-verify-20261129\check-live-wl-resid-01-guard.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\regression-after-preview-deploy-verified\summary.txt`
- `C:\Users\vijay\AppData\Local\Temp\opencode\customer-fix-run\regression-after-preview-deploy-verified\test_seo-regressions.log`
- `C:\Users\vijay\AppData\Local\Temp\opencode\preview-deploy-verify-20261129\reports\template-visual-qa-results.json`
- `reports/preview-fix-verification-readiness.md`
- `reports/final-external-launch-readiness-audit.md`
- `reports/final-launch-blockers-checklist.md`
