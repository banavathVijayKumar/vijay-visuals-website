# Scoped Customer-Journey Audit — Preview Marketplace & Complete Website Packages

## Scope and safety
- Preview-only audit and local source fixes. No Production, main, Production D1, DNS, domains, SSL, secrets, or Cashfree credentials were touched.
- No new order, payment, DB row/migration, commit, push, merge, or deployment was made.
- Stable Preview alias checked: `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`.
- Latest Preview deployment remains `fb85b9e4-1554-4576-8df4-543a198e9a32` (source `dfb2e64`); no new deployment after the fixes.

## Result summary
| Area | Status | Evidence |
| --- | --- | --- |
| Deployed Preview customer UI | **FAIL** | Alias still serves old code: `verified industry templates` present, 36 enabled `Buy / Customize` buttons, no blocked-checkout notice. Fixes are local/uncommitted and not deployed. |
| Source/local scoped fixes | **PASS** | Copy, inactive-SKU CTA gating, server-authoritative price display, payment-readiness block, duplicate-aware confirmation, and regression coverage added. |
| Live Requirement Form end-to-end | **BLOCKED** | Submission would create a CRM/DB record. Mocked validation/duplicate/visibility/isolation suite passes. |
| Refund/cancellation policy | **BLOCKED** | Owner-supplied draft is now published on `/refund` and `/cancellation` with `Draft — Owner Approval Required` visible. Checkout stays blocked until `PAYMENT_READINESS.refundPolicyApproved` is true. |
| GST legal applicability | **BLOCKED** | Preview D1 has `gst_percent = 18` for `business-website`; frontend now shows it only as server-configured. Legal/Owner confirmation is still pending. |
| Signed webhook replay | **BLOCKED** | Cashfree webhook secret masked/unavailable and live replay is prohibited. Local signature/idempotency suites pass. |
| Mobile horizontal overflow | **PASS** | Live `/marketplace` measured at 360/375/390/768/1280 px; `scrollWidth <= innerWidth` at every size. |
| Existing payment/entitlement protections | **PASS** | Local Cashfree, webhook, entitlement, and role-isolation suites pass; no changes to signed verification, webhook idempotency, or provisioning files in this audit. |

## Deployed Preview findings (read-only)
- `/marketplace` still displays `36 verified industry templates` — FAIL against the copy requirement.
- Inactive SKU cards still expose 36 enabled `Buy / Customize` actions even while showing `not active yet` / `Preview display only` — FAIL.
- `/refund` and `/cancellation` previously showed only placeholders; the new owner-supplied draft text is a local source change and is not yet deployed. It remains explicitly non-binding.
- `/requirements`, `/requirement-form`, `/requirement`, `/quote`, `/get-a-quote`, `/contact` returned `Page Not Found`; the Requirement Form is embedded under `/marketplace#complete-packages`.
- No payment order was created; prior paid evidence remains only `vv_cf_mx0h8se4_b881f0fd`.

## Source fixes applied locally
- `src/components/TemplateMarketplace.tsx:174` — copy changed to `{TEMPLATES_DATA.length} industry templates`.
- `src/components/TemplateMarketplace.tsx:68-95` — inactive/unconfigured/conflicting SKUs are `purchasable: false`.
- `src/components/TemplateMarketplace.tsx:365-381`, `:497-520`, `:642-666` — card, detail, and purchase-modal CTAs now use `Preview / Request Activation` or `Request Activation / Owner Review`; purchase actions require `purchasable`.
- `functions/api/plans.ts:220-221` and `src/types/platform.ts:367-368` — public plans now expose server `setup_fee_inr` and `gst_percent` to the browser.
- `src/lib/customerPricing.ts:77-150` — shared `PAYMENT_READINESS` flag and server-catalogue tax/final-total calculation mirroring `functions/api/payments/cashfree/create-order.ts:121-122`.
- `src/components/PackagePurchaseGuide.tsx:251-299` — shows ₹7,999 base, ₹0 template add-on, setup fee, server-configured GST, final payable amount, and blocked-checkout notice.
- `src/components/StudioLanding.tsx:132-151`, `:1347-1388`, `:1460-1478` — checkout modal uses the same server price formula and blocks Cashfree launch.
- `src/components/WebsiteBuilder.tsx:70`, `:361-367`, `:565-570`, `:2764-2828`, `:2883-2902` — builder publish checkout uses server plans, displays final payable, and blocks payment.
- `src/App.tsx:544-545` — passes server plans into `WebsiteBuilder`.
- `src/lib/cashfreeClient.ts:8`, `:107-108` — central guard blocks every client checkout entry point before any Cashfree order is created.
- `src/components/PolicyView.tsx:28-108`, `:181-195` — owner-supplied draft policy published on `/refund` and `/cancellation` with `Draft — Owner Approval Required` and an explicit checkout-blocked warning.
- `src/components/PackagePurchaseGuide.tsx:159-184`, `:440-442` — duplicate-aware customer confirmation; no false “new row” message on duplicate.
- `functions/api/public/platform/project-inquiry.ts:68`, `:111-176` — existing rate limit, fingerprint dedupe, and `duplicateEnquiry` response retained.
- `functions/api/owner/tenants/[tenantId]/enquiries.ts:43-101` — existing owner-only visibility, tenant scoping, and phone masking retained.
- `src/lib/customerPricing.ts` / `PackagePurchaseGuide.tsx:464` — third-party exclusions (domain, renewals, hosting, email, gateway MDR/settlement, premium plugins, maintenance) remain rendered before checkout.

## Verification (local, no live writes)
- `npm run lint` — PASS.
- `npm run build` — PASS.
- `git diff --check` — PASS (only line-ending warnings).
- `npm run test:customer-experience` — 27/27 PASS.
- `npm run test:support-policy` — 7/7 PASS (draft policy visible; checkout still blocked).
- `npm run test:whatsapp` — 22/22 PASS.
- `npm run test:website` — 19/19 PASS.
- `npm run test:webhooks` — 16/16 PASS.
- `npm run test:cashfree-safety` — 13/13 PASS.
- `npm run test:template-pricing` — 27/27 PASS.
- `npm run test:cashfree-hardening` — 15/15 PASS.
- `npm run test:cashfree-architecture` — 9/9 PASS.
- `npm run test:sandbox-payment` — 34/34 PASS.
- `scripts/test-website-package-entitlement.ts` — 9/9 PASS.

## Remaining launch blockers
1. The published refund/cancellation text is still a draft; Owner approval and legal review where required are needed before `PAYMENT_READINESS.refundPolicyApproved` can become true.
2. Owner/legal confirmation of GST applicability is needed; current display is explicitly “server-configured”, not a legal claim.
3. All 36 templates need documented verification evidence before any “verified” wording can return; source now says only “industry templates”.
4. Inactive `tpl-*` SKUs need Owner activation and server-side price validation before purchase can be re-enabled.
5. Source fixes must be committed/reviewed and deployed to Preview before the live alias can pass; no deploy was performed in this audit.
6. Live Requirement Form E2E and signed duplicate-webhook replay remain blocked by the no-DB-write/no-live-secret/no-live-replay constraints.
