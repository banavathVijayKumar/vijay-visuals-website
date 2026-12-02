# VIJAY VISUALS — final consolidated approval package

- **Generated:** 2026-11-29
- **Status:** **UNSIGNED — 0/26 approvals granted.**
- **Purpose:** single consolidated source of all remaining owner, legal and provider approvals required before Production launch.
- **Production action performed by this package:** NONE. This document grants no permission by itself.
- **Protected paths:** not edited. `wrangler.toml`, both `0031` SQL paths and all other protected paths remain preserved.
- **Verdict:** **NOT READY.**

## 1. How to use this package

Each approval record has: exact action, scope, precondition, risk if done, risk if skipped, and required sign-off fields. No field is pre-filled as approved. A record becomes actionable only when the named approver signs/records it in the restricted change system with a date and scope version.

Common sign-off fields for every record:

- Approver name and authority
- Decision: `APPROVED` / `REJECTED` / `DEFERRED`
- Date and time zone
- Scope/version or evidence identifier
- Named operator
- Change window
- Restricted evidence location
- Stop conditions accepted: yes/no

## 2. Approval inventory — 26 records

| ID | Exact approval | Approver | Status |
|---|---|---|---|
| O-01 | Full remote Production D1 export | Owner | NOT SIGNED |
| O-02 | Secure storage path, ACL, encryption and retention | Owner | NOT SIGNED |
| O-03 | SHA-256 calculation and custody record | Owner | NOT SIGNED |
| O-04 | Disposable D1 database creation | Owner | NOT SIGNED |
| O-05 | Restore drill execution into disposable DB only | Owner | NOT SIGNED |
| O-06 | Disposable DB deletion after evidence capture | Owner | NOT SIGNED |
| O-07 | Named operator and Production change window | Owner | NOT SIGNED |
| O-08 | Retention owner and deletion date | Owner | NOT SIGNED |
| O-09 | Acknowledge later reviewed migration-set gate | Owner | NOT SIGNED |
| A-01 | Accept reconciled D1 baseline definitions | Owner + Cloudflare read-only operator | NOT SIGNED |
| A-02 | Promote protected binding patch and `0031`/rollback artifacts | Owner | NOT SIGNED |
| A-03 | Approve reviewed gap migration set, duplicate-key checks and rollback strategy | Owner + D1 reviewer | NOT SIGNED |
| A-04 | Remove exact legacy Razorpay secret names | Owner + Cloudflare admin | NOT SIGNED |
| A-05 | Decide primary `.env` hygiene disposition | Owner | NOT SIGNED |
| A-06 | Verify exact Owner singleton identity | Owner/legal | NOT SIGNED |
| A-07 | Decide global verified-email policy | Owner/legal | NOT SIGNED |
| A-08 | Approve GST applicability, tax display and invoice formula | Owner/legal | NOT SIGNED |
| A-09 | Activate exact SKU/pricing set | Owner | NOT SIGNED |
| A-10 | Approve final refund/cancellation policy and contact text | Owner/legal | NOT SIGNED |
| A-11 | Authorize checkout enablement after A-08/A-09/A-10 | Owner | NOT SIGNED |
| A-12 | Cashfree Live activation and low-value test plan | Owner + Cashfree | NOT SIGNED |
| A-13 | Refund-event scope, settlement, Easy Split and RiskShield decisions | Owner + Cashfree | NOT SIGNED |
| A-14 | Supabase read-only access and controlled role matrix sessions | Owner/Supabase admin | NOT SIGNED |
| A-15 | Two synthetic Preview tenant fixtures, PII review, erasure workflow and cleanup | Owner | NOT SIGNED |
| A-16 | Wildcard DNS/TLS/custom-hostname activation | Owner + Cloudflare | NOT SIGNED |
| A-17 | Final deployment and post-deployment runtime QA authorization | Owner | NOT SIGNED |

**Signed total: `0/26`.** Nothing below was authorized by this run.

## 3. Stage 4 owner approvals O-01–O-09

| ID | Exact action and scope | Precondition | Risk if done | Risk if skipped | Sign-off required |
|---|---|---|---|---|---|
| O-01 | Execute one full `--remote` export of `vijay-visuals-marketplace` (ID `5e6c67d1-...`) to owner-approved secure storage outside all repos/worktrees; no `--table` or `--no-data`. | O-02, O-07 | Dump contains sensitive data; exposure if path is wrong. | No verified Production backup exists. | Owner, operator, UTC timestamp, exact output path. |
| O-02 | Provision and verify secure directory, encryption at rest, ACL, repository/sync exclusion and retention. | Owner-controlled storage | Wrong ACL can expose PII/PHI-like business data. | Custody chain invalid. | Owner, storage owner, ACL proof, retention date. |
| O-03 | Compute SHA-256 of the export and record restricted custody fields. | O-01, O-02 | Hash file mishandling can break chain of custody. | Restore cannot be proven from a known-good artifact. | Owner, hash recorder, evidence ID. |
| O-04 | Create disposable D1 `vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ` in `apac`. | O-01–O-03, O-07, O-08 | Wrong account/database name could create an unmanaged resource. | No isolated target for drill. | Operator, two-person name/ID check. |
| O-05 | Restore the export into the disposable DB only. Never use `--env production` or the Production name/ID. | O-04 | Wrong target would modify Production. | Backup remains unproven. | Operator, observer, exact target name. |
| O-06 | Delete the disposable DB after evidence is saved. Separate destructive approval. | O-05 verification complete | Premature deletion destroys evidence; wrong target is catastrophic. | Temporary resource and data remain. | Deletion approver, operator, evidence saved flag. |
| O-07 | Name one operator, one observer and one change window. | Before O-01 | Unauthorized operator can perform write. | No accountability. | Names, window, time zone. |
| O-08 | Name retention owner, deletion date and evidence custodian. | Before O-02 | Retention ambiguity can leave sensitive copies. | No lifecycle control. | Owner, retention date, custodian. |
| O-09 | Acknowledge that migration execution is a later, separate gate after backup/drill and reviewed migration approval. | Before any A-03 action | Premature migration can corrupt Production. | Migration pressure may bypass backup proof. | Owner acknowledgement only; not migration permission. |

## 4. Source/config and migration approvals A-01–A-05

### A-01 — Accept reconciled D1 baseline definitions

- **Exact action:** approve these definitions as the migration/backup baseline: all `sqlite_master` tables `64`; internal `sqlite_%` tables `1` (`sqlite_sequence`); user tables `63`; ledger `0001`–`0013`; published publication rows `5` (`3` published, `2` unpublished, `5` distinct slugs); current Preview count `8`.
- **Scope:** read-only acceptance of definitions only. Does not approve a write, migration or backup.
- **Risk if done:** wrong baseline can be used later; require fresh recheck before execution.
- **Risk if skipped:** future acceptance may use `d1 info` `62` or stale `1`/`5` counts inconsistently.
- **Sign-off:** owner, Cloudflare operator, evidence IDs, fresh recheck timestamp.

### A-02 — Promote protected binding patch and `0031`/rollback artifacts

- **Exact action:** apply the reviewed `wrangler.toml` change so Production uses `cloudflare/d1/production`, keep Preview on `cloudflare/d1/migrations`, and promote the protected `0031` production/rollback SQL files through a reviewed change.
- **Scope:** source/config promotion only. No remote deployment or migration is included.
- **Risk if done incorrectly:** Preview-only migrations `0023`–`0025` could be applied to Production.
- **Risk if skipped:** RF-03/RF-04 remain open and migration execution is unsafe.
- **Sign-off:** owner, reviewer, change ID, diff hash, protected-path list.

### A-03 — Approve reviewed gap migration set and rollback strategy

- **Exact action:** approve only the reviewed sequence `0014`→`0022`, skip `0023`–`0025`, then `0026`→`0031`; require duplicate-key/column-existence checks for `0016`, `0019`, `0021`, `0022`, `0030`; accept snapshot-only rollback for `0008`, `0012`, `0013`, `0019`, `0021`, `0025`, `0030`.
- **Scope:** future Production D1 change; separate from the Stage 4 drill.
- **Risk if done:** destructive/non-idempotent steps can lose or corrupt data.
- **Risk if skipped:** required schema objects remain absent.
- **Sign-off:** owner, D1 reviewer, migration-set hash, change window, stop conditions.

### A-04 — Remove exact legacy Razorpay secret names

- **Exact names:** `RAZOPAY_KEY_ID` (typo), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` in the `production` environment of `vijay-visuals-site`.
- **Scope:** name-only removal through Cloudflare. No value is read, copied or logged. No code/DB rewrite. `RAZORPAY_ROUTE_ENABLED` is not in the listed production secrets and is not part of this approval.
- **Risk if done:** an unrecognized reconciliation process may depend on one name; verify first.
- **Risk if skipped:** unused credentials remain configured and security review stays open.
- **Sign-off:** owner, Cloudflare admin, before/after name-only inventory, operator.

### A-05 — Primary `.env` hygiene disposition

- **Exact action:** decide whether the primary workspace `.env` is retained, isolated outside the repo, or removed through an approved protected config change. Do not read values in this decision record.
- **Scope:** secret hygiene. No value inspection.
- **Risk if done:** mishandling can expose credentials.
- **Risk if skipped:** RF-10 remains unresolved.
- **Sign-off:** owner, operator, disposition, evidence that no value was disclosed.

## 5. Policy and commerce approvals A-06–A-11

| ID | Exact decision | Scope | Risk if skipped | Sign-off fields |
|---|---|---|---|---|
| A-06 | Confirm the exact Owner singleton identity used by `0031` and the owner role guard. | Identity evidence only; no session creation. | Owner/Super Admin gate G-03 cannot close. | Owner identity reference, verifier, date. |
| A-07 | Decide whether verified email is required globally or only on money-movement APIs. | Policy decision; payment path already guarded locally. | RF-11 remains open; inconsistent UX/security. | Policy text, effective date, legal reviewer. |
| A-08 | Confirm GST applicability, tax display, invoice treatment and formula for every active SKU. | Website packages, marketplace templates, proposals, store orders. | Invalid tax/invoice display; G-08 stays BLOCKED. | SKU list version, formula version, legal reviewer. |
| A-09 | Activate or keep inactive each named package/template SKU with final prices. | Starter, business, ecommerce, website-only, website-plus-pwa, custom-dev-enterprise and all template SKUs. | Marketplace remains non-transactional; G-02 stays BLOCKED. | SKU codes, prices, activation time, rollback owner. |
| A-10 | Approve final refund/cancellation window, GST treatment, support contact and customer-facing text. | `refundPolicyApproved` remains `false` until approval; no code change occurs here. | Checkout remains intentionally blocked; G-09 stays BLOCKED. | Text version, legal reviewer, effective date, contact. |
| A-11 | Authorize checkout enablement only after A-08, A-09 and A-10 are signed. | Customer checkout gates; no activation occurs by this package alone. | Premature enablement risks tax/policy/legal failure. | Owner, dependency evidence IDs, operator. |

## 6. Provider and live verification approvals A-12–A-17

### A-12 — Cashfree Live activation and low-value test plan

- **Exact action:** approve sandbox-first test plan and any optional low-value Live test only after provider KYC/VCIP/PG activation is confirmed. Include create-order, verify, signed webhook replay, refund event, settlement idempotency, RiskShield and Easy Split disclosure.
- **Risk if done without approval:** real charges, refunds or payouts.
- **Risk if skipped:** G-07 remains BLOCKED and no provider proof exists.
- **Sign-off:** mode, amount cap, operator, observer, order IDs, stop conditions.

### A-13 — Refund-event scope, settlement, Easy Split and RiskShield

- **Exact action:** decide whether refunds are in scope; require Production refund-event subscription if enabled; confirm seller KYC/vendor mapping and provider-validated split before enabling settlement flags; accept or reject RiskShield only after official terms.
- **Risk if done:** incorrect split/settlement can route seller revenue incorrectly.
- **Risk if skipped:** RF-07/RF-09 and G-07 remain open.
- **Sign-off:** refund scope, provider status evidence, split owner, RiskShield decision.

### A-14 — Supabase access and controlled sessions

- **Exact action:** provide `SUPABASE_ACCESS_TOKEN` or dashboard read access and approve the exact synthetic Preview session identities for Owner, Super Admin, tenant owners A/B, manager, staff-negative, delivery, customer and guest cases.
- **Risk if done:** real account/PII exposure if identities are not controlled.
- **Risk if skipped:** G-03/G-04 remain BLOCKED.
- **Sign-off:** access method, project identity, session matrix version, no-PII declaration.

### A-15 — Two synthetic Preview tenant fixtures

- **Exact action:** approve creation, use and cleanup of two synthetic Preview storefronts with owner/manager/staff/delivery/customer sessions, `.invalid` identities where possible, binary asset fixtures, PII review and erasure decision. Production writes are excluded.
- **Risk if done:** cross-tenant leak if fixtures are not isolated.
- **Risk if skipped:** G-06 and live tenant matrix remain BLOCKED.
- **Sign-off:** fixture IDs/slugs, session identities, retention, cleanup owner, erasure decision.

### A-16 — Wildcard DNS/TLS/custom-hostname activation

- **Exact action:** approve Cloudflare DNS/TLS changes for the chosen delivery parent and wildcard custom hostname; no change occurs here.
- **Risk if done:** misissued certificate or wrong origin can expose/break tenant routing.
- **Risk if skipped:** G-05 remains BLOCKED; current probe fails to resolve.
- **Sign-off:** parent zone, DNS target, SSL feature, operator, verification evidence ID.

### A-17 — Final deployment and post-deployment runtime QA

- **Exact action:** separately authorize the final Production deployment only after A-01–A-16 prerequisites are satisfied, then run public routes, marketplace/builder, role matrix, tenant isolation, payment config, security, error, accessibility/performance and DNS/TLS checks on the deployed build.
- **Risk if done prematurely:** unverified code/data/config reaches Production.
- **Risk if skipped:** G-01–G-12 cannot close.
- **Sign-off:** deployment ID, operator, QA owner, evidence package, rollback owner.

## 7. Prepared protected binding patch — for A-02 review only

```diff
 --- a/wrangler.toml
 +++ b/wrangler.toml
 @@ -13,7 +13,9 @@
  # Cloudflare Pages Production Environment (Branch: main - strictly untouched)
  # Bound to original Production D1 database: vijay-visuals-marketplace
 +# Production uses only the isolated production migration directory so the
 +# Preview-only migrations in cloudflare/d1/migrations can never be applied here.
  [[env.production.d1_databases]]
  binding = "DB"
  database_name = "vijay-visuals-marketplace"
  database_id = "5e6c67d1-ccc0-4e98-a787-c6643e9f0f6c"
 -migrations_dir = "cloudflare/d1/migrations"
 +migrations_dir = "cloudflare/d1/production"
```

Preview block remains `migrations_dir = "cloudflare/d1/migrations"`. No file was edited.

## 8. Stage 4 disposable restore runbook — prepared, not executed

Replace `YYYYMMDDTHHMMSSZ` with one UTC timestamp. Run only after O-01–O-08 are signed.

```powershell
# Pre-export read-only identity recheck
npx.cmd wrangler d1 info vijay-visuals-marketplace --json
npx.cmd wrangler d1 migrations list DB --remote --env production

# Full remote export to owner-approved secure storage outside every repo/worktree
npx.cmd wrangler d1 export vijay-visuals-marketplace --env production --remote --output C:\SecureBackups\VijayVisuals\Production\D1\vv-prod-d1-YYYYMMDDTHHMMSSZ.sql

# SHA-256 custody record
Get-FileHash -LiteralPath C:\SecureBackups\VijayVisuals\Production\D1\vv-prod-d1-YYYYMMDDTHHMMSSZ.sql -Algorithm SHA256 | Format-List

# Disposable database discovery and creation — O-04 required
npx.cmd wrangler d1 list
npx.cmd wrangler d1 create vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --location apac

# Restore ONLY into the disposable database — O-05 required
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --file C:\SecureBackups\VijayVisuals\Production\D1\vv-prod-d1-YYYYMMDDTHHMMSSZ.sql

# Read-only post-restore checks — no row contents printed
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --command "SELECT COUNT(*) AS all_tables FROM sqlite_master WHERE type='table';"
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --command "SELECT COUNT(*) AS user_tables FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --command "SELECT id, name FROM d1_migrations ORDER BY id;"
npx.cmd wrangler d1 execute vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ --remote --command "SELECT status, COUNT(*) AS row_count, COUNT(DISTINCT public_slug) AS distinct_slugs FROM customer_website_publications GROUP BY status ORDER BY status;"

# Cleanup requires O-06
npx.cmd wrangler d1 delete vijay-visuals-restore-drill-YYYYMMDDTHHMMSSZ
```

### Acceptance targets

| Check | Target |
|---|---|
| Database name/ID/binding | Disposable DB only; never `vijay-visuals-marketplace` / `5e6c67d1-...` / `--env production` |
| All tables | `64` |
| Internal tables | `1` (`sqlite_sequence`) |
| User tables | `63` |
| Migration ledger | `13` rows, `0001`–`0013` |
| `0031` | Unapplied until A-03 and a separate execution approval |
| `platform_owner` | Absent |
| Published publication rows | `5` total: `3` published, `2` unpublished, `5` distinct slugs |
| Non-PII counts | webhooks `3`, settlements `0`, OTP rows `2`, migrations `13` |
| SQL errors | None |

Stop immediately on wrong target, checksum mismatch, unexpected counts, SQL error, duplicate key, or any request to restore into Production.

## 9. Single next action that unblocks the most work

Obtain the signed Stage 4 approval package O-01–O-09 with a named operator, observer, change window, secure storage path/ACL/retention and deletion owner. Then perform the export, SHA-256 custody record and isolated restore drill into the disposable database only. This does **not** authorize migration, deployment or launch.

## 10. Final package decision

| Item | Status |
|---|---|
| Approval records prepared | `26` |
| Approval records signed | `0` |
| Production action authorized by this file | NONE |
| Prepared protected patch applied | NO |
| Legacy Razorpay names removed | NO |
| Cashfree Live proof | NOT PROVIDED |
| Supabase/session access | MISSING |
| DNS/TLS activation | NOT PERFORMED |
| Final Production deployment | NOT AUTHORIZED |
| **Launch verdict** | **NOT READY** |
