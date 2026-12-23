// ============================================================================
// Public demo-booking form (page at /demo-bookings).
// Posts to the public /api/saas/demo-bookings endpoint with client validation,
// duplicate handling, and a clear success message. No fake submissions.
// ============================================================================

import React, { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

const INTERESTS = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews'];
const INTEREST_LABEL: Record<string, string> = {
  vcard: 'V-Card', 'qr-loyalty': 'QR Loyalty', 'restaurant-menu': 'Restaurant Menu', 'ai-reviews': 'AI Reviews',
};

function createDemoBookingIdempotencyKey(): string {
  // One key per submission attempt. Reused for retries of the same attempt;
  // reset only when the user intentionally starts a new booking.
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `demo_${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(16).slice(2);
  return `demo_${Date.now().toString(16)}_${rand}`.slice(0, 64);
}

// Date/time values are customer-local wall-clock values. The date input's
// minimum uses the visitor's local calendar day; the server independently
// validates format and past dates without assuming the server timezone is the
// customer timezone.
export function getLocalTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value);
}

export interface DemoBookingForm {
  fullName: string;
  phoneNumber: string;
  emailAddress: string;
  currentProfession: string;
  startingBudget: string;
  productInterests: string[];
  preferredDate: string;
  preferredTime: string;
  consentGiven: boolean;
}

export function validateDemoBookingForm(form: DemoBookingForm, todayIso: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (form.fullName.trim().length < 2) e.fullName = 'Please enter your full name (2+ characters).';
  const digits = form.phoneNumber.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) e.phoneNumber = 'Please enter a valid phone number.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.emailAddress.trim())) e.emailAddress = 'Please enter a valid email address.';
  if (form.productInterests.length === 0) e.productInterests = 'Please select at least one product of interest.';
  if (!form.preferredDate) e.preferredDate = 'Please select a preferred date.';
  else if (!isValidCalendarDate(form.preferredDate)) e.preferredDate = 'Please enter a valid preferred date.';
  else if (form.preferredDate < todayIso) e.preferredDate = 'Preferred date cannot be in the past.';
  if (!form.preferredTime) e.preferredTime = 'Please select a preferred time.';
  else if (!isValidTime(form.preferredTime)) e.preferredTime = 'Please enter a valid time (HH:mm, 24-hour).';
  if (!form.consentGiven) e.consentGiven = 'You must consent to our privacy terms to book a demo.';
  return e;
}

export function PublicDemoBooking() {
  const [form, setForm] = useState<DemoBookingForm>({
    fullName: '', phoneNumber: '', emailAddress: '', currentProfession: '', startingBudget: '',
    productInterests: [], preferredDate: '', preferredTime: '', consentGiven: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; bookingId?: string } | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => createDemoBookingIdempotencyKey());
  const minDate = getLocalTodayDate();

  const set = (k: keyof DemoBookingForm, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const validate = (): Record<string, string> => validateDemoBookingForm(form, minDate);

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    if (loading) return; // duplicate-submit guard
    setLoading(true);
    try {
      const r = await apiFetch<{ bookingId?: string; message: string; duplicate?: boolean }>('/api/saas/demo-bookings', {
        method: 'POST',
        body: {
          fullName: form.fullName.trim(),
          phoneNumber: form.phoneNumber.trim(),
          emailAddress: form.emailAddress.trim().toLowerCase(),
          currentProfession: form.currentProfession.trim(),
          startingBudget: form.startingBudget.trim(),
          productInterests: form.productInterests,
          preferredDate: form.preferredDate,
          preferredTime: form.preferredTime,
          consentGiven: form.consentGiven,
          idempotencyKey,
        },
      });
      setResult({ ok: true, message: r.message || 'Demo booking recorded successfully.', bookingId: r.bookingId });
      // New attempt gets a new key. The completed/safe-duplicate response means
      // this submission attempt is done; retries of the same attempt must reuse
      // the old key (handled by not resetting on error).
      setIdempotencyKey(createDemoBookingIdempotencyKey());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit. Please try again.';
      // Keep idempotencyKey so a user/network retry of the same attempt does not
      // create a second booking.
      setResult({ ok: false, message: msg });
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 py-16">
        <div className={`rounded-xl border p-6 text-center ${result.ok ? 'border-emerald-300 bg-emerald-50' : 'border-red-300 bg-red-50'}`}>
          {result.ok ? <CheckCircle2 className="mx-auto w-10 h-10 text-emerald-600" /> : <AlertCircle className="mx-auto w-10 h-10 text-red-600" />}
          <h1 className="mt-3 text-lg font-bold text-neutral-900">{result.ok ? 'Demo booked' : 'Could not book'}</h1>
          <p className="mt-2 text-sm text-neutral-700">{result.message}</p>
          {result.bookingId ? <p className="mt-2 text-xs text-neutral-500">Reference: {result.bookingId}</p> : null}
          <button type="button" onClick={() => { setResult(null); setForm({ fullName: '', phoneNumber: '', emailAddress: '', currentProfession: '', startingBudget: '', productInterests: [], preferredDate: '', preferredTime: '', consentGiven: false }); setErrors({}); setIdempotencyKey(createDemoBookingIdempotencyKey()); }}
            className="mt-4 rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-100">
            Book another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10">
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-600">Free live demo</p>
        <h1 className="mt-1 text-2xl font-bold text-neutral-900">Request a demo with Vijay Visuals</h1>
        <p className="mt-1 text-sm text-neutral-600">Tell us a bit about you and when you'd like a demo.</p>

        {Object.keys(errors).length > 0 ? (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> Please correct the highlighted fields.
          </div>
        ) : null}

        <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-neutral-700">Full name *
              <input value={form.fullName} onChange={(e) => set('fullName', e.target.value)} aria-invalid={Boolean(errors.fullName)} className={`mt-1 w-full rounded-md border px-3 py-2 text-sm ${errors.fullName ? 'border-red-400' : 'border-neutral-300'}`} />
              {errors.fullName ? <span className="text-xs text-red-600">{errors.fullName}</span> : null}
            </label>
            <label className="block text-xs font-medium text-neutral-700">Phone number *
              <input value={form.phoneNumber} onChange={(e) => set('phoneNumber', e.target.value)} aria-invalid={Boolean(errors.phoneNumber)} className={`mt-1 w-full rounded-md border px-3 py-2 text-sm ${errors.phoneNumber ? 'border-red-400' : 'border-neutral-300'}`} />
              {errors.phoneNumber ? <span className="text-xs text-red-600">{errors.phoneNumber}</span> : null}
            </label>
            <label className="block text-xs font-medium text-neutral-700">Email address *
              <input type="email" value={form.emailAddress} onChange={(e) => set('emailAddress', e.target.value)} aria-invalid={Boolean(errors.emailAddress)} className={`mt-1 w-full rounded-md border px-3 py-2 text-sm ${errors.emailAddress ? 'border-red-400' : 'border-neutral-300'}`} />
              {errors.emailAddress ? <span className="text-xs text-red-600">{errors.emailAddress}</span> : null}
            </label>
            <label className="block text-xs font-medium text-neutral-700">Current profession
              <input value={form.currentProfession} onChange={(e) => set('currentProfession', e.target.value)} className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-neutral-700">Starting budget
              <input value={form.startingBudget} onChange={(e) => set('startingBudget', e.target.value)} className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-neutral-700">Preferred date *
              <input type="date" min={minDate} value={form.preferredDate} onChange={(e) => set('preferredDate', e.target.value)} aria-invalid={Boolean(errors.preferredDate)} className={`mt-1 w-full rounded-md border px-3 py-2 text-sm ${errors.preferredDate ? 'border-red-400' : 'border-neutral-300'}`} />
              {errors.preferredDate ? <span className="text-xs text-red-600">{errors.preferredDate}</span> : <span className="text-[11px] text-neutral-500">Your local date (today or later).</span>}
            </label>
            <label className="block text-xs font-medium text-neutral-700">Preferred time *
              <input type="time" step={60} value={form.preferredTime} onChange={(e) => set('preferredTime', e.target.value)} aria-invalid={Boolean(errors.preferredTime)} className={`mt-1 w-full rounded-md border px-3 py-2 text-sm ${errors.preferredTime ? 'border-red-400' : 'border-neutral-300'}`} />
              {errors.preferredTime ? <span className="text-xs text-red-600">{errors.preferredTime}</span> : <span className="text-[11px] text-neutral-500">24-hour local time (HH:mm), saved as selected.</span>}
            </label>
          </div>

          <fieldset>
            <legend className="mb-1 text-xs font-medium text-neutral-700">Products of interest *</legend>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((i) => (
                <label key={i} className="inline-flex items-center gap-1 rounded-full border border-neutral-300 px-2 py-1 text-[11px] text-neutral-700">
                  <input type="checkbox" checked={form.productInterests.includes(i)} onChange={(e) => set('productInterests', e.target.checked ? [...form.productInterests, i] : form.productInterests.filter((x) => x !== i))} className="h-3 w-3" />
                  {INTEREST_LABEL[i]}
                </label>
              ))}
            </div>
            {errors.productInterests ? <span className="text-xs text-red-600">{errors.productInterests}</span> : null}
          </fieldset>

          <label className="flex items-start gap-2 text-xs text-neutral-700">
            <input type="checkbox" checked={form.consentGiven} onChange={(e) => set('consentGiven', e.target.checked)} className="mt-0.5 h-4 w-4" />
            I consent to the privacy terms and to being contacted about my demo request. *
          </label>
          {errors.consentGiven ? <span className="text-xs text-red-600">{errors.consentGiven}</span> : null}

          <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0D0D13] px-4 py-3 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null} {loading ? 'Submitting…' : 'Request demo'}
          </button>
        </form>
      </div>
    </div>
  );
}
