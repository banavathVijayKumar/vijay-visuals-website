# VIJAY VISUALS — remaining owner and provider actions

- **Generated:** 2026-11-29
- **Purpose:** exact, evidence-only checklists for the owner, operator, observer, custodian and external providers. This document grants no permission and performs no action.
- **Current approval status:** **0/26 signed** — Stage 4 O-01–O-09 `0/9`, consolidated A-01–A-17 `0/17`.
- **Production/remote action performed:** NONE.
- **Boundaries:** no credential, secret value, OTP value, customer PII, signature, timestamp or live result is supplied or invented here. Use the restricted change system for all real values.
- **Verdict:** **NOT READY.** Every item below remains open until genuine evidence exists.

## 1. Who must supply what

| Role | Supplies | Does not supply |
|---|---|---|
| **Owner** | Decisions, authority, signatures, change record, secure storage policy, retention/deletion owner, named operator/observer/custodian, policy and SKU approvals | Secret values, fabricated Live results |
| **Named operator** | Identity and authenticated Cloudflare/provider access confirmation; executes only authorized read-only or explicitly approved steps | Ownership decisions or self-approval |
| **Named observer** | Independent witness identity and verification notes | Operational edits |
| **Evidence custodian** | Approved secure storage location, ACL, encryption, retention and deletion custody | Secret values |
| **Cloudflare admin/operator** | Binding recheck, D1 identity, export, disposable DB, restore drill, DNS/TLS, Pages deployment and secrets **names** | Secret values |
| **Supabase admin** | Read-only project/RLS/policy/role introspection and controlled Preview sessions | Real customer PII, passwords or OTP contents |
| **Cashfree** | KYC/VCIP/PG/refund/split/settlement/RiskShield status and approved Live test evidence | Card data or secret values |
| **Live QA owner** | Final deployed runtime, accessibility, performance and device evidence | Approval to deploy without a separate decision |

## 2. Stage 4 missing sign-off fields — exact register

The following are still absent from `reports/stage-4-owner-approval-form.md` and must be completed by the named human/provider. No value was filled by this mission.

| # | Missing field | Who supplies |
|---:|---|---|
| 1 | Approver name and authority for each O-record | Owner |
| 2 | Real decision `APPROVED` / `REJECTED` / `DEFERRED` for each O-record | Owner |
| 3 | Real signature for each O-record | Owner |
| 4 | Date and time with time zone for each O-record | Owner |
| 5 | Named operator | Owner |
| 6 | Named observer | Owner |
| 7 | Hash recorder | Owner |
| 8 | Cloudflare account/access confirmation | Operator + Cloudflare |
| 9 | Approved secure storage path | Owner + custodian |
| 10 | ACL principals | Owner + storage provider |
| 11 | Encryption method / encryption-at-rest confirmation | Storage provider |
| 12 | Sync-exclusion confirmation | Custodian |
| 13 | Retention period | Owner |
| 14 | Deletion owner | Owner |
| 15 | Deletion date / trigger | Owner |
| 16 | Evidence custodian name | Owner |
| 17 | Change window and time zone | Owner + operator |
| 18 | Change record ID | Owner |
| 19 | UTC stamp used for drill naming | Operator |
| 20 | Drill database name `vijay-visuals-restore-drill-[UTC_STAMP]` | Operator + Cloudflare |
| 21 | Storage evidence location | Custodian |
| 22 | Stop-condition acceptance | Owner |
| 23 | Scope/version identifier | Owner |
| 24 | Independent observer verification note | Observer |

## 3. Owner decisions O-01–O-09

| ID | Required decision | Provider/role |
|---|---|---|
| O-01 | Full remote Production D1 export | Owner + Cloudflare operator |
| O-02 | Secure storage, ACL, encryption and retention | Owner + custodian + storage provider |
| O-03 | SHA-256 calculation and custody record | Owner + hash recorder |
| O-04 | Disposable D1 database creation | Owner + Cloudflare |
| O-05 | Restore into disposable database only | Owner + operator + observer |
| O-06 | Disposable database deletion | Owner + Cloudflare |
| O-07 | Operator, observer and change window | Owner |
| O-08 | Retention owner, deletion date and custodian | Owner |
| O-09 | Acknowledgement that migration is a later, separate gate | Owner |

All nine are **NOT SIGNED**. No Stage 4 external step may begin until they are genuinely signed.

## 4. Consolidated A-01–A-17 decisions

All records below are **NOT SIGNED** in `reports/vijay-visuals-final-approval-package.md`. Common missing fields: approver name/authority, decision, date/time/time zone, scope/evidence ID, named operator, change window, restricted evidence location and accepted stop conditions.

| ID | Exact approval required | Who must supply |
|---|---|---|
| A-01 | Accept reconciled D1 baseline definitions (`64` all tables, `63` user, ledger `0001`–`0013`, publication counts) | Owner + Cloudflare read-only operator |
| A-02 | Promote protected `wrangler.toml` binding patch and `0031`/rollback artifacts | Owner |
| A-03 | Approve reviewed gap migration set, duplicate-key checks and rollback strategy | Owner + D1 reviewer |
| A-04 | Approve removal of exact legacy Razorpay secret **names** only | Owner + Cloudflare admin |
| A-05 | Decide primary `.env` hygiene disposition without reading values | Owner |
| A-06 | Confirm exact Owner singleton identity used by `0031` | Owner / legal |
| A-07 | Decide global verified-email policy | Owner / legal |
| A-08 | Approve GST applicability, tax display and invoice formula | Owner / legal |
| A-09 | Activate exact SKU/pricing set | Owner |
| A-10 | Approve final refund/cancellation policy, contact and customer text | Owner / legal |
| A-11 | Authorize checkout enablement only after A-08/A-09/A-10 | Owner |
| A-12 | Cashfree Live activation and low-value test plan | Owner + Cashfree |
| A-13 | Refund-event scope, settlement, Easy Split and RiskShield decisions | Owner + Cashfree |
| A-14 | Supabase read-only access and controlled role-matrix sessions | Owner / Supabase admin |
| A-15 | Two synthetic Preview tenant fixtures, PII review, erasure and cleanup | Owner |
| A-16 | Wildcard DNS/TLS/custom-hostname activation | Owner + Cloudflare |
| A-17 | Final deployment and post-deployment runtime QA authorization | Owner |

## 5. Supabase evidence checklist

No Supabase action was performed. Prior carried access result remains `AccessTokenRequiredError`; this is not evidence of project state.

| # | Required evidence | Supplier | Acceptance |
|---:|---|---|---|
| S-1 | Exact project ref and environment mapping for Preview and Production | Owner + Supabase admin | Matches approved project identity; no secret value |
| S-2 | Read-only applied migration/policy/trigger introspection | Supabase admin | Confirms no client role/status escalation and no unexpected role grant |
| S-3 | Exact active `platform_owner` singleton row identity and status | Owner + Supabase admin | Matches owner-attested identity used by prepared `0031`; value recorded only in restricted system |
| S-4 | Controlled Preview identities: Owner, Super Admin, platform staff, tenant owner A, tenant owner B, manager, staff negative case, pending rider, active rider, customer order owner, guest order proof, negative privileged-metadata user | Owner + Supabase admin | IDs and roles recorded; no passwords or OTP contents |
| S-5 | Verified-email state for each controlled identity | Supabase admin | Expected `403` for unverified money-movement attempts |
| S-6 | Live role-matrix request/response evidence | Operator + observer | Expected `200`/`403` per matrix; tenant scope correct |
| S-7 | Cross-tenant negative reads/writes for two synthetic tenants | Operator + observer | Tenant B data never returned to Tenant A identity |
| S-8 | Owner dashboard real-session evidence | Operator + observer | Aggregate/non-sensitive fields only; no secret handling |
| S-9 | OTP/email delivery proof to one owner-approved destination | Owner + Supabase/provider | Status/timestamp only; no OTP value |
| S-10 | Cleanup evidence: sessions revoked and fixtures deleted | Operator + observer | No residual synthetic tenant/customer data |

## 6. Cashfree evidence checklist

No Cashfree API call, payment, refund, payout or secret read was made. Local suites PASS but are mocked only.

| # | Required evidence | Supplier | Acceptance |
|---:|---|---|---|
| CF-1 | Written Live-mode decision | Owner | Cashfree is sole gateway; legacy Razorpay remains disarmed |
| CF-2 | KYC approval status for the merchant account | Cashfree | Approved, with date/reference |
| CF-3 | VCIP status | Cashfree | Completed, with date/reference |
| CF-4 | Merchant approval and PG Live activation status | Cashfree | Resolve conflicting prior evidence; explicit activated/not-activated record |
| CF-5 | Production webhook secret **name** and signing identity | Cloudflare + Cashfree | Names only; no secret value printed |
| CF-6 | One owner-approved low-value Live transaction | Owner + Cashfree | Order ID, payment ID, status, signature verification, D1 ledger row; no card/PII |
| CF-7 | Signed webhook replay proof | Operator + Cashfree | One ledger row only; stale/invalid signatures rejected |
| CF-8 | Production refund-event subscription | Cashfree + Owner | Event present; refund scope approved |
| CF-9 | Refund test and ledger finalization | Owner + Cashfree | Amount/gateway/order match; seller-order refund linked; no real refund without separate approval |
| CF-10 | Seller KYC and vendor/tenant mapping for every selling tenant | Cashfree + Owner | Each active seller mapped and confirmed |
| CF-11 | Settlement proof and idempotency-key enforcement | Cashfree + Cloudflare | Settlement idempotency visible; no duplicate rows |
| CF-12 | Easy Split status and one provider-validated split if enabled | Cashfree | Status explicit; no assumed activation |
| CF-13 | RiskShield activation/terms decision | Owner + Cashfree | If inactive, disclosure remains `enabled=false`, `terms=UNKNOWN`, owner decision required |
| CF-14 | Dispute-handling evidence | Cashfree | Provider event/process reference |

## 7. Cloudflare evidence checklist

No Cloudflare write, export, database, DNS, secret or deployment action was performed.

| # | Required evidence | Supplier | Acceptance |
|---:|---|---|---|
| CL-1 | Named operator identity and account/zone/project access confirmation | Owner + Cloudflare | Authority recorded; no shared/anonymous access |
| CL-2 | Read-only Production D1 binding recheck | Operator | `vijay-visuals-marketplace`, ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`, binding `DB`; no row content printed |
| CL-3 | Full Production D1 export | Operator | Approved `--remote` export to approved secure path; UTC timestamp recorded |
| CL-4 | SHA-256 custody record | Hash recorder + custodian | Full checksum recorded; mismatch stops the drill |
| CL-5 | Secure storage controls | Custodian + provider | Path, ACL principals, encryption-at-rest, sync exclusion, retention, deletion owner/date |
| CL-6 | Disposable restore database | Operator + Cloudflare | Exact drill name in APAC; never Production name/ID or `--env production` |
| CL-7 | Isolated restore evidence | Operator + observer | Restore log tied only to disposable DB |
| CL-8 | Post-restore verification | Operator + observer | Table counts, ledger, required objects, representative non-PII counts; no invented PASS |
| CL-9 | Disposable deletion evidence | Owner + Cloudflare | Separate cleanup approval; deletion timestamp and confirmation |
| CL-10 | Wildcard DNS/TLS and custom-hostname proof | Owner + Cloudflare | Exact approved hostnames; DNS records, certificate, SSL mode and HTTPS probes PASS |
| CL-11 | Deployed secrets/config names and health booleans | Cloudflare | Names/status only; no values |
| CL-12 | Approved Production deployment of audited commit `717f7e9` | Owner + Cloudflare | Separate A-17 authorization; deployment ID and build source recorded |
| CL-13 | Post-deployment smoke/runtime QA | Operator + observer | Public routes, marketplace/builder, Owner dashboard, error handling; no local-only claim |
| CL-14 | Accessibility/performance evidence | Live QA owner | Lighthouse/axe/load/real-device results on final deployed build |

## 7A. Production configuration checklist

| # | Configuration item | Local evidence | Remaining gate |
|---:|---|---|---|
| PC-1 | Production D1 identity and binding | `vijay-visuals-marketplace`, ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`, binding `DB`, read-only evidence | Cloudflare read-only recheck C-01 |
| PC-2 | Production/Preview migration-directory separation | Worktree patch validated; Production → `cloudflare/d1/production`, Preview → `cloudflare/d1/migrations` | Owner promotion A-02 |
| PC-3 | Cashfree-only gateway | Local architecture/security suites PASS; no Razorpay activation introduced | Cashfree Live decision A-12/A-13 |
| PC-4 | Legacy Razorpay secret-name removal | Names identified; values never read | Owner + Cloudflare A-04 |
| PC-5 | Primary `.env` hygiene | File untouched; values not read | Owner disposition A-05 |
| PC-6 | Owner singleton identity | Prepared `0031` contains one exact identity pair; owner confirmation required | A-06 |
| PC-7 | Verified-email policy | Payment path guard verified locally | Global policy decision A-07 |
| PC-8 | GST, SKU/pricing, refund/cancellation text | Local formula, schedule and fail-closed checkout verified | A-08–A-11 |
| PC-9 | Deployed secrets/config | Secret names only; health endpoints expose booleans/statuses | Cloudflare CL-11 |
| PC-10 | Approved source and deployment | Audited commit `717f7e9`; no new deployment ID | A-17 / G-01 / G-12 |
| PC-11 | Monitoring and alerting | Log redaction and error-handling local checks PASS | Deployed monitoring verification CL-13 |

## 7B. Webhook configuration and verification checklist

| # | Check | Local evidence | Remaining gate |
|---:|---|---|---|
| WH-1 | Production webhook URL and signing secret name | Names only; no value exposed | Cloudflare + Cashfree CF-5 |
| WH-2 | HMAC signature enforcement | `test:cashfree-security` `36 PASSED`, `test:webhooks` `16 passed` | Deployed replay proof |
| WH-3 | Timestamp freshness | `test:cashfree-webhook-freshness` `11 passed` | Deployed signed event |
| WH-4 | Replay idempotency | Freshness suite confirms one ledger row for replay | CF-7 |
| WH-5 | Refund-event subscription | Local refund guards PASS | CF-8 provider configuration |
| WH-6 | Seller-order refund finalization | RV1-06 PASS locally | CF-9 Live refund proof |
| WH-7 | No PII or secret value in webhook logs | Local redaction suites PASS | Deployed log review CL-11 |

## 7C. DNS, custom domain and SSL checklist

| # | Check | Local evidence | Remaining gate |
|---:|---|---|---|
| DS-1 | Domain middleware fails closed for inactive/unverified domains | `test:admin-domains` `24` PASS locally | Live custom-hostname state |
| DS-2 | Exact approved wildcard and custom hostnames | None invented; owner must supply exact list | A-16 |
| DS-3 | DNS records and wildcard certificate | Probe `launch-gate-probe.vijayvisuals.in` does not resolve | Cloudflare CL-10 |
| DS-4 | HTTPS/custom-hostname SSL status | No live SSL proof | CL-10 |
| DS-5 | White-label storefront verification | Local white-label suites and visual QA PASS | G-05 live proof |

## 7D. GST, pricing, refund and cancellation policies

| # | Check | Local evidence | Remaining gate |
|---:|---|---|---|
| GP-1 | 36-template schedule | `11/11`, 36 unique SKUs, total `₹73,964`, no D1 write | A-09 activation |
| GP-2 | Package GST formula | 11 plans at `18%`; client mirrors server formula | A-08 legal applicability |
| GP-3 | Refund/cancellation fail-closed checkout | `refundPolicyApproved=false`; checkout visibly blocked | A-10/A-11 |
| GP-4 | Customer UX clarity | `test:customer-experience` `27 passed`; bounds and disclosures verified | Final policy text |
| GP-5 | Invoice/tax display wording | Local source checks PASS | Owner/legal approval |

## 7E. Security, accessibility, performance, monitoring and backup procedures

| # | Check | Local evidence | Remaining gate |
|---:|---|---|---|
| SP-1 | Security regressions | `10 passed`, `12 checks PASSED`, Cashfree security `36 PASSED` | Deployed config/secrets CL-11 |
| SP-2 | Role and tenant isolation | Role lockdown `47`, business owner `109`, delivery suites PASS | Live matrix G-03/G-04/G-06 |
| SP-3 | Responsive visual QA | `36/36` templates × `5` widths PASS | Live QA |
| SP-4 | Accessibility and performance | No formal axe/Lighthouse/load evidence | G-11 / CL-14 |
| SP-5 | Monitoring and error handling | Local redaction/error checks PASS | Deployed runtime G-12/CL-13 |
| SP-6 | Backup/export and SHA-256 custody | Procedure defined; no export executed | O-01/O-03, C-02/C-03 |
| SP-7 | Disposable restore drill | Procedure and naming rule defined; no DB created | O-04/O-05, C-04/C-05 |
| SP-8 | Cleanup/deletion | Separate approval required; no deletion performed | O-06, C-06 |
| SP-9 | Rollback coverage | Dedicated SQL only for subset; destructive steps need snapshot rollback | A-03 |
| SP-10 | No automatic migration/deploy after restore | O-09 acknowledges migration as a later gate | A-17 and separate migration approval |

## 8. Remaining 29 items mapped to owner/provider

| Item(s) | Exact owner/provider | Status |
|---|---|---|
| RF-01, RF-02, RF-05 | Owner + Cloudflare/D1 reviewer — migration chain, schema objects, duplicate-key/backfill and rollback approval | FAIL |
| RF-03, RF-04 | Owner — promotion of protected binding patch and `0031`/rollback artifacts | FAIL |
| RF-06 | Owner + source/schema authority — table-name reconciliation | FAIL |
| RF-07 | Cashfree + Owner — refund-event subscription | FAIL |
| RF-08, RF-11 | Owner/legal — refund policy and global verified-email policy | FAIL |
| RF-09 | Cashfree — seller KYC/vendor mapping | FAIL |
| RF-10 | Owner — `.env` hygiene disposition; no values read | FAIL |
| G-01, G-12 | Owner + Cloudflare Pages — deployment authorization and post-deploy runtime verification | BLOCKED |
| G-02, G-08, G-09 | Owner/legal — SKU/pricing, GST, policies/contact | BLOCKED |
| G-03 | Owner + Supabase admin — owner singleton identity/session | BLOCKED |
| G-04 | Owner + Supabase admin — live role matrix | BLOCKED |
| G-05 | Owner + Cloudflare — DNS/TLS/custom hostname | BLOCKED |
| G-06 | Owner + Cloudflare/Supabase — two fixtures, PII proof, erasure decision | BLOCKED |
| G-07 | Cashfree + Owner — Live payment/refund/settlement/replay | BLOCKED |
| G-10 | Cloudflare/provider — runtime secrets and replay verification | BLOCKED |
| G-11 | Live QA owner — accessibility/performance | BLOCKED |
| C-01 | Cloudflare read-only operator — binding recheck | BLOCKED |
| C-02, C-04, C-05, C-06 | Owner + Cloudflare — export, disposable DB, restore verification, deletion | BLOCKED |
| C-03 | Cloudflare/storage provider — ACL and encryption | BLOCKED |

## 9. What does not count as closure

- Prepared migration SQL, prepared binding patch, rollback files or read-only inventory output.
- Local/mocked security, payment, role, tenant, template, pricing or visual QA PASS results.
- Blank decision templates, placeholder signatures or unsigned checklists.
- Prior-baseline Production deployment ID `951fe1cb-3be9-44a9-88ce-2f90bf611734`; it belongs to source `5d63392` on `master`, not audited commit `717f7e9`.
- The pre-existing public URL `https://vijay-visuals-site.pages.dev/`; the audited build was not verified there.
- Any claim of KYC, Live payment, refund, payout, OTP/email delivery, DNS/TLS or post-deployment QA without provider evidence.

## 10. Single highest-priority next action

Obtain the genuinely owner-signed `reports/stage-4-owner-approval-form.md` for O-01–O-09 with every bracketed field completed. That is the first gate for the verified Production export, SHA-256 custody and isolated restore drill; until it exists, all external actions remain stopped and the verdict remains **NOT READY**.
