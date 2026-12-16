// ============================================================================
// LOCAL ADMIN OVERVIEW PII REDACTION / STABLE ID REGRESSIONS
// Synthetic fixtures only. No real customer data, no remote DB, no secrets.
// Uses in-memory D1 mock and mocked Supabase fetch.
// ============================================================================
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { onRequestGet } from '../functions/api/admin/overview.ts';

type Row = Record<string, any>;

class MockStatement {
  private params: any[] = [];
  constructor(private sql: string, private db: MockD1) {}
  bind(...params: any[]) {
    this.params = params;
    return this;
  }
  async all<T = Row>(): Promise<{ results: T[]; success: boolean }> {
    return { results: this.db.select(this.sql, this.params) as T[], success: true };
  }
  async first<T = Row>(): Promise<T | null> {
    return (this.db.select(this.sql, this.params)[0] as T) ?? null;
  }
  async run() {
    return { success: true, meta: { changes: 1, last_row_id: 0 } };
  }
}

class MockD1 {
  constructor(private rows: Record<string, Row[]>) {}
  prepare(sql: string) {
    return new MockStatement(sql, this);
  }
  private norm(sql: string) {
    return sql.replace(/\s+/g, ' ').trim().toLowerCase();
  }
  select(sql: string, _params: any[]): Row[] {
    const n = this.norm(sql);
    if (n.includes('from customer_website_publications')) return this.rows.publications || [];
    if (n.includes('from vv_users')) return this.rows.users || [];
    if (n.includes('from store_orders')) return this.rows.orders || [];
    if (n.includes('from support_tickets')) return this.rows.tickets || [];
    if (n.includes('from subscription_plans')) return this.rows.plans || [];
    if (n.includes('from vv_audit_log')) return this.rows.audits || [];
    if (n.includes('from tenant_domains')) return this.rows.domains || [];
    if (n.includes('from platform_proposals')) return this.rows.proposals || [];
    if (n.includes('from vv_ai_usage')) return [{ cnt: 0 }];
    if (n.includes('from platform_payments')) return [];
    return [];
  }
}

const RAW = {
  orderName: 'Aarav Synthetic Customer',
  orderEmail: 'aarav.synthetic.customer@pii-test.invalid',
  orderPhone: '+919812345678',
  ticketOwner: 'ticket.owner.synthetic@pii-test.invalid',
  ticketMsg: 'Call +919876543210 or email ticket.owner.synthetic@pii-test.invalid about refund',
  auditActor: 'admin.synthetic.actor@pii-test.invalid',
  auditMetaEmail: 'leak.audit.meta@pii-test.invalid',
  auditMetaPhone: '+911234567890',
  proposalName: 'Priya Synthetic Proposal',
  proposalEmail: 'priya.synthetic.proposal@pii-test.invalid',
};

const db = new MockD1({
  publications: [
    {
      rowid: 7,
      website_id: 'site-7',
      owner_id: 'owner-7',
      public_slug: 'demo',
      business_name: 'Demo Biz',
      website_json: JSON.stringify({ planCode: 'growth' }),
      status: 'published',
      published_at: '2026-01-01T00:00:00Z',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ],
  users: [
    {
      id: 'user-uuid-1',
      email: 'user.one@pii-test.invalid',
      full_name: 'User One',
      role: 'business_owner',
      status: 'active',
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
  orders: [
    {
      id: 101,
      order_number: 'VV-101',
      website_id: 'site-7',
      customer_name: RAW.orderName,
      customer_phone: RAW.orderPhone,
      customer_email: RAW.orderEmail,
      shipping_address: '123 Test Street',
      items_json: '[]',
      subtotal_inr: 100,
      discount_inr: 0,
      shipping_inr: 0,
      gst_inr: 0,
      total_inr: 100,
      coupon_code: '',
      payment_method: 'cod',
      payment_status: 'pending',
      gateway_payment_id: '',
      order_status: 'placed',
      return_reason: '',
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
  tickets: [
    {
      id: 201,
      owner_id: RAW.ticketOwner,
      subject: 'Help',
      messages_json: RAW.ticketMsg,
      category: 'general',
      status: 'open',
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
  plans: [
    {
      code: 'growth',
      name: 'Growth',
      monthly_price_inr: 2999,
      monthly_ai_credits: 100,
      storage_quota_mb: 2048,
      features_json: '[]',
      is_active: 1,
    },
  ],
  audits: [
    {
      id: 301,
      actor_user_id: RAW.auditActor,
      action: 'plan.changed',
      entity_type: 'plan',
      entity_id: 'growth',
      metadata_json: JSON.stringify({
        planCode: 'growth',
        email: RAW.auditMetaEmail,
        phone: RAW.auditMetaPhone,
        message: 'secret message',
        token: 'secret-token',
      }),
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
  domains: [],
  proposals: [
    {
      id: 401,
      proposal_number: 'P-401',
      business_name: 'Demo Biz',
      customer_name: RAW.proposalName,
      customer_email: RAW.proposalEmail,
      grand_total_inr: 1000,
      gst_inr: 0,
      status: 'draft',
    },
  ],
});

const env: any = {
  DB: db,
  VITE_SUPABASE_URL: 'https://mock-supabase.local',
  VITE_SUPABASE_ANON_KEY: 'mock-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-mock-key-abcdefghijklmnopqrstuvwxyz',
};

function makeJwt(payload: Record<string, any>) {
  return `mock.${Buffer.from(JSON.stringify(payload)).toString('base64')}.sig`;
}

const adminToken = makeJwt({
  sub: 'admin-sub',
  email: 'admin@vvv.local',
  role: 'super_admin',
  email_confirmed_at: '2026-01-01T00:00:00Z',
});

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = String(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  const headers = init?.headers as Record<string, string> | Headers | undefined;
  const auth =
    headers instanceof Headers
      ? headers.get('Authorization') || ''
      : headers?.Authorization || headers?.authorization || '';
  const match = auth.match(/^Bearer mock\.([A-Za-z0-9+/=]+)\.sig/);
  const payload = match ? JSON.parse(Buffer.from(match[1], 'base64').toString('utf8')) : {};

  if (url.includes('/auth/v1/user')) {
    if (!payload.sub) return new Response('{"error":"invalid"}', { status: 401 });
    return new Response(
      JSON.stringify({
        id: payload.sub,
        email: payload.email,
        email_confirmed_at: payload.email_confirmed_at || null,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (url.includes('/rest/v1/profiles')) {
    return new Response(
      JSON.stringify([{ id: payload.sub, role: payload.role, full_name: 'Admin' }]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (url.includes('/auth/v1/admin/users')) {
    return new Response(
      JSON.stringify({ users: [{ id: 'user-uuid-1', email: 'user.one@pii-test.invalid', email_confirmed_at: '2026-01-01T00:00:00Z' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  throw new Error(`Unexpected fetch in local overview PII test: ${url}`);
};

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`PASS ${passed.toString().padStart(2, '0')} - ${name}`);
}

try {
  await test('admin overview redacts synthetic PII, uses stable IDs, and omits razorpay alias', async () => {
    const req = new Request('https://preview.local/api/admin/overview', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const res = await onRequestGet({ request: req, env, params: {}, next: async () => new Response() } as any);
    assert.equal(res.status, 200);
    const body = await res.json() as any;
    const text = JSON.stringify(body);

    for (const raw of Object.values(RAW)) {
      assert.equal(text.includes(raw), false, `raw PII leaked: ${raw}`);
    }

    // SEC-F7 stable IDs
    assert.equal(body.users[0].id, 'user-uuid-1');
    assert.equal(body.users[0].uid, 'user-uuid-1');
    assert.equal(body.plans[0].id, 'growth');

    // SEC-F9 alias removal
    assert.equal(Object.prototype.hasOwnProperty.call(body.tenants[0], 'razorpayOnlineReady'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(body.tenants[0], 'cashfreeOnlineReady'), false);

    // masked values present
    assert.match(body.orders[0].customerEmail, /\*\*\*.*@pii-test\.invalid/);
    assert.match(body.orders[0].customerPhone, /••••••5678/);
    assert.notEqual(body.orders[0].customerName, RAW.orderName);
    assert.match(body.proposals[0].customerEmail, /\*\*\*.*@pii-test\.invalid/);
    assert.notEqual(body.proposals[0].customerName, RAW.proposalName);
    assert.notEqual(body.tickets[0].customerName, RAW.ticketOwner);
    assert.equal(body.tickets[0].message.includes(RAW.ticketOwner), false);
    assert.equal(body.tickets[0].message.includes('+919876543210'), false);

    // audit allowlist keeps planCode, drops secret keys
    assert.equal(body.audits[0].actorEmail.includes(RAW.auditActor), false);
    assert.match(body.audits[0].details, /"planCode":"growth"/);
    assert.equal(body.audits[0].details.includes(RAW.auditMetaEmail), false);
    assert.equal(body.audits[0].details.includes(RAW.auditMetaPhone), false);
    assert.equal(body.audits[0].details.includes('secret-token'), false);
    assert.equal(body.audits[0].details.includes('secret message'), false);
  });

  await test('source guards for SEC-F7/F8/F9/SEC-09 exist in allowed files', () => {
    const overview = fs.readFileSync('functions/api/admin/overview.ts', 'utf8').replace(/\r\n/g, '\n');
    const portal = fs.readFileSync('functions/api/delivery/portal.ts', 'utf8').replace(/\r\n/g, '\n');
    assert.match(overview, /const stableId = String\(u\.id \|\| ''\)/);
    assert.match(overview, /id: stableId,\r?\n\s+uid: stableId,/);
    assert.match(overview, /id: String\(p\.code \|\| ''\)/);
    assert.doesNotMatch(overview, /razorpayOnlineReady:\s*cashfreeOnlineReady/);
    assert.match(overview, /AUDIT_DETAIL_ALLOWLIST/);
    assert.match(overview, /safeAuditDetails\(a\.metadata_json\)/);
    assert.match(overview, /maskAuditActor\(a\.actor_user_id\)/);
    assert.match(overview, /customerName: maskPersonName\(mapped\.customerName\)/);
    assert.match(overview, /customerEmail: maskEmailAddress\(mapped\.customerEmail\)/);
    assert.match(overview, /customerPhone: maskPhoneNumber\(mapped\.customerPhone\)/);

    assert.match(portal, /tenantRowIdByWebsite/);
    assert.match(portal, /SELECT rowid AS tenant_rowid, website_id/);
    assert.match(portal, /tenantId: tenantRowIdByWebsite\.get\(websiteId\) \|\| 0/);
    assert.match(portal, /mapOrderRowToUi\(o, tenantRowIdByWebsite\.get\(websiteId\) \|\| 0\)/);
    assert.doesNotMatch(portal, /tenantId: 1,/);
    assert.doesNotMatch(portal, /mapOrderRowToUi\(o, 1\)/);
  });

  console.log(`\n${passed} checks passed. Local mocked test only; live PII verification remains BLOCKED.`);
} finally {
  globalThis.fetch = originalFetch;
}
