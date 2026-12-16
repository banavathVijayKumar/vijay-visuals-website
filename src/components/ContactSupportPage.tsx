import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Mail, Phone, Send, ShieldCheck } from 'lucide-react';
import { Lang, getI18n, CONTACT_INFO } from '../data/content';
import { apiFetch } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { CustomerSupportCenter } from './CustomerSupportCenter';

const SupportIcon = (props: any) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={20}
    height={20}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1 4.03-12.11A9 9 0 0 1 22 17v0" />
  </svg>
);

interface ContactSupportPageProps {
  lang: Lang;
  onNavigate: (view: string) => void;
}

const SUPPORT_CATEGORIES = [
  { id: 'general_assistance', label: 'General Assistance', te: 'సాధారణ సహాయకత' },
  { id: 'technical_bugs', label: 'Technical Bugs', te: 'సాంకేతిక బగ్స్' },
  { id: 'payment_gateway', label: 'Payment Gateway Issues', te: 'పేమెంట్ గేట్‌వే సమస్యలు' },
  { id: 'checkout_orders', label: 'Orders & Checkout', te: 'ఆర్డర్లు మరియు చెకౌట్' },
  { id: 'design_changes', label: 'Design Changes', te: 'డిజైన్ మార్పులు' },
  { id: 'domain_dns', label: 'Domain & DNS', te: 'డొమైన్ & DNS' },
  { id: 'product_content', label: 'Product & Content', te: 'ఉತ్పత్తి & కంటెంట్' },
  { id: 'account_access', label: 'Account Access', te: 'ఖాతా యాక్సెస్' },
];

export function ContactSupportPage({ lang, onNavigate }: ContactSupportPageProps) {
  const t = getI18n(lang);
  const { profile, ownedTenants, loading: authLoading, openAuthModal } = useAuth();
  const [category, setCategory] = useState<string>('general_assistance');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject || !message || !email) {
      setError('Please fill in subject, message, and email.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; ticketNumber?: string; error?: string }>(
        '/api/tickets',
        {
          method: 'POST',
          body: JSON.stringify({
            subject,
            category,
            message,
            customerEmail: email,
            customerPhone: phone,
          }),
        }
      );
      if (res.ok && res.ticketNumber) {
        setSubmitted(true);
        setSubject('');
        setMessage('');
        setEmail('');
        setPhone('');
      } else {
        setError(res.error || 'Failed to submit support ticket.');
      }
    } catch {
      setError('Failed to submit support ticket. Please try again.');
    } finally {
      setBusy(false);
    }
  }, [subject, category, message, email, phone]);

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col items-center justify-center py-20">
        <div className="text-center max-w-md px-6">
          <ShieldCheck className="w-12 h-12 text-[#D4AF37] mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">Ticket Submitted</h2>
          <p className="text-[#B8B8C8] mb-6">
            Your support request has been received. Our team will review it and respond shortly.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="px-6 py-3 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold hover:bg-[#ECC86A] transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Home</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">Contact &amp; Support</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-5xl mx-auto px-6 sm:px-8 py-12">
        <div className="grid gap-12 lg:grid-cols-2">
          {/* Contact Form */}
          <section className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
            <h2 className="text-base font-bold text-white mb-6">Submit a Support Request</h2>
            {error && (
              <div className="mb-4 rounded-md border border-[#7a1f1f] bg-[#3a1414]/30 p-3 text-[11px] text-[#fca5a5]">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#B8B8C8]">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="What do you need help with?"
                  className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#B8B8C8]">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                >
                  {SUPPORT_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#B8B8C8]">Your Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#B8B8C8]">Phone (Optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#B8B8C8]">Message</label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={5}
                  placeholder="Describe your issue in detail..."
                  className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#ECC86A] transition-colors"
              >
                {busy ? 'Submitting...' : 'Submit Support Request'}
              </button>
            </form>
          </section>

          {/* Contact Info + Support Center */}
          <section className="space-y-8">
            <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
              <h2 className="text-base font-bold text-white mb-6">Contact Vijay Visuals</h2>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-[#8E8EA2] uppercase tracking-wider">Email</p>
                    <p className="text-sm text-white">{CONTACT_INFO.email}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-[#8E8EA2] uppercase tracking-wider">Phone</p>
                    <p className="text-sm text-white">{CONTACT_INFO.phone}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
              <h2 className="text-base font-bold text-white mb-6">Existing Support Tickets</h2>
              <p className="text-sm text-[#8E8EA2] mb-4">
                Manage and track your existing support tickets in the Customer Support Center.
              </p>
              {authLoading ? (
                <p className="text-sm text-[#8E8EA2]">Checking your account…</p>
              ) : !profile ? (
                <div>
                  <p className="text-sm text-[#8E8EA2] mb-4">
                    Sign in to view and manage your existing support tickets. Signed-out visitors can still send a new request with the form.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signin')}
                    className="rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-bold text-[#08080A] hover:bg-[#ECC86A] transition-colors"
                  >
                    Sign in to view tickets
                  </button>
                </div>
              ) : ownedTenants.length > 0 ? (
                <CustomerSupportCenter
                  tenantId={ownedTenants[0].id}
                  websiteId={ownedTenants[0].slug}
                  userRole={profile.role}
                  onNotify={() => {}}
                />
              ) : (
                <p className="text-sm text-[#8E8EA2]">
                  Your account has no published website yet, so there are no ticket threads to manage here. Support requests sent with the form are still delivered to our team.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
