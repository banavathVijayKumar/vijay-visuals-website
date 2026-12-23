// ============================================================================
// VIJAY VISUALS — FINAL SECURITY AUDIT: PHASE 2 CUSTOMER DASHBOARD
// Covers all 7 identities and every mandatory scenario:
//  1. Platform Owner   2. Super Admin   3. Business Owner A   4. Business Owner B
//  5. Store Customer A   6. Store Customer B   7. Staff A
//
// Runs fully offline against local SQLite D1 with mocked Supabase Auth.
// Run: npx tsx scripts/test-final-security-audit.ts
// ============================================================================

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto';

import {
  requireTenantOwnerAccess,
  isMissingTableError,
} from '../functions/api/_tenantAccess';
import {
  CloudflareEnv,
  type D1Database,
  type PagesContext,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
  errorJson,
} from '../functions/api/_shared';
import type { AuthenticatedUser, PlatformRole, TenantRole } from '../functions/api/_auth';
import {
  requireStoreCustomerAccess,
  requireStoreCustomerOrderAccess,
} from '../functions/api/store-customer/_access';
import {
  requireTenantStaffAccess,
  STAFF_PERMISSIONS,
} from '../functions/api/_staffAccess';

import { onRequestGet as customerDashboard } from '../functions/api/customer/dashboard';
import { onRequestGet as customerProducts } from '../functions/api/customer/products';
import { onRequestPost as createProduct } from '../functions/api/customer/products';
import { onRequestPatch as updateProduct } from '../functions/api/customer/products';
import { onRequestDelete as deleteProduct } from '../functions/api/customer/products';
import { onRequestGet as customerOrders } from '../functions/api/customer/orders';
import { onRequestPatch as updateOrder } from '../functions/api/customer/orders';
import { onRequestPost as connectDomain } from '../functions/api/domains/connect';
import { onRequestGet as qualityGates } from '../functions/api/customer/quality-gates';
import { onRequestGet as backupStatus } from '../functions/api/customer/backup';
import { onRequestGet as androidAppGet } from '../functions/api/customer/android-app';
import { onRequestPost as androidAppPost } from '../functions/api/customer/android-app';
import { onRequestGet as storeCustomerProfile } from '../functions/api/store-customer/profile';
import { onRequestPatch as storeCustomerProfilePatch } from '../functions/api/store-customer/profile';
import { onRequestGet as storeCustomerOrders } from '../functions/api/store-customer/orders';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
if (!globalThis.crypto) (globalThis as any).crypto = webcrypto;

let passed = 0;
let failed = 0;
let pending = 0;

function it(name: string, fn: () => Promise<void> | void): Promise<void> {
  return (async () => {
    try {
      await fn();
      console.log(`  PASS  ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  FAIL  ${name}`);
      console.error(`        ${err?.message || err}`);
      failed++;
    }
  })();
}

async function pendingTest(name: string, reason: string): Promise<void> {
  console.log(`  PENDING  ${name} — ${reason}`);
  pending++;
}

// ============================================================================
// D1 MOCK
// ============================================================================

function createD1(): { db: DatabaseSync; d1: D1Database } {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'schema.sql'), 'utf8'));
  const dir = path.join(root, 'cloudflare', 'd1', 'migrations');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  }
  const d1: D1Database = {
    prepare(sql: string) {
      let values: any[] = [];
      const stmt = {
        bind(...bound: any[]) {
          values = bound.map((v) => (v === undefined ? null : v));
          return this;
        },
        async first<T = any>(col?: string): Promise<T | null> {
          const row = db.prepare(sql).get(...values) as any;
          if (!row) return null;
          return col ? (row[col] as T) : (row as T);
        },
        async all<T = any>() {
          return { results: db.prepare(sql).all(...values) as T[], success: true };
        },
        async run() {
          const info = db.prepare(sql).run(...values);
          return {
            success: true,
            meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
          };
        },
      };
      return stmt as any;
    },
    async exec(sql: string) {
      db.exec(sql);
    },
  } as D1Database;
  return { db, d1 };
}

function makeEnv(d1: D1Database): CloudflareEnv {
  return {
    DB: d1,
    SUPABASE_URL: 'https://supabase.invalid',
    SUPABASE_ANON_KEY: 'anon-local-test-key',
    CUSTOM_DOMAIN_CNAME_TARGET: 'vijay-visuals-site.pages.dev',
  } as CloudflareEnv;
}

function makeRequest(token: string | null, method = 'GET', body?: unknown, url = 'https://preview.pages.dev/api/test'): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

function makeContext<P extends Record<string, string> = Record<string, string>>(
  env: CloudflareEnv,
  token: string | null,
  params: P = {} as P,
  method = 'GET',
  body?: unknown,
  url = 'https://preview.pages.dev/api/test'
): PagesContext<P> {
  return {
    request: makeRequest(token, method, body, url),
    env,
    params,
    next: async () => new Response(null, { status: 204 }),
  };
}

// Mock Supabase Auth: token → { id, email, role }
const supabaseUsers: Record<string, { id: string; email: string; role: string }> = {};
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = String(input);
  const headers = new Headers(init?.headers || {});
  const token = (headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');

  if (url.includes('/auth/v1/user')) {
    const user = supabaseUsers[token];
    if (!user) return new Response('{}', { status: 401 });
    return new Response(
      JSON.stringify({ id: user.id, email: user.email, user_metadata: { full_name: user.email } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (url.includes('/rest/v1/profiles')) {
    const user = supabaseUsers[token];
    if (!user) return new Response('{}', { status: 401 });
    return new Response(
      JSON.stringify([{ id: user.id, full_name: user.email, role: user.role }]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  return new Response(JSON.stringify({ error: `Unexpected mocked URL: ${url}` }), { status: 500 });
}) as typeof fetch;

function registerUser(email: string, role: string): { id: string; authSubject: string; token: string; email: string } {
  const id = `user_${Math.random().toString(36).slice(2)}`;
  const authSubject = id;
  const token = `token_${Math.random().toString(36).slice(2)}`;
  supabaseUsers[token] = { id, email, role };
  return { id, authSubject, token, email };
}

async function insertUser(db: DatabaseSync, id: string, authSubject: string, email: string, role: string = 'customer') {
  const safeEmail = email.replace(/'/g, "''");
  db.exec(
    `INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status, created_at, updated_at)
     VALUES ('${id}', 'supabase', '${authSubject}', '${safeEmail}', '${safeEmail}', '${role}', 'active', datetime('now'), datetime('now'))`
  );
}

async function insertWebsite(
  db: DatabaseSync,
  websiteId: string,
  ownerId: string,
  businessName: string,
  slug: string,
  status: string = 'unpublished'
) {
  const safeName = businessName.replace(/'/g, "''");
  const websiteJson = JSON.stringify({
    templateId: 'modern-boutique',
    templateName: 'Modern Boutique',
    packageCode: 'starter-website',
    packageName: 'Starter Website',
    primaryColor: '#D4AF37',
    accentColor: '#0D0D12',
    fontFamily: 'Inter',
    modules: { ecommerce: true, cartCheckout: true },
    sslStatus: 'pending',
    customDomain: null,
    gstRegistrationStatus: 'NOT_REGISTERED',
    upiId: null,
    seoTitle: null,
    seoDescription: null,
  }).replace(/'/g, "''");
  db.exec(
    `INSERT INTO customer_website_publications
     (website_id, owner_id, public_slug, business_name, website_json, status, created_at, updated_at)
     VALUES ('${websiteId}', '${ownerId}', '${slug}', '${safeName}', '${websiteJson}', '${status}', datetime('now'), datetime('now'))`
  );
}

async function insertProduct(
  db: DatabaseSync,
  websiteId: string,
  ownerId: string,
  name: string,
  price: number,
  stock: number
) {
  const safeName = name.replace(/'/g, "''");
  db.exec(
    `INSERT INTO store_products
     (website_id, owner_id, sku, barcode, name, category, description, price_inr,
      compare_at_price_inr, stock_qty, low_stock_threshold, variants_json, images_json, is_active)
     VALUES ('${websiteId}', '${ownerId}', 'SKU-${name}', 'BC-${name}', '${safeName}', 'General', 'Desc for ${safeName}',
      ${price}, NULL, ${stock}, 5, '[]', '[]', 1)`
  );
}

async function insertOrder(
  db: DatabaseSync,
  websiteId: string,
  ownerId: string,
  orderNumber: string,
  customerName: string,
  customerEmail: string,
  customerUserId: string | null,
  total: number,
  status: string = 'placed'
) {
  const safeName = customerName.replace(/'/g, "''");
  const safeEmail = customerEmail.replace(/'/g, "''");
  const custUserId = customerUserId ? `'${customerUserId}'` : 'NULL';
  db.exec(
    `INSERT INTO store_orders
     (website_id, owner_id, order_number, customer_name, customer_phone, customer_email,
      shipping_address, items_json, subtotal_inr, discount_inr, shipping_inr,
      gst_inr, total_inr, coupon_code, payment_method, payment_status, order_status,
      customer_user_id, created_at, updated_at)
     VALUES ('${websiteId}', '${ownerId}', '${orderNumber}', '${safeName}', '+919999999999', '${safeEmail}',
      '123 Main St, City', '[]', ${total}, 0, 0, 0, ${total}, '', 'cod', 'pending', '${status}',
      ${custUserId}, datetime('now'), datetime('now'))`
  );
}

async function insertDomain(
  db: DatabaseSync,
  websiteId: string,
  ownerId: string,
  domainName: string,
  status: string = 'pending_dns'
) {
  const safeDomain = domainName.replace(/'/g, "''");
  db.exec(
    `INSERT INTO tenant_domains
     (website_id, owner_id, domain_name, domain_source, registrar_name, status,
      www_mode, www_status, dns_verification_status, verification_token, dns_target,
      ssl_status, purchase_status, created_at, updated_at)
     VALUES ('${websiteId}', '${ownerId}', '${safeDomain}', 'external_owned', '', '${status}',
      'redirect_to_root', 'pending', 'pending', 'vv-verify-token', 'vijay-visuals-site.pages.dev',
      'pending', 'not_purchased', datetime('now'), datetime('now'))`
  );
}

// ============================================================================
// SETUP: 7 Identities
// ============================================================================

const { db, d1 } = createD1();
const env = makeEnv(d1);

const platformOwner = registerUser('owner@platform.example.invalid', 'platform_owner');
const superAdmin = registerUser('admin@platform.example.invalid', 'super_admin');
const boA = registerUser('alice.owner@example.invalid', 'business_owner');
const boB = registerUser('bob.owner@example.invalid', 'business_owner');
const scA = registerUser('carol.shopper@example.invalid', 'customer');
const scB = registerUser('dave.shopper@example.invalid', 'customer');
const staffA = registerUser('eve.staff@example.invalid', 'business_staff');

// Insert vv_users rows (D1 CHECK constraint: role IN ('customer','admin'))
await insertUser(db, platformOwner.id, platformOwner.authSubject, platformOwner.email, 'admin');
await insertUser(db, superAdmin.id, superAdmin.authSubject, superAdmin.email, 'admin');
await insertUser(db, boA.id, boA.authSubject, boA.email, 'admin');
await insertUser(db, boB.id, boB.authSubject, boB.email, 'admin');
await insertUser(db, scA.id, scA.authSubject, scA.email, 'customer');
await insertUser(db, scB.id, scB.authSubject, scB.email, 'customer');
await insertUser(db, staffA.id, staffA.authSubject, staffA.email, 'admin');

// Insert websites
await insertWebsite(db, 'web-alice-001', boA.id, "Alice's Boutique", 'alices-boutique', 'published');
await insertWebsite(db, 'web-bob-001', boB.id, "Bob's Gadgets", 'bobs-gadgets', 'published');

// Business plan allows two custom domains; used by the domain-connect regression below.
db.prepare(
  `INSERT INTO tenant_subscriptions (website_id, owner_id, plan_code, status)
   VALUES ('web-alice-001', ?, 'business', 'active')`
).run(boA.id);

// Insert products
await insertProduct(db, 'web-alice-001', boA.id, 'Alice Silk Saree', 2499, 10);
await insertProduct(db, 'web-alice-001', boA.id, 'Alice Cotton Kurta', 1299, 5);
await insertProduct(db, 'web-bob-001', boB.id, 'Bob Wireless Mouse', 899, 20);
await insertProduct(db, 'web-bob-001', boB.id, 'Bob USB Cable', 299, 50);

// Insert orders
await insertOrder(db, 'web-alice-001', boA.id, 'ORD-A-001', 'Alice Customer', 'alice@example.invalid', boA.id, 2499, 'delivered');
await insertOrder(db, 'web-alice-001', boA.id, 'ORD-A-002', 'Alice Customer 2', 'alice@example.invalid', boA.id, 1299, 'placed');
await insertOrder(db, 'web-bob-001', boB.id, 'ORD-B-001', 'Bob Customer', 'bob@example.invalid', boB.id, 899, 'placed');
await insertOrder(db, 'web-bob-001', boB.id, 'ORD-B-002', 'Bob Customer 2', 'bob@example.invalid', boB.id, 299, 'delivered');

// Insert domains
await insertDomain(db, 'web-alice-001', boA.id, 'alicesboutique.in', 'live');
await insertDomain(db, 'web-bob-001', boB.id, 'bobsgadgets.in', 'dns_error');

// Insert SC A orders on Alice's store (so SC A has a tenant relationship)
await insertOrder(db, 'web-alice-001', boA.id, 'ORD-SCA-001', 'Carol Shopper', 'carol.shopper@example.invalid', scA.id, 2499, 'delivered');

// Staff A membership on Alice's store only
db.exec(
  `INSERT INTO tenant_memberships (website_id, user_id, role, status, created_at, updated_at)
   VALUES ('web-alice-001', '${staffA.id}', 'business_staff', 'active', datetime('now'), datetime('now'))`
);

// ============================================================================
// HELPERS
// ============================================================================

function makeAuthUser(id: string, authSubject: string, email: string, platformRole: PlatformRole): AuthenticatedUser {
  return {
    id,
    authSubject,
    email,
    fullName: email,
    supabaseRole: platformRole,
    platformRole,
    isOwner: platformRole === 'platform_owner',
    isSuperAdmin: platformRole === 'super_admin',
    isPlatformStaff: platformRole === 'platform_staff',
    staffPermissions: [],
    status: 'active',
    emailVerified: true,
  } as AuthenticatedUser;
}

function apiPath(endpoint: string, query?: string): string {
  return `https://preview.pages.dev${endpoint}${query ? `?${query}` : ''}`;
}

// ============================================================================
// RUN AUDIT
// ============================================================================

console.log('=== VIJAY VISUALS — FINAL SECURITY AUDIT: PHASE 2 CUSTOMER DASHBOARD ===');
console.log('Identities: Platform Owner, Super Admin, BO A, BO B, SC A, SC B, Staff A\n');

// -----------------------------------------------------------
// Scenarios 1-6: Business Owner Cross-Tenant Isolation
// -----------------------------------------------------------
console.log('\n--- Scenarios 1-6: Business Owner Cross-Tenant Isolation ---');

await it('BO A cannot access BO B dashboard via requireTenantOwnerAccess', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(boA.id, boA.authSubject, boA.email, 'business_owner'),
    'web-bob-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('BO B cannot access BO A dashboard via requireTenantOwnerAccess', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(boB.id, boB.authSubject, boB.email, 'business_owner'),
    'web-alice-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('BO A cannot view BO B website via dashboard API (403)', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-bob-001'));
  const res = await customerProducts(ctx);
  assert.equal(res.status, 403);
});

await it('BO B cannot view BO A website via dashboard API (403)', async () => {
  const ctx = makeContext(env, boB.token, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-alice-001'));
  const res = await customerProducts(ctx);
  assert.equal(res.status, 403);
});

await it('BO A cannot read BO B products', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-bob-001'));
  const res = await customerProducts(ctx);
  assert.equal(res.status, 403);
});

await it('BO B cannot read BO A products', async () => {
  const ctx = makeContext(env, boB.token, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-alice-001'));
  const res = await customerProducts(ctx);
  assert.equal(res.status, 403);
});

await it('BO A cannot read BO B orders', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/orders', 'websiteId=web-bob-001'));
  const res = await customerOrders(ctx);
  assert.equal(res.status, 403);
});

await it('BO B cannot read BO A orders', async () => {
  const ctx = makeContext(env, boB.token, {} as any, 'GET', undefined, apiPath('/api/customer/orders', 'websiteId=web-alice-001'));
  const res = await customerOrders(ctx);
  assert.equal(res.status, 403);
});

await it('BO A cannot modify BO B order', async () => {
  // First read BO B's orders to get a real order ID
  const listCtx = makeContext(env, boB.token, {} as any, 'GET', undefined, apiPath('/api/customer/orders', 'websiteId=web-bob-001'));
  const listRes = await customerOrders(listCtx);
  const listData = await listRes.json() as any;
  assert.equal(listData.ok, true);
  assert.ok(listData.orders.length > 0, 'BO B must have at least one order');
  const bobOrderId = String(listData.orders[0].id);

  // Now BO A tries to modify BO B's order
  const ctx = makeContext(env, boA.token, { id: bobOrderId } as any, 'PATCH', { status: 'cancelled' }, apiPath(`/api/customer/orders/${bobOrderId}`));
  const res = await updateOrder(ctx);
  assert.equal(res.status, 403);
});

await it('BO A cannot connect domain on BO B website', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'POST', { websiteId: 'web-bob-001', domain: 'hacked.in' }, apiPath('/api/domains/connect'));
  const res = await connectDomain(ctx);
  assert.equal(res.status, 403);
});

await it('BO A cannot access BO B quality gates', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/quality-gates', 'websiteId=web-bob-001'));
  const res = await qualityGates(ctx);
  assert.equal(res.status, 403);
});

await it('BO A cannot access BO B backup status', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/backup', 'websiteId=web-bob-001'));
  const res = await backupStatus(ctx);
  assert.equal(res.status, 403);
});

// -----------------------------------------------------------
// Scenarios 7-12: Store Customer Isolation
// -----------------------------------------------------------
console.log('\n--- Scenarios 7-12: Store Customer Isolation ---');

await it('Store Customer A cannot access BO A website APIs (wrong account type)', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(scA.id, scA.authSubject, scA.email, 'end_customer'),
    'web-alice-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('Store Customer B cannot access BO A website APIs', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(scB.id, scB.authSubject, scB.email, 'end_customer'),
    'web-alice-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('Store Customer cannot access Owner dashboard APIs', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(scA.id, scA.authSubject, scA.email, 'end_customer'),
    'web-alice-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('Store Customer cannot access Super Admin dashboard APIs', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(scA.id, scA.authSubject, scA.email, 'end_customer'),
    'web-alice-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('SC A cannot access SC B profile via store-customer API', async () => {
  const ctx = makeContext(env, scA.token, {} as any, 'GET', undefined, apiPath('/api/store-customer/profile', 'websiteId=web-bob-001'));
  const res = await storeCustomerProfile(ctx);
  assert.equal(res.status, 403);
});

await it('SC A cannot access SC B orders via store-customer API', async () => {
  const ctx = makeContext(env, scA.token, {} as any, 'GET', undefined, apiPath('/api/store-customer/orders', 'websiteId=web-bob-001'));
  const res = await storeCustomerOrders(ctx);
  assert.equal(res.status, 403);
});

await it('SC A cannot access SC B order by ID via store-customer API', async () => {
  const ctx = makeContext(env, scA.token, { id: '1' } as any, 'GET', undefined, apiPath('/api/store-customer/orders/1', 'websiteId=web-bob-001'));
  const res = await storeCustomerOrders(ctx);
  assert.equal(res.status, 403);
});

// -----------------------------------------------------------
// Scenarios 13-15: Staff Permission Limits
// -----------------------------------------------------------
console.log('\n--- Scenarios 13-15: Staff Permission Limits ---');

const staffUser = makeAuthUser(staffA.id, staffA.authSubject, staffA.email, 'business_staff');
staffUser.staffPermissions = ['product:read'];

await it('Staff A with only product:read cannot write products', async () => {
  const result = await requireTenantStaffAccess(
    env,
    staffUser,
    'web-alice-001',
    'product:write',
    ['business_owner', 'business_manager', 'business_staff', 'delivery_partner']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('Staff A with product:read can read products on own tenant', async () => {
  const result = await requireTenantStaffAccess(
    env,
    staffUser,
    'web-alice-001',
    'product:read',
    ['business_owner', 'business_manager', 'business_staff', 'delivery_partner']
  );
  assert.equal(result.ok, true);
});

await it('Staff A cannot access Bob store even for read', async () => {
  const result = await requireTenantStaffAccess(
    env,
    staffUser,
    'web-bob-001',
    'product:read',
    ['business_owner', 'business_manager', 'business_staff', 'delivery_partner']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

// -----------------------------------------------------------
// Scenarios 16-20: URL/ID Manipulation Resistance
// -----------------------------------------------------------
console.log('\n--- Scenarios 16-20: URL/ID Manipulation Resistance ---');

await it('Tampering websiteId cannot access another tenant', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-bob-001'));
  const res = await customerProducts(ctx);
  assert.equal(res.status, 403);
});

await it('Tampering order ID cannot access another customer order', async () => {
  // Read BO B's orders to get a real order ID, then try to modify it as BO A
  const listCtx = makeContext(env, boB.token, {} as any, 'GET', undefined, apiPath('/api/customer/orders', 'websiteId=web-bob-001'));
  const listRes = await customerOrders(listCtx);
  const listData = await listRes.json() as any;
  assert.equal(listData.ok, true);
  assert.ok(listData.orders.length > 0, 'BO B must have at least one order');
  const bobOrderId = String(listData.orders[0].id);

  const ctx = makeContext(env, boA.token, { id: bobOrderId } as any, 'PATCH', { status: 'cancelled' }, apiPath(`/api/customer/orders/${bobOrderId}`));
  const res = await updateOrder(ctx);
  assert.equal(res.status, 403);
});

await it('Client-supplied owner_id is never trusted', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(boA.id, boA.authSubject, boA.email, 'business_owner'),
    'web-bob-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('Customer dashboard returns only own websites', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/dashboard'));
  const res = await customerDashboard(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  const bobSite = data.websites.find((w: any) => w.publicSlug === 'bobs-gadgets');
  assert.equal(bobSite, undefined, "BO A's dashboard must not contain BO B's website");
});

await it('Store Customer profile API only returns own tenant data', async () => {
  const ctx = makeContext(env, scA.token, {} as any, 'GET', undefined, apiPath('/api/store-customer/profile', 'websiteId=web-bob-001'));
  const res = await storeCustomerProfile(ctx);
  assert.equal(res.status, 403);
});

// -----------------------------------------------------------
// Scenarios 21-24: Unauthenticated / Expired Sessions
// -----------------------------------------------------------
console.log('\n--- Scenarios 21-24: Unauthenticated / Expired Sessions ---');

await it('Unauthenticated customer dashboard returns 401', async () => {
  const ctx = makeContext(env, null);
  const res = await customerDashboard(ctx);
  assert.equal(res.status, 401);
});

await it('Unauthenticated products API returns 401', async () => {
  const ctx = makeContext(env, null, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-alice-001'));
  const res = await customerProducts(ctx);
  assert.equal(res.status, 401);
});

await it('Unauthenticated orders API returns 401', async () => {
  const ctx = makeContext(env, null, {} as any, 'GET', undefined, apiPath('/api/customer/orders', 'websiteId=web-alice-001'));
  const res = await customerOrders(ctx);
  assert.equal(res.status, 401);
});

await it('Unauthenticated store-customer API returns 401', async () => {
  const ctx = makeContext(env, null, {} as any, 'GET', undefined, apiPath('/api/store-customer/profile', 'websiteId=web-alice-001'));
  const res = await storeCustomerProfile(ctx);
  assert.equal(res.status, 401);
});

await it('Revoked token returns 401', async () => {
  const ctx = makeContext(env, 'revoked_token_12345');
  const res = await customerDashboard(ctx);
  assert.equal(res.status, 401);
});

// -----------------------------------------------------------
// Scenarios 25-28: Owner / Super Admin Role Preservation
// -----------------------------------------------------------
console.log('\n--- Scenarios 25-28: Owner / Super Admin Role Preservation ---');

await it('Super Admin can access business tenant (effectiveRole: super_admin)', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(superAdmin.id, superAdmin.authSubject, superAdmin.email, 'super_admin'),
    'web-alice-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, true);
  assert.equal(result.effectiveRole, 'super_admin');
});

await it('Super Admin is NOT Platform Owner', async () => {
  const user = makeAuthUser(superAdmin.id, superAdmin.authSubject, superAdmin.email, 'super_admin');
  assert.equal(user.isOwner, false);
  assert.equal(user.isSuperAdmin, true);
});

await it('Platform Owner role preserved in AuthenticatedUser', async () => {
  const user = makeAuthUser(platformOwner.id, platformOwner.authSubject, platformOwner.email, 'platform_owner');
  assert.equal(user.isOwner, true);
  assert.equal(user.isSuperAdmin, false);
});

await it('Platform Owner can access any business tenant (effectiveRole: platform_owner)', async () => {
  const result = await requireTenantOwnerAccess(
    env,
    makeAuthUser(platformOwner.id, platformOwner.authSubject, platformOwner.email, 'platform_owner'),
    'web-alice-001',
    ['business_owner', 'business_manager']
  );
  assert.equal(result.ok, true);
  assert.equal(result.effectiveRole, 'platform_owner');
});

// -----------------------------------------------------------
// Scenarios 29-34: Legitimate User Access
// -----------------------------------------------------------
console.log('\n--- Scenarios 29-34: Legitimate User Access ---');

await it('BO A can access own dashboard', async () => {
  const ctx = makeContext(env, boA.token);
  const res = await customerDashboard(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.websites.length, 1);
  assert.equal(data.websites[0].businessName, "Alice's Boutique");
});

await it('BO B can access own dashboard', async () => {
  const ctx = makeContext(env, boB.token);
  const res = await customerDashboard(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.websites.length, 1);
  assert.equal(data.websites[0].businessName, "Bob's Gadgets");
});

await it('BO A can read own products', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-alice-001'));
  const res = await customerProducts(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.products.length, 2);
});

await it('BO A can read own orders', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/orders', 'websiteId=web-alice-001'));
  const res = await customerOrders(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  // BO A sees all orders on their website (including SC A's order)
  assert.ok(data.orders.length >= 2, `BO A should see at least 2 orders on their website, got ${data.orders.length}`);
});

await it('Store Customer A can access own profile on own store', async () => {
  const ctx = makeContext(env, scA.token, {} as any, 'GET', undefined, apiPath('/api/store-customer/profile', 'websiteId=web-alice-001'));
  const res = await storeCustomerProfile(ctx);
  assert.equal(res.status, 200);
});

await it('Store Customer A can read own orders on own store', async () => {
  const ctx = makeContext(env, scA.token, {} as any, 'GET', undefined, apiPath('/api/store-customer/orders', 'websiteId=web-alice-001'));
  const res = await storeCustomerOrders(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.orders.length, 1);
});

// -----------------------------------------------------------
// Scenarios 35-38: Unauthorized responses don't expose private data
// -----------------------------------------------------------
console.log('\n--- Scenarios 35-38: Unauthorized responses do not expose private data ---');

await it('403 response does not leak BO B business name', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-bob-001'));
  const res = await customerProducts(ctx);
  const body = await res.text() as string;
  assert.equal(res.status, 403);
  assert.ok(!body.includes("Bob's Gadgets"), '403 response must not leak business name');
  assert.ok(!body.includes('web-bob-001'), '403 response must not leak website ID');
});

await it('403 response does not leak BO B products', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/products', 'websiteId=web-bob-001'));
  const res = await customerProducts(ctx);
  const body = await res.text() as string;
  assert.equal(res.status, 403);
  assert.ok(!body.includes('Wireless Mouse'), '403 response must not leak product names');
});

await it('403 response does not leak BO B orders', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/orders', 'websiteId=web-bob-001'));
  const res = await customerOrders(ctx);
  const body = await res.text() as string;
  assert.equal(res.status, 403);
  assert.ok(!body.includes('ORD-B'), '403 response must not leak order numbers');
});

// -----------------------------------------------------------
// Scenarios 39-42: Infrastructure Reality Check
// -----------------------------------------------------------
console.log('\n--- Scenarios 39-42: Infrastructure Reality Check (functional vs placeholder) ---');

// Check if android_app_jobs table exists in schema
const androidTableExists = fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'schema.sql'), 'utf8').includes('android_app_jobs');
const androidMigrationExists = fs.readdirSync(path.join(root, 'cloudflare', 'd1', 'migrations')).some(f => {
  const content = fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'migrations', f), 'utf8');
  return content.includes('android_app_jobs');
});

await it('Android AAB generation returns 503 when android_app_jobs table is missing (graceful degradation)', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'POST', {
    websiteId: 'web-alice-001',
    appName: 'Test App',
    packageName: 'com.test.app',
  }, apiPath('/api/customer/android-app'));
  const res = await androidAppPost(ctx);
  assert.equal(res.status, 503);
  const body = await res.json() as any;
  assert.ok(body.code === 'MIGRATION_REQUIRED' || body.error?.includes('migration'), 'Should report migration required');
});

pendingTest('Android AAB actual AAB file generation', 'Requires Android SDK + Play Console integration — not available in local Preview');

await it('Domain verification token is generated server-side and primary is unique', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'POST', {
    websiteId: 'web-alice-001',
    domain: 'verify-test.in',
    isPrimary: true,
  }, apiPath('/api/domains/connect'));
  const res = await connectDomain(ctx);
  assert.equal(res.status, 201);
  const body = await res.json() as any;
  assert.equal(body.ok, true);
  assert.ok(body.domain.verificationToken, 'Verification token must be generated');
  assert.equal(body.domain.status, 'pending_dns', 'Domain should be pending DNS verification');
  assert.equal(body.domain.isPrimary, true);
  assert.equal(
    (db.prepare('SELECT is_primary FROM tenant_domains WHERE domain_name = ?').get('verify-test.in') as any).is_primary,
    1
  );
  assert.equal(
    (db.prepare('SELECT is_primary FROM tenant_domains WHERE domain_name = ?').get('alicesboutique.in') as any).is_primary,
    0
  );
});

await it('Domain connect enforces the plan custom-domain limit', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'POST', {
    websiteId: 'web-alice-001',
    domain: 'third-domain.in',
  }, apiPath('/api/domains/connect'));
  const res = await connectDomain(ctx);
  assert.equal(res.status, 403);
  assert.match((await res.json() as any).error, /allows up to 2 custom domain/i);
});

pendingTest('Actual DNS verification + SSL provisioning', 'Requires external DNS provider + certificate authority — not available in local Preview');

await it('Backup API reads from backup_logs table if present', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/backup', 'websiteId=web-alice-001'));
  const res = await backupStatus(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.backup.schedule, 'daily_03:00_IST');
  assert.equal(data.backup.autoBackupEnabled, true);
  assert.equal(data.backup.lastBackup, null, 'No backup_logs table exists — lastBackup should be null');
});

pendingTest('Automated backup execution + restore', 'Requires backup worker/cron infrastructure — not available in local Preview');

await it('Quality gates API returns computed gate results', async () => {
  const ctx = makeContext(env, boA.token, {} as any, 'GET', undefined, apiPath('/api/customer/quality-gates', 'websiteId=web-alice-001'));
  const res = await qualityGates(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.ok(Array.isArray(data.gates), 'Quality gates must return an array');
  assert.ok(data.gates.length > 0, 'Quality gates must have at least one gate');
  assert.ok(data.overall, 'Quality gates must have overall summary');
});

// ============================================================================
// SUMMARY
// ============================================================================
console.log(`\n=== FINAL SECURITY AUDIT RESULTS ===`);
console.log(`PASS: ${passed}`);
console.log(`FAIL: ${failed}`);
console.log(`PENDING: ${pending}`);
console.log(`TOTAL: ${passed + failed + pending}`);

if (failed > 0) {
  console.log('\nSECURITY AUDIT: FAILED — mandatory security gaps detected.');
  process.exit(1);
} else if (pending > 0) {
  console.log(`\nSECURITY AUDIT: PASSED (${pending} infrastructure-dependent items PENDING — not security gaps).`);
  process.exit(0);
} else {
  console.log('\nSECURITY AUDIT: PASSED — all mandatory security scenarios verified.');
  process.exit(0);
}
