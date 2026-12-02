# VIJAY VISUALS — ready-to-send consolidated launch approval request

- **Prepared:** 2026-11-29
- **Status:** READY TO SEND — template only. No signature, approval, credential or provider evidence is supplied here.
- **Current approval state:** **0/26 signed** (O-01–O-09 `0/9`, A-01–A-17 `0/17`).
- **Send through:** the restricted change system outside the repository. Do not paste real values into any repo file, report or ticket.
- **Never include:** credentials, tokens, secret values, OTP values, customer PII, export contents or checksum values.

## Copy-ready message

> **To:** Owner; Legal reviewer; named Operator; Observer; Evidence Custodian; Hash recorder; D1 reviewer; Cloudflare admin; Supabase admin; Cashfree account owner; Live QA owner
>
> **Subject:** VIJAY VISUALS — consolidated Production launch approval request, 26 records (currently 0/26 signed)
>
> **Body:**
>
> Please record your real name, authority, decision (`APPROVED` / `REJECTED` / `DEFERRED`), date and time with time zone, scope/evidence ID, named operator where required, change window, restricted evidence location and accepted stop conditions for every record assigned to you below. Supply every missing field from the register in §2. No approval is granted by this request, by a blank template or by a verbal statement. Stage 4 will not start until `26/26` records validate as genuinely signed and separate execution authorization is recorded. Migration will not start after backup without its own approval. Deployment will not start until all prior gates are satisfied. Do not paste credentials, tokens, secret values, OTP values, customer PII, export contents or checksum values into this request or any repository file.

## 1. Records grouped by exact responsible role

| Approver role | Records | Exact decision | Closes |
|---|---|---|---|
| **Owner** (all O records; co-sign where noted) | O-01 | One full `--remote` Production D1 export to approved secure path | C-02, NE-01 |
| **Owner + named Operator + Observer** | O-02 | Secure path, ACL, encryption-at-rest, sync exclusion, retention | C-03 |
| **Owner + Hash recorder** | O-03 | SHA-256 calculation and restricted custody record | C-02 custody |
| **Owner + named Operator** | O-04 | One disposable D1 in `apac`, never `--env production` | C-04 |
| **Owner + named Operator + Observer** | O-05 | Restore into disposable DB only | NE-01 restore |
| **Owner + deletion approver + Operator** | O-06 | Disposable DB deletion after evidence capture | C-06 |
| **Owner** | O-07 | Named operator, observer, change window, time zone | Stage 4 execution |
| **Owner** | O-08 | Retention owner, deletion date, evidence custodian | O-02/O-06 custody |
| **Owner** | O-09 | Acknowledge migration as a later, separate gate | Drill boundary |
| **Owner + Cloudflare read-only operator** | A-01 | Accept reconciled D1 baseline (`64` all / `63` user / ledger `0001`–`0013`) | C-01 |
| **Owner** | A-02 | Promote protected binding patch and `0031`/rollback artifacts | RF-03, RF-04 |
| **Owner + D1 reviewer** | A-03 | Approve 15-file gap set, duplicate-key checks, rollback strategy | RF-01, RF-02, RF-05 |
| **Owner + Cloudflare admin** | A-04 | Remove exact legacy Razorpay secret **names** only | RF-10 support |
| **Owner** | A-05 | Primary `.env` hygiene disposition, values not read | RF-10 |
| **Owner / legal** | A-06 | Confirm exact Owner singleton identity used by `0031` | G-03 |
| **Owner / legal** | A-07 | Global vs money-path-only verified-email policy | RF-11 |
| **Owner / legal** | A-08 | GST applicability, tax display, invoice formula | G-08 |
| **Owner** | A-09 | Activate exact SKU/pricing set | G-02 |
| **Owner / legal** | A-10 | Final refund/cancellation policy and contact text | RF-08, G-09 |
| **Owner** | A-11 | Checkout enablement only after A-08/A-09/A-10 | Checkout gates |
| **Owner + Cashfree account owner** | A-12 | Cashfree Live activation and low-value test plan | G-07 |
| **Owner + Cashfree account owner** | A-13 | Refund scope, settlement, Easy Split, RiskShield, seller KYC | RF-07, RF-09 |
| **Owner + Supabase admin** | A-14 | Read-only access and controlled Preview session matrix | G-03, G-04 |
| **Owner** | A-15 | Two synthetic Preview tenants, PII/erasure/cleanup | G-06 |
| **Owner + Cloudflare admin** | A-16 | Wildcard DNS/TLS/custom-hostname activation | G-05 |
| **Owner** | A-17 | Final Production deployment and post-deploy QA authorization | G-01, G-12 |

## 2. Missing fields — supply from the restricted change record

| Field | Supplied by |
|---|---|
| `OWNER_NAME` | Owner |
| `OPERATOR_NAME` | Owner names; Operator accepts |
| `OBSERVER_NAME` | Owner names; Observer accepts |
| `HASH_RECORDER_NAME` | Owner names |
| `STORAGE_OWNER` | Owner names |
| `DELETION_OWNER` | Owner names |
| `DELETION_APPROVER_NAME` | Owner names |
| `RETENTION_OWNER` | Owner names |
| `EVIDENCE_CUSTODIAN` | Owner names |
| `CLOUDFLARE_ACCOUNT` | Owner supplies; Cloudflare admin confirms |
| `CLOUDFLARE_ACCESS_CONFIRMATION` | Named Operator confirms export/create/execute/delete rights; exact role name not supplied |
| `BACKUP_ABSOLUTE_PATH` | Owner + Custodian |
| `ACL_PRINCIPALS` | Owner + storage provider |
| `ENCRYPTION_METHOD` | Storage provider |
| `SYNC_EXCLUSION_CONFIRMATION` | Custodian |
| `RETENTION_PERIOD` | Owner |
| `DELETION_DATE` | Owner |
| `CHANGE_WINDOW` | Owner + Operator |
| `TIME_ZONE` | Owner |
| `CHANGE_RECORD_ID` | Owner |
| `UTC_STAMP` | Operator |
| `DRILL_DB_NAME` | Operator — `vijay-visuals-restore-drill-[UTC_STAMP]` |
| `SIGNATURE`, `DATE_TIME` | Each named signer, per record |

## 3. Exact human names still missing

Owner, legal reviewer, Operator, Observer, Custodian, hash recorder, D1 reviewer, Cloudflare admin, Supabase admin, Cashfree account owner, Live QA owner. No name is invented by this request.

## 4. Confirmation requested in the reply

For each record: `record ID | approver name | authority | APPROVED/REJECTED/DEFERRED | date/time + time zone | scope/evidence ID | operator | change window | evidence location | stop conditions`.

## 5. Stop conditions

- Any unsigned, blank or placeholder record → stop before step 1.
- Any request to restore or migrate into Production, or to deploy without its own A-17 authorization → stop.
- Wrong database target, checksum mismatch, unexpected counts, SQL error or duplicate key → stop.
- No automatic progression from backup to migration or deployment.

**Next action:** Owner sends this request and returns genuinely signed records for all 26 approvals. Nothing external proceeds until then.

## 6. Consolidated Owner decision sheet — PROPOSED / OWNER CONFIRMATION REQUIRED

- **Basis:** Owner decision recommendations already prepared in this conversation. No audit was repeated. No Production, D1, secret, DNS, pricing, checkout, payment or deployment action was performed.
- **Status rule:** every row below is `PROPOSED — OWNER CONFIRMATION REQUIRED`. No record is `APPROVED` or `SIGNED`. Approval-level name, signature, date/time and evidence fields remain blank; supply them only in the restricted change system.
- **Current approval state:** `0/26` signed — Stage 4 `0/9`, consolidated `0/17`; Stage 4 has `0` checked and `9` unchecked `APPROVED` boxes.
- **Signature reference:** unchanged and attached once in `reports/stage-4-owner-approval-form.md` §0. It is not copied here and does not sign any record.
- **Evidence gates:** `EXT` = external provider / CA evidence; `OPS` = independent operational evidence. `—` means none required for the decision itself. Gates are execution prerequisites, not approvals already obtained.

### 6.1 Record decisions

| ID | Proposed decision (exact text from §1) | EXT | OPS | Status |
|---|---|---|---|---|
| O-01 | `` One full `--remote` Production D1 export to approved secure path `` | Cloudflare export-right confirmation + account context | Operator + Observer names/acceptance; approved path from O-02/O-08 | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-02 | `` Secure path, ACL, encryption-at-rest, sync exclusion, retention `` | Storage provider ACL + encryption-at-rest proof | Storage owner provisions; Observer verifies controls | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-03 | `` SHA-256 calculation and restricted custody record `` | — | Hash recorder + Observer verify path and transcription | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-04 | `` One disposable D1 in `apac`, never `--env production` `` | Cloudflare D1 create permission + account/region confirmation | Operator + Observer two-person target check | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-05 | `` Restore into disposable DB only `` | Cloudflare remote D1 execute permission on disposable DB | Operator + Observer confirm target, no `--env production`, checksum match | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-06 | `` Disposable DB deletion after evidence capture `` | Cloudflare D1 delete permission for disposable only | Deletion approver + Operator + Observer target check after evidence captured | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-07 | `` Named operator, observer, change window, time zone `` | — | Operator/Observer role acceptance; names not supplied | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-08 | `` Retention owner, deletion date, evidence custodian `` | — | Retention/deletion/custodian role acceptance; names not supplied | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-09 | `` Acknowledge migration as a later, separate gate `` | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-01 | `` Accept reconciled D1 baseline (`64` all / `63` user / ledger `0001`–`0013`) `` | Cloudflare read-only recheck of ID, binding, counts and ledger | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-02 | `` Promote protected binding patch and `0031`/rollback artifacts `` | — | Reviewed promotion record; no SQL applied | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-03 | `` Approve 15-file gap set, duplicate-key checks, rollback strategy `` | — | D1 reviewer duplicate-key/backfill/rollback evidence | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-04 | `` Remove exact legacy Razorpay secret **names** only `` | Cloudflare admin confirms exact secret names/status; no values | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-05 | `` Primary `.env` hygiene disposition, values not read `` | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-06 | `` Confirm exact Owner singleton identity used by `0031` `` | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-07 | `` Global vs money-path-only verified-email policy `` | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-08 | `` GST applicability, tax display, invoice formula `` | CA verification of applicability and display wording | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-09 | `` Activate exact SKU/pricing set `` | — | No activation authorized; D1 write not performed | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-10 | `` Final refund/cancellation policy and contact text `` | CA/legal review of final text | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-11 | `` Checkout enablement only after A-08/A-09/A-10 `` | — | No checkout activation authorized; gate stays fail-closed | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-12 | `` Cashfree Live activation and low-value test plan `` | Cashfree KYC/VCIP/PG Live status | Low-value Live test only if separately authorized; none now | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-13 | `` Refund scope, settlement, Easy Split, RiskShield, seller KYC `` | Cashfree refund-event, settlement, split, RiskShield and seller-KYC proof | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-14 | `` Read-only access and controlled Preview session matrix `` | Supabase project ref and read-only introspection | Operator/Observer session-matrix evidence | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-15 | `` Two synthetic Preview tenants, PII/erasure/cleanup `` | — | Fixture/PII/erasure/cleanup evidence only if separately authorized; none now | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-16 | `` Wildcard DNS/TLS/custom-hostname activation `` | Cloudflare DNS/TLS/certificate/HTTPS proof | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-17 | `` Final Production deployment and post-deploy QA authorization `` | Cloudflare Pages deployment identity for `717f7e9` | Operator/Observer smoke and QA evidence only if separately authorized; none now | PROPOSED — OWNER CONFIRMATION REQUIRED |

### 6.2 Cross-cutting Owner proposals

| # | Proposed decision | EXT | OPS | Status |
|---:|---|---|---|---|
| 1 | Preserve existing package prices: `36` SKUs, total `₹73,964`, `11` GST plans at `18%`; no price change and no D1 write | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| 2 | Use GST-inclusive customer display, subject to CA verification; no tax formula or price activation | CA verification of applicability and wording | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| 3 | Keep checkout fail-closed: `refundPolicyApproved=false` unchanged; no checkout activation | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| 4 | No migrations and no Production D1 writes; ledger and schema unchanged | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| 5 | No secret, `.env` value, DNS, TLS or custom-hostname changes | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| 6 | No Production deployment, export, restore, payment, refund, payout, OTP or email action | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| 7 | Preserve the single Owner signature reference in `reports/stage-4-owner-approval-form.md` §0; do not copy it into O-01–O-09 or A-records | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |
| 8 | Do not invent names, dates, credentials, scopes or evidence; all bracketed fields remain blank until completed in the restricted change system | — | — | PROPOSED — OWNER CONFIRMATION REQUIRED |

### 6.3 How Owner confirms

In the restricted change system only: `record ID | real name | authority | APPROVED/REJECTED/DEFERRED | date/time + time zone | scope/evidence ID | operator | change window | evidence location | stop conditions`. Do not paste real values, signatures or evidence into this repository. No record is confirmed by this sheet.

### 6.4 Safest recommended defaults for Owner confirmation

Every row below remains `PROPOSED — OWNER CONFIRMATION REQUIRED`. The default text is a recommendation only; it does not select a decision, sign a record or authorize execution. Cross-cutting defaults are already recorded in §6.2.

| ID | Safest recommended default | Status |
|---|---|---|
| O-01 | Confirm export scope only after O-02/O-07/O-08; no restore, migration or deployment. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-02 | Confirm storage controls only after provider ACL/encryption proof; no export or restore by this decision. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-03 | Confirm hash-custody scope only after named recorder/observer; mismatch invalidates backup. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-04 | Confirm one `apac` disposable DB only; never Production. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-05 | Confirm disposable-only restore; no `--env production`, no Production target. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-06 | Defer deletion until separate deletion approval and evidence capture are complete. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-07 | Confirm role/window naming only; names and dates remain blank until Owner supplies them. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-08 | Confirm lifecycle ownership only; names, date and period remain blank until Owner supplies them. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| O-09 | Confirm migration boundary only; no migration permission is granted. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-01 | Defer baseline acceptance until Cloudflare read-only recheck; do not treat drift as PASS. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-02 | Confirm protected promotion only after reviewed change; no SQL applied by this decision. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-03 | Defer migration set until D1 reviewer duplicate-key/backfill/rollback evidence exists. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-04 | Confirm name-only removal after Cloudflare admin confirms exact names; no values read. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-05 | Confirm `.env` disposition: leave the file untouched and do not read values. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-06 | Defer singleton confirmation until the exact identity is supplied in the restricted system; no DB write. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-07 | Interim default: money-path-only verified email; global enforcement deferred pending Owner/legal decision. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-08 | GST-inclusive customer display subject to CA verification; no formula or price activation. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-09 | Preserve existing prices; no activation and no D1 write. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-10 | Keep draft policy non-binding; final text only after Owner/legal; checkout stays blocked. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-11 | Defer checkout enablement until A-08/A-09/A-10 are confirmed; no activation. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-12 | Defer Cashfree Live until KYC/VCIP/PG proof; no Live transaction without separate approval. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-13 | Defer refund/settlement/split/RiskShield/seller decisions until Cashfree proof; keep honest disclosures. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-14 | Defer Supabase live matrix until read-only admin access and session evidence exist. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-15 | Defer synthetic tenants until explicit authorization; no fixtures now. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-16 | Defer DNS/TLS/custom hostnames until Cloudflare proof; no changes. | PROPOSED — OWNER CONFIRMATION REQUIRED |
| A-17 | Defer Production deployment until all prior gates and separate execution authorization pass; no deploy. | PROPOSED — OWNER CONFIRMATION REQUIRED |

### 6.5 Carried gates — not repeated or invented

- **Preview-only, already authorized and complete:** the inert Preview D1 fixtures and stale assertion fix in `reports/approved-preview-test-environment-qa.md`. No new Preview-only task is authorized.
- **Preview-only, still blocked:** OTP destination/send permission, verified Supabase sessions, `PLATFORM_ENQUIRY_TENANT_SLUG`, SKU/price activation, policy activation and the two-tenant pair. Each needs its own explicit authorization.
- **External provider blockers:** Cloudflare D1/export/drill, DNS/TLS and Pages; Supabase read-only access and sessions; Cashfree Live, refund, settlement, split, RiskShield and seller KYC; storage ACL/encryption; CA/legal GST and policy verification; final Live QA. Exact evidence lists remain in `reports/remaining-owner-provider-actions.md`.
- **No evidence was invented.** No Production, migration, secret, DNS, Cashfree Live, payment or deployment action was performed.

### 6.6 Shortest remaining path to Production — carried from existing reports

- **Gate 0 — only current executable paperwork:** Owner returns `26/26` genuinely signed records from §6.1 in the restricted change system, every bracketed field completed, plus separate execution authorization naming Operator, Observer, change window, time zone, scope/evidence IDs and stop conditions. Current state: `0/26`.
- **Preview-only lane — separate scope:** after their own genuine restricted-system submissions, run P-OTP-01 → P-ID-01 → P-TNT-01/P-CFG-01; P-ACT-01, P-ACT-02 and P-PAY-01 only after A-09/A-10/A-11 and their own execution records. None is authorized now.
- **Provider evidence lanes — separate, no invented proof:** Cloudflare read-only recheck/export/drill/DNS/TLS/Pages; Supabase read-only access and verified sessions; Cashfree KYC/VCIP/PG/refund/settlement/split/RiskShield/seller KYC; storage ACL/encryption; CA/legal GST and policy verification; final Live QA.
- **Ordered launch path:** validate Gate 0 → complete reviewed local preparation and artifact promotion → Cloudflare read-only Production identity recheck → approved export with SHA-256 custody → disposable-DB drill → D1 reviewer duplicate-key/backfill/rollback evidence → provider gates → separate execution authorization → final Production deployment and post-deploy QA. No step starts earlier; details remain in `reports/FASTEST-PRODUCTION-LAUNCH-ROADMAP.md` and `reports/FINAL-PRODUCTION-LAUNCH-DECISION.md`.
