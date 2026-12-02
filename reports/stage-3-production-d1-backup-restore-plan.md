# Stage 3 — Production D1 backup and restore safety plan

- **Generated:** 2026-11-29
- **Stage:** Stage 3 — Production D1 backup and restore readiness.
- **Mode:** Read-only audit and planning only.
- **Production action performed:** **NONE.** No export, database creation, SQL write, migration, restore, deployment, DNS, secret, Cashfree, payment, refund, payout, OTP or email action was performed.
- **Production D1 identity:** `vijay-visuals-marketplace`, ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`, environment `production`.
- **Audited source HEAD:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`.
- **Verdict:** **PLAN READY / EXECUTION BLOCKED.** The plan is complete locally; export, checksum capture, restore drill and any migration remain gated on explicit owner and Cloudflare/provider access.

## 1. Executive counts

### Stage 3 backup/restore evidence matrix

| Classification | PASS | FAIL | BLOCKED | Checks |
|---|---:|---:|---:|---:|
| Locally verified PASS | 18 | 0 | 0 | 18 |
| Remotely verified PASS (carried forward, not re-run here) | 7 | 0 | 0 | 7 |
| BLOCKED pending explicit owner approval | 0 | 0 | 7 | 7 |
| BLOCKED pending Cloudflare/provider access | 0 | 0 | 5 | 5 |
| **Total** | **25** | **0** | **12** | **37** |

### Stage 3 aggregate across both deliverables

| Report | PASS | FAIL | BLOCKED | Checks |
|---|---:|---:|---:|---:|
| This backup/restore plan | 25 | 0 | 12 | 37 |
| `reports/stage-3-production-migration-dependency-map.md` | 19 | 6 | 10 | 35 |
| **Stage 3 total** | **44** | **6** | **22** | **72** |

No new FAIL was created in Stage 3. The 6 FAILs identify unsafe or incomplete conditions already present in source/configuration/migration state and are tracked in `reports/stage-3-production-migration-dependency-map.md`; they are not cleared by this plan.

## 2. What was reviewed

- `reports/final-external-launch-readiness-audit.md` — `66 PASS / 8 FAIL / 22 BLOCKED`; external launch remains DO NOT LAUNCH.
- `reports/production-d1-backup-restore-readiness.md` — read-only inventory; `7 PASS / 5 FAIL / 4 BLOCKED` in its own matrix; inventory state `0001`–`0013` applied, `0031` unapplied.
- `reports/production-deployment-verification.md` — Production code deployment stopped; D1 incompatibility critical blocker.
- `reports/production-d1-migration-execution-plan.md` — migration ordering, idempotency and rollback strategy.
- `reports/stage-2-two-storefront-tenant-isolation-report.md` — `337 PASS / 0 FAIL / 1 BLOCKED`; live two-tenant pair still blocked.
- Prior read-only evidence directory: `C:\Users\vijay\AppData\Local\Temp\opencode\production-d1-inventory-final`.

### 2.1 Existing D1 tooling inventory

Existing plan-only procedure:

- `reports/production-d1-backup-restore-readiness.md:201-262` documents the full remote export, SHA-256 custody, isolated restore-drill commands and acceptance targets. Nothing there was executed in Stage 3.
- `reports/production-d1-migration-execution-plan.md:93-101` requires a verified backup before any migration and states that rollback is snapshot-only where no SQL rollback exists.
- `docs/PREVIEW_CASHFREE_DEPLOY_ROLLBACK_RUNBOOK.md:39,71,76-92,110-121` documents a local-only drill, dedicated rollback SQL coverage and snapshot-only restore rules.
- `docs/GLOBAL_PRODUCTION_RELEASE_PLAN.md:3,14-17,45-50` and `docs/PRODUCTION_DEPLOYMENT_AND_OPERATIONS.md:3,65-69,92-111` contain historical/superseded export and restore commands. They are not executable authority for this stage.

Existing automated tooling:

- `scripts/test-preview-backup-restore.ts:1-187` is a local in-memory SQLite export → SHA-256 → mutate → restore → SHA-256 drill using synthetic data only. It is wired as `npm run test:backup-restore` at `package.json:27`. It does not touch remote D1.
- `functions/api/owner/tenants/[tenantId]/versions.ts:18-38` confirms `autoSnapshotOnPublish: false` and `scheduledDailySnapshot: false`; no automatic Production snapshot exists.
- `functions/api/owner/tenants/[tenantId]/backup-verify.ts:59-91` and `full-export.ts:194-214` compute application-level SHA-256 values for tenant JSON snapshots/exports; they are not database dumps.
- No automated remote snapshot job, no automated restore script, no checksum manifest verifier, no secure offsite storage mechanism and no disposable-DB cleanup automation were found.

Legacy local SQL dumps exist at `production_pre_cashfree_backup.sql` and `.backup_pre_implementation/production_d1_backup_20261121.sql`. They are ignored by Git, unencrypted and contain real data. They were not opened, copied or used as Stage 3 evidence; they must be treated as sensitive and excluded from reports/tickets.

## 3. Boundaries observed in this stage

- No Production D1 export was taken.
- No local, remote, disposable or Production database was created or modified.
- No `INSERT`, `UPDATE`, `DELETE`, `ALTER`, `DROP`, migration apply or restore command was executed.
- No Cloudflare API/dashboard write action was performed.
- No deployment, commit, push, merge, reset, clean, stash or discard was performed.
- No DNS, secret, Cashfree, payment, refund, payout, OTP or email change was performed.
- No customer PII, OTP value, token, secret or credential was inspected or recorded.
- The audited worktree remains dirty/uncommitted at HEAD `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`.

## 4. Exact database identity verification

The authorized operator must verify the target immediately before any export:

| Field | Required value |
|---|---|
| Pages project | `vijay-visuals-site` |
| Environment | `production` |
| Binding name | `DB` |
| Database name | `vijay-visuals-marketplace` |
| Database ID | `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c` |
| Migration directory in audited worktree | `cloudflare/d1/production` |
| Migration directory at committed HEAD | `cloudflare/d1/migrations` — **unsafe for Production** |

Read-only identity confirmation command for the authorized operator:

```powershell
npx.cmd wrangler d1 execute vijay-visuals-marketplace --env production --remote --command "SELECT 'identity-guard' AS check_name, 1 AS ok;"
```

Acceptance: output must name `vijay-visuals-marketplace`, show the exact ID in Wrangler's remote-database line, and report `changed_db: false`, `rows_written: 0`.

Stop if the name or ID differs. Do not rely on a dashboard label alone.

## 5. Safe full export plan — NOT EXECUTED

### 5.1 Prerequisites

1. Written owner approval naming the operator and change window.
2. Confirmation that Production is the intended source.
3. A secure storage path outside every repository/worktree, for example:
   `C:\SecureBackups\VijayVisuals\Production\D1\`
4. Access restriction to the named operator; encryption at rest; no unmanaged cloud sync.
5. Confirmation that the export contains real data, including sensitive/PII tables, and must be treated as a secret.

### 5.2 Export command

```powershell
npx.cmd wrangler d1 export vijay-visuals-marketplace --env production --remote --output C:\SecureBackups\VijayVisuals\Production\D1\vv-prod-d1-YYYYMMDDTHHMMSSZ.sql
```

Mandatory rules:

- `--remote` is mandatory; Wrangler defaults to a local DB without it.
- Export the whole database. Do **not** use `--table` or `--no-data` for the authoritative backup.
- Do not write the export into `D:\VIJAY_VISUALS_PROJECTS\vvv`, any worktree, `dist`, `reports`, or a synced folder.
- Do not print, paste or attach the SQL file to any report or ticket.

Expected format: a plain SQLite SQL dump containing schema and data statements suitable for `wrangler d1 execute --file`.

### 5.3 SHA-256 checksum procedure

```powershell
Get-FileHash -LiteralPath C:\SecureBackups\VijayVisuals\Production\D1\vv-prod-d1-YYYYMMDDTHHMMSSZ.sql -Algorithm SHA256 | Format-List
```

Record in a restricted change record, not in customer-facing reports:

- database name and ID;
- UTC export timestamp;
- operator name;
- output path;
- file size;
- SHA-256 value;
- reason for export;
- retention and deletion owner.

Before every restore-drill use, recompute the hash and require an exact match. Any mismatch invalidates the backup; stop and re-export under approval.

### 5.4 Backup integrity verification

After export and before any drill:

1. File exists, size is non-zero and path is outside repositories.
2. SHA-256 is recorded and reproducible.
3. First lines of the SQL file contain SQLite-compatible schema/data statements; do not print row contents.
4. A read-only metadata comparison against the prior inventory is prepared: expected 64 tables, migration ledger `0001`–`0013`, `platform_owner` absent.
5. The file is not copied into source control, chat, email or unencrypted storage.

## 6. Isolated restore drill — NOT EXECUTED

### 6.1 Disposable D1 requirements

| Requirement | Value/rule |
|---|---|
| Database name | `vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ` |
| Location | `apac`, matching the prior Production inventory region |
| Environment | **No Production environment flag** |
| Access | Named operator only |
| Lifetime | Temporary; deletion requires separate approval |
| Label | Clearly marked `RESTORE DRILL — NOT PRODUCTION` |

The disposable database must never be named `vijay-visuals-marketplace` and must never use ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`.

### 6.2 Restore procedure

```powershell
npx.cmd wrangler d1 list
```

Two-person gate: confirm the drill database name, account and location before writing. Then:

```powershell
npx.cmd wrangler d1 create vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --location apac
```

Recompute the backup checksum, then restore only into the disposable database:

```powershell
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --file C:\SecureBackups\VijayVisuals\Production\D1\vv-prod-d1-YYYYMMDDTHHMMSSZ.sql
```

Never substitute the Production database name, ID or `--env production` in the restore command.

### 6.3 Schema, table, count and migration-state verification

Run only read-only checks on the disposable database:

```powershell
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --command "SELECT COUNT(*) AS table_count FROM sqlite_master WHERE type='table'"
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --command "SELECT id,name FROM d1_migrations ORDER BY id"
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --command "SELECT type,name,tbl_name FROM sqlite_master WHERE type IN ('table','index') ORDER BY type,name,tbl_name"
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name='platform_owner'"
```

Acceptance targets:

| Check | Expected |
|---|---|
| `table_count` | `64` |
| Migration ledger | exactly `0001`–`0013` |
| `platform_owner` | absent, matching current Production |
| Dependency columns | `payment_id_normalized`, `idempotency_key`, `enquiry_fingerprint` missing, matching current Production |
| Unique indexes | `tenant_memberships` unique index present; `finance_ledger` unique index missing |
| Restore execution | no SQL errors |
| Non-PII ledger counts | `payment_webhook_events=3`, `cashfree_seller_settlements=0`, `auth_email_otps=2`, `d1_migrations=13` |

No customer data rows may be printed during verification.

### 6.4 Cleanup plan for disposable resources

1. Save the drill evidence, checksum, operator and timestamps in the restricted change record.
2. Confirm the drill database name is not the Production database.
3. Delete the disposable D1 database only under a separate explicit approval:
   `npx.cmd wrangler d1 delete vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ`
4. Retain or destroy the encrypted export per owner retention policy; never leave it in a repository.
5. Record final disposition. Do not delete Production resources under any circumstance.

## 7. Rollback and safety steps

- A D1 migration is not rolled back by a Pages deployment rollback. Track D1 and Pages separately.
- No SQL rollback exists for many migrations; treat rollback as snapshot-only unless a reviewed rollback SQL exists.
- Dedicated rollback SQL exists only for a limited subset (`0002`–`0007`, `0009`, `0029`, `0031` per prior reports).
- `0031` rollback removes the owner singleton row and cannot restore a wrong pre-existing owner row.
- Stop immediately on checksum mismatch, unexpected table count, unexpected migration ledger, unexpected owner table, or any SQL error during drill.
- No Production migration is authorized by this document.

## 8. Evidence matrix

| ID | Check | Classification | Verdict | Evidence / requirement |
|---|---|---|---|---|
| B-01 | Prior Stage 1/2 and D1 reports reviewed | Local | PASS | Five named reports reviewed; counts reconciled |
| B-02 | Production identity recorded from audited worktree | Local | PASS | `vijay-visuals-marketplace`, ID `5e6c67d1-...` |
| B-03 | Working-tree binding separation verified | Local | PASS | Audited `wrangler.toml:17-21` uses `cloudflare/d1/production` |
| B-04 | Export plan uses `--remote` and full database | Local | PASS | Section 5.2; no `--table`/`--no-data` |
| B-05 | SHA-256 procedure specified | Local | PASS | Section 5.3 |
| B-06 | Secure storage outside repository specified | Local | PASS | Section 5.1/5.2 |
| B-07 | Sensitive data handling specified | Local | PASS | Export treated as secret; no PII printed |
| B-08 | Restore drill targets disposable DB only | Local | PASS | Section 6.1/6.2 |
| B-09 | Restore-state verification defined | Local | PASS | Section 6.3 |
| B-10 | Disposable cleanup requires approval | Local | PASS | Section 6.4 |
| B-11 | Rollback/snapshot-only strategy stated | Local | PASS | Section 7 |
| B-12 | No export executed in Stage 3 | Local | PASS | This report is plan-only |
| B-13 | No SQL write/migration/restore/deploy executed | Local | PASS | No such command run |
| B-14 | Preservation baseline rechecked | Local | PASS | Audited `230/272/0/42`; primary `230/237/12/19` after both Stage 3 reports |
| B-15 | Existing plan-only export/restore procedure located | Local | PASS | `production-d1-backup-restore-readiness.md:201-262` |
| B-16 | Local synthetic backup/restore drill located | Local | PASS | `scripts/test-preview-backup-restore.ts`, `package.json:27` |
| B-17 | Legacy ignored SQL dumps identified for exclusion | Local | PASS | Paths recorded in section 2.1; no row content inspected |
| B-18 | Application auto-snapshot disabled state verified | Local | PASS | `versions.ts:23-24` |
| R-01 | Remote database name/ID | Remote carried | PASS | `04b_d1_migrations_ledger.txt` remote line |
| R-02 | Migration ledger `0001`–`0013` | Remote carried | PASS | `04b_d1_migrations_ledger.txt` |
| R-03 | `0031` unapplied | Remote carried | PASS | `01b_migrations_list_text.txt` |
| R-04 | Table count 64 | Remote carried | PASS | `09_table_count.txt` |
| R-05 | `platform_owner` absent | Remote carried | PASS | `08_platform_owner_exists.txt` |
| R-06 | Dependency columns missing | Remote carried | PASS | `06d_expected_column_checks_corrected.txt` |
| R-07 | Prior queries were read-only | Remote carried | PASS | `changed_db: false`, `rows_written: 0` in evidence files |
| O-01 | Full Production export performed | Owner approval | BLOCKED | Requires written approval and named operator |
| O-02 | Checksum/custody sign-off | Owner approval | BLOCKED | Restricted change record not created |
| O-03 | Disposable D1 creation approved | Owner approval | BLOCKED | Separate approval required |
| O-04 | Restore drill execution approved | Owner approval | BLOCKED | Separate approval required |
| O-05 | Disposable DB deletion approved | Owner approval | BLOCKED | Destructive cleanup approval required |
| O-06 | Production-only gap migration set approved | Owner approval | BLOCKED | See dependency map report |
| O-07 | Production change window/operator named | Owner approval | BLOCKED | Not provided in this read-only stage |
| C-01 | Live Cloudflare dashboard binding state | Cloudflare access | BLOCKED | Not inspected; names/IDs only may be confirmed |
| C-02 | Export file creation | Cloudflare access | BLOCKED | Requires authenticated Cloudflare access |
| C-03 | Restore drill DB creation | Cloudflare access | BLOCKED | Requires Cloudflare account permission |
| C-04 | Independent post-restore verification | Cloudflare access | BLOCKED | Requires access to disposable DB |
| C-05 | Owner singleton identity verification | Cloudflare/provider access | BLOCKED | Requires authorized session; no secrets may be printed |

## 9. Approvals required

1. Explicit owner authorization for a full remote Production D1 export, with named operator and maintenance window.
2. Owner approval of secure storage path, retention and checksum custody.
3. Owner approval to create a disposable D1 database for the restore drill.
4. Owner approval to execute the restore drill against that disposable database only.
5. Separate owner approval to delete the disposable database after evidence capture.
6. Cloudflare authenticated access for the named operator to export, create the drill DB, verify and delete it.
7. Separate review/approval of the Production-only gap migration set before any migration.
8. Separate Production change approval for any future migration or deployment.

## 10. Next stage

**Stage 4 — approved backup and isolated restore drill.** It begins only after approvals 1–5 and Cloudflare access 6 are granted. Stage 4 must produce a verified export, SHA-256 record and disposable-database restore proof. No Production migration, deployment or external launch follows automatically.

## 11. Evidence locations

- `reports/final-external-launch-readiness-audit.md`
- `reports/production-d1-backup-restore-readiness.md`
- `reports/production-deployment-verification.md`
- `reports/production-d1-migration-execution-plan.md`
- `reports/stage-2-two-storefront-tenant-isolation-report.md`
- `reports/stage-3-production-migration-dependency-map.md`
- `scripts/test-preview-backup-restore.ts`
- `package.json` (`test:backup-restore`)
- `functions/api/owner/tenants/[tenantId]/versions.ts`
- `docs/PREVIEW_CASHFREE_DEPLOY_ROLLBACK_RUNBOOK.md`
- `C:\Users\vijay\AppData\Local\Temp\opencode\production-d1-inventory-final\01b_migrations_list_text.txt`
- `C:\Users\vijay\AppData\Local\Temp\opencode\production-d1-inventory-final\04b_d1_migrations_ledger.txt`
- `C:\Users\vijay\AppData\Local\Temp\opencode\production-d1-inventory-final\06d_expected_column_checks_corrected.txt`
- `C:\Users\vijay\AppData\Local\Temp\opencode\production-d1-inventory-final\08_platform_owner_exists.txt`
- `C:\Users\vijay\AppData\Local\Temp\opencode\production-d1-inventory-final\09_table_count.txt`
