// ============================================================================
// VIJAY VISUALS — PLATFORM OWNER SAAS SUBSCRIPTION CONTROLS
// Read-only subscription view plus non-activating status corrections.
// There is deliberately no "mark paid" / "activate" action here: paid
// entitlements activate only from a verified Razorpay webhook.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Lang, getI18n } from '../data/content';
import { formatRecordedAmountInr, maskPaymentReference } from '../lib/paymentDisplay';
import { ADMIN_CORRECTABLE_STATUSES } from '../lib/saasSubscriptionDisplay';

interface AdminSaasSubscriptionsProps {
  lang: Lang;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface AdminSubscriptionRow {
  id: number;
  tenant_id: number;
  owner_user_id: string;
  module_code: string;
  plan_code: string;
  billing_cycle: string;
  status: string;
  amount_inr: number;
  currency: string;
  platform_payment_id?: number | null;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  activated_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

interface AdminTrialGrantRow {
  id: number;
  owner_user_id: string;
  tenant_id: number;
  status: string;
  started_at?: string | null;
  expires_at?: string | null;
  consumed_at?: string | null;
  source?: string | null;
}

export function AdminSaasSubscriptions({ lang, onNotify }: AdminSaasSubscriptionsProps) {
  const t = getI18n(lang);
  const [rows, setRows] = useState<AdminSubscriptionRow[]>([]);
  const [trialGrants, setTrialGrants] = useState<AdminTrialGrantRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [ownerFilter, setOwnerFilter] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [draftStatus, setDraftStatus] = useState<Record<number, string>>({});
  const [draftReason, setDraftReason] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savingTrialId, setSavingTrialId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnauthorized(false);
    try {
      const params = new URLSearchParams();
      if (ownerFilter.trim()) params.set('ownerId', ownerFilter.trim());
      if (tenantFilter.trim() && Number.isFinite(Number(tenantFilter))) params.set('tenantId', String(Number(tenantFilter)));
      const query = params.toString();
      const result = await apiFetch<{ subscriptions: AdminSubscriptionRow[]; trialGrants?: AdminTrialGrantRow[]; migrationRequired?: boolean }>(
        `/api/saas/admin/subscriptions${query ? `?${query}` : ''}`
      );
      setRows(result.subscriptions || []);
      setTrialGrants(result.trialGrants || []);
      setMigrationRequired(Boolean(result.migrationRequired));
    } catch (err: any) {
      const status = Number(err?.status || 0);
      if (status === 401 || status === 403 || /unauthor|forbidden|not authorized/i.test(String(err?.message || ''))) {
        setUnauthorized(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load subscription records.');
      }
    } finally {
      setLoading(false);
    }
  }, [ownerFilter, tenantFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const applyTrialStatus = async (grant: AdminTrialGrantRow, nextStatus: 'expired' | 'revoked') => {
    setSavingTrialId(grant.id);
    try {
      await apiFetch('/api/saas/admin/subscriptions', {
        method: 'POST',
        body: JSON.stringify({ id: grant.id, targetType: 'trial', status: nextStatus, reason: `owner_admin_${nextStatus}` }),
      });
      onNotify(`Trial #${grant.id} updated to ${nextStatus}.`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update trial status.', 'error');
    } finally {
      setSavingTrialId(null);
    }
  };

  const applyCorrection = async (row: AdminSubscriptionRow) => {
    const status = String(draftStatus[row.id] || '').trim().toLowerCase();
    if (!(ADMIN_CORRECTABLE_STATUSES as readonly string[]).includes(status)) {
      onNotify(t.saasAdminInvalidStatus || 'Only pending, failed, expired or cancelled corrections are allowed.', 'error');
      return;
    }
    setSavingId(row.id);
    try {
      await apiFetch('/api/saas/admin/subscriptions', {
        method: 'POST',
        body: JSON.stringify({ id: row.id, status, reason: String(draftReason[row.id] || '').trim() }),
      });
      onNotify(`Subscription #${row.id} corrected to ${status}.`, 'success');
      setDraftReason((prev) => ({ ...prev, [row.id]: '' }));
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to correct subscription status.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const formatDate = (value: unknown) => {
    const raw = typeof value === 'string' ? value : '';
    if (!raw) return '—';
    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[#D4AF37]">VIJAY VISUALS · PLATFORM OWNER</p>
          <h2 className="font-luxury text-xl font-bold text-white mt-0.5">{t.saasAdminSubscriptions || 'SaaS Subscriptions'}</h2>
          <p className="text-[#8E8EA2] mt-1">
            {t.saasAdminNoActivation || 'This console cannot activate paid entitlements. Only verified Razorpay payments do.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => load()}
          disabled={loading}
          className="flex items-center gap-2 rounded-md border border-[#2A2A38] bg-[#12121A] px-3 py-2 text-[#D5D5E2] hover:border-[#D4AF37] disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          {t.saasRetry || 'Refresh'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          aria-label={t.saasAdminCustomer || 'Customer'}
          value={ownerFilter}
          onChange={(e) => setOwnerFilter(e.target.value)}
          placeholder={t.saasAdminCustomer || 'Customer ID'}
          className="rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-xs text-white placeholder:text-[#6E6E80] focus:border-[#D4AF37] outline-none"
        />
        <input
          aria-label={t.saasAdminTenant || 'Tenant'}
          value={tenantFilter}
          onChange={(e) => setTenantFilter(e.target.value)}
          placeholder={t.saasAdminTenant || 'Tenant ID'}
          inputMode="numeric"
          className="rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-xs text-white placeholder:text-[#6E6E80] focus:border-[#D4AF37] outline-none"
        />
        {(ownerFilter || tenantFilter) && (
          <button
            type="button"
            onClick={() => { setOwnerFilter(''); setTenantFilter(''); }}
            className="rounded border border-[#2A2A38] bg-[#12121A] px-3 py-1.5 text-[#A3A3B5] hover:text-white"
          >
            Clear filters
          </button>
        )}
      </div>

      {unauthorized && (
        <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-4 text-rose-200">
          <ShieldCheck className="w-4 h-4 inline mr-2" />
          {t.saasUnauthorized || 'You are not authorized to view subscription records.'}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-4 text-rose-200">
          <AlertCircle className="w-4 h-4 inline mr-2" /> {error}
        </div>
      )}
      {migrationRequired && (
        <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-4 text-amber-200">
          Subscription entitlement storage is not available on this deployment.
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 rounded-lg border border-[#20202D] bg-[#0D0D13] p-6 text-[#8E8EA2]">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading subscription records…
        </div>
      )}

      {!loading && !unauthorized && !error && rows.length === 0 && (
        <div className="rounded-lg border border-[#20202D] bg-[#0D0D13] p-6 text-[#8E8EA2]">
          {t.saasAdminNoRecords || 'No subscription records found.'}
        </div>
      )}

      {!loading && !unauthorized && rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[#20202D] bg-[#0D0D13]">
          <table className="w-full text-left text-[11px] min-w-[860px]">
            <thead>
              <tr className="border-b border-[#1E1E2B] text-[#8E8EA2]">
                <th className="px-3 py-2.5">{t.saasAdminCustomer || 'Customer'}</th>
                <th className="px-3 py-2.5">{t.saasAdminTenant || 'Tenant'}</th>
                <th className="px-3 py-2.5">{t.saasAdminModule || 'Module'}</th>
                <th className="px-3 py-2.5">{t.saasAdminPlan || 'Plan'}</th>
                <th className="px-3 py-2.5">Period</th>
                <th className="px-3 py-2.5">{t.saasPaymentAmount || 'Amount'}</th>
                <th className="px-3 py-2.5">{t.saasAdminPaymentStatus || 'Status'}</th>
                <th className="px-3 py-2.5">Reference</th>
                <th className="px-3 py-2.5">{t.saasAdminCorrection || 'Correction'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-[#14141E] last:border-0 align-top">
                  <td className="px-3 py-2.5 font-mono text-[#B8B8C8]">{maskPaymentReference(row.owner_user_id)}</td>
                  <td className="px-3 py-2.5 font-mono-tabular text-white">{row.tenant_id}</td>
                  <td className="px-3 py-2.5 text-white">{row.module_code}</td>
                  <td className="px-3 py-2.5 text-[#B8B8C8]">
                    {row.plan_code}
                    <span className="block text-[10px] text-[#8E8EA2]">{row.billing_cycle}</span>
                  </td>
                  <td className="px-3 py-2.5 text-[#B8B8C8]">{formatDate(row.starts_at)} → {formatDate(row.ends_at)}</td>
                  <td className="px-3 py-2.5 text-white">{formatRecordedAmountInr(row.amount_inr)}</td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-full border border-[#333344] bg-[#1A1A1E] px-2 py-0.5 text-[10px] uppercase text-[#D5D5E2]">
                      {row.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono-tabular text-[#9A9AAE]">{maskPaymentReference(row.razorpay_payment_id || row.razorpay_order_id)}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-col gap-1.5 min-w-[170px]">
                      <select
                        aria-label={`${t.saasAdminCorrection || 'Correction'} #${row.id}`}
                        value={draftStatus[row.id] || ''}
                        onChange={(e) => setDraftStatus((prev) => ({ ...prev, [row.id]: e.target.value }))}
                        className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1 text-[11px] text-white"
                      >
                        <option value="">{t.saasSubscriptionStatus || 'Select status'}</option>
                        {ADMIN_CORRECTABLE_STATUSES.map((status) => (
                          <option key={status} value={status}>{status}</option>
                        ))}
                      </select>
                      <input
                        aria-label={`${t.saasAdminReason || 'Reason'} #${row.id}`}
                        value={draftReason[row.id] || ''}
                        onChange={(e) => setDraftReason((prev) => ({ ...prev, [row.id]: e.target.value }))}
                        placeholder={t.saasAdminReason || 'Reason'}
                        className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1 text-[11px] text-white placeholder:text-[#6E6E80]"
                      />
                      <button
                        type="button"
                        disabled={savingId === row.id || !draftStatus[row.id]}
                        onClick={() => applyCorrection(row)}
                        className="rounded border border-[#D4AF37]/40 bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A] hover:border-[#D4AF37] disabled:opacity-50"
                      >
                        {savingId === row.id ? <Loader2 className="w-3 h-3 animate-spin inline mr-1" /> : null}
                        {t.saasAdminSave || 'Save correction'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !unauthorized && (
        <div className="space-y-2 pt-2">
          <h3 className="text-sm font-semibold text-white">7-Day Free Trial Grants ({trialGrants.length})</h3>
          {trialGrants.length === 0 ? (
            <div className="rounded-lg border border-[#20202D] bg-[#0D0D13] p-4 text-[#8E8EA2]">
              No 7-day trial grants recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#20202D] bg-[#0D0D13]">
              <table className="w-full text-left text-[11px] min-w-[720px]">
                <thead>
                  <tr className="border-b border-[#1E1E2B] text-[#8E8EA2]">
                    <th className="px-3 py-2">{t.saasAdminCustomer || 'Customer'}</th>
                    <th className="px-3 py-2">{t.saasAdminTenant || 'Tenant'}</th>
                    <th className="px-3 py-2">{t.saasAdminPaymentStatus || 'Status'}</th>
                    <th className="px-3 py-2">Started</th>
                    <th className="px-3 py-2">Expires</th>
                    <th className="px-3 py-2">{t.saasAdminCorrection || 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {trialGrants.map((grant) => (
                    <tr key={grant.id} className="border-b border-[#14141E] last:border-0">
                      <td className="px-3 py-2 font-mono text-[#B8B8C8]">{maskPaymentReference(grant.owner_user_id)}</td>
                      <td className="px-3 py-2 font-mono-tabular text-white">{grant.tenant_id}</td>
                      <td className="px-3 py-2 uppercase text-[#D5D5E2]">{grant.status}</td>
                      <td className="px-3 py-2 text-[#B8B8C8]">{formatDate(grant.started_at)}</td>
                      <td className="px-3 py-2 text-[#B8B8C8]">{formatDate(grant.expires_at)}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={savingTrialId === grant.id || grant.status !== 'active'}
                            onClick={() => applyTrialStatus(grant, 'expired')}
                            className="rounded border border-[#2A2A38] bg-[#12121A] px-2 py-1 text-[10px] text-[#D5D5E2] hover:border-[#D4AF37] disabled:opacity-50"
                          >
                            Expire
                          </button>
                          <button
                            type="button"
                            disabled={savingTrialId === grant.id || grant.status === 'revoked'}
                            onClick={() => applyTrialStatus(grant, 'revoked')}
                            className="rounded border border-rose-500/30 bg-rose-950/20 px-2 py-1 text-[10px] text-rose-200 hover:border-rose-500 disabled:opacity-50"
                          >
                            Revoke
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
