# VIJAY VISUALS — Production D1 Backup / Restore Readiness

**Prepared:** 2026-11-29  
**Scope:** Read-only Production D1 inventory, dependency-chain comparison, and backup/restore-drill instructions.  
**Production binding:** `vijay-visuals-marketplace`, database ID `5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`, environment `production`, migrations dir `cloudflare/d1/production`.  
**Verdict:** **INVENTORY PASS / WRITE AND MIGRATION BLOCKED.** No SQL write, migration, restore, deploy or Production change was performed.

---

## 1. Executive counts

This report's evidence matrix contains:

| Verdict | Count |
|---|---:|
| PASS | 7 |
| FAIL | 5 |
| BLOCKED | 4 |
| **Total** | **16** |

Combined with `reports/preview-fix-verification-readiness.md`, the continuation totals are:

| Verdict | Count |
|---|---:|
| PASS | 23 |
| FAIL | 7 |
| BLOCKED | 7 |
| **Total** | **37** |

The prior final external audit remains **66 PASS / 8 FAIL / 22 BLOCKED across 96 checks** and is not altered by this continuation.

---

## 2. Read-only inventory result

All D1 operations were read-only `SELECT`/`pragma`/metadata queries. Successful query metadata reported `rows_written: 0` and `changed_db: false`. No data row values, customer PII, tokens, secrets or OTP values were printed or copied into this report.

Evidence directory: `C:\Users\vijay\AppData\Local\Temp\opencode\production-d1-inventory-final`

Key evidence files:

- `01b_migrations_list_text.txt`
- `02_sqlite_master_tables.txt`
- `03_sqlite_master_tables_and_indexes.txt`
- `04b_d1_migrations_ledger.txt`
- `05d_column_inventory_summary.txt`
- `06d_expected_column_checks_corrected.txt`
- `06e_expected_unique_index_checks_corrected.txt`
- `07b_non_pii_row_counts_corrected.txt`
- `08_platform_owner_exists.txt`
- `09_table_count.txt`

`wrangler d1 migrations list --json` is not supported by the installed Wrangler version (`Unknown argument: json`); the text fallback succeeded and is authoritative for this pass.

---

## 3. Applied migrations

The Production `d1_migrations` ledger contains **13 rows**:

1. `0001_customer_website_publications.sql`
2. `0002_domain_management.sql`
3. `0003_complete_platform_saas.sql`
4. `0004_razorpay_platform_payments.sql`
5. `0005_ecommerce_reviews_shipping_proposals.sql`
6. `0006_global_i18n_seo_growth.sql`
7. `0007_customer_purchase_plans.sql`
8. `0008_fix_package_quotas.sql`
9. `0009_tenant_ai_credit_ledger.sql`
10. `0010_support_and_developer_operations.sql`
11. `0011_cashfree_payment_gateway.sql`
12. `0012_cashfree_storefront_orders.sql`
13. `0013_business_future_proposals.sql`

`wrangler d1 migrations list` shows `0031_production_owner_singleton.sql` as the single unapplied migration in the Production-owned directory.

**Comparison:** shared Preview source contains `0001`–`0030`; Production has applied only `0001`–`0013`. The missing shared-chain set is `0014`–`0030` (**17 migrations**), plus the unapplied Production replacement `0031`.

---

## 4. Tables

Exact table count: **64**.

Full table list:

`_cf_KV`, `abandoned_cart_reminders`, `ai_service_plans`, `ai_services`, `api_rate_limits`, `appointments`, `auth_email_otps`, `backup_audit_records`, `business_profiles`, `cashfree_payments`, `cashfree_seller_settlements`, `crm_contacts_leads`, `customer_addresses`, `customer_website_publications`, `d1_migrations`, `delivery_assignments`, `developer_tasks`, `domain_events`, `domain_health_checks`, `domain_notifications`, `domain_pricing_config`, `exchange_rates_cache`, `finance_ledger`, `inventory_suppliers`, `inventory_warehouses`, `marketing_campaigns`, `media_assets`, `notification_logs`, `payment_webhook_events`, `platform_payments`, `platform_proposals`, `platform_staff`, `product_reviews`, `public_blog_posts`, `purchase_orders`, `referral_affiliate_codes`, `referral_conversions`, `refunds`, `review_photos`, `seller_payment_transfers`, `seller_payout_accounts`, `shipments`, `sqlite_sequence`, `staff_attendance_payroll`, `stock_movements`, `store_coupons`, `store_orders`, `store_products`, `subscription_plans`, `support_tickets`, `tenant_ai_usage`, `tenant_domains`, `tenant_global_settings`, `tenant_memberships`, `tenant_subscriptions`, `vv_ai_usage`, `vv_audit_log`, `vv_demo_requests`, `vv_orders`, `vv_subscriptions`, `vv_users`, `website_change_requests`, `website_revisions`, `website_templates`.

Requested tables confirmed **MISSING** from Production:

- `platform_owner`
- `tenants`
- `platform_announcements`
- `tenant_lifetime_entitlements`
- `website_packages`
- `website_package_entitlements`

`platform_owner` absence is confirmed three ways: absent from the full table list, empty `sqlite_master` lookup, and `no such table: platform_owner` on the count query. This is consistent with `0031` being unapplied and means the Owner Dashboard owner-source path is not operational in Production.

---

## 5. Column inventory for requested tables

Only schema metadata was read. No row values were printed.

| Table | Column count | Columns |
|---|---:|---|
| `d1_migrations` | 3 | `applied_at`, `id`, `name` |
| `vv_users` | 9 | `auth_provider`, `auth_subject`, `created_at`, `email`, `full_name`, `id`, `role`, `status`, `updated_at` |
| `customer_website_publications` | 9 | `business_name`, `created_at`, `owner_id`, `public_slug`, `published_at`, `status`, `updated_at`, `website_id`, `website_json` |
| `tenant_domains` | 30 | `admin_notes`, `approved_at`, `approved_by`, `auto_renew`, `auto_renew_supported`, `created_at`, `dns_target`, `dns_verification_status`, `dns_verified_at`, `domain_name`, `domain_source`, `expiry_date`, `id`, `is_primary`, `last_checked_at`, `last_error`, `owner_id`, `purchase_status`, `registrar_name`, `registrar_order_id`, `renewal_date`, `ssl_expires_at`, `ssl_issuer`, `ssl_status`, `status`, `updated_at`, `verification_token`, `website_id`, `www_mode`, `www_status` |
| `store_orders` | 24 | `coupon_code`, `created_at`, `customer_email`, `customer_name`, `customer_phone`, `customer_user_id`, `discount_inr`, `gateway_order_id`, `gateway_payment_id`, `gst_inr`, `id`, `items_json`, `order_number`, `order_status`, `owner_id`, `payment_method`, `payment_status`, `return_reason`, `shipping_address`, `shipping_inr`, `subtotal_inr`, `total_inr`, `updated_at`, `website_id` |
| `cashfree_payments` | 25 | `amount_inr`, `bank_reference`, `base_amount_inr`, `cf_order_id`, `cf_payment_id`, `created_at`, `currency`, `entity_type`, `environment`, `gst_amount_inr`, `id`, `notes_json`, `order_id`, `payment_method`, `payment_session_id`, `payment_time`, `raw_response_json`, `raw_webhook_json`, `reference_id`, `status`, `updated_at`, `user_email`, `user_id`, `user_phone`, `website_id` |
| `payment_webhook_events` | 8 | `event_id`, `event_type`, `flow_type`, `payload_json`, `processed_at`, `provider`, `reference_id`, `signature_verified` |
| `cashfree_seller_settlements` | 15 | `cashfree_split_id`, `created_at`, `currency`, `gross_amount_inr`, `id`, `notes_json`, `order_number`, `owner_id`, `platform_fee_inr`, `seller_payable_inr`, `settlement_mode`, `settlement_status`, `store_order_id`, `updated_at`, `website_id` |
| `platform_payments` | 25 | `amount_inr`, `base_amount_inr`, `billing_cycle`, `created_at`, `currency`, `gst_amount_inr`, `id`, `notes_json`, `owner_id`, `paid_at`, `plan_code`, `plan_name`, `purpose`, `razorpay_mode`, `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`, `receipt`, `refund_id`, `setup_fee_inr`, `signature_verified`, `status`, `subscription_id`, `updated_at`, `website_id` |
| `auth_email_otps` | 13 | `attempts`, `consumed_at`, `created_at`, `email`, `expires_at`, `id`, `ip_address`, `max_attempts`, `metadata_json`, `otp_hash`, `purpose`, `resend_available_at`, `salt` |
| `crm_contacts_leads` | 16 | `created_at`, `email`, `follow_up_at`, `full_name`, `id`, `loyalty_points`, `marketing_consent`, `notes`, `owner_id`, `phone`, `referral_code`, `source`, `stage`, `unsubscribed_at`, `updated_at`, `website_id` |
| `subscription_plans` | 15 | `code`, `features_json`, `gst_percent`, `is_active`, `max_custom_domains`, `max_products`, `max_staff`, `max_websites`, `monthly_ai_credits`, `monthly_price_inr`, `name`, `setup_fee_inr`, `storage_quota_mb`, `updated_at`, `yearly_price_inr` |
| `tenant_memberships` | 13 | `commission_percent`, `created_at`, `email`, `full_name`, `id`, `invited_by`, `monthly_salary_inr`, `permissions_json`, `role`, `status`, `updated_at`, `user_id`, `website_id` |
| `delivery_assignments` | 14 | `cod_amount_inr`, `cod_collected`, `created_at`, `delivery_partner_user_id`, `id`, `last_lat`, `last_lng`, `order_id`, `partner_name`, `proof_of_delivery_note`, `proof_of_delivery_url`, `status`, `updated_at`, `website_id` |
| `finance_ledger` | 12 | `amount_inr`, `category`, `created_at`, `created_by`, `entry_date`, `entry_type`, `gst_inr`, `id`, `notes`, `owner_id`, `reference_id`, `website_id` |
| `vv_audit_log` | 7 | `action`, `actor_user_id`, `created_at`, `entity_id`, `entity_type`, `id`, `metadata_json` |

---

## 6. Index inventory and dependency gaps

Indexes present for dependency-sensitive tables:

| Table | Indexes present |
|---|---|
| `payment_webhook_events` | `sqlite_autoindex_payment_webhook_events_1` |
| `cashfree_seller_settlements` | `idx_cf_settlements_order`, `idx_cf_settlements_status`, `idx_cf_settlements_website` |
| `crm_contacts_leads` | `idx_crm_website_stage` |
| `tenant_memberships` | `idx_tenant_memberships_user`, `idx_tenant_memberships_website`, `sqlite_autoindex_tenant_memberships_1` |
| `finance_ledger` | `idx_finance_ledger_website_date` |

Expected objects from the unapplied shared chain and their Production status:

| Expected object | Source migration | Production status |
|---|---|---|
| `payment_webhook_events.payment_id_normalized` | `0019_cashfree_idempotency.sql` | **MISSING** |
| `cashfree_seller_settlements.idempotency_key` | `0019_cashfree_idempotency.sql` | **MISSING** |
| `crm_contacts_leads.enquiry_fingerprint` | `0021_whatsapp_enquiry_idempotency.sql` | **MISSING** |
| `tenant_memberships` unique index | `0015_free_start_and_multi_tenant_builder.sql` | **PRESENT** (`sqlite_autoindex_tenant_memberships_1`) |
| `finance_ledger` unique index | `0022_rider_earnings_idempotency.sql` | **MISSING** (only `idx_finance_ledger_website_date` exists) |

These gaps are consistent with the ledger stopping at `0013`. They are schema-level FAILs for launch readiness and must not be treated as cosmetic.

---

## 7. Non-PII row counts

Only ledger/singleton tables were counted. No customer-data row counts or data rows were read or printed.

| Table | Count |
|---|---:|
| `platform_owner` | TABLE MISSING |
| `payment_webhook_events` | 3 |
| `cashfree_seller_settlements` | 0 |
| `auth_email_otps` | 2 |
| `d1_migrations` | 13 |

The `auth_email_otps` value is a count only; no OTP value, hash, salt, email, IP address or metadata was inspected.

---

## 8. Migration dependency-chain comparison

Working-tree source:

- `cloudflare/d1/migrations/0001`–`0030` exist locally (Preview/shared chain).
- `cloudflare/d1/production/0031_production_owner_singleton.sql` is the only Production-owned migration.
- `wrangler.toml:5-21` separates Preview and Production D1 bindings and migration directories in the working tree.
- Committed HEAD still points Production at the shared Preview migration directory; that fix is uncommitted.

Observed remote state versus source requirements:

| Area | Remote state | Required by | Result |
|---|---|---|---|
| Owner singleton | `platform_owner` absent | `0031` (Production), `0023` (Preview variant) | FAIL until `0031` is applied under approval |
| Cashfree webhook/settlement idempotency | `payment_id_normalized` and `idempotency_key` absent | `0019`, `0020` | FAIL |
| Enquiry idempotency | `enquiry_fingerprint` absent | `0021` | FAIL |
| Rider earnings uniqueness | `finance_ledger` unique index absent | `0022` | FAIL |
| Lifetime entitlements / website packages | tables absent | `0016`, `0026`, `0030` | FAIL |
| Announcements / public tenants | tables absent | `0026` (and related source) | FAIL |
| Order returns / template SKU data | not verified as applied | `0028`, `0029` | BLOCKED pending reviewed Production-only set |

Unsafe to blindly apply:

- `0013`, `0019`, `0021`, `0030` use plain `ALTER TABLE ... ADD COLUMN`.
- `0012` drops and rebuilds `store_orders`.
- `0008` performs data-overwriting `UPDATE`.
- `0016` performs backfill/data mutations.
- Preview-only `0023`–`0025` must not be applied to Production; `0031` is the Production replacement for `0023`.
- Many migrations lack dedicated rollback SQL; treat rollback as snapshot-only unless a reviewed rollback exists.

---

## 9. Backup and restore-drill instructions — plan only

Nothing in this section was executed. All commands require explicit owner approval, a named operator and a controlled window.

### 9.1 Stop gate

1. Written Production change approval.
2. Named owner operator.
3. Maintenance window.
4. Confirmation that the export path is outside the repository and access-restricted; the export contains real data.

### 9.2 Full remote export by the owner

```powershell
npx wrangler d1 export vijay-visuals-marketplace --env production --remote --output C:\secure-backup\vv-prod-d1-YYYYMMDD.sql
```

`--remote` is mandatory; Wrangler defaults to the local DB without it. Do not use `--table` or `--no-data` for the authoritative backup.

### 9.3 Checksum and custody

```powershell
Get-FileHash -LiteralPath C:\secure-backup\vv-prod-d1-YYYYMMDD.sql -Algorithm SHA256
```

Record the checksum, UTC time, operator and storage location in the change record. Store the export outside the repo. Do not paste the export or checksum-bearing data into customer-facing reports.

### 9.4 Isolated restore drill — never against Production

Create and write only to a separate throwaway DB:

```powershell
npx wrangler d1 create vijay-visuals-restore-drill-YYYYMMDD --location apac
npx wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDD --remote --file C:\secure-backup\vv-prod-d1-YYYYMMDD.sql
```

Verify the drill DB read-only:

```powershell
npx wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDD --remote --command "SELECT COUNT(*) AS table_count FROM sqlite_master WHERE type='table'"
npx wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDD --remote --command "SELECT id,name FROM d1_migrations ORDER BY id"
npx wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDD --remote --command "SELECT type,name,tbl_name FROM sqlite_master WHERE type IN ('table','index') ORDER BY type,name,tbl_name"
```

Acceptance targets for the drill:

- `table_count = 64`.
- `d1_migrations` rows are exactly `0001`–`0013`.
- `platform_owner` is absent, matching current Production.
- Dependency-sensitive indexes match section 6.
- Restore completes without SQL errors.

Deleting the throwaway DB is a separate external change and requires its own approval.

### 9.5 Before any Production migration

1. Review and approve a Production-only gap migration set derived from `0014`–`0022`, `0026`, `0028`–`0030` and `0031`, excluding Preview-only `0023`–`0025`.
2. Check duplicate keys before creating partial unique indexes.
3. Map rollback for every statement; snapshot-only where no SQL rollback exists.
4. Re-run the read-only inventory after any change.
5. Verify application and D1 independently; do not treat a Pages rollback as a D1 rollback.

---

## 10. Evidence matrix

| ID | Check | Verdict | Evidence | Remaining work | Approval/provider need | Safe next action |
|---|---|---|---|---|---|---|
| D-01 | Read-only Production inventory executed | PASS | Evidence directory `production-d1-inventory-final`; `rows_written: 0`, `changed_db: false` | None | None | Preserve evidence |
| D-02 | Applied migration ledger verified | PASS | 13 rows, `0001`–`0013` in `04b_d1_migrations_ledger.txt` | None for inventory | None | Use as baseline |
| D-03 | `0031` unapplied state verified | PASS | `01b_migrations_list_text.txt` shows one unapplied Production migration | Apply only under approval | Production change approval | Do not apply now |
| D-04 | Table inventory verified | PASS | 64 tables in `09_table_count.txt` and `02_sqlite_master_tables.txt` | None for inventory | None | Use as baseline |
| D-05 | `platform_owner` table | FAIL | Missing from full list, `sqlite_master`, and count query | Apply reviewed `0031` under approval | Production change window | Do not execute SQL |
| D-06 | Dependency columns/indexes | FAIL | `payment_id_normalized`, `idempotency_key`, `enquiry_fingerprint`, finance unique index missing | Build reviewed Production-only gap set | Owner approval and review | Do not migrate blindly |
| D-07 | Production-owned migration source complete | FAIL | `cloudflare/d1/production/` contains only `0031` | Prepare reviewed gap migrations | Owner approval | Keep plan only |
| D-08 | Migration dependency chain satisfied | FAIL | `0014`–`0030` absent from Production ledger; unsafe partial application | Review ordering, data backfills and duplicate keys | Owner approval | Exclude Preview-only `0023`–`0025` |
| D-09 | Working-tree binding separation | PASS | `wrangler.toml:5-21` separates Preview/Production D1 and migrations dirs | None for static check | None | Keep intact |
| D-10 | Committed HEAD binding separation | FAIL | HEAD still uses shared migrations dir for Production | Review/commit separation | Explicit commit approval | Do not migrate from HEAD |
| D-11 | Verified backup and restore drill | BLOCKED | No export/checksum/restore proof exists | Owner performs export and isolated drill | Explicit Production approval | Use section 9 instructions |
| D-12 | Owner singleton identity verification | BLOCKED | Table absent; `vv_users` identity cannot be inferred from schema | Verify row and Supabase identity after approval | Authorized read-only session | Never paste secrets |
| D-13 | Live Cloudflare Pages binding state | BLOCKED | Dashboard binding state not inspected | Read-only dashboard verification | Cloudflare owner action | Confirm names/IDs only |
| D-14 | Migration/apply authorization | BLOCKED | Intentionally not performed | Obtain written approval and window | Explicit Production change approval | No SQL writes |
| D-15 | No SQL write/migration/restore performed | PASS | All successful queries reported `rows_written: 0`, `changed_db: false` | None | None | Preserve state |
| D-16 | Backup/restore instructions prepared | PASS | Section 9 provides export, checksum, isolated restore and acceptance checks | Owner execution required | Approval before execution | Do not run against Production |

---

## 11. Final statement

The read-only Production D1 inventory is complete and matches prior evidence: `0001`–`0013` applied, `0031` unapplied, `platform_owner` absent, 64 tables, and several required later-chain columns/indexes missing. The local working tree separates Preview and Production bindings, but committed HEAD does not. Backup/restore instructions are prepared; no backup, restore, migration or write was performed.

**Next required approvals:** explicit owner authorization for a read-only Cloudflare dashboard binding check, a full remote Production D1 export with checksum, an isolated restore drill, and separate review/approval of a Production-only gap migration set. No Production migration or deploy is authorized by this report.
