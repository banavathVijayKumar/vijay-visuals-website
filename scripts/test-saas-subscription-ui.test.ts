// ============================================================================
// VIJAY VISUALS — SAAS SUBSCRIPTION DASHBOARD / ADMIN UI REGRESSIONS
// Pure display derivations + API contract checks. No real payments, tenants or
// customer data; in-memory SQLite only, no Production/Preview mutation.
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import {
  ADMIN_CORRECTABLE_STATUSES,
  buildSaasOrderRequest,
  canCorrectSubscriptionStatus,
  getModuleAccessState,
  getModuleEntitlementState,
  getTrialDisplayState,
  formatSubscriptionPeriod,
} from '../src/lib/saasSubscriptionDisplay';
import { getI18n, Lang } from '../src/data/content';

const mockRequireOwner = vi.hoisted(() => vi.fn());
const mockRequireVerifiedEmail = vi.hoisted(() => vi.fn());

vi.mock('../functions/api/_auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../functions/api/_auth')>();
  return { ...actual, requireOwner: mockRequireOwner, requireVerifiedEmail: mockRequireVerifiedEmail };
});

import { onRequestGet as adminGet, onRequestPost as adminPost } from '../functions/api/saas/admin/subscriptions';
import { onRequestGet as customerGet } from '../functions/api/saas/subscriptions';

function createDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE tenants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE saas_trial_grants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_id TEXT NOT NULL UNIQUE,
      tenant_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      started_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      source TEXT NOT NULL DEFAULT 'self_service',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE saas_module_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      owner_user_id TEXT NOT NULL,
      module_code TEXT NOT NULL,
      plan_code TEXT NOT NULL,
      billing_cycle TEXT NOT NULL,
      status TEXT NOT NULL,
      amount_inr INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      platform_payment_id INTEGER,
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      starts_at TEXT,
      ends_at TEXT,
      activated_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE platform_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id TEXT NOT NULL,
      purpose TEXT,
      plan_code TEXT,
      plan_name TEXT,
      billing_cycle TEXT,
      amount_inr INTEGER,
      gst_amount_inr INTEGER,
      currency TEXT,
      status TEXT,
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      paid_at TEXT
    );
    CREATE TABLE vv_audit_log (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const wrap = {
    prepare(sql: string) {
      let values: any[] = [];
      const stmt: any = {
        bind(...bound: any[]) { values = bound.map((v) => (v === undefined ? null : v)); return stmt; },
        async first() { try { return db.prepare(sql).get(...values) ?? null; } catch { return null; } },
        async all() { try { return { results: db.prepare(sql).all(...values), success: true }; } catch { return { results: [], success: false }; } },
        async run() {
          try { const info = db.prepare(sql).run(...values); return { success: true, meta: { changes: info.changes, last_row_id: Number(info.lastInsertRowid) } }; }
          catch (err: any) { return { success: false, meta: { changes: 0 }, error: err.message }; }
        },
      };
      return stmt;
    },
  };
  return { raw: db, d1: wrap };
}

function request(url: string, body?: unknown) {
  const headers = new Headers({ 'content-type': 'application/json' });
  const text = body !== undefined ? JSON.stringify(body) : '';
  return {
    method: body !== undefined ? 'POST' : 'GET',
    url,
    headers,
    json: async () => JSON.parse(text || '{}'),
    text: async () => text,
    clone() { return request(url, body); },
  } as any;
}

function context(url: string, db: any, body?: unknown) {
  return { request: request(url, body), env: { DB: db, VITE_SUPABASE_URL: 'https://test.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon' }, params: {} } as any;
}

const owner = { id: 'owner-ui-test', email: 'owner-ui-test@example.invalid', isOwner: true };
const customer = { id: 'customer-ui-test', email: 'customer-ui-test@example.invalid' };

beforeEach(() => {
  mockRequireOwner.mockReset();
  mockRequireVerifiedEmail.mockReset();
  mockRequireOwner.mockResolvedValue({ ok: true, user: owner });
  mockRequireVerifiedEmail.mockResolvedValue({ ok: true, user: customer });
});

describe('SaaS subscription display helpers (UI derives from server data only)', () => {
  it('shows server-calculated trial start, expiry and remaining days', () => {
    const state = getTrialDisplayState({
      trialActive: true, trialConsumed: true, trialStartedAt: '2026-01-01T00:00:00.000Z',
      trialExpiresAt: '2026-01-08T00:00:00.000Z', trialRemainingDays: 3,
    }, Date.parse('2026-01-05T00:00:00.000Z'));
    expect(state.label).toBe('active');
    expect(state.remainingDays).toBe(3);
    expect(state.startedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(state.expiresAt).toBe('2026-01-08T00:00:00.000Z');
  });

  it('marks trial expired exactly at expiry and hides remaining days', () => {
    const state = getTrialDisplayState({
      trialActive: true, trialConsumed: true, trialExpiresAt: '2026-01-08T00:00:00.000Z', trialRemainingDays: 0,
    }, Date.parse('2026-01-08T00:00:00.000Z'));
    expect(state.label).toBe('expired');
    expect(state.remainingDays).toBe(0);
  });

  it('separates paid per-module entitlement from platform-wide trial entitlement', () => {
    expect(getModuleEntitlementState('vcard', {
      ok: true, source: 'paid_subscription', activeModuleCodes: ['vcard'],
    })).toBe('paid');
    expect(getModuleEntitlementState('qr-loyalty', {
      ok: true, source: 'trial', activeModuleCodes: [],
    })).toBe('trial');
    expect(getModuleEntitlementState('vcard', {
      ok: false, source: 'none', activeModuleCodes: [],
    })).toBe('none');
  });

  it('order request carries intent only — no amount, tenant, owner or entitlement', () => {
    const body = buildSaasOrderRequest('vcard', 'yearly', 'upgrade');
    expect(body).toEqual({ moduleCode: 'vcard', billingCycle: 'yearly', action: 'upgrade' });
    expect(JSON.stringify(body)).not.toMatch(/amount|tenant|owner|entitlement|price|gst/i);
  });

  it('admin corrections never allow activation', () => {
    expect(canCorrectSubscriptionStatus('active')).toBe(false);
    expect(canCorrectSubscriptionStatus('paid')).toBe(false);
    expect(canCorrectSubscriptionStatus('PAID_SUBSCRIPTION')).toBe(false);
    expect(ADMIN_CORRECTABLE_STATUSES).not.toContain('active' as any);
    for (const status of ADMIN_CORRECTABLE_STATUSES) expect(canCorrectSubscriptionStatus(status)).toBe(true);
  });

  it('formats a subscription period without inventing dates', () => {
    expect(formatSubscriptionPeriod(null, null)).toBe('— → —');
    expect(formatSubscriptionPeriod('2026-01-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z')).toContain('→');
  });
});

describe('Admin subscription API contract', () => {
  it('rejects non-owner callers before touching the database', async () => {
    mockRequireOwner.mockResolvedValue({ ok: false, response: new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 }) });
    const { raw, d1 } = createDb();
    const res = await adminGet(context('https://preview.example/api/saas/admin/subscriptions', d1));
    expect(res.status).toBe(403);
    expect(raw.prepare('SELECT COUNT(*) AS c FROM saas_module_subscriptions').get()).toEqual({ c: 0 });
  });

  it('refuses to set active/paid and audits a permitted correction', async () => {
    const { raw, d1 } = createDb();
    raw.prepare(`INSERT INTO saas_module_subscriptions (tenant_id, owner_user_id, module_code, plan_code, billing_cycle, status, amount_inr, created_at, updated_at)
                 VALUES (7, 'owner-ui-test', 'vcard', 'saas:vcard:monthly', 'monthly', 'pending', 299, datetime('now'), datetime('now'))`).run();

    const blocked = await adminPost(context('https://preview.example/api/saas/admin/subscriptions', d1, { id: 1, status: 'active', reason: 'test' }));
    expect(blocked.status).toBe(400);
    const stillPending = raw.prepare('SELECT status FROM saas_module_subscriptions WHERE id=1').get() as any;
    expect(stillPending.status).toBe('pending');

    const corrected = await adminPost(context('https://preview.example/api/saas/admin/subscriptions', d1, { id: 1, status: 'failed', reason: 'manual correction' }));
    expect(corrected.status).toBe(200);
    const after = raw.prepare('SELECT status FROM saas_module_subscriptions WHERE id=1').get() as any;
    expect(after.status).toBe('failed');
    const audit = raw.prepare('SELECT action, entity_type FROM vv_audit_log').get() as any;
    expect(audit.action).toBe('saas_module_subscription_status_changed');
    expect(audit.entity_type).toBe('saas_module_subscriptions');
  });
});

describe('Customer subscription API contract', () => {
  it('resolves tenant from authenticated owner, ignoring client-supplied tenant', async () => {
    const { raw, d1 } = createDb();
    raw.prepare(`INSERT INTO tenants (id, owner_id, name) VALUES (1, 'customer-ui-test', 'Mine'), (2, 'other-owner', 'Not mine')`).run();
    raw.prepare(`INSERT INTO saas_module_subscriptions (tenant_id, owner_user_id, module_code, plan_code, billing_cycle, status, amount_inr, created_at, updated_at)
                 VALUES (1, 'customer-ui-test', 'vcard', 'saas:vcard:monthly', 'monthly', 'active', 299, datetime('now'), datetime('now')),
                        (2, 'other-owner', 'vcard', 'saas:vcard:monthly', 'monthly', 'active', 299, datetime('now'), datetime('now'))`).run();

    const res = await customerGet(context('https://preview.example/api/saas/subscriptions?tenantId=2&ownerId=other-owner', d1));
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(Array.isArray(data.subscriptions)).toBe(true);
    // The endpoint selects only the authenticated owner's tenant rows; the
    // other tenant's row (id 2) must never be returned even when requested.
    expect(data.subscriptions.length).toBe(1);
    expect(data.subscriptions[0].id).toBe(1);
    expect(data.entitlement).toBeTruthy();
    expect(Array.isArray(data.payments)).toBe(true);
    expect(Array.isArray(data.plans)).toBe(true);
  });

  it('returns unauthorized for anonymous users', async () => {
    mockRequireVerifiedEmail.mockResolvedValue({ ok: false, response: new Response(JSON.stringify({ error: 'auth required' }), { status: 401 }) });
    const { d1 } = createDb();
    const res = await customerGet(context('https://preview.example/api/saas/subscriptions', d1));
    expect(res.status).toBe(401);
  });
});

describe('Module access state (4-state entitlement + enablement classification)', () => {
  const trialEntitlement = {
    ok: true, source: 'trial', reason: 'TRIAL_ACTIVE', trialEligible: false, trialActive: true,
    trialConsumed: true, trialStartedAt: '2026-12-18T03:43:11.081Z', trialExpiresAt: '2026-12-25T03:43:11.081Z',
    trialRemainingDays: 7, paidActive: false, activeModuleCodes: [],
  };

  const expiredTrialEntitlement = {
    ok: false, source: 'none', reason: 'TRIAL_EXPIRED', trialEligible: false, trialActive: false,
    trialConsumed: true, trialStartedAt: '2026-12-18T03:43:11.081Z', trialExpiresAt: '2026-12-25T03:43:11.081Z',
    trialRemainingDays: 0, paidActive: false, activeModuleCodes: [],
  };

  const paidEntitlement = {
    ok: true, source: 'paid_subscription', reason: 'PAID_ACTIVE', trialEligible: false, trialActive: false,
    trialConsumed: false, trialStartedAt: null, trialExpiresAt: null, trialRemainingDays: null,
    paidActive: true, activeModuleCodes: ['vcard'],
  };

  const noEntitlement = {
    ok: false, source: 'none', reason: 'NO_ENTITLEMENT', trialEligible: true, trialActive: false,
    trialConsumed: false, trialStartedAt: null, trialExpiresAt: null, trialRemainingDays: null,
    paidActive: false, activeModuleCodes: [],
  };

  it('active trial + disabled module => trial-disabled', () => {
    expect(getModuleAccessState('vcard', trialEntitlement, false)).toBe('trial-disabled');
  });

  it('active trial + enabled module => trial-enabled', () => {
    expect(getModuleAccessState('vcard', trialEntitlement, true)).toBe('trial-enabled');
  });

  it('expired trial => not-entitled regardless of enablement', () => {
    expect(getModuleAccessState('vcard', expiredTrialEntitlement, true)).toBe('not-entitled');
    expect(getModuleAccessState('vcard', expiredTrialEntitlement, false)).toBe('not-entitled');
  });

  it('paid subscription active => paid-active regardless of enablement', () => {
    expect(getModuleAccessState('vcard', paidEntitlement, true)).toBe('paid-active');
    expect(getModuleAccessState('vcard', paidEntitlement, false)).toBe('paid-active');
  });

  it('admin-disabled module with active trial => trial-disabled', () => {
    expect(getModuleAccessState('qr-loyalty', trialEntitlement, false)).toBe('trial-disabled');
  });

  it('no entitlement + disabled module => not-entitled', () => {
    expect(getModuleAccessState('vcard', noEntitlement, false)).toBe('not-entitled');
    expect(getModuleAccessState('vcard', noEntitlement, true)).toBe('not-entitled');
  });

  it('trial entitlement does not grant paid per-module codes', () => {
    expect(getModuleAccessState('vcard', trialEntitlement, true)).toBe('trial-enabled');
    expect(getModuleAccessState('qr-loyalty', trialEntitlement, false)).toBe('trial-disabled');
  });
});

describe('saasEnable localization', () => {
  const langs: Lang[] = ['en', 'te', 'hi'];

  it('returns Enable translation for all supported languages', () => {
    expect(getI18n('en').saasEnable).toBe('Enable');
    expect(getI18n('te').saasEnable).toBe('ప్రారంభించండి');
    expect(getI18n('hi').saasEnable).toBe('सक्षम करें');
  });

  it('falls back to English for missing language', () => {
    expect(getI18n('unknown' as Lang).saasEnable).toBe('Enable');
  });

  it('all supported languages define saasEnable', () => {
    for (const lang of langs) {
      const value = getI18n(lang).saasEnable;
      expect(typeof value).toBe('string');
      expect(value.length).toBeGreaterThan(0);
    }
  });
});
