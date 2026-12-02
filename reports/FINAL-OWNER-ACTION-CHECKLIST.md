# VIJAY VISUALS — final owner action checklist

## 1. Exact missing owner details and approvals

Approvals: O-01 (full remote Production D1 export), O-02 (secure storage/ACL/encryption/retention), O-03 (SHA-256 custody), O-04 (disposable D1 creation), O-05 (isolated restore), O-06 (disposable DB deletion), O-07 (operator/observer/change window), O-08 (retention owner/deletion date/custodian), O-09 (migration acknowledged as later separate gate). All `9` are **NOT SIGNED**: no decision selected, no owner identity, no signature, no signature date/time.

Details, all **MISSING**: `OWNER_NAME`, `OPERATOR_NAME`, `OBSERVER_NAME`, `HASH_RECORDER_NAME`, `STORAGE_OWNER`, `DELETION_OWNER`, `DELETION_APPROVER_NAME`, `RETENTION_OWNER`, `EVIDENCE_CUSTODIAN`, `CLOUDFLARE_ACCOUNT`, `CLOUDFLARE_ACCESS_CONFIRMATION`, `BACKUP_ABSOLUTE_PATH`, `ACL_PRINCIPALS`, `ENCRYPTION_METHOD`, `SYNC_EXCLUSION_CONFIRMATION`, `RETENTION_PERIOD`, `DELETION_DATE`, `CHANGE_WINDOW`, `TIME_ZONE`, `CHANGE_RECORD_ID`, `UTC_STAMP`, `DRILL_DB_NAME`, `SIGNATURE`, `DATE_TIME`.

## 2. Who must provide each item

| Item | Provider |
|---|---|
| Owner signatory, nine decisions, nine signatures, nine signature date/times | **Owner** |
| `OPERATOR_NAME` and acceptance of the named operator role | **Operator** (named/approved by Owner in O-07) |
| `OBSERVER_NAME` and acceptance of independent verification role | **Observer** (named/approved by Owner in O-07) |
| `HASH_RECORDER_NAME`, `STORAGE_OWNER`, `DELETION_OWNER`, `DELETION_APPROVER_NAME`, `RETENTION_OWNER`, `EVIDENCE_CUSTODIAN` | **Owner** — names/approves from the owner-controlled change record |
| `CLOUDFLARE_ACCOUNT`, `BACKUP_ABSOLUTE_PATH`, `ACL_PRINCIPALS`, `ENCRYPTION_METHOD`, `SYNC_EXCLUSION_CONFIRMATION`, `RETENTION_PERIOD`, `DELETION_DATE`, `CHANGE_WINDOW`, `TIME_ZONE`, `CHANGE_RECORD_ID`, `UTC_STAMP`, `DRILL_DB_NAME` | **Owner** — from the restricted change record |
| `CLOUDFLARE_ACCESS_CONFIRMATION` (permission to execute O-01/O-04/O-05/O-06) | **Operator** — confirms; **Owner** accepts; **Observer** holds read-only visibility |

No name, role, path, decision or permission has been invented or assumed.

## 3. Details requiring Cloudflare access

- `CLOUDFLARE_ACCOUNT` — exact approved account/tenant context (Owner supplies).
- `CLOUDFLARE_ACCESS_CONFIRMATION` — confirmation that the named Operator has D1 export, create, execute and delete rights for the approved steps; exact role/permission name is **MISSING** and must not be guessed.
- O-01: authenticated Wrangler export access to `vijay-visuals-marketplace` (ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`).
- O-04: authenticated D1 create access in `apac`, non-Production, no `--env production`.
- O-05: authenticated remote D1 execute access on the disposable database only.
- O-06: authenticated D1 delete access on the disposable database only; no Production deletion.
- Observer: read-only visibility to verify account, target name/ID, command and evidence.
- No token, API credential, secret value or role name is recorded here. O-02, O-08 and O-09 require no Cloudflare access; O-03 needs access only to the approved secure file location, not a Cloudflare secret.

## 4. Copy-ready request

> Please complete and sign `reports/stage-4-owner-approval-form.md` for O-01–O-09 in the restricted change system outside the repository: select one decision per approval, supply every bracketed field, and add your signature and date/time. Also provide the named Operator's Cloudflare access confirmation for the approved export/create/execute/delete steps, the Observer's acceptance, and evidence of the approved secure storage path, ACL, encryption, sync exclusion and retention. Do not include credentials, tokens, secrets, PII, export contents or checksum values. No Stage 4 action will start until the signed form validates `9/9` and separate explicit execution approval is given.

## 5. Next executable step after all approvals are signed

Re-validate the completed form; only if `9/9` approvals are genuine and separate explicit execution approval is given, begin the read-only Production D1 identity recheck in `reports/stage-4-approved-execution-runbook.md` (confirm database name, ID, environment and binding) before any export. No write, restore, migration, deployment, DNS, secret or payment action is authorized by this checklist.

## 6. Consolidated 26-record approval request

The single consolidated request is authoritative in `reports/FASTEST-PRODUCTION-LAUNCH-ROADMAP.md` §3. It covers all `26` records: O-01–O-09 and A-01–A-17. Current status remains **`0/26` signed**.

Copy-ready request:

> Owner, legal reviewer, named Operator, Observer, Custodian, D1 reviewer, Cloudflare admin, Supabase admin, Cashfree account owner and Live QA owner: in the restricted change system outside the repository, record your real name, authority, decision (`APPROVED` / `REJECTED` / `DEFERRED`), date and time zone, scope/evidence ID, named operator where required, change window, restricted evidence location and accepted stop conditions for every applicable record O-01–O-09 and A-01–A-17. Supply the missing names and access confirmations listed in §7 of the roadmap. Do not include credentials, tokens, secret values, OTP values, customer PII, export contents, checksum values or fabricated provider evidence. No approval is granted by this file or by a blank template.

## 7. Blockers grouped by exact resolver

| Resolver | FAIL items | BLOCKED items |
|---|---|---|
| Owner | RF-03, RF-04, RF-10 | G-02 |
| Owner / legal | RF-08, RF-11 | G-08, G-09 |
| Owner + Cloudflare/D1 reviewer | RF-01, RF-02, RF-05 | — |
| Owner + source/schema authority | RF-06 | — |
| Cashfree + Owner | RF-07 | G-07 |
| Cashfree | RF-09 | — |
| Owner + Cloudflare Pages | — | G-01, G-12 |
| Owner + Supabase admin | — | G-03, G-04 |
| Owner + Cloudflare | — | G-05, G-06 |
| Cloudflare read-only operator | — | C-01 |
| Owner + Cloudflare (operator executes) | — | C-02, C-04, C-06 |
| Custodian + storage provider | — | C-03 |
| Named Operator + Observer | — | C-05 |
| Cloudflare + provider | — | G-10 |
| Live QA owner | — | G-11 |

The exact human names for Owner, legal reviewer, Operator, Observer, Custodian, hash recorder, D1 reviewer, Cloudflare admin, Supabase admin, Cashfree account owner and Live QA owner are all **MISSING** and must be supplied by the Owner in the restricted change system.

## 8. Parallel work after approvals

After the relevant records are genuinely signed and the separate execution authorizations exist, these lanes may run in parallel:

1. **Custodian + storage provider:** provision and verify secure path, ACL, encryption, sync exclusion and retention (`O-02`, `C-03`).
2. **Cloudflare read-only operator:** recheck binding and accept the reconciled baseline (`C-01`, `A-01`).
3. **Owner + D1 reviewer:** review migration set, duplicate-key checks and rollback strategy (`A-03`); execution remains a separate later gate.
4. **Owner / legal:** finalize GST, SKU, refund, cancellation, contact and verified-email policies (`A-06`–`A-11`).
5. **Cashfree account owner + Owner:** provide provider status/refund/settlement/split/RiskShield evidence (`A-12`, `A-13`); any Live financial test needs separate authorization.
6. **Supabase admin + Owner:** provide read-only access and controlled Preview sessions (`A-14`, `A-15`).
7. **Cloudflare admin + Owner:** prepare DNS/TLS/custom-hostname change (`A-16`) and remove legacy Razorpay secret names (`A-04`); execute only under their own approvals.

Stage 4 export → restore → verification is serial; migration follows a successful drill; deployment follows all prior gates; post-deployment verification follows deployment.

## 9. Ordered path

Use `reports/FASTEST-PRODUCTION-LAUNCH-ROADMAP.md` §5 for the ordered schedule from Stage 4 backup/restore through final Production verification. No step in this checklist authorizes execution by itself.
