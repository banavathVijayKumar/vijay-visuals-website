import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';

type Payment = {
  id: number;
  websiteId: string;
  ownerId: string;
  customerEmail: string;
  planCode: string;
  planName: string;
  expectedAmountInr: number;
  amountInr: number;
  currency: string;
  method: string;
  paymentDate: string;
  referenceNumber: string;
  receiptNote: string;
  notes: string;
  paymentKind: string;
  status: string;
  entitlementId: number | null;
  entitlementActivatedAt: string | null;
  createdAt: string;
  publicSlug?: string | null;
  businessName?: string | null;
};

type WebsiteSummary = {
  websiteId: string;
  ownerId: string;
  customerEmail: string;
  businessName: string;
  publicSlug: string;
  siteStatus: string;
  expectedAmountInr: number;
  verifiedPaidInr: number;
  recordedPendingInr: number;
  remainingBalanceInr: number;
  entitlementId: number | null;
  packageName: string;
};

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'google_pay', label: 'Google Pay' },
  { value: 'phonepe', label: 'PhonePe' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'other', label: 'Other' },
];

const PACKAGE_PRESETS = [
  { code: 'starter-website', name: 'Starter Website Package', price: 2999 },
  { code: 'business-website', name: 'Business Website Package', price: 7999 },
  { code: 'ecommerce-website', name: 'E-Commerce Website Package', price: 14999 },
];

export function OwnerOfflinePaymentsPanel({
  onNotify,
}: {
  onNotify: (m: string, t?: 'success' | 'error' | 'info') => void;
}) {
  const [items, setItems] = useState<Payment[]>([]);
  const [websites, setWebsites] = useState<WebsiteSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [form, setForm] = useState({
    websiteId: '',
    ownerId: '',
    customerEmail: '',
    planCode: 'business-website',
    planName: 'Business Website Package',
    expectedAmountInr: '7999',
    amountInr: '',
    method: 'cash',
    paymentDate: new Date().toISOString().slice(0, 10),
    referenceNumber: '',
    receiptNote: '',
    notes: '',
    paymentKind: 'full',
  });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch<{
        ok: boolean;
        payments: Payment[];
        websites?: WebsiteSummary[];
      }>('/api/platform-owner/offline-payments');
      setItems(r.payments || []);
      setWebsites(r.websites || []);
    } catch (e: any) {
      onNotify(String(e?.message || 'Failed to load offline payments'), 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedWebsite = useMemo(
    () => websites.find((w) => w.websiteId === form.websiteId.trim()) || null,
    [websites, form.websiteId]
  );

  const handleSelectWebsite = (wid: string) => {
    const match = websites.find((w) => w.websiteId === wid);
    if (!match) {
      setForm((f) => ({ ...f, websiteId: wid }));
      return;
    }
    const exp = match.expectedAmountInr > 0 ? String(match.expectedAmountInr) : fOrDefault(form.expectedAmountInr);
    const rem = match.remainingBalanceInr > 0 ? String(match.remainingBalanceInr) : exp;
    setForm((f) => ({
      ...f,
      websiteId: match.websiteId,
      ownerId: match.ownerId,
      customerEmail: match.customerEmail,
      planName: match.packageName || f.planName,
      expectedAmountInr: exp,
      amountInr: rem,
      paymentKind: match.verifiedPaidInr > 0 || Number(rem) >= Number(exp) ? 'full' : 'partial',
    }));
  };

  function fOrDefault(v: string) {
    return v && Number(v) > 0 ? v : '7999';
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/platform-owner/offline-payments', {
        method: 'POST',
        body: JSON.stringify({
          websiteId: form.websiteId.trim(),
          ownerId: form.ownerId.trim() || undefined,
          customerEmail: form.customerEmail.trim() || undefined,
          planCode: form.planCode.trim(),
          planName: form.planName.trim() || undefined,
          expectedAmountInr: form.expectedAmountInr ? Number(form.expectedAmountInr) : 0,
          amountInr: Number(form.amountInr),
          method: form.method,
          paymentDate: form.paymentDate,
          referenceNumber: form.referenceNumber.trim() || undefined,
          receiptNote: form.receiptNote.trim() || undefined,
          notes: form.notes.trim() || undefined,
          paymentKind: form.paymentKind,
        }),
      });
      onNotify('Offline payment recorded (unverified).', 'success');
      setForm((f) => ({ ...f, referenceNumber: '', receiptNote: '', notes: '', amountInr: '' }));
      await load();
    } catch (e: any) {
      setError(String(e?.message || 'Failed to record payment'));
    }
  };

  const act = async (id: number, action: 'verify' | 'reject') => {
    setBusy(id);
    try {
      const res = await apiFetch<{
        ok: boolean;
        partialAdvanceVerified?: boolean;
        entitlementId?: number | null;
        remainingBalanceInr?: number;
        invoiceNumber?: string | null;
      }>(`/api/platform-owner/offline-payments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      if (action === 'reject') {
        onNotify('Payment rejected.', 'success');
      } else if (res.partialAdvanceVerified) {
        onNotify(
          `Advance verified (no entitlement yet). Remaining balance: ₹${Number(res.remainingBalanceInr || 0).toLocaleString('en-IN')}.`,
          'info'
        );
      } else {
        onNotify(
          `Payment verified and entitlement #${res.entitlementId || ''} activated${res.invoiceNumber ? ` · Receipt ${res.invoiceNumber}` : ''}.`,
          'success'
        );
      }
      await load();
    } catch (e: any) {
      onNotify(String(e?.message || 'Action failed'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const receiptWebsiteSummary = useMemo(() => {
    if (!receiptPayment) return null;
    const verifiedForSite = items
      .filter((p) => p.websiteId === receiptPayment.websiteId && p.status === 'verified')
      .reduce((acc, p) => acc + p.amountInr, 0);
    const expected = Math.max(
      receiptPayment.expectedAmountInr || 0,
      websites.find((w) => w.websiteId === receiptPayment.websiteId)?.expectedAmountInr || 0
    );
    const remaining = expected > 0 ? Math.max(0, expected - verifiedForSite) : 0;
    return { expected, verifiedForSite, remaining };
  }, [receiptPayment, items, websites]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-4">
        <div>
          <h3 className="text-[#F5E2AC] font-semibold">Record Offline / Manual Payment (Owner-only)</h3>
          <p className="text-xs text-[#8E8EA2] mt-1">
            Records Cash / UPI / Google Pay / PhonePe / Bank Transfer as{' '}
            <span className="text-amber-300">unverified</span>. Partial advances track remaining balance without
            activating entitlements until full settlement is verified. No fake Razorpay IDs/webhooks are created.
          </p>
        </div>

        {/* Customer Website Quick Picker & Package Presets */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="block">
            <span className="text-[#A9A9BC]">Select Customer Website (Auto-fills details)</span>
            <select
              aria-label="Select Customer Website"
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={websites.some((w) => w.websiteId === form.websiteId.trim()) ? form.websiteId.trim() : ''}
              onChange={(e) => handleSelectWebsite(e.target.value)}
            >
              <option value="">-- Choose customer website or enter Website ID manually below --</option>
              {websites.map((w) => (
                <option key={w.websiteId} value={w.websiteId}>
                  {w.businessName || w.publicSlug} (/{w.publicSlug}) · {w.customerEmail || w.ownerId} · Paid ₹
                  {w.verifiedPaidInr}
                  {w.expectedAmountInr > 0 ? ` / ₹${w.expectedAmountInr}` : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col justify-end gap-1.5">
            <span className="text-[#A9A9BC]">Package Presets (Optional)</span>
            <div className="flex flex-wrap gap-1.5">
              {PACKAGE_PRESETS.map((pkg) => (
                <button
                  key={pkg.code}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      planCode: pkg.code,
                      planName: pkg.name,
                      expectedAmountInr: String(pkg.price),
                      amountInr:
                        selectedWebsite && selectedWebsite.verifiedPaidInr > 0
                          ? String(Math.max(1, pkg.price - selectedWebsite.verifiedPaidInr))
                          : String(pkg.price),
                    }))
                  }
                  className={`rounded border px-2.5 py-1.5 text-[11px] font-semibold ${
                    form.planCode === pkg.code
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5E2AC]'
                      : 'border-[#2A2A3A] bg-[#101019] text-[#C8C8D8]'
                  }`}
                >
                  {pkg.name.replace(' Website Package', '')} ₹{pkg.price.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Advance & Remaining Balance Summary for Selected Website */}
        {selectedWebsite && (
          <div className="rounded-lg border border-[#D4AF37]/30 bg-[#17140D] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap gap-4">
              <div>
                <span className="text-[#8E8EA2]">Expected: </span>
                <strong className="text-white">
                  ₹{(Number(form.expectedAmountInr || selectedWebsite.expectedAmountInr) || 0).toLocaleString('en-IN')}
                </strong>
              </div>
              <div>
                <span className="text-[#8E8EA2]">Verified Paid: </span>
                <strong className="text-emerald-300">
                  ₹{selectedWebsite.verifiedPaidInr.toLocaleString('en-IN')}
                </strong>
              </div>
              <div>
                <span className="text-[#8E8EA2]">Unverified Pending: </span>
                <strong className="text-amber-300">
                  ₹{selectedWebsite.recordedPendingInr.toLocaleString('en-IN')}
                </strong>
              </div>
              <div>
                <span className="text-[#8E8EA2]">Remaining Balance: </span>
                <strong className="text-[#F5E2AC]">
                  ₹
                  {Math.max(
                    0,
                    (Number(form.expectedAmountInr || selectedWebsite.expectedAmountInr) || 0) -
                      selectedWebsite.verifiedPaidInr
                  ).toLocaleString('en-IN')}
                </strong>
              </div>
            </div>
            {Math.max(
              0,
              (Number(form.expectedAmountInr || selectedWebsite.expectedAmountInr) || 0) -
                selectedWebsite.verifiedPaidInr
            ) > 0 && (
              <button
                type="button"
                onClick={() => {
                  const exp = Number(form.expectedAmountInr || selectedWebsite.expectedAmountInr) || 0;
                  const rem = Math.max(0, exp - selectedWebsite.verifiedPaidInr);
                  setForm((f) => ({
                    ...f,
                    amountInr: String(rem),
                    paymentKind: 'full',
                  }));
                }}
                className="rounded border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-2.5 py-1 text-[11px] font-semibold text-[#F5E2AC]"
              >
                Fill Remaining Balance
              </button>
            )}
          </div>
        )}

        <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          <label className="block">
            <span className="text-[#A9A9BC]">Website ID *</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.websiteId}
              onChange={(e) => setForm({ ...form, websiteId: e.target.value })}
              required
              placeholder="web_..."
            />
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Owner UUID (must match website)</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.ownerId}
              onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
              placeholder="owner uuid (optional cross-check)"
            />
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Customer email (optional cross-check)</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.customerEmail}
              onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Plan code *</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.planCode}
              onChange={(e) => setForm({ ...form, planCode: e.target.value })}
              required
              placeholder="business-website"
            />
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Expected amount (INR)</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.expectedAmountInr}
              onChange={(e) => setForm({ ...form, expectedAmountInr: e.target.value })}
              type="number"
              min="0"
            />
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Received amount (INR) *</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.amountInr}
              onChange={(e) => setForm({ ...form, amountInr: e.target.value })}
              type="number"
              min="1"
              required
            />
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Method *</span>
            <select
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value })}
            >
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Payment date *</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.paymentDate}
              onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
              type="date"
              required
            />
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Payment kind *</span>
            <select
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.paymentKind}
              onChange={(e) => setForm({ ...form, paymentKind: e.target.value })}
            >
              <option value="full">Full / Final Settlement (activates entitlement on verify)</option>
              <option value="partial">Partial / Advance (tracks balance; no activation yet)</option>
            </select>
          </label>
          <label className="block md:col-span-2">
            <span className="text-[#A9A9BC]">Reference / transaction ID</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.referenceNumber}
              onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
              placeholder="UPI/UTR/bank/cash receipt ref"
            />
          </label>
          <label className="block">
            <span className="text-[#A9A9BC]">Receipt note</span>
            <input
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.receiptNote}
              onChange={(e) => setForm({ ...form, receiptNote: e.target.value })}
              placeholder="e.g. cash voucher or UPI screenshot"
            />
          </label>
          <label className="block md:col-span-3">
            <span className="text-[#A9A9BC]">Notes</span>
            <textarea
              className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={2}
            />
          </label>
          {error && <div className="md:col-span-3 text-sm text-rose-300">{error}</div>}
          <div className="md:col-span-3">
            <button type="submit" className="rounded bg-gold-gradient px-4 py-2 text-sm font-semibold text-[#08080A]">
              Record Payment (Unverified)
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[#F5E2AC] font-semibold">Offline Payment Records</h3>
          <button onClick={() => void load()} className="text-xs text-[#D4AF37] underline">
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-xs text-left">
            <thead className="text-[#8E8EA2]">
              <tr>
                <th className="p-2">ID</th>
                <th className="p-2">Website</th>
                <th className="p-2">Customer</th>
                <th className="p-2">Method</th>
                <th className="p-2">Amount</th>
                <th className="p-2">Kind</th>
                <th className="p-2">Date</th>
                <th className="p-2">Ref</th>
                <th className="p-2">Status</th>
                <th className="p-2">Entitlement</th>
                <th className="p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="border-t border-[#1E1E2A] text-[#D8D8E6] align-top">
                  <td className="p-2">{p.id}</td>
                  <td className="p-2">
                    <div>{p.businessName || p.websiteId}</div>
                    <div className="text-[#8E8EA2]">{p.publicSlug || p.websiteId}</div>
                    <div className="text-[#8E8EA2]">{p.ownerId}</div>
                  </td>
                  <td className="p-2">{p.customerEmail || '—'}</td>
                  <td className="p-2">{p.method}</td>
                  <td className="p-2">
                    ₹{p.amountInr}
                    {p.expectedAmountInr ? <div className="text-[#8E8EA2]">exp ₹{p.expectedAmountInr}</div> : null}
                  </td>
                  <td className="p-2">{p.paymentKind}</td>
                  <td className="p-2">{p.paymentDate}</td>
                  <td className="p-2 break-all">{p.referenceNumber || '—'}</td>
                  <td className="p-2">
                    <span
                      className={
                        p.status === 'verified'
                          ? 'text-emerald-300'
                          : p.status === 'rejected'
                            ? 'text-rose-300'
                            : 'text-amber-300'
                      }
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="p-2">{p.entitlementId ? `#${p.entitlementId}` : '—'}</td>
                  <td className="p-2 whitespace-nowrap space-x-1.5">
                    {p.status === 'recorded' && (
                      <>
                        <button
                          disabled={busy === p.id}
                          onClick={() => void act(p.id, 'verify')}
                          className="rounded border border-emerald-500/40 px-2 py-1 text-emerald-300 disabled:opacity-50"
                        >
                          {p.paymentKind === 'partial' ? 'Verify Advance' : 'Verify'}
                        </button>
                        <button
                          disabled={busy === p.id}
                          onClick={() => void act(p.id, 'reject')}
                          className="rounded border border-rose-500/40 px-2 py-1 text-rose-300 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {p.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => setReceiptPayment(p)}
                        className="rounded border border-[#D4AF37]/40 px-2 py-1 text-[#F5E2AC]"
                      >
                        Receipt
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!items.length && !loading && (
                <tr>
                  <td className="p-3 text-[#8E8EA2]" colSpan={11}>
                    No offline payment records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-[#8E8EA2]">
          Razorpay-verified online payments remain in platform_payments + webhook/verify. This panel records
          owner-verified offline payments only; it never creates fake Razorpay orders/payments/webhooks.
        </p>
      </div>

      {/* Truthful Printable Receipt Modal */}
      {receiptPayment && receiptWebsiteSummary && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          data-testid="offline-payment-receipt-modal"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/40 bg-[#0D0D14] p-6 space-y-4 text-xs text-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#1E1E2B] pb-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#D4AF37]">
                  VIJAY VISUALS · OFFICIAL PAYMENT RECEIPT
                </p>
                <h4 className="text-base font-bold mt-0.5">Receipt VV-OFF-{receiptPayment.id}</h4>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                  receiptPayment.status === 'verified'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                }`}
              >
                {receiptPayment.status === 'verified' ? 'Verified Paid' : 'Unverified Pending'}
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Customer</span>
                <span>{receiptPayment.customerEmail || receiptPayment.ownerId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Website</span>
                <span>
                  {receiptPayment.businessName || receiptPayment.websiteId} (/{receiptPayment.publicSlug || 'draft'})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Package</span>
                <span>{receiptPayment.planName || receiptPayment.planCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Payment Method</span>
                <span className="uppercase">{receiptPayment.method} ({receiptPayment.paymentKind})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Payment Date</span>
                <span>{receiptPayment.paymentDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Reference ID</span>
                <span className="font-mono">{receiptPayment.referenceNumber || `offline_payment:${receiptPayment.id}`}</span>
              </div>
              <div className="border-t border-[#1E1E2B] pt-2 flex justify-between text-sm font-bold">
                <span>Amount Paid Now</span>
                <span className="text-emerald-300">₹{receiptPayment.amountInr.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Expected Package Total</span>
                <span>₹{receiptWebsiteSummary.expected.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Total Verified Paid</span>
                <span>₹{receiptWebsiteSummary.verifiedForSite.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span className="text-[#8E8EA2]">Remaining Balance</span>
                <span className={receiptWebsiteSummary.remaining > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                  ₹{receiptWebsiteSummary.remaining.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8EA2]">Entitlement</span>
                <span>
                  {receiptPayment.entitlementId ? `Active (#${receiptPayment.entitlementId})` : 'Pending Full Settlement'}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#1E1E2B]">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded border border-[#D4AF37]/40 px-3 py-1.5 text-[#F5E2AC] font-semibold"
              >
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setReceiptPayment(null)}
                className="rounded bg-[#1E1E2C] px-3 py-1.5 text-white font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
