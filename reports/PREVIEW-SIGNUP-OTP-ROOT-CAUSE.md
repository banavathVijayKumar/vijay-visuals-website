# Preview Customer Signup OTP — Root Cause & Remediation

**Date:** 2026-12-05
**Environment:** Cloudflare Pages **Preview** only
**Project:** `vijay-visuals-site`
**Branch:** `preview/vijay-visuals-p0-safe-2026-11-26`
**Preview Supabase project:** `nflqxcrgwxoqvqbveisq`
**Preview D1:** `vijay-visuals-preview` (`04ebaf6a-ff38-445c-889d-1fb391548a41`)
**Production touched:** **No**

---

## 1. Symptom

Customer registration on Preview fails with:

> Email verification is temporarily unavailable. Your account has not been created. Please try again later.

No account is created (correct fail-closed behaviour). The failure occurs **before** OTP verification, at OTP delivery.

---

## 2. Safe log evidence

From Preview D1 `notification_logs` (`channel = 'email'`), recipients masked:

| id | event | status | recipient (masked) | error_detail | created_at (UTC) |
|----|-------|--------|--------------------|--------------|------------------|
| 59 | registration_otp | **sent** | `vi***@gmail.com` | — | 2026-12-04 11:30:35 |
| 60 | registration_otp | **failed** | `ba***@gmail.com` | `Gmail OAuth token exchange failed.` | 2026-12-05 09:17:03 |
| 61 | registration_otp | **failed** | `ka***@gmail.com` | `Gmail OAuth token exchange failed.` | 2026-12-05 10:42:59 |
| 62 | registration_otp | **failed** | `su***@gmail.com` | `Gmail OAuth token exchange failed.` | 2026-12-05 10:46:04 |
| 63 | registration_otp | **failed** | `su***@gmail.com` | `Gmail OAuth refresh token was rejected (invalid_grant)… \\| Resend test-mode restriction (recipient not the account owner)` | 2026-12-05 11:14:08 |

Row 63 was produced by the hardened deployment (`ec468d4`) and is the **confirmed** diagnosis: the Gmail token exchange returns `invalid_grant`. It also proves the new fallback ran (it attempted Resend immediately after Gmail failed); Resend rejected the recipient because the account is still in test mode and may only deliver to `vk66278@gmail.com`.

Earlier successful Gmail OAuth deliveries:

| id | event | status | recipient (masked) | created_at (UTC) |
|----|-------|--------|--------------------|------------------|
| 45 | registration_otp | sent | `ba***@gmail.com` | 2026-11-28 05:22:35 |
| 46 | registration_otp | sent | `ba***@gmail.com` | 2026-11-28 05:30:04 |
| 48 | registration_otp | sent | `su***@gmail.com` | 2026-12-03 10:57:52 |

**Key point:** the same masked recipients that previously received OTPs (`ba***`, `su***`) now fail. The recipients did not change; the **sender credential** did.

No secrets, OTP codes, passwords or full email addresses are recorded here.

---

## 3. Root cause

Google issues a refresh token that **expires after 7 days** when the OAuth consent screen is:

- External user type, **and**
- Publishing status **"Testing"**

Official documentation (Google Identity — *Refresh token expiration*):

> A Google Cloud Platform project with an OAuth consent screen configured for an external user type and a publishing status of "Testing" is issued a refresh token expiring in 7 days, unless the only OAuth scopes requested are a subset of name, email address, and user profile.

The Preview sender requests `https://www.googleapis.com/auth/gmail.send`, which is **not** a basic profile scope, so the 7-day rule applies.

### Timeline fit

| Event | Time (UTC) |
|-------|-----------|
| Gmail OAuth sender feature committed (token issued around this window) | 2026-11-27 20:01 |
| First Gmail OAuth OTP delivered | 2026-11-28 05:22 |
| Last Gmail OAuth OTP delivered | 2026-12-04 11:30 |
| First `token exchange failed` | 2026-12-05 09:17 |

Seven days after the token was issued lands exactly between the last success (Dec 4 11:30) and the first failure (Dec 5 09:17). The token exchange now returns `invalid_grant`; the adapter previously discarded that body, so the log only said “token exchange failed”.

### What this is **not**

- **Not Supabase auth/config.** `GET /api/auth/config` on Preview returns `configured: true`, `supabaseUrl = https://nflqxcrgwxoqvqbveisq.supabase.co`, and `serverAdminProjectMatches: true`.
- **Not D1.** `auth_email_otps`, `auth_bo_registration_sessions`, `vv_users` and `notification_logs` are reachable.
- **Not rate limiting.** Failures are spread across distinct recipients/time and are not HTTP 429s.
- **Not the Resend test-mode restriction by itself.** `vijayvisuals.com` and `vijayvisuals.in` currently return DNS `NXDOMAIN`, so Resend has no verified sending domain and cannot deliver to arbitrary customers. Gmail OAuth is presently the only external delivery path.

---

## 4. Code hardening in this change

1. `functions/api/_gmailOAuth.ts`
   - Token-endpoint failures are classified into safe machine codes (`invalid_grant`, `invalid_client`, `invalid_scope`, `rate_limited`, `server_error`, `network_error`, …).
   - Sanitized Google `error_description` is now retained (control characters, emails and token-like values removed), plus safe refresh-token shape flags (`token_shape`, `len`, `whitespace`, `quotes`, `label`) and the public OAuth client project prefix. The token value itself is never logged.
   - Clearly wrong values fail fast with an actionable message instead of an opaque `invalid_grant`: an access token (`ya29.…`), a quoted value, an internal line break, or a pasted `NAME=value` label.
   - After a successful exchange the adapter calls Gmail `users.getProfile` (read-only `gmail.metadata`) and **refuses to send** unless the authenticated account equals `GMAIL_SENDER_EMAIL`.
   - `verifyGmailProvider()` performs a real token exchange + sender check and caches only safe fields in D1 (`gmail_provider_health_checks`) for 5 minutes, keyed by a non-reversible token fingerprint.
2. `functions/api/_email.ts`
   - Registration OTP previously used **Gmail OAuth only** and hard-failed if Gmail failed.
   - Delivery now falls back **Gmail → Resend → SendGrid** when another provider is configured, and records every provider’s failure in one audit entry.
   - Audit redaction now removes email addresses in addition to phone numbers, OTP-like digit sequences and credential patterns.
   - Non-OTP mail behaviour is unchanged (Resend primary, SendGrid fallback).
3. `functions/api/health.ts`
   - `hasGmailOAuth` / `integrations.gmailOAuth` remain presence flags.
   - `integrations.gmailOtp` and the new `gmailProvider` block are a **real, cached provider check** (`verified`, `senderVerified`, `failure`, `httpStatus`, `tokenShape`, `checkedAt`, `cached`). A broken token no longer reports a false-positive health pass.
4. `scripts/test-gmail-oauth-provider.ts`
   - Added coverage for `invalid_grant`, `invalid_client`, `invalid_scope`, malformed/access-token shape, sender mismatch, sender-verification failure, successful exchange, dispatch failure, health cache, and secret non-leakage. **20/20 pass.**

---

## 5. Required owner action (blocking)

The expired refresh token cannot be renewed from inside the repository or Cloudflare. It requires one Google authorization by the account that owns `vijayvisuals.com` / the sender mailbox.

**Order matters:** publish the app **first**, then generate a new token, otherwise the new token inherits the same 7-day limit.

1. Google Cloud Console → **APIs & Services → OAuth consent screen**.
   - If **Publishing status = Testing**, click **Publish app** (confirm). Status must become **In production**.
   - Keep User type = External (a personal Gmail cannot use Internal).
   - An “unverified app” warning during authorization is expected; publishing (not verification) is what removes the 7-day refresh-token expiry.
2. Open <https://developers.google.com/oauthplayground>.
   - Gear icon → check **Use your own OAuth credentials** → enter the same Client ID / Client Secret already stored as `GMAIL_OAUTH_CLIENT_ID` / `GMAIL_OAUTH_CLIENT_SECRET`.
   - Step 1: authorize **both** scopes:
     - `https://www.googleapis.com/auth/gmail.send`
     - `https://www.googleapis.com/auth/gmail.metadata` (read-only sender identity check)
     - → **Authorize APIs** → sign in as the `GMAIL_SENDER_EMAIL` account → allow.
   - Step 2: **Exchange authorization code for tokens** → copy the **Refresh token** (starts with `1//`, never `ya29.`).
3. Cloudflare Pages → project `vijay-visuals-site` → **Settings → Environment variables → Preview** → update `GMAIL_OAUTH_REFRESH_TOKEN` with the new value → Save.
4. Trigger a fresh Preview deployment so the new secret is read.
5. After deployment, open `/api/health` and confirm `gmailProvider.verified: true`, `gmailProvider.senderVerified: true`, `integrations.gmailOtp: true`. The first call performs the real exchange; later calls are cached for 5 minutes.

> Do not paste the refresh token, client secret, or any OTP into chat or source control.

---

## 6. Verification after the owner re-authorizes

Run against the Preview deployment with a controlled test mailbox:

1. New signup with a fresh email → OTP delivered (`notification_logs.delivery_status = 'sent'`, provider id starts with a Gmail message id).
2. Correct OTP → account created, role `customer`, `vv_users` row present.
3. Wrong OTP → rejected, attempts decrement.
4. Expired OTP → rejected.
5. Duplicate signup → blocked with accurate message.
6. Resend before 60 s → rate-limit message; after cooldown → new OTP.
7. Login after verification → Customer Dashboard loads.
8. Customer cannot access admin/platform-owner endpoints.

**Do not report signup PASS until a real OTP is received and redeemed on a controlled mailbox.**

---

## 7. Remaining blockers

| Blocker | Owner | Notes |
|---------|-------|-------|
| Gmail OAuth app still in Testing / refresh token expired | Owner (Google) | Publish app, regenerate token, update Preview secret |
| No controlled test mailbox provided | Owner | Email address only; never share password/OTP |
| No verified Resend sending domain | Owner (optional) | `vijayvisuals.com` / `.in` are NXDOMAIN; verifying a real domain would give a durable non-Gmail path |
