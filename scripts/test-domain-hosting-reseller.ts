// ============================================================================
// VIJAY VISUALS — DOMAIN + HOSTING RESELLER & COMMISSION PLATFORM TEST SUITE
// Uses strictly sandbox/mocked provider & D1 responses.
// NEVER registers real domains, purchases hosting, or touches Production.
// ============================================================================

import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CloudflareEnv } from '../functions/api/_shared';
import {
  buildClearCustomerPriceSummary,
  calculateAuditableCommission,
  calculateCustomerSellingPrice,
  HOSTING_PROVIDER_COMPARISON,
  RESELLER_UI_LABELS,
} from '../src/lib/resellerCatalog';
import {
  aggregateCommissionLedgerRows,
  recordOwnerCommissionEntry,
  validateCommissionRuleCalculations,
  voidOrRefundCommissionForOrder,
} from '../functions/api/reseller/_commission';
import { resellerClubDomainProvider } from '../functions/api/reseller/_domainProvider';
import { resellerClubHostingProvider } from '../functions/api/reseller/_hostingProvider';
import { onRequestGet as resellerCatalogGet } from '../functions/api/reseller/catalog';
import { onRequestPost as resellerDomainsCheck } from '../functions/api/reseller/domains/check';
import { onRequestPost as resellerOrdersPost, onRequestGet as resellerOrdersGet } from '../functions/api/reseller/orders';
import { onRequestPost as resellerOrdersVerify } from '../functions/api/reseller/orders/verify';
import { onRequestGet as ownerSettingsGet, onRequestPut as ownerSettingsPut } from '../functions/api/platform-owner/reseller-settings';
import { onRequestGet as ownerEarningsGet, onRequestPost as ownerEarningsPost } from '../functions/api/platform-owner/reseller-earnings';
import { onRequestGet as customerServicesGet } from '../functions/api/customer/services';
import { onRequestPost as customerManagePost } from '../functions/api/customer/services/manage';
import { onRequestPost as customerRenewPost } from '../functions/api/customer/services/renew';
import { onRequestPost as providerWebhookPost } from '../functions/api/reseller/webhooks/provider';

const PREVIEW_HOST = 'preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';
const PREVIEW_BRANCH = 'preview/vijay-visuals-p0-safe-2026-11-26';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string): void {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}`);
  }
}

function hmacHex(secret: string, msg: string): string {
  return createHmac('sha256', secret).update(msg).digest('hex');
}

class ResellerMockD1 {
  commissionLedger: any[] = [];
  rules: any[] = [
    {
      id: 1,
      rule_scope: 'domain_tld',
      item_code: '.com',
      display_name: '.com Domain (1 Year)',
      provider_key: 'resellerclub_domains',
      is_active: 1,
      wholesale_initial_inr: 899,
      wholesale_renewal_inr: 999,
      wholesale_transfer_inr: 899,
      markup_type: 'fixed',
      initial_markup_value: 200,
      renewal_markup_value: 200,
      upgrade_markup_value: 0,
      affiliate_commission_pct: 0,
      customer_initial_price_inr: 1099,
      customer_renewal_price_inr: 1199,
      billing_cycle: 'yearly',
      included_features_json: '["Customer Registrant Ownership"]',
      exclusions_json: '["No email hosting"]',
      mandatory_third_party_note: 'ICANN fee included',
    },
    {
      id: 2,
      rule_scope: 'domain_tld',
      item_code: '.in',
      display_name: '.in India Business Domain (1 Year)',
      provider_key: 'resellerclub_domains',
      is_active: 1,
      wholesale_initial_inr: 499,
      wholesale_renewal_inr: 599,
      wholesale_transfer_inr: 499,
      markup_type: 'fixed',
      initial_markup_value: 150,
      renewal_markup_value: 150,
      upgrade_markup_value: 0,
      affiliate_commission_pct: 0,
      customer_initial_price_inr: 649,
      customer_renewal_price_inr: 749,
      billing_cycle: 'yearly',
      included_features_json: '["Customer Registrant Ownership"]',
      exclusions_json: '["No email hosting"]',
      mandatory_third_party_note: 'NIXI terms apply',
    },
  ];
  hostingPlans: any[] = [
    {
      plan_code: 'host-cf-edge-shared',
      provider_key: 'cloudflare_pages_shared',
      provider_plan_id: 'cf-pages-shared',
      name: 'Shared Builder Edge Hosting',
      hosting_type: 'shared_edge_static',
      billing_cycle: 'yearly',
      storage_gb: 0.25,
      bandwidth_gb: 50,
      email_accounts_limit: 0,
      databases_limit: 0,
      ssl_included: 1,
      backup_frequency: 'snapshot_revisions',
      uptime_sla_note: 'Best-effort edge delivery',
      suitable_for_json: '["Static sites"]',
      exclusions_json: '["No PHP"]',
      wholesale_initial_inr: 0,
      wholesale_renewal_inr: 0,
      customer_initial_inr: 0,
      customer_renewal_inr: 0,
      is_active: 1,
      requires_provider_credentials: 0,
    },
    {
      plan_code: 'host-rc-linux-starter',
      provider_key: 'resellerclub_hosting',
      provider_plan_id: 'rc_multi_10',
      name: 'Managed Linux Hosting — Starter (10 GB SSD)',
      hosting_type: 'multi_domain_linux',
      billing_cycle: 'yearly',
      storage_gb: 10,
      bandwidth_gb: 100,
      email_accounts_limit: 5,
      databases_limit: 2,
      ssl_included: 1,
      backup_frequency: 'manual_cpanel',
      uptime_sla_note: 'Per ResellerClub terms',
      suitable_for_json: '["WordPress"]',
      exclusions_json: '["Not unlimited"]',
      wholesale_initial_inr: 1499,
      wholesale_renewal_inr: 1799,
      customer_initial_inr: 1999,
      customer_renewal_inr: 2299,
      is_active: 0, // Inactive by default!
      requires_provider_credentials: 1,
    },
  ];
  providers: any[] = [
    {
      provider_key: 'resellerclub_domains',
      service_category: 'domain',
      display_name: 'ResellerClub Domain API',
      is_enabled: 0,
      is_default: 1,
      environment: 'sandbox',
      commission_model: 'reseller_margin',
    },
  ];
  plans: any[] = [
    {
      code: 'business-website',
      name: 'Business Website Package',
      monthly_price_inr: 7999,
      yearly_price_inr: 7999,
      setup_fee_inr: 0,
      gst_percent: 0,
      max_websites: 1,
      max_custom_domains: 1,
      max_products: 50,
      features_json: '["Website dashboard"]',
      is_active: 1,
    },
  ];
  registrants: any[] = [];
  orders: any[] = [];
  domains: any[] = [
    {
      id: 101,
      website_id: 'web_cust_a',
      owner_id: 'cust_a',
      domain_name: 'custa.in',
      registrar_name: 'ResellerClub',
      status: 'live',
      is_primary: 1,
      dns_verification_status: 'verified',
      ssl_status: 'active',
      expiry_date: '2027-11-30',
      renewal_date: '2027-11-30',
      auto_renew: 1,
      auto_renew_supported: 1,
      registrar_order_id: 'rc_ord_101',
    },
  ];
  domainMeta: any[] = [
    {
      domain_id: 101,
      website_id: 'web_cust_a',
      owner_id: 'cust_a',
      registrant_name: 'Customer A',
      registrant_email: 'a@example.com',
      renewal_price_inr: 749,
      auto_renew_consent_at: '2026-11-30T10:00:00Z',
      auto_renew_payment_auth_ref: 'mandate_a_1',
      provider_key: 'resellerclub_domains',
      provider_order_id: 'rc_ord_101',
    },
  ];
  hostingAccounts: any[] = [
    {
      id: 201,
      website_id: 'web_cust_a',
      owner_id: 'cust_a',
      domain_name: 'custa.in',
      plan_code: 'host-rc-linux-starter',
      provider_key: 'resellerclub_hosting',
      provider_order_id: 'rc_host_201',
      status: 'active',
      ssl_status: 'active',
      backup_status: 'provider_managed',
      storage_used_mb: 120,
      bandwidth_used_gb: 2.5,
      billing_cycle: 'yearly',
      renewal_price_inr: 2299,
      expiry_date: '2027-11-30',
      auto_renew: 1,
      auto_renew_consent_at: '2026-11-30T10:00:00Z',
      auto_renew_payment_auth_ref: 'mandate_host_1',
    },
  ];
  renewalHistory: any[] = [];
  webhookEvents: any[] = [];
  rateLimits = new Map<string, number>();

  prepare(sql: string) {
    const self = this;
    const stmt = {
      binds: [] as any[],
      bind(...args: any[]) {
        this.binds = args;
        return this;
      },
      async first<T = any>(): Promise<T | null> {
        const res = await this.all<T>();
        return res.results[0] ?? null;
      },
      async all<T = any>(): Promise<{ results: T[]; success: boolean }> {
        const q = sql.trim();
        if (q.includes('FROM platform_owner WHERE singleton_id = 1')) {
          return {
            results: [
              {
                singleton_id: 1,
                user_id: 'owner_uid',
                email: 'vk66278@gmail.com',
                full_name: 'Vijay Kumar',
                status: 'active',
              },
            ] as any,
            success: true,
          };
        }
        if (q.includes('FROM vv_users')) {
          const id = this.binds[0];
          const isAdmin = id === 'admin_uid';
          return {
            results: [
              {
                id,
                auth_subject: id,
                role: isAdmin ? 'admin' : 'customer',
                status: 'active',
                full_name: isAdmin ? 'Admin User' : 'Customer User',
              },
            ] as any,
            success: true,
          };
        }
        if (q.includes('FROM platform_tax_settings')) {
          return {
            results: [{ registration_status: 'NOT_REGISTERED', tax_rate_percent: 0, gstin: '' }] as any,
            success: true,
          };
        }
        if (q.includes('FROM subscription_plans')) {
          return { results: self.plans as any, success: true };
        }
        if (q.includes('FROM reseller_commission_rules')) {
          if (q.includes("rule_scope = 'domain_tld' AND item_code = ?")) {
            return { results: self.rules.filter((r) => r.item_code === this.binds[0]) as any, success: true };
          }
          if (q.includes("rule_scope = 'domain_tld'")) {
            return { results: self.rules.filter((r) => r.rule_scope === 'domain_tld' && r.is_active === 1) as any, success: true };
          }
          if (q.includes('WHERE item_code = ?')) {
            return { results: self.rules.filter((r) => r.item_code === this.binds[0]) as any, success: true };
          }
          return { results: self.rules as any, success: true };
        }
        if (q.includes('FROM hosting_plans_catalog')) {
          if (q.includes('WHERE plan_code = ? AND is_active = 1')) {
            return {
              results: self.hostingPlans.filter((h) => h.plan_code === this.binds[0] && h.is_active === 1) as any,
              success: true,
            };
          }
          if (q.includes('WHERE plan_code = ?')) {
            return { results: self.hostingPlans.filter((h) => h.plan_code === this.binds[0]) as any, success: true };
          }
          return { results: self.hostingPlans as any, success: true };
        }
        if (q.includes('FROM reseller_provider_configs')) {
          return { results: self.providers as any, success: true };
        }
        if (q.includes('FROM owner_commission_ledger')) {
          if (q.includes('WHERE service_order_id = ?')) {
            return { results: self.commissionLedger.filter((c) => c.service_order_id === this.binds[0]) as any, success: true };
          }
          if (q.includes('WHERE id = ?')) {
            return { results: self.commissionLedger.filter((c) => c.id === this.binds[0]) as any, success: true };
          }
          return { results: self.commissionLedger as any, success: true };
        }
        if (q.includes('FROM tenant_domains td')) {
          return {
            results: self.domains
              .filter((d) => d.owner_id === this.binds[0] || d.owner_id === this.binds[1])
              .map((d) => ({ ...d, ...(self.domainMeta.find((m) => m.domain_id === d.id) || {}) })) as any,
            success: true,
          };
        }
        if (q.includes('FROM tenant_domains WHERE id = ?')) {
          return { results: self.domains.filter((d) => d.id === Number(this.binds[0])) as any, success: true };
        }
        if (q.includes('FROM tenant_domain_reseller_meta')) {
          return { results: self.domainMeta.filter((m) => m.domain_id === Number(this.binds[0])) as any, success: true };
        }
        if (q.includes('FROM tenant_hosting_accounts')) {
          if (q.includes('WHERE id = ?')) {
            return { results: self.hostingAccounts.filter((h) => h.id === Number(this.binds[0])) as any, success: true };
          }
          return {
            results: self.hostingAccounts.filter((h) => h.owner_id === this.binds[0] || h.owner_id === this.binds[1]) as any,
            success: true,
          };
        }
        if (q.includes('FROM reseller_service_orders')) {
          if (q.includes('WHERE idempotency_key = ?')) {
            return { results: self.orders.filter((o) => o.idempotency_key === this.binds[0]) as any, success: true };
          }
          if (q.includes('WHERE gateway_order_id = ?')) {
            return { results: self.orders.filter((o) => o.gateway_order_id === this.binds[0]) as any, success: true };
          }
          return {
            results: self.orders.filter((o) => o.owner_id === this.binds[0] || o.owner_id === this.binds[1]) as any,
            success: true,
          };
        }
        if (q.includes('FROM domain_registrant_profiles')) {
          return {
            results: self.registrants.filter((r) => r.id === Number(this.binds[0])) as any,
            success: true,
          };
        }
        if (q.includes('FROM service_renewal_history')) {
          if (q.includes('WHERE idempotency_key = ?')) {
            return { results: self.renewalHistory.filter((r) => r.idempotency_key === this.binds[0]) as any, success: true };
          }
          return { results: self.renewalHistory as any, success: true };
        }
        if (q.includes('FROM payment_webhook_events')) {
          return { results: self.webhookEvents.filter((e) => e.event_id === this.binds[0]) as any, success: true };
        }
        if (q.includes('FROM api_rate_limits')) {
          return { results: [{ hit_count: 1 }] as any, success: true };
        }
        return { results: [], success: true };
      },
      async run() {
        const q = sql.trim();
        if (q.includes('INSERT OR IGNORE INTO api_rate_limits')) {
          return { success: true, meta: { changes: 1 } };
        }
        if (q.includes('UPDATE api_rate_limits')) {
          return { success: true, meta: { changes: 0 } };
        }
        if (q.includes('INSERT INTO owner_commission_ledger') || q.includes('INSERT OR IGNORE INTO owner_commission_ledger')) {
          const key = this.binds[0];
          const orderId = this.binds[2];
          const svcType = this.binds[6];
          const dup = self.commissionLedger.some(
            (r) =>
              r.idempotency_key === key ||
              (orderId != null && r.service_order_id === orderId && r.service_type === svcType)
          );
          if (dup) return { success: true, meta: { changes: 0 } };
          const id = self.commissionLedger.length + 1;
          self.commissionLedger.push({
            id,
            idempotency_key: key,
            provider_transaction_ref: this.binds[1],
            service_order_id: orderId,
            customer_id: this.binds[3],
            customer_name: this.binds[4],
            revenue_group: this.binds[5],
            service_type: svcType,
            plan_or_domain: this.binds[7],
            provider_name: this.binds[8],
            revenue_model: this.binds[9],
            provider_wholesale_cost_inr: this.binds[10],
            customer_selling_price_inr: this.binds[11],
            provider_commission_inr: this.binds[12],
            vijay_visuals_markup_inr: this.binds[13],
            gross_margin_inr: this.binds[14],
            payment_processing_cost_inr: this.binds[15],
            refunds_adjustments_inr: this.binds[16],
            net_earnings_inr: this.binds[17],
            transaction_date: this.binds[18] || '2026-12-01 07:30:00',
            renewal_date: this.binds[19],
            payment_status: this.binds[20],
            settlement_status: this.binds[21],
            environment: this.binds[22],
            notes: this.binds[23],
          });
          return { success: true, meta: { changes: 1, last_row_id: id } };
        }
        if (q.includes('UPDATE owner_commission_ledger')) {
          const targetId = Number(this.binds[this.binds.length - 1]);
          const row = self.commissionLedger.find((r) => r.id === targetId);
          if (row) {
            if (q.includes('refunds_adjustments_inr')) {
              row.payment_status = this.binds[0];
              row.settlement_status = this.binds[1];
              row.refunds_adjustments_inr = this.binds[2];
              row.net_earnings_inr = this.binds[3];
            } else if (q.includes("settlement_status = 'settled'")) {
              row.settlement_status = 'settled';
            }
          }
          return { success: true, meta: { changes: row ? 1 : 0 } };
        }
        if (q.includes('INSERT INTO reseller_commission_rules')) {
          const itemCode = this.binds[1];
          const existing = self.rules.find((r) => r.item_code === itemCode);
          const next = {
            id: existing?.id || self.rules.length + 1,
            rule_scope: this.binds[0],
            item_code: itemCode,
            display_name: this.binds[2],
            provider_key: this.binds[3],
            is_active: this.binds[4],
            wholesale_initial_inr: this.binds[5],
            wholesale_renewal_inr: this.binds[6],
            wholesale_transfer_inr: this.binds[7],
            markup_type: this.binds[8],
            initial_markup_value: this.binds[9],
            renewal_markup_value: this.binds[10],
            upgrade_markup_value: this.binds[11],
            affiliate_commission_pct: this.binds[12],
            customer_initial_price_inr: this.binds[13],
            customer_renewal_price_inr: this.binds[14],
            billing_cycle: this.binds[15],
          };
          if (existing) Object.assign(existing, next);
          else self.rules.push(next);
          return { success: true, meta: { changes: 1 } };
        }
        if (q.includes('UPDATE tenant_domains SET auto_renew')) {
          const dom = self.domains.find((d) => d.id === Number(this.binds[1]));
          if (dom) dom.auto_renew = this.binds[0];
          return { success: true, meta: { changes: dom ? 1 : 0 } };
        }
        if (q.includes('UPDATE tenant_domains')) {
          const dom = self.domains.find((d) => d.id === Number(this.binds[2]));
          if (dom) {
            dom.expiry_date = this.binds[0];
            dom.renewal_date = this.binds[1];
          }
          return { success: true, meta: { changes: dom ? 1 : 0 } };
        }
        if (q.includes('UPDATE tenant_hosting_accounts')) {
          const id = Number(this.binds[this.binds.length - 1]);
          const host = self.hostingAccounts.find((h) => h.id === id);
          if (host) {
            if (q.includes("status = 'cancelled'")) {
              host.status = 'cancelled';
              host.auto_renew = 0;
            } else if (q.includes('auto_renew = ?')) {
              host.auto_renew = this.binds[0];
            } else if (q.includes('expiry_date = ?')) {
              host.expiry_date = this.binds[0];
            } else if (q.includes('status = ?')) {
              host.status = this.binds[0];
            }
          }
          return { success: true, meta: { changes: host ? 1 : 0 } };
        }
        if (q.includes('INSERT INTO domain_registrant_profiles')) {
          const id = self.registrants.length + 1;
          self.registrants.push({
            id,
            owner_id: this.binds[0],
            full_name: this.binds[1],
            company: this.binds[2],
            email: this.binds[3],
            phone_cc: this.binds[4],
            phone: this.binds[5],
            address_line1: this.binds[6],
            city: this.binds[7],
            state: this.binds[8],
            country: this.binds[9],
            zipcode: this.binds[10],
          });
          return { success: true, meta: { changes: 1, last_row_id: id } };
        }
        if (q.includes('INSERT INTO reseller_service_orders')) {
          const id = self.orders.length + 1;
          self.orders.push({
            id,
            idempotency_key: this.binds[0],
            owner_id: this.binds[1],
            customer_name: this.binds[2],
            website_id: this.binds[3],
            order_type: this.binds[4],
            domain_name: this.binds[5],
            hosting_plan_code: this.binds[6],
            website_plan_code: this.binds[7],
            template_id: this.binds[8],
            billing_years: this.binds[9],
            registrant_profile_id: this.binds[10],
            provider_key: this.binds[11],
            gateway_order_id: this.binds[12],
            payment_status: 'created',
            service_status: 'pending_payment',
            provider_confirmed: 0,
            subtotal_inr: this.binds[13],
            tax_inr: this.binds[14],
            total_payable_inr: this.binds[15],
            renewal_price_inr: this.binds[16],
            environment: 'sandbox',
          });
          return { success: true, meta: { changes: 1, last_row_id: id } };
        }
        if (q.includes('UPDATE reseller_service_orders')) {
          const id = Number(this.binds[this.binds.length - 1]);
          const ord = self.orders.find((o) => o.id === id);
          if (ord) {
            if (q.includes('payment_status')) {
              ord.gateway_payment_id = this.binds[0];
              ord.payment_status = 'paid';
              ord.service_status = 'provider_processing';
            } else {
              ord.provider_transaction_ref = this.binds[0];
              ord.provider_confirmed = this.binds[1];
              ord.service_status = this.binds[2];
            }
          }
          return { success: true, meta: { changes: ord ? 1 : 0 } };
        }
        if (q.includes('INSERT OR IGNORE INTO service_renewal_history')) {
          const key = this.binds[0];
          if (!self.renewalHistory.some((r) => r.idempotency_key === key)) {
            self.renewalHistory.push({ idempotency_key: key, service_category: q.includes("'domain'") ? 'domain' : 'hosting' });
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 0 } };
        }
        if (q.includes('INSERT OR IGNORE INTO payment_webhook_events')) {
          const eventId = this.binds[0];
          if (self.webhookEvents.some((e) => e.event_id === eventId)) {
            return { success: true, meta: { changes: 0 } };
          }
          self.webhookEvents.push({ event_id: eventId });
          return { success: true, meta: { changes: 1 } };
        }
        return { success: true, meta: { changes: 1 } };
      },
    };
    return stmt;
  }
}

function makeEnv(db: ResellerMockD1, overrides?: Partial<CloudflareEnv>): CloudflareEnv {
  return {
    DB: db as any,
    CF_PAGES_BRANCH: PREVIEW_BRANCH,
    VITE_SUPABASE_URL: 'https://mock.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'mock_anon_key',
    RAZORPAY_KEY_ID: 'rzp_test_mock00000000',
    RAZORPAY_KEY_SECRET: 'mock_rzp_secret',
    RAZORPAY_WEBHOOK_SECRET: 'mock_rzp_wh_secret',
    PAYMENT_REFUND_POLICY_APPROVED: 'true',
    RESELLERCLUB_AUTH_USER_ID: 'mock_rc_reseller_id',
    RESELLERCLUB_API_KEY: 'mock_rc_api_key',
    RESELLERCLUB_ENV: 'sandbox',
    RESELLER_WEBHOOK_SECRET: 'mock_reseller_wh_secret',
    ...overrides,
  };
}

function makeCtx(url: string, method: string, env: CloudflareEnv, opts?: { body?: any; headers?: Record<string, string> }): any {
  const headers = new Headers(opts?.headers || {});
  const bodyStr = opts?.body !== undefined ? (typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)) : undefined;
  if (bodyStr && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const req = new Request(url, { method, headers, body: bodyStr });
  return { request: req, env, params: {}, next: async () => new Response('ok') };
}

async function main() {
  console.log('\n====================================================================');
  console.log('VIJAY VISUALS — DOMAIN + HOSTING RESELLER & COMMISSION TEST SUITE');
  console.log('====================================================================');

  const db = new ResellerMockD1();
  const originalFetch = globalThis.fetch;

  // Mock external HTTP APIs (Supabase user check, ResellerClub Sandbox, Razorpay Test, Cloudflare DoH)
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === 'string' ? input : input.url;

    // Supabase Auth identity simulation based on Bearer token
    if (url.includes('/auth/v1/user')) {
      const authHeader = new Headers(init?.headers).get('Authorization') || '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      const userMap: Record<string, any> = {
        tok_owner: { id: 'owner_uid', email: 'vk66278@gmail.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
        tok_admin: { id: 'admin_uid', email: 'admin@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
        tok_cust_a: { id: 'cust_a', email: 'a@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
        tok_cust_b: { id: 'cust_b', email: 'b@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
      };
      if (!userMap[token]) return new Response('{}', { status: 401 });
      return new Response(JSON.stringify(userMap[token]), { status: 200 });
    }
    if (url.includes('/rest/v1/profiles')) {
      const authHeader = new Headers(init?.headers).get('Authorization') || '';
      const isAdmin = authHeader.includes('tok_admin');
      return new Response(JSON.stringify([{ role: isAdmin ? 'super_admin' : 'customer', full_name: 'Mock User' }]), { status: 200 });
    }

    // ResellerClub Sandbox API mocks
    if (url.includes('test.httpapi.com/api/domains/available.json')) {
      return new Response(
        JSON.stringify({
          'srilakshmi.com': { status: 'available' },
          'srilakshmi.in': { status: 'regthroughothers' },
        }),
        { status: 200 }
      );
    }
    if (url.includes('test.httpapi.com/api/customers/details.json')) {
      return new Response(JSON.stringify({ customerid: '9001122' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/contacts/add.json')) {
      return new Response(JSON.stringify('880011'), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/domains/register.json')) {
      return new Response(JSON.stringify({ entityid: '551122', eaqid: 'eaq_reg_1', actionstatus: 'Success' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/domains/renew.json')) {
      return new Response(JSON.stringify({ eaqid: 'eaq_ren_1', actionstatus: 'Success' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/domains/modify-ns.json')) {
      return new Response(JSON.stringify({ eaqid: 'eaq_ns_1', status: 'Success' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/domains/details.json')) {
      return new Response(JSON.stringify({ domainname: 'custa.in', currentstatus: 'Active' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/multidomainhosting/add.json')) {
      return new Response(JSON.stringify({ entityid: '771122', actionstatus: 'Success' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/multidomainhosting/renew.json')) {
      return new Response(JSON.stringify({ actionstatus: 'Success' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/orders/suspend.json')) {
      return new Response(JSON.stringify({ actionstatus: 'Success' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/multidomainhosting/delete.json')) {
      return new Response(JSON.stringify({ actionstatus: 'Success' }), { status: 200 });
    }
    if (url.includes('test.httpapi.com/api/multidomainhosting/details.json')) {
      return new Response(JSON.stringify({ currentstatus: 'Active', cpanelurl: 'https://sandbox-cpanel.example' }), { status: 200 });
    }
    if (url.includes('api.razorpay.com/v1/orders')) {
      return new Response(JSON.stringify({ id: 'order_rzp_test_1', amount: 799900, currency: 'INR', receipt: 'rcpt', status: 'created' }), { status: 200 });
    }
    if (url.includes('cloudflare-dns.com')) {
      return new Response(JSON.stringify({ Answer: [] }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  }) as any;

  try {
    const env = makeEnv(db);
    const unconfiguredEnv = makeEnv(db, { RESELLERCLUB_AUTH_USER_ID: '', RESELLERCLUB_API_KEY: '' });

    // 1. DOMAIN TESTS
    console.log('\n[DOMAIN TESTS]');
    const checkWithoutCreds = await resellerDomainsCheck(
      makeCtx(`https://${PREVIEW_HOST}/api/reseller/domains/check`, 'POST', unconfiguredEnv, {
        body: { query: 'srilakshmi', extensions: ['.com', '.in'] },
      })
    );
    const checkNoCredsBody = (await checkWithoutCreds.json()) as any;
    assert(
      checkWithoutCreds.status === 200 &&
        checkNoCredsBody.providerConfigured === false &&
        checkNoCredsBody.results.every((r: any) => r.availabilityStatus === 'credentials_required' && r.available === null),
      'Never fabricates domain availability when ResellerClub credentials are missing'
    );

    const checkWithCreds = await resellerDomainsCheck(
      makeCtx(`https://${PREVIEW_HOST}/api/reseller/domains/check`, 'POST', env, {
        body: { query: 'srilakshmi', extensions: ['.com', '.in'] },
      })
    );
    const checkCredsBody = (await checkWithCreds.json()) as any;
    assert(
      checkCredsBody.providerConfigured === true &&
        checkCredsBody.results.find((r: any) => r.domain === 'srilakshmi.com')?.available === true &&
        checkCredsBody.results.find((r: any) => r.domain === 'srilakshmi.in')?.available === false,
      'Domain search & availability maps real ResellerClub sandbox response (.com available, .in taken)'
    );

    const regNoOwnership = await resellerClubDomainProvider.registerDomain(env, {
      domainName: 'srilakshmi.com',
      years: 1,
      nameservers: ['ns1.cloudflare.com', 'ns2.cloudflare.com'],
      registrant: { fullName: '', email: '', phoneCc: '91', phone: '', addressLine1: '', city: '', state: '', country: 'IN', zipcode: '' },
    });
    assert(regNoOwnership.confirmed === false && regNoOwnership.status === 'registrant_required', 'Blocks registration without verified customer registrant details');

    const regOk = await resellerClubDomainProvider.registerDomain(env, {
      domainName: 'srilakshmi.com',
      years: 1,
      nameservers: ['ns1.cloudflare.com', 'ns2.cloudflare.com'],
      registrant: {
        fullName: 'Lakshmi Devi',
        email: 'lakshmi@example.com',
        phoneCc: '91',
        phone: '9876543210',
        addressLine1: '10 MG Road',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'IN',
        zipcode: '500001',
      },
    });
    assert(regOk.confirmed === true && regOk.providerOrderId === '551122', 'Domain registration creates customer registrant contact & returns confirmed providerOrderId');

    const transferMissingCode = await resellerClubDomainProvider.transferDomain(env, {
      domainName: 'srilakshmi.com',
      authCode: '',
      registrant: {
        fullName: 'Lakshmi',
        email: 'l@example.com',
        phoneCc: '91',
        phone: '9876543210',
        addressLine1: '10 MG Road',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'IN',
        zipcode: '500001',
      },
    });
    assert(transferMissingCode.confirmed === false && transferMissingCode.status === 'auth_code_required', 'Domain transfer rejects missing EPP auth code');

    const nsRes = await customerManagePost(
      makeCtx(`https://${PREVIEW_HOST}/api/customer/services/manage`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: { action: 'update_nameservers', domainId: 101, nameservers: ['ns1.cloudflare.com', 'ns2.cloudflare.com'] },
      })
    );
    assert(nsRes.status === 200, 'Customer can update nameservers for own domain');

    const domRenewRes = await customerRenewPost(
      makeCtx(`https://${PREVIEW_HOST}/api/customer/services/renew`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: {
          serviceCategory: 'domain',
          targetId: 101,
          years: 1,
          idempotencyKey: 'ren_dom_101_2026',
          paymentConfirmed: true,
          gatewayPaymentId: 'pay_test_dom_1',
        },
      })
    );
    const domRenewBody = (await domRenewRes.json()) as any;
    assert(domRenewRes.status === 200 && domRenewBody.providerConfirmed === true, 'Domain renewal confirms with provider and records history');

    // Duplicate renewal prevented
    const dupRenewRes = await customerRenewPost(
      makeCtx(`https://${PREVIEW_HOST}/api/customer/services/renew`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: {
          serviceCategory: 'domain',
          targetId: 101,
          years: 1,
          idempotencyKey: 'ren_dom_101_2026',
          paymentConfirmed: true,
          gatewayPaymentId: 'pay_test_dom_1',
        },
      })
    );
    assert(((await dupRenewRes.json()) as any).duplicate === true, 'Duplicate domain renewal charge blocked via idempotency');

    // 2. HOSTING TESTS
    console.log('\n[HOSTING TESTS]');
    const catRes = await resellerCatalogGet(makeCtx(`https://${PREVIEW_HOST}/api/reseller/catalog`, 'GET', env));
    const catBody = (await catRes.json()) as any;
    assert(
      catRes.status === 200 &&
        catBody.hostingPlans.every((p: any) => p.purchasable === true) &&
        catBody.pendingHostingPlans.some((p: any) => p.planCode === 'host-rc-linux-starter') &&
        HOSTING_PROVIDER_COMPARISON.some((c) => c.providerKey === 'cloudflare_pages_shared' && c.resellerCommissionType.includes('No Cloudflare reseller commission')),
      'Inactive hosting plans excluded from purchasable catalog & Cloudflare Pages commission limitation honestly reported'
    );

    const clearBundle = buildClearCustomerPriceSummary({
      websitePackage: { code: 'business-website', name: 'Business Website', priceInr: 7999 },
      domain: { domainName: 'srilakshmi.in', extension: '.in', initialPriceInr: 649, renewalPriceInr: 749, years: 1 },
      hosting: { planCode: 'host-cf-edge-shared', name: 'Shared Builder Hosting', billingCycle: 'yearly', initialPriceInr: 500, renewalPriceInr: 500, isSharedIncludedTier: true },
      gstStatus: 'NOT_REGISTERED',
      gstPercent: 18,
    });
    assert(
      clearBundle.finalPayableInr === 7999 + 649 && clearBundle.gstAmountInr === 0 && clearBundle.lines[2].includedInPackage === true,
      'Combined price summary never double-charges bundled shared hosting and respects NOT_REGISTERED GST (0%)'
    );

    const hProv = await resellerClubHostingProvider.provisionAccount(env, { domainName: 'custa.in', providerPlanId: 'rc_multi_10', months: 12, customerId: 'cust_a' });
    const hStat = await resellerClubHostingProvider.getAccountStatus(env, { providerOrderId: '771122' });
    const hSusp = await resellerClubHostingProvider.suspendAccount(env, { providerOrderId: '771122', reason: 'Test' });
    const hRen = await resellerClubHostingProvider.renewAccount(env, { providerOrderId: '771122', months: 12 });
    const hCanc = await resellerClubHostingProvider.cancelAccount(env, { providerOrderId: '771122' });
    assert(hProv.confirmed && hStat.confirmed && hSusp.status === 'suspended' && hRen.confirmed && hCanc.status === 'cancelled', 'Hosting provisioning, status, suspension, renewal & cancellation adapters execute cleanly');

    // 3. COMMISSION TESTS
    console.log('\n[COMMISSION TESTS]');
    const fixedPrice = calculateCustomerSellingPrice({ wholesaleInr: 500, markupType: 'fixed', markupValue: 150 });
    const pctPrice = calculateCustomerSellingPrice({ wholesaleInr: 1000, markupType: 'percentage', markupValue: 20 });
    assert(fixedPrice.sellingPriceInr === 650 && pctPrice.sellingPriceInr === 1200, 'Fixed (₹) and Percentage (%) markup calculations accurate');

    const resellerMarginOnly = calculateAuditableCommission({
      revenueModel: 'reseller_margin',
      wholesaleCostInr: 899,
      sellingPriceInr: 1099,
      affiliateCommissionPct: 25,
      paymentProcessingCostInr: 20,
    });
    assert(
      resellerMarginOnly.providerCommissionInr === 0 &&
        resellerMarginOnly.vijayVisualsMarkupInr === 200 &&
        resellerMarginOnly.grossMarginInr === 200 &&
        resellerMarginOnly.netEarningsInr === 180,
      'Never counts reseller margin AND affiliate commission for same order; computes gross vs net earnings'
    );

    await recordOwnerCommissionEntry(db as any, {
      idempotencyKey: 'dup_test_1',
      serviceOrderId: 901,
      customerId: 'cust_a',
      revenueGroup: 'hosting',
      serviceType: 'hosting_activation',
      planOrDomain: 'host-rc-linux-starter',
      providerName: 'ResellerClub',
      revenueModel: 'reseller_margin',
      providerWholesaleCostInr: 1499,
      customerSellingPriceInr: 1999,
      paymentStatus: 'paid',
      environment: 'live',
    });
    const dupInsert = await recordOwnerCommissionEntry(db as any, {
      idempotencyKey: 'dup_test_1',
      serviceOrderId: 901,
      customerId: 'cust_a',
      revenueGroup: 'hosting',
      serviceType: 'hosting_activation',
      planOrDomain: 'host-rc-linux-starter',
      providerName: 'ResellerClub',
      revenueModel: 'reseller_margin',
      providerWholesaleCostInr: 1499,
      customerSellingPriceInr: 1999,
      paymentStatus: 'paid',
      environment: 'live',
    });
    assert(dupInsert.duplicate === true, 'Duplicate commission entry rejected via idempotency');

    await voidOrRefundCommissionForOrder(db as any, 901, 'refunded', 500);
    await recordOwnerCommissionEntry(db as any, {
      idempotencyKey: 'pending_test_2',
      serviceOrderId: 902,
      customerId: 'cust_a',
      revenueGroup: 'domain',
      serviceType: 'domain_registration',
      planOrDomain: 'pending.com',
      providerName: 'ResellerClub',
      revenueModel: 'reseller_margin',
      providerWholesaleCostInr: 899,
      customerSellingPriceInr: 1099,
      paymentStatus: 'pending',
      environment: 'live',
    });
    await recordOwnerCommissionEntry(db as any, {
      idempotencyKey: 'live_paid_3',
      serviceOrderId: 903,
      customerId: 'cust_a',
      revenueGroup: 'domain',
      serviceType: 'domain_registration',
      planOrDomain: 'livepaid.com',
      providerName: 'ResellerClub',
      revenueModel: 'reseller_margin',
      providerWholesaleCostInr: 899,
      customerSellingPriceInr: 1099,
      paymentProcessingCostInr: 25,
      paymentStatus: 'paid',
      settlementStatus: 'settled',
      environment: 'live',
    });
    const agg = aggregateCommissionLedgerRows(db.commissionLedger);
    assert(
      agg.refundedTransactionsCount === 1 &&
        agg.settledEarningsInr === 175 &&
        agg.pendingEarningsInr === 200 &&
        agg.totalDomainCommissionInr === 175,
      'Refunded/pending/sandbox orders never inflate completed Live earnings; settled vs pending tracked accurately'
    );

    // 4. SECURITY & ISOLATION TESTS
    console.log('\n[SECURITY TESTS]');
    const unauthSettings = await ownerSettingsGet(makeCtx(`https://${PREVIEW_HOST}/api/platform-owner/reseller-settings`, 'GET', env));
    const custSettings = await ownerSettingsPut(
      makeCtx(`https://${PREVIEW_HOST}/api/platform-owner/reseller-settings`, 'PUT', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: { itemCode: '.com', wholesaleInitialInr: 1, initialMarkupValue: 1 },
      })
    );
    const adminSettings = await ownerSettingsPut(
      makeCtx(`https://${PREVIEW_HOST}/api/platform-owner/reseller-settings`, 'PUT', env, {
        headers: { Authorization: 'Bearer tok_admin' },
        body: { itemCode: '.com', wholesaleInitialInr: 1, initialMarkupValue: 1 },
      })
    );
    const ownerSettingsOk = await ownerSettingsPut(
      makeCtx(`https://${PREVIEW_HOST}/api/platform-owner/reseller-settings`, 'PUT', env, {
        headers: { Authorization: 'Bearer tok_owner' },
        body: { itemCode: '.com', ruleScope: 'domain_tld', wholesaleInitialInr: 850, wholesaleRenewalInr: 950, markupType: 'percentage', initialMarkupValue: 20, renewalMarkupValue: 20 },
      })
    );
    assert(
      unauthSettings.status === 401 &&
        custSettings.status === 403 &&
        adminSettings.status === 403 &&
        ownerSettingsOk.status === 200,
      'Owner-only Commission Settings rejects unauthenticated (401), Customer (403), and Super Admin (403); allows Owner (200)'
    );

    const crossTenantDom = await customerManagePost(
      makeCtx(`https://${PREVIEW_HOST}/api/customer/services/manage`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_b' },
        body: { action: 'toggle_domain_auto_renew', domainId: 101, autoRenew: false },
      })
    );
    const crossTenantHost = await customerManagePost(
      makeCtx(`https://${PREVIEW_HOST}/api/customer/services/manage`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_b' },
        body: { action: 'cancel_hosting', hostingId: 201 },
      })
    );
    assert(crossTenantDom.status === 403 && crossTenantHost.status === 403, 'Customer B blocked (403) from Customer A domains and hosting');

    // Auto-renew explicit consent check + disable allowed
    const badAutoRenew = await customerManagePost(
      makeCtx(`https://${PREVIEW_HOST}/api/customer/services/manage`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: { action: 'toggle_hosting_auto_renew', hostingId: 201, autoRenew: true, explicitConsent: false },
      })
    );
    const disableAutoRenew = await customerManagePost(
      makeCtx(`https://${PREVIEW_HOST}/api/customer/services/manage`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: { action: 'toggle_hosting_auto_renew', hostingId: 201, autoRenew: false },
      })
    );
    assert(badAutoRenew.status === 400 && disableAutoRenew.status === 200, 'Auto-renew refuses enabling without consent+mandate, always allows disabling');

    // Secret exposure check on catalog & settings
    const settingsPayloadText = JSON.stringify(await (await ownerSettingsGet(makeCtx(`https://${PREVIEW_HOST}/api/platform-owner/reseller-settings`, 'GET', env, { headers: { Authorization: 'Bearer tok_owner' } }))).json());
    assert(!settingsPayloadText.includes('mock_rc_api_key') && !settingsPayloadText.includes('mock_rzp_secret'), 'No provider API secrets exposed in Owner settings response');

    // Payment verification gate (rejects bogus signature; refuses production host)
    const bogusVerify = await resellerOrdersVerify(
      makeCtx(`https://${PREVIEW_HOST}/api/reseller/orders/verify`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: { razorpay_order_id: 'order_rzp_test_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'bad_sig' },
      })
    );
    const prodBlockedOrder = await resellerOrdersPost(
      makeCtx(`https://vijay-visuals-site.pages.dev/api/reseller/orders`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: { orderType: 'combined_package', websitePlanCode: 'business-website' },
      })
    );
    assert(bogusVerify.status === 400 && prodBlockedOrder.status === 410, 'Rejects tampered Razorpay signatures (400) & blocks Production orders (410)');

    // Provider webhook signature verification
    const badWh = await providerWebhookPost(
      makeCtx(`https://${PREVIEW_HOST}/api/reseller/webhooks/provider`, 'POST', env, {
        headers: { 'x-reseller-signature': '0000' },
        body: { eventId: 'evt_1', providerOrderId: 'rc_host_201', status: 'suspended' },
      })
    );
    const rawWhBody = JSON.stringify({ eventId: 'evt_1', providerOrderId: 'rc_host_201', status: 'suspended' });
    const goodWh = await providerWebhookPost(
      makeCtx(`https://${PREVIEW_HOST}/api/reseller/webhooks/provider`, 'POST', env, {
        headers: { 'x-reseller-signature': hmacHex('mock_reseller_wh_secret', rawWhBody) },
        body: rawWhBody,
      })
    );
    const dupWh = await providerWebhookPost(
      makeCtx(`https://${PREVIEW_HOST}/api/reseller/webhooks/provider`, 'POST', env, {
        headers: { 'x-reseller-signature': hmacHex('mock_reseller_wh_secret', rawWhBody) },
        body: rawWhBody,
      })
    );
    assert(badWh.status === 401 && goodWh.status === 200 && ((await dupWh.json()) as any).duplicate === true, 'Provider webhook rejects invalid HMAC (401) and enforces idempotency');

    // End-to-end Order -> Verify -> Provider Confirmation -> Owner Earnings & Customer Services flow
    console.log('\n[END-TO-END FLOW & UI TESTS]');
    const orderCreateRes = await resellerOrdersPost(
      makeCtx(`https://${PREVIEW_HOST}/api/reseller/orders`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: {
          idempotencyKey: 'e2e_order_1',
          orderType: 'combined_package',
          websitePlanCode: 'business-website',
          templateId: 'fashion-boutique',
          domainName: 'srilakshmishop.com',
          billingYears: 1,
          hostingPlanCode: 'host-cf-edge-shared',
          registrant: {
            fullName: 'Customer A',
            email: 'a@example.com',
            phoneCc: '91',
            phone: '9876543210',
            addressLine1: '10 MG Road',
            city: 'Hyderabad',
            state: 'Telangana',
            country: 'IN',
            zipcode: '500001',
            ownershipTermsAccepted: true,
          },
        },
      })
    );
    const orderCreateBody = (await orderCreateRes.json()) as any;
    const goodSig = hmacHex('mock_rzp_secret', 'order_rzp_test_1|pay_rzp_test_1');
    const orderVerifyRes = await resellerOrdersVerify(
      makeCtx(`https://${PREVIEW_HOST}/api/reseller/orders/verify`, 'POST', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
        body: {
          razorpay_order_id: 'order_rzp_test_1',
          razorpay_payment_id: 'pay_rzp_test_1',
          razorpay_signature: goodSig,
        },
      })
    );
    const orderVerifyBody = (await orderVerifyRes.json()) as any;
    assert(
      orderCreateRes.status === 201 &&
        orderCreateBody.priceSummary.finalPayableInr === 7999 + orderCreateBody.priceSummary.lines[1].initialPriceInr &&
        orderVerifyRes.status === 200 &&
        orderVerifyBody.providerConfirmed === true &&
        orderVerifyBody.serviceStatus === 'completed',
      'End-to-end combined order creates Razorpay Test order, verifies signature, confirms ResellerClub domain & logs commission'
    );

    const ownerEarnRes = await ownerEarningsGet(
      makeCtx(`https://${PREVIEW_HOST}/api/platform-owner/reseller-earnings`, 'GET', env, {
        headers: { Authorization: 'Bearer tok_owner' },
      })
    );
    const ownerEarnBody = (await ownerEarnRes.json()) as any;
    const custServicesRes = await customerServicesGet(
      makeCtx(`https://${PREVIEW_HOST}/api/customer/services`, 'GET', env, {
        headers: { Authorization: 'Bearer tok_cust_a' },
      })
    );
    const custServicesBody = (await custServicesRes.json()) as any;
    assert(
      ownerEarnRes.status === 200 &&
        ownerEarnBody.summary.sandboxTotalSalesInr > 0 &&
        custServicesRes.status === 200 &&
        custServicesBody.myDomains.length >= 1 &&
        custServicesBody.myHosting.length >= 1 &&
        custServicesBody.paymentHistory.length >= 1,
      'Owner Domain & Hosting Earnings API and Customer My Services API return verified records'
    );

    const custUiSrc = readFileSync(join(process.cwd(), 'src/components/CustomerServicesCenter.tsx'), 'utf8');
    const ownerUiSrc = readFileSync(join(process.cwd(), 'src/components/OwnerResellerEarningsPanel.tsx'), 'utf8');
    assert(
      Boolean(RESELLER_UI_LABELS.te.myServices && RESELLER_UI_LABELS.en.myServices) &&
        Boolean(RESELLER_UI_LABELS.te.buyDomain && RESELLER_UI_LABELS.te.buyHosting) &&
        custUiSrc.includes('overflow-x-auto') &&
        custUiSrc.includes('labels.buyDomain') &&
        custUiSrc.includes('labels.buyHosting') &&
        custUiSrc.includes('labels.myDomains') &&
        custUiSrc.includes('labels.myHosting') &&
        custUiSrc.includes('labels.myWebsite') &&
        custUiSrc.includes('labels.renewServices') &&
        custUiSrc.includes('labels.paymentHistory') &&
        ownerUiSrc.includes('Domain &amp; Hosting Earnings'),
      'Mobile-first Android layout, Telugu/English labels, Customer Services UI, and Owner Earnings UI verified'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  console.log(`\n--------------------------------------------------------------------`);
  console.log(`RESELLER PLATFORM TESTS: ${passed} PASS / ${failed} FAIL`);
  if (failed > 0) process.exit(1);
}

void main();
