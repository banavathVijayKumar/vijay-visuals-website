# VIJAY VISUALS — CUSTOMER REGISTRATION & BULK EMAIL RELIABILITY AUDIT

## Provider Limits & Configuration Requirements

### Resend (Recommended for Production)

| Aspect | Details |
|--------|---------|
| **Free Tier** | 3,000 emails/month, 100 emails/day |
| **Pro Tier** | 50,000 emails/month, burst ~2 emails/second sustained |
| **Rate Limit** | HTTP 429 `Too Many Requests` when exceeded; includes `retry-after` header |
| **Verified Domain Required** | **YES** — Must add and verify sending domain in Resend dashboard before sending to external recipients |
| **SPF/DKIM/DMARC** | Required for domain verification; Resend provides records to add to DNS |
| **Cost** | Free tier: $0/month; Pro: $20/month for 50K emails; additional emails $0.10/1K |
| **Webhook Support** | Yes — delivery, bounce, complaint, open, click events |
| **Configuration** | `RESEND_API_KEY` (starts with `re_`), `RESEND_VERIFIED_SENDER_DOMAINS` (comma-separated) |

**Setup Steps:**
1. Create Resend account at https://resend.com
2. Add and verify your sending domain (e.g., `vijayvisuals.com`)
3. Configure SPF/DKIM/DMARC records in DNS as instructed by Resend
4. Generate API key in Resend dashboard
5. Set `RESEND_API_KEY` in Cloudflare Pages secrets
6. Set `RESEND_VERIFIED_SENDER_DOMAINS=vijayvisuals.com` in Cloudflare Pages environment variables
7. Set `RESEND_FROM="Vijay Visuals <notifications@vijayvisuals.com>"` for platform emails

### Gmail OAuth (Preview Only)

| Aspect | Details |
|--------|---------|
| **Daily Send Limit** | 500 emails/day (free Gmail), 2,000/day (paid Google Workspace) |
| **Per-User Rate Limit** | ~1 email/second sustained; burst allows short bursts |
| **Rate Limit Response** | HTTP 429 with `retry-after` header; quota exceeded error |
| **Verified Domain Required** | **NO** — Uses Gmail's own domain (`gmail.com`) |
| **Scope Required** | `https://www.googleapis.com/auth/gmail.send` (send) + `https://www.googleapis.com/auth/userinfo.email` (non-sensitive sender identity check) |
| **Cost** | Free for personal Gmail; Google Workspace starts at $6/user/month |
| **Configuration** | `GMAIL_OAUTH_CLIENT_ID`, `GMAIL_OAUTH_CLIENT_SECRET`, `GMAIL_OAUTH_REFRESH_TOKEN`, `GMAIL_SENDER_EMAIL` |

**Setup Steps:**
1. Create Google Cloud Project
2. Enable Gmail API
3. Configure OAuth consent screen (Internal or External)
4. Create OAuth 2.0 Client ID (Web application)
5. Add authorized redirect URI: `https://developers.google.com/oauthplayground` (for token generation)
6. Generate refresh token using OAuth Playground with **both** `gmail.send` and `userinfo.email` scopes
7. Set all four Gmail OAuth variables in Cloudflare Pages secrets (Preview only)

> **Sender verification:** before sending, the adapter calls Google's OIDC userinfo endpoint and refuses to send unless the authenticated account's verified email matches `GMAIL_SENDER_EMAIL`. That call requires only the non-sensitive `userinfo.email` scope, so the app stays out of Google's Restricted scope tier. No message content is read.

> **Critical:** if the consent screen is External and its publishing status is **Testing**, Google expires the refresh token after **7 days** (only `name`/`email`/`profile` scopes are exempt; `gmail.send` is not, so this token still expires). Publish the app (**In production**) **before** generating the refresh token, or Preview OTP delivery will stop every week with `invalid_grant`. See `reports/PREVIEW-SIGNUP-OTP-ROOT-CAUSE.md`.

### SendGrid (Fallback)

| Aspect | Details |
|--------|---------|
| **Free Tier** | 100 emails/day |
| **Pro Tier** | Starts at $19.95/month for 50K emails |
| **Rate Limit** | HTTP 429 when exceeded |
| **Verified Domain Required** | **YES** — Single Sender Verification or Domain Authentication required |
| **Cost** | Free: 100/day; Essentials: $19.95/month for 50K |
| **Configuration** | `SENDGRID_API_KEY` (starts with `SG.`) |

---

## Email Delivery Architecture

### Current Implementation Status

| Component | Status | Notes |
|-----------|--------|-------|
| Idempotency Keys | ✅ Implemented | Per-request unique keys prevent duplicate sends |
| In-Flight Send Arbitration | ✅ Implemented | `email_delivery_claims` table prevents concurrent duplicate sends |
| Failed Delivery Retry | ✅ Implemented | Failed claims can be retaken; stale claims auto-expire after 5 min |
| Deduplication | ✅ Implemented | `notification_logs` table tracks all sends with status |
| Provider Fallback | ✅ Implemented | Resend → SendGrid → Gmail OAuth (Preview only) |
| Rate Limit Handling | ✅ Implemented | Per-IP, per-email, and provider-level rate limits |
| Audit Logging | ✅ Implemented | All attempts logged to D1 with redacted sensitive data |

### Duplicate Prevention Mechanisms

1. **OTP Level** (`functions/api/auth/otp/send.ts`):
   - Invalidates existing unconsumed OTPs before creating new one
   - 60-second cooldown enforced via `resend_available_at` timestamp
   - Atomic claim on verify prevents race conditions

2. **Email Delivery Level** (`functions/api/_email.ts`):
   - `notification_logs` table: idempotency key dedupe (lifetime)
   - `email_delivery_claims` table: in-flight arbitration (5-min stale timeout)
   - Failed sends leave claim in `failed` state for retry; successful sends move to `sent`

3. **Supabase Provisioning Level** (`functions/api/auth/_supabaseAdmin.ts`):
   - `findExistingIdentity` scans for existing users by email (5 pages × 1000 users)
   - `registrationIdentityConflict` blocks if: confirmed account, pending email change, privileged role, ambiguous matches
   - Duplicate email error (422) triggers recheck and idempotent update

4. **Registration Verification Level** (`functions/api/auth/otp/verify.ts`):
   - OTP claimed atomically BEFORE provisioning (`consumed_at` set)
   - If provisioning fails, no redeemable OTP remains — customer must request fresh OTP
   - D1 identity inspection prevents relinking to privileged/conflicting rows

---

## Load Test Scenarios

### Test Script: `scripts/test-registration-load.ts`

Run with different concurrency levels:
```bash
# 100 concurrent signups
npx tsx scripts/test-registration-load.ts 100

# 500 concurrent signups
npx tsx scripts/test-registration-load.ts 500

# 1000 concurrent signups
npx tsx scripts/test-registration-load.ts 1000
```

### Expected Rate Limit Thresholds

| Concurrency | Expected Behavior |
|-------------|-------------------|
| 100 | All or nearly all succeed; minimal rate limiting |
| 500 | ~100-200 succeed before IP/email rate limits trigger; Resend/Gmail limits may appear |
| 1000 | Significant rate limiting; documents provider thresholds |

### Key Metrics to Monitor

- **OTP Send Success Rate**: Should be >95% at 100, >50% at 500, >20% at 1000
- **Email Delivery Rate**: Track via Owner Dashboard → Registration Metrics
- **Rate Limit Hits**: IP throttle, email cooldown, Supabase, Resend, Gmail OAuth
- **Average Response Time**: Should remain <2s under normal load

---

## Owner Dashboard Monitoring

### New Endpoint: `GET /api/platform-owner/registration-metrics`

**Query Parameters:**
- `hours`: Time range (1-168, default 24)

**Response Includes:**
- OTP sent/verified/failed/resend counts with success rate
- Email delivery by provider (Resend, Gmail OAuth, SendGrid) and event type
- Rate limit consumption (IP throttle, email cooldown, provider limits)
- Registration outcomes (completed, abandoned, duplicates prevented, identity conflicts)
- Provider health status with daily usage estimation
- Recent failures with stage, provider, and error details

**UI Panel:** "Registration Metrics" tab in Business Owner Dashboard

---

## Verified Domain Requirements

### For Customer-Facing Emails (OTP, Confirmations)

| Requirement | Mandatory? | Notes |
|-------------|------------|-------|
| Domain verified in email provider | **YES** | Resend: Domain Verification; SendGrid: Domain Authentication |
| SPF record | **YES** | `v=spf1 include:_spf.resend.com ~all` (Resend example) |
| DKIM record | **YES** | Provided by email provider; add CNAME records |
| DMARC record | **RECOMMENDED** | `v=DMARC1; p=quarantine; rua=mailto:dmarc@vijayvisuals.com` |
| `RESEND_VERIFIED_SENDER_DOMAINS` configured | **YES** | Comma-separated list of verified domains |
| Sender email matches verified domain | **YES** | `notifications@verified-domain.com` |

### Fallback Behavior (Unverified Domain)

If tenant domain is not verified or not in allowlist:
- Customer emails use neutral sender: `Store Notifications <onboarding@resend.dev>`
- Platform emails always use platform sender: `Vijay Visuals <notifications@vijayvisuals.com>`
- **Delivery to external recipients BLOCKED** until verified domain configured

---

## Cost Estimation

### Monthly Email Volume Scenarios

| Scenario | Monthly Registrations | OTP Emails (2-3 per reg) | Confirmation Emails | Total Emails | Resend Pro Cost |
|----------|----------------------|-------------------------|---------------------|--------------|-----------------|
| Low | 1,000 | 2,500 | 1,000 | 3,500 | Free tier |
| Medium | 10,000 | 25,000 | 10,000 | 35,000 | Free tier |
| High | 50,000 | 125,000 | 50,000 | 175,000 | $20 + $12.50 = $32.50 |
| Peak (Launch) | 100,000 | 250,000 | 100,000 | 350,000 | $20 + $30 = $50 |

### Gmail OAuth (Preview Only)

| Tier | Daily Limit | Monthly Limit | Cost |
|------|-------------|---------------|------|
| Personal Gmail | 500 | ~15,000 | Free |
| Google Workspace | 2,000 | ~60,000 | $6/user/month |

---

## Configuration Checklist

### Production Deployment

- [ ] `RESEND_API_KEY` set in Cloudflare Pages secrets
- [ ] `RESEND_VERIFIED_SENDER_DOMAINS` set in Cloudflare Pages environment variables
- [ ] `RESEND_FROM` set (optional, defaults to `Vijay Visuals <notifications@vijayvisuals.com>`)
- [ ] Domain verified in Resend with SPF/DKIM/DMARC
- [ ] `SENDGRID_API_KEY` set (optional fallback)
- [ ] Supabase Auth email rate limits reviewed in Supabase Dashboard
- [ ] Supabase Auth redirect allowlist includes Preview and Production URLs
- [ ] Owner Dashboard Registration Metrics accessible and monitored

### Preview Environment

- [ ] `GMAIL_OAUTH_CLIENT_ID` set in Cloudflare Pages secrets
- [ ] `GMAIL_OAUTH_CLIENT_SECRET` set in Cloudflare Pages secrets
- [ ] `GMAIL_OAUTH_REFRESH_TOKEN` set in Cloudflare Pages secrets
- [ ] `GMAIL_SENDER_EMAIL` set in Cloudflare Pages secrets
- [ ] `RESEND_API_KEY` set (optional, for testing Resend path)
- [ ] Supabase Auth redirect allowlist includes `https://*.vijay-visuals-site.pages.dev/`

### Monitoring & Alerting

- [ ] Owner Dashboard Registration Metrics reviewed daily
- [ ] Alert on email delivery failure rate >5%
- [ ] Alert on rate limit hits >100/hour
- [ ] Alert on provider health degraded/down
- [ ] Weekly load test at 100 concurrency to verify capacity

---

## Troubleshooting Guide

### Email Not Delivered

1. Check Owner Dashboard → Registration Metrics → Email Delivery → Failed count
2. Check Recent Failures table for error details
3. Verify provider health status (Resend/Gmail OAuth/SendGrid)
4. Check `notification_logs` in D1 for full audit trail
5. Verify domain verification status in email provider dashboard

### Rate Limited

1. Check Owner Dashboard → Registration Metrics → Rate Limits
2. IP throttle hits: Consider increasing `checkRateLimit` thresholds in `_shared.ts`
3. Email cooldown: 60-second cooldown is by design (OTP security)
4. Supabase rate limit: Review Supabase Auth settings in Dashboard
5. Resend/Gmail rate limit: Upgrade provider plan or implement queuing

### Duplicate Registrations

1. Check Owner Dashboard → Registration Metrics → Registration → Duplicate Prevented
2. Verify `auth_email_otps` table: only one unconsumed OTP per email/purpose
3. Verify `notification_logs`: idempotent_duplicate status for suppressed sends
4. Check Supabase Admin: no duplicate users with same email

### Lost Registrations

1. Email delivery failed → OTP consumed → customer must retry (by design, fail-closed)
2. Provisioning failed after OTP verify → OTP already consumed → customer must request new OTP
3. Check `auth_email_otps` for expired/unconsumed OTPs
4. Check `vv_users` for incomplete registrations (status != 'active')

---

## Security Considerations

1. **Never expose OTP codes** in logs, responses, or error messages
2. **Rate limit everything**: IP, email, provider-level
3. **Fail closed**: Any email delivery failure consumes OTP, prevents account creation
4. **Idempotency**: All email sends keyed; duplicates safely suppressed
5. **Audit trail**: Every attempt logged with redacted sensitive data
6. **Provider isolation**: Preview uses Gmail OAuth; Production uses Resend/SendGrid
7. **Domain verification**: Customer emails never spoof unverified domains

---

## Next Steps

1. **Configure Resend** for Production with verified domain
2. **Run load tests** at 100/500/1000 concurrency and document results
3. **Set up monitoring alerts** in Owner Dashboard
4. **Review Supabase Auth** rate limits and redirect allowlist
5. **Document runbook** for email delivery incidents
6. **Plan capacity** for anticipated registration volumes

---

*Document Version: 1.0*  
*Generated: 2026-12-05*  
*Audit Scope: Customer Registration OTP Flow, Email Delivery, Rate Limiting, Duplicate Prevention*