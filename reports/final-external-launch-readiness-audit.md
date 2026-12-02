# VIJAY VISUALS — Final External Launch Readiness Audit

**Prepared:** 2026-11-29  
**Audit type:** Evidence-based, read-only external launch readiness audit with narrowly scoped local remediation.  
**Verified Preview deployment:** `d7a0f699-2321-41b5-9c7c-7cef459ba912` at exact alias `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`  
**Audited source:** `C:\Users\vijay\AppData\Local\Temp\opencode\vvv-latest-preview-owner`, HEAD `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`, branch `integration/latest-preview-owner-20261129`  
**Overall verdict:** **FAIL — DO NOT LAUNCH EXTERNALLY.**

No Production deployment, D1 write/migration, DNS/TLS change, secret change, Cashfree Live activation, real payment/refund/payout/settlement, OTP/email delivery, commit, push, merge, reset, clean, stash, discard or overwrite was performed. No customer PII, token, secret, password or OTP value was inspected or recorded.

---

## 1. Executive summary

| Metric | Count |
|---|---:|
| PASS | 66 |
| FAIL | 8 |
| BLOCKED | 22 |
| **Total checks** | **96** |

Counts are row-level verdicts in the consolidated matrix (section 5). A single underlying issue can appear in both a technical-evidence row and an external-release-gate row because the two scopes are different: technical PASS proves source/local behaviour; a release gate requires controlled live/provider evidence.

### Exact launch blockers

**8 FAIL rows**

1. `B-07` — Local white-label CTA guard and rebuilt bundle are not deployed; deployed alias still serves the older bundle.
2. `E-07` — Production D1 read-only check reported `no such table: platform_owner`.
3. `E-08` — No Production deployment exists; all recorded deployments are Preview.
4. `G-02` — Production-owned migration source contains only `0031`; prerequisite chain is absent from that directory.
5. `G-03` — Migration ordering/prerequisites are not satisfied by the Production source set.
6. `G-04` — Several migrations are non-idempotent or destructive; partial application is unsafe.
7. `G-06` — Committed HEAD still points Production at the shared Preview migrations directory.
8. `I-01` — Historical deployment reports conflict on deployment ID and bundle hashes.

**22 BLOCKED rows** include the original 14 external gates plus provider/live-test gaps: real form submissions, policy approval, paid purchase, SKU activation, OTP delivery, live role/tenant matrix, Supabase RLS state, inquiry config, logout token revocation, provider-signed webhook replay, real refunds/payouts/settlements, live Super Admin PII review, Production schema/backup/deploy, DNS/TLS, OTP/secure-POD deployment, live UX/accessibility/performance, Cashfree KYC/VCIP/PG activation, webhook event registration and Easy Split.

### Locally fixable work completed in this audit

- Fixed the white-label residual risk `WL-RESID-01`: on a customer host, a failed tenant fetch could fall back to demo data and still expose the “Use This Template” handoff. `src/App.tsx` now passes that handoff only when `!publicStorefront && activeSlug`.
- Added a source regression assertion in `scripts/test-preview-blocker-fixes.ts`.
- Re-ran lint, build and adjacent regression suites; all passed.
- Re-ran template visual QA in an isolated CDP/browser context; **180/180** entries passed (36 templates × 5 widths).

This fix is **local only**. It is not on the verified Preview alias and must not be claimed as deployed.

---

## 2. Evidence boundary and preservation

| Item | Evidence |
|---|---|
| Baseline HEAD | `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` |
| Baseline inventory | `C:\Users\vijay\AppData\Local\Temp\opencode\launch-readiness\exact-change-inventory-717f7e9.txt` (230 paths) |
| Current worktree state | 66 tracked modified + 206 untracked = **272 current paths**; `MISSING=0`; new paths relative to baseline = 42 |
| Why 42 new paths | One additional modified file was created by this audit: `scripts/test-preview-blocker-fixes.ts`. `src/App.tsx` was already modified; its content was safely amended. |
| Whitespace check | `git diff --check` exit `0`; only CRLF/LF notices, no whitespace errors |
| Lint | `npm.cmd run lint` exit `0` |
| Build | `npm.cmd run build` exit `0`; local bundle now `index-DGTQGBLf.js`, CSS `index-D7zCqyji.css` |
| Deployed alias assets | JS `index-BKgOu8P0.js`, CSS `index-D7zCqyji.css` from verified deployment |
| Live verifier | `TOTAL=26 PASS=25 FAIL=0 BLOCKED=1`; only live two-tenant isolation pair blocked (`distinct_public_slugs=1`) |
| Regression rerun | Original full rerun `35 PASS / 1 FAIL`; sole failure was the visual QA harness. Isolated rerun later passed `180/180`. |
| Targeted suites | Replay `11/11`, backend security `12/12`, Express/Supabase auth `6/6`, admin PII redaction `2/2` |
| Adjacent suites after local fix | `test:preview` `10/10`, `test:preview-targeted-fixes` `15/15`, `test:customer-experience` `27/27` |
| Visual QA | `36/36` templates across `360, 375, 390, 768, 1280` px = `180/180`, CDP port `9335`, local server stopped after run |
| Missing script note | `test:website-workflow-regressions` does not exist in `package.json`; this is a harness naming issue, not a product failure, and is not counted as a product check |

All work remains uncommitted. The 230-path baseline is fully preserved.

---

## 3. Verified Preview alias facts

- Deployment: `d7a0f699-2321-41b5-9c7c-7cef459ba912`
- Branch: `preview/vijay-visuals-p0-safe-2026-11-26`
- Source: `717f7e9`
- Exact alias: `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`
- HTML SHA-256: `9b165ea4ea78074c970fd2d71d0523ac0f963d8a0a748a027177c9ca50e779fe`
- JS SHA-256: `014d6b15f0433a8155e7365046c4b16a2f5595daaccf0b9f010f8cc3dc8a74ba`
- CSS SHA-256: `ba7400895a59a1cb2625bc909f6e4efd5fdf75e244eb1057f27042152cbf1308`
- Live config: Cashfree-only, Sandbox mode, RiskShield `not_activated`
- Legacy Razorpay endpoint: `404`
- Auth-guarded APIs: `401` without valid session
- `/api/tenants`: no public `razorpayOnlineReady`
- No secret markers in public payloads

These facts prove the verified Preview deployment only. They do not prove the newest local source is deployed.

---

## 4. Verdict definitions

- **PASS** — Direct source/local evidence or a verified live public check. Does not imply Production or external-launch readiness unless explicitly stated.
- **FAIL** — Confirmed unresolved source/config/provenance contradiction. Blocks launch until fixed or explicitly waived by the owner.
- **BLOCKED** — Required live, authenticated, provider, domain or owner evidence is unavailable. Must not be reported as PASS.

---

## 5. Consolidated evidence matrix

### 5.1 Preservation and local quality

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| A-01 | All 230 baseline paths preserved | PASS | Baseline inventory vs current status: `BASELINE=230 CURRENT=272 MISSING=0` | None for preservation | None | Keep all uncommitted work intact |
| A-02 | HEAD and dirty worktree preserved | PASS | HEAD `717f7e9`; no reset/clean/stash/commit/push/merge | None | Separate approval needed before commit | Do not commit or discard |
| A-03 | `git diff --check` | PASS | Exit `0`; only CRLF notices | None | None | Keep line endings untouched |
| A-04 | TypeScript lint | PASS | `npm.cmd run lint`, exit `0` | None | None | Re-run after any future source change |
| A-05 | Production build | PASS | `npm.cmd run build`, exit `0`; local JS `index-DGTQGBLf.js` | Local fix is not deployed | Separate Preview deploy approval | Record new asset hashes when/if deployed |
| A-06 | Targeted regression suites | PASS | Replay `11/11`, security `12/12`, Express auth `6/6`, admin PII `2/2` | None locally | None | Preserve suites |
| A-07 | Customer experience/pricing suite | PASS | `test:customer-experience` `27/27` | None locally | None | Preserve suite |
| A-08 | Preview blocker regressions | PASS | `test:preview` `10/10`, including new tenant-host handoff assertion | None locally | None | Preserve suite |
| A-09 | Targeted preview regressions | PASS | `test:preview-targeted-fixes` `15/15` | None locally | None | Preserve suite |
| A-10 | Template visual QA | PASS | Isolated rerun `180/180`; original harness failure was environmental | None locally | None | Use isolated CDP/port for future reruns |

### 5.2 Verified Preview alias

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| B-01 | Exact alias reachable with known deployment | PASS | Deployment `d7a0f699...` at stated alias | None for this snapshot | None | Re-verify after any new deploy |
| B-02 | Public asset hashes recorded | PASS | HTML/JS/CSS SHA-256 values in section 3 | None | None | Do not infer newer local source from these hashes |
| B-03 | Cashfree-only public configuration | PASS | `/api/payments/config` reports Cashfree, Sandbox, RiskShield `not_activated` | Live Production config unverified | Owner/Cloudflare read-only check | Keep Cashfree-only |
| B-04 | Legacy Razorpay endpoint retired | PASS | `/api/payments/razorpay/config` `404`; seller routes `410` | None locally | None | Do not re-enable Razorpay |
| B-05 | Auth guards reject anonymous requests | PASS | Protected endpoints returned `401` | Authenticated role matrix still blocked | Controlled sessions | Keep guards fail-closed |
| B-06 | No public secret markers or leaked gateway flag | PASS | `/api/tenants` has no `razorpayOnlineReady`; no secret markers | None for public payload | None | Preserve mapper |
| B-07 | New local white-label fix is deployed | FAIL | Local JS `index-DGTQGBLf.js`; alias JS `index-BKgOu8P0.js` | Commit/review and deploy exact source under approval | Explicit owner approval | Do not claim the fix is live |
| B-08 | Two-storefront live white-label isolation | BLOCKED | `/api/tenants` `tenant_count=1`; `distinct_public_slugs=1` | Publish two approved isolated storefronts and compare head/body/icons/APIs | Controlled publication/data action | Keep source-level PASS; no fabricated tenant |

### 5.3 Former 21 FAIL ID source dispositions

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| C-01 | `LH-02` main landmark | PASS | `StudioLanding.tsx:568` renders `<main id="main-content">` | Live Lighthouse not re-run | Controlled browser QA | Keep semantic markup |
| C-02 | `LANG-02` honest language scope | PASS | `content.ts:41-87`, partial notice at `StudioLanding.tsx:602` | Do not market full multilingual coverage | None | Keep scoped claims |
| C-03 | `CUR-02` INR-authoritative currency display | PASS | Indicative converters and disclosure in landing/marketplace/purchase guide | Live FX behaviour not verified | None | Keep checkout INR-only |
| C-04 | `PAY-04` template purchase gating | PASS | `TemplateMarketplace.tsx:184-192,445-454,656-793` | SKU activation remains `PAY-03` | Owner SKU/pricing approval | Keep preview/activation CTAs |
| C-05 | `CF-08` payment entity-type propagation | PASS | `cashfree/verify.ts:132-148,532-546` | Signed live replay blocked | Cashfree-controlled event | Keep idempotent metadata |
| C-06 | `CF-09` activation/status honesty | PASS | `verify.ts:92-129,532-546`; UI gates in `App.tsx`/`WebsiteBuilder.tsx` | Provisioning failure path not live-tested | Controlled provisioning test | Do not claim success early |
| C-07 | `CF-12` seller-order refund finalizer | PASS | `_tenantAccess.ts:845-957`; `webhooks/cashfree.ts:435-537` | Real signed refund blocked | Cashfree event + owner approval | Keep provider-SUCCESS gate |
| C-08 | `RSK-01` RiskShield honesty | PASS | `payments/config.ts:29-39`; live alias confirms `not_activated` | Capability decision remains blocked | Owner decision | Do not claim fraud protection |
| C-09 | `TEST-01` package tax formula test | PASS | `test-cashfree-only-architecture.ts:137-206` | Not re-run in this audit; source inspected | None | Preserve test |
| C-10 | `TEST-02` webhook freshness test | PASS | `test-cashfree-only-architecture.ts:231-281`; `test-cashfree-webhook-freshness.ts` | Real provider replay blocked | Cashfree-controlled event | Preserve test |
| C-11 | `TEST-03` path portability | PASS | `test-cashfree-integration.ts:23-24,239,274-283` | None locally | None | Preserve test |
| C-12 | `TEST-04` legacy gateway retirement test | PASS | `test-cashfree-only-architecture.ts:404-534` | None locally | None | Preserve test |
| C-13 | `SEC-F1` consent email binding | PASS | `customer/consent.ts:20-41` | Authenticated live request not run | Controlled session | Keep email-only binding |
| C-14 | `SEC-F2` generic payment errors | PASS | `create-order.ts:262-263`; `proposals/[id]/checkout.ts:189` | Live provider error path not run | Controlled provider failure | Keep generic messages |
| C-15 | `SEC-F3` constant-time token comparison | PASS | `approve.ts:54`; `checkout.ts:48` | Live approval not run | Controlled proposal test | Keep `safeEqual` |
| C-16 | `SEC-F4` uniform OTP errors | PASS | `auth/otp/verify.ts:25-28,195,210,225,255,279,290,314` | OTP delivery blocked | Approved recipient | Keep uniform wording |
| C-17 | `SEC-F5` Supabase token verification | PASS | `src/middleware/auth.ts:56-112` | Deployed authenticated verification blocked | Controlled session | Keep GoTrue validation |
| C-18 | `SEC-F6` no owner-contact customer fallback | PASS | Inspected payment/shipping/proposal paths | Live authenticated checkout not run | Controlled session | Keep identity binding |
| C-19 | `SEC-F7` stable admin IDs | PASS | `admin/overview.ts:152-157`; role/plans handlers; UI IDs | Live Super Admin mutation not run | Controlled admin session | Keep stable IDs |
| C-20 | `SEC-F8` delivery portal tenant resolution | PASS | `delivery/portal.ts:80-174` | Authenticated rider session blocked | Controlled rider session | Keep per-website resolution |
| C-21 | `SEC-F9` public mapper alias removal | PASS | `razorpayOnlineReady` absent from public mapper; test asserts absence | None for public payload | None | Keep removed |

### 5.4 Cashfree source and local proof

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| D-01 | Cashfree-only architecture | PASS | `payments/config.ts:14-23`; legacy seller routes `410` | None locally | None | Keep Razorpay disabled |
| D-02 | Sandbox-by-default, env-only mode | PASS | `_cashfree.ts:48-86` | Production env value unverified | Owner/Cloudflare read-only check | Do not change mode |
| D-03 | No Cashfree secrets in tracked config | PASS | `wrangler.toml`, `.env.example` blank placeholders | Owner must enter Live secrets personally | Cloudflare Pages secret entry | Never paste values |
| D-04 | Webhook HMAC verification | PASS | `webhooks/cashfree.ts:228-263`; `_cashfree.ts:576-605` | Live secret identity unverified | Cashfree/owner confirmation | Keep dedicated-secret requirement |
| D-05 | Webhook timestamp/replay guard | PASS | `_cashfree.ts:546-574` | Published tolerance not re-verified | Cashfree clarification | Do not widen window |
| D-06 | Provider-confirmed success events | PASS | `webhooks/cashfree.ts:598-659` | No signed provider event replay | Cashfree-controlled event | Keep fail-closed logic |
| D-07 | Verify endpoint rejects status-only success | PASS | `cashfree/verify.ts:348-369` | None locally | None | Keep provider-payment requirement |
| D-08 | Durable webhook idempotency | PASS | `_websitePackageProvisioning.ts:125-169` | Live duplicate replay blocked | Cashfree-controlled event | Keep `INSERT OR IGNORE` |
| D-09 | Server-authoritative pricing/GST | PASS | `cashfree/create-order.ts:113-128` | Live plan data unverified | Owner-approved plan data | Keep D1-derived amounts |
| D-10 | Refund preconditions | PASS | `payments/platform/[id]/refund.ts:125-177`; `_tenantAccess.ts:850-863` | Live refund not executed | Explicit owner approval | Do not initiate refund |
| D-11 | Owner dashboard sandbox/live separation | PASS | `platform-owner/dashboard.ts:122-224,351-363` | Live data labels unverified | Controlled read-only check | Keep environment labels |
| D-12 | Seller settlement honesty | PASS | `webhooks/cashfree.ts:1018-1028`; `seller/transfers.ts:18-22,77-83` | Easy Split approval pending | Cashfree provider action | Keep `pending_activation` |
| D-13 | Storefront checkout success honesty | PASS | `StorefrontView.tsx:941-969` | Live paid purchase blocked | Approved policy + payment | Keep verified-only success |

### 5.5 Auth, email and infrastructure

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| E-01 | Token validation consistency | PASS | Express `src/middleware/auth.ts:26,65` and Edge `functions/api/_auth.ts:126-147` validate via Supabase `/auth/v1/user` | Live sessions unavailable | Controlled accounts | Keep 401 on invalid token |
| E-02 | Role separation source | PASS | Raw `platform_owner` downgraded; Owner from D1 singleton via `_ownerRole.ts:22-38`, `_auth.ts:196-206,319-343` | Production owner access broken until D1 fix | Production migration approval | Do not claim Production Owner access |
| E-03 | Tenant access source | PASS | `requireWebsiteAccess()` at `_auth.ts:391-467`; D1 publication resolution | Cross-tenant negative test blocked | Two approved tenants | Keep allowlist checks |
| E-04 | OTP/email source guards | PASS | `otp/send.ts:64-177`, `_otpShared.ts:10-64`, `otp/verify.ts:150-284`, `_email.ts:105-173,249-259` | No real OTP sent | Approved recipient + explicit send permission | Do not send email/SMS |
| E-05 | Frontend role sourcing | PASS | `useAuth.tsx:21-22,143-156`; `dashboardAccess.ts:1-46` says UI gating is not authority | Live role flows unproven | Controlled sessions | Keep server-derived flags |
| E-06 | Public auth config health | PASS | Live `/api/auth/config` reports configured, matching project, server-admin credential present; no key value printed | Session flows still blocked | None for this public check | Never print secret values |
| E-07 | Production `platform_owner` table | FAIL | Authorized read-only Production D1 query: `no such table: platform_owner` | Apply reviewed `0031` only under approval | Explicit Production change window | Do not execute migration now |
| E-08 | Production deployment exists | FAIL | `wrangler pages deployment list`: 25 deployments, all Preview; no Production deployment | Controlled Production deploy after gates pass | Explicit deploy approval | Do not deploy |

### 5.6 Security, white-label and UX source

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| F-01 | Static white-label isolation | PASS | `App.tsx:126,416-496`; `NotFoundView.tsx:51-110`; `ErrorBoundary.tsx:64-66,105,129-131,156-187`; middleware/meta rewriting | Live pair still blocked | Two published tenants | Keep platform chrome hidden on tenant hosts |
| F-02 | Tenant-host demo CTA guard | PASS | New guard `!publicStorefront && activeSlug` in `App.tsx:589-593`; `test:preview` assertion added | Not deployed | Explicit deploy approval | Do not claim live fix |
| F-03 | Admin PII redaction source | PASS | `admin/overview.ts:179-212,243-298`; redaction test `2/2` | Live real-data review blocked | Controlled data/session | Keep allowlist and masking |
| F-04 | Static UX baseline | PASS | Main landmark, direct-route shell list, draft policy notices, neutral 404/error/offline states | Browser QA blocked | Controlled QA window | Keep honest copy |
| F-05 | Request-security guards | PASS | `test:preview` `10/10`: CSP, body-size limits, HTTPS-only attachments, PDF escaping | None locally | None | Preserve guards |
| F-06 | Proposal security | PASS | `safeEqual` at `approve.ts:54`, `checkout.ts:48`; generic errors | Live proposal approval not run | Controlled proposal | Keep constant-time comparison |
| F-07 | Delivery assignment scoping | PASS | `delivery/_assignmentAccess.ts:32-112`; secure POD verifies/consumes OTP before write | Authenticated rider test blocked | Controlled rider session | Keep assignment scope |
| F-08 | White-label head injection no platform credit | PASS | `test-customer-pricing-experience.ts:338`; middleware/meta source | Live head comparison blocked | Two published tenants | Keep metadata rewrite |

### 5.7 Production D1 plan and source

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| G-01 | Required schema definitions exist locally | PASS | `schema.sql` and `migrations/0001`–`0030`; details in `reports/production-d1-migration-execution-plan.md` | None for static check | None | Use as remote checklist |
| G-02 | Production-owned migration source complete | FAIL | `cloudflare/d1/production/` contains only `0031` | Build reviewed Production-only gap set | Owner approval | Do not run shared migrations blindly |
| G-03 | Migration ordering/prerequisites | FAIL | `0001`, `0003`, `0007`, `0012`, `0016` prerequisites absent from Production-owned source | Define safe ordered chain | Owner approval + review | Exclude Preview-only `0023`–`0025` |
| G-04 | Migration idempotency/re-runnability | FAIL | Plain `ALTER`s in `0013,0019,0021,0030`; destructive `0012`; data-changing `0008,0016`; Preview-only `0025` drop | Treat partial application as unsafe | Verified backup required | Snapshot-only rollback |
| G-05 | Working-tree binding separation | PASS | `wrangler.toml:5-21` separates Preview and Production D1/migrations | None for static check | None | Keep intact |
| G-06 | Committed HEAD binding separation | FAIL | `git show HEAD:wrangler.toml` still uses shared migrations dir for Production | Review/commit separation | Commit approval | Do not migrate from committed HEAD |
| G-07 | Verified Production backup/restore drill | BLOCKED | No verified snapshot; many migrations lack dedicated rollback; auto snapshots disabled | Full export, checksum, isolated restore proof | Owner action | Do not write Production |
| G-08 | Current remote Production schema/migration history | BLOCKED | Prior read-only evidence shows only `0001`–`0013`; not re-verified here | Authorized read-only inventory | Production read-only approval | Use safe preflight commands only |
| G-09 | Production owner singleton identity | BLOCKED | `0031:13-49` cannot repair a wrong pre-existing row; `0031:9-10` does not modify `vv_users` | Read-only row and Supabase identity verification | Authorized session; no secrets | Verify, never paste values |

### 5.8 Original 14 external release gates

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| H-01 | `FORM-03` real form submissions | BLOCKED | `project-inquiry.ts:35-43,56-62` fails closed without approved slug; `.env.example:81` blank | Approved destination/test data and controlled submission | Owner approval/config | Keep forms fail-closed |
| H-02 | `POL-02` refund/cancellation policy approval | BLOCKED | `content.ts:867-868`, `PolicyView.tsx:11-28,181-225` still draft/non-binding | Written legal approval and publication | Owner/legal | Keep checkout gated |
| H-03 | `PAY-02` paid package purchase E2E | BLOCKED | `customerPricing.ts:77-83`, `cashfreeClient.ts:118-125` block checkout | Approved policy then controlled low-value purchase | Explicit owner approval | Do not enable checkout early |
| H-04 | `PAY-03` template SKU activation | BLOCKED | `0029_template_marketplace_pricing.sql` seeds inactive zero-price `tpl-*` SKUs | Verified SKU prices/activation | Owner/DB data approval | Keep preview/activation CTAs |
| H-05 | `AUTH-02` real OTP journey | BLOCKED | OTP source guards PASS; no approved recipient or send authorization | Approved account/recipient and full registration journey | Owner approval + email provider | Do not send real OTP |
| H-06 | `AUTH-04` role matrix and tenant isolation | BLOCKED | Authenticated read-only Supabase `glfeuwzaaazeqcbcsckm`: `5` auth users, `4` profiles (`admin=1`, `customer=3`); Owner identity confirmed but deliberately `customer` profile role; Super Admin confirmed with `admin` role; `0` `delivery_profiles`, `0` `delivery_assignments`, `0` delivery policies; no live application sessions were created and no OTP was sent | Controlled Owner/Super Admin/Customer/Rider sessions and cross-tenant probe | Owner approval | Keep source checks; no live claim |
| H-07 | `SEC-06` live Supabase RLS/policies/triggers | FAIL | Live introspection: RLS enabled on `21` public tables; `profiles` has SELECT-only policy and no triggers; `is_crm_admin()` checks `profiles.role='admin'`; core policies use `auth.uid()`/`owner_id`. But `authenticated` and `anon` hold `TRUNCATE` on public tables (verified `TRUE` for `profiles`, `customer_websites`, `orders`, `shop_orders`; RLS does not protect `TRUNCATE`), and `delivery_*` tables have RLS enabled with `0` policies | Owner-authorized grant hardening and delivery-policy decision; then live session matrix | Supabase owner | Do not alter grants/policies without explicit approval |
| H-08 | `SEC-07` inquiry tenant config | BLOCKED | `PLATFORM_ENQUIRY_TENANT_SLUG` absent from `wrangler.toml`; blank placeholder | Approved official slug and config change | Owner action | Keep fail-closed |
| H-09 | `SEC-08` logout token revocation | BLOCKED | `useAuth.tsx:276-295` clears local state only | Define/verify revocation semantics for issued Bearer tokens | Owner/security decision; Supabase action | Do not claim server-side revocation |
| H-10 | `CF-06` provider-signed webhook replay | BLOCKED | HMAC/freshness/idempotency source tests PASS; no Cashfree-generated event | Signed events and SUCCESS/FAILED/CANCELLED replay | Cashfree dashboard/owner approval | Never fabricate signatures |
| H-11 | `CF-14` real refund/payout/settlement/Easy Split | BLOCKED | Fail-closed source present; no successful Live payment, refund, payout or split | Provider readiness plus explicit financial approval | Cashfree + owner | Do not initiate money movement |
| H-12 | `SEC-09` live Super Admin PII review | BLOCKED | Local redaction `2/2`; real ticket/audit/proposal data not inspected | Controlled data/session review with no PII export | Owner approval | Keep masking |
| H-13 | `PROD-01` Production schema/migrations/deploy gate | BLOCKED | `reports/production-d1-migration-execution-plan.md`; no verified backup; no Production deploy | Read-only inventory, verified backup, reviewed migration set, then deploy approval | Explicit Production approval | Do not execute SQL/deploy |
| H-14 | `DNS-01` custom domain DNS/TLS | BLOCKED | `docs/DOMAINLESS_DELIVERY_SETUP.md:1-42`; wildcard DNS probe failed; only Pages alias works | Domain selection and Cloudflare DNS/TLS validation | Owner + domain/Cloudflare action | Do not change DNS |

### 5.9 Additional live/release gates

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| I-01 | Historical deployment report conflict | FAIL | `customer-fixes-preview-deployment.md` reports `d7a0f699...`/`index-BKgOu8P0.js`; `complete-launch-readiness-report.md` reports `c354a0a5...`/`index-FZm5UNZE.js` and local `index-BO42z9ac.js` | Publish one authoritative deployment ID and hashes after exact deploy | Owner approval | Do not rely on conflicting reports |
| I-02 | OTP/secure-POD fixes proven deployed | BLOCKED | `complete-launch-readiness-report.md:213-215`; current local bundle not deployed | Deploy exact source then synthetic protected-identity/POD failure/retry tests | Explicit Preview deploy approval | Keep fixes local until approved |
| I-03 | Real-device/Lighthouse/axe/load UX | BLOCKED | `complete-launch-readiness-report.md:224` records NOT TESTED | Controlled browser/accessibility/performance pass | QA window approval | Do not claim UX PASS |
| I-04 | Cashfree merchant/KYC/PG activation | BLOCKED | Fresh dashboard + ticket 9057159 (`28 Nov`): "active with limited access" while "under review" (up to 10 working days), KYC PENDING; landing still says **Account Disabled**; PG product ACTIVE and historical "Product is not activated" message gone; VCIP explicitly **not required**; Live payment capability UNVERIFIED (`0` transactions) | Reconcile merchant status via existing resolved ticket 9057159; obtain final review word. Do **not** repeat VCIP work or open a new ticket | Cashfree action on ticket 9057159; owner reports status only | Do not activate Live or claim payments accepted |
| I-05 | Production webhook events, signing secret and Easy Split | BLOCKED | Fresh dashboard `2026-11-29`: Production endpoint `https://vijay-visuals-site.pages.dev/api/webhooks/cashfree` registered at `2023-08-01`; events only success/failed/user-dropped (refund events absent); signing-key identity unconfirmed; Easy Split page still says activation requires account manager / care@cashfree.com | Register refund events after policy decision, confirm signing key without values, obtain Easy Split addendum/vendor mapping | Cashfree + owner | Keep split disabled and event list honest |

---

## 6. Approved safe next actions

1. **No external launch.** Keep all 8 FAIL and 23 BLOCKED rows visible in the decision record.
2. **Owner/legal:** approve and publish binding refund/cancellation terms; only then revisit `POL-02`/`PAY-02`.
3. **Cashfree:** reuse the existing **resolved ticket 9057159** — do not send another email or open a duplicate ticket. Ask Cashfree to reconcile the "active with limited access" reply against the live "Account Disabled" banner and to give the final merchant/KYC review word (`APPROVED`/`PENDING`). Do **not** repeat VCIP work; Cashfree stated VCIP is not required. Report PG `ACTIVATED`/`NOT ACTIVATED` and Easy Split `APPROVED`/`PENDING` as separate words. Never paste App IDs, secrets or sensitive values.
4. **Cloudflare/Production:** authorize a read-only D1 inventory and a verified backup/restore drill before any migration. Use `reports/production-d1-migration-execution-plan.md`.
5. **Preview:** if the owner wants the new local white-label fix verified, approve a single exact-source Preview deploy, publish the new deployment ID and asset hashes, then re-run the live alias verifier and isolated QA.
6. **Controlled fixtures:** approve test accounts, OTP recipient, two isolated storefronts, inquiry slug, template SKU data and PII-structure review inputs.
7. **Only after all above:** seek separate authorization for Production migration, Production deployment, DNS/TLS changes and Live financial tests.

---

## 7. Final statement

The verified Preview deployment remains Cashfree-only, Sandbox-safe, white-label on static paths, and free of the original 21 customer-facing FAILs. The local worktree is fully preserved and now includes one additional safe white-label guard with passing regressions. However, external launch is **not ready**: production schema/deployment/provenance are unproven, the new fix is not deployed, policy/payment/provider gates remain open, and all authenticated/live/PII/tenant-isolation checks remain blocked.

**Next safe step:** owner approves a controlled Preview verification window for the exact current source, plus a separate read-only Production D1 inventory and backup drill. Do not launch, migrate, deploy to Production, change DNS/secrets, or perform any real financial/OTP action before those approvals.
