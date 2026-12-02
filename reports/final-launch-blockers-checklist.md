# VIJAY VISUALS — Final Launch Blockers Checklist

**Prepared:** 2026-11-29  
**Baseline:** Preview deployment `d7a0f699-2321-41b5-9c7c-7cef459ba912`, exact alias `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`, source `717f7e9` dirty worktree.  
**Verdict:** **BLOCKED — 14 original external gates plus 8 confirmed FAILs and 22 BLOCKED rows remain. Do not launch.**  
**Consolidated audit counts:** 66 PASS / 8 FAIL / 22 BLOCKED across 96 checks (`reports/final-external-launch-readiness-audit.md`).  
**No Production, migration, DNS, secret, Cashfree Live, OTP/email, payment, refund, payout, commit, push or merge action was performed.**

---

## 1. Blocker summary

| Count | Meaning |
|---:|---|
| **14** | Original external BLOCKED gates from the authoritative audit (`reports/complete-customer-experience-cashfree-e2e-audit.md`) |
| **8** | Confirmed FAILs: local fix not deployed, Production `platform_owner` missing, no Production deployment, incomplete/unsafe Production migration source, committed HEAD binding gap, and conflicting historical deployment reports |
| **22** | Total BLOCKED rows in the consolidated matrix, including the 14 original gates plus live, provider and infrastructure gaps |
| **1** | New local white-label source risk found and fixed in source (`WL-RESID-01`), but not deployed |
| **0** | Unfixed customer-facing FAILs in source; all 21 original FAILs remain fixed locally and on the verified Preview build |

These items are **not** promoted to PASS by local source tests, mock data, or a Preview deploy. Each requires controlled data, an owner decision, or an external provider/domain action.

---

## 2. Exact 14 external blockers

| ID | Gate | Verdict | Evidence | What remains | Approval / external action | Safe next action |
|---|---|---|---|---|---|---|
| `FORM-03` | Real contact/newsletter/proposal/project-inquiry submissions | **BLOCKED** | No controlled real submission was made. `functions/api/public/platform/project-inquiry.ts:35-43,56-62` fails closed without `PLATFORM_ENQUIRY_TENANT_SLUG`; `.env.example:81` has a blank placeholder | Approved test data, destination, and a controlled submission window | Owner approval; approved tenant slug/config | Keep forms fail-closed; supply approved slug via Cloudflare config, then submit controlled test data |
| `POL-02` | Owner/legal approval of refund/cancellation policies | **BLOCKED** | `src/components/PolicyView.tsx:11-28,181-225`; refund/cancellation still visibly draft/non-binding | Written policy approval and publication decision | Owner/legal | Keep draft wording and checkout gate until approval |
| `PAY-02` | Paid package purchase E2E | **BLOCKED** | `src/lib/customerPricing.ts:77-83`, `src/lib/cashfreeClient.ts:118-125`; checkout intentionally blocked pending policy approval | Approved policies, then one controlled low-value purchase | Owner approval and personally performed payment | Do not enable paid checkout before `POL-02` |
| `PAY-03` | Template SKU activation | **BLOCKED** | `/api/plans` historically showed 7 package plans and no active `tpl-*` SKU; `src/lib/templatePricing.ts:55-83`; `TemplateMarketplace.tsx:84-89,401-421,745-752` | Activate verified `tpl-*` SKUs and re-test buy CTAs | Owner/DB data action under separate approval | Keep inactive SKUs on preview/activation CTAs; do not invent SKUs |
| `AUTH-02` | Real OTP delivery and full customer journey | **BLOCKED** | `functions/api/auth/otp/send.ts:73-177`, `resend.ts:61-155`, `verify.ts:157-405`; only mocked/invalid-input checks performed | Approved test account, OTP destination, registration → dashboard → publish journey | Owner approval; email provider action | Do not send real OTP email; use a controlled account when approved |
| `AUTH-04` | Authenticated role matrix and tenant isolation | **BLOCKED** | Source role/tenant checks pass; no verified Super Admin/Owner/Customer/Delivery sessions; exact Preview has only one published storefront | Controlled users for all four roles and two tenants; cross-tenant probe | Owner approval and controlled Supabase accounts | Keep source checks; run authenticated matrix only with approved accounts |
| `SEC-06` | Live Supabase RLS/policy/trigger state | **BLOCKED** | Static SQL `supabase/migrations/0001...`, `0002...`, `supabase/rls_migration.sql`; `scripts/test-supabase-role-lockdown.ts` is local/mocked | Read-only verification of live Supabase policies/triggers | Supabase owner action/read-only access | Do not claim live RLS from static SQL |
| `SEC-07` | Public project-inquiry configuration | **BLOCKED** | `PLATFORM_ENQUIRY_TENANT_SLUG` absent from `wrangler.toml`; `.env.example:81` blank; form fails closed | Approved tenant slug and secure Cloudflare configuration | Owner approval/config action | Keep fail-closed; do not guess a slug |
| `SEC-08` | Logout token revocation | **BLOCKED** | `src/hooks/useAuth.tsx:276-295` clears local state only; server-side revocation of issued Bearer tokens not proven | Define and verify revocation semantics for already issued tokens | Owner/security decision; Supabase/provider action | Do not claim logout revokes tokens; design server-side revocation if required |
| `CF-06` | Provider-signed webhook replay and real payment states | **BLOCKED** | Local HMAC/freshness/idempotency tests pass; no provider-generated signed event, resend, SUCCESS/FAILED/CANCELLED replay executed | Cashfree-signed events and controlled replay | Cashfree dashboard/owner action and explicit approval | Keep fail-closed handler; never fabricate signed events |
| `CF-14` | Real refund/payout/settlement/Easy Split | **BLOCKED** | Fail-closed refund/source ledger present; no successful Live payment, no refund, payout, settlement or split | Low-value Live payment, refund, provider settlement and Easy Split verification | Explicit owner approval; Cashfree provider action | Do not initiate financial actions; keep settlement rows `pending_activation` |
| `SEC-09` | Live Super Admin overview PII verification | **BLOCKED** | Local mocked redaction 2/2 PASS and strict allowlist; live ticket/audit/proposal data not inspected | Controlled data/session and live PII review | Owner approval; controlled data only | Keep redaction; do not inspect or report real customer PII |
| `PROD-01` | Production schema / migrations / deploy gate | **BLOCKED** | `reports/production-d1-migration-execution-plan.md`; Production-owned migration source contains only `0031`; prior read-only evidence shows only `0001`–`0013` applied; no snapshot/restore drill | Authorized read-only inventory, verified backup, reviewed Production-only migration set, then separate deploy approval | Explicit Production approval; Cloudflare owner action | Do not execute SQL or deploy Production |
| `DNS-01` | Custom domain DNS / TLS | **BLOCKED** | No DNS, registrar, domain or SSL action authorised; not tested | Domain-specific DNS/TLS validation and SSL issuance | Owner and domain-provider/Cloudflare action | Do not change DNS; verify read-only only after approval |

---

## 3. Additional release blockers and live limitations

| Check | Verdict | Evidence | What remains | Approval / external action | Safe next action |
|---|---|---|---|---|---|
| Local white-label CTA fix not deployed | **FAIL** | New `!publicStorefront && activeSlug` guard in `src/App.tsx`; local JS `index-DGTQGBLf.js`, alias JS `index-BKgOu8P0.js` | Approve exact-source Preview deploy, publish new ID/hashes, re-verify alias | Explicit Preview deploy approval | Do not claim the fix is live |
| Historical deployment report conflict | **FAIL** | `customer-fixes-preview-deployment.md` says `d7a0f699...`/`index-BKgOu8P0.js`; `complete-launch-readiness-report.md` says `c354a0a5...`/`index-FZm5UNZE.js` | Establish one authoritative deployment record | Owner approval | Do not rely on conflicting reports |
| Production `platform_owner` missing | **FAIL** | Authorized read-only Production D1 query returned `no such table: platform_owner` | Apply reviewed `0031` only under controlled approval | Explicit Production change window | Do not execute SQL now |
| No Production deployment exists | **FAIL** | 25 recorded deployments, all Preview; no Production environment deployment | Controlled Production deploy after all gates pass | Explicit deploy approval | Do not deploy |
| Two-storefront tenant isolation pair | **BLOCKED** | Exact alias `/api/tenants` reports `tenant_count=1`; verification output `distinct_public_slugs=1` | Publish a second controlled storefront, then re-run cross-tenant probe | Controlled publication/data action | Keep source-level isolation PASS; do not fabricate a second tenant |
| OTP/secure-POD fixes not proven deployed | **BLOCKED** | Current local bundle not deployed; protected-identity/POD synthetic tests not run on alias | Deploy exact source, then run synthetic tests | Explicit Preview deploy approval | Keep fixes local until approved |
| Cashfree KYC/VCIP/PG activation | **BLOCKED** | Historical dashboard evidence: KYC PENDING, VCIP PENDING, conflicting PG status | Authoritative status words from Cashfree dashboard | Cashfree action; owner reports status only | Do not activate Live |
| Production webhook events, signing secret, Easy Split | **BLOCKED** | Refund events absent; dedicated-secret discrepancy; Easy Split pending | Confirm event list, signing key, addendum and vendor mapping | Cashfree + owner | Keep split disabled and events honest |
| RiskShield capability | **BLOCKED** | Source honestly reports `not_activated`; no protection exists | Owner decision and official terms | Owner/Cashfree | Do not claim fraud protection |
| Real-device/Lighthouse/axe/load UX | **BLOCKED** | Prior report records NOT TESTED | Controlled browser/accessibility/performance pass | QA window approval | Do not claim live UX PASS |

---

## 4. What can be safely fixed locally immediately

| Item | Status | Safe local work |
|---|---|---|
| The 21 original customer FAIL fixes | **PASS** locally and on verified Preview | None; preserve them |
| `WL-RESID-01` tenant-host demo CTA guard | **FIXED LOCALLY** | `src/App.tsx` now passes handoff only when `!publicStorefront && activeSlug`; regression assertion added; not deployed |
| Template visual QA harness | **RESOLVED LOCALLY** | Isolated CDP/port `9335` rerun passed `180/180`; local server stopped |
| Lint/build/regression/source assertions | **PASS** | Lint, build, `test:preview` `10/10`, `test:preview-targeted-fixes` `15/15`, `test:customer-experience` `27/27` |
| SEC-F9 public `razorpayOnlineReady` alias removal | **PASS** | Preserve the fix; live alias confirms absence |
| SEC-09 source allowlist/redaction | **PASS locally only** | Preserve; live verification still requires controlled data |
| Production D1 migration plan | **Prepared** | Keep as a plan; do not execute SQL |
| Cashfree Live dashboard checklist | **Prepared** | Owner must perform dashboard actions |

No remaining external blocker can be truthfully converted to PASS from the current local evidence alone. The new white-label fix is source-PASS only until an approved deploy and live tenant-host fixture verify it.

---

## 5. What requires explicit owner approval

- Written refund/cancellation policy approval (`POL-02`, `PAY-02`).
- Verified `tpl-*` SKU activation data (`PAY-03`).
- Controlled OTP destination and test account (`AUTH-02`).
- Controlled role/tenant accounts and two published storefronts (`AUTH-04`, live tenant pair).
- Approved `PLATFORM_ENQUIRY_TENANT_SLUG` (`SEC-07`).
- Logout/token-revocation semantics (`SEC-08`).
- Controlled Super Admin PII verification session/data (`SEC-09`).
- Low-value Live payment, refund, settlement, Easy Split and any financial test (`CF-06`, `CF-14`).
- Production D1 read-only inventory, verified backup, migration and Production deployment (`PROD-01`).
- Custom domain DNS/TLS changes (`DNS-01`).
- Any commit, push, merge, Preview redeploy or Production deploy of current dirty work, including the new `WL-RESID-01` source guard and rebuilt bundle `index-DGTQGBLf.js`.

---

## 6. What requires provider or infrastructure action

| Provider | Required action |
|---|---|
| **Cashfree** | KYC/VCIP completion; clarify PG activation; confirm webhook signing secret identity; verify/register webhook events; refund events after decision; Easy Split approval and vendor KYC/bank mapping; provider-signed events for replay verification |
| **Supabase** | Confirm live RLS/policy/trigger state; controlled user accounts; token/Revocation behaviour; no secrets in reports |
| **Cloudflare** | Read-only binding/DNS/TLS verification; owner-entered Pages secrets; separate Production deployment authorization |
| **Domain provider** | DNS and TLS evidence/change only after owner approval |

---

## 7. Recommended next step

1. Owner approves and publishes the refund/cancellation policy text (`POL-02`), enabling the paid-checkout gate decision (`PAY-02`).
2. Owner performs a read-only Cashfree dashboard status check and reports only status words; no secret values.
3. Owner authorizes a read-only Production D1 inventory and verified backup; no migration or deploy.
4. Owner approves a single exact-source Preview deploy so the new `WL-RESID-01` guard is published, then re-verify deployment ID, asset hashes, alias checks and isolated visual QA.
5. Owner supplies controlled accounts/data for `FORM-03`, `AUTH-02`, `AUTH-04`, `SEC-09` and the second published storefront.
6. Only after all above are PASS, obtain separate explicit authorization for commit/review, Production migration, Production deployment, DNS/TLS and Live financial tests.

**Until then: external launch remains BLOCKED.**
