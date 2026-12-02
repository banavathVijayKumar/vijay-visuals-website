# VIJAY VISUALS — Final Launch Blocker Closure Plan

**Date:** 2026-11-30  
**Scope:** Documentation and consolidation only. Local/Preview audit only. This plan is **not executed**.  
**Project:** `D:\VIJAY_VISUALS_PROJECTS\vvv`  
**Branch:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**HEAD:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`  
**Master:** `36177bcf277edd46e3cd116035db21c4c6577aa3`  
**Baseline preserved:** `193` existing uncommitted entries, `0` staged.  
**Production launch decision:** **NOT READY — DO NOT LAUNCH / DO NOT ACTIVATE / DO NOT DEPLOY.**

This plan distinguishes **technical evidence** from **legal/provider readiness**. Local PASS evidence is not Production authorization, signed governance, provider approval, or Live payment truth.

No launch percentage is estimated. The only evidence-based counts used below are direct report counts such as `0/26` signed O/A records and the readiness checker's `12 PASS`, `11 FAIL`, `18 BLOCKED`, `9 NOT EXECUTED`.

---

## 1. Reports read and reconciled

| Report | Key facts carried into this plan |
| --- | --- |
| `reports/OWNER-DECISIONS-CHECKLIST-TE-EN.md` | `0/26` signed: O-01–O-09 `0/9`, A-01–A-17 `0/17`. Readiness checker: `localReady=true`, `productionLaunchReady=false`, prep `12 PASS / 0 FAIL`, launch `0 PASS / 11 FAIL / 18 BLOCKED`, `9` action groups NOT EXECUTED. B1–B19 register and O/A record meanings. |
| `reports/GST-UNREGISTERED-PREVIEW-ONLY-CA-REVIEW.md` | GST default `NOT_REGISTERED`; no automatic 18%; platform/tenant isolation local implementation complete; 18 CA questions open; no GST status unlocks payment, webhook trust, entitlement, Live, or payouts. |
| `reports/GST-FULL-PREVIEW-SAFETY-AUDIT.md` | GST local audit `13 PASS / 0 unresolved local FAIL`; local 0031 migration/rollback fixed and verified; browser QA `36/36` templates across 5 widths; authenticated dashboard matrices remain PENDING; B1–B19 remain open. |
| `reports/DIRECT-SELLER-PAYMENT-ARCHITECTURE-AUDIT.md` | Direct-to-seller default routing not implemented; global Cashfree destination found; Cashfree ticket `9083076` **REJECTED — current LOB ineligible**; no reapplication/circumvention; Razorpay Live **PENDING**; seller-owned gateway architecture separate and PENDING; local refund falsification defect fixed. |
| `reports/SELLER-OWNED-PAYMENT-REMEDIATION.md` | Storefront global Cashfree path removed locally; seller-owned migration/guard added but hard-disabled; COD/UPI retained; no fake split/payout/settlement; B1–B19 and `0/26` remain open. |
| `reports/SELLER-PAYMENT-PREVIEW-VERIFICATION.md` | Local/Preview verification scoped **PASS**: 25 suites / 591 PASS assertions / 0 FAIL; runtime probes `13 PASS / 0 FAIL`; migration 0032 rollback/apply clean; production/Live **BLOCKED**. |

### 1.1 Controlling status facts

| Fact | Current status |
| --- | --- |
| Local preparation | **PASS only as local preparation** — `12/12` prep checks; 25 suites / 591 PASS assertions |
| Production launch readiness | **BLOCKED** — `productionLaunchReady=false`; B1–B19 open |
| Signed Ownership/Approval records | **PENDING — `0/26 signed`**; no record approved |
| Separate execution authorization | **PENDING — none available** |
| Cashfree ticket `9083076` | **REJECTED — current LOB ineligible**; no reapplication or circumvention |
| Cashfree platform/storefront checkout | **DISABLED / fail-closed locally**; Production parity unverified |
| Razorpay Live approval | **PENDING** until written provider confirmation |
| Seller-owned direct gateway | **PENDING external design/approval**; local adapter hard-disabled |
| GST / legal / TCS / invoice determinations | **PENDING CA/legal** |
| Production parity of audited source `717f7e9` | **UNVERIFIED**; no deploy performed |

---

## 2. Reconciliation: what is removed from the pending list, and what remains

Items below are removed **only** from the pending technical-action list. They are not treated as Production launch closure.

| Removed from pending action list | Evidence | Still pending / blocked |
| --- | --- | --- |
| Implement GST-unregistered fail-closed behavior and local migration 0031 | GST reports: defaults `NOT_REGISTERED`, no automatic 18%, local tests PASS, isolated local D1 apply/rollback/reapply PASS | CA answers, Production migration, protected-path promotion |
| Fix 0031 rollback marker, local Vite CSP preamble, architecture allowlist mismatch, and visual-QA harness lifetime | `GST-FULL-PREVIEW-SAFETY-AUDIT.md` §6: all fixed/verified locally | No Production action is implied |
| Remove storefront global Cashfree path and add seller-owned fail-closed guards | `SELLER-OWNED-PAYMENT-REMEDIATION.md` and `SELLER-PAYMENT-PREVIEW-VERIFICATION.md` | Production parity, provider approval, seller credentials, signed approval |
| Fix manual owner refund status falsification | `DIRECT-SELLER-PAYMENT-ARCHITECTURE-AUDIT.md`: `409 VERIFIED_REFUND_REQUIRED` and regression PASS | Live refund truth remains untested |
| Re-run local regression/lint/build as a generic pending task | Latest verification: 25 suites / 591 PASS, lint/build/diff-check PASS | Must be rerun only if source changes again |
| Follow up old Cashfree ticket `9057159` as controlling authority | Later report records `9083076` **REJECTED** as controlling; no duplicate ticket/reapply | Any new provider path requires a fresh Owner decision; no circumvention |
| Generic “implement seller-owned gateway” task | Migration 0032 and `_sellerGateway.ts` exist locally and are hard-disabled | Provider/legal design, per-seller account proof, and enabling decision remain PENDING |

**Not removed:** B1–B19, any O/A signature, CA answers, provider written approvals, Production migration/backup/deploy/QA, DNS/TLS activation, Live payment test, and seller account verification.

---

## 3. Blocker categories

Primary lane assigned for planning; most blockers have secondary dependencies listed in §4.

| Lane | Meaning | B-blockers primarily assigned |
| --- | --- | --- |
| **A — Owner decisions** | Signed business decision or execution authorization in the restricted change system | B1, B2, B16, B17, B18 |
| **B — CA/legal confirmation** | Tax, legal entity, invoice, policy wording, refund terms, e-commerce/TCS determination | B8; cross-cutting CA-Q1–CA-Q18 from GST reports |
| **C — Payment provider approvals** | Written provider status, merchant/KYC/bank/Live/seller-account proof | B6, B7, B9, B10 |
| **D — Technical work** | Local/Preview implementation, migration design, identity/isolation proof, DNS/TLS proof preparation | B3, B4, B5, B11, B12, B13, B19 |
| **E — Production authorization** | Authorized deploy, controlled change window, post-deploy QA, rollback execution authority | B14, B15; secondary on B5/B13 |

---

## 4. B1–B19 closure register

Status values are the current report-backed statuses. None of these are closed by local PASS evidence alone.

| ID | Lane | Current status | Exact action required | Responsible party | Evidence needed to close | Dependencies | Risk if skipped |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **B1** | A | **PENDING** — `0/26` signed | Sign all O-01–O-09 and A-01–A-17 in the restricted change system with real name, authority, decision, timestamp/TZ, scope/evidence ID, operator, observer, change window, evidence location, stop conditions | Owner / governance custodian | 26 genuinely signed records; no bracketed placeholders; single image reference not counted as 26 | None — first gate | Unauthorized action; no proof of who approved which scope |
| **B2** | A | **PENDING** | Issue separate written execution authorization for deploy, migration, export, disposable restore/cleanup, DNS/TLS and any Live test | Owner / change authority | Authorization naming operator, observer, change window, scope, rollback and stop conditions | B1; specific A/O records | Decision mistaken for permission to execute |
| **B3** | D | **FAIL / BLOCKED** | Review and authorize the prepared 15-file D1 gap set, duplicate-key/backfill review, table-name reconciliation and rollback strategy | Owner + Cloudflare/D1 reviewer | Signed A-03/A-01; authenticated Production binding recheck; reviewed DDL and rollback; change window | B1, B2, B5, A-01, A-03 | Schema/data corruption, duplicate keys, failed writes, no rollback |
| **B4** | D | **FAIL / PENDING** | Promote validated `wrangler.toml` binding patch and Production-only `0031`/rollback artifacts through approved review | Owner + Cloudflare admin | Signed A-02; promotion record; confirmation that protected paths point to intended migrations | B1, B3 | Deploy uses wrong migration directory or omits audited artifacts |
| **B5** | D | **BLOCKED / PENDING** | Perform one authorized full `--remote` Production D1 export, SHA-256 custody, disposable DB restore drill and cleanup | Owner + Cloudflare admin + evidence custodian | O-01–O-09 signed; export path/ACL/encryption/retention proof; hash record; disposable DB name; restore log; deletion proof | B1, B2, O-01–O-09 | No recovery path, sensitive export exposure, wrong-target restore |
| **B6** | C | **FAIL / BLOCKED** — controlling Cashfree ticket `9083076` **REJECTED** | Obtain written provider status only for any newly approved compliant path. Do **not** reapply, reopen, switch entity, or circumvent rejected application. Obtain written Razorpay Live/website-review status separately | Owner + Cashfree/Razorpay provider | Written provider status: approval/rejection, KYC, bank, numeric limits, Live activation/review. No keys/OTP/bank data | B1, B2, B10, A-12 | Live checkout fails, funds do not settle, unsupported legal claim |
| **B7** | C | **BLOCKED** | Authorize and later execute one controlled low-value Live payment test after provider approval, with replay, ledger and settlement evidence | Owner + Live QA owner + provider | A-12; named performer; stop conditions; provider capture; idempotent replay; settlement/reconciliation proof | B1, B2, B6, B14, B15 | Real customer money accepted without settlement or replay proof |
| **B8** | B | **FAIL / PENDING** | Finalize refund/cancellation policy, legal entity, registered address, GSTIN if applicable, grievance contact, refund windows and effective date; then authorize checkout flag change | Owner + CA/legal | A-10 signed; final policy text; legal identity/contact evidence; CA/legal review | B1, A-08, A-09, A-11 | Non-compliant terms, disputed refunds, removal of only checkout gate |
| **B9** | C | **FAIL / BLOCKED** | Decide refund-event scope and only then subscribe `REFUND_STATUS_WEBHOOK` / `AUTO_REFUND_STATUS_WEBHOOK`; confirm signing-key identity, never value | Owner + Cashfree provider | A-13 refund-scope decision; provider event subscription status; signing-key identity confirmation | B1, B8, B6 | Missed/double refunds, ledger mismatch, no audit trail |
| **B10** | C | **BLOCKED** | Verify per-seller vendor mapping, Easy Split decision, settlement route, RiskShield terms, dispute owner/process and KYC/bank/UPI status | Owner + provider + CA/legal | A-13; provider-validated seller mapping; split activation or documented non-use; RiskShield status/terms; dispute process | B1, B6, B8, B9 | Wrong seller attribution, stuck payouts, chargeback gaps |
| **B11** | D | **FAIL / BLOCKED** | Recheck live Supabase identity, Owner singleton, roles, RLS and grants; harden `TRUNCATE` grants; execute approved OTP/session matrix | Owner + Supabase admin | A-06, A-14; read-only identity/grants evidence; OTP/session matrix results; grant-change approval | B1, B2, A-06, A-14 | Unauthorized role access, data deletion via grants, failed Owner login |
| **B12** | D | **BLOCKED** | Run two-tenant authenticated isolation, role, PII and erasure matrix with approved synthetic fixtures | Owner + Engineering + Supabase/Cloudflare controlled access | A-15; two approved tenants; OTP destinations; role matrix; PII/erasure/cleanup evidence | B1, B2, B11, A-15 | Cross-tenant exposure, unverified erasure, role escalation |
| **B13** | D/E | **BLOCKED** | Approve hostname list and DNS/TLS/custom-hostname plan; verify certificate/HTTPS before white-label launch | Owner + Cloudflare/DNS admin | A-16; approved hostnames; DNS/TLS owner; certificate and HTTPS proof; change window | B1, B2, B14 | Broken branded sites, HTTPS errors, trust loss |
| **B14** | E | **BLOCKED** | Deploy audited commit `717f7e9` only after all gates pass; do not deploy master/old baseline | Owner + Cloudflare Pages admin | A-17; audited commit ID; branch/source; operator/observer; change window; rollback/stop conditions | B1–B13, B15 planning | Production runs code without fail-closed gates |
| **B15** | E | **BLOCKED** | Execute post-deploy smoke, runtime security-header/secret-name verification, accessibility, performance, load, real-device, error-path and signed replay QA | Owner + Live QA owner | A-17 post-deploy scope; smoke checklist; axe/Lighthouse/load/device reports; error-path and replay evidence | B14 | Broken routes, inaccessible UI, poor performance, missed errors |
| **B16** | A | **FAIL / PENDING** | Decide disposition of primary `.env` and exact legacy Razorpay secret **names**; values were not read | Owner + Cloudflare admin | A-04/A-05 signed; Cloudflare secret-name status only; no values in repository | B1 | Unknown secret surface, misconfiguration, accidental exposure |
| **B17** | A | **PENDING** | Decide global verified-email enforcement vs money/entitlement-route-only policy | Owner + CA/legal | A-07 signed policy wording and effective scope | B1 | Unverified accounts gain sensitive access or legitimate users locked out |
| **B18** | A/B | **BLOCKED / PENDING** | Approve exact SKU/price set, GST applicability/tax display/invoice formula, then checkout enablement | Owner + CA/legal | A-08, A-09, A-11 signed; final SKU/price schedule; GST determination; checklist proving A-08/A-09/A-10 before A-11 | B1, B8, CA answers | Wrong tax, wrong prices, misleading invoices, checkout with no active SKU |
| **B19** | D | **FAIL / BLOCKED** | Review and authorize a schema migration widening `vv_users.role` CHECK, or formally accept canonical-role mirror limitation | Owner + D1 reviewer | Reviewed migration/rollback; DDL review evidence; explicit authorization; no automatic role promotion | B1, B2, B3 | Silent write failures, wrong D1 role mirror, misleading dashboards |

---

## 5. O-01–O-09 / A-01–A-17 reconciliation

All records remain **PENDING — Owner selections not available**. No approval is inferred from this plan.

| ID | Maps to | Exact action | Responsible party | Evidence needed to close | Dependencies | Risk if skipped | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **O-01** | B5 | Authorize one full `--remote` Production D1 export to approved secure path | Owner + Cloudflare admin | Signed record with export scope/path/operator/observer/window | B1, B2 | Sensitive data exposed or wrong export target | **PENDING** |
| **O-02** | B5 | Approve storage path, ACL, encryption at rest, sync exclusion, retention | Owner + storage custodian | Signed storage-control evidence | O-01 | Unprotected backup | **PENDING** |
| **O-03** | B5 | Approve SHA-256 calculation and restricted custody record | Owner + evidence custodian | Signed hash/custody ID; no export contents | O-01, O-02 | No integrity proof | **PENDING** |
| **O-04** | B5 | Authorize one disposable D1 in `apac`, never `--env production` | Owner + Cloudflare admin | Signed disposable DB name/target proof | O-01 | Wrong-target restore | **PENDING** |
| **O-05** | B5 | Authorize restore into disposable DB only | Owner + Cloudflare admin | Signed restore target and operator/window | O-04 | Production overwrite | **PENDING** |
| **O-06** | B5 | Authorize disposable DB deletion after evidence capture | Owner + Cloudflare admin | Signed cleanup approval and deletion log | O-05 | Premature evidence deletion or lingering data | **PENDING** |
| **O-07** | B5, B2 | Name operator, observer, change window and time zone | Owner | Signed names/window/TZ | B1 | Unaccounted execution | **PENDING** |
| **O-08** | B5 | Assign retention owner, deletion date and evidence custodian | Owner | Signed custody/retention record | O-02, O-03 | No ownership of evidence | **PENDING** |
| **O-09** | B3/B5 | Acknowledge migration as a later, separate gate | Owner | Signed record separating backup drill from migration | O-01–O-08 | Backup success misread as migration approval | **PENDING** |
| **A-01** | B3 | Accept reconciled D1 baseline after authenticated recheck | Owner + Cloudflare admin | Signed baseline reconciliation evidence | B5, O-01–O-09 | Migrations based on stale schema | **PENDING** |
| **A-02** | B4 | Promote protected binding patch and `0031`/rollback artifacts | Owner + Cloudflare admin | Signed promotion record | A-01 | Wrong binding/migration path | **PENDING** |
| **A-03** | B3 | Approve 15-file gap set, duplicate-key checks, rollback strategy | Owner + D1 reviewer | Signed migration review and rollback | A-01, A-02, O-09 | Schema/data corruption | **PENDING** |
| **A-04** | B16 | Remove exact legacy Razorpay secret **names** only | Owner + Cloudflare admin | Signed name list and Cloudflare status confirmation; no values | B1 | Accidental secret exposure | **PENDING** |
| **A-05** | B16 | Decide primary `.env` disposition; values not read | Owner | Signed leave/restrict/rotate/remove disposition | B1 | Unknown secret surface | **PENDING** |
| **A-06** | B11 | Confirm exact Owner singleton identity used by `0031` | Owner + Supabase/Cloudflare admin | Signed identity mapping; no PII in report | B1 | Wrong Owner grant | **PENDING** |
| **A-07** | B17 | Decide global vs money-path-only verified-email policy | Owner + legal | Signed policy scope | B1 | Lockout or insufficient verification | **PENDING** |
| **A-08** | B18, B8 | Decide GST applicability, tax display and invoice formula | Owner + CA/legal | Signed CA-backed determination | CA answers | Incorrect tax/invoice | **PENDING** |
| **A-09** | B18 | Activate exact SKU/pricing set | Owner | Signed SKU/price schedule | A-08 | Wrong charges | **PENDING** |
| **A-10** | B8 | Finalize refund/cancellation policy and contact text | Owner + legal | Signed final policy/contact evidence | A-08 | Non-compliant terms | **PENDING** |
| **A-11** | B18 | Authorize checkout enablement only after A-08/A-09/A-10 | Owner | Signed checklist proving prerequisite order | A-08, A-09, A-10 | Premature money collection | **PENDING** |
| **A-12** | B6, B7 | Decide Cashfree Live/low-value test plan and Razorpay status request | Owner | Signed test plan; written provider status; no credentials | B6, B1, B2 | Unsupported real-money test | **PENDING** |
| **A-13** | B9, B10 | Decide refund scope, settlement, Easy Split, RiskShield and seller KYC rules | Owner + provider + legal | Signed decisions and provider identity/status evidence | B8, B6 | Wrong refunds/payouts/disputes | **PENDING** |
| **A-14** | B11 | Approve read-only access and controlled Preview session matrix | Owner + Supabase admin | Signed named accounts/destinations and matrix results | B1, B2 | Unverified sessions/grants | **PENDING** |
| **A-15** | B12 | Approve two synthetic Preview tenants, PII/erasure/cleanup | Owner | Signed fixtures, OTP destinations, cleanup evidence | B1, B11 | Cross-tenant/PII gap | **PENDING** |
| **A-16** | B13 | Approve wildcard DNS/TLS/custom-hostname activation | Owner + DNS admin | Signed hostname list, certificate/HTTPS evidence | B1, B2 | Broken branded domains | **PENDING** |
| **A-17** | B14, B15 | Authorize final Production deployment and post-deploy QA | Owner + Cloudflare admin + QA owner | Signed deploy scope, commit, operator/observer/window, rollback and QA evidence | B1–B13 | Unauthorized or unvalidated Production release | **PENDING** |

---

## 6. CA / legal confirmation workstream — lane B

These questions are carried from the GST/seller-payment reports. No answer is assumed here.

| CA group | Questions from reports | Exact action | Responsible party | Evidence needed to close | Risk if skipped | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Registration applicability | CA-Q1–Q3, CA-Q9–Q15 from GST reports and seller CA questions 1, 15 | Determine Section 24 applicability, effective date, unregistered treatment, SAC/HSN, rate if registered, seller evidence/GSTIN verification | CA/legal adviser | Written CA opinion with statutory basis and effective dates | Wrong registration/tax collection or false invoices | **PENDING** |
| E-commerce/TCS | CA-Q4–Q8, CA-Q16–Q17; seller CA questions 2–4 | Determine whether Vijay Visuals is an e-commerce operator, Section 52/TCS rate/base, GSTR-8 owner, reconciliation with zero commission/pending settlement, direct UPI/COD treatment | CA/legal adviser | Written CA opinion plus reconciliation design | TCS/GSTR-8 non-compliance, unprovable audit trail | **PENDING** |
| Documents and historical records | CA-Q10–Q12; seller CA questions 5–9, 11–12 | Decide invoice/receipt wording, series, GSTIN placement, commercial vs tax invoice, registered-seller price display, historical 18% treatment, snapshot key reconciliation, COD/UPI wording | CA/legal adviser + Owner | Written determinations; approved display/test evidence | Misleading totals, false tax invoices, weak audit trail | **PENDING** |
| Seller-owned model | Seller CA questions 10, 14 | Decide how Vijay Visuals charges package/template fees without default receipt of seller proceeds, and what settlement/TCS trail applies | CA/legal adviser + Owner | Written legal/tax design; no account circumvention | Incorrect recipient identity or operator obligations assumed away | **PENDING** |

---

## 7. Payment provider approvals — lane C

| Provider item | Current status | Exact action | Responsible party | Evidence needed to close | Dependencies | Risk if skipped | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Cashfree `9083076` | **REJECTED — current LOB ineligible** | Acknowledge rejection as controlling; do not reapply, reopen, switch entity or bypass. Any future path requires a new Owner decision | Owner + provider | Written provider status for any new compliant application path; rejection retained in evidence | B1, B2 | Unauthorized circumvention; invalid Live assumption | **BLOCKED** |
| Cashfree platform checkout | Disabled by refund/readiness gates | Keep disabled until A-10/A-11 and written provider approval exist | Owner + Engineering | Final policy, A-11, provider written status | B8, B18, B6 | Premature checkout | **BLOCKED** |
| Cashfree storefront proceeds | Removed/fail-closed locally | Keep global fallback blocked; seller-owned path stays disabled until separate approval | Owner + provider | Seller account proof, webhook ownership, refund/dispute owner, written approval | B10, B6 | False paid state or wrong merchant identity | **BLOCKED** |
| Razorpay Live | **PENDING** written confirmation | Request written Live activation/website-review status; do not assume approval | Owner + Razorpay | Written provider confirmation; no keys/cookies/OTP in repository | B1, B2 | Live payment failure or unauthorised use | **BLOCKED** |
| Seller-owned direct gateway | Separate PENDING design | Define per-seller provider account, legal owner, KYC/bank/UPI proof, webhook signing identity, refund/dispute ownership and platform-fee mechanics | Owner + CA/legal + provider | Approved design plus per-seller written provider evidence | CA answers, B1, B6 | Wrong recipient, unsupported payouts, compliance gap | **PENDING** |
| Easy Split / RiskShield / settlements | Not activated / unresolved | Decide activation or documented non-use; obtain provider terms/status | Owner + provider | Split status, RiskShield terms, settlement route, dispute process | A-13, B9, B10 | Stuck/incorrect payouts and disputes | **BLOCKED** |

---

## 8. Technical work that does not require Production access

These are preparation tasks only. They must not enable payments, change Production, or mark approvals.

| Task | Current status | Exact local action | Responsible party | Evidence to finish | Dependencies |
| --- | --- | --- | --- | --- | --- |
| Preserve working tree and protected paths | **PASS** | Keep 193 baseline entries, 0 staged; add only this plan file | Engineering | Status/hash comparison | None |
| Local fail-closed payment regression suites | **PASS** | Do not rerun unless source changes; if changed, rerun relevant suites, lint, build, diff-check | Engineering | Test logs and exit codes | Source change |
| Registered-seller storefront GST display | **PENDING local fix** | Show buyer-visible inclusive/exclusive amount consistent with server gateway total after CA wording decision | Engineering + CA | Local test and browser evidence | CA answer on display wording |
| Stale “Tax Invoice” labels for unregistered documents | **PENDING local fix** | Correct remaining labels to commercial document wording after CA confirmation | Engineering + CA | Source assertion + local UI evidence | CA answer |
| GST snapshot key reconciliation | **PENDING local fix** | Align flat platform note keys with canonical snapshot parser keys without rewriting history | Engineering | Local regression evidence | CA/Owner decision on historical records |
| `cashfreeOnlineReady` semantics | **PENDING decision then local fix** | Relabel or scope so it never implies seller approval | Owner + Engineering | Signed wording decision + local test | A-07/A-13 as relevant |
| Razorpay signed Preview webhook residual | **PENDING** | Add amount/currency/provider recheck for legacy rows before any Paid transition, if approved for the chosen provider path | Engineering + provider decision | Local regression + provider written status | B6/Razorpay status |
| Ownership/legal recipient audit trail | **PENDING** | Prepare evidence design proving Vijay Visuals receives only package/template fees in any approved seller-owned model | Owner + CA + Engineering | Written legal design + local source evidence | CA seller-owned answer |
| O/A approval packet | **PREPARED ONLY** | Keep templates unsigned; supply records in restricted change system | Owner / governance custodian | 26 signed records | None |
| Migration/binding/backup/QA checklists | **PREPARED ONLY** | Keep local artifacts unchanged; no remote/DNS/secret/payment action | Engineering | Review-ready packet | Owner authorization |

---

## 9. Production authorization gates — lane E

| Gate | Current status | Required authorization | Evidence before execution | Risk if skipped |
| --- | --- | --- | --- | --- |
| Backup/restore drill | **BLOCKED** | O-01–O-09 + separate execution authorization | Export, hash, disposable restore, cleanup evidence | No rollback |
| Migration apply | **BLOCKED** | A-01/A-03 + D1 reviewer + separate window | Reviewed DDL, duplicate-key checks, rollback | Schema/data corruption |
| Protected binding promotion | **BLOCKED** | A-02 | Promotion record | Wrong migration path |
| Supabase grants/OTP/tenant matrix | **BLOCKED** | A-06/A-14/A-15 | Read-only checks, approved sessions, role matrix, cleanup | Role/PII/isolation failures |
| DNS/TLS activation | **BLOCKED** | A-16 | Hostnames, certificates, HTTPS proof | Broken branded domains |
| Production deploy | **BLOCKED** | A-17 | Audited commit, operator/observer/window, rollback | Unaudited source in Production |
| Post-deploy QA | **BLOCKED** | A-17 QA scope | Smoke/security/a11y/perf/replay evidence | User-facing failures |
| Low-value Live payment | **BLOCKED** | A-12 + provider approval | Capture/replay/settlement evidence | Real-money loss or false success |

---

## 10. Shortest safe path to launch

Execution is **not** authorized by this plan. This is the minimum safe sequence if the Owner later supplies evidence and separate execution authorization.

1. **Gate 0 — paperwork first, no Production access.** Obtain all 26 genuinely signed O/A records plus separate execution authorization. Current state: `0/26` signed; no execution authorization.
2. **Gate 1 — legal and provider truth.** Obtain CA answers for Section 24/52, TCS/GSTR-8, invoice identity, registered-seller display and historical records. Obtain Cashfree controlling status acknowledgement (`9083076` REJECTED, no reapplication/circumvention) and written Razorpay Live status. Finalize refund policy, legal entity/address/GSTIN if applicable, grievance contact, SKU/pricing and checked enablement order.
3. **Gate 2 — decision-gated local fixes.** Apply only the non-Production fixes in §8 that are now determined; rerun local suites, lint, build and diff-check. Do not enable checkout or deploy.
4. **Gate 3 — Cloudflare/Supabase safety.** With signed O/A and execution authorization: authenticated binding recheck, full D1 export/hash custody, disposable restore drill and cleanup, reviewed migrations, role-constraint decision, Supabase grant hardening, two-tenant matrix, DNS/TLS proof.
5. **Gate 4 — authorized Production release.** Deploy audited `717f7e9` under A-17 with rollback and stop conditions; perform post-deploy smoke/runtime/security/a11y/performance/error-path QA.
6. **Gate 5 — Live payment proof.** Only after provider approval and A-12, perform one separately authorized low-value Live test with replay, ledger, settlement and reconciliation evidence.
7. **Gate 6 — launch decision.** Launch only after every above gate has dated evidence. No launch percentage is inferred; the decision is binary and evidence-gated.

Tasks that do not require Production access are steps 1–3 and should be prioritized now. Steps 4–6 remain blocked until explicit authorization.

---

## 11. First five actions, prioritized now — concise Telugu summary

1. **26 O/A రికార్డులు, విడి execution authorization:** O-01–O-09, A-01–A-17 అన్నింటికీ నిజమైన సంతకాలు, తేదీ/సమయం, అధికారం, ఆపరేటర్, విండో, stop conditions రావాలి. ఇప్పుడు `0/26`.
2. **CA/legal లిఖిత సమాధానాలు:** Section 24, Section 52/TCS, GSTR-8, invoice identity, registered-seller price display, historical 18% records పై CA సమాధానం తీసుకోవాలి. ఊహించి రాయకూడదు.
3. **Policy, pricing, SKU final packet:** రిఫండ్/క్యాన్సిలేషన్ పాలసీ, legal entity, address, GSTIN (వర్తిస్తే), grievance contact, 36-SKU/₹73,964 ధరలు, GST display, checkout enablement క్రమం Owner ఆమోదించాలి.
4. **Provider written status:** Cashfree ticket `9083076` REJECTED అని గుర్తించి reapplication/circumvention చేయకూడదు. Razorpay Live కోసం లిఖిత provider confirmation తీసుకోవాలి. Seller-owned gatewayకి వేరే design/approval కావాలి.
5. **Production-లేని లోకల్ ఫిక్సులు + పరీక్షలు:** registered-seller total display, stale “Tax Invoice” labels, snapshot keys, `cashfreeOnlineReady` semantics, Razorpay webhook recheck లాంటి అంశాలు CA/Owner నిర్ణయాల తర్వాత లోకల్ గా చేసి suites/lint/build/diff-check మళ్లీ రన్ చేయాలి. డిప్లాయ్/యాక్టివేషన్ కాదు.

---

## 12. Technical readiness vs legal/provider readiness

| Dimension | Current state | What it does not prove |
| --- | --- | --- |
| **Technical readiness — local/Preview** | **PASS scoped**: GST fail-closed, seller gateway disabled/tenant-scoped, storefront online fail-closed, migration rollback/apply local PASS, 25 suites/591 PASS assertions, lint/build PASS, browser gates captured | Production parity, deployed branch/host, live auth, real provider truth |
| **Technical readiness — Production** | **BLOCKED**: no deployment of `717f7e9`, no authenticated D1/Supabase safety gates, no DNS/TLS proof, no post-deploy QA | That local code will behave in Production |
| **Legal readiness** | **PENDING**: CA answers open; refund policy, legal entity, GST/TCS/invoice identity and seller-owned tax trail unresolved | That charging is lawful or correctly documented |
| **Provider readiness** | **BLOCKED/PENDING**: Cashfree rejected, Razorpay Live unconfirmed, seller gateway unapproved, no Live payment proof | That money can be accepted, captured, settled, refunded or paid out |
| **Governance readiness** | **PENDING**: `0/26` signed; no separate execution authorization | That any protected action is authorized |
| **Launch readiness** | **BLOCKED** | No launch may occur until all above gates have dated evidence |

---

## 13. Final safety confirmation

No Production access was performed.  
No deployment was performed.  
No payment activation, Live mode, checkout enablement, provider call, real payment, refund, payout, settlement or split was performed.  
No secret, DNS, TLS, custom hostname, database, migration, export, restore or production setting was changed.  
No Owner, provider, CA, legal or execution approval was marked approved.  
No commit, push, merge, stash, rebase, force operation, or master change was performed.  
All `193` existing uncommitted entries were preserved; the only repository addition in this task is this plan file.  
This launch plan was prepared only. It was **not executed**.
