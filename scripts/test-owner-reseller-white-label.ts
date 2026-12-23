// ============================================================================
// OWNER WEBSITE RESELLER & WHITE-LABEL BUSINESS SYSTEM — REGRESSION TESTS
// Uses real in-memory SQLite + ALL D1 migrations (0001..0061) and real Pages
// Functions handlers. No real network calls, no remote DB mutations, no secrets.
// ============================================================================

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  onRequestGet as resellerStudioGet,
  onRequestPost as resellerStudioPost,
  onRequestPatch as resellerStudioPatch,
} from '../functions/api/platform-owner/reseller-studio.ts';
import { onRequestPatch as tenantPatch } from '../functions/api/tenants/[slug].ts';
import { onRequestPost as publishSitePost } from '../functions/api/sites/publish.ts';
import { onRequestGet as customerDashboardGet } from '../functions/api/customer/dashboard.ts';
import { onRequestGet as meGet } from '../functions/api/me.ts';
import { onRequestPost as razorpayCreateOrderPost } from '../functions/api/razorpay/create-order.ts';
import { onRequestPost as razorpayWebhookPost } from '../functions/api/webhooks/razorpay.ts';
import {
  onRequestGet as offlinePaymentsGet,
  onRequestPost as offlinePaymentsPost,
} from '../functions/api/platform-owner/offline-payments.ts';
import { onRequestPatch as offlinePaymentIdPatch } from '../functions/api/platform-owner/offline-payments/[id].ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const migrationsDir = path.join(projectRoot, 'cloudflare', 'd1', 'migrations');

const OWNER_UUID = '33d01166-324a-42ea-9744-077e26fe48d5';
const OWNER_EMAIL = 'vk66278@gmail.com';
const CUST_A_UUID = 'a1b2c3d4-1111-4111-8111-a1b2c3d4e5f6';
const CUST_A_EMAIL = 'alpha.resale@example.com';
const CUST_B_UUID = 'b2c3d4e5-2222-4222-8222-b2c3d4e5f6a7';
const CUST_B_EMAIL = 'beta.isolated@example.com';

const PREVIEW_ORIGIN = 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
const TEST_RZP_WEBHOOK_SECRET = 'test_webhook_secret_vv_reseller_9911';

class SqliteD1Statement {
  private params: unknown[] = [];
  constructor(private sqlite: DatabaseSync, private sql: string) {}
  bind(...params: unknown[]) {
    this.params = params.map((v) => (v === undefined ? null : v));
    return this;
  }
  async first<T = Record<string, unknown>>(col?: string): Promise<T | null> {
    const stmt = this.sqlite.prepare(this.sql);
    const row = stmt.get(...(this.params as any[])) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (col) return (row[col] as T) ?? null;
    return row as T;
  }
  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> {
    const stmt = this.sqlite.prepare(this.sql);
    const rows = stmt.all(...(this.params as any[])) as T[];
    return { results: rows, success: true };
  }
  async run(): Promise<{ success: boolean; meta: { changes: number; last_row_id: number } }> {
    const stmt = this.sqlite.prepare(this.sql);
    const info = stmt.run(...(this.params as any[]));
    return {
      success: true,
      meta: {
        changes: Number(info.changes || 0),
        last_row_id: Number(info.lastInsertRowid || 0),
      },
    };
  }
}

class SqliteD1Wrapper {
  constructor(public sqlite: DatabaseSync) {}
  prepare(sql: string) {
    return new SqliteD1Statement(this.sqlite, sql);
  }
  async batch(statements: SqliteD1Statement[]) {
    const out = [];
    for (const s of statements) out.push(await s.run());
    return out;
  }
  async exec(sql: string) {
    this.sqlite.exec(sql);
  }
}

function buildFreshDatabase(): { sqlite: DatabaseSync; d1: any } {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    sqlite.exec(sql);
  }

  sqlite
    .prepare(
      `INSERT OR IGNORE INTO platform_owner (singleton_id, user_id, email, full_name, status)
       VALUES (1, ?, ?, 'Vijay kumar Banavath', 'active')`
    )
    .run(OWNER_UUID, OWNER_EMAIL);

  const insertUser = sqlite.prepare(
    `INSERT OR IGNORE INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status)
     VALUES (?, 'supabase', ?, ?, ?, ?, 'active')`
  );
  insertUser.run(OWNER_UUID, OWNER_UUID, OWNER_EMAIL, 'Vijay kumar Banavath', 'admin');
  insertUser.run(CUST_A_UUID, CUST_A_UUID, CUST_A_EMAIL, 'Alpha Foods', 'customer');
  insertUser.run(CUST_B_UUID, CUST_B_UUID, CUST_B_EMAIL, 'Beta Textiles', 'customer');

  return { sqlite, d1: new SqliteD1Wrapper(sqlite) };
}

function makeFakeJwt(sub: string, email: string): string {
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(
    JSON.stringify({ sub, email, exp: Math.floor(Date.now() / 1000) + 3600 })
  ).toString('base64url');
  return `${h}.${p}.sig`;
}

function authedRequest(urlPath: string, token: string | null, method = 'GET', body?: unknown): Request {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request(`${PREVIEW_ORIGIN}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function signWebhook(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

async function runTests() {
  const originalFetch = globalThis.fetch;
  const ownerToken = makeFakeJwt(OWNER_UUID, OWNER_EMAIL);
  const custAToken = makeFakeJwt(CUST_A_UUID, CUST_A_EMAIL);
  const custBToken = makeFakeJwt(CUST_B_UUID, CUST_B_EMAIL);

  const usersByToken: Record<string, { id: string; email: string }> = {
    [ownerToken]: { id: OWNER_UUID, email: OWNER_EMAIL },
    [custAToken]: { id: CUST_A_UUID, email: CUST_A_EMAIL },
    [custBToken]: { id: CUST_B_UUID, email: CUST_B_EMAIL },
  };

  let createdRzpOrders = 0;

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (url.includes('/auth/v1/user')) {
      const authHeader =
        (init?.headers as Record<string, string> | undefined)?.Authorization ||
        (input instanceof Request ? input.headers.get('Authorization') : '') ||
        '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      const user = usersByToken[token];
      if (!user) {
        return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
      }
      return new Response(
        JSON.stringify({
          id: user.id,
          email: user.email,
          email_confirmed_at: '2026-11-01T00:00:00Z',
          user_metadata: { email_verified: true, full_name: user.email },
          app_metadata: { provider: 'email' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.includes('https://api.razorpay.com/v1/orders')) {
      createdRzpOrders += 1;
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : {};
      return new Response(
        JSON.stringify({
          id: `order_RESALE_${createdRzpOrders}`,
          entity: 'order',
          amount: parsedBody.amount,
          currency: parsedBody.currency || 'INR',
          receipt: parsedBody.receipt,
          status: 'created',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.includes('cloudflare-dns.com')) {
      return new Response(JSON.stringify({ Status: 0, Answer: [{ data: '198.51.100.42' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'unexpected upstream fetch in unit test' }), { status: 500 });
  };

  try {
    const { sqlite, d1 } = buildFreshDatabase();
    const env: any = {
      DB: d1,
      SUPABASE_URL: 'https://nflqxcrgwxoqvqbveisq.supabase.co',
      SUPABASE_ANON_KEY: 'sb_publishable_BxyDJmuSmWNZaCFK1All7w_qqRN-LHW',
      PLATFORM_OWNER_EMAIL: OWNER_EMAIL,
      PLATFORM_OWNER_USER_ID: OWNER_UUID,
      RAZORPAY_KEY_ID: 'rzp_test_demoKey123456',
      RAZORPAY_KEY_SECRET: 'testSecret123456',
      RAZORPAY_WEBHOOK_SECRET: TEST_RZP_WEBHOOK_SECRET,
      RAZORPAY_ENVIRONMENT: 'test',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
      PREVIEW_HOSTNAME: 'preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev',
    };

    const ctx = (request: Request, params: Record<string, string> = {}) => ({
      request,
      env,
      params,
      waitUntil: () => {},
      next: async () => new Response('ok'),
      data: {},
    });

    // 1. Strict requireOwner access gate
    const unauthRes = await resellerStudioGet(ctx(authedRequest('/api/platform-owner/reseller-studio', null)) as any);
    assert.equal(unauthRes.status, 401, 'Unauthenticated request must fail with 401');

    const custDeniedRes = await resellerStudioGet(
      ctx(authedRequest('/api/platform-owner/reseller-studio', custAToken)) as any
    );
    assert.equal(custDeniedRes.status, 403, 'Customer must be denied Platform Owner reseller studio');

    const ownerControlRes = await resellerStudioGet(
      ctx(authedRequest('/api/platform-owner/reseller-studio', ownerToken)) as any
    );
    assert.equal(ownerControlRes.status, 200);
    const controlData = (await ownerControlRes.json()) as any;
    assert.ok(controlData.templates.length >= 49, 'Reseller studio must expose all 49 templates');

    // 2. Owner creates a new D1 customer account + selects existing customer
    const createCustRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'create_customer_account',
          email: 'gamma.client@example.com',
          fullName: 'Gamma Jewellers',
          phone: '9876543210',
        })
      ) as any
    );
    assert.equal(createCustRes.status, 201);
    const createCustJson = (await createCustRes.json()) as any;
    assert.equal(createCustJson.customer.email, 'gamma.client@example.com');

    // 3. Owner creates a customer website for Customer A using one of the 49 templates + custom pricing
    const createSiteRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'create_customer_website',
          customerId: CUST_A_UUID,
          businessName: 'Alpha Fresh Mart',
          slug: 'alpha-fresh-mart',
          templateId: 'grocery-store',
          packageName: 'Custom Grocery Reseller Suite',
          billingCycle: 'yearly',
          basePackageInr: 12000,
          designChargeInr: 3000,
          developmentChargeInr: 2000,
          domainChargeInr: 999,
          hostingChargeInr: 2400,
          maintenanceChargeInr: 1500,
          addons: [{ name: 'WhatsApp Catalog Sync', amountInr: 1101 }],
          discountInr: 1000,
          actualDomainCostInr: 700,
          actualHostingCostInr: 1200,
          paymentMode: 'razorpay',
          autoRenewConsent: true,
          autoRenewConsentNote: 'Owner confirmed customer annual renewal preference',
          publishNow: true,
          customerEditAccess: true,
          customerPublishPermission: true,
        })
      ) as any
    );
    assert.equal(createSiteRes.status, 201);
    const createSiteJson = (await createSiteRes.json()) as any;
    const websiteId = String(createSiteJson.websiteId);
    const tenantRowId = Number(createSiteJson.tenantRowId);
    const dealId = Number(createSiteJson.dealId);
    assert.ok(websiteId.startsWith('web_'));
    assert.ok(tenantRowId > 0);
    assert.ok(dealId > 0);
    // 12000 + 3000 + 2000 + 999 + 2400 + 1500 + 1101 - 1000 = 22000
    assert.equal(createSiteJson.sellingPriceInr, 22000);
    // Margin: 22000 - 700 - 1200 = 20100
    assert.equal(createSiteJson.estimatedMarginInr, 20100);

    // 4. Owner edits website content cleanly without taking ownership away from Customer A
    const ownerEditRes = await tenantPatch(
      ctx(
        authedRequest(`/api/tenants/${tenantRowId}`, ownerToken, 'PATCH', {
          tagline: 'Farm-fresh groceries edited by Platform Owner',
        }),
        { slug: String(tenantRowId) }
      ) as any
    );
    assert.equal(ownerEditRes.status, 200, 'Platform Owner can customize customer website via tenant PATCH');
    const pubRowAfterOwnerEdit = sqlite
      .prepare(`SELECT owner_id, status FROM customer_website_publications WHERE website_id = ?`)
      .get(websiteId) as any;
    assert.equal(pubRowAfterOwnerEdit.owner_id, CUST_A_UUID, 'Customer A retains ownership after Owner edit');

    // 5. Truthful domain check + fail-closed domain registration + manual existing domain assignment
    const domainCheckRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'check_domain_availability',
          query: 'alphafreshmart',
        })
      ) as any
    );
    assert.equal(domainCheckRes.status, 200);
    const domainCheckJson = (await domainCheckRes.json()) as any;
    assert.equal(domainCheckJson.providerConfigured, false);
    assert.equal(domainCheckJson.credentialsStatus?.configured, false);
    assert.ok(
      Array.isArray(domainCheckJson.results) &&
        domainCheckJson.results.length > 0 &&
        domainCheckJson.results.every((r: any) => r.available !== true && r.status !== 'available'),
      'Must never mark any domain available without real registrar credentials'
    );

    const domainRegBlocked = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'register_or_assign_domain',
          websiteId,
          mode: 'register_new',
          domainName: 'alphafreshmart.in',
        })
      ) as any
    );
    assert.equal(domainRegBlocked.status, 403, 'New domain registration must fail closed without registrar credentials');

    const domainAssignRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'register_or_assign_domain',
          websiteId,
          mode: 'assign_existing',
          domainName: 'alphafreshmart.in',
          registrarName: 'Namecheap',
          isPrimary: true,
          initialChargeInr: 999,
          renewalChargeInr: 1199,
          expiryDate: '2027-12-23',
        })
      ) as any
    );
    assert.equal(domainAssignRes.status, 201);
    const assignedDomainRow = sqlite
      .prepare(`SELECT status, dns_verification_status FROM tenant_domains WHERE website_id = ? AND domain_name = 'alphafreshmart.in'`)
      .get(websiteId) as any;
    assert.equal(assignedDomainRow.status, 'pending_dns');
    assert.equal(assignedDomainRow.dns_verification_status, 'pending');

    // Duplicate domain assignment guard
    const dupDomainRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'register_or_assign_domain',
          websiteId,
          mode: 'assign_existing',
          domainName: 'alphafreshmart.in',
        })
      ) as any
    );
    assert.equal(dupDomainRes.status, 409, 'Duplicate domain assignment must be rejected');

    // 6. Hosting provisioning truthfulness + lifecycle (free internal vs external reseller hosting)
    const externalHostingRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'provision_hosting',
          websiteId,
          grantMode: 'paid',
          hostingPlanCode: 'host-rc-linux-starter',
        })
      ) as any
    );
    assert.equal(externalHostingRes.status, 201);
    const externalHostingJson = (await externalHostingRes.json()) as any;
    assert.equal(externalHostingJson.providerConfirmed, false);
    assert.notEqual(externalHostingJson.status, 'active', 'External unconfirmed hosting must never pretend active');

    const freeEdgeRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'provision_hosting',
          websiteId,
          grantMode: 'free',
          hostingPlanCode: 'host-cf-edge-shared',
          storageLimitGb: 5,
          bandwidthLimitGb: 50,
        })
      ) as any
    );
    assert.equal(freeEdgeRes.status, 201);
    const freeEdgeJson = (await freeEdgeRes.json()) as any;
    assert.equal(freeEdgeJson.status, 'active');

    const suspendHostRes = await resellerStudioPatch(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'PATCH', {
          action: 'hosting_lifecycle',
          hostingGrantId: freeEdgeJson.hostingGrantId,
          operation: 'suspend',
          reason: 'Scheduled audit hold',
        })
      ) as any
    );
    assert.equal(suspendHostRes.status, 200);
    const resumeHostRes = await resellerStudioPatch(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'PATCH', {
          action: 'hosting_lifecycle',
          hostingGrantId: freeEdgeJson.hostingGrantId,
          operation: 'resume',
          reason: 'Audit cleared',
        })
      ) as any
    );
    assert.equal(resumeHostRes.status, 200);

    // 7. Customer isolation, full editor access, & stripping Owner internal costs/margins
    const custADashRes = await customerDashboardGet(
      ctx(authedRequest('/api/customer/dashboard', custAToken)) as any
    );
    assert.equal(custADashRes.status, 200);
    const custADashJson = (await custADashRes.json()) as any;
    assert.equal(custADashJson.websites.length, 1);
    const custASite = custADashJson.websites[0];
    assert.equal(custASite.id, tenantRowId);
    assert.equal(custASite.canEdit, true);
    assert.equal(custASite.canPublish, true);
    assert.equal(custASite.resaleDeal.sellingPriceInr, 22000);
    assert.equal(custASite.resaleDeal.actualDomainCostInr, undefined, 'Owner internal domain cost must be hidden from customer');
    assert.equal(custASite.resaleDeal.estimatedMarginInr, undefined, 'Owner margin must be hidden from customer');
    assert.equal(custASite.invoices.length, 0, 'Unpaid Razorpay deal must NOT generate a fake invoice beforehand');

    const custBDashRes = await customerDashboardGet(
      ctx(authedRequest('/api/customer/dashboard', custBToken)) as any
    );
    assert.equal(custBDashRes.status, 200);
    const custBDashJson = (await custBDashRes.json()) as any;
    assert.equal(custBDashJson.websites.length, 0, 'Customer B must never see Customer A websites');

    const custBMeRes = await meGet(ctx(authedRequest('/api/me', custBToken)) as any);
    const custBMeJson = (await custBMeRes.json()) as any;
    assert.equal(custBMeJson.ownedTenants.length, 0, '/api/me must isolate tenants per customer');

    // Customer B cannot edit Customer A website
    const crossTenantEditRes = await tenantPatch(
      ctx(
        authedRequest(`/api/tenants/${tenantRowId}`, custBToken, 'PATCH', {
          tagline: 'Cross-tenant tamper attempt',
        }),
        { slug: String(tenantRowId) }
      ) as any
    );
    assert.equal(crossTenantEditRes.status, 403);

    // Customer A CAN edit their own assigned website
    const custAEditRes = await tenantPatch(
      ctx(
        authedRequest(`/api/tenants/${tenantRowId}`, custAToken, 'PATCH', {
          tagline: 'Fresh local harvest by Alpha Team',
        }),
        { slug: String(tenantRowId) }
      ) as any
    );
    assert.equal(custAEditRes.status, 200);

    // 8. Owner suspend / revoke / restore blocks & restores customer edit/publish access
    const suspendDealRes = await resellerStudioPatch(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'PATCH', {
          action: 'deal_lifecycle',
          dealId,
          operation: 'suspend',
          reason: 'Awaiting billing confirmation',
        })
      ) as any
    );
    assert.equal(suspendDealRes.status, 200);

    const custAEditBlocked = await tenantPatch(
      ctx(
        authedRequest(`/api/tenants/${tenantRowId}`, custAToken, 'PATCH', { tagline: 'Blocked while suspended' }),
        { slug: String(tenantRowId) }
      ) as any
    );
    assert.equal(custAEditBlocked.status, 403);

    const custAPublishBlocked = await publishSitePost(
      ctx(
        authedRequest('/api/sites/publish', custAToken, 'POST', {
          slug: 'alpha-fresh-mart',
          businessName: 'Alpha Fresh Mart',
          website: {
            businessName: 'Alpha Fresh Mart',
            templateId: 'grocery-store',
          },
        })
      ) as any
    );
    assert.equal(custAPublishBlocked.status, 403);

    const restoreDealRes = await resellerStudioPatch(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'PATCH', {
          action: 'deal_lifecycle',
          dealId,
          operation: 'restore',
          reason: 'Approved',
        })
      ) as any
    );
    assert.equal(restoreDealRes.status, 200);

    // 9. Reseller Deal Razorpay checkout + verified webhook -> settles deal & issues genuine invoice idempotently
    const rzpOrderRes = await razorpayCreateOrderPost(
      ctx(
        authedRequest('/api/razorpay/create-order', custAToken, 'POST', {
          planCode: 'website-reseller',
          billingCycle: 'yearly',
          purpose: 'website_purchase',
          websiteId,
          resellerDealId: dealId,
        })
      ) as any
    );
    assert.equal(rzpOrderRes.status, 201, 'Customer A can initiate Razorpay order for their assigned reseller deal');
    const rzpOrderJson = (await rzpOrderRes.json()) as any;
    assert.equal(rzpOrderJson.invoiceBreakdown.baseAmountInr, 22000, 'Order must use D1 deal selling_price_inr');
    const rzpOrderId = String(rzpOrderJson.order.id);
    const totalPaise = Number(rzpOrderJson.order.amount);

    const dealBeforeWebhook = sqlite
      .prepare(`SELECT payment_status FROM owner_reseller_deals WHERE id = ?`)
      .get(dealId) as any;
    assert.equal(dealBeforeWebhook.payment_status, 'order_created', 'Before webhook, deal must NOT be marked paid');

    // Unsigned / forged webhook rejected cleanly
    const forgedPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_FORGED_001',
            order_id: rzpOrderId,
            amount: totalPaise,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const forgedReq = new Request(`${PREVIEW_ORIGIN}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-event-id': 'evt_forged_1',
        'x-razorpay-signature': '0000bad',
      },
      body: forgedPayload,
    });
    const forgedRes = await razorpayWebhookPost(ctx(forgedReq) as any);
    assert.equal(forgedRes.status, 401);

    // Real signed Razorpay webhook settles deal + issues ONE invoice
    const validPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_RESALE_TEST_001',
            order_id: rzpOrderId,
            amount: totalPaise,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const validSig = signWebhook(validPayload, TEST_RZP_WEBHOOK_SECRET);
    const validWebhookReq = new Request(`${PREVIEW_ORIGIN}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-event-id': 'evt_resale_valid_1',
        'x-razorpay-signature': validSig,
      },
      body: validPayload,
    });
    const validWebhookRes = await razorpayWebhookPost(ctx(validWebhookReq) as any);
    assert.equal(validWebhookRes.status, 200);

    // Duplicate delivery of same webhook event id -> idempotent (still 1 invoice!)
    const dupWebhookReq = new Request(`${PREVIEW_ORIGIN}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-event-id': 'evt_resale_valid_1',
        'x-razorpay-signature': validSig,
      },
      body: validPayload,
    });
    const dupWebhookRes = await razorpayWebhookPost(ctx(dupWebhookReq) as any);
    assert.equal(dupWebhookRes.status, 200);

    const dealAfterWebhook = sqlite
      .prepare(`SELECT payment_status FROM owner_reseller_deals WHERE id = ?`)
      .get(dealId) as any;
    assert.equal(dealAfterWebhook.payment_status, 'paid');

    const invoiceRows = sqlite
      .prepare(`SELECT * FROM owner_reseller_invoices WHERE deal_id = ?`)
      .all(dealId) as any[];
    assert.equal(invoiceRows.length, 1, 'Exactly ONE invoice row created on paid Razorpay webhook settlement');
    assert.equal(invoiceRows[0].payment_method, 'razorpay');

    // Complimentary pricing creates ZERO invoices & rejects silent autoRenew
    const compSiteRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'create_customer_website',
          customerId: CUST_B_UUID,
          businessName: 'Beta Free Showcase',
          slug: 'beta-free-showcase',
          templateId: 'cinebharat-premium',
          paymentMode: 'complimentary',
          billingCycle: 'one_time',
        })
      ) as any
    );
    assert.equal(compSiteRes.status, 201);
    const compSiteJson = (await compSiteRes.json()) as any;
    assert.equal(compSiteJson.sellingPriceInr, 0);
    const compInvoices = sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM owner_reseller_invoices WHERE deal_id = ?`)
      .get(compSiteJson.dealId) as any;
    assert.equal(Number(compInvoices.cnt), 0, 'Complimentary deal must never generate fake invoices');

    // Audit log check
    const auditCnt = sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM vv_audit_log WHERE action LIKE 'RESELLER_%'`)
      .get() as any;
    assert.ok(Number(auditCnt.cnt) >= 6, 'Reseller actions must be recorded in vv_audit_log');

    // 10. Shop-to-shop Cash advance + UPI remaining balance -> honest receipt -> entitlement activation -> publish
    const shopSiteRes = await resellerStudioPost(
      ctx(
        authedRequest('/api/platform-owner/reseller-studio', ownerToken, 'POST', {
          action: 'create_customer_website',
          customerId: CUST_B_UUID,
          businessName: 'Shop Sri Ganesh Sweets',
          slug: 'shop-sri-ganesh-sweets',
          templateId: 'bakery',
          packageName: 'Business Website Package',
          billingCycle: 'one_time',
          basePackageInr: 7999,
          discountInr: 0,
          paymentMode: 'manual_external',
          publishNow: false,
          unlockImmediately: false,
        })
      ) as any
    );
    assert.equal(shopSiteRes.status, 201);
    const shopSiteJson = (await shopSiteRes.json()) as any;
    const shopWebId = String(shopSiteJson.websiteId);
    const shopSlug = String(shopSiteJson.publicSlug);

    // Unpaid customer cannot publish yet (402 PAYMENT_REQUIRED)
    const unpaidPubRes = await publishSitePost(
      ctx(
        authedRequest('/api/sites/publish', custBToken, 'POST', {
          slug: shopSlug,
          businessName: 'Shop Sri Ganesh Sweets',
          website: { name: 'Shop Sri Ganesh Sweets', templateId: 'bakery' },
        })
      ) as any
    );
    assert.equal(unpaidPubRes.status, 402, 'Unpaid shop website must not publish without payment or comp grant');

    // Record ₹3,000 Cash partial advance
    const advRes = await offlinePaymentsPost(
      ctx(
        authedRequest('/api/platform-owner/offline-payments', ownerToken, 'POST', {
          websiteId: shopWebId,
          customerEmail: CUST_B_EMAIL,
          planCode: 'business-website',
          planName: 'Business Website Package',
          expectedAmountInr: 7999,
          amountInr: 3000,
          method: 'cash',
          paymentDate: '2026-12-23',
          referenceNumber: 'CASH-ADV-101',
          paymentKind: 'partial',
        })
      ) as any
    );
    assert.equal(advRes.status, 201);
    const advId = Number(((await advRes.json()) as any).payment.id);

    // Verify advance -> status=verified, NO entitlement activated, remaining=₹4,999
    const advVerifyRes = await offlinePaymentIdPatch(
      ctx(
        authedRequest(`/api/platform-owner/offline-payments/${advId}`, ownerToken, 'PATCH', {
          action: 'verify',
        }),
        { id: String(advId) }
      ) as any
    );
    assert.equal(advVerifyRes.status, 200);
    const advVerifyJson = (await advVerifyRes.json()) as any;
    assert.equal(advVerifyJson.partialAdvanceVerified, true);
    assert.equal(advVerifyJson.entitlementId, null);
    assert.equal(advVerifyJson.remainingBalanceInr, 4999);

    // Attempt full settlement below remaining balance must fail 400
    const underBalRes = await offlinePaymentsPost(
      ctx(
        authedRequest('/api/platform-owner/offline-payments', ownerToken, 'POST', {
          websiteId: shopWebId,
          planCode: 'business-website',
          expectedAmountInr: 7999,
          amountInr: 1000,
          method: 'upi',
          paymentDate: '2026-12-23',
          referenceNumber: 'UPI-SHORT-1',
          paymentKind: 'full',
        })
      ) as any
    );
    assert.equal(underBalRes.status, 400, 'Underpaid full settlement must be rejected');

    // Record ₹4,999 UPI remaining balance & verify -> activates entitlement + settles deal + creates VV-OFF receipt
    const balRes = await offlinePaymentsPost(
      ctx(
        authedRequest('/api/platform-owner/offline-payments', ownerToken, 'POST', {
          websiteId: shopWebId,
          customerEmail: CUST_B_EMAIL,
          planCode: 'business-website',
          planName: 'Business Website Package',
          expectedAmountInr: 7999,
          amountInr: 4999,
          method: 'upi',
          paymentDate: '2026-12-23',
          referenceNumber: 'UPI-BAL-202',
          paymentKind: 'full',
        })
      ) as any
    );
    assert.equal(balRes.status, 201);
    const balId = Number(((await balRes.json()) as any).payment.id);

    const balVerifyRes = await offlinePaymentIdPatch(
      ctx(
        authedRequest(`/api/platform-owner/offline-payments/${balId}`, ownerToken, 'PATCH', {
          action: 'verify',
        }),
        { id: String(balId) }
      ) as any
    );
    assert.equal(balVerifyRes.status, 200);
    const balVerifyJson = (await balVerifyRes.json()) as any;
    assert.ok(Number(balVerifyJson.entitlementId) > 0, 'Full verified settlement activates paid entitlement');
    assert.equal(balVerifyJson.cumulativeVerifiedInr, 7999);
    assert.equal(balVerifyJson.remainingBalanceInr, 0);
    assert.equal(balVerifyJson.invoiceNumber, `VV-OFF-${balId}`);

    // GET summary shows verifiedPaid=7999, remainingBalance=0
    const offListRes = await offlinePaymentsGet(
      ctx(authedRequest('/api/platform-owner/offline-payments', ownerToken)) as any
    );
    assert.equal(offListRes.status, 200);
    const offListJson = (await offListRes.json()) as any;
    const siteSummary = (offListJson.websites || []).find((w: any) => w.websiteId === shopWebId);
    assert.equal(siteSummary?.verifiedPaidInr, 7999);
    assert.equal(siteSummary?.remainingBalanceInr, 0);

    // Zero fake Razorpay platform_payments rows were fabricated for offline cash/UPI sales
    const fakeRzpCount = sqlite
      .prepare(`SELECT COUNT(*) AS cnt FROM platform_payments WHERE website_id = ? OR razorpay_payment_id IN ('CASH-ADV-101', 'UPI-BAL-202')`)
      .get(shopWebId) as any;
    assert.equal(Number(fakeRzpCount.cnt), 0, 'Offline cash/UPI flow must never fabricate Razorpay platform_payments rows');

    // Now Customer B can edit & publish their own paid website, while Customer A stays 403 isolated
    const paidPubRes = await publishSitePost(
      ctx(
        authedRequest('/api/sites/publish', custBToken, 'POST', {
          slug: shopSlug,
          businessName: 'Shop Sri Ganesh Sweets',
          website: { name: 'Shop Sri Ganesh Sweets', templateId: 'bakery', phone: '+91-9000011111' },
        })
      ) as any
    );
    assert.equal(paidPubRes.status, 200);

    const custACrossEdit = await tenantPatch(
      ctx(
        authedRequest(`/api/tenants/${shopSlug}`, custAToken, 'PATCH', { tagline: 'Hacked' }),
        { slug: shopSlug }
      ) as any
    );
    assert.equal(custACrossEdit.status, 403, 'Customer A must be denied cross-tenant edit on Customer B site');

    console.log('ALL OWNER RESELLER & WHITE-LABEL SYSTEM TESTS PASSED!');
  } finally {
    globalThis.fetch = originalFetch;
  }
}

runTests().catch((err) => {
  console.error('RESELLER TEST FAILED:', err);
  process.exit(1);
});
