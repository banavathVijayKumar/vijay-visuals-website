# VIJAY VISUALS — LIFETIME RELIABILITY AUDIT: MONITORING, BACKUP & DEPLOYMENT

**Scope**: Cloudflare Pages Functions + Cloudflare D1 + Supabase Auth (+ optional Resend/SMTP email + SMS provider)
**Preview Database**: `vijay-visuals-preview` (`04ebaf6a-ff38-445c-889d-1fb391548a41`, binding `DB`)
**Production Database**: `vijay-visuals-marketplace` (`5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c`, binding `DB`) — strictly read-only locally; no remote D1 writes without owner approval.

---

## 1. Monitoring & Observability

### 1.1 Health Endpoint

`GET /api/health` — public, zero-secret runtime health probe.

Returns integration booleans (D1 reachable, Supabase auth configured, email provider configured, SMS provider configured, Razorpay configured, Cashfree disabled) without exposing any keys or secrets. Use this as the uptime check target for any external monitoring.

### 1.2 Audit Ledger

`vv_audit_log` (D1) — append-only immutable audit log. Every state-changing endpoint writes an audit entry via `writeAuditLog()` in `functions/api/_shared.ts:591`. Audit writes are **non-fatal**: if D1 is unavailable, the API still responds and the failure is logged to edge console only (no details returned to the client).

Redaction: `redactAuditValue()` strips PII and provider error text from `details` before persistence. `actorRole` is always recorded.

Queries:
- `admin/overview.ts:236` — last 100 audit events (Super Admin)
- `platform-owner/dashboard.ts:294` — last 12 events + total count

### 1.3 Domain Health Checks

`POST /api/domains/websites/:websiteId/:domainId/health-check` — live Cloudflare DoH TXT/CNAME/A/WWW + HTTPS probe. Results are written to `domain_health_checks` (D1) with `last_checked_at` and `last_error` on `tenant_domains`. Used by the domain renewal scanner (`/api/admin/domains/run-renewal-scan`, cron-gated by `CRON_SECRET`).

### 1.4 Rate Limiting

`checkRateLimit(env, key, max, windowSeconds)` in `functions/api/_shared.ts` — durable D1-backed fixed-window limiter with fail-closed behavior: if the durable limiter cannot be evaluated, requests are rejected. All customer-facing and auth endpoints apply per-IP and per-identifier limits.

### 1.5 Notification Channel Status

`getNotificationChannelStatus(env)` in `functions/api/_shared.ts:638` — reports honest per-channel delivery status: `in_app: 'delivered'`; `email` and `sms` report `setup_required_*` when provider credentials are absent. Never fakes delivery.

### 1.6 What Is NOT Monitored (Infrastructure Gaps)

| Item | Status | Reason |
|------|--------|--------|
| Automated backup scheduler / cron worker | Not implemented | No Cloudflare Cron Trigger configured; no worker to schedule D1 exports |
| Real-time alerting on audit log anomalies | Not implemented | No external alerting integration (PagerDuty, Slack, email webhook) |
| SMS delivery confirmation (DLT receipt) | Not implemented | SMS provider adapter returns `setup_required` when not configured; no delivery-receipt webhook |
| Android app crash/ANR monitoring | Not implemented | No Play Console integration; AAB generation returns 503 when `android_app_jobs` table is missing |

---

## 2. Backup & Data Portability

### 2.1 Customer Backup

`GET /api/customer/backup` — rate-limited (20/min) customer-owned backup status. Reads `backup_logs` table if present; graceful degradation when table absent.

### 2.2 Tenant Backup Verification

`GET /api/owner/tenants/:tenantId/backup-verify` — owner/super-admin endpoint that verifies backup integrity for a tenant. Writes audit log on each verification.

### 2.3 Full Tenant Export

`GET /api/owner/tenants/:tenantId/full-export` — SHA-256 checksummed JSON export of website content, products, orders, CRM contacts, ledger, and media registry. Used for customer data portability and handover.

### 2.4 D1 Database Backup (Production)

```bash
# STOP: Requires owner approval; do NOT run --remote without authorization
wrangler d1 export vijay-visuals-marketplace --remote \
  --output="backup-vijay-visuals-$(date +%Y%m%d-%H%M%S).sql"
```

### 2.5 Backup Restoration (Production)

```bash
# STOP: Requires owner approval; restores from a previously exported SQL file
wrangler d1 execute vijay-visuals-marketplace --remote --file="backup-vijay-visuals-YYYYMMDD-HHMMSS.sql"
```

### 2.6 What Is NOT Backed Up Automatically

| Item | Gap |
|------|-----|
| Scheduled D1 exports | No automated cron-based backup; manual `wrangler d1 export` only |
| Cross-region D1 replication | D1 is single-region; no read replica or geo-redundant backup |
| Supabase Auth user export | No automated Supabase Auth backup; relies on Supabase platform backups |
| Media files (R2/external URLs) | External media URLs are referenced, not mirrored; media loss is not covered by D1 backup |

---

## 3. Deployment & Rollback

### 3.1 Preview-First Policy

All changes deploy to a **Preview branch** first (Cloudflare Pages automatic preview deploy). Production `main` is strictly untouched locally. Verify `/api/health`, `/api/payments/config`, and Supabase sign-in on Preview before any production merge.

### 3.2 Migration Policy

All D1 migrations are **strictly additive** (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ADD COLUMN` only). No `DROP TABLE`, no `DROP COLUMN`, no data-destructive DDL. Rollback SQL files exist under `cloudflare/d1/rollback/` for each numbered migration.

### 3.3 Production Deployment Steps (Owner Approval Required)

1. Backup Production D1 (`wrangler d1 export --remote`)
2. Test migrations locally against a disposable copy of the production schema
3. Deploy feature branch to Preview; verify health + auth + payments config endpoints
4. Obtain owner approval to merge to `main` and apply remote migrations
5. Apply migrations to Production D1 (`wrangler d1 execute --remote`)
6. Verify `/api/health` on Production; confirm no regressions in test suites

### 3.4 Rollback (Preserves All Production Tables)

Run rollback SQL files in reverse order under `cloudflare/d1/rollback/`. Full database snapshot restore via `wrangler d1 execute --remote --file=<backup>.sql`.

### 3.5 What Cannot Be Deployed Locally

| Item | Limitation |
|------|-----------|
| `wrangler` CLI remote execution | `wrangler` is a devDependency but remote D1 writes require owner approval; not run locally |
| Production DNS / SSL changes | Cloudflare zone/DNS changes require dashboard access; not scripted locally |
| Live payment gateway activation | Razorpay `rzp_live_*` requires `RAZORPAY_LIVE_APPROVED="true"` + owner approval |
| Real SMS/email delivery | Returns honest `setup_required` when provider credentials absent |

---

## 4. Dual OTP Reliability (Business Owner Registration)

### 4.1 Flow

1. `POST /api/auth/otp/send` — email OTP (6-digit, salt-hashed, 10-min expiry, 5 max attempts, 60s resend cooldown)
2. `POST /api/auth/sms-otp/send` — SMS OTP (same security properties; `auth_sms_otps` table, separate from email)
3. `POST /api/auth/otp/verify` — server-side email OTP verification
4. `POST /api/auth/sms-otp/verify` — server-side SMS OTP verification (marks consumed, binds to registration session)
5. `POST /api/auth/business-owner/register` — requires **both** consumed OTPs matching the same registration session; provisions Supabase customer identity, then assigns `shop_owner` profile role via `updateSupabaseProfileRole`

### 4.2 Server-Side Enforcement

- Client-supplied `verified` flags, `role`, `owner_id`, or `email_verified`/`sms_verified` are **never trusted**
- Both OTPs must be `consumed_at IS NOT NULL` in D1 before provisioning
- Both OTPs must reference the same `registrationSessionId`
- Both OTPs must not be expired
- Role is never accepted from client input; Supabase `profiles.role` is authoritative; `vv_users` D1 mirror stores only `customer`/`admin` (CHECK constraint satisfied)

### 4.3 Provider Failure Behavior

- **Email provider not configured**: `503` with honest error; no code claimed as sent
- **SMS provider not configured**: `503` with `SMS_PROVIDER_NOT_CONFIGURED`; OTP is consumed so it cannot be redeemed later; never fakes SMS delivery
- Both providers absent: registration cannot complete (both OTPs required)

### 4.4 Test Results

`scripts/test-bo-dual-otp.ts`: **38 PASS / 0 FAIL / 1 PENDING** (pending = real SMS delivery requires provider credentials, not available in local Preview)

---

## 5. Reliability Risk Register

| Risk | Severity | Mitigation |
|------|----------|------------|
| No automated D1 backup scheduler | High | Manual `wrangler d1 export --remote` before any production change; owner approval required |
| SMS provider not configured | Medium | Honest `setup_required` status; BO registration blocked until SMS provider configured; never fakes delivery |
| Email provider not configured | Medium | Honest `setup_required`; email OTP required for BO registration; no fallback that pretends delivery |
| vv_users CHECK constraint (customer/admin only) | Low | `requireUser` maps all non-super-admin roles to `customer` in vv_users; Supabase `profiles.role` holds authoritative `shop_owner`/`business_staff`/`delivery_partner` |
| No real-time alerting | Medium | Audit log queryable via admin dashboard; no external webhook integration |
| wRangler not available locally | Low | Preview deploys via GitHub/Cloudflare Pages integration; local verification via test suites + Vite build |

---

## 6. Compliance Summary

- **D1 CHECK constraints**: `vv_users.role IN ('customer','admin')` — never violated; `requireUser` enforces `customer`/`admin` only in D1 mirror
- **Supabase profiles.role**: `customer`/`shop_owner`/`business_staff`/`delivery_partner`/`super_admin` — authoritative for platform authorization
- **RLS**: `supabase/migrations/0001_vijay_visuals_rls_and_auth.sql` hardens `public.profiles` RLS (prevents role self-escalation)
- **Audit logging**: All state changes logged to `vv_audit_log` with PII redaction; non-fatal on DB failure
- **Rate limiting**: Per-IP + per-identifier on all auth and customer endpoints; fail-closed
- **Secrets**: No secrets in source, logs, or API responses; all provider keys as Cloudflare Secrets (encrypted)

---

## 7. Outage Recovery & Disaster Recovery

### 7.1 Monitoring & Health Checks (IMPLEMENTED)

| Subsystem | Endpoint | Method | Status |
|-----------|----------|--------|--------|
| Cloudflare D1 | `/api/system/health-status` | GET | Checks `SELECT 1` connectivity |
| Supabase Auth | `/api/system/health-status` | GET | Reachability check (401 = reachable) |
| Razorpay | `/api/system/health-status` | GET | Key presence check |
| Email (SMTP/Resend) | `/api/system/health-status` | GET | Config presence check |
| SMS (WhatsApp Cloud) | `/api/system/health-status` | GET | Config presence check |
| Website | `GET /api/health` | GET | Existing integration health |

**File**: `functions/api/system/health-status.ts` — Owner/Super Admin only. Returns overall status (`healthy`/`degraded`/`outage`), per-subsystem status, check latency, and open incidents.

### 7.2 Outage Detection (IMPLEMENTED — Local Testing Only)

- Tracks consecutive API failures in `api_failure_log` D1 table (migration 0036)
- Threshold: 3 failures in 10 minutes for same endpoint/provider → degraded/outage
- Auto-declares `system_incident` when outage detected and no open incident exists for affected systems
- **Tested**: `scripts/test-outage-recovery.ts` — 18 PASS / 0 FAIL / 1 PENDING

### 7.3 Alert-Ready Notifications (DOCUMENTED — NOT IMPLEMENTED)

- No external alerting (PagerDuty, Slack, email webhook) configured
- Owner notified via audit log queryable from dashboard
- **Required**: Configure `ALERT_WEBHOOK_URL` or similar in Cloudflare Pages Secrets for real-time notifications
- **Blocker**: No paid service purchases allowed per safety constraints

### 7.4 Safe Retry & Timeout Handling (IMPLEMENTED)

**File**: `functions/api/_retry.ts`

| Feature | Implementation | Status |
|---------|---------------|--------|
| Client-side retry | `apiFetch` — GET requests retry once (600ms backoff), 15s timeout | Existing, tested |
| Server-side retry | `fetchWithRetry` — exponential backoff, 3 attempts, 10s timeout | New, tested |
| Timeout | `AbortController` + `setTimeout` on all fetch calls | New, tested |
| Safe result | `fetchWithRetrySafe` returns `{ok, data, attempts, lastError}` instead of throwing | New, tested |
| Idempotent retry | `retryAsync` wrapper for idempotent functions only | New, tested |

**Not covered**: Non-idempotent POST/PUT/PATCH calls — caller must provide idempotency key.

### 7.5 Duplicate Order/Payment Prevention (IMPLEMENTED — Existing)

| Mechanism | Location | Status |
|-----------|----------|--------|
| Idempotency keys | `store_orders`, `platform_payments`, `service_renewal_history` | Existing |
| Cashfree webhook dedupe | `payment_webhook_events` (event_id PK) | Existing |
| Settlement dedupe | `cashfree_seller_settlements` (idempotency_key) | Existing |
| Email dedupe | `email_send_log` (idempotency_key + provider_message_id) | Existing |
| Order API dedupe | `orders.ts` idempotencyKey | Existing |

### 7.6 Payment Reconciliation (IMPLEMENTED — Local Testing Only)

**File**: `functions/api/owner/payments/reconcile.ts` — Owner/Super Admin only.

- Detects `cashfree_payments.PAID` where `store_orders.payment_status <> 'paid'` (incomplete orders with successful payments)
- Detects `platform_payments.paid` where no matching `cashfree_payments.PAID` exists
- Writes findings to `payment_reconciliation_queue` (status: `pending`/`reconciled`/`skipped`/`manual_review`)
- **Does NOT auto-complete orders** — requires owner review
- `reconcileMode=detect`: queue findings only
- `reconcileMode=auto_resolve`: auto-resolve medium-severity items only; high-severity (missing order) always manual

### 7.7 Backup & Restore (DOCUMENTED — NOT AUTOMATED)

**D1**:
- Backup: `wrangler d1 export vijay-visuals-preview --output=backup-<timestamp>.sql` (manual, owner approval required)
- Restore: `wrangler d1 execute vijay-visuals-preview --remote --file=backup-<timestamp>.sql`
- Migration 0036 tables (`api_failure_log`, `system_incident`, `payment_reconciliation_queue`) included in backup
- **Not automated**: No Cloudflare Cron Trigger scheduler configured

**Supabase**:
- Backups managed by Supabase platform (point-in-time recovery)
- No local backup tooling configured
- **Gap**: No local Supabase backup verification tested

**Customer uploads & website publication data**:
- `customer_website_publications` table stores publication status
- Upload assets protected via Supabase RLS on `public.profiles` and storage buckets
- No separate asset backup tooling configured

### 7.8 Recovery Time Estimates (ESTIMATED — NOT MEASURED)

| Scenario | Estimated RTO | Basis |
|----------|--------------|-------|
| D1 restore from backup | 15-30 min | wrangler export + execute |
| Supabase Auth outage | 5-15 min | Supabase platform failover |
| Payment reconciliation | 1-2 hours | Manual review per finding |
| Full platform failover | Not available | No secondary hosting configured |

### 7.9 Deployment Rollback (DOCUMENTED)

Rollback SQL files in `cloudflare/d1/rollback/`:
- `0002_domain_management_rollback.sql`
- `0003_complete_platform_saas_rollback.sql`
- `0004_razorpay_platform_payments_rollback.sql`
- `0007_customer_purchase_plans_rollback.sql`
- `0009_tenant_ai_credit_ledger_rollback.sql`
- `0035_vv_users_role_check_constraint_rollback.sql`
- `0036_system_outage_recovery_rollback.sql` (new)

**Procedure**: Run rollback files in reverse migration order. Owner approval required. No data-destructive DDL without explicit owner sign-off.

### 7.10 Secondary Hosting/Failover Assessment (DOCUMENTED — NOT IMPLEMENTED)

- **Technically feasible**: Yes — could deploy to secondary region/provider
- **Financially practical**: No — doubles infrastructure cost; no paid service purchases allowed per safety constraints
- **Current state**: Single Cloudflare Pages + D1 + Supabase deployment
- **Recommendation**: Defer until production traction justifies cost

### 7.11 System Health on Owner Dashboard (IMPLEMENTED)

**Backend**: `functions/api/platform-owner/dashboard.ts` — adds `systemHealth` field to security section with `overallStatus`, `subsystems`, `openIncidents`, `recentFailures`.

**Frontend**: `src/components/BusinessOwnerDashboard.tsx` — renders system health panel with status indicators, incident list, and recent failures.

**Migration**: `cloudflare/d1/migrations/0036_system_outage_recovery.sql` — creates `api_failure_log`, `system_incident`, `payment_reconciliation_queue` tables.

**Rollback**: `cloudflare/d1/rollback/0036_system_outage_recovery_rollback.sql`

---

### 7.12 Test Results

`scripts/test-outage-recovery.ts`: **18 PASS / 0 FAIL / 1 PENDING**
- Pending = owner authorization verified by code review only (not executed against real auth)

### 7.13 Recovery Limitations

1. **No automated backup scheduler** — Manual `wrangler d1 export` required
2. **No external alerting** — No PagerDuty/Slack/email webhook integration
3. **No secondary hosting** — Single points of failure: Cloudflare Pages, D1, Supabase
4. **Recovery not tested against real production** — All tests use local in-memory SQLite
5. **Payment reconciliation is manual** — No auto-complete of orders
6. **D1 restore requires wrangler** — Not available locally; requires Cloudflare Pages/GitHub deploy
