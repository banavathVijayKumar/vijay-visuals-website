# VIJAY VISUALS — PREVIEW DEPLOYMENT VERIFICATION

**Prepared:** 2026-11-29  
**Scope:** Preview only. Production, Production D1, secrets, DNS, payment configuration and Cashfree Live were not touched.  
**Final verdict:** **PASS — PREVIEW DEPLOYMENT VERIFIED SUCCESSFUL.**

---

## 1. Deployment identity

| Item | Verified value |
|---|---|
| Exact requested URL | `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/` |
| Cloudflare Pages project | `vijay-visuals-site` |
| Deployment environment | **Preview** |
| Cloudflare branch | `preview/vijay-visuals-p0-safe-2026-11-26` |
| Deployment alias | `preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev` |
| New deployment ID | `71fb8dd1-2119-4511-b430-2d575a14cfa2` |
| New deployment URL | `https://71fb8dd1.vijay-visuals-site.pages.dev` |
| Attached source commit | `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` (`717f7e9`) |
| Wrangler-reported source | `717f7e9` |
| Build assets | `/assets/index-CTJvfzOZ.js`, `/assets/index-CN_zWp8j.css` |
| Previous alias assets | `/assets/index-FZm5UNZE.js`, `/assets/index-CLxmyS47.css` |
| Alias/deployment ETag | `W/"9a6b291c973c2c1d3c6bf1a97541d3cd"` on both URLs |

Wrangler output explicitly confirmed:

```text
✨ Deployment complete! Take a peek over at https://71fb8dd1.vijay-visuals-site.pages.dev
✨ Deployment alias URL: https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev
```

The exact target URL now serves the new deployment. This is not inferred from a build log alone: the alias and deployment return the same new asset hashes and identical ETags.

---

## 2. Alias-to-branch identification

The alias was identified from repository evidence and Cloudflare deployment history, not guessed:

- Repository reports consistently map `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/` to branch `preview/vijay-visuals-p0-safe-2026-11-26`.
- The previous full Preview deployment `c354a0a5-bb61-47f5-862f-0f6f42557915` was listed by Wrangler on that same branch with source `717f7e9`, and served the same assets as the alias.
- Deploying to that exact branch produced the exact requested alias URL in Wrangler output.

No Production branch (`master`) or `main` branch was used.

---

## 3. Preservation confirmation

| Location | Before | After | Result |
|---|---:|---:|---|
| Original workspace | HEAD `717f7e9`, branch `preview/vijay-visuals-p0-safe-2026-11-26`, 35 pre-existing dirty entries | Same HEAD/branch; all 35 pre-existing entries intact; two new reports only | **PASS** |
| Integration worktree | HEAD `717f7e9`, branch `integration/latest-preview-owner-20261129`, 28 tracked modified + 202 untracked = 230 paths | Same HEAD/branch; 28 tracked modified + 202 untracked = 230 paths | **PASS** |
| Visual evidence | 184 files, hash-backed | All 184 restored byte-identically after QA | **PASS** |

No reset, delete, overwrite, discard, stash, merge, commit, push or force-push was performed. The QA harness was run with a backup, then the original 184 screenshots and QA JSON were restored; final evidence mismatch count was `0`.

---

## 4. Pre-deploy gates

| Gate | Result |
|---|---|
| `git diff --check` | **PASS** — exit `0` |
| `npm run lint` | **PASS** — exit `0` |
| `npm run build` | **PASS** — exit `0` |
| Non-browser regression scripts | **PASS — 36/36 scripts, `failed=0`** |
| Deployed-alias visual QA | **PASS — 36/36 templates × 5 widths, 180 PASS lines, 0 FAIL lines** |
| Visual QA widths | `360`, `375`, `390`, `768`, `1280` px |

Representative regression results:

```text
test:owner-role-and-dashboard          PASS — 16 platform Owner checks
test:business-owner-dashboard          109 PASSED, 0 FAILED
test:supabase-role-lockdown            47 passed, 0 failed
test:admin-domains                     24 Super Admin domain contract tests passed
test:template-pricing                  27 passed, 0 failed
test:customer-experience               27 passed, 0 failed
test:email-verification                25 passed, 0 failed
test:gmail-oauth                       10 passed, 0 failed
test:cashfree-safety                   13 passed, 0 failed
test:cashfree-security                 36 PASSED, 0 FAILED
test:sandbox-payment                   34 PASSED, 0 FAILED
test:delivery-automation               10 checks passed
test:template-visuals                  961 passed, 0 failed
test:image-provenance                  961 passed, 0 failed
```

A local-server visual-QA attempt before deployment failed at `grocery-store` because the local Node server had no PostgreSQL connection (`ECONNREFUSED`). No source fix was needed. The authoritative QA was then run directly against the deployed Preview alias and passed 36/36.

---

## 5. Source content verified in commit `717f7e9` / deployed build

| Feature | Evidence |
|---|---|
| Template catalogue | `36` templates in `src/lib/templatesData.ts`; deployed marketplace rendered 36 `<article>` cards. |
| Categories | `16` broad categories; deployed UI rendered `All (36)` plus 16 category filter buttons. |
| Legacy visual themes | Exactly 4: `obsidian-luxury`, `slate-precision`, `culinary-warm`, `botanical-modern`. |
| Platform Owner pin | UUID `33d01166-324a-42ea-9744-077e26fe48d5`, email `vk66278@gmail.com`; no email-only escalation. |
| Super Admin separation | Kalyani Super Admin remains separate from Owner; Preview UUID `e97381a6-a2e2-45ef-9e55-0ac56f9d35f9` was not used. |
| Pricing | 7 plans including `free-start`; all 7 include `gstPercent`. |
| Policy routes | `/privacy`, `/terms`, `/refund`, `/cancellation`, `/shipping` are served; refund policy remains draft/unapproved. |
| Checkout safety | Checkout remains intentionally blocked; no Live payment was attempted. |
| Builder | `/builder` and `/demo-builder` served by the deployed build. |
| Owner dashboard | Route shell and API guard served; authenticated dashboard data requires a real Owner session and was not tested here. |

---

## 6. Live URL verification

### 6.1 Pages and routes on the exact target URL

| Route | Status | Observation |
|---|---:|---|
| `/` | 200 | Correct title `Vijay Visuals — Made in India. Built for the World`, 0 broken images. |
| `/marketplace` | 200 | 36 template cards, 16 broad category filters, 0 broken images, no console errors. |
| `/builder` | 200 | 58 inputs, 92 buttons, builder heading present. |
| `/demo-builder` | 200 | Demo builder heading and form controls present. |
| `/dashboards/platform-owner` | 200 | Owner verification shell; anonymous access does not expose data. |
| `/dashboards/admin` | 200 | Canonical Super Admin/Customer/Delivery role workspace sign-in gate. |
| `/dashboards/super-admin` | 200 | Sign-in gate; no anonymous Super Admin data. |
| `/ai` | 200 | AI Automation Center shell. |
| `/privacy` | 200 | Privacy Policy rendered. |
| `/terms` | 200 | Terms rendered. |
| `/refund` | 200 | Draft refund/cancellation policy rendered with “not binding” notice. |
| `/cancellation` | 200 | Same draft policy rendered. |
| `/shipping` | 200 | Shipping policy rendered. |
| `/checkout` | 404 | Intentionally blocked; no Live checkout enabled. |
| `/packages`, `/pricing` | 404 | Not standalone routes in this build. |

Browser console errors on the sampled route pass: **0**.

Note: bare `/admin` is not an app route in this build and shows an in-app 404 shell. The canonical Super Admin workspace is `/dashboards/admin`; this is a route-naming fact, not a deployment failure.

### 6.2 APIs on the exact target URL

| Endpoint | Status | Finding |
|---|---:|---|
| `/api/health` | 200 | `cashfreeMode:"sandbox"`, `hasResend:true`, `hasGmailOAuth:true`, `databaseReachable:true`. |
| `/api/auth/config` | 200 | `hasServerAdminCredential:true`. |
| `/api/payments/config` | 200 | Sandbox mode; webhook configured for the Preview host; seller split still pending. |
| `/api/plans` | 200 | 7 plans, all with `gstPercent`, including `free-start`. |
| `/api/me` | 401 | Correct anonymous authentication guard. |
| `/api/platform-owner/dashboard` | 401 | Correct anonymous Owner guard. |
| `/api/platform-owner/template-pricing` | 401 | Correct anonymous guard; UI remains unmounted until `subscription_plans` is approved. |
| `/api/admin/domains` | 401 | Correct anonymous Super Admin guard. |

---

## 7. Production untouched confirmation

| Item | Before deploy | After deploy |
|---|---|---|
| Production deployment ID | `951fe1cb-3be9-44a9-88ce-2f90bf611734` | Same |
| Production branch | `master` | Same |
| Production source | `5d63392` | Same |
| Production assets | `index-Cuh8-YzX.js` / `index-DIcsMA9y.css` | Same |
| Production owner dashboard API | 404 | Same |
| Production plans | 6, no `gstPercent` | Same |
| Production health | Cashfree mode `production`, no Resend, no Gmail OAuth | Same |

No Production deployment, D1 migration, SQL write, secret change, DNS change, domain change, Cashfree Live activation, webhook change, refund, payout or payment was performed.

---

## 8. Blockers that required stopping were not present

No source/secret/database blocker prevented this Preview deployment. The two items encountered were handled without changing source work:

1. Local visual QA needed a local PostgreSQL server; the authoritative deployed-alias run passed instead.
2. `subscription_plans` is still unapproved/absent; the pricing UI remains intentionally unmounted and its API guard is correct.

Cashfree Live, refund policy approval, real OTP delivery, DNS/TLS, authenticated live role matrices and Production launch remain separate approvals. This report does **not** grant Production launch readiness.

---

## 9. Final PASS/FAIL

| Check | Result |
|---|---|
| Preview-only deployment | **PASS** |
| Exact target URL points to new deployment | **PASS** |
| Deployment ID / commit identity | **PASS** |
| 230 inventoried paths preserved | **PASS** |
| 35 pre-existing dirty entries preserved | **PASS** |
| Full diff / lint / build | **PASS** |
| Regression tests | **PASS** — 36/36 scripts |
| Deployed visual QA | **PASS** — 36/36 templates × 5 widths |
| Templates, homepage, dashboards, critical routes | **PASS** |
| Production untouched | **PASS** |
| Production launch readiness | **NOT IN SCOPE — still BLOCKED** |

**FINAL: PASS — the latest audited Future Version is successfully deployed to `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/` from deployment `71fb8dd1-2119-4511-b430-2d575a14cfa2`, branch `preview/vijay-visuals-p0-safe-2026-11-26`, source `717f7e9`.**
