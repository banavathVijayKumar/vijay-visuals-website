# VIJAY VISUALS — PREVIEW AUTH CONFIGURATION REPAIR (LOCAL)

**Date:** 2026-11-28
**Preview project:** `nflqxcrgwxoqvqbveisq`
**Stable Preview origin:** `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev`
**Mode:** Local implementation and tests only. No deployment, commit, push, merge, password change, OTP, recovery email, user/role/profile/D1 change, or Production access.

## Final verdict

**PASS — local Preview auth configuration repair.**

Deployment and Supabase/Pages dashboard activation remain **BLOCKED** pending separate approval. No external email was sent.

**Note:** the broad `npm test` SEO suite has one unrelated pre-existing FAIL (`TemplateMarketplace.tsx: <img is missing loading>`). That file and the SEO test file were not touched by this repair. All auth-configuration tests pass.

---

## Files changed by this repair

### Modified

| File | Change |
|---|---|
| `shared/previewAuthConfig.ts` | New client-safe helpers. Pins the verified Preview project and exact stable origin; detects Preview Pages hosts; makes browser auth prefer `/api/auth/config` and fail closed if the runtime project is wrong. Contains no stale project ref and no private key. |
| `src/lib/supabase.ts` | Preview browser client no longer trusts build-time `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`. It uses the runtime config from `/api/auth/config`, validates that runtime URL is the verified Preview project, and never creates a stale-project client. |
| `functions/api/_previewSupabase.ts` | Single server-side resolver now owns the verified Preview URL/anon key and the server-only known-stale-ref rejection. Re-exports only client-safe helpers. |
| `functions/api/auth/config.ts` | Rejects a stale Supabase URL even if a raw environment value leaks through. `/api/auth/config` remains authoritative for browser login and recovery. |
| `functions/api/auth/password/reset-request.ts` | Uses `resolveSupabaseBootstrap(env)` instead of raw `SUPABASE_URL`/`VITE_SUPABASE_URL`; pins Preview callbacks to the exact stable origin; ignores any other configured origin on Preview; fails closed if the callback or provider config is unavailable. |
| `vite.config.ts` | Build-time defence in depth: a stale Preview build ref is replaced with the verified Preview URL, and Preview Pages builds continue to use the verified URL. This prevents reintroducing the stale ref into a new asset. |
| `package.json` | Added `test:preview-auth-config` script. |

### Added

| File | Purpose |
|---|---|
| `scripts/test-preview-auth-config.ts` | 13 regression checks covering stale-ref rejection, runtime config precedence, login config endpoint, forgot-password endpoint, callback allowlist, fail-closed behavior, and source guards. All provider calls are stubbed. |
| `reports/preview-auth-config-repair-local.md` | This report. |

### Unrelated pre-existing uncommitted files

The following were preserved and not modified by this repair:

- `scripts/test-customer-delivery-order-workflow.ts`
- `reports/final-production-readiness-report.md`
- `reports/final-vijay-visuals-implementation-completion.md`
- `reports/template-visual-qa-results.json`
- `reports/vijay-visuals-complete-requirements-audit.md`
- all other previously untracked QA reports and evidence files

---

## What was fixed

1. **Browser login/recovery config**
   - On any `preview-*.pages.dev` host, `src/lib/supabase.ts` now skips build-time credentials and fetches `/api/auth/config`.
   - The runtime URL must resolve to `nflqxcrgwxoqvqbveisq`; otherwise browser auth fails closed instead of using a stale build value.
   - Non-Preview deployments retain their own build-time configuration.

2. **Forgot-password endpoint**
   - `reset-request.ts` now calls `resolveSupabaseBootstrap(env)`, the same resolver used by `/api/auth/config`.
   - A stale raw environment URL can no longer send `/auth/v1/recover` to the wrong project.
   - Client-provided redirect values remain ignored.

3. **Recovery redirect handling**
   - On a stable Preview request, only the exact configured origin `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev` is accepted.
   - The callback sent to Supabase is exactly `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`.
   - Production, lookalike, path-bearing, HTTP, or userinfo origins are rejected on Preview.
   - Missing/invalid allowlist returns `503 PROVIDER_UNAVAILABLE` before any provider call.

4. **Build asset**
   - Vite now replaces the known stale Preview ref at build time.
   - Local build produced `dist/assets/index-Dw9voFCn.js` with:
     - stale ref `nflqxcrgwxoqvqvbvejsa`: **absent**
     - verified ref `nflqxcrgwxoqvqbveisq`: **present**
     - `/api/auth/config` fetch: **present**
     - service-role key value pattern: **absent** (the literal `sb_secret_` prefix appears only inside `@supabase/supabase-js` key-format detection, not as a credential)

---

## Local test results

| Command | Result |
|---|---|
| `npm run test:preview-auth-config` | **PASS 13/13** |
| `npm run lint` | **PASS** (`tsc --noEmit`) |
| `npm run test:preview` | **PASS 9/9** |
| `npm run test:supabase-role-lockdown` | **PASS 47/47** |
| `npm.cmd run build` | **PASS** |
| local built-asset scan | **PASS** — stale ref absent, correct ref present, no service-role key value |
| `git diff --check` | **PASS** (line-ending warnings only) |
| `npm test` | **FAIL 19/20** — unrelated pre-existing missing `loading` attribute in `src/components/TemplateMarketplace.tsx`; file untouched by this repair |

### Auth-config regression coverage

The 13 checks prove:

- stale build-time URL is rejected by the server resolver;
- stale build-time values cannot override runtime config on Preview;
- a wrong runtime project fails closed on Preview;
- non-Preview hosts keep valid build config;
- `/api/auth/config` returns the verified Preview project even from a stale environment;
- the password-reset endpoint resolves the same project as `/api/auth/config`;
- the recovery callback allowlist is pinned to the exact stable Preview origin;
- an invalid allowlist fails closed before any provider call;
- a stubbed forgot-password POST targets `https://nflqxcrgwxoqvqbveisq.supabase.co/auth/v1/recover` with `redirect_to=https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`;
- source guards prevent the stale ref from returning to browser code.

No real email, OTP, password change, or network mutation occurred in these tests.

---

## Remaining deployment / dashboard-only actions

All of these are **not performed** and require separate explicit approval.

### Cloudflare Pages (Preview environment only)

1. Deploy only the Preview branch after approval. Do not deploy `main`/Production.
2. Verify the Preview build environment no longer supplies the stale `VITE_SUPABASE_URL` value containing `nflqxcrgwxoqvqvbvejsa`. The code now neutralizes that stale value, but the dashboard should be cleaned for clarity.
3. Ensure Preview runtime secrets resolve to the correct project:
   - `SUPABASE_URL=https://nflqxcrgwxoqvqbveisq.supabase.co`
   - matching public anon key
   - no service-role key in any browser-exposed variable.
4. Set `PASSWORD_RESET_ALLOWED_ORIGINS` for Preview to exactly:
   `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev`
   No Production origin, no wildcard host, no path, no query, no second origin.
   The code also pins to this exact origin on Preview, but the variable must be present because an empty allowlist fails closed.

### Supabase Auth dashboard for `nflqxcrgwxoqvqbveisq`

1. Add/allow the exact Preview redirect URL(s) used by GoTrue recovery:
   - `https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/`
   - if required by the project’s matcher, also the equivalent wildcard under that origin.
2. Confirm the site URL / redirect configuration does not redirect Preview recovery to a Production origin.
3. Confirm the standard recovery email template is enabled for the Preview project and uses the generated confirmation URL. Do not send a test email until separately approved.

### Post-deploy read-only verification (after approval)

1. Fetch `/api/auth/config`; confirm `configured:true` and `supabaseUrl=https://nflqxcrgwxoqvqbveisq.supabase.co`.
2. Inspect the deployed asset; confirm the stale ref is absent and `/api/auth/config` is fetched.
3. Only after explicit approval, allow the Owner to initiate one recovery from the Preview UI. The agent must not handle the email, link, OTP, or password.
4. After Owner-controlled completion, verify read-only `/api/me`, dashboard access, role separation, and that `platform_owner` still has exactly one active row.

---

## Safety confirmation

No password was requested, shown, reset, or changed. No OTP or recovery email was sent. No user, role, profile, D1 record, or configuration was modified. No Production resource was accessed. No commit, push, merge, or deployment was performed. No authentication check was bypassed.
