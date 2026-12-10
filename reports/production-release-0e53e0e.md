# VIJAY VISUALS — Production Release Report

Date: 2026-12-10
Branch: `release/vijay-visuals-37-template-20261205`
Approved commit: `0e53e0e40dcbd3f60f02bc4d46d61f50aa137dcb`
Previous production deployment (rollback reference): `e3414a4a-68c6-4dc3-a319-cd73dc1f32a5` (commit `d96b5ac`, github:push)

## Deployment

| Item | Value |
| --- | --- |
| Production deployment ID | `1de05889-5c72-4f50-8758-8aae90ae5737` |
| Deployment URL | https://1de05889.vijay-visuals-site.pages.dev |
| Production URL | https://vijay-visuals-site.pages.dev |
| Environment | **production** |
| Branch attached | `release/vijay-visuals-37-template-20261205` (project's configured production branch) |
| Deployed commit metadata | `0e53e0e40dcbd3f60f02bc4d46d61f50aa137dcb` |
| Method | Direct upload (`wrangler pages deploy`) of a clean `git archive` build of `0e53e0e` |
| Git push | **Not pushed.** Deployment did not require a push; pushing would trigger a second Cloudflare git build. Commits remain local on the release branch. |
| Build | `npm run build` exit 0 from the exact commit export (225 precache entries) |
| Dirty/untracked files | Preserved; none were included in the deployed bundle |

### Build vs approved commit

- Deployed JS `index-DJn1bc-v.js` is **byte-identical** to the build of commit `0e53e0e` (verified by direct byte comparison against the clean-export build).
- CSS `index-DsYLeRfn.css` (194,351 B) is a strict **subset** of the Preview build CSS. The Preview worktree produced 14 extra unused utility selectors (`float-left`, `m-1..5`, `mx-5`, `my-3/5`, `mr-5`, `ml-5`, `pr-5`, `resize`, `overline`) because Tailwind scanned untracked test files. No selector used by committed source is missing, so rendering is identical.
- Asset content-hash filenames differ between build directories even when bytes are identical (Vite hashes include build path context). This is build metadata only.
- Baked browser Supabase value: `nflqxcrgwxoqvqbveisq` (Preview project) — **same value as the previously deployed production bundle**. See blocker B1.

## Live verification (https://vijay-visuals-site.pages.dev)

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Deployment completed | **PASS** | Environment `production`, status success, commit `0e53e0e` |
| 2 | Homepage HTTP 200 | **PASS** | 200, content match, no console errors, no 4xx/5xx |
| 3 | `/templates` loads | **PASS** | 49/49 cards (13 free + 36 premium), no overflow at 360/390/768/1280 |
| 4 | `/marketplace` loads | **PASS** | 200, content match, no console errors, no 4xx/5xx |
| 5 | Anonymous browsing has no unexpected 401/404 | **PASS** | 401 `template-purchases` gone on `/templates` and `/marketplace`; sales-page 404 gone |
| 6 | Premium cards + detail/purchase modal | **PASS** | modal opens, slug `photography-studio`, 3 sample cards, purchase terms, 0 overflow at 360 and 1280 |
| 7 | Sales pages load | **PASS (premium) / FAIL (free)** | premium sales pages 200 with GST 0% and buy CTA; free `/template-sales/tpl-*` shows "Template Not Found" — see blocker B2 |
| 8 | No new console errors / critical HTTP failures | **PASS (with expected block)** | only `/api/razorpay/config` 403 live-lock; no 4xx/5xx elsewhere |
| 9 | Health endpoint | **PASS** | 200, `status:online`, `hasDatabase:true`, `databaseReachable:true` |
| 10 | Production DB and secrets unchanged | **PASS** | project config SHA-256 identical before/after (`5fe210fd…`), 10 env vars unchanged (values hash `83c96663…`), D1 `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c` unchanged |

Live verifier total: **89/92** — the 3 "failures" are all the intentional `403` from `/api/razorpay/config` (live-locked), identical before and after deployment.

### Catalogue and payment state

- `/api/platform/pricing/templates`: 200, 13 active free templates.
- `/api/platform/pricing/packages`: 200, 36 premium template packages (48 total packages incl. plans).
- `/api/razorpay/config`: 403, `mode:"live_locked"`, `keyIdPrefix:"rzp_live_"`, `available:false`, `productionBlocked:true` (unchanged).
- `/api/payments/readiness`: 200, `refundPolicyApproved:false`, `testReady:false`, `liveReady:false`, `readyForLivePayments:false` (unchanged).
- `/api/auth/config`: 200, reported Supabase host `glfeuwzaaazeqcbcsckm.supabase.co` (production project).

## Safety confirmations

- No Production D1 or Supabase writes were issued; no migrations were run.
- No database reset, schema change, or customer/payment record change.
- No environment variables or secrets were added, removed, or modified (config hash identical).
- No DNS, domain, SSL, or hosting-provider changes.
- No Razorpay Live activation; no real payment or refund attempted.
- No fake OTP, session, payment verification, or entitlement created.
- Deployed from a config-free upload root, so no `wrangler.toml` bindings could be applied.

## Remaining blockers (pre-existing, not introduced by this deployment)

- **B1 — Production browser auth targets the Preview Supabase project.**
  The production bundle bakes `https://nflqxcrgwxoqvqbveisq.supabase.co`; `shouldUseRuntimeSupabaseConfig('vijay-visuals-site.pages.dev')` is `false`, so the runtime `/api/auth/config` value (`glfeuwzaaazeqcbcsckm`) is ignored. Verified identity before/after deployment, so this is a pre-existing release-branch defect that needs a separate approved fix (build-time production Supabase values or host-aware runtime config). Customer impact: registration/sign-in on Production would operate against the Preview auth project.
- **B2 — Free-template sales pages are not found.**
  The 13 free catalogue entries use `tpl-*` IDs and route to `/template-sales/tpl-*`, but `TemplateSalesPage` resolves only `TEMPLATES_DATA` slugs. Live result: "Template Not Found" with fallback homepage. Reproduced identically on Preview deployment `92150805`, so it is not a deployment regression.
- **B3 — Payments remain non-operational.**
  Production holds `rzp_live_` keys but the app fail-closes (`live_locked`, `readyForLivePayments:false`), and Test Mode credentials/verification variables are not configured in the Production environment. No real or test payment can complete.
- **B4 — OTP/email/SMS, domain/SSL/hosting, Play publishing** remain external-credential blockers.

No live check was reported as passing without direct evidence.
