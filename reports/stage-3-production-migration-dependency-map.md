# Stage 3 — Production D1 migration dependency map

- **Generated:** 2026-11-29
- **Stage:** Stage 3 — read-only Production D1 backup/restore and migration readiness.
- **Mode:** Read-only audit and planning only.
- **Production action performed:** **NONE.** No export, database creation, SQL write, migration, restore, deployment, DNS, secret, Cashfree, payment, refund, payout, OTP or email action was performed.
- **Audited source HEAD:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`.
- **Audited worktree:** `C:\Users\vijay\AppData\Local\Temp\opencode\vvv-latest-preview-owner`.
- **Production binding:** `vijay-visuals-marketplace`, ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`, environment `production`.
- **Verdict:** **MIGRATION PLAN READY / EXECUTION BLOCKED.** The exact gap sequence is identified, but it must not be applied without a verified backup, duplicate-key review, owner approval and Cloudflare/provider access.

## 1. Executive counts

### Stage 3 migration dependency-map evidence matrix

| Classification | PASS | FAIL | BLOCKED | Checks |
|---|---:|---:|---:|---:|
| Locally verified PASS | 12 | 0 | 0 | 12 |
| Remotely verified PASS (carried forward from read-only inventory, not re-run here) | 7 | 0 | 0 | 7 |
| Locally verified FAIL / unsafe condition identified | 0 | 6 | 0 | 6 |
| BLOCKED pending explicit owner approval | 0 | 0 | 6 | 6 |
| BLOCKED pending Cloudflare/provider access | 0 | 0 | 4 | 4 |
| **Total** | **19** | **6** | **10** | **35** |

### Stage 3 aggregate across both deliverables

| Report | PASS | FAIL | BLOCKED | Checks |
|---|---:|---:|---:|---:|
| `reports/stage-3-production-d1-backup-restore-plan.md` | 25 | 0 | 12 | 37 |
| `reports/stage-3-production-migration-dependency-map.md` | 19 | 6 | 10 | 35 |
| **Stage 3 total** | **44** | **6** | **22** | **72** |

The 6 FAILs are unsafe or incomplete conditions **identified and documented**, not new failures created by Stage 3. The remote PASS entries are carried forward from the prior read-only Production inventory and were not re-checked against Production in this stage.

## 2. Sources reviewed

- `reports/final-external-launch-readiness-audit.md`
- `reports/production-d1-backup-restore-readiness.md`
- `reports/production-deployment-verification.md`
- `reports/production-d1-migration-execution-plan.md`
- `reports/stage-2-two-storefront-tenant-isolation-report.md`
- Prior read-only evidence: `C:\Users\vijay\AppData\Local\Temp\opencode\production-d1-inventory-final`
- Audited migration sources:
  - `cloudflare/d1/schema.sql`
  - `cloudflare/d1/migrations/0001_...sql` through `0030_website_package_entitlement_idempotency.sql`
  - `cloudflare/d1/production/0031_production_owner_singleton.sql`
  - `cloudflare/d1/production-rollback/0031_production_owner_singleton_rollback.sql`
  - `cloudflare/d1/rollback/0002`–`0007`, `0009`, `0029`

## 3. Current Production migration state

From the prior read-only inventory (`04b_d1_migrations_ledger.txt`, `01b_migrations_list_text.txt`, `09_table_count.txt`):

| Item | State |
|---|---|
| Applied ledger rows | 13: `0001`–`0013` |
| Unapplied shared-chain migrations | `0014`–`0030` (17 migrations) |
| Unapplied Production-owned migration | `0031_production_owner_singleton.sql` |
| Total tables | 64 |
| `platform_owner` | Absent |
| `tenant_lifetime_entitlements` | Absent |
| `tenant_services` | Absent |
| `order_return_requests` | Absent |
| `platform_feedback` | Absent |
| `business_locations` | Absent |
| `platform_announcements` | Absent |

Important ledger/object mismatch: some objects from later migrations already exist in Production even though their ledger rows are absent. Examples are `auth_email_otps` from `0014`, the `tenant_memberships` unique index associated with `0015`, and `vv_audit_log` associated with `0026`. Therefore the gap set is **not** a simple “apply all missing numbers and assume empty schemas”. Every statement must be reconciled against live schema metadata before execution.

## 4. Exact required migration sequence

The audited code requires the following sequence after the already-applied `0001`–`0013`. This is a **plan only**; nothing was executed.

| Order | Migration | Prerequisite | Purpose / dependency | Safety classification |
|---:|---|---|---|---|
| 1 | `0014_auth_email_otps.sql` | `0003` tables | OTP request/rate-limit table and indexes. Table object already exists in Production; ledger row missing. | Additive `IF NOT EXISTS`; verify object/ledger mismatch before applying. |
| 2 | `0015_free_start_and_multi_tenant_builder.sql` | `0002`, `0003`, `0004` | Free Start plan row and tenant/domain/payout/subscription indexes. | Repeatable `INSERT OR IGNORE` + `IF NOT EXISTS`; data-changing plan seed; owner approval required. |
| 3 | `0016_lifetime_entitlements.sql` | `0003`, `0004`, `0015` | Creates `tenant_lifetime_entitlements`, `platform_payment_entitlements`, unique/partial indexes and legacy backfill. | Data-changing backfill; duplicate-key risk; snapshot-only rollback. |
| 4 | `0017_customer_wishlists.sql` | `0003` | Wishlist table/index. | Additive `IF NOT EXISTS`. |
| 5 | `0018_password_reset_rate_limits.sql` | `0003` | Password-reset rate-limit table. | Additive `IF NOT EXISTS`. |
| 6 | `0019_cashfree_idempotency.sql` | `0011`, `0012` | Adds `payment_id_normalized`, settlement/notification `idempotency_key` and partial unique indexes. | **Non-idempotent plain `ALTER TABLE`**; payment/Cashfree approval required. |
| 7 | `0020_cashfree_settlement_key_enforcement.sql` | `0019` | Triggers rejecting blank settlement idempotency keys on future writes. | Additive triggers; changes future settlement-write behavior. |
| 8 | `0021_whatsapp_enquiry_idempotency.sql` | `0003` | Adds `crm_contacts_leads.enquiry_fingerprint`, partial unique index and `whatsapp_send_claims`. | **Non-idempotent plain `ALTER TABLE`**; changes enquiry/send behavior. |
| 9 | `0022_rider_earnings_idempotency.sql` | `0003` | `finance_ledger` unique index on `(website_id, category, reference_id)`. | Repeatable `CREATE UNIQUE INDEX IF NOT EXISTS`, but fails on duplicate existing keys. |
| — | `0023_platform_owner_singleton.sql` | Preview chain | Preview-only owner variant. | **DO NOT APPLY TO PRODUCTION.** Replaced by `0031`. |
| — | `0024_platform_owner_provision_token.sql` | Preview chain | Preview-only temporary owner provisioning token table. | **DO NOT APPLY TO PRODUCTION.** |
| — | `0025_platform_owner_remove_provision_token.sql` | Preview chain | Preview-only cleanup with `DROP TABLE platform_owner_provision`. | **Destructive and Preview-only. DO NOT APPLY TO PRODUCTION.** |
| 10 | `0026_preview_completion_tables.sql` | `0003`, `0022` | Creates `platform_feedback`, `business_locations`, `platform_announcements`; also declares `vv_audit_log` and indexes. | Additive `IF NOT EXISTS`; overlapping `vv_audit_log` definition must be reconciled. |
| 11 | `0027_tenant_service_catalog.sql` | `0001`, `0003` | Creates `tenant_services` and index. Required by service-catalog endpoints. | Additive `IF NOT EXISTS`. |
| 12 | `0028_order_return_requests.sql` | `0003`, `0012` | Creates `order_return_requests` and indexes. | Additive `IF NOT EXISTS`. |
| 13 | `0029_template_marketplace_pricing.sql` | `0003`, `0015` | Seeds inactive zero-price `tpl-*` SKUs. Marked “strictly additive source only — not applied in this Preview implementation”. | Data seeding with `INSERT OR IGNORE`; owner/pricing approval required. Dedicated rollback exists. |
| 14 | `0030_website_package_entitlement_idempotency.sql` | `0016`, `0015` | Adds `payment_reference` and subscription `idempotency_key` plus partial unique indexes. | **Non-idempotent plain `ALTER TABLE`s**; payment approval required. |
| 15 | `0031_production_owner_singleton.sql` | `0003`, owner identity approval; skip `0023`–`0025` | Creates `platform_owner`, unique email index, singleton insert guard and inserts the exact approved Production owner identity. | Singleton guard; insert is conditional but does not repair a wrong pre-existing row. Rollback is destructive. |

Required applied count after the gap set: **`0001`–`0022` (22), skip `0023`–`0025`, `0026`–`0030` (5), `0031` (1) = 28 ledger migrations**. Preview-only `0023`–`0025` must remain absent from Production.

`0031` executable SQL is identical across the three local worktrees that contain it; only comment wording differs. Its rollback file is byte-identical across those worktrees. No file was copied or modified.

## 5. Dependency gaps to verify before any migration

| Gap class | Current evidence | Required preflight |
|---|---|---|
| Ledger gap | `0001`–`0013` only; `0014`–`0031` unapplied | Re-run `migrations list` and `SELECT id,name FROM d1_migrations ORDER BY id` immediately before any change. |
| Missing tables | `platform_owner`, `tenant_lifetime_entitlements`, `tenant_services`, `order_return_requests`, `platform_feedback`, `business_locations`, `platform_announcements`, `customer_wishlists`, `password_reset_rate_limits`, `whatsapp_send_claims`, `platform_payment_entitlements` | Compare against `sqlite_master` and `pragma_table_info`; do not assume absence from one old report. |
| Missing columns | `payment_webhook_events.payment_id_normalized`, `cashfree_seller_settlements.idempotency_key`, `notification_logs.idempotency_key`, `crm_contacts_leads.enquiry_fingerprint`, `tenant_subscriptions.idempotency_key`; `tenant_lifetime_entitlements.payment_reference` once table exists | Check each column; plain `ALTER` will fail if any already exists. |
| Missing indexes | `idx_cf_webhook_payment_identity`, `idx_cf_settlements_idempotency_key`, `idx_notification_logs_idempotency_key`, `idx_crm_leads_enquiry_fingerprint`, `idx_finance_ledger_website_category_reference`, `idx_tenant_lifetime_payment_reference`, `idx_tenant_subscriptions_idempotency_key`, `idx_platform_owner_email` | Check `sqlite_master`. `tenant_memberships` unique index is already present and must not be duplicated. |
| Missing triggers | `trg_cashfree_settlements_require_idempotency_key`, `trg_cashfree_settlements_keep_idempotency_key`, `platform_owner_singleton_insert_guard` | Check `sqlite_master WHERE type='trigger'`. |
| Duplicate-key risk | `0016`, `0019`, `0021`, `0022`, `0030` create partial/full unique indexes | Check duplicates before creating indexes. `INSERT OR IGNORE` in `0016` can silently skip duplicate legacy rows. |
| Overlapping definitions | `vv_audit_log` defined in `schema.sql:86-94` and `0026:56-69`; `idx_tenant_domains_website` in `0002:59` and `0015:29`; `website_templates` seeded in `0003` and `0005` | Reconcile definitions before relying on audit/template data. `IF NOT EXISTS` reduces fatal risk but not semantic drift. |
| Config mismatch | Primary workspace and committed HEAD point Production at shared `cloudflare/d1/migrations`; audited worktree points to `cloudflare/d1/production` but is uncommitted | Fix/commit binding separation under explicit approval. Do not migrate from committed HEAD as it stands. |
| Source availability | `cloudflare/d1/production/` and `production-rollback/` exist in the audited worktree but not in the primary workspace | Use the audited worktree as the source of truth; do not copy files or modify the workspace in this stage. |
| Unresolved table names | Prior reports mention `tenants`, `website_packages`, `website_package_entitlements`; audited SQL defines no such tables | Treat as a code/report naming mismatch requiring owner/source reconciliation; do not invent DDL. |

## 6. Destructive, non-idempotent and unsafe steps

| Migration | Risk | Required control |
|---|---|---|
| `0012` | Drops and rebuilds `store_orders` (`DROP TABLE` at `:54`, rename at `:56`). | Already applied. Never re-run. If rollback is ever considered, restore from verified snapshot only. |
| `0013` | 24 plain `ALTER TABLE ... ADD COLUMN` statements. | Already applied. Never re-run. |
| `0008` | Six data-overwriting `UPDATE subscription_plans` statements. | Already applied. Never re-run; repeated runs could overwrite owner-configured quotas. |
| `0016` | Legacy backfill with `INSERT OR IGNORE` into entitlement tables. | Check duplicates and legacy subscription rows first; owner review of business meaning. |
| `0019` | Three plain `ALTER TABLE` statements. | Pre-check columns; single-shot execution; verified backup. |
| `0020` | New settlement-write triggers can reject blank keys. | Cashfree/payment owner approval; application write-path readiness check. |
| `0021` | Plain `ALTER TABLE` plus enquiry fingerprint uniqueness. | Pre-check column and duplicate fingerprints; WhatsApp/enquiry behavior approval. |
| `0022` | Unique index creation fails on duplicate `(website_id, category, reference_id)`. | Duplicate query before apply. |
| `0023`–`0025` | Preview-only owner chain; `0025` drops `platform_owner_provision`. | Exclude completely from Production gap set. |
| `0029` | Seeds 36 inactive `tpl-*` SKU rows. | Owner/pricing approval; no price or entitlement may be activated automatically. |
| `0030` | Two plain `ALTER TABLE` statements plus unique indexes. | Pre-check columns and duplicates; payment approval. |
| `0031` | Creates singleton table and inserts the exact owner identity. Rollback drops trigger/index/table. | Verify current owner identity first. Rollback cannot restore a wrong pre-existing row. |
| Rollback coverage | Dedicated SQL exists only for `0002`–`0007`, `0009`, `0029`, `0031`. | All other steps are snapshot-only rollback. Never invent rollback SQL. |

`0008` and `0009` headers explicitly warn against remote Production application without explicit owner authorization, yet both are already present in the Production ledger. They must never be re-run. The destructive/non-idempotent set with **no** dedicated rollback includes `0008`, `0012`, `0013`, `0019`, `0021`, `0025` and `0030`; their only safe recovery is a verified pre-change snapshot. Existing rollbacks are themselves destructive and do not reconstruct prior state: `0007` deletes plan rows but cannot restore quotas overwritten by `0008`; `0029` retains Owner-priced/active SKUs; `0031` cannot restore a wrong pre-existing owner row.

## 7. Safe owner preflight checklist — NOT EXECUTED HERE

These commands are for the authorized owner only. They are read-only.

```powershell
npx.cmd wrangler d1 migrations list vijay-visuals-marketplace --env production --remote
npx.cmd wrangler d1 execute vijay-visuals-marketplace --env production --remote --command "SELECT id,name FROM d1_migrations ORDER BY id"
npx.cmd wrangler d1 execute vijay-visuals-marketplace --env production --remote --command "SELECT type,name,tbl_name FROM sqlite_master WHERE type IN ('table','index','trigger') ORDER BY type,name,tbl_name"
npx.cmd wrangler d1 execute vijay-visuals-marketplace --env production --remote --command "SELECT COUNT(*) AS table_count FROM sqlite_master WHERE type='table'"
```

Expected values from the carried-forward inventory:

- `migrations list`: only `0031_production_owner_singleton.sql` pending in the Production directory.
- Ledger: `0001`–`0013`.
- `table_count`: `64`.
- `platform_owner`: absent.
- No SQL write, migration apply, deploy or restore command appears in this checklist.

Before any migration, the owner must also run duplicate-key checks for every unique index in `0016`, `0019`, `0021`, `0022`, `0030`, and verify that no planned `ALTER TABLE` column already exists.

## 8. Migration execution checklist — requires approval

1. **Owner approval:** named operator, change window, written authorization for the reviewed Production-only gap set.
2. **Verified backup:** complete Stage 4 export/SHA-256/restore drill from `reports/stage-3-production-d1-backup-restore-plan.md`; no migration before this passes.
3. **Source control:** use the audited worktree source at HEAD `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c`; do not modify migration files.
4. **Binding guard:** confirm Production uses `cloudflare/d1/production`, not shared Preview migrations. Fix/commit separation first under separate approval.
5. **Fresh read-only inventory:** re-run section 7; reconcile every ledger/object mismatch.
6. **Duplicate/column guard:** stop if a planned column already exists or a target unique index has duplicates.
7. **Ordering:** apply exactly `0014`→`0015`→`0016`→`0017`→`0018`→`0019`→`0020`→`0021`→`0022`→skip `0023`–`0025`→`0026`→`0027`→`0028`→`0029`→`0030`→`0031`.
8. **Payment/Cashfree guard:** confirm application write paths supply canonical keys before `0020`/`0030` take effect.
9. **Owner guard:** verify the single `platform_owner` row matches the approved identity; `0031` does not repair a wrong pre-existing row.
10. **Post-change re-inventory:** repeat section 7; expect ledger `0001`–`0022`, `0026`–`0031`, no `0023`–`0025`, and all dependency tables/columns/indexes/triggers present.
11. **Application verification:** authenticate Owner, Super Admin, business owner and customer paths in Preview first, then Production only under separate approval.
12. **Rollback:** for approved SQL rollback files only (`0002`–`0007`, `0009`, `0029`, `0031`), use reviewed commands. Everything else is snapshot-only. Pages rollback is not a D1 rollback.
13. **Stop conditions:** checksum mismatch, unexpected ledger/table state, duplicate-key failure, SQL error, wrong owner identity, or any unapproved change.

## 9. Evidence matrix

| ID | Check | Classification | Verdict | Evidence / requirement |
|---|---|---|---|---|
| M-01 | Five prior reports reviewed | Local | PASS | Section 2 |
| M-02 | Audited worktree HEAD/preservation | Local | PASS | HEAD `717f7e9`; `BASELINE=230 CURRENT=272 MISSING=0 NEW=42` |
| M-03 | Audited Production migration source inventory | Local | PASS | `cloudflare/d1/production/0031_production_owner_singleton.sql` only |
| M-04 | Audited shared chain continuity | Local | PASS | `0001`–`0030` consecutive; no duplicate numeric IDs |
| M-05 | Audited rollback source inventory | Local | PASS | `rollback/0002`–`0007`,`0009`,`0029`; `production-rollback/0031` |
| M-06 | Audited worktree binding separation | Local | PASS | Audited `wrangler.toml:17-21` uses `cloudflare/d1/production` |
| M-07 | Exact gap sequence derived from source | Local | PASS | Section 4 |
| M-08 | Preview-only owner chain identified for exclusion | Local | PASS | `0023`–`0025` excluded; `0031` is Production replacement |
| M-09 | `0031` singleton guard verified statically | Local | PASS | `0031:13-49`; trigger prevents second row |
| M-10 | Unsafe/non-idempotent steps catalogued | Local | PASS | Section 6 |
| M-11 | Overlapping source definitions catalogued | Local | PASS | Section 5 |
| M-12 | No writes during dependency-map generation | Local | PASS | Plan-only; no SQL/write command executed |
| R-01 | Applied migration ledger | Remote carried | PASS | `04b_d1_migrations_ledger.txt`: `0001`–`0013` |
| R-02 | `0031` unapplied | Remote carried | PASS | `01b_migrations_list_text.txt` |
| R-03 | Table count | Remote carried | PASS | `09_table_count.txt`: `64` |
| R-04 | `platform_owner` absent | Remote carried | PASS | `08_platform_owner_exists.txt` |
| R-05 | Dependency columns missing | Remote carried | PASS | `06d_expected_column_checks_corrected.txt` |
| R-06 | Unique-index state | Remote carried | PASS | `06e_expected_unique_index_checks_corrected.txt` |
| R-07 | Non-PII ledger counts | Remote carried | PASS | `07b_non_pii_row_counts_corrected.txt` |
| F-01 | Production chain incomplete vs audited code | Local | FAIL | `0014`–`0031` unapplied; audited code depends on them |
| F-02 | Required live objects missing | Local | FAIL | Tables/columns/indexes/triggers in section 5 |
| F-03 | Primary workspace/HEAD binding unsafe | Local | FAIL | Both point Production at shared `cloudflare/d1/migrations` |
| F-04 | Production-only dirs absent from primary workspace | Local | FAIL | Present only in audited worktree |
| F-05 | Migration set has unsafe steps | Local | FAIL | Plain `ALTER`s, backfill, seeding, destructive Preview cleanup |
| F-06 | Table-name mismatch in prior reports | Local | FAIL | `tenants`/`website_packages*` not defined in audited SQL |
| O-01 | Production-only gap migration set approved | Owner approval | BLOCKED | No approval in this stage |
| O-02 | Duplicate-key/backfill review approved | Owner approval | BLOCKED | Required before `0016`/`0019`/`0021`/`0022`/`0030` |
| O-03 | Cashfree/payment behavior change approved | Owner approval | BLOCKED | Required before `0020`/`0030` |
| O-04 | Owner singleton identity verified/approved | Owner approval | BLOCKED | `0031` identity must be confirmed, not inferred |
| O-05 | Binding-separation fix commit approved | Owner approval | BLOCKED | Uncommitted in audited worktree |
| O-06 | Production change window/operator named | Owner approval | BLOCKED | Not provided |
| C-01 | Live Cloudflare dashboard binding verification | Cloudflare/provider | BLOCKED | Not inspected |
| C-02 | Fresh read-only Production inventory | Cloudflare/provider | BLOCKED | Must be re-run immediately before change |
| C-03 | Remote duplicate-key/column verification | Cloudflare/provider | BLOCKED | Required for unique-index safety |
| C-04 | Owner identity/Supabase session verification | Cloudflare/provider | BLOCKED | Authorized read-only session required; no secrets printed |

## 10. Approvals required

1. Written owner approval for the reviewed Production-only gap migration set.
2. Verified Production backup and isolated restore drill before any migration.
3. Owner review of duplicate-key/backfill checks and plan/template SKU seeding.
4. Cashfree/payment approval for settlement and entitlement idempotency behavior changes.
5. Owner verification of the exact `platform_owner` identity before `0031`.
6. Explicit approval to commit/promote the binding-separation fix before migration.
7. Named operator and maintenance window.
8. Cloudflare authenticated access for fresh read-only verification and later approved execution.

## 11. Next stage

**Stage 4 — approved backup and isolated restore drill.** It must produce a verified Production D1 export, SHA-256 custody record and disposable-database restore proof. Only after Stage 4 passes may the separately approved Production migration set be considered. There is still **no authorization for migration, deployment, DNS, secrets, Cashfree Live, payments, refunds, payouts, OTP or email changes**.

## 12. Preservation statement

The audited worktree remains dirty/uncommitted at HEAD `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` with `BASELINE=230 CURRENT=272 MISSING=0 NEW=42`. The primary workspace remains at the same HEAD with `BASELINE=230 CURRENT=237 MISSING=12 NEW=19`; the two Stage 3 reports account for the increase from the pre-stage `235/17`. The 12 missing primary paths are pre-existing and untouched. No reset, clean, stash, discard, overwrite, commit, push or merge was performed.
