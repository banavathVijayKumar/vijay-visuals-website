# Preview checkout entitlement fix — approved deployment verification

Date: 2026-11-28
Scope: Preview-only deployment of the completed checkout entitlement fixes. No Production release.

## Deployment

| Item | Value |
| --- | --- |
| Result | **PASS** |
| Cloudflare Pages project | `vijay-visuals-site` |
| Environment | Preview |
| Branch | `preview/vijay-visuals-p0-safe-2026-11-26` |
| Attached commit SHA | `dfb2e64f502d4c2587809c4009dc7263c822e106` |
| Workspace flag | dirty (`--commit-dirty true`); no commit/push/merge was performed |
| Deployment ID | `fb85b9e4-1554-4576-8df4-543a198e9a32` |
| Unique deployment URL | `https://fb85b9e4.vijay-visuals-site.pages.dev` |
| Stable Preview alias | `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev` |
| Deployment list status | Preview, branch confirmed, latest deployment |

The built `dist` directory was deployed with Wrangler using the Preview branch flag only. The Worker/Functions bundle compiled successfully and the deployment completed.

## Diff/config review

Runtime deploy set reviewed:

- `functions/api/_tenantAccess.ts`
- `functions/api/admin/deliveries.ts`
- `functions/api/customer/package-status.ts`
- `functions/api/payments/cashfree/verify.ts`
- `functions/api/payments/platform/[id]/retry-delivery.ts`
- `functions/api/tenants.ts`
- `functions/api/webhooks/cashfree.ts`
- `functions/api/payments/_websitePackageProvisioning.ts` (new)
- `cloudflare/d1/migrations/0030_website_package_entitlement_idempotency.sql` (new; additive; already applied to Preview D1 before this deployment)

Also present as evidence only, not runtime deploy content:

- `scripts/test-website-package-entitlement.ts` (new)
- `scripts/test-cashfree-safety-fixes.ts` (updated)
- Existing/new QA report files under `reports/`

Confirmed:

- No change to `wrangler.toml`, `package.json`, `public/_redirects`, or `index.html`.
- Preview binding remains `vijay-visuals-preview`; Production env still targets `vijay-visuals-marketplace` and was not used.
- No Production deployment, Production D1 command, DNS, domain, SSL, secret, webhook secret, or Cashfree credential change.
- No new order or payment was created; no live webhook replay was performed.
- Current git branch remains the approved Preview branch; HEAD remains `dfb2e64`; no commit/push/merge occurred.
- Latest Production deployment remains `951fe1cb-3be9-44a9-88ce-2f90bf611734` on branch `master`, source `5d63392`, from two days earlier.

## QA before deployment

| Check | Result |
| --- | ---: |
| `npm run lint` (`tsc --noEmit`) | PASS |
| `npm run build` (`vite build`) | PASS |
| Checkout regression suites | 17/17 suites PASS, 0 failed |

Suites run:

- `test-website-package-entitlement.ts` — 9/9
- `test-lifetime-entitlements.ts` — 12/12
- `test-cashfree-idempotency.ts` — all checks PASS
- `test-cashfree-safety-fixes.ts` — 13/13
- `test-cashfree-payment-hardening.ts` — 15/15
- `test-cashfree-webhook-freshness.ts` — 11/11
- `test-webhook-signature-security.ts` — 16/16
- `test-cashfree-only-architecture.ts` — 9/9
- `test-cashfree-security.cjs` — 36/36
- `test-website-workflow-regressions.ts` — 19/19
- `test-priority-fix-consolidated.ts` — 46/46
- `test-preview-blocker-fixes.ts` — 9/9
- `test-preview-completion-regressions.ts` — 17/17
- `test-purchase-system.ts` — 70/70
- `test-security-blockers.ts` — 10/10
- `test-cashfree-integration.ts` — 26/26
- `test-sandbox-payment-flow.ts` — 34/34

## Read-only Preview verification

| Check | Result |
| --- | --- |
| Stable Preview URL loads | PASS — title `Vijay Visuals — Made in India. Built for the World` |
| `/api/health` | PASS — HTTP 200, `online` |
| `/api/payments/config` | PASS — gateway `Cashfree Payments`, mode `sandbox`, API version `2023-08-01`, configured `true`, webhook configured `true` |
| Authenticated `/api/customer/package-status` | PASS — HTTP 200 for the verified order website |
| Durable entitlement / publication gate | PASS — see values below |
| Public published site | PASS — `/site/vv-checkout-proof-mx0h8235` HTTP 200, title `Preview Checkout Proof |

`package-status` for `vv-checkout-proof-mx0h8235` returned, without exposing account identity:

- `packageStatus: active`
- `canPublish: true`
- `entitlementStatus: active`
- `planCode: starter-website`
- `paymentStatus: paid`
- `signatureVerified: true`
- `isLifetime: true`
- `validityLabel: Lifetime access (no recurring expiry)`
- `cashfreeOrderId: vv_cf_mx0h8se4_b881f0fd`

Read-only Preview D1 verification:

- `paid_rows=1`
- `durable_entitlements=1`
- `payment_links=1`
- `historical_subscriptions=2`
- `publication_status=published`, with a recorded `published_at`
- Entitlement type `one_time_purchase`, status `active`, plan `starter-website`

## Status summary

| Scope | Result |
| --- | --- |
| Preview deployment | **PASS** |
| TypeScript lint / Vite build | **PASS** |
| Checkout-related regression suites | **PASS** |
| Preview URL / health / Cashfree config | **PASS** |
| Package-status durable state | **PASS** |
| Website publication gate | **PASS** |
| Production untouched | **PASS** |
| Live signed duplicate-webhook replay | **BLOCKED** — not authorized in this step; webhook secret remains masked/unavailable through authorized tooling |
| Historical malformed webhook event and duplicate subscription rows | **BLOCKED / intentionally untouched** — remediation is code/idempotency plus the one-row entitlement repair; no historical rewrite or live replay was performed |

No overall Production checkout claim is made. This report covers the approved Preview deployment and its read-only verification only.
