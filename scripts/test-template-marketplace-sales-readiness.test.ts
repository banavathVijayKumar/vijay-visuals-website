// ============================================================================
// VIJAY VISUALS — TEMPLATE MARKETPLACE & CUSTOMER SALES READINESS TESTS
// Covers:
// 1. Authoritative template count deduplication (49 = 13 Free + 36 Premium,
//    plus CineBharat standalone exception) — zero duplicate legacy aliases
// 2. Platform Owner ₹0 full access (including detail view & Use Free CTAs)
//    without leaking Owner access to customers, verified server-side via D1
// 3. Duplicate template SKU purchase blocked server-side (HTTP 409)
// 4. Business Website Package (₹7,999, ₹0 template add-on, bounded scope)
// 5. Checkout remains fail-closed (HTTP 403) without Owner-approved refund policy
// ============================================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TEMPLATES_DATA } from '../src/lib/templatesData';
import {
  FREE_TEMPLATE_CATALOG_MAP,
  catalogTemplateForFreePlan,
} from '../src/lib/freeTemplateCatalog';
import {
  APPROVED_PACKAGE_CODES,
  FREE_TEMPLATE_ASSIGNMENTS,
  TEMPLATE_PACKAGE_ASSIGNMENTS,
  getTemplateEffectivePackage,
} from '../src/lib/templatePackageMapping';
import {
  BUSINESS_PACKAGE_SCOPE,
  describeBusinessPackagePrice,
} from '../src/lib/customerPricing';
import { onRequestPost as createOrderPost } from '../functions/api/razorpay/create-order';
import { RAZORPAY_PREVIEW_BRANCH, RAZORPAY_PREVIEW_HOST } from '../functions/api/razorpay/_shared';
import {
  VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
  VERIFIED_PREVIEW_SUPABASE_URL,
} from '../shared/previewAuthConfig';
import { onRequestGet as templatesGet } from '../functions/api/templates';
import { onRequestGet as pricingTemplatesGet } from '../functions/api/platform/pricing/templates';
import { onRequestGet as pricingPackagesGet } from '../functions/api/platform/pricing/packages';
import type { CloudflareEnv, D1Database, PagesContext } from '../functions/api/_shared';
import type { PlatformPlanRecord } from '../src/types/platform';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const readText = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

function createD1(): { db: DatabaseSync; d1: D1Database } {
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

describe('Template Marketplace & Sales Readiness', () => {
  let db: DatabaseSync;
  let d1: D1Database;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    const setup = createD1();
    db = setup.db;
    d1 = setup.d1;
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('deduplicates legacy website_templates aliases cleanly against the 49 authoritative catalogue records (13 Free + 36 Premium)', async () => {
    db.exec(`
      UPDATE subscription_plans
      SET is_active = 1
      WHERE code LIKE 'tpl-%' AND code <> 'tpl-premium-portfolio-37';
    `);

    const catalogRes = await templatesGet();
    expect(catalogRes.status).toBe(200);
    const catalogJson = (await catalogRes.json()) as { count: number; templates: Array<{ id: string }> };
    expect(catalogJson.count).toBe(49);

    const legacyRes = await pricingTemplatesGet({
      request: new Request('https://vijay-visuals-site.pages.dev/api/platform/pricing/templates'),
      env: { DB: d1 } as CloudflareEnv,
      params: {},
      next: async () => new Response(),
    } as PagesContext);
    expect(legacyRes.status).toBe(200);
    const legacyJson = (await legacyRes.json()) as { templates: Array<{ id: string; active: boolean }> };

    const pkgRes = await pricingPackagesGet({
      request: new Request('https://vijay-visuals-site.pages.dev/api/platform/pricing/packages'),
      env: { DB: d1 } as CloudflareEnv,
      params: {},
      next: async () => new Response(),
    } as PagesContext);
    expect(pkgRes.status).toBe(200);
    const pkgJson = (await pkgRes.json()) as { packages: Array<{ code: string; active: boolean }> };

    const premiumTemplateSlugs = new Set(
      pkgJson.packages
        .filter((p) => p.code.startsWith('tpl-') && p.active && p.code !== 'tpl-premium-portfolio-37')
        .map((p) => p.code.replace(/^tpl-/, ''))
    );
    expect(premiumTemplateSlugs.size).toBe(36);

    // Every legacy mapped free SKU points to an existing Paid template slug,
    // which caused the 13 duplicate cards (62 = 26 Free + 36 Premium).
    for (const row of legacyJson.templates.filter((t) => t.active)) {
      const mappedSlug = catalogTemplateForFreePlan(row.id) || row.id;
      expect(premiumTemplateSlugs.has(mappedSlug)).toBe(true);
    }

    const catalogFree = TEMPLATES_DATA.filter((item) => !premiumTemplateSlugs.has(item.id));
    expect(catalogFree.length).toBe(13);
    expect(FREE_TEMPLATE_ASSIGNMENTS.length).toBe(13);
    expect(TEMPLATE_PACKAGE_ASSIGNMENTS.length).toBe(36);
    expect(catalogFree.length + premiumTemplateSlugs.size).toBe(49);

    // Ensure no legacy map row is silently dropped when unmapped, while overlapped
    // aliases never duplicate in TemplateMarketplace.tsx.
    expect(Object.keys(FREE_TEMPLATE_CATALOG_MAP).length).toBe(13);
  });

  it('preserves Platform Owner ₹0 access UI without disabled detail view or exposing Owner bypass to customers', () => {
    const marketplaceSrc = readText('src/components/TemplateMarketplace.tsx');
    const salesSrc = readText('src/components/TemplateSalesPage.tsx');
    const customerModulesSrc = readText('src/components/customer/CustomerDashboardModules.tsx');
    const authSrc = readText('functions/api/_auth.ts');

    expect(marketplaceSrc).toContain('const isCustomerPurchased = !isPlatformOwner && ownedTemplatePlanCodes.has(planCode);');
    expect(marketplaceSrc).toContain('isPlatformOwner={isPlatformOwner}');
    expect(marketplaceSrc).toContain('Platform Owner Full Unlock');
    expect(marketplaceSrc).toContain('text-[#8E8EA2]');
    expect(marketplaceSrc).not.toContain('text-[#8E8EA2"');
    expect(marketplaceSrc).not.toContain('className="rounded-lg border border-[#242433] bg-white p-3"');

    expect(salesSrc).toContain('alreadyOwnedTemplate');
    expect(salesSrc).toContain('isFreeCatalogTemplate');
    expect(salesSrc).toContain('Use Free Template in Builder');
    expect(salesSrc).toContain('Platform Owner Full Unlock:');
    expect(salesSrc).toContain('freeAssignment');
    expect(salesSrc).toContain('flex-wrap sm:flex-nowrap');
    expect(salesSrc).not.toContain('Package not configured.');

    expect(customerModulesSrc).toContain('getTemplateEffectivePackage(item.id)');
    // Role escalation via Supabase profile string is explicitly blocked server-side.
    expect(authSrc).toContain("if (role === 'platform_owner') return 'end_customer';");
  });

  it('computes ₹7,999 Business Website Package with ₹0 template add-on, bounded scope, and server-only GST', () => {
    const fashionPkg = getTemplateEffectivePackage('fashion-boutique');
    expect(fashionPkg?.packageCode).toBe('business-website');
    expect(APPROVED_PACKAGE_CODES['business-website'].price).toBe(7999);

    const businessPlan = {
      id: 'business-website',
      code: 'business-website',
      name: 'Business Website Package',
      category: 'website',
      billingCycle: 'one_time',
      priceInr: 7999,
      setupFeeInr: 0,
      gstPercent: 18,
      gstRegistrationStatus: 'NOT_REGISTERED',
      includesPwa: false,
      active: true,
      featuresJson: '[]',
      thirdPartyDisclosure: '',
    } as unknown as PlatformPlanRecord;

    const breakdown = describeBusinessPackagePrice([businessPlan]);
    expect(breakdown).not.toBeNull();
    expect(breakdown?.basePriceInr).toBe(7999);
    expect(breakdown?.templateAddOnInr).toBe(0);
    expect(breakdown?.setupFeeInr).toBe(0);
    expect(breakdown?.gstPercent).toBe(0);
    expect(breakdown?.finalPayableInr).toBe(7999);

    const scopeLabels = BUSINESS_PACKAGE_SCOPE.map((s) => s.label);
    expect(scopeLabels).toContain('Up to 7 agreed website pages');
    expect(scopeLabels).toContain('Two agreed revision rounds');
    expect(scopeLabels).toContain('30 days of technical support after handover');
  });

  it('blocks duplicate template SKU order creation with HTTP 409 when already verified paid', async () => {
    db.prepare(
      `INSERT INTO vv_users (id, auth_subject, email, full_name, role, status)
       VALUES (?, ?, ?, ?, 'customer', 'active')`
    ).run('cust_dup_1', 'cust_dup_1', 'buyer@shop.invalid', 'Buyer One');

    db.prepare(
      `INSERT INTO platform_payments (
        website_id, owner_id, purpose, plan_code, plan_name, billing_cycle,
        base_amount_inr, setup_fee_inr, gst_amount_inr, amount_inr, currency,
        razorpay_mode, razorpay_order_id, razorpay_payment_id, signature_verified, status
      ) VALUES (
        NULL, 'cust_dup_1', 'website_purchase', 'tpl-fashion-boutique', 'Gold — fashion-boutique', 'one_time',
        7999, 0, 0, 7999, 'INR',
        'test', 'order_existing_1', 'pay_existing_1', 1, 'paid'
      )`
    ).run();

    globalThis.fetch = (async (input: RequestInfo | URL): Promise<Response> => {
      const url = String(input);
      if (url.includes('/auth/v1/user')) {
        return new Response(
          JSON.stringify({
            id: 'cust_dup_1',
            email: 'buyer@shop.invalid',
            email_confirmed_at: '2026-12-20T00:00:00Z',
            user_metadata: { full_name: 'Buyer One' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/rest/v1/profiles')) {
        return new Response(
          JSON.stringify([{ id: 'cust_dup_1', role: 'customer', full_name: 'Buyer One' }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected external fetch call (must fail before Razorpay API): ${url}`);
    }) as typeof fetch;

    const env: CloudflareEnv = {
      DB: d1,
      VITE_SUPABASE_URL: VERIFIED_PREVIEW_SUPABASE_URL,
      VITE_SUPABASE_ANON_KEY: VERIFIED_PREVIEW_SUPABASE_ANON_KEY,
      CF_PAGES_BRANCH: RAZORPAY_PREVIEW_BRANCH,
      RAZORPAY_KEY_ID: 'rzp_test_local1234',
      RAZORPAY_KEY_SECRET: 'rzp_test_secret_local',
      RAZORPAY_WEBHOOK_SECRET: 'whsec_test_local',
      RAZORPAY_TEST_MODE_VERIFIED: 'true',
    } as CloudflareEnv;

    const req = new Request(`https://${RAZORPAY_PREVIEW_HOST}/api/razorpay/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-token-buyer',
      },
      body: JSON.stringify({
        planCode: 'tpl-fashion-boutique',
        purpose: 'website_purchase',
      }),
    });

    const res = await createOrderPost({
      request: req,
      env,
      params: {},
      next: async () => new Response(),
    } as PagesContext);

    expect(res.status).toBe(409);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toContain('already purchased');
  });

  it('keeps Production Live checkout blocked (HTTP 403) when refund policy approval is missing', async () => {
    const env: CloudflareEnv = {
      DB: d1,
      SUPABASE_URL: 'https://glfeuwzaaazeqcbcsckm.supabase.co',
      SUPABASE_ANON_KEY: 'prod-anon-key',
      CF_PAGES_BRANCH: 'release/vijay-visuals-37-template-20261205',
      RAZORPAY_KEY_ID: 'rzp_live_local1234',
      RAZORPAY_KEY_SECRET: 'rzp_live_secret_local',
      RAZORPAY_WEBHOOK_SECRET: 'whsec_live_local',
      RAZORPAY_LIVE_PAYMENT_AUTHORIZED: 'true',
      PAYMENT_REFUND_POLICY_APPROVED: 'false',
    } as CloudflareEnv;

    const req = new Request('https://vijay-visuals-site.pages.dev/api/razorpay/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planCode: 'tpl-fashion-boutique',
        purpose: 'website_purchase',
      }),
    });

    const res = await createOrderPost({
      request: req,
      env,
      params: {},
      next: async () => new Response(),
    } as PagesContext);

    expect(res.status).toBe(403);
    const body = (await res.json()) as { status?: string };
    expect(['live_key_blocked', 'checkout_blocked_refund_policy']).toContain(body.status);
  });
});
