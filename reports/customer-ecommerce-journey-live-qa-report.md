# Customer E-commerce Journey — Live QA Report

**Date:** 2026-11-28  
**Environment:** Cloudflare Pages **Preview** only  
**Branch / HEAD:** `preview/vijay-visuals-p0-safe-2026-11-26` / `61640241e6491d1e76748c7e7e9e6fede5762e1b`  
**Latest Preview deployment:** `f883961f-0934-446d-972c-17853dc0a39d`, source `6164024`, `https://f883961f.vijay-visuals-site.pages.dev/`  
**Stable Preview URL tested:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`  
**Preview D1:** `vijay-visuals-preview` / `04ebaf6a-ff38-445c-889d-1fb391548a41`  
**Method:** read-only-first live browser checks, public API probes, read-only remote D1 queries, and explicit source-code inspection. No code fix, commit, push, deploy, migration, Production action, real payment, OTP, refund, payout, DNS/TLS change, or external email was performed during this QA run.

## 1. Executive verdict

**Overall: `BLOCKED / PARTIAL PASS`.**

The safe, unauthenticated Preview surfaces are live and behaving as implemented: deployment health, Cashfree Sandbox configuration, public platform routes, policy routes, unpublished-store behaviour, protected-API 401 responses, unsigned-webhook rejection, decommissioned Razorpay endpoints, public tracking PII masking, security headers, and a limited secret-pattern scan all produced real evidence of `PASS`.

The **complete customer e-commerce journey is not live-verified** because the required prerequisites do not exist in the approved Preview environment: no approved login credentials, no Gmail/OTP access, no published storefront, no safe isolated checkout fixture, and no activated seller split settlement. These are environmental/authorization blockers, not confirmed product failures. No live `FAIL` of the implemented core journey was observed during this run.

| Result | Count / outcome |
|---|---|
| `PASS` | Safe public infrastructure, routing, configuration, guard, masking, and isolation probes |
| `FAIL` | **0 confirmed live product failures** |
| `BLOCKED` | Auth-dependent journeys, published-storefront journey, custom-domain journey, seller settlement activation |
| `NOT TESTED` | Real checkout/payment, COD mutation, payment success/failure webhooks, refunds, cancellations, returns, authenticated tenant isolation |

Production remains out of scope. The deployed artifact and D1 state were unchanged by QA.

## 2. Status definitions

- `PASS` — confirmed by live browser, API, or read-only database evidence in this run.
- `FAIL` — live evidence contradicts the intended behaviour.
- `BLOCKED` — a required credential, publication, external service, fixture, or approval is unavailable.
- `NOT TESTED` — no safe live attempt was made; source inspection is not treated as a live pass.

## 3. Per-journey status

| # | Journey step / expectation | Status | Actual evidence |
|---|---|---|---|
| 1 | Preview deployment and runtime readiness | `PASS` | Latest deployment confirmed as `f883961f` from source `6164024`. `/api/health` returned HTTP `200` with `status=online`, `runtime=cloudflare-pages-edge`, `paymentGateway=Cashfree Payments`, `cashfreeMode=sandbox`, `databaseReachable=true`, Supabase auth configured. |
| 2 | Public platform landing and direct-route refresh | `PASS` | Browser direct navigation to `/`, `/builder`, `/dashboards`, `/dashboards/platform-owner`, `/marketplace`, `/privacy`, `/terms`, `/refund`, `/shipping`, `/cancellation`, `/site/royal-feast-cloud-kitchen`, and `/site/svs` rendered the intended SPA shell. Home `h1`: “Empowering Every Business to Go Digital.” Builder `h1`: “Create & Customize Your Business Website”. Public pages had no uncaught browser console errors. |
| 3 | Policy routes after SPA-shell fix | `PASS` | Correct routes `/privacy`, `/terms`, `/refund`, `/shipping`, `/cancellation` rendered `Privacy Policy`, `Terms of Service`, `Refund Policy`, `Shipping Policy`, and `Cancellation Policy` with no console errors on direct navigation. `/refund-policy` correctly rendered `Page Not Found`; it is not an implemented route. |
| 4 | Public plans/templates catalogue | `PASS` | `GET /api/plans` returned HTTP `200` with website-plan codes including `free-start`, `starter-website`, `business-website`, and `ecommerce-website`. Read-only D1: `subscription_plans=12`, `website_templates=13`. Builder UI showed custom-navigation-page content. |
| 5 | Sign-in gate and unauthenticated protection | `PASS` (guard only) | `/api/me`, `/api/platform-owner/dashboard`, `/api/customer/orders`, `/api/admin/overview`, and `/api/payments/seller/transfers` each returned HTTP `401` with `Authentication required. Provide a valid Supabase Bearer token.` |
| 6 | Registration, login, real OTP, session continuation | `BLOCKED` | No approved live Preview credentials were found. Gmail is not connected for real OTP. Creating accounts or sending OTPs would mutate auth state and may trigger external email, so it was not attempted. |
| 7 | Customer dashboard, owner dashboard, and role workspaces | `BLOCKED` | Browser routes render the sign-in gate; all authenticated data APIs returned `401`. Authenticated role-content verification requires approved accounts. |
| 8 | Template selection, website editing, save/resume, revisions, change requests | `BLOCKED` | Auth-protected mutation flows were not attempted. Read-only D1: `website_change_requests=0`, `website_revisions=1`. No approved fixture was available. |
| 9 | Publish storefront and custom domain | `BLOCKED` | Unauthenticated `PATCH /api/tenants/svs/publish` and `PATCH /api/owner/tenants/prev_site_royal/publish` returned `401`. Read-only D1: `customer_website_publications=6`, `published=0`; `tenant_domains=0`. No publish or DNS/TLS action was performed. |
| 10 | Public published storefront, white-label branding, catalog, prices, availability | `BLOCKED` | No published storefront exists. `/site/royal-feast-cloud-kitchen`, `/site/svs`, and `/site/smoke-draft-20261125` rendered `Storefront Offline / Under Maintenance` and `Website Currently Unavailable`. `/api/sites/svs` and `/api/tenants/svs` returned `404`. A white-label PASS or FAIL cannot be claimed from an offline/unpublished page. |
| 11 | Public SEO metadata endpoint | `PASS` (endpoint only) | `GET /api/public/tenants/svs/seo` returned HTTP `200`. This proves endpoint availability only; it does not prove a published storefront or white-label rendering. |
| 12 | Multi-page public navigation / custom pages | `BLOCKED` | Intended custom pages are `#page-<slug>` anchors with text-only blocks, not independent per-page URLs. With zero published storefronts, live navigation cannot be verified. |
| 13 | Cart, totals, coupon, GST, delivery-fee UI | `NOT TESTED` | No published store and no safe isolated fixture. Only one product exists in D1 (`store_products=1`; fixture `prev_site_royal`, `Royal Feast Special Biryani`, `price_inr=1499`, `stock_qty=25`, `is_active=1`); `tenant_services=0`. |
| 14 | Store order creation (Cashfree online and COD) | `NOT TESTED` | A malformed `POST /api/orders` probe returned HTTP `400` `Invalid JSON request payload` and created nothing. No valid order was created because no published-store/customer fixture was approved and no real money or fake PAID state is permitted. |
| 15 | Cashfree payment configuration | `PASS` | `/api/payments/config` returned HTTP `200`, gateway `Cashfree Payments`, mode `sandbox`, `webhookConfigured=true`. `/api/payments/cashfree/config` returned `configured=true`, `mode=sandbox`, `apiVersion=2023-08-01`, webhook URL on the Preview host, and diagnostic booleans only. |
| 16 | Cashfree webhook readiness and unsigned-request guard | `PASS` (guard only) | `GET /api/webhooks/cashfree` returned HTTP `200`, `status=active`, `webhookSecretConfigured=true`. `POST /api/webhooks/cashfree` with no signature headers returned HTTP `401` `Missing x-webhook-signature or x-webhook-timestamp header.` No signed/forged live event was sent. |
| 17 | Cashfree verification endpoint guard | `PASS` (guard only) | `POST /api/payments/cashfree/verify` with `{"orderId":"!!invalid!!"}` returned HTTP `400` `orderId is required for Cashfree payment verification.` Real server-to-server PAID verification was not executed. |
| 18 | Decommissioned Razorpay Route endpoints | `PASS` | `POST /api/payments/seller/create-order` and `POST /api/payments/seller/verify` returned HTTP `410` with decommissioning messages pointing to `POST /api/orders` and `POST /api/payments/cashfree/verify`. Their GET forms returned `404`. |
| 19 | Existing payment/history integrity | `PASS` (historical read-only) | Read-only D1: `store_orders=18`, `platform_payments=14`, `cashfree_payments=31`, `refunds=0`; group checks showed no `paid` order without a gateway id and no gateway id on an unpaid order. Cashfree groups: `CREATED` 11 storefront / 10 platform, `PAID` 5 storefront, `PENDING` 3 platform / 1 storefront, `FAILED` 1 platform. Platform payments: 13 created and 1 failed. These are pre-existing records, not QA-created transactions. |
| 20 | Public order tracking and PII masking | `PASS` | `GET /api/orders/track/TEST-ORD-606418-8CEA` returned HTTP `200`, `status=confirmed`, `paymentStatus=paid`, `isPiiMasked=true`, `verificationRequiredForFullPii=true`; name/email/phone were masked. A bogus order number returned HTTP `404` with no order data. |
| 21 | Cancel, return, refund, payout | `NOT TESTED` | `order_return_requests=0`, `refunds=0`, `seller_payment_transfers=0`. These require auth/mutations or real money and were not attempted. |
| 22 | Seller settlement / Easy Split | `BLOCKED` | `/api/payments/config` indicates seller split settlement is pending Easy Split activation. Read-only D1: `cashfree_seller_settlements=8`, all `pending_activation` / `cashfree_split_pending`; `seller_payout_accounts=0`. The `CASHFREE_SPLIT_ENABLED === 'true'` path is inactive. Shop-owner direct merchant settlement is not verified. |
| 23 | Authenticated tenant isolation and RBAC matrix | `NOT TESTED` | Unauthenticated gates passed, but Customer A vs Customer B, owner-only, and Super Admin-only enforcement require approved credentials and were not exercised. |
| 24 | Security headers and secret-pattern scan | `PASS` (tested surfaces) | Tested HTML/API responses carried CSP, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, and `Permissions-Policy`. A limited scan of home HTML, offline-store HTML, and public API JSON found no `CASHFREE_CLIENT_SECRET`, `CASHFREE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE`, Razorpay test key, Google API key, or Bearer-token patterns. This is not an exhaustive secret audit. |
| 25 | No QA-side side effects | `PASS` | Git HEAD, branch, deployment list, and D1 counts remained unchanged. No production, payment, migration, DNS, or external communication action occurred. |

## 4. Live API status summary

| Endpoint | Method | HTTP | Safe observed result |
|---|---:|---:|---|
| `/api/health` | GET | 200 | `online`, sandbox, DB reachable, Supabase configured |
| `/api/payments/config` | GET | 200 | `Cashfree Payments`, sandbox, webhook configured, split pending |
| `/api/payments/cashfree/config` | GET | 200 | `configured=true`, `mode=sandbox`, webhook configured, API `2023-08-01` |
| `/api/webhooks/cashfree` | GET | 200 | `status=active`, `webhookSecretConfigured=true` |
| `/api/auth/config` | GET | 200 | configured, server admin credential/project match true |
| `/api/plans` | GET | 200 | Website plan catalogue returned |
| `/api/me` | GET | 401 | Authentication required |
| `/api/platform-owner/dashboard` | GET | 401 | Authentication required |
| `/api/customer/orders` | GET | 401 | Authentication required |
| `/api/admin/overview` | GET | 401 | Authentication required |
| `/api/payments/seller/transfers?websiteId=prev_site_royal` | GET | 401 | Authentication required |
| `/api/tenants/svs` | GET | 404 | Not published or does not exist |
| `/api/sites/svs` | GET | 404 | Not published or does not exist |
| `/api/public/tenants/svs/seo` | GET | 200 | Public SEO endpoint available only |
| `/api/orders/track/TEST-ORD-606418-8CEA` | GET | 200 | PII masked, verification required |
| `/api/orders/track/DOES-NOT-EXIST` | GET | 404 | No order data disclosed |
| `/api/webhooks/cashfree` | POST (unsigned) | 401 | Missing signature/timestamp headers |
| `/api/payments/cashfree/verify` | POST (invalid) | 400 | `orderId` required |
| `/api/payments/seller/create-order` | POST | 410 | Decommissioned; use `/api/orders` |
| `/api/payments/seller/verify` | POST | 410 | Decommissioned; use Cashfree verify |
| `/api/payments/seller/create-order` / `verify` | GET | 404 | No GET route |
| publish endpoints | PATCH (unauth) | 401 | Authentication required |
| `/api/orders` | POST (malformed) | 400 | Invalid JSON; no order created |

## 5. White-label assessment

**Live verdict: `BLOCKED`, not `FAIL`.**

- All observed `customer_website_publications` are `unpublished`: `svs`, `royal-feast-cloud-kitchen`, `ajay`, `kalyani`, `kalyani-silks-boutique`, and `smoke-draft-20261125`. `published=0`.
- The offline pages render the platform title and “Storefront Offline / Under Maintenance”. This is the expected fallback for an unpublished site and must **not** be reported as a published-customer white-label failure.
- Internal platform hostnames and platform APIs intentionally show Vijay Visuals branding; they are not customer storefront URLs.
- Source inspection only: `src/components/StorefrontView.tsx` applies tenant-specific SEO metadata and receives `publicHost` from `src/App.tsx`, which suppresses platform-only guidance on public storefront routes. `functions/api/sites/[slug].ts` and `functions/api/public/tenants/[slug]/seo.ts` are published-only lookups. This is implementation evidence, not a live white-label pass.
- Custom pages are implemented as `#page-<slug>` anchors and text-only blocks by design; independent per-page URLs were not observed.
- `tenant_domains=0`; custom domain, DNS, TLS, and takeover-defence behaviour were not live-tested.

## 6. Payment and settlement assessment

- Gateway on Preview is Cashfree **Sandbox**, not production. `webhookConfigured=true`; decommissioned Razorpay Route endpoints correctly return `410` on POST.
- Historical D1 records show prior sandbox activity, including 5 `PAID` storefront payments and 9 webhook-ledger rows with `signature_verified=1`. These records were not created or modified during QA.
- No live customer checkout, order creation, Cashfree session, successful server-side verification, duplicate attempt, failed/cancelled/pending attempt, COD order, refund, payout, or settlement was executed.
- `cashfree_seller_settlements=8` are all `pending_activation` / `cashfree_split_pending`; `seller_payout_accounts=0` and `seller_payment_transfers=0`. Direct shop-owner merchant settlement remains unverified.
- RiskShield was not activated and commercial terms remain `UNKNOWN`.

## 7. Security and isolation assessment

Live-passed:
- Unauthenticated access to customer, owner, admin, seller-transfer, and self-profile APIs returned `401`.
- Unauthenticated publish attempts returned `401`.
- Unpublished store data lookups returned `404`; offline UI did not expose catalog/checkout controls.
- Unsigned Cashfree webhook POST returned `401`.
- Public tracking masked customer identity and required strong verification for full PII.
- Security headers were present and the limited secret-pattern scan found no tested-surface leaks.

Code-inspection only (not live-passed):
- HMAC signature/timestamp enforcement and event-ledger idempotency in `functions/api/webhooks/cashfree.ts`.
- Server-to-server Cashfree order/payment verification, ownership checks, idempotency, and refund guard in `functions/api/payments/cashfree/verify.ts`.
- Server-side repricing, stock/coupon checks, sandbox test guard, and no fake PAID status in `functions/api/orders.ts`.
- Auth/role enforcement in `functions/api/_auth.ts`, tenant-owner access in `functions/api/_tenantAccess.ts`, and singleton platform-owner access in `functions/api/platform-owner/dashboard.ts`.
- The Supabase role-lockdown migration remains intentionally unapplied/unstaged; do not treat it as deployed.

## 8. Findings and blockers

### No confirmed live product `FAIL`
No live action contradicted the implemented Preview behaviour within the safe scope of this run.

### Low-severity observation
1. **Offline storefront console noise.** `/site/royal-feast-cloud-kitchen` and `/site/svs` render the maintenance state correctly, but the browser logs one `404 Failed to load resource` from the unpublished-site lookup. Refs: `src/components/StorefrontView.tsx` offline/maintenance branch and `functions/api/sites/[slug].ts`. This appears to be an expected failed lookup handled by the UI, but it is noisy and should be confirmed before treating it as production-clean.

### `BLOCKED` prerequisites
1. No approved live Preview login credentials; registration/login/OTP not attempted. Gmail external OTP is not connected.
2. Zero published storefronts; all six publication rows are `unpublished`.
3. Limited fixtures: 1 product, 0 services, 0 return requests, 0 tenant domains.
4. No approved isolated payment fixture; no real money or fake PAID state is allowed.
5. Cashfree seller split pending Easy Split activation; no seller payout account or transfer exists.
6. No Super Admin / business owner / customer account set for the authenticated RBAC isolation matrix.

## 9. Implemented vs tested vs untested

| Category | Items |
|---|---|
| **Implemented and live-tested (safe)** | Deployment health, public routes, policy routes, plans catalogue, auth gates, unpublished-site 404/offline fallback, Cashfree Sandbox config, webhook readiness/unsigned guard, decommissioned seller endpoints, public tracking PII masking, security headers, secret-pattern scan |
| **Implemented, source-confirmed, but not live-tested** | Auth session flows, builder save/resume, change-request workflow, published-storefront rendering, cart/checkout calculations, Cashfree create/verify success path, webhook HMAC/idempotency, cancel/return/refund guards, tenant RBAC, custom-domain middleware, seller-split status logic |
| **Not implemented as independent live URLs (by design)** | Custom pages expose `#page-<slug>` anchors/text blocks; no real per-page storefront URLs were observed |
| **Not tested at all** | OTP, dashboards with real data, publish action, DNS/TLS, checkout/mutations, real or sandbox payment completion, COD, refund/payout/settlement, authenticated cross-customer/owner/admin isolation |

## 10. Reproduction inputs (non-sensitive)

- Browser: direct navigation to the stable Preview URL and the listed routes; DOM title/h1/body assertions; console error counts.
- API: `curl` GET/POST/PATCH probes with no credentials except intentionally invalid payloads; no valid auth token, OTP, card, UPI, bank detail, or webhook signature was used.
- D1: read-only `wrangler d1 execute vijay-visuals-preview --remote --command "SELECT ..."` queries only.
- Deployment: `wrangler pages deployment list --project-name vijay-visuals-site` confirmed `f883961f` as latest Preview.
- Git: `git status --short`, `git rev-parse HEAD`, and `git rev-parse --abbrev-ref HEAD` confirmed no HEAD change.

## 11. Next safe QA phase (requires approval)

To convert the blocked journey steps to live `PASS`/`FAIL`, the following are required before execution:

1. Approved Preview login accounts for at least two customers, one business owner, and one Super Admin, with no real personal data.
2. One approved published Preview storefront containing safe disposable product/service fixtures.
3. Written permission for auth/session mutations and order mutations in Preview only.
4. A Cashfree Sandbox-only test plan using approved test credentials, with no real money and no production keys.
5. Easy Split activation status and an approved seller account fixture before any settlement claim.
6. External OTP/email authorization if the login flow depends on it.

Until those inputs exist, any claim of a complete live customer e-commerce PASS would be unsupported.
