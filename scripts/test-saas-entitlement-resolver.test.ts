import { describe, it, expect } from 'vitest';
import { getSaasEntitlementStatus } from '../functions/api/_saasEntitlements';

function makeDb(state: any) {
  const prep = (sql: string) => {
    const stmt: any = { _sql: sql, _bind: [] as any[] };
    stmt.bind = (...args: any[]) => { stmt._bind = args; return stmt; };
    stmt.first = async () => {
      if (sql.includes("sqlite_master")) return state.tables.includes(stmt._bind[0]) ? { name: stmt._bind[0] } : null;
      if (sql.includes('FROM saas_trial_grants')) return state.trial || null;
      return null;
    };
    stmt.all = async () => {
      if (sql.includes('FROM saas_module_subscriptions')) return { results: state.subs || [] };
      return { results: [] };
    };
    stmt.run = async () => {
      if (sql.includes('INSERT OR IGNORE INTO saas_trial_grants')) {
        if (!state.trial) {
          state.trial = { status:'active', started_at: stmt._bind[2], expires_at: stmt._bind[3] };
          state.insertCount = (state.insertCount||0)+1;
        }
        return { meta:{changes: state.trial ? 1:0} };
      }
      if (sql.includes("UPDATE saas_trial_grants SET status='expired'")) {
        if (state.trial && state.trial.status==='active') { state.trial.status='expired'; }
        return { meta:{changes:1} };
      }
      return { meta:{changes:0} };
    };
    return stmt;
  };
  return { prepare: prep } as any;
}

const env = (state:any) => ({ DB: makeDb(state) } as any);

describe('getSaasEntitlementStatus', () => {
  it('grants 7-day trial on first eligible access and is idempotent (no duplicate grant)', async () => {
    const state:any = { tables:['saas_trial_grants','saas_module_subscriptions'], trial:null, subs:[] };
    const a = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(a.ok).toBe(true);
    expect(a.source).toBe('trial');
    expect(a.trialActive).toBe(true);
    expect(a.trialConsumed).toBe(true);
    expect(a.trialRemainingDays).toBeGreaterThanOrEqual(6);
    expect(a.trialRemainingDays).toBeLessThanOrEqual(7);
    const b = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(b.ok).toBe(true);
    expect(b.source).toBe('trial');
    expect(state.insertCount).toBe(1);
  });

  it('denies expired trial', async () => {
    const state:any = { tables:['saas_trial_grants','saas_module_subscriptions'], trial:{status:'active', started_at:'2026-01-01T00:00:00Z', expires_at:'2026-01-01T00:00:00Z'}, subs:[] };
    // demo-bookings is NOT a FREE module — expired trial should still deny
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'demo-bookings');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('TRIAL_EXPIRED');
  });

  it('allows active paid subscription for module', async () => {
    const state:any = { tables:['saas_trial_grants','saas_module_subscriptions'], trial:{status:'expired', started_at:'2026-01-01T00:00:00Z', expires_at:'2026-01-08T00:00:00Z'}, subs:[{module_code:'vcard'}] };
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(r.ok).toBe(true);
    expect(r.source).toBe('paid_subscription');
    expect(r.paidActive).toBe(true);
  });

  it('denies when paid subscription is for different module', async () => {
    const state:any = { tables:['saas_trial_grants','saas_module_subscriptions'], trial:{status:'expired', started_at:'2026-01-01T00:00:00Z', expires_at:'2026-01-08T00:00:00Z'}, subs:[{module_code:'qr-loyalty'}] };
    // demo-bookings is NOT a FREE module — paid sub for qr-loyalty does not grant demo-bookings
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'demo-bookings');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('TRIAL_EXPIRED');
  });

  it('fails closed when migration missing (no tables)', async () => {
    const state:any = { tables:[], trial:null, subs:[] };
    const r = await getSaasEntitlementStatus(env(state), 'user1', 10, 'vcard');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('MIGRATION_REQUIRED');
  });
});
