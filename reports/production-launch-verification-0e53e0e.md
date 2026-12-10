# VIJAY VISUALS — Production Launch Verification (commit `0e53e0e`)

Date: 2026-12-10
Production URL: https://vijay-visuals-site.pages.dev
Approved commit: `0e53e0e40dcbd3f60f02bc4d46d61f50aa137dcb`
Rollback reference: `e3414a4a-68c6-4dc3-a319-cd73dc1f32a5` (previous production, `d96b5ac`)

## A. Deployment — PASS

| Item | Value |
| --- | --- |
| Result | **PASS** |
| Deployment ID | `1de05889-5c72-4f50-8758-8aae90ae5737` |
| Deployment URL | https://1de05889.vijay-visuals-site.pages.dev |
| Production URL | https://vijay-visuals-site.pages.dev |
| Environment | **production** |
| Branch attached | `release/vijay-visuals-37-template-20261205` (project's configured production branch) |
| Deployed commit | `0e53e0e40dcbd3f60f02bc4d46d61f50aa137dcb` |
| Method | Direct upload (`wrangler pages deploy`) of a clean `git archive` build of `0e53e0e` |
| Git push | **Not pushed.** Commits remain local; direct upload avoids a second Cloudflare git build |
| Build status | `npm run build` exit 0; 225 precache entries |
| Build fidelity | Deployed `index-DJn1bc-v.js` is byte-identical to the clean-export build of `0e53e0e`; CSS is a strict subset (14 unused utilities from untracked test files) |
| Config safety | Deployed from a config-free upload root; project config SHA-256 identical before/after (`5fe210fd…`), same 10 env vars (`83c96663…`), same production D1 `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c` |

## B. Production Verification

| Check | Result | Evidence |
| --- | --- | --- |
| Homepage | **PASS** | 200, content + title match, no console errors |
| `/templates` | **PASS** | 49/49 cards: 13 Free + 36 Premium; 16 category filters summing to 49 |
| `/marketplace` | **PASS** | 200, no console errors, no 4xx |
| `/categories`, `/packages`, `/offers`, `/about`, `/contact`, `/how-it-works`, `/login` | **PASS** | All 200; no broken internal links |
| Anonymous browsing | **PASS (core) / FAIL (residual)** | The 401 `template-purchases` and sales-page 404 from the previous release are gone. Residual anonymous 401s remain on `/contact`, `/my-account`, `/customer-dashboard`; 404s on `/owner/customers` (see E) |
| Premium cards / detail modal | **PASS** | Modal opens on slug `photography-studio`, 3 sample cards, purchase terms, correct sales-page handoff |
| Premium sales page | **PASS** | `/template-sales/photography-studio` 200, ₹2,999, "GST 0% / not applicable", buy CTA |
| Free template sales pages | **FAIL** | `/template-sales/tpl-photography`, `tpl-cafe-bakery`, `tpl-gym-fitness`, `tpl-grocery-mart`, `tpl-b2b-wholesale` all render "Template Not Found" (see E) |
| APIs | **PASS** | `/api/health`, `/api/auth/config`, `/api/platform/pricing/templates` (13 free), `/api/platform/pricing/packages` (3 paid + free-start) all 200 |
| Health | **PASS** | 200, `status:online`, `hasDatabase:true`, `databaseReachable:true` |
| Browser errors | **PASS (core) / residual** | Only intentional `403` live-lock on payment config; residual errors listed in E |
| Responsive | **PASS** | 95/98 checks at 360, 375, 390, 768, 1280; all 3 failures are the intentional `/api/razorpay/config` 403 |

Registered quality gates: `npx tsc --noEmit` exit 0; `npm run build` exit 0; **36/36** registered `npm test*` / `check*` scripts PASS.

## C. Customer Journey

| Step | Result | Evidence / blocker |
| --- | --- | --- |
| Registration form | **PASS (UI)** | Full Name, Mobile, Email, Password, "Send 6-digit Verification Code"; email OTP explicitly required before checkout |
| OTP email sending/delivery | **BLOCKED** | `/api/health` reports `hasResend:false`, `hasSmtp:false`, `hasGmailOAuth:false`, `hasWhatsApp:false`; no email/SMS provider is configured on Production |
| OTP verification | **BLOCKED** | Depends on OTP delivery; testing would also require an approved Production D1 write |
| Login / session | **BLOCKED** | Browser bundle bakes Preview Supabase ref `nflqxcrgwxoqvqbveisq`; production host does not match `shouldUseRuntimeSupabaseConfig`, so runtime production config is ignored. Server verifies tokens against Production project `glfeuwzaaazeqcbcsckm` → client/server project mismatch |
| Logout / forgot password | **BLOCKED** | Same auth mismatch + no email provider |
| Dashboard | **BLOCKED** | `/api/customer/dashboard` and `/api/customer/template-purchases` correctly fail closed with 401 without a valid session |
| Owner/customer separation | **PASS (gate)** | `/dashboards/platform-owner` shows "Owner access required"; owner/customer APIs return 401 anonymously |
| Template selection | **PASS** | 49 cards, premium modal, premium Buy Now → sales page |
| Checkout | **BLOCKED** | `POST /api/razorpay/create-order` → 403 `live_key_blocked`; no order created |
| Payment verification | **BLOCKED** | `POST /api/razorpay/verify` → 403; `POST /api/payments/platform/verify` → 403 |
| Webhook verification | **BLOCKED** | `POST /api/webhooks/razorpay` → 503 `setup_required` (live keys blocked); no signature processing |
| Entitlement | **BLOCKED** | No verified payment possible; Production `platform_payment_entitlements` = 0 rows |
| Website builder | **PARTIAL (UI only)** | `/builder` renders 58 fields without auth; save/publish require an authenticated session and D1 writes → blocked |
| Save draft / reopen / publish | **BLOCKED** | Auth + Production D1 write required; not attempted |
| Published website | **BLOCKED** | No publish operation executed; not claimed |

## D. Security

| Item | Result | Evidence |
| --- | --- | --- |
| Owner/customer separation | **PASS** | Owner workspace gated by D1-verified owner; owner/customer APIs 401 without Bearer token |
| Tenant isolation | **PASS (code + tests)** | Ownership-scoped endpoints (`website-draft/load`, `tenants`, owner routes) fail closed 401; registered tenancy/supabase-role tests pass |
| Razorpay Test Mode | **FAIL** | Production is **not** in Test Mode: `/api/razorpay/config` → 403 `live_locked`, `keyIdPrefix:"rzp_live_"`, `available:false`, `productionBlocked:true`. Checkout/verify/webhook all fail closed |
| Production database | **UNCHANGED** | Read-only checks (`rows_written: 0`): `platform_payments` 0, `platform_payment_entitlements` 0, `tenant_lifetime_entitlements` 0, `purchase_orders` 0, `payment_webhook_events` 3. No writes, no migrations |
| Production secrets/env | **UNCHANGED** | Env hash identical before/after; 10 keys; D1 unchanged |

## E. Remaining Blockers

### E1 — Production auth client/server project mismatch (CRITICAL)
- **Exact blocker:** bundle bakes Preview Supabase `nflqxcrgwxoqvqbveisq`; production host is not treated as a Preview host, so `/api/auth/config` (Production `glfeuwzaaazeqcbcsckm`) is ignored. Client sessions are issued by Preview; server verifies against Production.
- **Why blocked:** requires a code/config change (host-aware runtime config or correct production build-time Supabase values) and an approved redeploy.
- **User action:** yes — approve a follow-up fix commit and production redeploy.
- **Next step:** make `shouldUseRuntimeSupabaseConfig` include the apex production host, or inject Production `VITE_SUPABASE_*` at build time; verify login → dashboard end to end.

### E2 — Email/SMS OTP delivery not configured (CRITICAL)
- **Exact blocker:** `hasResend:false`, `hasSmtp:false`, `hasGmailOAuth:false`, `hasWhatsApp:false`.
- **Why blocked:** registration cannot send a verification code; testing also requires approved Production D1 writes.
- **User action:** yes — provide email provider credentials (Resend API key / verified sender or Gmail OAuth) via an approved secret change.
- **Next step:** configure provider, then run registration → OTP → login with a real inbox checkpoint.

### E3 — Razorpay is not in Test Mode (CRITICAL)
- **Exact blocker:** Production holds `rzp_live_` keys and is fail-closed (`live_locked`); no `rzp_test_` keys or test-mode verification flags are configured.
- **Why blocked:** checkout, signature verification, webhook idempotency and entitlement activation cannot be exercised; enabling Live is prohibited.
- **User action:** yes — approve Test Mode secret/flag changes (`RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` test keys, `RAZORPAY_TEST_MODE_VERIFIED`, webhook secret).
- **Next step:** configure Test Mode, create a test order, pay, verify signature + webhook, confirm entitlement.

### E4 — Free-template purchase path is broken (HIGH, pre-existing)
- **Exact blocker:** the 13 free cards route `navigateToTemplateSales(template.id)` → `/template-sales/tpl-*`, but `TemplateSalesPage` resolves `TEMPLATES_DATA` slugs. All tested free IDs render "Template Not Found".
- **Why blocked:** confirmed source/routing bug; reproduced on Preview `92150805` and previous production `e3414a4a`.
- **User action:** yes — approve a fix (route free cards to the builder or map `tpl-*` IDs).
- **Next step:** fix mapping and re-test all 13 free templates.

### E5 — Pricing disclosure inconsistency (HIGH, pre-existing)
- **Exact blocker:** premium catalogue cards hardcode "+ GST 18%" and "Final payable ₹3,539" for the ₹2,999 template, while the server package (`gstPercent:0`) and the sales page state "GST not applicable (platform not GST-registered)" / "GST 0%" / "Final Payable ₹2,999".
- **Why blocked:** customer-facing contradiction; fix requires a code change + approved redeploy.
- **Next step:** render GST from server configuration in catalogue cards.

### E6 — Stale package/compare copy (MEDIUM, pre-existing)
- **Exact blocker:** `/packages/compare` says "All 35 templates across 5 price tiers" with Basic ₹50 … Advanced ₹1,499, contradicting the live 13 Free + 36 Premium (49) catalogue and ₹2,999/₹7,999/₹14,999 packages.
- **Next step:** update or remove the legacy tier block.

### E7 — Residual anonymous API noise / broken owner routes (MEDIUM, pre-existing)
- `/contact` anonymously calls `/api/tickets?tenantId=0` and `/api/owner/tenants/0/change-requests` → 401.
- `/owner/customers` calls `/api/owner/customers` and `/api/owner/orders` → 404 (routes do not exist).
- `/my-account` and `/customer-dashboard` fire `/api/customer/dashboard` 401 instead of redirecting to login.
- Premium "View Demo" (`/site/portrait-business`) fires `/api/tenants/portrait-business` 404 before rendering the demo.
- All reproduced on previous production `e3414a4a`; not regressions from this deploy.

### E8 — Domain/SSL/hosting provisioning not connected (BLOCKED, external)
- **Exact blocker:** `/api/domains/pricing` → `registrarConnected:false`; health `hasCloudflareApi:false`, `hasRegistrarApi:false`.
- **Why blocked:** no registrar API key / Cloudflare API token on Production; DNS/SSL changes require separate approval.
- **Next step:** connect registrar/Cloudflare credentials, then verify domain mapping and certificate issuance.

### E9 — Free Start plan not presented publicly (MEDIUM)
- **Exact blocker:** `free-start` exists in `/api/platform/pricing/packages` with limits (1 site, 1 domain, 15 products, 2 staff, 250 MB, 50 AI credits) but is intentionally excluded from the landing and absent from `/packages` and `/packages/compare`.
- **Next step:** confirm whether Free Start should be publicly offered; if yes, surface it with its limits.

## F. Final Launch Decision

**NOT READY.**

The deployment itself is successful and the public catalogue, marketplace, premium modals and responsive layout are healthy. However, the complete customer journey cannot be completed with real evidence: Production registration cannot send OTP (no email/SMS provider), the Production browser auth targets the Preview Supabase project while the server verifies against Production, and Razorpay is live-locked rather than in Test Mode. Payment, entitlement, builder publish and domain/SSL flows therefore remain unverified. The 13 free-template purchase links and the GST disclosure are also customer-facing defects.

Public sales must not be declared until E1, E2, E3 (and preferably E4–E5) are fixed and the end-to-end journey is re-run with real OTP, test payment, webhook and publish evidence.
