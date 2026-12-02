# VIJAY VISUALS — APPROVED PREVIEW TEST ENVIRONMENT QA

**Audit date:** 2026-11-28
**Commit under test:** `0e25857067f8b1a70a11741d1f179c08a2675611`
**Stable Preview:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`
**Preview D1:** `vijay-visuals-preview` (`04ebaf6a-ff38-445c-889d-1fb391548a41`)
**Mode:** Owner-approved Preview-only fixture creation and read-only/browser QA. No Production access, commit, push, deployment, migration, payment, order, template activation, price change, policy approval, domain/DNS/hosting purchase, external communication or OTP delivery occurred.

## Overall verdict

**NOT LAUNCH READY.** All permitted fixtures were created and the stale test assertion was fixed, but OTP delivery and authenticated role workflows remain BLOCKED because no owner-confirmed test destination or verified Supabase sessions exist. The public requirement form also fails closed because Preview lacks `PLATFORM_ENQUIRY_TENANT_SLUG`; no configuration change was made.

| Result | Count |
| --- | ---: |
| PASS | 3 |
| FAIL | 0 product failures |
| BLOCKED | 10 |

## 1. Test identities prepared

These are **inert D1 fixture identities**, not verified Supabase login accounts. No Supabase user was created, no OTP was sent, and no authentication control was bypassed.

| Identity | D1 ID | Effective fixture role | Authentication status |
| --- | --- | --- | --- |
| QA-ONLY Preview Customer | `qa-only-customer-20261128` | `customer` | BLOCKED — no verified Supabase identity/session |
| QA-ONLY Preview Rider | `qa-only-rider-20261128` | `customer` + active `delivery_partner` tenant membership (`tenant_memberships.id=2`) | BLOCKED — no verified Supabase identity/session |
| QA-ONLY Preview Super Admin | `qa-only-superadmin-20261128` | D1 mirror `admin`; no Supabase `profiles.role` grant | BLOCKED — inert, no actual Super Admin authority |
| Platform Owner | No new account created | Authoritative singleton unchanged (`platform_owner.singleton_id=1`, status `active`) | BLOCKED — no approved Owner session |

No duplicate Owner was created. No customer was granted Owner or Super Admin privileges. The authoritative Owner and existing Super Admin identities were not modified.

## 2. Preview records created

All records use clearly identifiable `QA-ONLY` values and are linked to the isolated QA website tenant. No historical record was deleted or rewritten. No active entitlement was created and the QA tenant remains unpublished.

| Record | Table | Identifier / value | Status |
| --- | --- | --- | --- |
| Test website tenant | `customer_website_publications` | `website_id=qa-only-site-20261128`, slug `qa-only-preview-20261128` | `unpublished` |
| Delivery rider membership | `tenant_memberships` | `id=2`, role `delivery_partner`, user `qa-only-rider-20261128` | `active` with owner-approval/availability markers |
| Sample enquiry | `crm_contacts_leads` | `id=1`, fingerprint `qa-only-enquiry-20261128` | `source=project_inquiry`, `stage=new` |
| Owner review fixture | `website_change_requests` | `id=1`, `request_number=QACR-QA-20261128-001` | `submitted` |
| Test order | `store_orders` | `id=19`, `order_number=QA-ONLY-ORDER-20261128` | `payment_status=pending`, `order_status=placed` |
| Delivery assignment | `delivery_assignments` | `id=1`, `order_id=19`, rider `qa-only-rider-20261128` | `assigned` |
| Domain/hosting fixture | `tenant_domains` | `id=1`, `qa-only-preview-20261128.invalid` | `pending_dns`, DNS `pending`, SSL `pending` |
| Active entitlements | `tenant_lifetime_entitlements` | none for `qa-only-site-20261128` | `0` active — publication gate remains closed |

Public resolver check for the QA domain returned HTTP 200 with `matched:false`, `reason:inactive_or_unverified`, `domainStatus:pending_dns`, `websiteStatus:unpublished`. The QA slug correctly did not render a tenant storefront.

## 3. OTP status

**BLOCKED.** Preview health reports `hasGmailOAuth:true` and `hasResend:true`, so providers are configured. However, the owner message does not name an exact recipient, and repository evidence contains no owner-approved QA destination. Historical scratch references are user-designated, not owner-approved, and include a prior provider rejection. Therefore:

- No OTP was requested or sent.
- No code, token, password, API key or secret was captured.
- No auth bypass or forced-verification path was used.

**Exact approval required:** provide one owner-controlled, provider-accepted destination email address for Preview OTP delivery (and confirm the provider-authorized recipient if Gmail OAuth test mode is used), plus explicit permission to send one OTP to that address.

## 4. Stale assertion fix

File: `scripts/test-customer-delivery-order-workflow.ts`

The old assertion expected a four-route SPA shell set and rejected `/marketplace`. It was replaced with an exact assertion matching the current intended set in `functions/_middleware.ts`: `/demo`, `/demo-builder`, `/dashboards`, `/builder`, `/marketplace`, `/ai`, `/admin`, `/payments/cashfree/return`, `/privacy`, `/terms`, `/refund`, `/shipping`, `/cancellation`. No functional test was removed and no security assertion was weakened.

Results:

- `scripts/test-customer-delivery-order-workflow.ts` — **12/12 PASS**
- `npm run lint` (`tsc --noEmit`) — **PASS**
- `git diff --check` — **PASS** (only unrelated CRLF warnings)

## 5. Workflow results

| # | Workflow | Result | Evidence / stopping point |
|---:|---|---|---|
| 1 | Customer registration and OTP | **BLOCKED** | UI verified; no owner-approved OTP destination. No send attempted. |
| 2 | Customer login and logout | **BLOCKED** | No verified test credentials/session. Login/logout not attempted. |
| 3 | Customer Dashboard and tenant isolation | **BLOCKED** | D1 customer fixture exists but no Supabase session. Unauthenticated APIs remain 401. |
| 4 | Owner Dashboard and permissions | **BLOCKED** | Singleton Owner unchanged; no Owner session. Owner APIs remain 401. |
| 5 | Super Admin role separation | **BLOCKED** | QA super-admin D1 mirror is inert without Supabase profile/session. Local role suite remains PASS 47/47. |
| 6 | Valid enquiry submission | **BLOCKED** | Live form returned HTTP 503 `PLATFORM_DESK_NOT_CONFIGURED`; no env change made. Direct `QA-ONLY` lead fixture created instead (`crm_contacts_leads.id=1`). |
| 7 | Enquiry visibility in Owner Dashboard | **BLOCKED** | Fixture exists, but no Owner session to view it. |
| 8 | Owner review and status updates | **BLOCKED** | `website_change_requests.id=1` created; no authenticated Owner action performed. |
| 9 | Website creation and delivery workflow | **BLOCKED** | Tenant/order/assignment fixtures created; no authenticated creation or status transition executed. Local delivery suite 12/12 PASS. |
| 10 | Domain/hosting status visibility | **BLOCKED** | Fixture created and public resolver correctly reports inactive/unverified; customer dashboard visibility requires a session. |
| 11 | Durable entitlement publication gate | **PASS** | QA tenant has 0 active entitlements and remains unpublished. Source/local entitlement suite 9/9 PASS. Live publish not executed. |
| 12 | White-label storefront | **PASS** for public/sample surfaces; QA publication BLOCKED | Previously verified four public/sample storefronts with 0 `VIJAY VISUALS` and 0 broken images. QA tenant correctly unpublished. |
| 13 | Mobile and desktop responsiveness | **PASS** | Same deployed asset verified across 36 templates × 5 widths = 180/180 PASS (`reports/template-visual-qa-results.json`). |

## 6. Remaining launch blockers and exact next approvals

1. Approve one exact owner-controlled OTP destination and one controlled OTP send; then register/verify the Customer account through the real OTP flow.
2. Approve setting Preview `PLATFORM_ENQUIRY_TENANT_SLUG` to the official published desk if the public form must be verified live; no configuration change was made here.
3. Provide verified Supabase sessions for Customer, Owner, Super Admin and delivery rider. The Owner must come from the existing singleton, not a duplicate account.
4. Authorize authenticated Preview status transitions for enquiry review, website delivery and domain visibility.
5. Separately authorize a Sandbox payment if the entitlement-after-payment path must be verified live.
6. Do not unblock checkout or approve legal policies without explicit Owner and legal approval.

## 7. Scope confirmation

- No Production access or change; no Production deployment was created.
- No migration applied; only direct Preview D1 fixture INSERTs were executed.
- No Cashfree credential, webhook, payment setting, payment, order or checkout was created or changed.
- No real website was published; no template activated; no price changed.
- No DNS, domain or hosting purchase; no external email/WhatsApp/customer communication.
- No commit, push or deployment. The only source edit is the local stale-test assertion fix.

**Stopping after Preview setup and QA. NOT LAUNCH READY.**

## 8. Exact Preview-only authorization entries — PROPOSED / OWNER CONFIRMATION REQUIRED

- These entries prepare the Owner's part only. Each is `PROPOSED — OWNER CONFIRMATION REQUIRED`; none is `APPROVED` or `SIGNED`.
- Complete every bracketed field in the restricted change system outside this repository. Blank fields stay blank; no email, identity, slug, date, approval or credential is invented here.
- No entry below authorizes Production, DNS, secrets, migrations, Cashfree Live, pricing, policy or checkout activation unless its own separate record is genuinely signed.

### P-OTP-01 — one Preview OTP send

- **Permission needed:** one controlled OTP send to one owner-approved destination.
- **Required fields:** `REQUEST_ID`; `APPROVER_NAME`; `AUTHORITY`; `DECISION` (`APPROVED`/`REJECTED`/`DEFERRED`); `SIGNATURE`; `DATE_TIME_WITH_TZ`; `OTP_DESTINATION_EMAIL`; `GMAIL_OAUTH_TEST_RECIPIENT_CONFIRMATION` (only if Gmail OAuth test mode is used); `OTP_PROVIDER`; `SCOPE` = Preview registration/login test; `SEND_COUNT` = `1`; `EVIDENCE_LOCATION`; `STOP_CONDITIONS`.
- **Never include:** OTP value, token, password, API key or secret.
- **Stop conditions:** wrong destination, provider rejection, more than one send, or any Production target.

### P-ID-01 — verified Preview identities and sessions

- **Permission needed:** verified Supabase sessions for Customer, Owner, Super Admin and delivery rider.
- **Required fields:** `REQUEST_ID`; `APPROVER_NAME`; `AUTHORITY`; `DECISION`; `SIGNATURE`; `DATE_TIME_WITH_TZ`; `SUPABASE_ADMIN_NAME`; `SUPABASE_PROJECT_REF_AND_ENVIRONMENT`; `CUSTOMER_IDENTITY_ID`; `OWNER_SESSION_SOURCE` = existing singleton `platform_owner.singleton_id=1` only; `SUPERADMIN_IDENTITY_ID` plus real role-grant evidence; `RIDER_IDENTITY_ID`; `SESSION_SCOPE` = Preview only; `EVIDENCE_LOCATION`; `STOP_CONDITIONS`.
- **Never include:** password, OTP value, token or secret. No duplicate Owner account; no inert D1 mirror treated as a real role.

### P-TNT-01 — two-tenant isolation fixtures and cleanup

- **Permission needed:** two synthetic Preview tenants, cross-tenant matrix, PII review and erasure/cleanup.
- **Required fields:** `REQUEST_ID`; `APPROVER_NAME`; `AUTHORITY`; `DECISION`; `SIGNATURE`; `DATE_TIME_WITH_TZ`; `TENANT_A_ID`; `TENANT_B_ID`; `OBSERVER_NAME`; `PII_HANDLING_PLAN`; `ERASURE_OWNER`; `CLEANUP_APPROVER`; `CLEANUP_DATE`; `SCOPE` = Preview only; `EVIDENCE_LOCATION`; `STOP_CONDITIONS`.
- **Never include:** real customer PII or secret values.

### P-CFG-01 — public enquiry configuration

- **Permission needed:** exact Preview value for `PLATFORM_ENQUIRY_TENANT_SLUG`.
- **Required fields:** `REQUEST_ID`; `APPROVER_NAME`; `AUTHORITY`; `DECISION`; `SIGNATURE`; `DATE_TIME_WITH_TZ`; `PLATFORM_ENQUIRY_TENANT_SLUG`; `ENVIRONMENT` = Preview only; `CHANGE_WINDOW`; `TIME_ZONE`; `OPERATOR_NAME`; `EVIDENCE_LOCATION`; `STOP_CONDITIONS`.
- **Never include:** Production configuration, DNS, secret or invented slug.

### P-ACT-01 — SKU/pricing activation

- **Permission needed:** signed A-09 exact SKU/pricing activation plus separate Preview D1 write authorization.
- **Required fields:** `REQUEST_ID`; `APPROVER_NAME`; `AUTHORITY`; `DECISION`; `SIGNATURE`; `DATE_TIME_WITH_TZ`; `SKU_SCHEDULE_VERSION`; `OPERATOR_NAME`; `OBSERVER_NAME`; `SCOPE` = Preview D1 only; `EVIDENCE_LOCATION`; `STOP_CONDITIONS`.
- **Fixed, not changeable here:** `36` SKUs, total `₹73,964`, `11` GST plans at `18%`. No price change and no Production write.

### P-ACT-02 — policy and checkout activation

- **Permission needed:** signed A-10 final refund/cancellation/contact text, legal review, and separate A-11 checkout enablement.
- **Required fields:** `REQUEST_ID`; `APPROVER_NAME`; `AUTHORITY`; `DECISION`; `SIGNATURE`; `DATE_TIME_WITH_TZ`; `FINAL_POLICY_TEXT_VERSION`; `LEGAL_REVIEWER_NAME`; `DEPENDENCY_EVIDENCE_IDS` (A-08/A-09/A-10); `CHECKOUT_ENABLEMENT_DECISION`; `OPERATOR_NAME`; `EVIDENCE_LOCATION`; `STOP_CONDITIONS`.
- **Current safe default:** `refundPolicyApproved=false`; checkout remains fail-closed.

### P-PAY-01 — one Sandbox payment

- **Permission needed:** separate authorization for one Cashfree Sandbox payment to verify entitlement-after-payment.
- **Required fields:** `REQUEST_ID`; `APPROVER_NAME`; `AUTHORITY`; `DECISION`; `SIGNATURE`; `DATE_TIME_WITH_TZ`; `PAYMENT_AMOUNT`; `ORDER_REFERENCE`; `PROVIDER` = Cashfree Sandbox only; `OPERATOR_NAME`; `OBSERVER_NAME`; `EVIDENCE_LOCATION`; `STOP_CONDITIONS`.
- **Never include:** card data, secret, Live transaction, refund or payout.

Production-wide approvals remain separately open in `reports/PRODUCTION-LAUNCH-APPROVAL-REQUEST.md` §6 and are not duplicated here.

## 9. Authorization determination — P-OTP-01 through P-PAY-01

- **Basis:** only existing text in §§1–8 of this report and `reports/PRODUCTION-LAUNCH-APPROVAL-REQUEST.md` §6. No audit or test was repeated.
- **Rule:** `PROPOSED — OWNER CONFIRMATION REQUIRED` is not permission to execute. Execution requires a genuinely signed record in the restricted change system with every required field completed.
- **Result:** `0/7` entries have valid execution authorization. `0/7` entries were executed.

| Entry | Existing authorization | Verdict | Exact missing permission / evidence |
|---|---|---|---|
| P-OTP-01 | None. §7 records no OTP delivery; §8 is a blank PROPOSED template. | **BLOCKED** | Signed decision with owner-supplied `OTP_DESTINATION_EMAIL`, Gmail OAuth recipient confirmation if that mode is used, `OTP_PROVIDER`, `SEND_COUNT=1`, decision/signature/date-time with time zone, evidence location and stop conditions. |
| P-ID-01 | None. §1 identities are inert D1 fixtures; no verified Supabase sessions exist. | **BLOCKED** | Signed decision with `SUPABASE_ADMIN_NAME`, project ref/environment, Customer/Owner/Super Admin/rider identity IDs, real Super Admin role-grant evidence, Owner source limited to singleton `platform_owner.singleton_id=1`, Preview-only session scope, signature/date-time and evidence location. |
| P-TNT-01 | None. The prior authorization covered one isolated QA tenant fixture set only; the two-tenant pair is A-15 and is PROPOSED. | **BLOCKED** | Signed A-15/P-TNT-01 record with `TENANT_A_ID`, `TENANT_B_ID`, `OBSERVER_NAME`, `PII_HANDLING_PLAN`, `ERASURE_OWNER`, `CLEANUP_APPROVER`, `CLEANUP_DATE`, Preview-only scope, signature/date-time and evidence location. |
| P-CFG-01 | None. §6 asks for approval; no value was supplied and no config change was made. | **BLOCKED** | Signed decision with exact approved `PLATFORM_ENQUIRY_TENANT_SLUG`, Preview-only environment, `CHANGE_WINDOW`, `TIME_ZONE`, `OPERATOR_NAME`, signature/date-time and evidence location. No guessed slug. |
| P-ACT-01 | None. §7 states no price changed; A-09 default remains no activation and no D1 write. | **BLOCKED** | Signed A-09 plus separate Preview D1 write record with `SKU_SCHEDULE_VERSION`, `OPERATOR_NAME`, `OBSERVER_NAME`, Preview-D1-only scope, signature/date-time and evidence location. Prices fixed: `36` SKUs, `₹73,964`, `11` GST plans at `18%`. |
| P-ACT-02 | None. §6 says not to unblock checkout; A-10/A-11 remain PROPOSED; `refundPolicyApproved=false`. | **BLOCKED** | Signed A-10 final text, legal review, A-08/A-09/A-10 dependency evidence IDs, separate A-11 `CHECKOUT_ENABLEMENT_DECISION`, `OPERATOR_NAME`, signature/date-time and evidence location. No activation is granted here. |
| P-PAY-01 | None. §7 records no payment; §8 is a blank PROPOSED template. | **BLOCKED** | Signed Sandbox-only decision with `PAYMENT_AMOUNT`, `ORDER_REFERENCE`, `PROVIDER=Cashfree Sandbox only`, `OPERATOR_NAME`, `OBSERVER_NAME`, signature/date-time and evidence location. No card data, Live transaction, refund or payout. |

- **Safe local completion:** none remains. This §9 is documentation only; no code, config, OTP, identity, fixture, slug, price, policy, payment, Production or deployment action was performed.
