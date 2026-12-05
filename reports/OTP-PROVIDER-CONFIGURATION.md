# VIJAY VISUALS — OTP Provider Configuration Instructions

**Status:** Provider credentials NOT configured. All keys blank in `.env.example`.
**Requirement:** Both email OTP and SMS OTP are **mandatory** for Business Owner registration. Registration cannot complete when either verification is missing.
**Action:** Owner must configure provider credentials in Cloudflare Pages → Settings → Environment Variables (encrypted Secrets). Never commit credentials to git.

## Current Preview status (2026-12-05, verified)

| Channel | State | Evidence |
|---|---|---|
| Email (Gmail OAuth) | Configured but **failing** | Token endpoint returns `invalid_grant`; refresh token issued under an OAuth app in **Testing** status expires after 7 days (see `reports/PREVIEW-SIGNUP-OTP-ROOT-CAUSE.md`). |
| Email (Resend) | Configured, **test mode only** | `vijayvisuals.com` / `.in` are NXDOMAIN, so no verified sending domain; Resend only delivers to `vk66278@gmail.com`. |
| SMS | **Not configured** | No `SMS_PROVIDER_API_KEY` / `SMS_PROVIDER_ENDPOINT` in Preview; all 7 historical `auth_sms_otps` rows were consumed in 0 s (send-failure path). |

**Consequence today:** customer email OTP cannot be delivered, and even after the Gmail token is repaired the signup wizard stops at the SMS step. The Supabase account is created at email verification, so the customer can still sign in with email + password.

**Gmail OAuth ordering:** publish the OAuth consent screen to **In production** *before* generating a new refresh token, otherwise the new token inherits the same 7-day expiry.

---

## 1. Dual-OTP Enforcement (already implemented in code)

### Server-side enforcement: `functions/api/auth/bo-register.ts`

| Step | Check | Failure Result |
|---|---|---|
| 1 | Email OTP consumed in `auth_email_otps` (purpose='registration') | 403: "Email verification is required before registration." |
| 2 | Email OTP not expired | 403: "Email verification code has expired." |
| 3 | Email OTP metadata references the registration session | 403: "Email verification does not match this registration session." |
| 4 | SMS OTP consumed in `auth_sms_otps` (purpose='bo_registration') | 403: "SMS verification is required before registration." |
| 5 | SMS OTP not expired | 403: "SMS verification code has expired." |
| 6 | SMS OTP metadata references the registration session | 403: "SMS verification does not match this registration session." |
| 7 | BO session binds both email + phone | 403: "Registration session not found or does not match email and phone." |
| 8 | `email_verified = 1` in `auth_bo_registration_sessions` | 403: "Email verification not recorded in registration session." |
| 9 | `sms_verified = 1` in `auth_bo_registration_sessions` | 403: "SMS verification not recorded in registration session." |
| 10 | Dual-verified condition: both flags = 1 | 403: "Both email and SMS verification are required before account activation." |

**Client never supplies verified flags.** All checks are server-side against D1 records. Registration cannot complete without both OTPs verified.

### Frontend: `src/components/auth/AuthModal.tsx`
- Step 1: Email OTP send → verify via `/api/auth/otp/send` + `/api/auth/otp/verify`
- Step 2: SMS OTP send → verify via `/api/auth/sms/send` + `/api/auth/sms/verify`
- Step 3: Call `/api/auth/business-owner/register` with both OTPs + session ID

---

## 2. Email OTP Provider Configuration

### Option A: Resend (recommended)

Set these encrypted Secrets in Cloudflare Pages:

| Secret | Value | Required? |
|---|---|---|
| `RESEND_API_KEY` | Resend API key (starts with `re_`) | Yes |
| `RESEND_FROM` | Verified sender email (e.g., `notifications@yourdomain.com`) | Yes |
| `RESEND_VERIFIED_SENDER_DOMAINS` | Comma-separated verified domains (e.g., `yourdomain.com`) | Yes |

**How it works:** `getCustomerOtpSender()` in `functions/api/_email.ts` checks that the sender domain is on the `RESEND_VERIFIED_SENDER_DOMAINS` allowlist. If not, a neutral sender is used and external delivery is blocked until a verified domain is configured.

**Resend setup steps:**
1. Create a Resend account at https://resend.com
2. Add and verify your sending domain in Resend
3. Create an API key with `email.send` scope
4. Add `RESEND_API_KEY`, `RESEND_FROM`, `RESEND_VERIFIED_SENDER_DOMAINS` to Cloudflare Pages Secrets

### Option B: Gmail OAuth (preview-only alternative)

Set these encrypted Secrets in Cloudflare Pages:

| Secret | Value | Required? |
|---|---|---|
| `GMAIL_OAUTH_CLIENT_ID` | Gmail OAuth client ID | Yes |
| `GMAIL_OAUTH_CLIENT_SECRET` | Gmail OAuth client secret | Yes |
| `GMAIL_OAUTH_REFRESH_TOKEN` | Gmail OAuth refresh token | Yes |
| `GMAIL_SENDER_EMAIL` | Sender email address | Yes |

**Gmail OAuth setup steps:**
1. Create a Google Cloud Console project
2. Enable Gmail API
3. Configure OAuth consent screen
4. Create OAuth 2.0 credentials (Web application)
5. Obtain refresh token via OAuth flow
6. Add all four values to Cloudflare Pages Secrets

---

## 3. SMS OTP Provider Configuration

### Generic SMS Provider Adapter

Set these encrypted Secrets in Cloudflare Pages:

| Secret | Value | Required? |
|---|---|---|
| `SMS_PROVIDER_API_KEY` | SMS provider API key | Yes |
| `SMS_PROVIDER_ENDPOINT` | SMS provider HTTPS endpoint URL | Yes |

**How it works:** `functions/api/auth/sms/_smsProvider.ts` sends a JSON POST to `SMS_PROVIDER_ENDPOINT` with `Authorization: Bearer <SMS_PROVIDER_API_KEY>` and payload `{ to, message, template: "otp_verification" }`. When either key is missing, returns `setup_required` and SMS delivery is honestly unavailable.

**Provider-agnostic:** The adapter works with MSG91, Twilio, or any provider accepting a JSON POST with Bearer auth. Adapt the payload format in `_smsProvider.ts` if your provider requires a different structure.

---

## 4. Verification Checklist (after Owner configures credentials)

```
[ ] RESEND_API_KEY configured in Cloudflare Pages Secrets
[ ] RESEND_FROM configured (verified sender email)
[ ] RESEND_VERIFIED_SENDER_DOMAINS configured (comma-separated domains)
[ ] SMS_PROVIDER_API_KEY configured in Cloudflare Pages Secrets
[ ] SMS_PROVIDER_ENDPOINT configured (provider HTTPS endpoint)
[ ] Email OTP send/verify returns ok:true on preview
[ ] SMS OTP send/verify returns ok:true on preview
[ ] BO registration requires both OTPs (403 when either missing)
[ ] Registration cannot complete with only email OTP
[ ] Registration cannot complete with only SMS OTP
```

---

## 5. What Happens Without Provider Configuration

| Scenario | Result |
|---|---|
| Email OTP send called without `RESEND_API_KEY` | Returns 503: `EMAIL_DELIVERY_UNAVAILABLE`. Email OTP cannot be verified. BO registration blocked at email step. |
| SMS OTP send called without `SMS_PROVIDER_API_KEY` | Returns 503: `SMS_PROVIDER_NOT_CONFIGURED`. SMS OTP cannot be verified. BO registration blocked at SMS step. |
| Either OTP step fails | Registration session remains `email_verified=0` or `sms_verified=0`. `bo-register.ts` rejects with 403. Account is NOT created. |

**No credentials are invented, hardcoded, or faked.** All provider keys must be supplied by the Owner.
