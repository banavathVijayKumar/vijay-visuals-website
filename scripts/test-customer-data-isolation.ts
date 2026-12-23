// ============================================================================
// E2E REGRESSION — Two Customer Data Isolation
// Verifies that Customer A cannot access Customer B's websites, products, orders,
// or domains through the customer APIs. Runs fully offline against local SQLite
// D1 with mocked Supabase Auth.
// Run: npx tsx scripts/test-customer-data-isolation.ts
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
} from '../functions/api/_shared';
import { onRequestGet as customerDashboard } from '../functions/api/customer/dashboard';
import { onRequestGet as customerProducts } from '../functions/api/customer/products';
import { onRequestPost as createProduct } from '../functions/api/customer/products';
import { onRequestGet as customerOrders } from '../functions/api/customer/orders';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
if (!globalThis.crypto) (globalThis as any).crypto = webcrypto;

let passed = 0;
let failed = 0;
async function it(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err?.message || err}`);
    failed++;
  }
}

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
    CF_PAGES_BRANCH: 'main',
    RAZORPAY_KEY_ID: 'rzp_test_local',
    RAZORPAY_KEY_SECRET: 'test_secret',
  } as CloudflareEnv;
}

function makeRequest(token: string, method = 'GET', body?: unknown): Request {
  return new Request('https://preview.pages.dev/api/test', {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(body ? {} : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

function makeContext<P extends Record<string, string> = Record<string, string>>(
  env: CloudflareEnv,
  token: string,
  params: P = {} as P,
  method = 'GET',
  body?: unknown
): PagesContext<P> {
  return {
    request: makeRequest(token, method, body),
    env,
    params,
    next: async () => new Response(null, { status: 204 }),
  };
}

// Mock fetch for Supabase Auth + profiles
const originalFetch = globalThis.fetch;
const customerTokens: Record<string, { id: string; email: string; role: string }> = {};
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = String(input);
  const headers = new Headers(init?.headers || {});
  const token = (headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');

  if (url.includes('/auth/v1/user')) {
    const customer = customerTokens[token];
    if (!customer) return new Response('{}', { status: 401 });
    return new Response(
      JSON.stringify({ id: customer.id, email: customer.email, user_metadata: { full_name: customer.email } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (url.includes('/rest/v1/profiles')) {
    const customer = customerTokens[token];
    if (!customer) return new Response('{}', { status: 401 });
    return new Response(
      JSON.stringify([{ id: customer.id, full_name: customer.email, role: customer.role }]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  return new Response(JSON.stringify({ error: `Unexpected mocked URL: ${url}` }), { status: 500 });
}) as typeof fetch;

function registerCustomer(email: string, role: string = 'customer'): { id: string; authSubject: string; token: string; email: string } {
  const id = `cust_${Math.random().toString(36).slice(2)}`;
  // In Supabase, id IS the auth subject (UUID), so they match.
  const authSubject = id;
  const token = `token_${Math.random().toString(36).slice(2)}`;
  customerTokens[token] = { id, email, role };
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
  const websiteJson = JSON.stringify({ templateId: 'modern-boutique', templateName: 'Modern Boutique', packageCode: 'starter-website', packageName: 'Starter Website', primaryColor: '#D4AF37', accentColor: '#0D0D12', fontFamily: 'Inter', modules: { ecommerce: true, cartCheckout: true } }).replace(/'/g, "''");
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
  total: number,
  status: string = 'placed'
) {
  const safeName = customerName.replace(/'/g, "''");
  const safeEmail = `${customerName.toLowerCase().replace(' ', '.')}@example.invalid`;
  db.exec(
    `INSERT INTO store_orders
     (website_id, owner_id, order_number, customer_name, customer_phone, customer_email,
      shipping_address, items_json, subtotal_inr, discount_inr, shipping_inr,
      gst_inr, total_inr, coupon_code, payment_method, payment_status, order_status,
      created_at, updated_at)
     VALUES ('${websiteId}', '${ownerId}', '${orderNumber}', '${safeName}', '+919999999999', '${safeEmail}',
      '123 Main St, City', '[]', ${total}, 0, 0, 0, ${total}, '', 'cod', 'pending', '${status}', datetime('now'), datetime('now'))`
  );
}

console.log('--- E2E: TWO CUSTOMER DATA ISOLATION ---');

const { db, d1 } = createD1();
const env = makeEnv(d1);

// Register two customers
const custA = registerCustomer('alice@example.invalid', 'customer');
const custB = registerCustomer('bob@example.invalid', 'customer');

// Insert vv_users rows
await insertUser(db, custA.id, custA.authSubject, custA.email);
await insertUser(db, custB.id, custB.authSubject, custB.email);

// Insert websites for each customer
await insertWebsite(db, 'web-alice-001', custA.id, "Alice's Boutique", 'alices-boutique', 'published');
await insertWebsite(db, 'web-bob-001', custB.id, "Bob's Gadgets", 'bobs-gadgets', 'published');

// Insert products for each website
await insertProduct(db, 'web-alice-001', custA.id, 'Alice Silk Saree', 2499, 10);
await insertProduct(db, 'web-alice-001', custA.id, 'Alice Cotton Kurta', 1299, 5);
await insertProduct(db, 'web-bob-001', custB.id, 'Bob Wireless Mouse', 899, 20);
await insertProduct(db, 'web-bob-001', custB.id, 'Bob USB Cable', 299, 50);

// Insert orders for each website
await insertOrder(db, 'web-alice-001', custA.id, 'ORD-A-001', 'Alice Customer', 2499, 'delivered');
await insertOrder(db, 'web-bob-001', custB.id, 'ORD-B-001', 'Bob Customer', 899, 'placed');

// ---------------------------------------------------------------------------
// Test 1: requireTenantOwnerAccess — direct owner can access own website
// ---------------------------------------------------------------------------
await it('Customer A can access their own website via requireTenantOwnerAccess', async () => {
  const ctx = makeContext(env, custA.token);
  const result = await requireTenantOwnerAccess(env, { id: custA.id, authSubject: custA.authSubject, email: custA.email, fullName: custA.email, supabaseRole: 'customer', platformRole: 'business_owner', isOwner: false, isSuperAdmin: false, isPlatformStaff: false, staffPermissions: [], status: 'active' } as any, 'web-alice-001');
  assert.equal(result.ok, true);
  assert.equal(result.row.business_name, "Alice's Boutique");
});

await it('Customer B can access their own website via requireTenantOwnerAccess', async () => {
  const ctx = makeContext(env, custB.token);
  const result = await requireTenantOwnerAccess(env, { id: custB.id, authSubject: custB.authSubject, email: custB.email, fullName: custB.email, supabaseRole: 'customer', platformRole: 'business_owner', isOwner: false, isSuperAdmin: false, isPlatformStaff: false, staffPermissions: [], status: 'active' } as any, 'web-bob-001');
  assert.equal(result.ok, true);
  assert.equal(result.row.business_name, "Bob's Gadgets");
});

// ---------------------------------------------------------------------------
// Test 2: requireTenantOwnerAccess — cross-tenant access is denied
// ---------------------------------------------------------------------------
await it('Customer A CANNOT access Customer B\'s website (403)', async () => {
  const result = await requireTenantOwnerAccess(env, { id: custA.id, authSubject: custA.authSubject, email: custA.email, fullName: custA.email, supabaseRole: 'customer', platformRole: 'business_owner', isOwner: false, isSuperAdmin: false, isPlatformStaff: false, staffPermissions: [], status: 'active' } as any, 'web-bob-001');
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

await it('Customer B CANNOT access Customer A\'s website (403)', async () => {
  const result = await requireTenantOwnerAccess(env, { id: custB.id, authSubject: custB.authSubject, email: custB.email, fullName: custB.email, supabaseRole: 'customer', platformRole: 'business_owner', isOwner: false, isSuperAdmin: false, isPlatformStaff: false, staffPermissions: [], status: 'active' } as any, 'web-alice-001');
  assert.equal(result.ok, false);
  assert.equal(result.response.status, 403);
});

// ---------------------------------------------------------------------------
// Test 3: Customer dashboard — only returns own websites
// ---------------------------------------------------------------------------
await it('Customer dashboard returns only Customer A\'s websites', async () => {
  const ctx = makeContext(env, custA.token);
  const res = await customerDashboard(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.websites.length, 1);
  assert.equal(data.websites[0].businessName, "Alice's Boutique");
  assert.notEqual(data.websites[0].publicSlug, 'bobs-gadgets');
});

await it('Customer dashboard returns only Customer B\'s websites', async () => {
  const ctx = makeContext(env, custB.token);
  const res = await customerDashboard(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.websites.length, 1);
  assert.equal(data.websites[0].businessName, "Bob's Gadgets");
  assert.notEqual(data.websites[0].publicSlug, 'alices-boutique');
});

// ---------------------------------------------------------------------------
// Test 4: Customer products — only returns own website's products
// ---------------------------------------------------------------------------
await it('Customer products API returns only Customer A\'s products', async () => {
  const ctx = makeContext(env, custA.token, {} as any, 'GET', undefined);
  // Override request URL with websiteId query param
  const req = new Request('https://preview.pages.dev/api/customer/products?websiteId=web-alice-001', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
  });
  const ctx2 = { ...ctx, request: req } as PagesContext;
  const res = await customerProducts(ctx2);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.products.length, 2);
  const namesA = new Set(data.products.map((p: any) => p.name));
  assert.equal(namesA.has('Alice Silk Saree'), true);
  assert.equal(namesA.has('Alice Cotton Kurta'), true);
});

await it('Customer products API returns only Customer B\'s products', async () => {
  const ctx = makeContext(env, custB.token, {} as any, 'GET', undefined);
  const req = new Request('https://preview.pages.dev/api/customer/products?websiteId=web-bob-001', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custB.token}` },
  });
  const ctx2 = { ...ctx, request: req } as PagesContext;
  const res = await customerProducts(ctx2);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.products.length, 2);
  const namesB = new Set(data.products.map((p: any) => p.name));
  assert.equal(namesB.has('Bob Wireless Mouse'), true);
  assert.equal(namesB.has('Bob USB Cable'), true);
});

// ---------------------------------------------------------------------------
// Test 5: Cross-tenant product access denied (403)
// ---------------------------------------------------------------------------
await it('Customer A CANNOT read Customer B\'s products (403)', async () => {
  const ctx = makeContext(env, custA.token, {} as any, 'GET', undefined);
  const req = new Request('https://preview.pages.dev/api/customer/products?websiteId=web-bob-001', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
  });
  const ctx2 = { ...ctx, request: req } as PagesContext;
  const res = await customerProducts(ctx2);
  assert.equal(res.status, 403);
});

await it('Customer B CANNOT read Customer A\'s products (403)', async () => {
  const ctx = makeContext(env, custB.token, {} as any, 'GET', undefined);
  const req = new Request('https://preview.pages.dev/api/customer/products?websiteId=web-alice-001', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custB.token}` },
  });
  const ctx2 = { ...ctx, request: req } as PagesContext;
  const res = await customerProducts(ctx2);
  assert.equal(res.status, 403);
});

// ---------------------------------------------------------------------------
// Test 6: Create product — owner_id enforced
// ---------------------------------------------------------------------------
await it('Customer A can create a product on their own website', async () => {
  const ctx = makeContext(env, custA.token, {} as any, 'POST', {
    websiteId: 'web-alice-001',
    name: 'Alice New Product',
    category: 'Test',
    price: 999,
    stock: 3,
  });
  const res = await createProduct(ctx);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.product.name, 'Alice New Product');
});

await it('Customer A CANNOT create a product on Customer B\'s website (403)', async () => {
  const ctx = makeContext(env, custA.token, {} as any, 'POST', {
    websiteId: 'web-bob-001',
    name: 'Hacked Product',
    category: 'Test',
    price: 1,
    stock: 1,
  });
  const res = await createProduct(ctx);
  assert.equal(res.status, 403);
});

// ---------------------------------------------------------------------------
// Test 7: Customer orders — only returns own website's orders
// ---------------------------------------------------------------------------
await it('Customer orders API returns only Customer A\'s orders', async () => {
  const ctx = makeContext(env, custA.token, {} as any, 'GET', undefined);
  const req = new Request('https://preview.pages.dev/api/customer/orders?websiteId=web-alice-001', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
  });
  const ctx2 = { ...ctx, request: req } as PagesContext;
  const res = await customerOrders(ctx2);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.orders.length, 1);
  assert.equal(data.orders[0].orderNumber, 'ORD-A-001');
});

await it('Customer orders API returns only Customer B\'s orders', async () => {
  const ctx = makeContext(env, custB.token, {} as any, 'GET', undefined);
  const req = new Request('https://preview.pages.dev/api/customer/orders?websiteId=web-bob-001', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custB.token}` },
  });
  const ctx2 = { ...ctx, request: req } as PagesContext;
  const res = await customerOrders(ctx2);
  const data = await res.json() as any;
  assert.equal(data.ok, true);
  assert.equal(data.orders.length, 1);
  assert.equal(data.orders[0].orderNumber, 'ORD-B-001');
});

// ---------------------------------------------------------------------------
// Test 8: Cross-tenant order access denied (403)
// ---------------------------------------------------------------------------
await it('Customer A CANNOT read Customer B\'s orders (403)', async () => {
  const ctx = makeContext(env, custA.token, {} as any, 'GET', undefined);
  const req = new Request('https://preview.pages.dev/api/customer/orders?websiteId=web-bob-001', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
  });
  const ctx2 = { ...ctx, request: req } as PagesContext;
  const res = await customerOrders(ctx2);
  assert.equal(res.status, 403);
});

// ---------------------------------------------------------------------------
// Test 9: Missing tables handled gracefully
// ---------------------------------------------------------------------------
await it('isMissingTableError detects missing table errors', () => {
  assert.equal(isMissingTableError(new Error('no such table: store_products')), true);
  assert.equal(isMissingTableError(new Error('no such column: owner_id')), true);
  assert.equal(isMissingTableError(new Error('some other error')), false);
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
console.log(`\n--- RESULTS: ${passed} passed, ${failed} failed ---`);
if (failed > 0) process.exit(1);
