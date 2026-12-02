# VIJAY VISUALS — Stage 4 approved execution runbook

- **Generated:** 2026-11-29
- **Status:** **CONDITIONAL / NOT AUTHORIZED.** This runbook is executable only after `reports/stage-4-owner-approval-form.md` is explicitly signed for O-01–O-09.
- **Current signed approvals:** `0/9`.
- **Production action performed by this document:** **NONE.** Every command below is prepared only and was not executed.
- **Sources:** `reports/vijay-visuals-final-approval-package.md`, `reports/stage-4-backup-restore-execution-report.md`, `reports/stage-3-production-d1-backup-restore-plan.md`
- **Production D1 source:** `vijay-visuals-marketplace`, ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`, environment `production`, binding `DB`.
- **Disposable target rule:** `vijay-visuals-restore-drill-[UTC_STAMP]` in `apac` only.
- **Final verdict:** **BLOCKED until owner signature, Cloudflare access and storage controls are recorded.**

## 1. Hard approval gate

Do not run any command in this runbook unless all of the following are true:

1. O-01–O-09 show `APPROVED`, signature and date in `reports/stage-4-owner-approval-form.md`.
2. All bracketed placeholders are replaced with owner-supplied values from the signed change record.
3. `[OPERATOR_NAME]`, `[OBSERVER_NAME]`, `[CHANGE_WINDOW]`, `[TIME_ZONE]`, `[CHANGE_RECORD_ID]`, `[BACKUP_ABSOLUTE_PATH]`, ACL, encryption, retention and deletion owner are filled.
4. The named operator has confirmed Cloudflare access in the approved account. Exact Cloudflare role names were not supplied and are not inferred here.
5. The secure storage path is verified outside every repository, worktree, `dist`, `reports` and synced folder.
6. The observer is present for every remote write step and independently verifies the target.

If any condition is false, stop. No command may be run "to check" or "to test" outside this gate.

## 2. Absolute Production safeguards

These rules override any convenience or partial command:

- The **only** commands that may target Production in this runbook are the read-only identity recheck and the O-01 export. They must use the exact Production name `vijay-visuals-marketplace` and `--env production`.
- The restore command must contain `[DRILL_DB_NAME]`, must use `--remote`, and must **not** contain `--env production`.
- The restore command must never contain `vijay-visuals-marketplace` or `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`.
- The disposable database must never be named `vijay-visuals-marketplace` and must never use the Production ID.
- Deletion must target only `[DRILL_DB_NAME]`. Production deletion is never authorized.
- No `wrangler d1 migrations apply` command appears in this Stage 4 runbook and must not be added.
- O-09 is acknowledgement only. Migration requires separate reviewed source/config work, an approved migration set and a separate signed Production change record.
- No secret, DNS, binding, configuration, deployment, payment, refund, payout, OTP or email action is included or authorized.
- No SQL row contents, OTP values, tokens, credentials or secret values may be printed, copied into reports or attached to tickets.
- Any checksum mismatch, unexpected count/schema result, SQL error or wrong-target suspicion requires an immediate stop.

## 3. Variable intake and local guard — not remote

Run this local PowerShell preparation only after the signed form is completed. It performs no remote action.

```powershell
$changeRecordId = '[CHANGE_RECORD_ID]'
$stamp          = '[UTC_STAMP]'
$backupDir      = '[BACKUP_ABSOLUTE_PATH]'
$backupFile     = Join-Path $backupDir "vv-prod-d1-$stamp.sql"
$drillDb        = 'vijay-visuals-restore-drill-[UTC_STAMP]'
$aclPrincipals  = '[ACL_PRINCIPALS]'
$encryption     = '[ENCRYPTION_METHOD]'
$retention      = '[RETENTION_PERIOD]'
$deletionDate   = '[DELETION_DATE]'

$forbiddenProductionName = 'vijay-visuals-marketplace'
$forbiddenProductionId   = '5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c'
$forbiddenPathRoots = @(
  'D:\VIJAY_VISUALS_PROJECTS\vvv',
  'C:\Users\vijay\AppData\Local\Temp\opencode'
)

foreach ($value in @($changeRecordId, $stamp, $backupDir, $aclPrincipals, $encryption, $retention, $deletionDate)) {
  if ([string]::IsNullOrWhiteSpace($value) -or $value -match '^\[.+\]$') {
    throw "Unfilled approval field. Complete the signed form before execution."
  }
}

if ($drillDb -match '^\[.+\]$' -or $drillDb -eq $forbiddenProductionName -or $drillDb -eq $forbiddenProductionId -or $drillDb -notlike 'vijay-visuals-restore-drill-*') {
  throw "Invalid disposable database name."
}

foreach ($root in $forbiddenPathRoots) {
  if ($backupFile.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Backup path is inside a repository or work area."
  }
}
```

Manual observer check required: confirm the path is also outside every other worktree, `reports`, `dist` and unmanaged synced folder according to O-02.

## 4. Stage A — read-only Production identity recheck

Approval dependency: O-01, O-07.

```powershell
npx.cmd wrangler d1 info vijay-visuals-marketplace --json
npx.cmd wrangler d1 execute vijay-visuals-marketplace --env production --remote --command "SELECT 'identity-guard' AS check_name, 1 AS ok;"
```

Acceptance:

- Database name is exactly `vijay-visuals-marketplace`.
- Database ID is exactly `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`.
- Environment is `production` and binding is `DB`.
- Query result reports `changed_db: false` and `rows_written: 0`.
- Observer signs the identity check in `[CHANGE_RECORD_ID]`.

Stop if any value differs. Do not rely on a dashboard label alone.

## 5. Stage B — full remote Production D1 export

Approval dependency: O-01, O-02, O-07, O-08.

```powershell
npx.cmd wrangler d1 export vijay-visuals-marketplace --env production --remote --output $backupFile

if (-not (Test-Path -LiteralPath $backupFile)) { throw "Export file missing." }
if ((Get-Item -LiteralPath $backupFile).Length -le 0) { throw "Export file is empty." }
```

Mandatory rules:

- `--remote` is mandatory.
- Export the entire database. Do not use `--table` or `--no-data`.
- Do not write the dump into any repository, worktree, `dist`, `reports` or synced folder.
- Do not print, paste or attach SQL row contents.
- Treat the dump as sensitive because it contains real production data.

## 6. Stage C — SHA-256 custody procedure

Approval dependency: O-03.

```powershell
$exportItem = Get-Item -LiteralPath $backupFile
$exportHash = (Get-FileHash -LiteralPath $backupFile -Algorithm SHA256).Hash

# Record these fields only in the restricted change record; do not paste into reports/tickets.
# database_name   = vijay-visuals-marketplace
# database_id     = 5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c
# utc_timestamp   = $stamp
# operator        = [OPERATOR_NAME]
# output_path     = $backupFile
# file_size       = $exportItem.Length
# sha256          = $exportHash
# reason          = Stage 4 backup and isolated restore drill
# retention_owner = [RETENTION_OWNER]
# deletion_date   = $deletionDate
```

Before every restore use, recompute and require an exact match:

```powershell
$hashBeforeRestore = (Get-FileHash -LiteralPath $backupFile -Algorithm SHA256).Hash
if ($hashBeforeRestore -ne $exportHash) {
  throw "SHA-256 mismatch. Stop and obtain approval for a new export."
}
```

Stop conditions:

- File missing or zero length.
- Hash mismatch with the custody record.
- Custody fields stored outside the restricted change system.
- Any attempt to copy export contents into a report or ticket.

## 7. Stage D — disposable D1 database creation

Approval dependency: O-04, O-07.

```powershell
npx.cmd wrangler d1 list
npx.cmd wrangler d1 create $drillDb --location apac
```

Two-person gate before creation:

- Operator and observer confirm `[CLOUDFLARE_ACCOUNT]`.
- Confirm no existing database has name `[DRILL_DB_NAME]`.
- Confirm location is `apac`.
- Confirm the name is not `vijay-visuals-marketplace` and is not ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`.
- Confirm no `--env production` flag is present.

Stop if the account, name, location or existing-resource state is uncertain.

## 8. Stage E — isolated restore into disposable database only

Approval dependency: O-05.

Final target assertion:

```powershell
if ($drillDb -eq $forbiddenProductionName -or $drillDb -eq $forbiddenProductionId) {
  throw "Production target detected. Restore prohibited."
}
```

Restore command:

```powershell
npx.cmd wrangler d1 execute $drillDb --remote --file $backupFile
```

This command must satisfy all of the following:

- Contains `vijay-visuals-restore-drill-[UTC_STAMP]`.
- Contains `--remote`.
- Contains `--file $backupFile`.
- Does **not** contain `--env production`.
- Does **not** contain `vijay-visuals-marketplace`.
- Does **not** contain `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`.
- Does not run a migration.
- Does not output row contents.

Stop immediately on any SQL error.

## 9. Stage F — read-only post-restore verification

Approval dependency: O-05. Run only read-only `SELECT`/`PRAGMA` checks against `[DRILL_DB_NAME]`.

```powershell
npx.cmd wrangler d1 execute $drillDb --remote --command "SELECT (SELECT COUNT(*) FROM sqlite_master WHERE type='table') AS all_tables, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name LIKE 'sqlite_%') AS sqlite_internal_tables, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%') AS user_tables;"
npx.cmd wrangler d1 execute $drillDb --remote --command "SELECT id, name FROM d1_migrations ORDER BY id;"
npx.cmd wrangler d1 execute $drillDb --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name='platform_owner';"
npx.cmd wrangler d1 execute $drillDb --remote --command "PRAGMA table_info(payment_webhook_events);"
npx.cmd wrangler d1 execute $drillDb --remote --command "PRAGMA table_info(cashfree_seller_settlements);"
npx.cmd wrangler d1 execute $drillDb --remote --command "PRAGMA table_info(crm_contacts_leads);"
npx.cmd wrangler d1 execute $drillDb --remote --command "PRAGMA index_list(tenant_memberships);"
npx.cmd wrangler d1 execute $drillDb --remote --command "PRAGMA index_list(finance_ledger);"
npx.cmd wrangler d1 execute $drillDb --remote --command "SELECT status, COUNT(*) AS row_count, COUNT(DISTINCT public_slug) AS distinct_slugs FROM customer_website_publications GROUP BY status ORDER BY status;"
npx.cmd wrangler d1 execute $drillDb --remote --command "SELECT (SELECT COUNT(*) FROM payment_webhook_events) AS payment_webhook_events, (SELECT COUNT(*) FROM cashfree_seller_settlements) AS cashfree_seller_settlements, (SELECT COUNT(*) FROM auth_email_otps) AS auth_email_otps, (SELECT COUNT(*) FROM d1_migrations) AS d1_migrations;"
```

### Acceptance targets

| Check | Required result |
|---|---|
| SHA-256 before restore | Exact match with O-03 custody record |
| `all_tables` | `64` |
| `sqlite_internal_tables` | `1` |
| `user_tables` | `63` |
| Internal table name | `sqlite_sequence` only |
| Migration ledger | Exactly `0001`–`0013`, `13` rows; `0031` unapplied |
| `platform_owner` table | Absent |
| `payment_webhook_events.payment_id_normalized` | Absent |
| `cashfree_seller_settlements.idempotency_key` | Absent |
| `crm_contacts_leads.enquiry_fingerprint` | Absent |
| `tenant_memberships` unique index | Present (`unique=1`) |
| `finance_ledger` unique index | Absent |
| `customer_website_publications` | `5` rows total, `5` distinct slugs; `3` published, `2` unpublished |
| `payment_webhook_events` rows | `3` |
| `cashfree_seller_settlements` rows | `0` |
| `auth_email_otps` rows | `2`; no OTP values printed |
| `d1_migrations` rows | `13` |
| Restore SQL errors | None |
| Verification output | No customer rows or PII values |

If any acceptance target differs, stop, preserve evidence and do not delete the disposable database until the owner decides.

## 10. Stage G — evidence capture

Record only in `[CHANGE_RECORD_ID]`:

- Approval IDs and signed timestamps for O-01–O-09.
- Operator, observer and hash recorder names.
- Cloudflare account name/reference and two-person confirmation.
- Change window and actual UTC start/end times.
- Production identity recheck result.
- Exact export output path, file size and SHA-256.
- Disposable database exact name, ID and location.
- Restore command target confirmation and absence of `--env production`.
- Verification command outputs or assertion summary only, with no PII/row contents.
- SQL errors, if any.
- Retention owner, deletion owner and deletion date.
- Evidence custodian and final disposition.

Do not place this evidence in a repository, worktree, chat, ticket attachment or public report.

## 11. Stage H — disposable database deletion

Approval dependency: O-06 must be separately signed after Stage F evidence is saved.

Final two-person target check:

```powershell
if ($drillDb -eq $forbiddenProductionName -or $drillDb -eq $forbiddenProductionId -or $drillDb -notlike 'vijay-visuals-restore-drill-*') {
  throw "Invalid deletion target."
}
```

Deletion command:

```powershell
npx.cmd wrangler d1 delete $drillDb
```

Deletion rules:

- Target must be `[DRILL_DB_NAME]` only.
- Must not include `--env production`.
- Must not contain `vijay-visuals-marketplace` or `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`.
- Evidence must be saved before deletion.
- Export retention/disposition remains under O-02/O-08; this command does not delete the backup file.
- Production database must never be deleted or modified.

## 12. Migration prohibition

O-09 records acknowledgement only. This Stage 4 runbook does **not** authorize or contain migration execution.

- Do not run `wrangler d1 migrations apply` against Production or any other target as part of Stage 4.
- Do not alter `wrangler.toml`, migration directories, bindings or `0031` artifacts under this runbook.
- Do not treat a successful restore drill as approval to migrate.
- Future migration requires reviewed source/config promotion, an approved migration set, duplicate-key/idempotency checks, snapshot rollback readiness and a separate signed Production change record.

## 13. Approval-to-step mapping

| Step | Requires | Cloudflare access | Owner status |
|---|---|---|---|
| Stage A identity recheck | O-01, O-07 | Read-only production D1 visibility | **NOT SIGNED** |
| Stage B export | O-01, O-02, O-07, O-08 | Production D1 export | **NOT SIGNED** |
| Stage C SHA-256 custody | O-03 | Secure file access only | **NOT SIGNED** |
| Stage D disposable creation | O-04, O-07 | D1 create in approved account | **NOT SIGNED** |
| Stage E isolated restore | O-05 | D1 execute on disposable DB | **NOT SIGNED** |
| Stage F verification | O-05 | Read-only D1 execute on disposable DB | **NOT SIGNED** |
| Stage G evidence | O-03, O-08 | No new Cloudflare access assumed | **NOT SIGNED** |
| Stage H deletion | O-06 | D1 delete on disposable DB | **NOT SIGNED** |
| Any migration | O-09 acknowledgement plus separate approvals | Not included | **NOT AUTHORIZED** |

## 14. Final runbook decision

| Item | Status |
|---|---|
| Commands prepared | YES |
| Local safeguards prepared | YES |
| Remote actions executed | NONE |
| Owner approvals signed | `0/9` |
| Secure storage verified | NO |
| Cloudflare operator access verified for write steps | NO |
| Export evidence | NONE |
| Restore proof | NONE |
| Migration authorized | NO |
| **Stage 4 execution status** | **BLOCKED** |
