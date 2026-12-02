# VIJAY VISUALS — fastest Production launch roadmap

- **Generated:** 2026-11-29
- **Purpose:** one consolidated path to close every remaining Production launch blocker, with exact resolver ownership and evidence gates.
- **Basis:** `reports/PRE-LAUNCH-REMAINING-BLOCKERS.md`, `reports/FINAL-OWNER-ACTION-CHECKLIST.md`, `reports/vijay-visuals-final-approval-package.md`, `reports/fastest-safe-blocker-closure-report.md`, `reports/PRE-LAUNCH-VERIFICATION-RESULT.md`.
- **Verdict:** **PRE-LAUNCH READY (LOCAL PREPARATION) / PRODUCTION LAUNCH NOT READY.**
- **Approvals:** **0/26 signed** — O-01–O-09 `0/9`, A-01–A-17 `0/17`.
- **Production action performed by this roadmap:** NONE. No write, migration, export, restore, deployment, DNS, secret, Cashfree Live, payment, refund, payout, OTP or email action.
- **Execution attempt:** stopped at step 1 — approvals validated at `0/26` signed. See §5A.
- **Rule:** this document requests evidence and approvals. It grants none and fabricates none.

## 1. Reused PASS evidence — do not repeat

| Evidence | Reused result | Source |
|---|---|---|
| Consolidated local commands | `43/43` exit `0`; `1810` PASS assertions/lines; `0` FAIL | `reports/fastest-safe-blocker-closure-report.md` §5 |
| Isolated local D1 migration suite | `60 PASS / 0 FAIL`, local D1 only | same, §4.4 |
| Template pricing/schedule | `27/27`, `11/11`, 36 unique SKUs, total `₹73,964`, no D1 write | same, §6 |
| Template visual QA | `36/36` templates × `5` widths = `180` PASS | same |
| Customer/white-label suites | `27/27`, `24` PASS, preview-targeted `15/15` | same |
| Security/auth/payment/isolation | role lockdown `47`, business owner `109`, Cashfree security `36`, Cashfree suites `13/11/15/36/9/34`, webhooks `16`, security blockers `10`, audit fixes `12`, PII redaction `2` | same |
| GST formula | 11 plans at `18%`; client mirrors server | same, §6 |
| Refund dependency | `refundPolicyApproved=false` — checkout intentionally fail-closed | same, §6 |
| Preservation | HEAD `717f7e93...`, protected paths `0/12`, remediation hashes `36/36` | same, §2 |
| Automated readiness checker | exit `0`, local prep `12 PASS / 0 FAIL` | `scripts/check-launch-readiness.mjs`, `reports/PRE-LAUNCH-VERIFICATION-RESULT.md` |

No application test is rerun. These results remain **local evidence only** and do not close any of the 29 launch items.

## 2. All 11 FAIL and 18 BLOCKED items grouped by exact resolver

Every one of the 29 items appears exactly once below. No person or provider name is invented; role names are supplied by the Owner in the restricted change system.

| Resolver (exact role) | FAIL items | BLOCKED items | What that resolver must produce |
|---|---|---|---|
| **Owner** | RF-03, RF-04, RF-10 | G-02 | Sign A-02/A-05/A-09/A-11; approve binding patch + `0031`/rollback promotion, `.env` disposition and SKU activation |
| **Owner / legal reviewer** | RF-08, RF-11 | G-08, G-09 | Sign A-07/A-08/A-10; approve refund/cancellation text, GST applicability, verified-email policy and contact details |
| **Owner + Cloudflare admin / D1 reviewer** | RF-01, RF-02, RF-05 | — | Sign A-01/A-03; baseline acceptance, reviewed migration set, duplicate-key checks, rollback strategy and change window |
| **Owner + source/schema authority** | RF-06 | — | Authoritative `tenants` / `website_packages` / `website_package_entitlements` reconciliation; no invented DDL |
| **Cashfree account owner + Owner** | RF-07 | G-07 | Sign A-12/A-13; KYC, VCIP, PG Live, refund-event subscription, low-value transaction, settlement and replay evidence |
| **Cashfree** | RF-09 | — | Per-tenant seller KYC and vendor mapping confirmation |
| **Owner + Cloudflare Pages admin** | — | G-01, G-12 | Sign A-17; final deployment authorization and post-deploy public-route/error-path evidence |
| **Owner + Supabase admin** | — | G-03, G-04 | Sign A-14; read-only project access, exact singleton identity and controlled role-matrix sessions |
| **Owner + Cloudflare admin** | — | G-05, G-06 | Sign A-15/A-16; two synthetic Preview tenants, PII/erasure decision and DNS/TLS/custom-hostname proof |
| **Cloudflare read-only operator** | — | C-01 | Authenticated D1 name/ID/binding/environment recheck |
| **Owner + named Cloudflare operator** | — | C-02, C-04, C-06 | Execute export, disposable DB creation and disposable DB deletion under O-01/O-04/O-06 |
| **Evidence custodian + storage provider** | — | C-03 | Approved path, ACL principals, encryption-at-rest, sync exclusion, retention and deletion owner/date |
| **Named Operator + Observer** | — | C-05 | Independent post-restore verification of counts and ledger on the disposable DB only |
| **Cloudflare admin + provider** | — | G-10 | Deployed secret **names**/health booleans, signature and replay verification |
| **Live QA owner** | — | G-11 | axe, Lighthouse, load and real-device results on the final deployed build |

Missing human names — Owner, legal reviewer, Operator, Observer, Custodian, hash recorder, D1 reviewer, Cloudflare admin, Supabase admin, Cashfree account owner, Live QA owner — must be supplied by the Owner in the restricted change system.

## 3. One consolidated owner/provider approval request — all 26 records

Send this single request in the restricted change system outside the repository. Current status: **`0/26` signed**. Each applicable signer records real name, authority, decision (`APPROVED` / `REJECTED` / `DEFERRED`), date/time with time zone, scope/evidence ID, named operator, change window, restricted evidence location and accepted stop conditions.

> **Consolidated request.** Owner, legal reviewer, named Operator, Observer, Custodian, hash recorder, D1 reviewer, Cloudflare admin, Supabase admin, Cashfree account owner and Live QA owner: approve the records assigned to you below. Supply every missing bracketed field: `OWNER_NAME`, `OPERATOR_NAME`, `OBSERVER_NAME`, `HASH_RECORDER_NAME`, `STORAGE_OWNER`, `DELETION_OWNER`, `DELETION_APPROVER_NAME`, `RETENTION_OWNER`, `EVIDENCE_CUSTODIAN`, `CLOUDFLARE_ACCOUNT`, `CLOUDFLARE_ACCESS_CONFIRMATION`, `BACKUP_ABSOLUTE_PATH`, `ACL_PRINCIPALS`, `ENCRYPTION_METHOD`, `SYNC_EXCLUSION_CONFIRMATION`, `RETENTION_PERIOD`, `DELETION_DATE`, `CHANGE_WINDOW`, `TIME_ZONE`, `CHANGE_RECORD_ID`, `UTC_STAMP`, `DRILL_DB_NAME`, `SIGNATURE`, `DATE_TIME`. Do not include credentials, tokens, secret values, OTP values, customer PII, export contents, checksum values or fabricated provider evidence. No approval is granted by this request or by any blank template.

| Record | Exact decision requested | Approver(s) | Unlocks / closes |
|---|---|---|---|
| O-01 | One full `--remote` Production D1 export to approved secure storage | Owner + operator | C-02, NE-01 |
| O-02 | Secure path, ACL, encryption-at-rest, sync exclusion, retention | Owner + custodian | C-03 |
| O-03 | SHA-256 calculation and restricted custody record | Owner + hash recorder | C-02 custody |
| O-04 | Disposable D1 creation in `apac`, never `--env production` | Owner + operator | C-04 |
| O-05 | Restore into disposable DB only | Owner + operator + observer | NE-01 restore |
| O-06 | Disposable DB deletion after evidence capture | Owner + deletion approver | C-06 |
| O-07 | Named operator, observer, change window and time zone | Owner | All Stage 4 execution |
| O-08 | Retention owner, deletion date, evidence custodian | Owner | O-02/O-06 custody |
| O-09 | Acknowledge migration as a later, separate gate | Owner | Safe drill boundary |
| A-01 | Accept reconciled D1 baseline (`64` all / `63` user / ledger `0001`–`0013`) | Owner + Cloudflare read-only operator | C-01, RF-01 baseline |
| A-02 | Promote protected binding patch and `0031`/rollback artifacts | Owner | RF-03, RF-04 |
| A-03 | Approve 15-file gap set, duplicate-key checks and rollback strategy | Owner + D1 reviewer | RF-01, RF-02, RF-05 |
| A-04 | Remove exact legacy Razorpay secret **names** only | Owner + Cloudflare admin | RF-10 support |
| A-05 | Primary `.env` hygiene disposition, values not read | Owner | RF-10 |
| A-06 | Confirm exact Owner singleton identity used by `0031` | Owner / legal | G-03, migration identity |
| A-07 | Decide global vs money-path-only verified-email policy | Owner / legal | RF-11 |
| A-08 | Approve GST applicability, tax display and invoice formula | Owner / legal | G-08 |
| A-09 | Activate exact SKU/pricing set | Owner | G-02 |
| A-10 | Approve final refund/cancellation policy and contact text | Owner / legal | RF-08, G-09 |
| A-11 | Authorize checkout enablement only after A-08/A-09/A-10 | Owner | Checkout gates |
| A-12 | Cashfree Live activation and low-value test plan | Owner + Cashfree | G-07 |
| A-13 | Refund-event scope, settlement, Easy Split, RiskShield, seller KYC | Owner + Cashfree | RF-07, RF-09 |
| A-14 | Supabase read-only access and controlled session matrix | Owner + Supabase admin | G-03, G-04 |
| A-15 | Two synthetic Preview tenant fixtures, PII/erasure/cleanup | Owner | G-06 |
| A-16 | Wildcard DNS/TLS/custom-hostname activation | Owner + Cloudflare | G-05 |
| A-17 | Final Production deployment and post-deploy QA authorization | Owner | G-01, G-12, NE-08, NE-09 |

No record is marked approved until the named signer records it with a real signature in the restricted system.

## 4. Actions that can proceed in parallel after approvals

These lanes are independent once their own records are signed and separate execution authorization is given. They do **not** authorize Production writes by themselves.

| Lane | Resolver | Records | Parallel action |
|---|---|---|---|
| P1 | Custodian + storage provider | O-02, O-08, C-03 | Provision and verify secure path, ACL, encryption, sync exclusion, retention, deletion owner/date |
| P2 | Cloudflare read-only operator | A-01, C-01 | Recheck D1 identity/binding and accept reconciled baseline |
| P3 | Owner + D1 reviewer | A-03 | Review 15-file set, duplicate-key/column checks, snapshot-only rollback subset |
| P4 | Owner / legal | A-06, A-07, A-08, A-09, A-10, A-11 | Finalize singleton identity, verified-email, GST, SKU, refund/cancellation and checkout dependency text |
| P5 | Cashfree account owner + Owner | A-12, A-13 | Supply KYC/VCIP/PG status, refund-scope, settlement, Easy Split, RiskShield and seller mapping evidence; any Live test needs its own approval |
| P6 | Supabase admin + Owner | A-14, A-15 | Supply read-only access, controlled session matrix and two synthetic Preview fixtures with erasure/cleanup decision |
| P7 | Cloudflare admin + Owner | A-04, A-16 | Prepare legacy secret-name removal and DNS/TLS/custom-hostname change; execute only under those approvals |

Serial chain: Stage 4 export → restore → verification → disposable deletion. Migration follows a successful drill **and** A-02/A-03 plus a separate execution approval. Deployment follows all prior gates. Post-deployment QA follows deployment.

## 5. One ordered execution schedule — Stage 4 through final Production verification

Every step below is **pending authorization**. None is performed by this roadmap. "Verify" means read-only evidence capture with no row contents printed.

| Step | Phase / gate | Action | Performer | Exit evidence |
|---:|---|---|---|---|
| 1 | Gate 0 — all approvals | Validate `26/26` records genuinely signed and obtain separate execution authorization | Owner + named Operator + Observer | Signed-record IDs, change record ID, change window |
| 2 | Stage 4 / O-07, O-08 | Confirm names, storage policy, ACL, retention, deletion owner and stop conditions | Owner + Observer | Completed restricted change record |
| 3 | Stage 4 / C-01, A-01 | Read-only Production D1 identity recheck (name `vijay-visuals-marketplace`, ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`, binding `DB`, APAC) | Cloudflare read-only operator, observed | `d1 info` / `migrations list` output, no row data |
| 4 | Stage 4 / O-02, C-03 | Provision and verify secure storage path, ACL principals, encryption-at-rest, sync exclusion and retention | Custodian + storage provider | Path, ACL/encryption/retention evidence |
| 5 | Stage 4 / O-01 | Execute one full `--remote` export to the approved secure path outside every repo/worktree | Named Operator, observed | Export file at approved path; no truncation |
| 6 | Stage 4 / O-03 | Compute and record SHA-256 custody; record UTC stamp and drill DB name | Hash recorder, observed | Full checksum, evidence ID, custody fields |
| 7 | Stage 4 / O-04, C-04 | Create disposable D1 `vijay-visuals-restore-drill-[UTC_STAMP]` in `apac`; never Production name/ID | Named Operator, observed | `d1 list` showing disposable DB only |
| 8 | Stage 4 / O-05 | Restore export into disposable DB only | Named Operator, observed | Restore log naming only the disposable DB |
| 9 | Stage 4 / C-05 | Read-only post-restore verification: `64` all / `63` user tables, ledger `13` rows `0001`–`0013`, publication counts `5` (`3`/`2`, `5` slugs), `platform_owner` absent | Named Operator + Observer | Counts and ledger listing; no PII printed |
| 10 | Stage 4 / O-06, C-06 | Delete the disposable DB only after evidence is saved, under separate deletion approval | Named Operator + deletion approver, observed | Deletion confirmation, timestamp |
| 11 | Config / A-02 | Promote protected binding patch (Production → `cloudflare/d1/production`, Preview unchanged) and `0031`/rollback artifacts through reviewed change | Owner + reviewer | Promoted diff hash, protected-path list |
| 12 | Config / A-04, A-05 | Remove exact legacy Razorpay secret **names** (no values read); record `.env` disposition | Owner + Cloudflare admin | Before/after name-only inventory; disposition record |
| 13 | Migration / A-06, A-03 | Confirm Owner singleton identity, then apply only reviewed `0014`–`0022`, skip `0023`–`0025`, `0026`–`0031`, with duplicate-key/column checks | Owner + D1 reviewer + named Operator, observed | Applied ledger, schema object verification (closes RF-01, RF-02, RF-05, RF-06) |
| 14 | Policy / A-08, A-09, A-10 → A-11 | Activate GST, exact SKU/pricing set, refund/cancellation and contact text; only then enable checkout | Owner / legal + Operator | Signed text versions, SKU activation record, checkout gate evidence |
| 15 | Provider / A-12, A-13 | Obtain Cashfree KYC/VCIP/PG status, refund-event subscription, seller KYC/vendor mapping, settlement idempotency, Easy Split and RiskShield decisions; one approved low-value Live test only if separately authorized | Cashfree account owner + Owner + Operator, observed | Provider references, signed webhook replay evidence, ledger record |
| 16 | Identity / A-14, A-15 | Run Supabase read-only policy/role verification and controlled Preview role matrix; create/clean two synthetic tenants with PII erasure decision | Supabase admin + Owner + Observer | Matrix results, tenant fixture IDs, cleanup evidence |
| 17 | DNS / A-16 | Activate wildcard DNS/TLS/custom hostnames and verify HTTPS probes | Owner + Cloudflare admin | DNS records, certificate, SSL mode, HTTPS results |
| 18 | Deploy / A-17 | Deploy audited commit `717f7e9` only after steps 1–17 satisfy their gates | Owner + Cloudflare Pages admin, observed | New deployment ID and source commit |
| 19 | Verify / A-17 | Post-deploy smoke: public routes, marketplace/builder, role matrix, tenant isolation, payment config, security and error handling | Live QA owner + Observer | Runtime evidence package |
| 20 | Verify / G-11 | Accessibility, performance and real-device QA on final deployed build | Live QA owner | axe, Lighthouse, load and device results |
| 21 | Close | Re-run `node scripts/check-launch-readiness.mjs` against real evidence and update the 29-item status with genuine results | Owner + QA owner | Updated readiness report; launch verdict changed only if every gate has real evidence |

Stop immediately on wrong target, checksum mismatch, unexpected counts, SQL error, duplicate key, missing signature or any request to apply a migration, restore or deploy without its own approval. The prior deployment ID `951fe1cb-3be9-44a9-88ce-2f90bf611734` belongs to source `5d63392` on `master` and is **not** proof for audited commit `717f7e9`.

## 5A. Execution attempt record — actual evidence and status

### 5A.1 Approval validation performed now (read-only)

| Check | Method | Exact result |
|---|---|---|
| Genuine signed approvals across all reports | Scanned every `reports/*.md` for checked approval boxes, explicit `Decision: APPROVED`, `SIGNED BY` and named signatures | **0 signed-record hits**; `115` `NOT SIGNED` markers remain |
| Stage 4 form | Read `reports/stage-4-owner-approval-form.md` | `0/9` signed; all decision boxes unchecked; all `[SIGNATURE]` and `[DATE_TIME]` placeholders unfilled |
| Consolidated package | Read `reports/vijay-visuals-final-approval-package.md` | `0/26` signed |
| Remaining blockers | Read `reports/PRE-LAUNCH-REMAINING-BLOCKERS.md` | `11` FAIL + `18` BLOCKED; `0/29` closed; `9` action groups NOT EXECUTED |
| Repository state | `git rev-parse HEAD`, status, protected-path and remediation-hash checks | HEAD `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` unchanged; protected paths `0/12`; hashes `36/36` |
| Existing PASS evidence | Reuse policy — no completed audit repeated | `43/43` commands exit `0`; `1810` PASS assertions; `60 PASS / 0 FAIL` local D1; checker exit `0` — all carried, not rerun |

### 5A.2 Every roadmap task marked

| Step | Status | Actual evidence / reason |
|---:|---|---|
| 1 | **BLOCKED** | Approval validation returned `0/26`; no signed-record IDs, no change window, no separate execution authorization. |
| 2 | **NOT EXECUTED** | Depends on step 1; all owner/operator/observer/custodian names and fields are `MISSING`. |
| 3 | **NOT EXECUTED** | Gated by `A-01`/`C-01` and named Cloudflare access; no authenticated read-only recheck was performed. |
| 4 | **NOT EXECUTED** | `O-02`/`O-08` unsigned; secure path, ACL, encryption and retention are `MISSING`. |
| 5 | **NOT EXECUTED** | `O-01` unsigned; no export executed; `C-02` remains BLOCKED. |
| 6 | **NOT EXECUTED** | `O-03` unsigned; no SHA-256 custody record created. |
| 7 | **NOT EXECUTED** | `O-04` unsigned; no disposable database created; `C-04` remains BLOCKED. |
| 8 | **NOT EXECUTED** | `O-05` unsigned; no restore into any database; `NE-01` remains NOT EXECUTED. |
| 9 | **NOT EXECUTED** | `C-05` cannot be verified without a restored disposable database. |
| 10 | **NOT EXECUTED** | `O-06` unsigned; no deletion; `C-06` remains BLOCKED. |
| 11 | **NOT EXECUTED** | `A-02` unsigned; binding patch and `0031`/rollback remain prepared in the isolated worktree only; primary protected paths untouched. |
| 12 | **NOT EXECUTED** | `A-04`/`A-05` unsigned; no secret-name removal and no `.env` disposition; no values read. |
| 13 | **NOT EXECUTED** | `A-03`/`A-06` unsigned; no migration executed; Production ledger remains `0001`–`0013` (carried evidence); no Production write. |
| 14 | **NOT EXECUTED** | `A-08`–`A-11` unsigned; `refundPolicyApproved=false` unchanged; no SKU activation. |
| 15 | **NOT EXECUTED** | `A-12`/`A-13` unsigned; no Cashfree call, Live test, refund, payout or provider proof. |
| 16 | **NOT EXECUTED** | `A-14`/`A-15` unsigned; Supabase access and controlled sessions not supplied; no live session or fixture created. |
| 17 | **NOT EXECUTED** | `A-16` unsigned; no DNS/TLS/hostname change; prior probe remains negative (carried evidence). |
| 18 | **NOT EXECUTED** | `A-17` unsigned; no new deployment; no Production action. |
| 19 | **NOT EXECUTED** | No authorized deployed build exists to smoke-test. |
| 20 | **NOT EXECUTED** | No axe/Lighthouse/load/device evidence on the final build. |
| 21 | **NOT EXECUTED** | Existing checker result is local-only; no re-run against genuine external evidence. |

**Stop decision:** execution stopped at step 1. No external action was attempted and no gate was inferred from a prepared artifact.

### 5A.3 Ready-to-send request

`reports/PRODUCTION-LAUNCH-APPROVAL-REQUEST.md` is prepared as the single copy-ready request for all 26 records, grouped by the exact responsible role. It contains no signature, credential or provider evidence and must be sent in the restricted change system by the Owner.

### 5A.4 Result

| Classification | Count |
|---|---:|
| Roadmap steps PASS | 0 |
| Roadmap steps FAIL | 0 |
| Roadmap steps BLOCKED | 1 (step 1) |
| Roadmap steps NOT EXECUTED | 20 (steps 2–21) |
| Original launch items closed | 0/29 |
| Production launch verdict | **NOT READY** |

## 6. Preservation and boundaries

| Check | Result |
|---|---|
| Primary HEAD | `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`, unchanged |
| Protected paths touched | `0/12` |
| Remediation hashes | `36/36` matched |
| Existing work, reports, Owner Dashboard | Preserved; only `FINAL-OWNER-ACTION-CHECKLIST.md` updated and this roadmap added |
| Destructive Git actions | NONE |
| Signatures, credentials, provider evidence | NONE invented or supplied |
| Production / external action | NONE |

**Verdict unchanged:** local preparation is complete; Production launch is **NOT READY** until real owner, provider and live evidence exists for all 29 items.
