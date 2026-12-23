import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

type Payment = {
  id:number; websiteId:string; ownerId:string; customerEmail:string; planCode:string; planName:string;
  expectedAmountInr:number; amountInr:number; currency:string; method:string; paymentDate:string;
  referenceNumber:string; receiptNote:string; notes:string; paymentKind:string; status:string;
  entitlementId:number|null; entitlementActivatedAt:string|null; createdAt:string; publicSlug?:string|null; businessName?:string|null;
};

const METHODS = [
  { value:'cash', label:'Cash' },
  { value:'upi', label:'UPI' },
  { value:'google_pay', label:'Google Pay' },
  { value:'phonepe', label:'PhonePe' },
  { value:'bank_transfer', label:'Bank Transfer' },
  { value:'other', label:'Other' },
];

export function OwnerOfflinePaymentsPanel({ onNotify }: { onNotify: (m:string,t?:'success'|'error'|'info')=>void }) {
  const [items,setItems]=useState<Payment[]>([]);
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState<number|null>(null);
  const [form,setForm]=useState({ websiteId:'', ownerId:'', customerEmail:'', planCode:'business-website', planName:'Business Website Package', expectedAmountInr:'', amountInr:'', method:'cash', paymentDate:new Date().toISOString().slice(0,10), referenceNumber:'', receiptNote:'', notes:'', paymentKind:'full' });
  const [error,setError]=useState<string|null>(null);

  const load = useCallback(async ()=>{
    setLoading(true);
    try {
      const r = await apiFetch<{ok:boolean;payments:Payment[]}>('/api/platform-owner/offline-payments');
      setItems(r.payments||[]);
    } catch(e:any){ onNotify(String(e?.message||'Failed to load offline payments'),'error'); }
    finally{ setLoading(false); }
  },[onNotify]);
  useEffect(()=>{ void load(); },[load]);

  const submit = async (e:React.FormEvent)=>{
    e.preventDefault(); setError(null);
    try {
      await apiFetch('/api/platform-owner/offline-payments',{method:'POST', body: JSON.stringify({
        websiteId: form.websiteId.trim(),
        ownerId: form.ownerId.trim() || undefined,
        customerEmail: form.customerEmail.trim() || undefined,
        planCode: form.planCode.trim(),
        planName: form.planName.trim() || undefined,
        expectedAmountInr: form.expectedAmountInr?Number(form.expectedAmountInr):0,
        amountInr: Number(form.amountInr),
        method: form.method,
        paymentDate: form.paymentDate,
        referenceNumber: form.referenceNumber.trim() || undefined,
        receiptNote: form.receiptNote.trim() || undefined,
        notes: form.notes.trim() || undefined,
        paymentKind: form.paymentKind,
      })});
      onNotify('Offline payment recorded (unverified).','success');
      setForm(f=>({...f, referenceNumber:'', receiptNote:'', notes:'', amountInr:''}));
      await load();
    } catch(e:any){ setError(String(e?.message||'Failed to record payment')); }
  };

  const act = async (id:number, action:'verify'|'reject')=>{
    setBusy(id);
    try {
      await apiFetch(`/api/platform-owner/offline-payments/${id}`,{method:'PATCH', body: JSON.stringify({ action })});
      onNotify(action==='verify'?'Payment verified and entitlement activation attempted.':'Payment rejected.','success');
      await load();
    } catch(e:any){ onNotify(String(e?.message||'Action failed'),'error'); }
    finally{ setBusy(null); }
  };

  return <div className="space-y-6">
    <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4">
      <h3 className="text-[#F5E2AC] font-semibold">Record Offline / Manual Payment (Owner-only)</h3>
      <p className="text-xs text-[#8E8EA2] mt-1">Records an offline payment as <span className="text-amber-300">unverified</span>. Only Owner verification activates a paid entitlement. No Razorpay IDs/webhooks/receipts are created. Complimentary grants remain separate (₹0).</p>
      <form onSubmit={submit} className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
        <label className="block"><span className="text-[#A9A9BC]">Website ID *</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.websiteId} onChange={e=>setForm({...form,websiteId:e.target.value})} required placeholder="web_..." /></label>
        <label className="block"><span className="text-[#A9A9BC]">Owner UUID (must match website)</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.ownerId} onChange={e=>setForm({...form,ownerId:e.target.value})} placeholder="owner uuid (optional cross-check)" /></label>
        <label className="block"><span className="text-[#A9A9BC]">Customer email (optional cross-check)</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.customerEmail} onChange={e=>setForm({...form,customerEmail:e.target.value})} /></label>
        <label className="block"><span className="text-[#A9A9BC]">Plan code *</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.planCode} onChange={e=>setForm({...form,planCode:e.target.value})} required placeholder="business-website" /></label>
        <label className="block"><span className="text-[#A9A9BC]">Expected amount (INR)</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.expectedAmountInr} onChange={e=>setForm({...form,expectedAmountInr:e.target.value})} type="number" min="0" /></label>
        <label className="block"><span className="text-[#A9A9BC]">Received amount (INR) *</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.amountInr} onChange={e=>setForm({...form,amountInr:e.target.value})} type="number" min="1" required /></label>
        <label className="block"><span className="text-[#A9A9BC]">Method *</span><select className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.method} onChange={e=>setForm({...form,method:e.target.value})}>{METHODS.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></label>
        <label className="block"><span className="text-[#A9A9BC]">Payment date *</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.paymentDate} onChange={e=>setForm({...form,paymentDate:e.target.value})} type="date" required /></label>
        <label className="block"><span className="text-[#A9A9BC]">Payment kind *</span><select className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.paymentKind} onChange={e=>setForm({...form,paymentKind:e.target.value})}><option value="full">Full</option><option value="partial">Partial (record only; cannot activate entitlement)</option></select></label>
        <label className="block md:col-span-2"><span className="text-[#A9A9BC]">Reference / transaction ID</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.referenceNumber} onChange={e=>setForm({...form,referenceNumber:e.target.value})} placeholder="UPI/UTR/bank ref (optional)" /></label>
        <label className="block"><span className="text-[#A9A9BC]">Receipt note (no fake receipt)</span><input className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.receiptNote} onChange={e=>setForm({...form,receiptNote:e.target.value})} placeholder="e.g. screenshot filename noted" /></label>
        <label className="block md:col-span-3"><span className="text-[#A9A9BC]">Notes</span><textarea className="mt-1 w-full rounded border border-[#2A2A3A] bg-[#101019] px-3 py-2 text-white" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} rows={2} /></label>
        {error && <div className="md:col-span-3 text-sm text-rose-300">{error}</div>}
        <div className="md:col-span-3"><button type="submit" className="rounded bg-gold-gradient px-4 py-2 text-sm font-semibold text-[#08080A]">Record Payment (Unverified)</button></div>
      </form>
    </div>

    <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4">
      <div className="flex items-center justify-between"><h3 className="text-[#F5E2AC] font-semibold">Offline Payment Records</h3><button onClick={()=>void load()} className="text-xs text-[#D4AF37] underline">{loading?'Loading...':'Refresh'}</button></div>
      <div className="mt-3 overflow-x-auto">
        <table className="min-w-full text-xs text-left">
          <thead className="text-[#8E8EA2]"><tr><th className="p-2">ID</th><th className="p-2">Website</th><th className="p-2">Customer</th><th className="p-2">Method</th><th className="p-2">Amount</th><th className="p-2">Kind</th><th className="p-2">Date</th><th className="p-2">Ref</th><th className="p-2">Status</th><th className="p-2">Entitlement</th><th className="p-2">Actions</th></tr></thead>
          <tbody>
            {items.map(p=> (
              <tr key={p.id} className="border-t border-[#1E1E2A] text-[#D8D8E6] align-top">
                <td className="p-2">{p.id}</td>
                <td className="p-2"><div>{p.businessName||p.websiteId}</div><div className="text-[#8E8EA2]">{p.publicSlug||p.websiteId}</div><div className="text-[#8E8EA2]">{p.ownerId}</div></td>
                <td className="p-2">{p.customerEmail||'—'}</td>
                <td className="p-2">{p.method}</td>
                <td className="p-2">₹{p.amountInr}{p.expectedAmountInr? <div className="text-[#8E8EA2]">exp ₹{p.expectedAmountInr}</div>:null}</td>
                <td className="p-2">{p.paymentKind}</td>
                <td className="p-2">{p.paymentDate}</td>
                <td className="p-2 break-all">{p.referenceNumber||'—'}</td>
                <td className="p-2"><span className={p.status==='verified'?'text-emerald-300':p.status==='rejected'?'text-rose-300':'text-amber-300'}>{p.status}</span></td>
                <td className="p-2">{p.entitlementId?`#${p.entitlementId}`:'—'}</td>
                <td className="p-2 space-x-2">
                  {p.status==='recorded' && <>
                    <button disabled={busy===p.id} onClick={()=>void act(p.id,'verify')} className="rounded border border-emerald-500/40 px-2 py-1 text-emerald-300 disabled:opacity-50">Verify</button>
                    <button disabled={busy===p.id} onClick={()=>void act(p.id,'reject')} className="rounded border border-rose-500/40 px-2 py-1 text-rose-300 disabled:opacity-50">Reject</button>
                  </>}
                </td>
              </tr>
            ))}
            {!items.length && !loading && <tr><td className="p-3 text-[#8E8EA2]" colSpan={11}>No offline payment records yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-[#8E8EA2]">Razorpay-verified online payments remain in the existing platform payments flow (platform_payments + webhook/verify). This panel records owner-verified offline payments only; it never creates fake Razorpay orders/payments/webhooks.</p>
    </div>
  </div>;
}
