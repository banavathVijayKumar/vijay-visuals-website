// ============================================================================
// VIJAY VISUALS — PLATFORM OWNER SAAS PRICE CONFIGURATION
// Configure / withdraw monthly & yearly prices per eligible package (Owner only).
// No payment or entitlement fabrication: this only controls whether a price is
// published for checkout. Paid entitlements still activate only from a verified
// Razorpay webhook.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, ShieldCheck, Info } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Lang, getI18n } from '../data/content';

interface PriceRow {
  id: number;
  module_code: string;
  billing_cycle: string;
  price_inr: number;
  published: number;
  updated_by: string;
  updated_at: string;
  created_at: string;
}

interface PriceCatalogEntry {
  moduleCode: string;
  name: string;
  monthly: { priceInr: number | null; published: boolean; updatedAt: string | null };
  yearly: { priceInr: number | null; published: boolean; updatedAt: string | null };
}

export function AdminSaasPrices({ lang, onNotify }: { lang: Lang; onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void }) {
  const t = getI18n(lang);
  const [catalog, setCatalog] = useState<PriceCatalogEntry[]>([]);
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [draftPrice, setDraftPrice] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnauthorized(false);
    setMigrationRequired(false);
    try {
      const result = await apiFetch<{
        catalog: PriceCatalogEntry[];
        config: PriceRow[];
        migrationRequired?: boolean;
      }>('/api/saas/admin/prices');
      setCatalog(result.catalog || []);
      setRows(result.config || []);
      setMigrationRequired(Boolean(result.migrationRequired));
    } catch (err: any) {
      const status = Number(err?.status || 0);
      if (status === 401 || status === 403 || /unauthor|forbidden/i.test(String(err?.message || ''))) {
        setUnauthorized(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load price configuration.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const savePrice = async (moduleCode: string, billingCycle: 'monthly' | 'yearly') => {
    const key = `${moduleCode}:${billingCycle}`;
    const raw = String(draftPrice[key] || '').trim();
    const priceInr = Number(raw);
    if (raw === '' || !Number.isFinite(priceInr) || priceInr < 0) {
      onNotify('Enter a valid non-negative price in INR.', 'error');
      return;
    }
    if (priceInr < 1) {
      // Withdrawal requires published=false with a placeholder price; here we treat 0 as withdraw only via explicit toggle. To keep UX simple, require >=1 for save.
      onNotify('A published price must be at least 1 INR. Use "Withdraw" to remove it from checkout.', 'error');
      return;
    }
    setSavingKey(key);
    try {
      await apiFetch('/api/saas/admin/prices', {
        method: 'POST',
        body: JSON.stringify({ moduleCode, billingCycle, priceInr, published: true }),
      });
      onNotify(`${moduleCode} ${billingCycle} price set to ₹${priceInr}.`, 'success');
      setDraftPrice((prev) => { const next = { ...prev }; delete next[key]; return next; });
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save price.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const withdrawPrice = async (moduleCode: string, billingCycle: 'monthly' | 'yearly') => {
    const key = `${moduleCode}:${billingCycle}`;
    setSavingKey(key);
    try {
      await apiFetch('/api/saas/admin/prices', {
        method: 'POST',
        body: JSON.stringify({ moduleCode, billingCycle, priceInr: 1, published: false }),
      });
      onNotify(`${moduleCode} ${billingCycle} price withdrawn from checkout.`, 'success');
      setDraftPrice((prev) => { const next = { ...prev }; delete next[key]; return next; });
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to withdraw price.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[#D4AF37]">VIJAY VISUALS · PLATFORM OWNER</p>
          <h2 className="font-luxury text-xl font-bold text-white mt-0.5">{t.saasAdminPrices || 'SaaS Recurring Prices'}</h2>
          <p className="text-[#8E8EA2] mt-1">
            {t.saasAdminPricesNoActivation || 'Configure monthly/yearly prices per package. No payment or entitlement is created here — activation still requires a verified Razorpay payment.'}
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

      <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-950/15 p-3 text-amber-200">
        <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <span>
          {t.saasAdminPricesRecurringNote || 'Recurring billing (auto-renewal) is not yet enabled. These prices apply to one-time recharge/upgrade checkout only. A manual renewal option is shown instead of recurring debits until Razorpay mandate approval is obtained.'}
        </span>
      </div>

      {unauthorized && (
        <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-4 text-rose-200">
          <ShieldCheck className="w-4 h-4 inline mr-2" />
          {t.saasUnauthorized || 'You are not authorized to configure prices.'}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-4 text-rose-200">
          <AlertCircle className="w-4 h-4 inline mr-2" /> {error}
        </div>
      )}
      {migrationRequired && (
        <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-4 text-amber-200">
          Price configuration storage is not available on this deployment. Defaults are shown from the hardcoded catalog.
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 rounded-lg border border-[#20202D] bg-[#0D0D13] p-6 text-[#8E8EA2]">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading prices…
        </div>
      )}

      {!loading && !unauthorized && !error && catalog.length === 0 && (
        <div className="rounded-lg border border-[#20202D] bg-[#0D0D13] p-6 text-[#8E8EA2]">
          {t.saasAdminNoRecords || 'No price configuration found.'}
        </div>
      )}

      {!loading && !unauthorized && catalog.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[#20202D] bg-[#0D0D13]">
          <table className="w-full text-left text-[11px] min-w-[920px]">
            <thead>
              <tr className="border-b border-[#1E1E2B] text-[#8E8EA2]">
                <th className="px-3 py-2.5">{t.saasAdminModule || 'Module'}</th>
                <th className="px-3 py-2.5">Monthly</th>
                <th className="px-3 py-2.5">Yearly</th>
              </tr>
            </thead>
            <tbody>
              {catalog.map((entry) => (
                <tr key={entry.moduleCode} className="border-b border-[#14141E] last:border-0 align-top">
                  <td className="px-3 py-2.5 text-white">
                    {entry.name}
                    <span className="block text-[10px] text-[#8E8EA2] font-mono">{entry.moduleCode}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-col gap-1.5 min-w-[210px]">
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={`${entry.name} monthly price`}
                          type="number"
                          min={0}
                          placeholder={entry.monthly.priceInr != null ? String(entry.monthly.priceInr) : '—'}
                          value={draftPrice[`${entry.moduleCode}:monthly`] ?? ''}
                          onChange={(e) => setDraftPrice((prev) => ({ ...prev, [`${entry.moduleCode}:monthly`]: e.target.value }))}
                          className="w-24 rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1 text-[11px] text-white"
                        />
                        <span className="text-[#8E8EA2]">{entry.monthly.published ? 'Published' : 'Withdrawn'}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={savingKey === `${entry.moduleCode}:monthly` || draftPrice[`${entry.moduleCode}:monthly`] === ''}
                          onClick={() => savePrice(entry.moduleCode, 'monthly')}
                          className="rounded border border-[#D4AF37]/40 bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A] hover:border-[#D4AF37] disabled:opacity-50"
                        >
                          {savingKey === `${entry.moduleCode}:monthly` ? <Loader2 className="w-3 h-3 animate-spin inline mr-1" /> : null}Save
                        </button>
                        <button
                          type="button"
                          disabled={savingKey === `${entry.moduleCode}:monthly` || !entry.monthly.published}
                          onClick={() => withdrawPrice(entry.moduleCode, 'monthly')}
                          className="rounded border border-rose-500/30 bg-rose-950/20 px-2 py-1 text-[11px] text-rose-200 hover:border-rose-500 disabled:opacity-50"
                        >
                          Withdraw
                        </button>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-col gap-1.5 min-w-[210px]">
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={`${entry.name} yearly price`}
                          type="number"
                          min={0}
                          placeholder={entry.yearly.priceInr != null ? String(entry.yearly.priceInr) : '—'}
                          value={draftPrice[`${entry.moduleCode}:yearly`] ?? ''}
                          onChange={(e) => setDraftPrice((prev) => ({ ...prev, [`${entry.moduleCode}:yearly`]: e.target.value }))}
                          className="w-24 rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1 text-[11px] text-white"
                        />
                        <span className="text-[#8E8EA2]">{entry.yearly.published ? 'Published' : 'Withdrawn'}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={savingKey === `${entry.moduleCode}:yearly` || draftPrice[`${entry.moduleCode}:yearly`] === ''}
                          onClick={() => savePrice(entry.moduleCode, 'yearly')}
                          className="rounded border border-[#D4AF37]/40 bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A] hover:border-[#D4AF37] disabled:opacity-50"
                        >
                          {savingKey === `${entry.moduleCode}:yearly` ? <Loader2 className="w-3 h-3 animate-spin inline mr-1" /> : null}Save
                        </button>
                        <button
                          type="button"
                          disabled={savingKey === `${entry.moduleCode}:yearly` || !entry.yearly.published}
                          onClick={() => withdrawPrice(entry.moduleCode, 'yearly')}
                          className="rounded border border-rose-500/30 bg-rose-950/20 px-2 py-1 text-[11px] text-rose-200 hover:border-rose-500 disabled:opacity-50"
                        >
                          Withdraw
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
