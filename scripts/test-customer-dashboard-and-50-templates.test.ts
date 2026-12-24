// ============================================================================
// VIJAY VISUALS — CUSTOMER DASHBOARD & 50-TEMPLATE REGRESSION SUITE
// Verifies:
// 1. Dynamic /api/customer/products/:id (PATCH, DELETE + cross-tenant 403)
// 2. Dynamic /api/customer/orders/:id/status (PATCH + cross-tenant 403 + validation)
// 3. Real CustomerDashboard & CustomerDashboardModules wiring (no synthetic loops/stubs, mobile nav)
// 4. All 50 templates (49 TEMPLATES_DATA + CineBharat #50), free tier #37-#49 mapping,
//    clean Telugu strings, /api/templates endpoint, and WebsiteBuilder vertical presets
// ============================================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { onRequestPatch as patchProductById, onRequestDelete as deleteProductById } from '../functions/api/customer/products/[id]';
import { onRequestPatch as patchOrderStatusById } from '../functions/api/customer/orders/[id]/status';
import { onRequestGet as getDomainsMy } from '../functions/api/domains/my';
import { onRequestGet as getMeApi, onRequestPatch as patchMeApi } from '../functions/api/me';
import { onRequestGet as getTemplatesApi } from '../functions/api/templates';
import { onRequestGet as getCustomerAiUsage } from '../functions/api/customer/ai-usage';
import { onRequestPost as postAiContentStudio } from '../functions/api/ai/content-studio';
import { onRequestGet as getCustomerDashboard } from '../functions/api/customer/dashboard';
import { onRequestGet as getTenantBySlug, onRequestPatch as patchTenantBySlug } from '../functions/api/tenants/[slug]';
import {
  TEMPLATES_DATA,
} from '../src/lib/templatesData';
import {
  FREE_TEMPLATE_CATALOG_MAP,
  FREE_TEMPLATE_COUNT,
} from '../src/lib/freeTemplateCatalog';
import {
  FREE_TEMPLATE_ASSIGNMENTS,
  TEMPLATE_PACKAGE_ASSIGNMENTS,
  getFreeTemplatePackage,
  getTemplateEffectivePackage,
} from '../src/lib/templatePackageMapping';
import {
  CINEBHARAT_PLAN_CODE,
  CINEBHARAT_TEMPLATE_ID,
} from '../src/data/cinebharatData';
import type { CloudflareEnv, D1Database, PagesContext } from '../functions/api/_shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const readText = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

function createInMemoryD1(): { db: DatabaseSync; d1: D1Database } {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(fs.readFileSync(path.join(root, 'cloudflare', 'd1', 'schema.sql'), 'utf8'));
  const migrationsDir = path.join(root, 'cloudflare', 'd1', 'migrations');
  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }

  const d1: D1Database = {
    prepare(sql: string) {
      let values: unknown[] = [];
      return {
        bind(...bound: unknown[]) {
          values = bound.map((v) => (v === undefined ? null : v));
          return this;
        },
        async first<T = unknown>(col?: string): Promise<T | null> {
          const row = db.prepare(sql).get(...(values as any[])) as Record<string, unknown> | undefined;
          if (!row) return null;
          return col ? (row[col] as T) : (row as T);
        },
        async all<T = unknown>() {
          return { results: db.prepare(sql).all(...(values as any[])) as T[], success: true };
        },
        async run() {
          const info = db.prepare(sql).run(...(values as any[]));
          return {
            success: true,
            meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
          };
        },
      } as any;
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

describe('Customer Dashboard Dynamic API Routes & Tenant Isolation', () => {
  let db: DatabaseSync;
  let env: CloudflareEnv;
  let originalFetch: typeof globalThis.fetch;
  let tokenMap: Record<string, { id: string; email: string; role: string }>;

  beforeEach(() => {
    const setup = createInMemoryD1();
    db = setup.db;
    env = makeEnv(setup.d1);
    tokenMap = {
      tok_a: { id: 'cust_a_uid', email: 'ownera@shop.invalid', role: 'customer' },
      tok_b: { id: 'cust_b_uid', email: 'ownerb@shop.invalid', role: 'customer' },
    };
    originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      const headers = new Headers(init?.headers || {});
      const token = (headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const user = tokenMap[token];
      if (url.includes('/auth/v1/user')) {
        if (!user) return new Response('{}', { status: 401 });
        return new Response(
          JSON.stringify({ id: user.id, email: user.email, user_metadata: { full_name: user.email } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/rest/v1/profiles')) {
        if (!user) return new Response('{}', { status: 401 });
        return new Response(
          JSON.stringify([{ id: user.id, full_name: user.email, role: user.role }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 500 });
    }) as typeof fetch;

    db.exec(`
      INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status, created_at, updated_at)
      VALUES
        ('cust_a_uid', 'supabase', 'cust_a_uid', 'ownera@shop.invalid', 'Owner A', 'customer', 'active', datetime('now'), datetime('now')),
        ('cust_b_uid', 'supabase', 'cust_b_uid', 'ownerb@shop.invalid', 'Owner B', 'customer', 'active', datetime('now'), datetime('now'));

      INSERT INTO customer_website_publications (website_id, owner_id, public_slug, business_name, website_json, status, created_at, updated_at)
      VALUES
        ('web_shop_a', 'cust_a_uid', 'shop-a', 'Shop A', '{"templateId":"modern-boutique","packageCode":"business-website"}', 'published', datetime('now'), datetime('now')),
        ('web_shop_b', 'cust_b_uid', 'shop-b', 'Shop B', '{"templateId":"coffee-shop","packageCode":"free-start"}', 'unpublished', datetime('now'), datetime('now'));

      INSERT INTO store_products (id, website_id, owner_id, sku, barcode, name, category, description, price_inr, compare_at_price_inr, stock_qty, low_stock_threshold, variants_json, images_json, is_active)
      VALUES
        (101, 'web_shop_a', 'cust_a_uid', 'SKU-101', '', 'Silk Saree', 'Apparel', 'Pure silk', 2499, 2999, 10, 3, '[]', '[]', 1);

      INSERT INTO store_orders (id, website_id, owner_id, order_number, customer_name, customer_phone, customer_email, shipping_address, items_json, subtotal_inr, discount_inr, shipping_inr, gst_inr, total_inr, coupon_code, payment_method, payment_status, order_status, created_at, updated_at)
      VALUES
        (201, 'web_shop_a', 'cust_a_uid', 'ORD-201', 'Ramesh', '+919876543210', 'ramesh@buyer.invalid', 'Hyderabad', '[]', 2499, 0, 0, 0, 2499, '', 'upi_manual', 'paid', 'placed', datetime('now'), datetime('now'));
    `);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function ctx<P extends Record<string, string>>(token: string, params: P, method: string, body?: unknown): PagesContext<P> {
    return {
      request: new Request('https://preview.pages.dev/api/test', {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env,
      params,
      next: async () => new Response(null, { status: 204 }),
    };
  }

  it('allows owner to PATCH and DELETE /api/customer/products/:id and blocks cross-tenant access with 403', async () => {
    const crossPatch = await patchProductById(
      ctx('tok_b', { id: '101' }, 'PATCH', { name: 'Hacked Name', price: 1 })
    );
    expect(crossPatch.status).toBe(403);

    const ownerPatch = await patchProductById(
      ctx('tok_a', { id: '101' }, 'PATCH', {
        name: 'Kanchipuram Silk Saree',
        price: 3299,
        compareAtPrice: 3999,
        specs: 'Handloom pure silk',
      })
    );
    expect(ownerPatch.status).toBe(200);
    const updatedRow = db.prepare('SELECT name, price_inr, compare_at_price_inr FROM store_products WHERE id = 101').get() as any;
    expect(updatedRow.name).toBe('Kanchipuram Silk Saree');
    expect(updatedRow.price_inr).toBe(3299);
    expect(updatedRow.compare_at_price_inr).toBe(3999);

    const crossDelete = await deleteProductById(ctx('tok_b', { id: '101' }, 'DELETE'));
    expect(crossDelete.status).toBe(403);

    const ownerDelete = await deleteProductById(ctx('tok_a', { id: '101' }, 'DELETE'));
    expect(ownerDelete.status).toBe(200);
    const remaining = db.prepare('SELECT id FROM store_products WHERE id = 101').get();
    expect(remaining).toBeUndefined();
  });

  it('allows owner to update order fulfillment status at PATCH /api/customer/orders/:id/status and blocks cross-tenant user', async () => {
    const crossRes = await patchOrderStatusById(
      ctx('tok_b', { id: '201' }, 'PATCH', { status: 'out_for_delivery' })
    );
    expect(crossRes.status).toBe(403);

    const badStatus = await patchOrderStatusById(
      ctx('tok_a', { id: '201' }, 'PATCH', { status: 'invalid_state' })
    );
    expect(badStatus.status).toBe(400);

    const okRes = await patchOrderStatusById(
      ctx('tok_a', { id: '201' }, 'PATCH', { status: 'out_for_delivery' })
    );
    expect(okRes.status).toBe(200);
    const row = db.prepare('SELECT order_status FROM store_orders WHERE id = 201').get() as any;
    expect(row.order_status).toBe('out_for_delivery');
  });

  it('persists PATCH /api/me full_name across GET /api/me and returns ok:true with camelCase fields on GET /api/domains/my', async () => {
    const patchRes = await patchMeApi(
      ctx('tok_a', {}, 'PATCH', { name: 'Owner A Updated', phone: '9876543210' })
    );
    expect(patchRes.status).toBe(200);

    const getRes = await getMeApi(ctx('tok_a', {}, 'GET'));
    expect(getRes.status).toBe(200);
    const meJson = (await getRes.json()) as { user: { name: string } };
    expect(meJson.user.name).toBe('Owner A Updated');

    const domRes = await getDomainsMy(ctx('tok_a', {}, 'GET'));
    expect(domRes.status).toBe(200);
    const domJson = (await domRes.json()) as { ok: boolean; domains: unknown[] };
    expect(domJson.ok).toBe(true);
    expect(Array.isArray(domJson.domains)).toBe(true);
  });
});

describe('Customer Dashboard Real Wiring & UI Hygiene', () => {
  const dashboardSrc = readText('src/components/customer/CustomerDashboard.tsx');
  const modulesSrc = readText('src/components/customer/CustomerDashboardModules.tsx');
  const productMgrSrc = readText('src/components/customer/ProductManager.tsx');
  const orderMgrSrc = readText('src/components/customer/OrderManager.tsx');

  it('contains zero synthetic placeholder loops, stub sections, or hardcoded fake emails', () => {
    for (const bad of ['StubSection', 'Coming soon', 'Product #', 'customer@example.com']) {
      expect(dashboardSrc).not.toContain(bad);
      expect(modulesSrc).not.toContain(bad);
    }
    expect(dashboardSrc).not.toContain('ORD-${10');
    expect(dashboardSrc).not.toMatch(/[\uFFFD\u0400-\u04FF]/);
    expect(modulesSrc).not.toMatch(/[\uFFFD\u0400-\u04FF]/);
  });

  it('preserves required exports, mobile drawer navigation, and tenant-scoped API endpoints', () => {
    expect(dashboardSrc).toContain('export const PACKAGE_TIER_ORDER');
    expect(dashboardSrc).toContain('export const tierLabel');
    expect(dashboardSrc).toContain('CustomerDashboardProps');
    expect(dashboardSrc).toContain('mobileMenuOpen');
    expect(dashboardSrc).toContain('md:hidden');

    const combined = `${dashboardSrc}\n${modulesSrc}`;
    expect(modulesSrc).toContain('/api/owner/tenants/${w.id}/publish');
    expect(modulesSrc).toContain('/api/owner/tenants/${tenantId}/crm');
    expect(combined).toContain('/appointments');
    expect(modulesSrc).toContain('/api/owner/appointments/${id}');
    expect(combined).toContain('/enquiries');
    expect(modulesSrc).toContain('/api/customer/services');
    expect(modulesSrc).toContain('/api/payments/platform/history');
    expect(modulesSrc).toContain('/api/customer/tickets');
    expect(modulesSrc).toContain('/api/tickets');
    expect(modulesSrc).toContain('/api/me');

    expect(productMgrSrc).toContain('/api/customer/products');
    expect(productMgrSrc).toContain('compareAtPrice');
    expect(orderMgrSrc).toContain('/api/customer/orders/${orderId}/status');
  });
});

describe('50-Template Coverage, Free Tier #37-#49 Mapping & WebsiteBuilder Vertical Presets', () => {
  const mappingSrc = readText('src/lib/templatePackageMapping.ts');
  const builderSrc = readText('src/components/WebsiteBuilder.tsx');

  it('keeps 36 paid templates + 13 free templates = 49 showcase templates + #50 CineBharat separate', () => {
    expect(TEMPLATES_DATA.length).toBe(49);
    expect(TEMPLATE_PACKAGE_ASSIGNMENTS.length).toBe(36);
    expect(FREE_TEMPLATE_COUNT).toBe(13);
    expect(FREE_TEMPLATE_ASSIGNMENTS.length).toBe(13);
    expect(CINEBHARAT_TEMPLATE_ID).toBe('cinebharat-premium');
    expect(CINEBHARAT_PLAN_CODE).toBe('portal-cinebharat-premium');
    expect(TEMPLATES_DATA.some((t) => t.id === CINEBHARAT_TEMPLATE_ID)).toBe(false);

    for (const template of TEMPLATES_DATA) {
      const effective = getTemplateEffectivePackage(template.id);
      expect(effective).not.toBeNull();
      expect(effective!.packageCode).toBeTruthy();
      expect(effective!.packageName).toBeTruthy();
    }

    for (const assign of FREE_TEMPLATE_ASSIGNMENTS) {
      const freeAssign = getFreeTemplatePackage(assign.templateId);
      expect(freeAssign).toBeDefined();
      expect(freeAssign!.packageCode).toBe('free-start');
      const eff = getTemplateEffectivePackage(assign.templateId);
      expect(eff).not.toBeNull();
      expect(eff!.price).toBe(0);
    }

    const templateIds = new Set(TEMPLATES_DATA.map((t) => t.id));
    for (const mappedSlug of Object.values(FREE_TEMPLATE_CATALOG_MAP)) {
      expect(templateIds.has(mappedSlug)).toBe(true);
    }
  });

  it('serves all 49 templates with non-null package metadata and existing public assets via GET /api/templates', async () => {
    const res = await getTemplatesApi({
      request: new Request('https://preview-unified-completion.vijay-visuals-site.pages.dev/api/templates'),
      env: {} as CloudflareEnv,
      params: {},
      next: async () => new Response(null, { status: 204 }),
    });
    expect(res.status).toBe(200);
    const payload = (await res.json()) as { count: number; templates: Array<Record<string, any>> };
    expect(payload.count).toBe(49);
    expect(payload.templates.length).toBe(49);

    for (const tpl of payload.templates) {
      expect(tpl.package_code).toBeTruthy();
      expect(tpl.package_name).toBeTruthy();
      expect(typeof tpl.assets?.hero).toBe('string');
      expect(typeof tpl.assets?.logo).toBe('string');
      expect(Array.isArray(tpl.assets?.gallery)).toBe(true);
      expect(tpl.assets.gallery.length).toBeGreaterThanOrEqual(3);

      const heroFile = path.join(root, 'public', tpl.assets.hero.replace(/^\//, ''));
      const logoFile = path.join(root, 'public', tpl.assets.logo.replace(/^\//, ''));
      expect(fs.existsSync(heroFile)).toBe(true);
      expect(fs.existsSync(logoFile)).toBe(true);
    }
  });

  it('contains clean Telugu copy in templatePackageMapping and exposes vertical guide + social/spec fields in WebsiteBuilder', () => {
    expect(mappingSrc).not.toMatch(/[\u0400-\u04FF]/);
    expect(mappingSrc).not.toContain('??');

    expect(builderSrc).toContain('Vertical Guide');
    expect(builderSrc).toContain('Apply Vertical Preset');
    expect(builderSrc).toContain('YouTube URL');
    expect(builderSrc).toContain('External Website URL (Optional)');
    expect(builderSrc).toContain('Product specs or highlights');
  });

  it('renders hostingGrants in Domain & Hosting, normalizes DomainConnector fields, and passes current_password on password update', () => {
    const domainConnectorSrc = readText('src/components/customer/DomainConnector.tsx');
    const modulesSrc = readText('src/components/customer/CustomerDashboardModules.tsx');
    const dashSrc = readText('src/components/customer/CustomerDashboard.tsx');
    const marketplaceSrc = readText('src/components/TemplateMarketplace.tsx');
    const storefrontSrc = readText('src/components/StorefrontView.tsx');

    expect(domainConnectorSrc).toContain('res.ok || Array.isArray(res.domains)');
    expect(domainConnectorSrc).toContain('d.sslStatus || d.ssl_status');
    expect(domainConnectorSrc).toContain('/api/domains/websites/${encodeURIComponent(websiteId)}/${domainId}/verify');
    expect(domainConnectorSrc).toContain('d.verificationToken');

    expect(modulesSrc).toContain('w.hostingGrants');
    expect(modulesSrc).toContain('current_password: currentPassword');
    expect(modulesSrc).toContain('CustomerTemplatesPanel');
    expect(modulesSrc).toContain('CustomerAiToolsPanel');
    expect(modulesSrc).toContain('CustomerNotificationsPanel');
    expect(modulesSrc).toContain('/api/customer/ai-usage?websiteId=');
    expect(modulesSrc).toContain('/api/ai/content-studio');
    expect(modulesSrc).toContain('/api/customer/package-status?websiteId=');
    expect(modulesSrc).toContain('allOfflinePayments');
    expect(modulesSrc).not.toMatch(/[\u0400-\u04FF]/);

    expect(dashSrc).toContain("id: 'templates'");
    expect(dashSrc).toContain("id: 'ai_tools'");
    expect(dashSrc).toContain("id: 'notifications'");
    expect(dashSrc).toContain("setActiveSection('notifications')");
    expect(dashSrc).not.toMatch(/[\u0400-\u04FF]/);

    expect(builderSrc).toContain('mapLocation');
    expect(builderSrc).toContain('beforeunload');
    expect(builderSrc).toContain('vv_builder_draft_');
    expect(storefrontSrc).toContain('tenant.mapLocation');
    expect(storefrontSrc).toContain('Open Map');
    expect(marketplaceSrc).toContain('catalogExtras');
  });
});

describe('Phase 2 Customer Dashboard AI Usage, Offline Payments, Phone Persistence & Map Location', () => {
  let db: DatabaseSync;
  let env: CloudflareEnv;
  let originalFetch: typeof globalThis.fetch;
  let tokenMap: Record<string, { id: string; email: string; role: string }>;

  beforeEach(() => {
    const setup = createInMemoryD1();
    db = setup.db;
    env = makeEnv(setup.d1);
    tokenMap = {
      tok_a: { id: 'cust_a_uid', email: 'ownera@shop.invalid', role: 'customer' },
      tok_b: { id: 'cust_b_uid', email: 'ownerb@shop.invalid', role: 'customer' },
    };
    originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      const headers = new Headers(init?.headers || {});
      const token = (headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const user = tokenMap[token];
      if (url.includes('/auth/v1/user')) {
        if (!user) return new Response('{}', { status: 401 });
        return new Response(
          JSON.stringify({ id: user.id, email: user.email, user_metadata: { full_name: 'Owner A' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/rest/v1/profiles')) {
        if (!user) return new Response('{}', { status: 401 });
        return new Response(
          JSON.stringify([{ id: user.id, full_name: 'Owner A', role: user.role }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 500 });
    }) as typeof fetch;

    db.exec(`
      INSERT INTO vv_users (id, auth_provider, auth_subject, email, full_name, role, status, created_at, updated_at)
      VALUES
        ('cust_a_uid', 'supabase', 'cust_a_uid', 'ownera@shop.invalid', 'Owner A', 'customer', 'active', datetime('now'), datetime('now')),
        ('cust_b_uid', 'supabase', 'cust_b_uid', 'ownerb@shop.invalid', 'Owner B', 'customer', 'active', datetime('now'), datetime('now'));

      INSERT INTO customer_website_publications (website_id, owner_id, public_slug, business_name, website_json, status, created_at, updated_at)
      VALUES
        ('web_shop_a', 'cust_a_uid', 'shop-a', 'Shop A', '{"templateId":"clothing-store","packageCode":"business-website"}', 'published', datetime('now'), datetime('now')),
        ('web_shop_b', 'cust_b_uid', 'shop-b', 'Shop B', '{"templateId":"coffee-shop","packageCode":"free-start"}', 'unpublished', datetime('now'), datetime('now'));
    `);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function makeReq(url: string, token?: string, method = 'GET', body?: unknown): PagesContext<Record<string, string>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return {
      request: new Request(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env,
      params: {},
      next: async () => new Response(null, { status: 204 }),
    };
  }

  it('meters /api/customer/ai-usage + /api/ai/content-studio idempotently and enforces 401/400/403', async () => {
    const unauth = await getCustomerAiUsage(
      makeReq('https://preview.pages.dev/api/customer/ai-usage?websiteId=web_shop_a')
    );
    expect(unauth.status).toBe(401);

    const missingParam = await getCustomerAiUsage(
      makeReq('https://preview.pages.dev/api/customer/ai-usage', 'tok_a')
    );
    expect(missingParam.status).toBe(400);

    const crossTenant = await getCustomerAiUsage(
      makeReq('https://preview.pages.dev/api/customer/ai-usage?websiteId=web_shop_a', 'tok_b')
    );
    expect(crossTenant.status).toBe(403);

    const initialRes = await getCustomerAiUsage(
      makeReq('https://preview.pages.dev/api/customer/ai-usage?websiteId=web_shop_a', 'tok_a')
    );
    expect(initialRes.status).toBe(200);
    const initialBody = (await initialRes.json()) as any;
    expect(initialBody.creditsQuota).toBeGreaterThanOrEqual(100);
    expect(initialBody.creditsUsed).toBe(0);

    const gen1 = await postAiContentStudio(
      makeReq('https://preview.pages.dev/api/ai/content-studio', 'tok_a', 'POST', {
        tenantId: 'web_shop_a',
        mode: 'seo_metadata',
        topic: 'Silk Sarees',
        language: 'en',
        requestId: 'qa-req-idemp-1',
      })
    );
    expect(gen1.status).toBe(200);
    const gen1Body = (await gen1.json()) as any;
    expect(gen1Body.output).toContain('CONTENT STUDIO');

    // Duplicate click with same requestId does not deduct extra credit
    const genDup = await postAiContentStudio(
      makeReq('https://preview.pages.dev/api/ai/content-studio', 'tok_a', 'POST', {
        tenantId: 'web_shop_a',
        mode: 'seo_metadata',
        topic: 'Silk Sarees',
        language: 'en',
        requestId: 'qa-req-idemp-1',
      })
    );
    expect(genDup.status).toBe(200);
    const genDupBody = (await genDup.json()) as any;
    expect(genDupBody.isDuplicate).toBe(true);

    const afterRes = await getCustomerAiUsage(
      makeReq('https://preview.pages.dev/api/customer/ai-usage?websiteId=web_shop_a', 'tok_a')
    );
    expect(afterRes.status).toBe(200);
    const afterBody = (await afterRes.json()) as any;
    expect(afterBody.creditsUsed).toBe(1);
    expect(afterBody.recentUsage.length).toBe(1);
  });

  it('auto-upgrades legacy tenant_ai_usage missing idempotency_scope column and completes content generation', async () => {
    db.exec(`
      DROP TABLE IF EXISTS tenant_ai_usage;
      CREATE TABLE tenant_ai_usage (
        id TEXT PRIMARY KEY,
        website_id TEXT NOT NULL,
        tenant_rowid INTEGER,
        user_id TEXT NOT NULL,
        service_slug TEXT NOT NULL,
        request_id TEXT NOT NULL UNIQUE,
        provider TEXT NOT NULL DEFAULT 'gemini',
        model TEXT NOT NULL,
        credits_deducted INTEGER NOT NULL DEFAULT 1,
        billing_period TEXT NOT NULL,
        status TEXT NOT NULL,
        prompt_snippet TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const gen = await postAiContentStudio(
      makeReq('https://preview.pages.dev/api/ai/content-studio', 'tok_a', 'POST', {
        tenantId: 'web_shop_a',
        mode: 'ad_campaign',
        topic: 'Handmade Sarees Launch',
        language: 'en',
        requestId: 'qa-legacy-upgrade-1',
      })
    );
    expect(gen.status).toBe(200);
    const genBody = (await gen.json()) as any;
    expect(genBody.creditsUsed).toBe(1);
  });

  it('returns offlinePayments summary and tenant-isolated websites in GET /api/customer/dashboard', async () => {
    const invalidTok = await getCustomerDashboard(
      makeReq('https://preview.pages.dev/api/customer/dashboard', 'tok_expired_invalid')
    );
    expect(invalidTok.status).toBe(401);

    db.exec(`
      INSERT INTO offline_payment_records (
        website_id, owner_id, customer_email, plan_code, plan_name,
        expected_amount_inr, amount_inr, currency, method, payment_date,
        reference_number, receipt_note, notes, payment_kind, status,
        recorded_by_owner_id, recorded_by_owner_email, created_at, updated_at
      ) VALUES
        ('web_shop_a', 'cust_a_uid', 'ownera@shop.invalid', 'business-website', 'Gold Website', 7999, 3000, 'INR', 'cash', '2026-12-23', 'VV-OFF-A1', 'Cash advance', '', 'partial', 'verified', 'owner_1', 'vk66278@gmail.com', datetime('now'), datetime('now')),
        ('web_shop_a', 'cust_a_uid', 'ownera@shop.invalid', 'business-website', 'Gold Website', 7999, 4999, 'INR', 'upi', '2026-12-23', 'VV-OFF-A2', 'Pending balance', '', 'full', 'recorded', 'owner_1', 'vk66278@gmail.com', datetime('now'), datetime('now'));
    `);

    const dashRes = await getCustomerDashboard(
      makeReq('https://preview.pages.dev/api/customer/dashboard', 'tok_a')
    );
    expect(dashRes.status).toBe(200);
    const dashBody = (await dashRes.json()) as any;
    expect(dashBody.websites.length).toBe(1);
    expect(dashBody.websites[0].websiteId).toBe('web_shop_a');
    expect(dashBody.websites[0].offlinePayments.length).toBe(2);
    expect(dashBody.websites[0].offlineSummary.totalVerifiedInr).toBe(3000);
    expect(dashBody.websites[0].offlineSummary.totalPendingInr).toBe(4999);
  });

  it('persists phone via PATCH /api/me even without savedAddressesJson', async () => {
    const patchRes = await patchMeApi(
      makeReq('https://preview.pages.dev/api/me', 'tok_a', 'PATCH', {
        name: 'Owner A Reloaded',
        phone: '+919848012345',
      })
    );
    expect(patchRes.status).toBe(200);

    const getRes = await getMeApi(makeReq('https://preview.pages.dev/api/me', 'tok_a'));
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as any;
    expect(getBody.user.name).toBe('Owner A Reloaded');
    expect(getBody.user.phone).toBe('+919848012345');
  });

  it('validates mapLocation HTTPS URL on PATCH /api/tenants/:slug and exposes it on public GET', async () => {
    const badPatch = await patchTenantBySlug({
      request: new Request('https://preview.pages.dev/api/tenants/shop-a', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok_a' },
        body: JSON.stringify({ mapLocation: 'javascript:alert(1)' }),
      }),
      env,
      params: { slug: 'shop-a' },
      next: async () => new Response(null, { status: 204 }),
    });
    expect(badPatch.status).toBe(400);

    const okPatch = await patchTenantBySlug({
      request: new Request('https://preview.pages.dev/api/tenants/shop-a', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok_a' },
        body: JSON.stringify({ mapLocation: 'https://maps.google.com/?q=Vijayawada' }),
      }),
      env,
      params: { slug: 'shop-a' },
      next: async () => new Response(null, { status: 204 }),
    });
    expect(okPatch.status).toBe(200);

    const publicGet = await getTenantBySlug({
      request: new Request('https://preview.pages.dev/api/tenants/shop-a'),
      env,
      params: { slug: 'shop-a' },
      next: async () => new Response(null, { status: 204 }),
    });
    expect(publicGet.status).toBe(200);
    const pubBody = (await publicGet.json()) as any;
    expect(pubBody.tenant.mapLocation).toBe('https://maps.google.com/?q=Vijayawada');
  });
});
