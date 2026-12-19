// ============================================================================
// Demo Bookings module (public lead-capture form).
// The owner enables the module, previews the public form, and shares its link.
// Submissions are platform-managed leads (reviewed by the platform team); the
// lead list is only exposed to platform owners/admins. No fake data.
// ============================================================================

import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { Eye, Link2, ExternalLink, Copy, CheckCircle2, Loader2 } from 'lucide-react';
import { PreviewModal } from './previews';

export const INTERESTS = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews'];
const INTEREST_LABEL: Record<string, string> = {
  vcard: 'V-Card', 'qr-loyalty': 'QR Loyalty', 'restaurant-menu': 'Restaurant Menu', 'ai-reviews': 'AI Reviews',
};

interface Booking { id: string; fullName: string; phoneNumber: string; emailAddress: string; productInterests: string[]; preferredDate: string; preferredTime: string; status: string; createdAt: string }

export function DemoBookingsSection({ enabled, onEnable }: { enabled: boolean; onEnable: () => Promise<void> }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const publicUrl = `${window.location.origin}/demo-bookings`;

  useEffect(() => {
    if (!enabled) return;
    // Only platform owners/admins can read the lead list; others get a neutral note.
    apiFetch<{ bookings: Booking[] }>('/api/saas/demo-bookings')
      .then((r) => { setBookings(r.bookings ?? []); setIsAdmin(true); })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || /403/.test(msg)) { setIsAdmin(false); setBookings(null); }
        else setIsAdmin(false);
      });
  }, [enabled]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-serif font-bold text-white">Demo Bookings</h2>
          <p className="text-sm text-[#B8B8C8] mt-1">A public demo-booking form customers can fill. Share the link and submissions are captured as leads.</p>
        </div>
        <button type="button" onClick={() => setPreviewOpen(true)} disabled={!enabled}
          className="flex items-center gap-2 rounded-md bg-[#DFBA5A] px-4 py-2 text-sm font-semibold text-[#060609] hover:bg-[#ECC86A] disabled:opacity-50">
          <Eye className="w-4 h-4" /> Preview public form
        </button>
      </div>

      {!enabled ? (
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#1D1A10]/60 p-6 text-center">
          <p className="text-sm text-[#ECC86A]">This module is not enabled for your account yet.</p>
          <button type="button" onClick={onEnable} className="mt-3 rounded-md bg-[#DFBA5A] px-4 py-2 text-sm font-semibold text-[#060609] hover:bg-[#ECC86A]">Enable module</button>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-4">
              <p className="text-xs text-[#8E8EA2]">Public booking form</p>
              <p className="mt-1 text-sm font-medium text-white">Live when enabled</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={publicUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A]"><ExternalLink className="w-3 h-3" /> Open form</a>
                <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(publicUrl); } catch { /* ignore */ } }} className="flex items-center gap-1 rounded bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A]"><Copy className="w-3 h-3" /> Copy link</button>
              </div>
            </div>
            <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-4">
              <p className="text-xs text-[#8E8EA2]">What customers provide</p>
              <p className="mt-1 text-sm text-[#D5D5E2]">Name, phone, email, interest, preferred date/time, and consent.</p>
            </div>
            <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-4">
              <p className="text-xs text-[#8E8EA2]">Submissions</p>
              <p className="mt-1 text-sm text-[#D5D5E2]">Leads are captured and reviewed by the platform team.</p>
            </div>
          </div>

          {isAdmin ? (
            <section className="space-y-2">
              <h3 className="font-semibold text-white">Demo booking leads</h3>
              {bookingsLoading ? <p className="text-sm text-[#B8B8C8]">Loading…</p> :
                bookings && bookings.length === 0 ? <p className="text-sm text-[#B8B8C8]">No demo bookings yet.</p> :
                <ul className="divide-y divide-[#1e1e2c] rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50">
                  {bookings?.map((b) => (
                    <li key={b.id} className="p-3">
                      <p className="text-sm font-medium text-white">{b.fullName} · {b.phoneNumber}</p>
                      <p className="text-xs text-[#8E8EA2]">{b.emailAddress} · {(b.productInterests || []).map((i) => INTEREST_LABEL[i] || i).join(', ')} · {b.preferredDate} {b.preferredTime} · {b.status}</p>
                    </li>
                  ))}
                </ul>}
            </section>
          ) : (
            <p className="rounded-lg border border-[#1e1e2c] bg-[#0a0a10]/50 p-3 text-xs text-[#8E8EA2]">
              Lead management is available to platform owners/admins. As a business account you can share the public form above.
            </p>
          )}
        </>
      )}

      <PreviewModal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Public demo booking form" subtitle="This is what customers see (desktop & mobile).">
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-600">Book a demo</p>
          <h3 className="mt-1 text-xl font-bold text-neutral-900">Request a demo with Vijay Visuals</h3>
          <p className="mt-1 text-sm text-neutral-600">Fill the details below — this is a preview; the live form is on the public page.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DemoField label="Full name" />
            <DemoField label="Phone number" />
            <DemoField label="Email address" />
            <DemoField label="Current profession" />
            <DemoField label="Starting budget" />
            <div className="sm:col-span-2">
              <p className="mb-1 text-xs font-medium text-neutral-700">Interests</p>
              <div className="flex flex-wrap gap-2">{INTERESTS.map((i) => <span key={i} className="rounded-full border border-neutral-300 px-2 py-1 text-[11px] text-neutral-700">{INTEREST_LABEL[i]}</span>)}</div>
            </div>
            <DemoField label="Preferred date" />
            <DemoField label="Preferred time" />
          </div>
          <p className="mt-4 text-[11px] text-neutral-500">You must consent to privacy terms to submit.</p>
        </div>
      </PreviewModal>
    </div>
  );
}

function DemoField({ label }: { label: string }) {
  return (
    <label className="block text-xs text-neutral-700">
      {label}
      <input disabled placeholder={`${label}…`} className="mt-1 w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-800 disabled:opacity-70" />
    </label>
  );
}
