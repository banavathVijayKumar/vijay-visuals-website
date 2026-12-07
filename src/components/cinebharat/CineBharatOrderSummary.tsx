// CineBharat direct-purchase order summary with Razorpay Test checkout.
// Shows ₹8,999 base price + applicable GST + final payable amount.
// Payment is verified server-side via Razorpay webhook before entitlement.
'use client';

import React, { useCallback, useState } from 'react';
import { X, CheckCircle2, Loader2, AlertCircle, CreditCard, ArrowRight, Film } from 'lucide-react';
import { formatInr } from '../../lib/customerPricing';
import {
  computeConfiguredPriceTotals,
  formatConfiguredGstLabel,
  useAuthoritativeGst,
} from '../../lib/platformGstClient';
import { RazorpayTestCheckout } from '../RazorpayTestCheckout';
import type { RazorpayServerOrder, RazorpayVerifyResult } from '../../lib/razorpayPreviewClient';

interface CineBharatOrderSummaryProps {
  open: boolean;
  onClose: () => void;
  customization: {
    businessName: string;
    tagline: string;
    primaryColor: string;
    accentColor: string;
    logoUrl: string;
    contactEmail: string;
    contactPhone: string;
    address: string;
  } | null;
  onVerified: (websiteUrl: string) => void;
  onNotify: (msg: string) => void;
}

const CINEBHARAT_BASE_PRICE_INR = 8999;

export const CineBharatOrderSummary: React.FC<CineBharatOrderSummaryProps> = ({
  open,
  onClose,
  customization,
  onVerified,
  onNotify,
}) => {
  const [status, setStatus] = useState<'idle' | 'preparing' | 'verified' | 'failed'>('idle');
  const [order, setOrder] = useState<RazorpayServerOrder | null>(null);
  const [error, setError] = useState('');
  const gst = useAuthoritativeGst();

  const handleVerified = useCallback(
    (result: RazorpayVerifyResult, serverOrder: RazorpayServerOrder) => {
      setStatus('verified');
      const siteName = customization?.businessName || 'My CineBharat Portal';
      const slug = siteName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'cinebharat-portal';
      const websiteUrl = `/storefront/${slug}`;
      const breakdown = serverOrder.invoiceBreakdown;
      const gst = breakdown?.gstAmountInr ? Number(breakdown.gstAmountInr) : 0;
      const total = breakdown ? Number(breakdown.baseAmountInr || 0) + Number(breakdown.gstAmountInr || 0) : CINEBHARAT_BASE_PRICE_INR;
      onNotify(
        `Razorpay Test payment verified for CineBharat (₹${total}). Entitlement activation is completed by the verified server webhook. Do not pay again.`
      );
      onVerified(websiteUrl);
    },
    [customization, onNotify, onVerified]
  );

  if (!open) return null;

  const breakdown = order?.invoiceBreakdown;
  const configuredTotals = computeConfiguredPriceTotals(
    CINEBHARAT_BASE_PRICE_INR,
    gst.effectiveGstPercent
  );
  const gstPercent = breakdown
    ? Number(breakdown.gstPercent ?? 0)
    : configuredTotals.gstPercent;
  const gstAmount = breakdown
    ? Number(breakdown.gstAmountInr || 0)
    : configuredTotals.gstAmountInr;
  const finalAmount = breakdown
    ? Number((breakdown.baseAmountInr || 0) + (breakdown.gstAmountInr || 0))
    : configuredTotals.finalPayableInr;
  const gstRowLabel = breakdown
    ? gstPercent > 0
      ? `Applicable GST (${gstPercent}%)`
      : 'GST 0% (Not charged)'
    : formatConfiguredGstLabel(gstPercent, gst.loading);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 px-4 py-8"
      role="dialog"
      aria-modal="true"
      aria-label="CineBharat template purchase"
    >
      <div className="max-h-full w-full max-w-2xl overflow-auto rounded-2xl border border-[#2A2A38] bg-[#0D0D14] p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-3 py-1 text-[11px] font-semibold text-[#D4AF37]">
              <Film className="w-3 h-3" /> Standalone Template Purchase
            </div>
            <h2 className="mt-2 font-luxury text-2xl font-bold text-white">CineBharat – ₹8,999 One-Time</h2>
            <p className="mt-1 text-xs text-[#A3A3B5]">
              Premium Movie & Entertainment Portal. Standalone template purchase — does not include a website package, domain, hosting or ongoing maintenance.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close purchase summary"
            className="rounded-md border border-[#2A2A38] p-2 text-[#B8B8C8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Customization summary */}
        {customization && (
          <div className="mb-6 rounded-lg border border-[#242433] bg-[#101018] p-4">
            <h3 className="mb-3 text-xs font-semibold text-[#D4AF37] uppercase tracking-wide">Your customized design</h3>
            <dl className="grid gap-2 text-[11px]">
              <div className="flex justify-between gap-3 border-b border-[#1E1E2C] pb-1">
                <dt className="text-[#8E8EA2]">Business name</dt>
                <dd className="text-right text-white truncate max-w-[60%]">{customization.businessName}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[#1E1E2C] pb-1">
                <dt className="text-[#8E8EA2]">Tagline</dt>
                <dd className="text-right text-[#C5C5D6] truncate max-w-[60%]">{customization.tagline}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[#1E1E2C] pb-1">
                <dt className="text-[#8E8EA2]">Primary colour</dt>
                <dd className="text-right text-white">{customization.primaryColor}</dd>
              </div>
              <div className="flex justify-between gap-3 pb-1">
                <dt className="text-[#8E8EA2]">Contact email</dt>
                <dd className="text-right text-[#C5C5D6] truncate max-w-[60%]">{customization.contactEmail}</dd>
              </div>
            </dl>
          </div>
        )}

        {/* Order summary */}
        <div className="mb-6 rounded-lg border border-[#D4AF37]/35 bg-[#15120A]/60 p-4">
          <h3 className="mb-3 text-xs font-semibold text-[#D4AF37] uppercase tracking-wide">Order summary</h3>
          <dl className="grid gap-2 text-[11px]">
            <div className="flex justify-between gap-3 border-b border-[#1E1E2C] pb-1">
              <dt className="text-[#8E8EA2]">Template</dt>
              <dd className="text-right text-white">CineBharat – Premium Movie &amp; Entertainment Portal</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#1E1E2C] pb-1">
              <dt className="text-[#8E8EA2]">Template price</dt>
              <dd className="text-right font-bold text-[#ECC86A]">₹8,999</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#1E1E2C] pb-1">
              <dt className="text-[#8E8EA2]">{gstRowLabel}</dt>
              <dd className="text-right font-mono-tabular text-white">
                {gst.loading && !breakdown ? '—' : formatInr(gstAmount)}
              </dd>
            </div>
            <div className="flex justify-between gap-3 pt-1.5 text-sm font-bold text-[#ECC86A]">
              <dt>Final payable amount</dt>
              <dd className="font-mono-tabular">
                {gst.loading && !breakdown ? 'Confirming…' : formatInr(finalAmount)}
              </dd>
            </div>
            {gst.error && !breakdown && (
              <p className="text-[10px] text-amber-300">{gst.error}</p>
            )}
            <p className="mt-2 text-[9px] text-[#858599]">
              GST is calculated using the server's authoritative tax configuration. Final payable is confirmed by the Razorpay server order before checkout.
            </p>
          </dl>
        </div>

        {/* Razorpay checkout */}
        <section className="rounded-lg border border-[#242433] bg-[#101018] p-4">
          <h3 className="mb-3 text-xs font-semibold text-white">Secure checkout</h3>
          <p className="mb-3 text-[11px] text-[#A3A3B5]">
            Razorpay Test Mode — Preview only. No real money is charged. Payment signature is verified server-side before any entitlement is activated.
          </p>
          <RazorpayTestCheckout
            planCode="portal-cinebharat-premium"
            itemName={customization?.businessName || 'CineBharat – Premium Movie & Entertainment Portal'}
            billingCycle="monthly"
            purpose="website_purchase"
            prefill={{
              name: customization?.businessName || undefined,
              email: customization?.contactEmail || undefined,
              contact: customization?.contactPhone || undefined,
            }}
            customization={customization ? JSON.stringify(customization) : undefined}
            disabled={status === 'verified'}
            disabledReason={status === 'verified' ? 'Payment already verified.' : undefined}
            onVerified={handleVerified}
          />
          {status === 'failed' && (
            <div className="mt-3 flex gap-2 rounded-md border border-red-500/35 bg-red-950/15 p-3 text-[11px] leading-relaxed text-red-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error || 'Razorpay Test checkout failed. No entitlement was activated.'}</span>
            </div>
          )}
        </section>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-md border border-[#2B2B3C] px-4 py-2.5 text-xs font-bold text-[#C5C5D6] hover:text-white"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default CineBharatOrderSummary;
