# VIJAY VISUALS — OWNER & SUPER ADMIN AUTHENTICATION RECOVERY (PREVIEW DIAGNOSTICS)

**Audit date:** 2026-11-28
**Deployment under test:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`
**Supabase project expected:** `vijay-visuals-preview` / `nflqxcrgwxoqvqbveisq`
**Mode:** Read-only Preview diagnostics. No OTP was sent. No password, OTP, token, API key or secret value was printed or captured. No database write, migration, fixture change, role change, account creation, payment, config change, commit, push or deployment occurred.

## Verdict summary

| # | Required result | Verdict | Exact root cause / stopping point |
|---:|---|---|---|
| 1 | Owner authentication | **BLOCKED** | Live sign-in requires the existing account password. No password was provided and password reset is forbidden. OTP is not a login path. |
| 2 | Owner Dashboard access | **BLOCKED** | No verified Owner session. Route/API gating verified statically, but live `/api/me` cannot resolve `platform_owner` without a session. |
| 3 | Super Admin authentication diagnosis | **PASS** (diagnosis) / live login **BLOCKED** | D1 mirror exists; unauthenticated profile lookup is blocked by Supabase RLS. Live login still needs the existing password/session. |
| 4 | Role separation | **PASS** (enforcement verified in code) / live test **BLOCKED** | Owner is singleton-only; Super Admin is Supabase-profile-derived; `requireOwner` and `requireAdmin` are distinct. |
| 5 | OTP delivery | **BLOCKED — not sent** | `/api/auth/otp/send` is hard-coded to `purpose='registration'` and `requestedRole='customer'`; verification provisions/updates a customer identity with `email_confirm:true` and `user_metadata.role='customer'`. It cannot authenticate the Owner and would alter existing identity metadata. |
| 6 | Enquiry 503 configuration diagnosis | **PASS** | `PLATFORM_ENQUIRY_TENANT_SLUG` is unset in Preview; expected value is the published official VIJAY VISUALS desk slug. |

**Overall: NOT LAUNCH READY.** No product code defect was proven by these diagnostics. The remaining failure is lack of verified sessions and the absence of a real OTP-login feature.

---

## Phase 1 — Login failure diagnosis

### 1.1 Preview frontend authentication configuration

- Preview `/api/auth/config` returned HTTP 200 with:
  - `configured: true`
  - Supabase host/project ref: `nflqxcrgwxoqvqbveisq.supabase.co` / `nflqxcrgwxoqvqbveisq` — matches the required Preview project.
  - Public browser anon key present (length only observed; value not printed).
  - `hasServerAdminCredential: true`, `serverAdminKeyFormat: secret_text`, `serverAdminProjectMatches: true`.
- Local `.env` contains only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; its URL points to the stale ref `nflqxcrgwxoqvqvbvejsa` (transposed characters). This does **not** affect the deployed Preview build: `functions/api/_previewSupabase.ts` explicitly detects `KNOWN_STALE_PREVIEW_REF` and falls back to the verified Preview URL/anon key. Runtime evidence above confirms the deployed build resolved the correct project.
- Browser Sign In modal was opened on Preview and showed **"Welcome Back"** with **Email Address**, **Password**, **Forgot password?**, and **SIGN IN**. No OTP-login control exists in the sign-in UI.

### 1.2 Authentication API endpoints and responses

| Endpoint | Method used | Result | Meaning |
|---|---|---|---|
| `/api/me` | GET, unauthenticated | `401 {"error":"Authentication required. Provide a valid Supabase Bearer token."}` | Expected fail-closed behavior. No session exists in this diagnostic browser. |
| `/api/auth/config` | GET | `200` | Correct Preview project resolved; no secret value exposed. |
| `/api/auth/otp/send` | GET (probe only, no POST) | `404 API route not found` | No anonymous GET handler; POST is the registration-only path inspected in source. |
| `/api/health` | GET | `200` | `hasSupabaseAuth`, `hasResend`, `hasGmailOAuth` configuration indicators present; no values exposed. |

Browser console showed no authentication error while opening the login modal. Server log streaming was intentionally not used because request logs can contain Authorization headers/tokens.

### 1.3 Existing identities

Read-only Preview D1 results:

| Identity | Preview D1 evidence | Supabase Auth confirmability |
|---|---|---|
| Platform Owner | `platform_owner` has exactly 1 row: `singleton_id=1`, `user_id=e97381a6-a2e2-45ef-9e55-0ac56f9d35f9`, email `vk66278@gmail.com`, status `active`. Matching `vv_users` row exists with the same id and `role='customer'` mirror (Owner is deliberately not stored in `vv_users`). | Could not be independently confirmed from an unauthenticated browser: `GET /rest/v1/profiles?id=eq.<uuid>` returned `401/42501 permission denied for table profiles`; `GET /auth/v1/user` returned `401 no_authorization`. The server admin probe confirms the admin credential matches this project, but does not expose per-user existence. No duplicate account was created. |
| Super Admin | `vv_users` row `id=552fe6da-1688-4e8e-aa07-13d9a6857966`, `auth_subject=ebc3f6e2-7b60-4834-b1f6-f75f7f1d4145`, email `kalyanibanavath6@gmail.com`, full name `Kalyani Banavath`, `role='admin'`, status `active`. | Same RLS/token limitation as Owner. D1 mirror indicates prior Supabase provisioning; live profile role cannot be read without a verified session. No change was made. |

The QA-only fixture identities from the earlier phase remain inert and unchanged. No Owner duplicate exists (`platform_owner` count = 1).

### 1.4 Actual login method required

- Sign-in: `AuthModal.tsx` calls `client.auth.signInWithPassword({ email, password })`.
- Registration: `AuthModal.tsx` calls `/api/auth/otp/send` with `purpose:'registration'`, then `/api/auth/otp/verify`, then also signs in with the password supplied during registration.
- OTP purpose is server-hardcoded: `send.ts` sets `purpose='registration'` and `requestedRole='customer'`; client input cannot select another namespace or role.
- Password recovery uses `/api/auth/password/reset-request`, which is explicitly out of scope and was not invoked.

**Root cause of both login failures:** the application expects the existing account password; no password was supplied to this diagnostic, and password reset/recovery is forbidden. OTP cannot recover either login.

### 1.5 Owner singleton lookup and role mapping

- `functions/api/_auth.ts` reads `platform_owner WHERE singleton_id=1` and calls `isAuthorizedPlatformOwnerRow(row, supaUser.id, normalizedEmail)`.
- Authorization requires all of: `singleton_id=1`, `status='active'`, `row.user_id === Supabase auth subject`, and matching owner email constant.
- Preview data satisfies the row preconditions for `vk66278@gmail.com`; however the Supabase session was never available, so `supaUser.id` could not be verified live.
- If a valid session exists for `e97381a6-a2e2-45ef-9e55-0ac56f9d35f9`, `/api/me` should return `role:'platform_owner'` and `isPlatformOwner:true`. This remains unverified live.

### 1.6 Super Admin mapping and authorization

- Server mapping: Supabase profile role `admin` or `super_admin` → platform role `super_admin`; D1 mirror `vv_users.role='admin'`.
- `requireAdmin()` checks `auth.user.isSuperAdmin`; `requireOwner()` is a separate guard that Super Admin does **not** pass (`isSuperAdmin` is computed as `!isOwner && finalPlatformRole==='super_admin'`).
- `functions/api/me.ts` emits `isPlatformOwner` only from the server-verified Owner flag and maps raw `platform_owner` profile strings down to `customer`, preventing client-side privilege escalation.

### 1.7 Session, storage, redirects and dashboard access

- Supabase browser client is created with `createClient(url, anonKey)` using default localStorage session persistence; no custom cookie configuration was found.
- `src/lib/api.ts` reads the Supabase access token and sends it as `Authorization: Bearer <token>`; it does not rely on cookies for API authorization.
- `/dashboards/platform-owner` maps to the `owner-dashboard` view in `App.tsx`.
- `BusinessOwnerDashboard.tsx` gates access with `canAccessBusinessOwnerDashboard(isPlatformOwner)`, which requires the `/api/me` server flag. Backend `/api/platform-owner/dashboard` uses `requireOwner`.
- Without a session, the dashboard cannot open; no redirect bypass exists.

---

## Phase 2 — One authorized Owner OTP attempt

**Result: BLOCKED. No OTP was sent. No resend was attempted.**

Pre-send gates evaluated:

| Gate | Result |
|---|---|
| Flow targets Preview, not Production | **PASS** — checks were performed against the stable Preview URL and Preview config/ref. |
| Provider configured | **PASS (configuration only)** — health/config indicate Resend and Gmail OAuth are configured; no send was made, so recipient acceptance was not tested. |
| Operation will not create duplicate identity or alter roles | **FAIL** — see below. |
| OTP is the actual login method | **FAIL** — OTP is registration-only. |

Exact reason for blocking:

1. `POST /api/auth/otp/send` is hard-coded to `purpose='registration'` and `requestedRole='customer'`. It writes a registration OTP ledger row and invalidates prior unconsumed OTPs for that email.
2. `POST /api/auth/otp/verify` calls `provisionVerifiedCustomer()` with `email_confirm:true`, a caller-supplied password, and `user_metadata.role='customer'`. For an existing email it performs an idempotent **update** of that Supabase identity (password, confirmation state, metadata), then syncs D1 without elevating roles.
3. Therefore an "Owner OTP" would not create or verify an Owner session; it would re-run customer registration against the Owner's mailbox and could overwrite existing identity metadata/password state. It would not duplicate the `platform_owner` singleton, but it would violate the explicit "no account creation / no role or identity alteration" condition and cannot recover the login.

No OTP code, hash, salt, token, password or secret was displayed or logged. The Owner was not asked to enter any code because none was dispatched.

---

## Phase 3 — Owner login verification

**BLOCKED.** Requires the Owner to sign in directly in the Preview UI using the existing password, then authorize a read-only `/api/me` check. The Owner must not share the password with the agent. Until that session exists, these checks cannot be executed:

- `/api/me` → `role:'platform_owner'`, `isPlatformOwner:true`
- `/dashboards/platform-owner` opens
- `/api/platform-owner/dashboard` and `/api/platform-owner/template-pricing` authorize
- Super Admin APIs do not grant Owner privileges
- No duplicate Owner row is created (current count remains 1; must be rechecked after session)

No Owner interaction was requested because the authorized OTP path is invalid and no password-reset email was permitted.

---

## Phase 4 — Super Admin diagnosis

**Diagnosis PASS; live verification BLOCKED.**

- Existing Preview D1 identity is present and active with role `admin` and a Supabase auth subject (`ebc3f6e2-7b60-4834-b1f6-f75f7f1d4145`).
- Unauthenticated Supabase profile/Auth lookup is blocked by RLS and Bearer-token requirements, so the live `profiles.role` cannot be read from this context.
- No OTP, reset email, password change, profile change, role change or duplicate account was performed.
- A verified existing Super Admin session is **required** for the next test. The safest next step is for the Super Admin to sign in directly in Preview and then allow a read-only `/api/me` + `/api/admin/overview` check.

---

## Phase 5 — Enquiry `503 PLATFORM_DESK_NOT_CONFIGURED`

**Diagnosis PASS; configuration change not made.**

- Source: `functions/api/public/platform/project-inquiry.ts` resolves the desk only from `env.PLATFORM_ENQUIRY_TENANT_SLUG`. If unset or not a published publication, it fails closed with `PLATFORM_DESK_NOT_CONFIGURED` / HTTP 503.
- Expected value/source: the slug or identifier of the **published official VIJAY VISUALS platform enquiry desk publication** (`.env.example:79-81`). It must resolve through `findPublicationByIdentifier()` and have `status='published'`. It must never be pointed at a customer storefront.
- Preview currently has no approved value set. The only previously observed published Preview slug was `vv-checkout-proof-mx0h8235` (`Preview Checkout Proof`), which is a checkout-proof fixture, not an approved official enquiry desk; it was not used.
- No external notification was sent; `whatsappOptIn` was not used.

**Next action:** owner must approve the exact official desk slug, then an authorized operator may set Preview `PLATFORM_ENQUIRY_TENANT_SLUG` and rerun the public form test. No change was made here.

---

## Scope confirmation

- Preview only; no Production modification. A name-only Pages secret listing was observed in earlier diagnostics; no secret values were read, printed or used, and no production resource was changed.
- No database writes, migrations, fixture modifications, role changes, account creation or password resets.
- No OTP was sent; no OTP/code/token/secret was printed.
- No Cashfree order, payment, refund, webhook, checkout, pricing, template, policy, domain or hosting change.
- No commit, push or deployment.
- No authentication or security check was bypassed.

**Stopping after diagnostics. NOT LAUNCH READY.**
