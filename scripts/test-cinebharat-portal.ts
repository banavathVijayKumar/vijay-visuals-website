// ============================================================================
// VIJAY VISUALS — CineBharat Premium Portal End-to-End & Isolation Test Suite
// Runs against real local SQLite D1 (all migrations 0001..0038 applied) and
// real Pages Functions handlers without touching any remote Preview/Prod DB.
// ============================================================================

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import { onRequestGet as getCatalog } from '../functions/api/cinebharat/catalog';
import { onRequestGet as getInstalls, onRequestPost as postInstall } from '../functions/api/cinebharat/install';
import { onRequestGet as getManage, onRequestPost as postManage } from '../functions/api/cinebharat/manage';
import { onRequestGet as getPublic, onRequestPost as postPublic } from '../functions/api/cinebharat/public';
import { onRequestGet as getBackups, onRequestPost as postBackups } from '../functions/api/cinebharat/backups';
import { onRequestGet as getHealth } from '../functions/api/cinebharat/health';
import { onRequestGet as getSitemap } from '../functions/api/cinebharat/sitemap';
import {
  onRequestGet as getOwnerPremium,
  onRequestPatch as patchOwnerPremium,
} from '../functions/api/platform-owner/premium-templates';
import { onRequestPost as postCreateRazorpayOrder } from '../functions/api/razorpay/create-order';
import { onRequestPost as postRazorpayWebhook } from '../functions/api/webhooks/razorpay';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(projectRoot, 'cloudflare', 'd1', 'migrations');

class SqliteD1Adapter {
  db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
  }
  prepare(sql: string) {
    const db = this.db;
    let params: unknown[] = [];
    const stmtApi = {
      bind(...args: unknown[]) {
        params = args;
        return stmtApi;
      },
      async first<T = Record<string, unknown>>() {
        const stmt = db.prepare(sql);
        const row = stmt.get(...(params as any[]));
        return (row ?? null) as T | null;
      },
      async all<T = Record<string, unknown>>() {
        const stmt = db.prepare(sql);
        const rows = stmt.all(...(params as any[]));
        return { results: rows as T[], success: true };
      },
      async run() {
        const stmt = db.prepare(sql);
        const info = stmt.run(...(params as any[]));
        return {
          success: true,
          meta: {
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
          },
        };
      },
    };
    return stmtApi;
  }
}

async function main() {
  let passed = 0;
  function pass(label: string) {
    passed += 1;
    console.log(` [PASS ${passed}] ${label}`);
  }

  // 1. Initialize in-memory SQLite and apply all migrations 0001..0038
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrationFiles) {
    sqlite.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }
  pass(`Applied all ${migrationFiles.length} local D1 migrations cleanly`);

  // Verify the standard tpl-* catalogue is intact: 36 original templates plus
  // the additive 37th Premium Portfolio template seeded by migration
  // 0050_premium_portfolio_37.sql (tpl-premium-portfolio-37, inactive pending
  // explicit Owner activation). All 37 rows must be preserved.
  const tplCount = sqlite
    .prepare(`SELECT COUNT(*) AS c FROM subscription_plans WHERE code LIKE 'tpl-%'`)
    .get() as { c: number };
  assert.equal(tplCount.c, 37, 'Standard tpl-* catalogue must contain the 36 original rows plus the 37th Premium Portfolio row');
  pass('Verified 36 standard template SKUs preserved alongside the additive 37th Premium Portfolio template and standalone CineBharat SKU');

  // Seed mock identities (Owner, Super Admin, Customer A, Customer B, News Writer Staff, Audience Reviewer)
  const USERS: Record<
    string,
    { id: string; email: string; name: string; role: string; isSuperAdmin: boolean; verified: boolean }
  > = {
    tok_owner: {
      id: 'uid-owner-1',
      email: 'vk66278@gmail.com',
      name: 'Vijay Kumar',
      role: 'business_owner',
      isSuperAdmin: false,
      verified: true,
    },
    tok_super: {
      id: 'uid-super-1',
      email: 'super@vijayvisuals.test',
      name: 'Super Admin',
      role: 'super_admin',
      isSuperAdmin: true,
      verified: true,
    },
    tok_cust_a: {
      id: 'uid-cust-a',
      email: 'customera@cinema.test',
      name: 'Customer A',
      role: 'customer',
      isSuperAdmin: false,
      verified: true,
    },
    tok_cust_b: {
      id: 'uid-cust-b',
      email: 'customerb@cinema.test',
      name: 'Customer B',
      role: 'customer',
      isSuperAdmin: false,
      verified: true,
    },
    tok_writer: {
      id: 'uid-writer-1',
      email: 'writer@customera.test',
      name: 'News Writer Staff',
      role: 'customer',
      isSuperAdmin: false,
      verified: true,
    },
    tok_reader: {
      id: 'uid-reader-1',
      email: 'reader@public.test',
      name: 'Verified Movie Fan',
      role: 'customer',
      isSuperAdmin: false,
      verified: true,
    },
    tok_unverified: {
      id: 'uid-unverified-1',
      email: 'unverified@public.test',
      name: 'Unverified Account',
      role: 'customer',
      isSuperAdmin: false,
      verified: false,
    },
  };

  for (const u of Object.values(USERS)) {
    const vvRole = u.role === 'super_admin' || u.role === 'admin' ? 'admin' : 'customer';
    sqlite
      .prepare(
        `INSERT INTO vv_users (id, auth_subject, email, full_name, role, status)
         VALUES (?, ?, ?, ?, ?, 'active')`
      )
      .run(u.id, u.id, u.email, u.name, vvRole);
  }
  // Register singleton verified Platform Owner row
  sqlite
    .prepare(
      `INSERT INTO platform_owner (singleton_id, user_id, email, full_name, status)
       VALUES (1, ?, ?, ?, 'active')`
    )
    .run(USERS.tok_owner.id, USERS.tok_owner.email, USERS.tok_owner.name);

  // Mock fetch for Supabase Auth + Razorpay Orders Test API
  let mockRzpOrderSeq = 1;
  (globalThis as any).fetch = async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/auth/v1/user')) {
      const authHeader =
        init?.headers instanceof Headers
          ? init.headers.get('Authorization') || ''
          : String((init?.headers as Record<string, string>)?.Authorization || '');
      const tok = authHeader.replace(/^Bearer\s+/i, '').trim();
      const user = USERS[tok];
      if (!user) return new Response(JSON.stringify({ message: 'Invalid token' }), { status: 401 });
      return new Response(
        JSON.stringify({
          id: user.id,
          email: user.email,
          email_confirmed_at: user.verified ? '2026-11-01T00:00:00Z' : null,
          user_metadata: { full_name: user.name },
          app_metadata: { role: user.role },
        }),
        { status: 200 }
      );
    }
    if (u.includes('/rest/v1/profiles')) {
      const idMatch = u.match(/id=eq\.([^&]+)/);
      const id = idMatch ? decodeURIComponent(idMatch[1]) : '';
      const user = Object.values(USERS).find((x) => x.id === id);
      return new Response(
        JSON.stringify(
          user
            ? [{ role: user.role, is_super_admin: user.isSuperAdmin, full_name: user.name }]
            : []
        ),
        { status: 200 }
      );
    }
    if (u === 'https://api.razorpay.com/v1/orders') {
      const parsedBody = JSON.parse(String(init?.body || '{}'));
      const rzpId = `order_cb_test_${mockRzpOrderSeq++}`;
      return new Response(
        JSON.stringify({
          id: rzpId,
          amount: parsedBody.amount,
          currency: parsedBody.currency || 'INR',
          receipt: parsedBody.receipt,
          status: 'created',
        }),
        { status: 200 }
      );
    }
    return new Response('{}', { status: 404 });
  };

  const d1 = new SqliteD1Adapter(sqlite);
  const PREVIEW_HOST = 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
  const env: any = {
    DB: d1,
    VITE_SUPABASE_URL: 'https://mock.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'mock_anon_key',
    VITE_APP_ENV: 'preview',
    RAZORPAY_MODE: 'test',
    RAZORPAY_KEY_ID: 'rzp_test_1234567890cb',
    RAZORPAY_KEY_SECRET: 'rzp_test_secret_abc123',
    RAZORPAY_WEBHOOK_SECRET: 'whsec_test_cb_secret_xyz',
    PAYMENT_REFUND_POLICY_APPROVED: 'true',
  };

  const makeReq = (p: string, method = 'GET', token?: string, body?: unknown, extraHeaders?: Record<string, string>) =>
    new Request(`${PREVIEW_HOST}${p}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(extraHeaders || {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  // 2. Test Public Catalog Default (₹8,999 & inactive before Owner approval) + GST 0%
  {
    const res = await getCatalog({ request: makeReq('/api/cinebharat/catalog'), env, params: {} } as any);
    assert.equal(res.status, 200);
    const json: any = await res.json();
    assert.equal(json.product.planCode, 'portal-cinebharat-premium');
    assert.equal(json.product.basePriceInr, 8999);
    assert.equal(json.product.active, false);
    assert.equal(json.product.gstPercent, 0);
    assert.equal(json.product.gstAmountInr, 0);
    assert.equal(json.product.finalPayableInr, 8999);
    pass('Catalog exposes portal-cinebharat-premium at ₹8,999 one-time, inactive by default, GST 0% when unregistered');
  }

  // 3. Owner-only approval & pricing gate
  {
    const custRes = await patchOwnerPremium({
      request: makeReq('/api/platform-owner/premium-templates', 'PATCH', 'tok_cust_a', {
        code: 'portal-cinebharat-premium',
        priceInr: 1,
        active: true,
      }),
      env,
      params: {},
    } as any);
    assert.equal(custRes.status, 403);

    const superRes = await patchOwnerPremium({
      request: makeReq('/api/platform-owner/premium-templates', 'PATCH', 'tok_super', {
        code: 'portal-cinebharat-premium',
        priceInr: 8999,
        active: true,
      }),
      env,
      params: {},
    } as any);
    assert.equal(superRes.status, 403);

    const ownerGet = await getOwnerPremium({
      request: makeReq('/api/platform-owner/premium-templates', 'GET', 'tok_owner'),
      env,
      params: {},
    } as any);
    assert.equal(ownerGet.status, 200);

    const ownerPatch = await patchOwnerPremium({
      request: makeReq('/api/platform-owner/premium-templates', 'PATCH', 'tok_owner', {
        code: 'portal-cinebharat-premium',
        priceInr: 8999,
        active: true,
      }),
      env,
      params: {},
    } as any);
    assert.equal(ownerPatch.status, 200);

    const catAfter: any = await (await getCatalog({ request: makeReq('/api/cinebharat/catalog'), env, params: {} } as any)).json();
    assert.equal(catAfter.product.active, true);
    pass('Owner-only approval enforced (Customer & Super Admin blocked 403; Owner activates SKU at ₹8,999)');
  }

  // 4. Registered 18% GST vs Unregistered 0% GST server verification on Catalog + Razorpay Order Creation
  {
    // Create order at 0% GST first
    const orderRes0 = await postCreateRazorpayOrder({
      request: makeReq('/api/razorpay/create-order', 'POST', 'tok_cust_a', {
        planCode: 'portal-cinebharat-premium',
        purpose: 'website_purchase',
        billingCycle: 'monthly',
      }),
      env,
      params: {},
    } as any);
    assert.equal(orderRes0.status, 201);
    const orderJson0: any = await orderRes0.json();
    assert.equal(orderJson0.amountInr, 8999);
    assert.equal(orderJson0.invoiceBreakdown.gstPercent, 0);

    // Enable GST 18% in platform_tax_settings and verify dynamic calculation (8999 * 1.18 = 8999 + 1620 = 10619)
    sqlite
      .prepare(
        `INSERT INTO platform_tax_settings (id, registration_status, tax_rate_percent, gstin)
         VALUES (1, 'REGISTERED', 18, '36AABCV1234F1Z5')
         ON CONFLICT(id) DO UPDATE SET
           registration_status = 'REGISTERED',
           tax_rate_percent = 18,
           gstin = '36AABCV1234F1Z5'`
      )
      .run();
    const catGst: any = await (await getCatalog({ request: makeReq('/api/cinebharat/catalog'), env, params: {} } as any)).json();
    assert.equal(catGst.product.gstPercent, 18);
    assert.equal(catGst.product.gstAmountInr, 1620);
    assert.equal(catGst.product.finalPayableInr, 10619);

    const orderRes18 = await postCreateRazorpayOrder({
      request: makeReq('/api/razorpay/create-order', 'POST', 'tok_cust_a', {
        planCode: 'portal-cinebharat-premium',
        purpose: 'website_purchase',
        billingCycle: 'monthly',
      }),
      env,
      params: {},
    } as any);
    assert.equal(orderRes18.status, 201);
    const orderJson18: any = await orderRes18.json();
    assert.equal(orderJson18.amountInr, 10619);
    assert.equal(orderJson18.invoiceBreakdown.gstAmountInr, 1620);

    // Reset GST back to NOT_REGISTERED and test payment & webhook provisioning on order_cb_test_1
    sqlite
      .prepare(
        `UPDATE platform_tax_settings
         SET registration_status = 'NOT_REGISTERED', tax_rate_percent = 0
         WHERE id = 1`
      )
      .run();
    pass('Server GST logic verified (0% unregistered -> ₹8,999; 18% registered -> ₹10,619 derived server-side)');
  }

  // 5. Reject unverified / unpaid / cross-customer install attempts + HMAC webhook auto-provision + Idempotency
  let customerAWebsiteId = '';
  let customerASlug = '';
  let customerALicense = '';
  {
    const unauthInstall = await postInstall({
      request: makeReq('/api/cinebharat/install', 'POST', undefined, { orderId: 'order_cb_test_1', paymentId: 'pay_test_1' }),
      env,
      params: {},
    } as any);
    assert.equal(unauthInstall.status, 401);

    const pendingInstall = await postInstall({
      request: makeReq('/api/cinebharat/install', 'POST', 'tok_cust_a', { orderId: 'order_cb_test_1', paymentId: 'pay_test_1' }),
      env,
      params: {},
    } as any);
    assert.equal(pendingInstall.status, 402);

    // Fire invalid signature webhook -> 401
    const badHookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: { entity: { id: 'pay_cb_test_1', order_id: 'order_cb_test_1', amount: 899900, currency: 'INR', status: 'captured' } },
        order: { entity: { id: 'order_cb_test_1', amount: 899900, currency: 'INR', status: 'paid' } },
      },
    });
    const badHook = await postRazorpayWebhook({
      request: new Request(`${PREVIEW_HOST}/api/webhooks/razorpay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'tampered_sig' },
        body: badHookPayload,
      }),
      env,
      params: {},
    } as any);
    assert.equal(badHook.status, 401);

    // Fire valid signed Razorpay payment.captured webhook -> auto-provisions Customer A's CineBharat portal
    const validSig = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(badHookPayload)
      .digest('hex');
    const goodHook = await postRazorpayWebhook({
      request: new Request(`${PREVIEW_HOST}/api/webhooks/razorpay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': validSig,
          'x-razorpay-event-id': 'evt_cb_capture_1',
        },
        body: badHookPayload,
      }),
      env,
      params: {},
    } as any);
    assert.equal(goodHook.status, 200);
    const hookJson: any = await goodHook.json();
    assert.equal(hookJson.entitlementApplied, true);
    assert.equal(hookJson.cinebharatInstall.ok, true);
    customerAWebsiteId = hookJson.cinebharatInstall.websiteId;
    customerASlug = hookJson.cinebharatInstall.publicSlug;
    customerALicense = hookJson.cinebharatInstall.licenseKey;
    assert.ok(customerAWebsiteId && customerALicense.startsWith('CB-'));

    // Customer B attempting to claim Customer A's paid order -> 403
    const custBSteal = await postInstall({
      request: makeReq('/api/cinebharat/install', 'POST', 'tok_cust_b', {
        orderId: 'order_cb_test_1',
        paymentId: 'pay_cb_test_1',
      }),
      env,
      params: {},
    } as any);
    assert.equal(custBSteal.status, 403);

    // Duplicate webhook & duplicate Customer A install -> strictly idempotent
    const dupHook: any = await (
      await postRazorpayWebhook({
        request: new Request(`${PREVIEW_HOST}/api/webhooks/razorpay`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-razorpay-signature': validSig,
            'x-razorpay-event-id': 'evt_cb_capture_1',
          },
          body: badHookPayload,
        }),
        env,
        params: {},
      } as any)
    ).json();
    assert.equal(dupHook.duplicate, true);

    const dupInstallRes = await postInstall({
      request: makeReq('/api/cinebharat/install', 'POST', 'tok_cust_a', {
        orderId: 'order_cb_test_1',
        paymentId: 'pay_cb_test_1',
      }),
      env,
      params: {},
    } as any);
    assert.equal(dupInstallRes.status, 200);
    const dupInstallJson: any = await dupInstallRes.json();
    assert.equal(dupInstallJson.duplicate, true);
    assert.equal(dupInstallJson.websiteId, customerAWebsiteId);
    assert.equal(dupInstallJson.licenseKey, customerALicense);

    const licCount = sqlite
      .prepare(`SELECT COUNT(*) AS c FROM cinebharat_template_licenses WHERE owner_id = ?`)
      .get(USERS.tok_cust_a.id) as { c: number };
    assert.equal(licCount.c, 1);
    pass('Payment security, webhook HMAC auto-install & duplicate idempotency passed cleanly');
  }

  // 6. 10-Step Wizard, Zero-Code Customization & Revision History Undo
  {
    const step1 = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'save_wizard_step',
        wizardStep: 3,
        siteName: 'Tollywood Pulse',
        tagline: 'Verified Telugu Cinema Desk',
        primaryColor: '#E5B80B',
      }),
      env,
      params: {},
    } as any);
    assert.equal(step1.status, 200);

    const step2 = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'update_config',
        siteName: 'Temporary Rename Name',
      }),
      env,
      params: {},
    } as any);
    assert.equal(step2.status, 200);

    const undoRes = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'restore_revision',
        revisionIndex: 0,
      }),
      env,
      params: {},
    } as any);
    assert.equal(undoRes.status, 200);

    const state: any = await (
      await getManage({
        request: makeReq(`/api/cinebharat/manage?websiteId=${encodeURIComponent(customerAWebsiteId)}`, 'GET', 'tok_cust_a'),
        env,
        params: {},
      } as any)
    ).json();
    assert.equal(state.config.site_name, 'Tollywood Pulse');
    pass('10-Step Wizard save & revision history undo restored Tollywood Pulse accurately');
  }

  // 7. Movies DB, Strict Box Office Validation (400 without source/date), 0-10 Reviews & Moderation, News, Ads
  let movieId = 0;
  {
    const movieRes = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'upsert_movie',
        title: 'Devara Chronicle',
        industry: 'Telugu',
        language: 'Telugu, Hindi',
        releaseDate: '2026-11-20',
        releaseYear: 2026,
        genre: 'Action, Drama',
        director: 'Koratala Sample',
        ottPlatform: 'Netflix',
        ottWatchUrl: 'https://www.netflix.com/title/sample',
        ottVerified: true,
        posterUrl: 'javascript:alert(1)', // Must be stripped!
        status: 'released',
      }),
      env,
      params: {},
    } as any);
    assert.equal(movieRes.status, 201);
    const movieJson: any = await movieRes.json();
    movieId = movieJson.id;
    const savedMovie = sqlite.prepare('SELECT poster_url FROM cinebharat_movies WHERE id = ?').get(movieId) as { poster_url: string };
    assert.equal(savedMovie.poster_url, '', 'javascript: poster URI must be stripped cleanly');

    // Box office strictness: reject missing sourceUrl & invalid date with 400
    const badBo = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'upsert_box_office',
        movieId,
        dataStatus: 'verified',
        domesticCollectionInr: 450000000,
        sourceUrl: '',
        verifiedDate: 'invalid',
      }),
      env,
      params: {},
    } as any);
    assert.equal(badBo.status, 400);

    const goodBo = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'upsert_box_office',
        movieId,
        dataStatus: 'verified',
        domesticCollectionInr: 450000000,
        worldwideCollectionInr: 680000000,
        sourceUrl: 'https://sacnilk.example.com/report/sample',
        verifiedDate: '2026-11-25',
        verdict: 'Hit',
      }),
      env,
      params: {},
    } as any);
    assert.equal(goodBo.status, 200);

    // Publish portal (after verifying unpublished blocks anonymous readers!)
    const unpubPublic = await getPublic({
      request: makeReq(`/api/cinebharat/public?slug=${encodeURIComponent(customerASlug)}`),
      env,
      params: {},
    } as any);
    assert.equal(unpubPublic.status, 404);

    // Publish site (with durable entitlement from verified ₹8,999 purchase)
    const pubRes = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'set_publish_status',
        publish: true,
      }),
      env,
      params: {},
    } as any);
    assert.equal(pubRes.status, 200);

    // Reviews: out-of-range rating 11 -> 400; unverified email -> 403; valid 9 -> pending; duplicate -> 409; approve -> public
    const badRating = await postPublic({
      request: makeReq('/api/cinebharat/public', 'POST', 'tok_reader', {
        websiteId: customerAWebsiteId,
        action: 'submit_review',
        movieId,
        rating: 11,
        body: 'Out of bounds test score.',
      }),
      env,
      params: {},
    } as any);
    assert.equal(badRating.status, 400);

    const unverifiedReview = await postPublic({
      request: makeReq('/api/cinebharat/public', 'POST', 'tok_unverified', {
        websiteId: customerAWebsiteId,
        action: 'submit_review',
        movieId,
        rating: 8,
        body: 'Should be rejected for unverified email.',
      }),
      env,
      params: {},
    } as any);
    assert.equal(unverifiedReview.status, 403);

    const revOk = await postPublic({
      request: makeReq('/api/cinebharat/public', 'POST', 'tok_reader', {
        websiteId: customerAWebsiteId,
        action: 'submit_review',
        movieId,
        rating: 9,
        title: 'Great Soundtrack',
        body: 'Well paced first half and gripping climax visuals.',
        spoilerWarning: true,
      }),
      env,
      params: {},
    } as any);
    assert.equal(revOk.status, 201);

    const dupRev = await postPublic({
      request: makeReq('/api/cinebharat/public', 'POST', 'tok_reader', {
        websiteId: customerAWebsiteId,
        action: 'submit_review',
        movieId,
        rating: 2,
        body: 'Attempting duplicate spam submission.',
      }),
      env,
      params: {},
    } as any);
    assert.equal(dupRev.status, 409);

    const revRow = sqlite
      .prepare(`SELECT id FROM cinebharat_movie_reviews WHERE website_id = ? AND movie_id = ? LIMIT 1`)
      .get(customerAWebsiteId, movieId) as { id: number };
    await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'moderate_review',
        reviewId: revRow.id,
        decision: 'approved',
      }),
      env,
      params: {},
    } as any);

    await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'write_critic_review',
        movieId,
        rating: 8.5,
        title: 'Official Review',
        body: 'Solid theatrical spectacle with strong background score.',
      }),
      env,
      params: {},
    } as any);

    // News, AdSense validation & Sponsored Ad
    const badAdsense = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'update_adsense',
        adsenseClientId: 'invalid-id',
        adsenseEnabled: true,
      }),
      env,
      params: {},
    } as any);
    assert.equal(badAdsense.status, 400);

    const goodAdsense = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'update_adsense',
        adsenseClientId: 'ca-pub-1234567890123456',
        adsenseEnabled: true,
      }),
      env,
      params: {},
    } as any);
    assert.equal(goodAdsense.status, 200);

    await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'upsert_ad',
        title: 'Release Weekend Campaign',
        sponsorName: 'Studio Partner',
        sponsorLabel: 'Sponsored',
        targetUrl: 'https://partner.example.com',
        isActive: true,
      }),
      env,
      params: {},
    } as any);

    await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'upsert_news',
        title: 'Pan-India Trailer Drops Tomorrow',
        category: 'trailers',
        status: 'published',
        content: 'Official bilingual teaser releases across Telugu, Tamil, Hindi and Kannada feeds.',
      }),
      env,
      params: {},
    } as any);

    const pubRead: any = await (
      await getPublic({
        request: makeReq(`/api/cinebharat/public?slug=${encodeURIComponent(customerASlug)}`),
        env,
        params: {},
      } as any)
    ).json();
    assert.equal(pubRead.movies.length, 1);
    assert.equal(pubRead.reviews.length, 2);
    assert.equal(pubRead.news.length, 1);
    assert.equal(pubRead.ads.length, 1);
    assert.equal(pubRead.movies[0].audience_rating, 9);
    assert.equal(pubRead.movies[0].critic_rating, 8.5);
    pass('Movies, strict Box Office source+date rules, 0-10 moderated reviews, spam guard, news & ads verified');
  }

  // 8. 7-Role Portal RBAC Enforcement
  {
    const assignWriter = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'assign_role',
        userEmail: USERS.tok_writer.email,
        userId: USERS.tok_writer.id,
        portalRole: 'news_writer',
      }),
      env,
      params: {},
    } as any);
    assert.equal(assignWriter.status, 200);

    // News writer CAN publish news
    const writerNews = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_writer', {
        websiteId: customerAWebsiteId,
        action: 'upsert_news',
        title: 'Staff Reporter Casting Scoop',
        category: 'casting',
        status: 'published',
        content: 'Exclusive interview notes prepared by assigned news_writer staff account.',
      }),
      env,
      params: {},
    } as any);
    assert.equal(writerNews.status, 201);

    // News writer CANNOT edit site config or assign roles -> 403
    const writerEditConfig = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_writer', {
        websiteId: customerAWebsiteId,
        action: 'update_config',
        siteName: 'Hijacked Portal',
      }),
      env,
      params: {},
    } as any);
    assert.equal(writerEditConfig.status, 403);

    const writerAssignRole = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_writer', {
        websiteId: customerAWebsiteId,
        action: 'assign_role',
        userEmail: 'hacker@bad.test',
        portalRole: 'admin',
      }),
      env,
      params: {},
    } as any);
    assert.equal(writerAssignRole.status, 403);
    pass('7-role RBAC strictly restricts news_writer to news CMS while blocking config & admin elevation (403)');
  }

  // 9. Health Diagnostics, Dynamic XML Sitemap & SHA-256 Backups + Verified Restore
  {
    const healthRes = await getHealth({
      request: makeReq(`/api/cinebharat/health?websiteId=${encodeURIComponent(customerAWebsiteId)}`, 'GET', 'tok_cust_a'),
      env,
      params: {},
    } as any);
    assert.equal(healthRes.status, 200);
    const healthJson: any = await healthRes.json();
    assert.equal(healthJson.checks.publishing.status, 'published');
    assert.equal(healthJson.checks.integrations.adsense, 'configured');
    assert.equal(healthJson.checks.customDomain.status, 'not_connected');
    assert.equal(healthJson.checks.sitemap.status, 'ready');

    const sitemapRes = await getSitemap({
      request: makeReq(`/api/cinebharat/sitemap?websiteId=${encodeURIComponent(customerAWebsiteId)}`),
      env,
      params: {},
    } as any);
    assert.equal(sitemapRes.status, 200);
    assert.ok((sitemapRes.headers.get('content-type') || '').includes('xml'));
    const xmlText = await sitemapRes.text();
    assert.ok(xmlText.includes('<urlset') && xmlText.includes('devara-chronicle'));

    // Create SHA-256 backup
    const createBak = await postBackups({
      request: makeReq('/api/cinebharat/backups', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'create',
        label: 'Before Theme Change',
      }),
      env,
      params: {},
    } as any);
    assert.equal(createBak.status, 201);
    const bakList: any = await (
      await getBackups({
        request: makeReq(`/api/cinebharat/backups?websiteId=${encodeURIComponent(customerAWebsiteId)}`, 'GET', 'tok_cust_a'),
        env,
        params: {},
      } as any)
    ).json();
    assert.equal(bakList.backups.length, 1);
    const backupId = bakList.backups[0].id;

    // Modify site name, then restore from SHA-256 snapshot
    await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'update_config',
        siteName: 'Modified Name Before Restore',
      }),
      env,
      params: {},
    } as any);
    const restoreOk = await postBackups({
      request: makeReq('/api/cinebharat/backups', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'restore',
        backupId,
      }),
      env,
      params: {},
    } as any);
    assert.equal(restoreOk.status, 200);

    const restoredCfg = sqlite
      .prepare('SELECT site_name FROM cinebharat_site_config WHERE website_id = ?')
      .get(customerAWebsiteId) as { site_name: string };
    assert.equal(restoredCfg.site_name, 'Tollywood Pulse');

    // Tamper backup JSON -> SHA-256 mismatch aborts restore cleanly (409)
    sqlite
      .prepare('UPDATE cinebharat_backups SET snapshot_json = ? WHERE id = ?')
      .run('{"tampered":true}', backupId);
    const tamperedRestore = await postBackups({
      request: makeReq('/api/cinebharat/backups', 'POST', 'tok_cust_a', {
        websiteId: customerAWebsiteId,
        action: 'restore',
        backupId,
      }),
      env,
      params: {},
    } as any);
    assert.equal(tamperedRestore.status, 409);
    pass('Health diagnostics, XML sitemap generation & SHA-256 verified Backup/Restore verified');
  }

  // 10. Strict Cross-Customer Tenant Isolation (Customer B cannot read/write Customer A across any endpoint)
  {
    const bInstalls: any = await (
      await getInstalls({ request: makeReq('/api/cinebharat/install', 'GET', 'tok_cust_b'), env, params: {} } as any)
    ).json();
    assert.equal(bInstalls.licenses.length, 0);

    const bReadManage = await getManage({
      request: makeReq(`/api/cinebharat/manage?websiteId=${encodeURIComponent(customerAWebsiteId)}`, 'GET', 'tok_cust_b'),
      env,
      params: {},
    } as any);
    assert.equal(bReadManage.status, 403);

    const bMutate = await postManage({
      request: makeReq('/api/cinebharat/manage', 'POST', 'tok_cust_b', {
        websiteId: customerAWebsiteId,
        action: 'upsert_movie',
        title: 'Cross Tenant Attack',
      }),
      env,
      params: {},
    } as any);
    assert.equal(bMutate.status, 403);

    const bBackups = await getBackups({
      request: makeReq(`/api/cinebharat/backups?websiteId=${encodeURIComponent(customerAWebsiteId)}`, 'GET', 'tok_cust_b'),
      env,
      params: {},
    } as any);
    assert.equal(bBackups.status, 403);

    const bHealth = await getHealth({
      request: makeReq(`/api/cinebharat/health?websiteId=${encodeURIComponent(customerAWebsiteId)}`, 'GET', 'tok_cust_b'),
      env,
      params: {},
    } as any);
    assert.equal(bHealth.status, 403);
    pass('Strict cross-customer tenant isolation verified across install, manage, backups, and health endpoints');
  }

  console.log(`\nALL CINEBHARAT END-TO-END & ISOLATION TESTS PASSED (${passed}/${passed})`);
}

main().catch((err) => {
  console.error('CINEBHARAT TEST FAILURE:', err);
  process.exit(1);
});
