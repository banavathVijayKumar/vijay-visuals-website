# VIJAY VISUALS — Production D1 Migration Execution Plan

**Prepared:** 2026-11-29  
**Scope:** Read-only compatibility audit and a backup/rollback-aware execution plan.  
**Production action taken:** **NONE.** No migration, SQL write, D1 query against Production, deploy, secret change, or Production infrastructure change was performed.  
**Verdict:** **NOT READY — BLOCKED pending owner-approved read-only Production inventory, verified backup, and a reviewed Production-only migration set.**

---

## 1. Evidence boundary

| Item | Evidence |
|---|---|
| Audited worktree | `C:\Users\vijay\AppData\Local\Temp\opencode\vvv-latest-preview-owner` |
| HEAD | `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` |
| Working tree | Dirty/untracked; all 230 baseline paths preserved; nothing reset, cleaned, stashed, discarded, committed, pushed or merged |
| Static schema source | `cloudflare/d1/schema.sql` |
| Preview migration chain | `cloudflare/d1/migrations/0001_...sql` through `0030_website_package_entitlement_idempotency.sql` |
| Production migration source | `cloudflare/d1/production/0031_production_owner_singleton.sql` only |
| Production rollback source | `cloudflare/d1/production-rollback/0031_production_owner_singleton_rollback.sql` only |
| General rollback sources | `cloudflare/d1/rollback/0002`–`0007`, `0009`, `0029` only |
| Binding configuration | `wrangler.toml:5-21` |
| Prior read-only Production evidence | `C:\Users\vijay\AppData\Local\Temp\opencode\launch-readiness\production-applied-migrations-before.json`, `production-tables-before.json`, and `reports/final-production-readiness-report.md` |

**Critical limitation:** local SQL files prove only what is defined in source. A prior read-only inventory recorded `0001`–`0013` as applied, but the remote Production D1 state is not re-verified here and is not sufficient for launch. Actual schema, migration history, indexes, foreign keys, row counts, duplicate keys, and owner identity remain externally gated.

---

## 2. Required schema coverage

| Requirement | Defined locally | Present in Production-owned migration source | Remote evidence required |
|---|---|---|---|
| Users / Supabase linkage / profiles | `cloudflare/d1/schema.sql:5-15`; `0003_complete_platform_saas.sql:12-41,64-94` | No, except owner singleton seed references | Verify `vv_users`, staff/membership mirror rows, and owner identity via approved read-only query/session |
| Owner singleton | `0023_platform_owner_singleton.sql` (Preview variant); `cloudflare/d1/production/0031_production_owner_singleton.sql:13-49` | Yes, production-specific file only | Verify exactly one active `platform_owner` row and that it matches the approved Production owner identity; `0031` cannot repair a wrong pre-existing row |
| Storefronts / publications / domains | `0001_customer_website_publications.sql:2-16`; `0002_domain_management.sql:10-57`; `0003:96-127`; `0026:30-52`; `0027:7-25` | No | Verify tables, FKs to `customer_website_publications`, indexes, and published rows |
| Products / orders / coupons / reviews / returns | `0003:218-271`; `0005:28-92,112-160`; `0012:11-88`; `0028:8-31` | No | Verify `store_orders.payment_method` includes `cashfree_online`, settlement columns, return/review/coupon tables |
| Platform payments / Cashfree ledgers / idempotency | `0003:204-213`; `0004:11-74`; `0011:9-45`; `0016:9-82`; `0019:11-28`; `0020:16-29`; `0030:7-19` | No | Verify columns, partial unique indexes, triggers, and no duplicate canonical keys |
| Seller settlements | `0012:62-88`; `0019:12,21-23`; `0020:16-29` | No | Verify `idempotency_key`, unique index, triggers, and existing settlement states |
| Delivery / rider / OTP / proof of delivery | `0003:327-346`; `0005:136-160`; `0014:6-23`; `0022:11-12`; `functions/api/delivery/_deliveryOtp.ts:4,22` | No | Verify OTP purpose/metadata, finance ledger uniqueness, assignment proof columns |
| Proposals | `0005:165-193`; `0013:8-37` | No | Verify all columns and unique token index; duplicate non-null tokens would block index creation |
| Consent | `0003:351-369,408-421`; `0005:198-214`; `0006:119-134`; `functions/api/customer/consent.ts:32-42` | No | Verify consent columns and `notification_logs.idempotency_key` |
| GST / tax | `0002:126-136`; `0003:132-148,159-179,218-268,390-404`; `0005:165-191`; `0006:11-33`; `0011:22-24`; `0012:24-26,68-70` | No | Verify stored GST values and obtain Owner/legal applicability approval |
| Announcements / plans / AI credits | `0003:132-157`; `0007:10-108`; `0008:11-45`; `0009:11-43`; `0015:11-26`; `0026:72-83`; `schema.sql:73-84` | No | Verify live plan rows, quotas, announcement and AI usage tables |
| Admin audit logs | `schema.sql:86-94`; `0026:56-69`; writes at `functions/api/_shared.ts:600-615` | No | Reconcile the differing definitions before relying on `writeAuditLog` |

---

## 3. Migration ordering, duplication and idempotency

### 3.1 Ordering

- No duplicate numeric migration filenames exist: `0001`–`0030` are consecutive in the Preview directory and `0031` is isolated in the Production directory.
- `0001` must precede nearly all tenant FK references.
- `0003` must precede `0004`, `0005`, `0008`, `0010`, `0011`, `0012`, `0013`, `0015`, `0016`, `0019`, `0020`, `0021`, `0022`, `0028`, `0030`.
- `0007` must precede `0008` and the plan references in `0015`/`0016`.
- `0012` must precede settlement idempotency in `0019`/`0020`.
- `0016` must precede `0030`.
- Preview-only `0023`–`0025` must never be applied to Production; `0031` is the Production replacement for `0023`.

### 3.2 Non-idempotent or unsafe statements

| Migration | Risk |
|---|---|
| `0013`, `0019`, `0021`, `0030` | Plain `ALTER TABLE ... ADD COLUMN`; re-running fails with duplicate-column errors |
| `0012` | Drops and rebuilds `store_orders` (`DROP TABLE` at `:54`, rename at `:56`); partial rerun is unsafe |
| `0025` | Preview-only destructive `DROP TABLE platform_owner_provision`; must not be applied to Production |
| `0008` | Data-overwriting `UPDATE subscription_plans`; repeated runs can overwrite owner-configured quotas |
| `0016` | Backfill/data mutations at `:54-82`; requires explicit review |
| Rollback scripts | Destructive but only partly available; many migrations have no SQL rollback |

### 3.3 Overlapping source definitions

- `vv_audit_log` is defined differently in `schema.sql:86-94` and `0026:56-69`.
- `idx_tenant_domains_website` is created in `0002:59` and redundantly declared in `0015:29`.
- `website_templates` is seeded in both `0003:122-127` and `0005:13-23`; `INSERT OR IGNORE` makes this non-fatal but it must be reviewed.
- `platform_owner` exists as Preview `0023` and Production `0031` by design, with different definitions.

---

## 4. Binding separation

| Environment | Binding evidence | Status |
|---|---|---|
| Preview | `vijay-visuals-preview`, ID `04ebaf6a-...`, migrations `cloudflare/d1/migrations` (`wrangler.toml:5-11`) | PASS in working tree |
| Production | `vijay-visuals-marketplace`, ID `5e6c67d1-...`, migrations `cloudflare/d1/production` (`wrangler.toml:13-21`) | PASS in working tree |
| Committed HEAD | `git show HEAD:wrangler.toml` still uses shared `cloudflare/d1/migrations` for Production | FAIL; the separation fix is uncommitted |
| Live Cloudflare Pages dashboard | Not inspected in this task | BLOCKED |

The working-tree binding fix must be reviewed/committed under separate authorization before any Production migration. Static config alone is not proof of the live Pages binding.

---

## 5. Backup and rollback strategy — plan only

1. **Stop gate.** Obtain explicit written Production approval, a named owner operator, and a maintenance window. Do not proceed without them.
2. **Read-only inventory.** Record migration history, `sqlite_master`, table info, indexes, FKs, row counts, duplicate-key checks, `platform_owner` state, plan/pricing rows, and payment/settlement ledger integrity. No writes.
3. **Verified backup.** Owner takes a full remote D1 export with checksum, stores it outside the repo, and proves restore into an isolated local DB. Automatic snapshots are disabled (`functions/api/owner/tenants/[tenantId]/versions.ts:23-24`).
4. **Gap decision.** If the read-only inventory shows missing `0001`–`0030` objects, prepare a separate reviewed Production-only migration set. Do **not** blindly run `cloudflare/d1/migrations/*` against Production.
5. **Rollback mapping.** Dedicated SQL exists only for `0002`–`0007`, `0009`, `0029`, and `0031`. Everything else is snapshot-only rollback (`docs/PREVIEW_CASHFREE_DEPLOY_ROLLBACK_RUNBOOK.md:88-92,110-121`). `0031` rollback removes only the owner singleton and does not restore a previous wrong row.
6. **Application rollback.** Roll back Cloudflare Pages to the last known-good deployment separately from D1. Verify D1 and Pages independently.
7. **Post-change verification.** Repeat the read-only inventory; check payment/webhook/settlement ledgers, tenant isolation, audit logs, and duplicate-retry behaviour. Stop immediately on any mismatch.

---

## 6. Safe read-only preflight checklist

These are **safe commands to be run by the authorized owner**, not by this audit:

```text
wrangler d1 migrations list vijay-visuals-marketplace --env production --remote
wrangler d1 execute vijay-visuals-marketplace --env production --remote --command "SELECT type,name FROM sqlite_master ORDER BY type,name"
wrangler d1 execute vijay-visuals-marketplace --env production --remote --command "SELECT name FROM pragma_table_info('platform_owner')"
wrangler d1 execute vijay-visuals-marketplace --env production --remote --command "SELECT count(*) FROM platform_owner"
```

Additional read-only checks must cover `payment_webhook_events`, `cashfree_payments`, `cashfree_seller_settlements`, `store_orders`, `auth_email_otps`, `crm_contacts_leads`, `subscription_plans`, `platform_announcements`, and duplicate-key detection on idempotency columns. No `INSERT`, `UPDATE`, `DELETE`, `ALTER`, `DROP`, migration apply, or secret value may be included.

---

## 7. Check verdicts

| ID | Check | Verdict | Evidence | What remains / approval | Safe next action |
|---|---|---|---|---|---|
| D1-01 | Required schema definitions exist somewhere locally | PASS | Local SQL inventory in section 2 | None for this static check | Use section 2 as the remote verification checklist |
| D1-02 | Required schema exists in Production-owned migration source | FAIL | `cloudflare/d1/production/` contains only `0031` | Owner approval and a reviewed Production-only gap migration set | Do not launch from source assumption |
| D1-03 | Actual Production schema and migration history | BLOCKED | Prior read-only snapshot shows only `0001`–`0013`; not re-verified here | Owner-approved remote read-only inventory | Run the safe preflight checklist only |
| D1-04 | Owner singleton and Supabase identity | BLOCKED | `0031:13-49`; `0031:9-10` does not modify `vv_users` | Verify row and identity with authorized session | Read-only verification; never paste secrets |
| D1-05 | Migration ordering and prerequisites | FAIL | Production directory lacks `0001`–`0030` prerequisite chain | Reviewed Production-only ordering | Exclude Preview-only `0023`–`0025` |
| D1-06 | Duplicate numeric migration IDs | PASS | `0001`–`0030` consecutive; `0031` isolated | Reconcile overlapping definitions during review | Review `vv_audit_log`, `platform_owner`, `idx_tenant_domains_website` |
| D1-07 | Idempotency / re-runnability | FAIL | Non-idempotent `ALTER`s; destructive `0012`; data-overwriting `0008`; preview-only `0025` | Treat partial application as unsafe | Snapshot-only rollback; single-shot ordered execution under approval |
| D1-08 | Working-tree Preview/Production binding separation | PASS | `wrangler.toml:5-21` | None for static check | Keep the separation fix intact |
| D1-09 | Committed HEAD binding separation | FAIL | HEAD still uses shared migrations dir for Production | Review/commit separation under explicit approval | Do not migrate from committed HEAD |
| D1-10 | Live Cloudflare Pages binding state | BLOCKED | Not inspected | Cloudflare read-only dashboard inspection | Confirm binding names/IDs with owner |
| D1-11 | Backup and rollback readiness | BLOCKED | No verified Production snapshot; many migrations lack SQL rollback | Owner takes and verifies full snapshot | Run restore drill in an isolated DB only |
| D1-12 | Production D1 launch compatibility | FAIL/BLOCKED | Source gap plus unverified remote state | Approval, verified backup, reviewed migration set | **Do not launch; next safe action is read-only inventory + snapshot** |

---

## 8. Final statement

Production D1 compatibility is **not proven** and the locally versioned Production migration source is **incomplete**. No SQL was executed and no Production resource was changed. The next safe action is an owner-approved read-only Production D1 inventory followed by a verified backup and a separate Production-only migration/rollback plan. No Production deployment or migration is authorized by this document.
