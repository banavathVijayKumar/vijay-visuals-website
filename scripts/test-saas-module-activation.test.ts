import { describe, it, expect } from 'vitest';
import { activatePaidSaasModuleSubscription } from '../functions/api/payments/_saasModuleActivation';

function makeDb(state: any) {
  const prep = (sql: string) => {
    const stmt: any = { _sql: sql, _bind: [] as any[] };
    stmt.bind = (...args: any[]) => { stmt._bind = args; return stmt; };
    stmt.first = async () => {
      if (sql.includes('FROM saas_module_subscriptions') && sql.includes('razorpay_order_id = ?')) {
        // pending lookup - only return if matches
        if (state.pending && state.pending.razorpay_order_id === stmt._bind[0] && state.pending.module_code === stmt._bind[1] && state.pending.owner_user_id === stmt._bind[2] && state.pending.tenant_id === stmt._bind[3]) return state.pending;
        return null;
      }
      if (sql.includes('platform_payment_id = ?') && sql.includes("status = 'active'") && sql.includes('LIMIT 1') && !sql.includes('ends_at')) return state.activeByPayment || null;
      if (sql.includes('SELECT ends_at FROM saas_module_subscriptions')) return state.currentActive || null;
      if (sql.includes('SELECT id, status FROM saas_module_subscriptions WHERE id=?')) return state.pending ? { id: state.pending.id, status: state.pending.status } : null;
      return null;
    };
    stmt.run = async () => {
      if (sql.startsWith('UPDATE saas_module_subscriptions')) {
        if (state.pending && state.pending.status !== 'active') { state.pending.status = 'active'; state.pending.platform_payment_id = stmt._bind[5]; state.pending.razorpay_payment_id = stmt._bind[6]; state.updateCount=(state.updateCount||0)+1; return { meta:{changes:1} }; }
        return { meta:{changes:0} };
      }
      if (sql.startsWith('INSERT INTO saas_module_subscriptions')) {
        state.insertCount=(state.insertCount||0)+1; return { meta:{ last_row_id: 99, changes:1 } };
      }
      return { meta:{changes:0} };
    };
    stmt.all = async () => ({ results: [] });
    return stmt;
  };
  return { prepare: prep } as any;
}

const baseParams = {
  ownerId: 'owner1', orderId: 'order_1', paymentId: 'pay_1', platformPaymentId: 11,
  planCode: 'saas:vcard:monthly', amountInr: 299, currency: 'INR',
  notesJson: JSON.stringify({ module_code:'vcard', tenant_id: 7, billing_cycle:'monthly', plan_code:'saas:vcard:monthly' }),
};

describe('activatePaidSaasModuleSubscription', () => {
  it('activates matching pending subscription (idempotent second call no-op)', async () => {
    const state:any = { pending: { id: 5, tenant_id:7, owner_user_id:'owner1', module_code:'vcard', status:'pending', razorpay_order_id:'order_1' }, activeByPayment:null, currentActive:null };
    const env:any = { DB: makeDb(state) };
    const r1 = await activatePaidSaasModuleSubscription(env, baseParams);
    expect(r1.handled).toBe(true); expect(r1.activated).toBe(true); expect(r1.reason).toBe('activated');
    state.activeByPayment = { id: 5 };
    const r2 = await activatePaidSaasModuleSubscription(env, baseParams);
    expect(r2.activated).toBe(false); expect(r2.reason).toBe('already_active');
  });

  it('fails closed when no matching pending row exists (wrong owner/tenant/order/module)', async () => {
    const state:any = { pending: { id: 5, tenant_id:7, owner_user_id:'owner1', module_code:'vcard', status:'pending', razorpay_order_id:'order_1' }, activeByPayment:null, currentActive:null };
    const env:any = { DB: makeDb(state) };
    const r = await activatePaidSaasModuleSubscription(env, { ...baseParams, ownerId:'other', notesJson: JSON.stringify({ module_code:'vcard', tenant_id: 999, billing_cycle:'monthly' }) });
    expect(r.handled).toBe(true);
    expect(r.activated).toBe(false);
    expect(r.reason).toBe('pending_subscription_not_found');
  });

  it('rejects non-saas plan codes', async () => {
    const state:any = { pending:null, activeByPayment:null };
    const env:any = { DB: makeDb(state) };
    const r = await activatePaidSaasModuleSubscription(env, { ...baseParams, planCode:'starter-website', notesJson: '{}' });
    expect(r.handled).toBe(false);
  });

  it('fails closed when verified context has no pending subscription record', async () => {
    const state:any = { pending:null, activeByPayment:null, currentActive:null };
    const env:any = { DB: makeDb(state) };
    const r = await activatePaidSaasModuleSubscription(env, baseParams);
    expect(r.handled).toBe(true);
    expect(r.activated).toBe(false);
    expect(r.reason).toBe('pending_subscription_not_found');
    expect(state.insertCount || 0).toBe(0);
  });

  it('extends renewal from current active end (manual verified payment)', async () => {
    const state:any = { pending: { id: 5, tenant_id:7, owner_user_id:'owner1', module_code:'vcard', status:'pending', razorpay_order_id:'order_1' }, activeByPayment:null, currentActive:{ ends_at: '2099-01-01T00:00:00.000Z' } };
    const env:any = { DB: makeDb(state) };
    const r = await activatePaidSaasModuleSubscription(env, baseParams);
    expect(r.activated).toBe(true);
  });

  it('upgrade cycle uses yearly planCode and activates', async () => {
    const state:any = { pending: { id: 6, tenant_id:7, owner_user_id:'owner1', module_code:'vcard', status:'pending', razorpay_order_id:'order_y' }, activeByPayment:null, currentActive:{ ends_at: '2099-01-01T00:00:00.000Z' } };
    const env:any = { DB: makeDb(state) };
    const r = await activatePaidSaasModuleSubscription(env, { ...baseParams, orderId:'order_y', paymentId:'pay_y', platformPaymentId:12, planCode:'saas:vcard:yearly', notesJson: JSON.stringify({ module_code:'vcard', tenant_id: 7, billing_cycle:'yearly', plan_code:'saas:vcard:yearly' }) });
    expect(r.handled).toBe(true); expect(r.activated).toBe(true);
  });

  it('does not activate when payment/order context mismatches module', async () => {
    const state:any = { pending: { id: 5, tenant_id:7, owner_user_id:'owner1', module_code:'qr-loyalty', status:'pending', razorpay_order_id:'order_1' }, activeByPayment:null, currentActive:null };
    const env:any = { DB: makeDb(state) };
    const r = await activatePaidSaasModuleSubscription(env, baseParams); // expects vcard
    expect(r.handled).toBe(true);
    expect(r.activated).toBe(false);
    expect(r.reason).toBe('pending_subscription_not_found');
  });
});
