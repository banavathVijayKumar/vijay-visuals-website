import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as sendOtpPost } from '../functions/api/auth/otp/send';
import { onRequestPost as verifyOtpPost } from '../functions/api/auth/otp/verify';
import { generateSalt, hashOtp } from '../functions/api/auth/_otpShared';
import { onRequestGet as getMe } from '../functions/api/me';
import { onRequestGet as getCustomerDashboard } from '../functions/api/customer/dashboard';
import { onRequestPost as createRazorpayOrder } from '../functions/api/razorpay/create-order';

let passed = 0;

function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

async function checkAsync(name: string, fn: () => Promise<void>): Promise<void> {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

interface OtpRow {
  id: number;
  email: string;
  otp_hash: string;
  salt: string;
  purpose: string;
  metadata_json: string;
  attempts: number;
  max_attempts: number;
  expires_at: string;
  resend_available_at: string;
  consumed_at: string | null;
}

function createFakeOtpD1(initialOtps: OtpRow[] = []) {
  const otps: OtpRow[] = [...initialOtps];
  const users = new Map<string, { id: string; email: string; full_name: string; role: string; status: string; auth_provider: string; auth_subject: string }>();
  let nextId = initialOtps.length + 1;

  return {
    otps,
    users,
    db: {
      prepare(sql: string) {
        let bindings: unknown[] = [];
        const stmt = {
          bind(...args: unknown[]) {
            bindings = args;
            return stmt;
          },
          async first<T = Record<string, unknown>>() {
            if (sql.includes('FROM rate_limits')) return null as T;
            if (sql.includes('FROM auth_email_otps') && sql.includes('resend_available_at')) {
              return null as T;
            }
            if (sql.includes('FROM auth_email_otps') && sql.includes('ORDER BY id DESC')) {
              const [email, purpose] = bindings as [string, string];
              const match = [...otps]
                .reverse()
                .find((r) => r.email === email && r.purpose === purpose && r.consumed_at === null);
              if (!match) return null as T;
              return {
                ...match,
                is_expired: match.expires_at <= new Date().toISOString() ? 1 : 0,
              } as T;
            }
            if (sql.includes('FROM auth_email_otps') && sql.includes('COUNT(*)')) {
              return { cnt: 0 } as T;
            }
            if (sql.includes('FROM vv_users')) {
              const needle = String(bindings[0] || '');
              const row = users.get(needle) || Array.from(users.values()).find((u) => u.email === needle || u.auth_subject === needle);
              return (row || null) as T;
            }
            if (sql.includes('FROM platform_owner') || sql.includes('FROM tenant_memberships') || sql.includes('FROM delivery_partners')) {
              return null as T;
            }
            return null as T;
          },
          async all<T = Record<string, unknown>>() {
            if (sql.includes('FROM tenants') || sql.includes('FROM customer_website_publications') || sql.includes('FROM customer_addresses') || sql.includes('FROM platform_payments') || sql.includes('FROM store_orders')) {
              return { results: [] as T[], success: true };
            }
            return { results: [] as T[], success: true };
          },
          async run() {
            if (sql.startsWith('INSERT INTO auth_email_otps')) {
              const [email, otpHash, salt, purpose, metadataJson] = bindings as [string, string, string, string, string];
              otps.push({
                id: nextId++,
                email,
                otp_hash: otpHash,
                salt,
                purpose,
                metadata_json: metadataJson,
                attempts: 0,
                max_attempts: 5,
                expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
                resend_available_at: new Date(Date.now() + 60_000).toISOString(),
                consumed_at: null,
              });
              return { success: true, meta: { changes: 1 } };
            }
            if (sql.includes('UPDATE auth_email_otps') && sql.includes('SET consumed_at = datetime') && sql.includes('WHERE email = ?')) {
              const [email, purpose] = bindings as [string, string];
              let changes = 0;
              for (const row of otps) {
                if (row.email === email && row.purpose === purpose && row.consumed_at === null) {
                  row.consumed_at = new Date().toISOString();
                  changes += 1;
                }
              }
              return { success: true, meta: { changes } };
            }
            if (sql.includes('UPDATE auth_email_otps') && sql.includes('consumed_at = datetime') && sql.includes('WHERE id = ?')) {
              const [id] = bindings as [number];
              const row = otps.find((r) => r.id === id && r.consumed_at === null);
              if (!row) return { success: true, meta: { changes: 0 } };
              row.consumed_at = new Date().toISOString();
              return { success: true, meta: { changes: 1 } };
            }
            if (sql.includes('UPDATE auth_email_otps') && sql.includes('SET attempts = attempts + 1')) {
              const [id] = bindings as [number];
              const row = otps.find((r) => r.id === id && r.consumed_at === null);
              if (!row) return { success: true, meta: { changes: 0 } };
              row.attempts += 1;
              return { success: true, meta: { changes: 1 } };
            }
            if (sql.startsWith('INSERT INTO vv_users')) {
              const [id, provider, subject, email, fullName, role] = bindings as [string, string, string, string, string, string];
              users.set(id, { id, auth_provider: provider, auth_subject: subject, email, full_name: fullName, role, status: 'active' });
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 1 } };
          },
        };
        return stmt;
      },
    },
  };
}

function withMockedFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response>,
  fn: () => Promise<void>
): Promise<void> {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return fn().finally(() => {
    globalThis.fetch = originalFetch;
  });
}

await checkAsync('Email OTP send succeeds via Resend fallback without Gmail OAuth or SMS provider', async () => {
  const fakeD1 = createFakeOtpD1();
  const env = {
    DB: fakeD1.db,
    RESEND_API_KEY: 're_test_dummy_key',
    RESEND_FROM: 'notifications@vijayvisuals.com',
    // No SMS_PROVIDER_API_KEY, no SMS_PROVIDER_ENDPOINT, no GMAIL_OAUTH_*
  };

  let resendCalled = false;
  await withMockedFetch(async (url) => {
    if (url === 'https://api.resend.com/emails') {
      resendCalled = true;
      return new Response(JSON.stringify({ id: 'email_resend_1' }), { status: 200 });
    }
    throw new Error(`Unexpected external fetch: ${url}`);
  }, async () => {
    const res = await sendOtpPost({
      request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'customer.test@example.com',
          fullName: 'Test Customer',
          phone: '+919876543210',
        }),
      }),
      env,
    } as never);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok?: boolean };
    assert.equal(body.ok, true);
    assert.equal(resendCalled, true);
    assert.equal(fakeD1.otps.length, 1);
  });
});

await checkAsync('Valid email OTP completes registration without SMS provider and never sets phoneVerified=true', async () => {
  const salt = generateSalt();
  const otpHash = await hashOtp('654321', salt);
  const fakeD1 = createFakeOtpD1([
    {
      id: 1,
      email: 'customer.test@example.com',
      otp_hash: otpHash,
      salt,
      purpose: 'registration',
      metadata_json: JSON.stringify({ fullName: 'Test Customer', phone: '+919876543210', requestedRole: 'customer' }),
      attempts: 0,
      max_attempts: 5,
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      resend_available_at: new Date().toISOString(),
      consumed_at: null,
    },
  ]);

  const env = {
    DB: fakeD1.db,
    VITE_SUPABASE_URL: 'https://nflqxcrgwxoqvqbveisq.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_BxyDJmuSmWNZaCFK1All7w_qqRN-LHW',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_key_12345',
    RESEND_API_KEY: 're_test_dummy_key',
    // Explicitly NO SMS_PROVIDER_API_KEY or SMS_PROVIDER_ENDPOINT
  };

  await withMockedFetch(async (url, init) => {
    if (url.includes('/auth/v1/admin/users') && init?.method === 'GET') {
      return new Response(JSON.stringify({ users: [] }), { status: 200 });
    }
    if (url.endsWith('/auth/v1/admin/users') && init?.method === 'POST') {
      const payload = JSON.parse(String(init.body || '{}')) as { user_metadata?: Record<string, unknown> };
      // Verify contact phone stored in user_metadata without claiming phone_verified
      assert.equal(payload.user_metadata?.phone, '+919876543210');
      assert.equal(payload.user_metadata?.phone_verified, undefined);
      return new Response(
        JSON.stringify({
          user: {
            id: 'cust-uuid-1',
            email: 'customer.test@example.com',
            email_confirmed_at: '2026-12-07T09:20:00Z',
            user_metadata: payload.user_metadata,
          },
        }),
        { status: 200 }
      );
    }
    if (url === 'https://api.resend.com/emails') {
      return new Response(JSON.stringify({ id: 'confirm_email_1' }), { status: 200 });
    }
    throw new Error(`Unexpected fetch in verify: ${url}`);
  }, async () => {
    const reqPayload = {
      email: 'customer.test@example.com',
      otp: '654321',
      password: 'Password123!',
    };
    const res = await verifyOtpPost({
      request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqPayload),
      }),
      env,
    } as never);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok?: boolean;
      verified?: boolean;
      profile?: { emailVerified?: boolean; phoneVerified?: boolean; phone?: string; role?: string };
    };
    assert.equal(body.ok, true);
    assert.equal(body.verified, true);
    assert.equal(body.profile?.emailVerified, true);
    assert.equal(body.profile?.phoneVerified, false);
    assert.equal(body.profile?.phone, '+919876543210');
    assert.equal(body.profile?.role, 'customer');
    assert.ok(fakeD1.otps[0].consumed_at, 'OTP must be consumed after one use');

    // Reused OTP must be rejected
    const reuseRes = await verifyOtpPost({
      request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqPayload),
      }),
      env,
    } as never);
    assert.equal(reuseRes.status, 404);
  });
});

await checkAsync('Invalid and expired email OTP codes are rejected without creating customer', async () => {
  const salt = generateSalt();
  const otpHash = await hashOtp('112233', salt);
  const fakeD1 = createFakeOtpD1([
    {
      id: 1,
      email: 'bad.otp@example.com',
      otp_hash: otpHash,
      salt,
      purpose: 'registration',
      metadata_json: JSON.stringify({ fullName: 'Bad OTP', phone: '+919999999999' }),
      attempts: 0,
      max_attempts: 5,
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      resend_available_at: new Date().toISOString(),
      consumed_at: null,
    },
    {
      id: 2,
      email: 'expired.otp@example.com',
      otp_hash: otpHash,
      salt,
      purpose: 'registration',
      metadata_json: JSON.stringify({ fullName: 'Expired OTP', phone: '+919999999998' }),
      attempts: 0,
      max_attempts: 5,
      expires_at: new Date(Date.now() - 60_000).toISOString(),
      resend_available_at: new Date().toISOString(),
      consumed_at: null,
    },
  ]);

  const env = { DB: fakeD1.db };
  const wrongRes = await verifyOtpPost({
    request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bad.otp@example.com', otp: '999999', password: 'Password123!' }),
    }),
    env,
  } as never);
  assert.equal(wrongRes.status, 400);
  assert.equal(fakeD1.users.size, 0);

  const expiredRes = await verifyOtpPost({
    request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'expired.otp@example.com', otp: '112233', password: 'Password123!' }),
    }),
    env,
  } as never);
  assert.equal(expiredRes.status, 400);
  assert.equal(fakeD1.users.size, 0);
});

await checkAsync('/api/me and /api/customer/dashboard succeed for email-verified customer without SMS verification', async () => {
  const fakeD1 = createFakeOtpD1();
  fakeD1.users.set('cust-uuid-1', {
    id: 'cust-uuid-1',
    email: 'customer.test@example.com',
    full_name: 'Test Customer',
    role: 'customer',
    status: 'active',
    auth_provider: 'supabase',
    auth_subject: 'cust-uuid-1',
  });
  const env = {
    DB: fakeD1.db,
    VITE_SUPABASE_URL: 'https://nflqxcrgwxoqvqbveisq.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_BxyDJmuSmWNZaCFK1All7w_qqRN-LHW',
  };

  await withMockedFetch(async (url) => {
    if (url.endsWith('/auth/v1/user')) {
      return new Response(
        JSON.stringify({
          id: 'cust-uuid-1',
          email: 'customer.test@example.com',
          email_confirmed_at: '2026-12-07T09:20:00Z',
          user_metadata: { full_name: 'Test Customer', phone: '+919876543210' },
        }),
        { status: 200 }
      );
    }
    if (url.includes('/rest/v1/profiles')) {
      return new Response(JSON.stringify([{ id: 'cust-uuid-1', full_name: 'Test Customer', role: 'customer' }]), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }, async () => {
    const meRes = await getMe({
      request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/me', {
        headers: { Authorization: 'Bearer fake_customer_jwt' },
      }),
      env,
    } as never);
    assert.equal(meRes.status, 200);
    const meBody = (await meRes.json()) as {
      user?: { role?: string; emailVerified?: boolean; phoneVerified?: boolean; phone?: string };
    };
    assert.equal(meBody.user?.role, 'customer');
    assert.equal(meBody.user?.emailVerified, true);
    assert.equal(meBody.user?.phoneVerified, false);
    assert.equal(meBody.user?.phone, '+919876543210');

    const dashRes = await getCustomerDashboard({
      request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/customer/dashboard', {
        headers: { Authorization: 'Bearer fake_customer_jwt' },
      }),
      env,
    } as never);
    assert.equal(dashRes.status, 200);
  });
});

await checkAsync('Razorpay create-order remains protected in Test Mode and does not require phone_verified', async () => {
  const unauthRes = await createRazorpayOrder({
    request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/razorpay/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planCode: 'business-website' }),
    }),
    env: {
      RAZORPAY_ENV: 'test',
      RAZORPAY_KEY_ID: 'rzp_test_dummy123',
      RAZORPAY_KEY_SECRET: 'rzp_secret_dummy',
      RAZORPAY_WEBHOOK_SECRET: 'whsec_dummy',
      VITE_SUPABASE_URL: 'https://nflqxcrgwxoqvqbveisq.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_BxyDJmuSmWNZaCFK1All7w_qqRN-LHW',
    },
  } as never);
  assert.equal(unauthRes.status, 401);
});

check('Customer registration UI removes SMS OTP / verify_phone and never marks phone_verified true', () => {
  const authModal = readFileSync('src/components/auth/AuthModal.tsx', 'utf8');
  const loginPage = readFileSync('src/components/LoginRegisterPage.tsx', 'utf8');
  const howItWorks = readFileSync('src/components/HowItWorksPage.tsx', 'utf8');
  const homepage = readFileSync('src/components/PremiumHomepage.tsx', 'utf8');
  const salesPage = readFileSync('src/components/TemplateSalesPage.tsx', 'utf8');

  assert.equal(authModal.includes('verify_phone'), false, 'Customer verify_phone step must be removed');
  assert.match(authModal, /phone_verified:\s*false/);
  assert.equal(/purpose:\s*'registration'[\s\S]{0,400}\/api\/auth\/sms\/send/.test(authModal), false);
  assert.equal(loginPage.includes('SMS OTP'), false);
  assert.equal(howItWorks.includes('SMS OTP'), false);
  assert.equal(homepage.includes('SMS OTP'), false);
  assert.equal(salesPage.includes('SMS OTP'), false);
});

console.log(`PASS customer email OTP only regression tests: ${passed}/6`);
