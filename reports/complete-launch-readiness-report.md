# VIJAY VISUALS — COMPLETE LAUNCH READINESS REPORT (PREVIEW ONLY)

**Report date:** 2026-11-29  
**Updated by:** local-only final blocker remediation sprint  
**Branch:** `preview/vijay-visuals-p0-safe-2026-11-26`  
**HEAD / known deployed baseline:** `717f7e93ddee31da9da98f72c4cce5ef6bcaca6c` / deployment `c354a0a5-bb61-47f5-862f-0f6f42557915`  
**Stable Preview:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`  
**Known deployed client bundle:** `index-FZm5UNZE.js`  
**Latest local build bundle:** `index-BO42z9ac.js` (local only; not deployed; unchanged because this sprint modified Pages Functions and tests, not client source)  
**Production:** not accessed, not inspected, not changed.

---

## 1. Executive verdict

**FINAL VERDICT: NOT LAUNCH READY — STOP FOR APPROVAL.**

All local source work in this sprint is complete and verified locally:

- OTP registration now fails closed against confirmed identities, privileged identities in every authoritative role source, pending email changes, ambiguous duplicate lookups, duplicate-create races, provider id mismatches, and unsafe D1 linkage.
- Secure POD no longer reports success when rider earnings were not durably posted. It rolls back the delivered state and preserves the unconsumed customer OTP so a repaired retry is possible.
- Owner Dashboard Sandbox/Test vs Live separation is **PASS** in local source and in the deployed baseline commit. It was already committed at `aabfa16e6596bcde2a0916cf25b8a35797417d1b`; no new dashboard code was required.
- Weekly Delivery Partner payouts remain **BLOCKED** because the required business rules are missing or ambiguous. No amounts, policies, schema, provider calls, or payout status were invented or implemented.

The launch verdict remains blocked because the new OTP and secure-POD fixes are local/uncommitted, the deployed Preview has not been updated or re-verified, weekly payout requirements need an owner decision, and all authenticated/customer-money journeys remain outside the authorized scope of this sprint.

---

## 2. Scope and safety constraints honored

This sprint used local code and local in-memory SQLite fixtures only.

Performed:
- Local source edits and local regression tests.
- Local TypeScript check, local Vite build, and diff validation.

Not performed:
- No staging, commit, push, deployment, or Production access.
- No real database write or migration.
- No real OTP/email/SMS, account change, login, password reset, or session use.
- No real payment, refund, payout, provider call, webhook replay, KYC action, beneficiary action, or merchant/live-mode change.
- No invented payout amounts, deductions, eligibility rules, or payout status.

---

## 3. Status matrix

| Item | Status | Local source | Known deployed baseline | Remaining verification |
|---|---|---|---|---|
| Registration OTP identity overwrite | **PASS** | Hardened fail-closed identity checks in `functions/api/auth/_supabaseAdmin.ts` and `functions/api/auth/otp/verify.ts`. | **FAIL** — deployed baseline still predates the local fix. | **BLOCKED** — requires approval, commit, push, Preview deploy, and synthetic protected verification. |
| Owner Dashboard Sandbox/Test vs Live labeling | **PASS** | Already implemented at committed baseline; regression suite passes. | **PASS in source** at commit `aabfa16`; deployed UI behavior not rechecked in this no-auth sprint. | **BLOCKED / NOT TESTED** — requires an authenticated Owner session on Preview after deployment. |
| Secure POD ignored `postRiderEarnings()` result | **PASS** | Result handled explicitly; non-posted earnings fail closed with rollback; durable `duplicate` treated as idempotent. | **FAIL** — deployed baseline still ignores the result. | **BLOCKED** — requires approval, commit, push, Preview deploy, and synthetic fail-closed verification. |
| Weekly payout calculation/eligibility | **BLOCKED** | Not implemented; no policy invented. | **NOT IMPLEMENTED**. | Owner decision required; exact decisions listed in Section 5. |
| Owner guard message, template SEO/copy, stale test assertions from prior sprint | **PASS** | Prior local fixes preserved and full sweep passes. | **FAIL** — still local/uncommitted. | Same deployment gate as above. |
| Auth customer/delivery/Owner runtime journeys | **BLOCKED** | Local mocks pass. | Unverified with real sessions. | Approved Preview-only accounts, OTP delivery, and isolated D1 fixtures required. |
| Signed Cashfree webhook replay / live payment / refund / payout | **BLOCKED / NOT TESTED** | No provider calls made. | Unverified. | Webhook secret, Live approval, KYC/VCIP, and explicit Vijay authorization required. |
| Production launch | **BLOCKED / NOT TESTED** | Not accessed. | Not accessed. | Separate approval, snapshot, migration review, deploy, and verification required. |

---

## 4. Confirmed blockers resolved in local source

### 4.1 OTP identity protection — **PASS local / FAIL deployed**

The direct overwrite defect from the prior report is closed, and the remaining wrong-identity paths identified in this sprint are also closed.

Hardening implemented:
- Rejects `email_confirmed_at` and `confirmed_at` identities.
- Checks **all** role sources instead of `user_metadata.role ?? app_metadata.role`: `user_metadata.role`, `app_metadata.role`, provider identity `identity_data.role`, and authoritative Supabase `profiles.role`. Any non-`customer` role fails closed with `ACCOUNT_ALREADY_EXISTS`.
- Matches current email, pending `new_email`, and provider identity emails; ambiguity or a pending email change targeting the registering address fails closed.
- Rechecks identity safety after a duplicate `createUser` race.
- Rejects a provider `updateUserById` response whose returned user id differs from the requested id.
- Fails closed if the bounded admin user scan is truncated or profile role verification is unavailable.
- Before provisioning, checks D1 for privileged, suspended, or ambiguous rows.
- After provisioning, relinks D1 only when the row is uniquely matched and still `role='customer' AND status='active'`.
- Rejects D1 subject/id collisions with a different email and CAS update failures.
- Preserves normal idempotent completion for a single unconfirmed customer registration.

Regression evidence:
- `scripts/test-p0-registration.ts`: **29/29 PASS**.
- `scripts/test-email-verification-reliability.ts`: **25/25 PASS**.
- New cases include conflicting role sources, privileged `app_metadata`, privileged `profiles.role`, `confirmed_at`, pending email change, ambiguous lookup, provider id mismatch, duplicate-create retry with confirmed identity, retry lookup failure, privileged D1 row, ambiguous D1 rows, true concurrent same-OTP verification, and client purpose/role override.

### 4.2 Secure POD earnings result — **PASS local / FAIL deployed**

`functions/api/delivery/orders/[id]/secure-pod.ts` no longer discards `postRiderEarnings()`.

Behavior implemented:
- `posted` → delivery success proceeds.
- `duplicate` → success only after `hasPostedRiderEarnings()` proves a durable `finance_ledger` row exists with the deterministic reference id. This prevents the in-process duplicate guard from being mistaken for posted earnings.
- `not_delivered`, `invalid`, `commission_not_configured`, `ledger_unavailable`, or an unbacked `duplicate` → return HTTP 503 with `code: 'RIDER_EARNINGS_FAILED'` and the safe `reason`.
- On failure, restore the observed order status/payment status and assignment status/POD fields using CAS updates.
- Write a non-sensitive `rider_earning_post_failed` audit entry including rollback outcome.
- Skip success audit, delivery notifications, OTP verification audit, and OTP consumption, so the customer code remains usable after repair.
- Returning a failure before `onRequestPatch` consumes the OTP means a repaired retry can complete normally.

Regression evidence:
- `scripts/test-delivery-security-fixes.ts`: **12/12 PASS**.
- New cases prove commission failure causes non-success, rollback to `out_for_delivery`/`assigned`, zero ledger row, unconsumed OTP, no misleading success audit/notification, successful retry after repair, and durable duplicate idempotency.

### 4.3 Owner Dashboard payment environment — **PASS local and baseline**

No new code change was needed. The deployed baseline already contains commit `aabfa16e6596bcde2a0916cf25b8a35797417d1b`, which:
- Groups revenue by `cashfree_payments.environment`.
- Exposes configured active mode from `CASHFREE_ENV`.
- Reports `live`, `sandbox`, and `unknown` revenue separately.
- Counts only `live` revenue as `totalRevenue`, `paidRevenue`, `profitAndLoss.revenue`, and `monthlyRevenue`.
- Renders `Live revenue`, `Sandbox (test)`, `Unknown mode`, and a `Mode` column in the dashboard UI.

Regression evidence:
- `scripts/test-owner-role-and-dashboard.ts`: **9/9 PASS**, including “payment environment separates Sandbox, Live, and Unknown and never counts test revenue as Live”.
- `scripts/test-business-owner-dashboard.ts`: **109/109 PASS**.
- Historical QA report `reports/owner-dashboard-readonly-qa.md` is stale; `reports/owner-dashboard-payment-environment-fix.md` documents the applied fix.

---

## 5. Weekly payouts — business-rule blocker (**BLOCKED**)

Weekly Delivery Partner payouts are **not implemented**. This is not a code-quality failure; it is an owner decision blocker. `docs/DELIVERY_PAYOUTS_DESIGN.md` is explicitly design-only, and `scripts/test-delivery-payouts-design.ts` still verifies that no payout schema or provider integration exists.

What is already documented and implemented:
- Rider earnings are posted to `finance_ledger` only after D1 proves both the order and assignment are `delivered`.
- The assigned partner is derived from the assignment row, not from client input.
- Earnings amount formula is `round(order.total_inr × deliveryCommissionPct / 100)`.
- `deliveryCommissionPct` comes from the tenant publication’s `website_json`.
- Posting is append-only and idempotent with a deterministic `reference_id`.
- The portal/owner UI shows posted earnings, not provider-confirmed payouts.

What remains missing or ambiguous and requires an exact owner decision before any implementation:

1. **Launch scope** — confirm whether real weekly rider payouts are in the launch release at all.
2. **Weekly period definition** — week start day, timezone, cutoff, and whether inclusion uses delivered-at time, order-created time, ledger `entry_date`, or another timestamp. No delivered timestamp is currently used by earnings posting.
3. **Batch eligibility** — minimum payout amount, approved/KYC/beneficiary status requirement, rider active/approved requirement at payout time, dispute/return/cancellation hold period, and treatment of postings later reversed.
4. **Amount source** — whether the payable amount is the gross posted `rider_earnings` ledger total or a net amount after adjustments.
5. **Deductions and adjustments** — TDS/tax withholding, platform fee, penalties, cash-collection reconciliation, refunds/chargebacks, transfer fees, and negative-balance carry-forward. None are documented or approved.
6. **Schema/migration approval** — payout batch, transfer, reconciliation, and webhook-event storage are absent. A migration must be reviewed and approved; no seller settlement table may be reused for rider payouts.
7. **Provider capability and credentials** — Cashfree payout/Easy Split capability, split settlement addendum, verified beneficiary bank/IFSC, payout credentials, dedicated payout webhook secret, and explicit provider-call authorization.
8. **Status semantics and reconciliation** — define “eligible for calculation” versus “eligible for transfer” versus “paid”; provider confirmation must be the only source of paid status.

No payout amount, deduction, schedule, beneficiary rule, schema, provider call, or paid status was invented or added.

---

## 6. Exact files changed

### 6.1 Files touched by this sprint

| # | File | Change |
|---:|---|---|
| 1 | `functions/api/auth/_supabaseAdmin.ts` | Added all-source identity conflict checks, profile role verification, pending email/identity email matching, ambiguity/truncation fail-closed behavior, duplicate-race recheck, and update-id mismatch rejection. |
| 2 | `functions/api/auth/otp/verify.ts` | Added D1 preflight/postflight inspection, privileged/suspended/ambiguous row rejection, CAS update, safe error responses for new identity codes, and preserved OTP-on-failure behavior. |
| 3 | `functions/api/delivery/_riderEarnings.ts` | Added `hasPostedRiderEarnings()` to prove a `duplicate` result has a durable ledger row. |
| 4 | `functions/api/delivery/_assignmentAccess.ts` | Selected the pre-write proof/cod/location fields needed for exact secure-POD rollback. |
| 5 | `functions/api/delivery/orders/[id]/secure-pod.ts` | Handled `postRiderEarnings()` explicitly, failed closed on unposted earnings, rolled back delivered state, audited the failure, and accepted only durable duplicates as idempotent. |
| 6 | `scripts/test-p0-registration.ts` | Expanded from 18 to 29 offline provisioning/identity regressions. |
| 7 | `scripts/test-email-verification-reliability.ts` | Expanded from 19 to 25 end-to-end mocked OTP security regressions. |
| 8 | `scripts/test-delivery-security-fixes.ts` | Expanded from 9 to 12 secure-POD/earnings regressions. |
| 9 | `reports/complete-launch-readiness-report.md` | This report; updated disposition, blockers, exact files, and verification evidence. |

**Exact code/test diff:** `C:\Users\vijay\AppData\Local\Temp\opencode\launch_readiness_sprint2_local_fixes.diff` (1334 lines; excludes this untracked report).  
**Staging state:** no files staged; `git diff --cached --name-only` produced no output.

### 6.2 Prior local fixes preserved

These prior-sprint changes remain local/uncommitted and were not replaced or reverted:
- `functions/api/_auth.ts`
- `functions/api/auth/_supabaseAdmin.ts` (further hardened this sprint)
- `functions/api/auth/otp/verify.ts` (further hardened this sprint)
- `scripts/test-p0-registration.ts` (further expanded this sprint)
- `scripts/test-preview-targeted-fixes.ts`
- `scripts/test-template-pricing.ts`
- `src/components/TemplateMarketplace.tsx`
- `src/lib/templateVisuals.ts`

Unrelated QA reports and visual evidence were preserved.

---

## 7. Verification evidence

### 7.1 Targeted regressions

| Suite | Result |
|---|---|
| `scripts/test-p0-registration.ts` | **PASS 29/29** |
| `scripts/test-email-verification-reliability.ts` | **PASS 25/25** |
| `scripts/test-delivery-security-fixes.ts` | **PASS 12/12** |
| `scripts/test-owner-role-and-dashboard.ts` | **PASS 9/9** |
| `scripts/test-business-owner-dashboard.ts` | **PASS 109/109** |
| `scripts/test-delivery-payouts-design.ts` | **PASS 4/4** — confirms payouts remain design-only |

### 7.2 Full local regression sweep

All **68** `scripts/test-*` scripts were executed after the final code changes. **68 exited 0; 0 failed.**  
Full log: `C:\Users\vijay\AppData\Local\Temp\opencode\launch_readiness_sprint2_test_summary.txt`.

### 7.3 Static/build checks

| Check | Result |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** |
| `npm run build` | **PASS**; only pre-existing Vite config and >500 kB chunk warnings |
| `git -c core.safecrlf=false diff --check` | **PASS** — no whitespace errors |
| Local build asset | `index-BO42z9ac.js` |
| Known deployed client bundle | `index-FZm5UNZE.js` (does not include the local OTP/secure-POD fixes) |

---

## 8. Remaining blockers and deployment verification still required

| # | Item | Status | Exact requirement |
|---:|---|---|---|
| 1 | Deploy local OTP/secure-POD fixes | **BLOCKED** | Approve exact files in Section 6, then stage/commit/push/Preview deploy. Nothing was staged or deployed. |
| 2 | Deployed OTP protection | **BLOCKED** | Verify with a synthetic confirmed/privileged identity that signup returns the safe conflict and performs no password/metadata/D1 update. Do not use a real account. |
| 3 | Deployed secure-POD fail-closed behavior | **BLOCKED** | With approved Preview-only fixtures, force a synthetic earnings failure and verify non-success, rollback, unconsumed OTP, no false notifications/audits, then a successful repaired retry. |
| 4 | Owner Dashboard deployed UI | **BLOCKED / NOT TESTED** | Use an approved Owner session to verify Business Overview and Financial Management show Sandbox separately from Live and that sandbox revenue is not counted as live. |
| 5 | Weekly payouts | **BLOCKED** | Owner must decide all eight items in Section 5 before any schema/provider/calculation implementation. |
| 6 | Live signup, OTP delivery, login/recovery, role sessions | **BLOCKED** | Needs approved Preview-only test inbox/accounts and explicit OTP delivery authorization. |
| 7 | Customer/delivery authenticated workflows | **BLOCKED** | Needs approved isolated Customer, Owner, Super Admin, and rider sessions plus D1 write approval. |
| 8 | Signed Cashfree webhook replay | **BLOCKED** | Webhook secret is masked/unavailable; no secret was unmasked or used. |
| 9 | Live payment/refund/payout/split | **BLOCKED / NOT TESTED** | KYC/VCIP, merchant approval, Live eligibility, Easy Split, vendor KYC, payout capability, and explicit low-value live transaction authorization are pending. |
| 10 | Platform package checkout | **BLOCKED by design** | `refundPolicyApproved: false` in `src/lib/customerPricing.ts`; checkout gate in `src/lib/cashfreeClient.ts` must remain. |
| 11 | Custom domain/DNS/TLS | **BLOCKED** | No domain fixture; registrar/DNS actions were out of scope. |
| 12 | Real-device/Lighthouse/axe/load | **NOT TESTED** | Only static/historical evidence exists. |
| 13 | Production | **BLOCKED / NOT TESTED** | Production was explicitly out of scope and was not accessed or changed. |

---

## 9. Stop condition and handoff

This sprint stops after local verification. No staging, commit, push, deployment, migration, real database write, OTP delivery, account change, payment, refund, payout, DNS action, or Production access was performed.

The report verdict remains **NOT LAUNCH READY — STOP FOR APPROVAL** until the approved files are deployed and the blocked checks above are completed. Local source is ready for approval; deployed Preview is not yet updated with the OTP and secure-POD fixes.
