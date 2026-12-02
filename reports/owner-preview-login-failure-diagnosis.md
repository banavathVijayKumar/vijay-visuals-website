# VIJAY VISUALS — OWNER PREVIEW LOGIN FAILURE DIAGNOSIS

**Date:** 2026-11-28
**Preview URL:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`
**Owner email:** `vk66278@gmail.com`
**Expected role:** `platform_owner`
**Mode:** Read-only diagnosis. No password was requested, displayed, reset or changed. No OTP/recovery email was sent. No user, role, profile or database record was modified. No Production access. No deploy, commit or push.

## Bottom line

**The failure is at Supabase sign-in credentials, not at Preview configuration, D1 Owner mapping, dashboard authorization, or cookie/session handling.** The Owner singleton is internally consistent and active. The UI masks the real Supabase error, and no retained browser capture contained the failed `/auth/v1/token` request, so the literal Supabase error code could not be read under the strict no-password/no-token rules.

**Most-supported exact cause:** the password being entered is not the password attached to the Owner's Supabase Auth user in the **Preview** project (`nflqxcrgwxoqvqbveisq`). Supabase credentials are project-scoped; a Production password does not work in Preview.

**Exact Supabase-side confirmation is BLOCKED** because an unauthenticated browser cannot read `public.profiles` (RLS returns `42501 permission denied`) and GoTrue `/auth/v1/user` requires a Bearer token. No safe unauthenticated endpoint exposes the specific user's existence or confirmation state.

---

## 1. Correct Preview Supabase project

**PASS.**

- Preview `/api/auth/config` returned HTTP 200 with `configured:true`.
- Supabase host/ref resolved: `nflqxcrgwxoqvqbveisq.supabase.co` / `nflqxcrgwxoqvqbveisq` — exactly the required Preview project.
- Public browser anon key present; value not printed.
- `hasServerAdminCredential:true`, `serverAdminKeyFormat:secret_text`, `serverAdminProjectMatches:true`.
- The deployed build uses `functions/api/_previewSupabase.ts`, which explicitly detects the stale local ref `nflqxcrgwxoqvqvbvejsa` and falls back to the verified Preview ref. The stale local `.env` value is therefore not the live failure.
- `wrangler.toml` shows Preview D1 `vijay-visuals-preview` and a separate Production D1 binding; no Production resource was queried or changed.

## 2. Owner Supabase Auth ID vs D1 singleton

**D1 internal consistency: PASS. Supabase-side match: BLOCKED/unverified.**

Read-only Preview D1 results:

| Record | Value |
|---|---|
| `platform_owner.singleton_id` | `1` |
| `platform_owner.user_id` | `e97381a6-a2e2-45ef-9e55-0ac56f9d35f9` |
| `platform_owner.email` | `vk66278@gmail.com` |
| `platform_owner.status` | `active` |
| `platform_owner` row count | `1` — no duplicate Owner |
| `vv_users.id` | `e97381a6-a2e2-45ef-9e55-0ac56f9d35f9` |
| `vv_users.auth_subject` | `e97381a6-a2e2-45ef-9e55-0ac56f9d35f9` |
| `vv_users.email` | `vk66278@gmail.com` |
| `vv_users.role` | `customer` — expected mirror; Owner is not stored in `vv_users` |
| `vv_users.status` | `active` |

`functions/api/_ownerRole.ts` requires all of: `singleton_id=1`, `status='active'`, `row.user_id === Supabase auth subject`, and both row/email equal `vk66278@gmail.com`. The D1 side satisfies every precondition. Whether the Supabase session presents that exact UUID remains unverified because no valid session/token exists in this diagnostic context.

## 3. Preview Auth user existence and active state

**Supabase-side existence/active state: BLOCKED/unverified. D1 status: active.**

- `GET /rest/v1/profiles?id=eq.<owner-uuid>` with the public anon key returned `401/42501 permission denied for table profiles`.
- `GET /auth/v1/user` without a Bearer token returned `401 no_authorization`.
- The server admin probe confirms the admin credential matches this project, but it returns only boolean capability data and no per-user existence.
- Read-only `auth_email_otps` inspection showed six historical **consumed** `registration` OTP rows for `vk66278@gmail.com` (latest `2026-11-27 20:10:01`, `attempts=0`). This indicates prior registration/provisioning activity in Preview, but it is not proof of the current Auth user's password or confirmation state. No OTP was sent now and no code/hash/salt was displayed.

No account was created, changed, suspended, activated or deleted.

## 4. Authentication response status and safe error codes

**No live failed-login response was available in retained browser captures.** The in-app browser tabs inspected contained no `/auth/v1/token?grant_type=password` request from the reported failure, so no response status or safe Supabase error code could be read.

Code-level diagnosis:

- `src/components/auth/AuthModal.tsx` calls `client.auth.signInWithPassword({ email, password })` for sign-in.
- Any thrown error is caught by the outer handler and replaced with the exact message reported by the Owner: **"Authentication failed. Please check your details or try again."** Raw Supabase error text is intentionally not shown.
- A missing client/config would instead be expected from `initSupabaseClient()` returning null, but `/api/auth/config` is healthy and returns the correct project.
- Therefore the failure occurs at or after `signInWithPassword`; config resolution is ruled out.
- Typical Supabase sign-in failures hidden by this message are `400 invalid login credentials`, `400 email not confirmed`, or `429 rate limited`. The exact one cannot be selected without either the real browser response or authorized read-only admin introspection. Neither was available under the strict rules.

## 5. Password difference between Production and Preview

**YES — credentials are environment-scoped.**

- Preview uses Supabase project `nflqxcrgwxoqvqbveisq`; Production uses a separate environment/configuration. `wrangler.toml` also shows separate D1 databases.
- Supabase Auth users and their passwords are stored per project. A password set in Production does **not** automatically work in Preview, and vice versa.
- The Owner may have set/used a Production password, or a different password during a prior Preview registration. This is the most likely explanation for the generic rejection.
- No Production endpoint, secret, project or database was accessed to test this.

## 6. Credentials vs account status vs configuration vs session/cookie

| Candidate | Verdict | Evidence |
|---|---|---|
| Credentials | **Most likely** | Correct config; D1 Owner active/consistent; sign-in is password-based; generic error masks Supabase rejection. |
| Account status | **Unverified on Supabase side** | D1 says `active`; Supabase `email_confirmed_at`/ban state cannot be read anonymously. |
| Configuration | **Ruled out** | `/api/auth/config` 200, correct Preview ref, admin probe matches project. |
| Session/cookie handling | **Not indicated** | Supabase client uses browser-local session storage; `apiFetch` sends `Authorization: Bearer <token>`. No custom cookie dependency was found. The failure happens before dashboard access. |

## 7. Dashboard authorization code verification

**PASS — static verification only; no bypass used.**

- `src/App.tsx` maps `/dashboards/platform-owner` to the `owner-dashboard` view.
- `BusinessOwnerDashboard.tsx` gates access through `canAccessBusinessOwnerDashboard(isPlatformOwner)`.
- `src/lib/dashboardAccess.ts` returns true only when the server-provided `isPlatformOwner` flag is exactly `true`.
- `src/hooks/useAuth.tsx` sets that flag only from `/api/me`.
- `functions/api/me.ts` emits `isPlatformOwner` only from `auth.user.isOwner`; raw `platform_owner` profile strings are downgraded to `customer`, preventing client-side escalation.
- `functions/api/_auth.ts` grants Owner only via the D1 singleton check.
- `functions/api/platform-owner/dashboard.ts` and `template-pricing.ts` use `requireOwner`; Super Admin/admin endpoints use `requireAdmin`. The guards are separate.
- Live dashboard verification remains **BLOCKED** without a valid Owner session. No route was opened by bypassing authentication.

---

## Exact root cause statement

- **Confirmed:** The Preview frontend is pointed at the correct Supabase project, the D1 Owner singleton is active and internally consistent, and authorization code is correct. The reported error is produced by the sign-in handler, not by dashboard code or Preview configuration.
- **Best-supported root cause:** the password presented to Preview Supabase does not match the Preview-project Owner Auth user — most likely because a Production or otherwise different password was used. Supabase rejects it and the UI masks the underlying error.
- **Not confirmable under the strict rules:** the literal Supabase error code and the Supabase-side UUID confirmation state. This requires either a real sign-in attempt observed at the network layer (without reading its body/token) or authorized read-only service-role introspection. Neither was performed.

## Safest recovery procedure

1. **Owner signs in directly in the Preview UI** at the given URL using the password that belongs to the **Preview Supabase project** (`nflqxcrgwxoqvqbveisq`), not a Production password. The password must not be shared with the agent.
2. After that session exists, authorize a **read-only** verification:
   - `GET /api/me` must return `role:'platform_owner'` and `isPlatformOwner:true`.
   - `/dashboards/platform-owner` must open.
   - `/api/platform-owner/dashboard` must authorize.
   - `/api/admin/overview` must not grant Owner privileges.
   - `platform_owner` row count must remain `1`.
3. **If the Preview password is unknown, stop.** Do not reset or change the password, do not send OTP or recovery mail, do not create/reprovision an account, and do not touch Production. Request explicit, separate Owner approval for a Preview-only recovery/re-provisioning procedure.
4. If the literal Supabase error code is needed, the Owner may reproduce the sign-in directly in the in-app Preview browser while the agent captures **only** network status/error metadata — never request bodies, Authorization headers, tokens or passwords. This is observational and makes no changes.

## Scope confirmation

No password was requested or exposed. No OTP/recovery email was sent. No user, role, profile, database or configuration was modified. No Production resource was accessed or changed. No account was created. No deploy, commit or push was performed. No authentication or security check was bypassed.

**Stopping before changes. NOT LAUNCH READY.**
