// Preview-only Razorpay Test Checkout UI.
// The browser never supplies an amount: the server-created order is the only
// source for the displayed GST breakdown and the Checkout.js amount.
import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, CreditCard, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { formatInr } from '../lib/customerPricing';
import {
  fetchRazorpayCheckoutConfig,
  formatRazorpayPaymentFailedMessage,
  getRazorpayCheckoutHostEnvironment,
  prepareRazorpayCheckout,
  RazorpayCheckoutDismissedError,
  type PreparedRazorpayTestCheckout,
  type RazorpayPaymentFailedDiagnostic,
  type RazorPayPreviewConfig,
  type RazorpayPurpose,
  type RazorpayServerOrder,
  type RazorpayVerifyResult,
} from '../lib/razorpayPreviewClient';

type CheckoutStatus =
  | 'checking'
  | 'unavailable'
  | 'idle'
  | 'preparing'
  | 'ready'
  | 'opening'
  | 'verifying'
  | 'verified_pending'
  | 'failed'
  | 'dismissed';

interface RazorpayTestCheckoutProps {
  planCode: string;
  itemName: string;
  billingCycle?: 'monthly' | 'yearly';
  purpose?: RazorpayPurpose;
  /** Existing website this purchase activates, when applicable. */
  websiteId?: string;
  /** Optional owner reseller deal ID for custom-priced customer deals. */
  resellerDealId?: number;
  prefill?: { name?: string; email?: string; contact?: string };
  /** Optional customer customization JSON string, stored server-side with the payment record. */
  customization?: string;
  disabled?: boolean;
  disabledReason?: string;
  onVerified?: (result: RazorpayVerifyResult, order: RazorpayServerOrder) => void;
  /** Called when the Supabase session is missing or expired and the user must sign in again. */
  onAuthRequired?: () => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Razorpay Test checkout could not continue.';
}

export const RazorpayTestCheckout: React.FC<RazorpayTestCheckoutProps> = ({
  planCode,
  itemName,
  billingCycle = 'monthly',
  purpose = 'platform_subscription',
  websiteId,
  resellerDealId,
  prefill,
  customization,
  disabled = false,
  disabledReason,
  onVerified,
  onAuthRequired,
}) => {
  const { supabaseUser, profile, loading: authLoading, openAuthModal } = useAuth();
  const isAuthenticated = Boolean(supabaseUser && profile);
  const [status, setStatus] = useState<CheckoutStatus>('checking');
  const [availability, setAvailability] = useState<RazorPayPreviewConfig | null>(null);
  const [order, setOrder] = useState<RazorpayServerOrder | null>(null);
  const [prepared, setPrepared] = useState<PreparedRazorpayTestCheckout | null>(null);
  const [error, setError] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [paymentFailure, setPaymentFailure] = useState<RazorpayPaymentFailedDiagnostic | null>(null);
  const generationRef = useRef(0);
  const hostEnv = getRazorpayCheckoutHostEnvironment();
  const isLiveMode = hostEnv === 'production';

  useEffect(() => {
    let active = true;
    const generation = ++generationRef.current;
    setPrepared(null);
    setOrder(null);
    setError('');
    setTermsAccepted(false);
    setPaymentFailure(null);

    if (disabled) {
      setAvailability(null);
      setStatus('unavailable');
      return () => {
        active = false;
      };
    }
    if (hostEnv === 'unsupported') {
      setAvailability(null);
      setStatus('unavailable');
      return () => {
        active = false;
      };
    }
    if (authLoading || !isAuthenticated) {
      setAvailability(null);
      setStatus(authLoading ? 'checking' : 'idle');
      return () => {
        active = false;
      };
    }

    setStatus('checking');
    fetchRazorpayCheckoutConfig()
      .then((config) => {
        if (!active) return;
        setAvailability(config);
        setStatus('idle');
      })
      .catch((err) => {
        if (!active) return;
        setAvailability(null);
        setError(errorMessage(err));
        setStatus('unavailable');
      });

    return () => {
      active = false;
    };
  }, [disabled, disabledReason, hostEnv, planCode, websiteId, resellerDealId, authLoading, isAuthenticated]);

  const handlePrepare = async () => {
    // Defense in depth: signed-out or disabled visitors never create server orders.
    if (disabled || authLoading || !isAuthenticated) return;
    if (hostEnv === 'unsupported') return;
    const generation = generationRef.current;
    const isCurrent = () => generationRef.current === generation;
    setError('');
    setTermsAccepted(false);
    setPaymentFailure(null);
    setStatus('preparing');
    try {
      const next = await prepareRazorpayCheckout({
        planCode,
        itemName,
        billingCycle,
        purpose,
        websiteId,
        resellerDealId,
        prefill,
        customization,
        onDismiss: () => {
          if (isCurrent()) setStatus('dismissed');
        },
        onSignatureSubmitted: () => {
          if (isCurrent()) {
            setPaymentFailure(null);
            setStatus('verifying');
          }
        },
        onPaymentFailed: (diagnostic) => {
          if (isCurrent()) setPaymentFailure(diagnostic);
        },
      });
      if (!isCurrent()) return;
      setPrepared(next);
      setOrder(next.order);
      setStatus('ready');
    } catch (err) {
      if (!isCurrent()) return;
      const errorMsg = err instanceof Error ? err.message : '';
      const isAuthError = /authentication required|invalid or expired|session token|bearer token/i.test(errorMsg);
      if (isAuthError) {
        setError('Session expired or missing. Please sign in again to continue checkout.');
        onAuthRequired?.();
        return;
      }
      setError(errorMessage(err));
      setStatus('failed');
    }
  };

  const handleOpen = async () => {
    if (!prepared) return;
    const generation = generationRef.current;
    const isCurrent = () => generationRef.current === generation;
    setError('');
    setTermsAccepted(false);
    setPaymentFailure(null);
    setStatus('opening');
    try {
      const result = await prepared.open();
      if (!isCurrent()) return;
      setPaymentFailure(null);
      setStatus('verified_pending');
      onVerified?.(result, prepared.order);
    } catch (err) {
      if (!isCurrent()) return;
      const errorMsg = err instanceof Error ? err.message : '';
      const isAuthError = /authentication required|invalid or expired|session token|bearer token/i.test(errorMsg);
      if (isAuthError) {
        setError('Session expired or missing. Please sign in again to continue checkout.');
        onAuthRequired?.();
        return;
      }
      if (err instanceof RazorpayCheckoutDismissedError) {
        setStatus('dismissed');
        return;
      }
      setError(errorMessage(err));
      setStatus('failed');
    }
  };

  if (status === 'checking') {
    return (
      <div role="status" className="rounded-lg border border-[#2B2B3C] bg-[#101018] p-3 text-[11px] text-[#A3A3B5]">
        {isLiveMode
          ? 'Checking Razorpay Live checkout availability...'
          : 'Checking Razorpay Test Mode availability...'}
      </div>
    );
  }

  if (status === 'unavailable') {
    return (
      <div className="rounded-lg border border-[#2B2B3C] bg-[#0D0D13] p-3 text-[11px] leading-relaxed text-[#8E8EA2]">
        <p className="font-semibold text-[#C5C5D6]">
          {isLiveMode ? 'Razorpay Live checkout is locked or unavailable' : 'Razorpay Test Mode is not available here'}
        </p>
        <p className="mt-1">
          {disabledReason ||
            error ||
            (isLiveMode
              ? 'Live checkout remains locked until all Production readiness approvals are verified.'
              : 'This is available only in the authorized Preview environment.')}
        </p>
      </div>
    );
  }

  if (!authLoading && !isAuthenticated) {
    return (
      <section
        aria-label={isLiveMode ? 'Sign in required for Razorpay Live checkout' : 'Sign in required for Razorpay Test Mode checkout'}
        data-testid="razorpay-signin-required"
        className="rounded-lg border border-[#D4AF37]/35 bg-[#15120A]/60 p-3 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-[#D4AF37]">
              {isLiveMode ? 'Sign in required · Razorpay Live Mode' : 'Sign in required · Preview Razorpay Test Mode'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#C5C5D6]">
              {isLiveMode
                ? 'Please sign in with a verified account to review your order and proceed to Razorpay checkout.'
                : 'Please sign in with a verified customer account to review your order and proceed to Razorpay Test checkout.'}
            </p>
          </div>
          <Lock className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
        </div>
        <button
          type="button"
          onClick={() => openAuthModal('signin')}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#D4AF37] px-3 py-2.5 text-xs font-bold text-[#08080A] hover:opacity-95"
        >
          Sign In to Continue Checkout
        </button>
      </section>
    );
  }

  const breakdown = order?.invoiceBreakdown;
  const busy = status === 'preparing' || status === 'opening' || status === 'verifying';

  return (
    <section
      aria-label={isLiveMode ? 'Razorpay Live Mode checkout' : 'Razorpay Test Mode checkout'}
      className="rounded-lg border border-[#D4AF37]/35 bg-[#15120A]/60 p-3 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-[#D4AF37]">
            {isLiveMode ? 'Production Live · Official Razorpay Checkout' : 'Preview-only · Razorpay Test Mode'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#C5C5D6]">
            {isLiveMode
              ? 'Authoritative INR amount calculated server-side. Entitlement is activated by the verified server webhook.'
              : 'No real money is charged. Entitlement is activated only by the verified server webhook.'}
          </p>
        </div>
        <CreditCard className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
      </div>

      {status === 'ready' && breakdown && order && (
        <dl className="rounded-md border border-[#2B2B3C] bg-[#08080C] p-3 text-[11px]">
          <div className="flex justify-between gap-3 border-b border-[#1E1E2C] py-1">
            <dt className="text-[#8E8EA2]">Item</dt>
            <dd className="text-right text-white">{breakdown.planName || itemName}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-[#1E1E2C] py-1">
            <dt className="text-[#8E8EA2]">Base amount</dt>
            <dd className="font-mono-tabular text-white">{formatInr(Number(breakdown.baseAmountInr || 0))}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-[#1E1E2C] py-1">
            <dt className="text-[#8E8EA2]">
              GST {Number.isFinite(Number(breakdown.gstPercent)) ? `(${Number(breakdown.gstPercent)}%)` : ''}
            </dt>
            <dd className="font-mono-tabular text-white">{formatInr(Number(breakdown.gstAmountInr || 0))}</dd>
          </div>
          <div className="flex justify-between gap-3 pt-1.5 text-sm font-bold text-[#ECC86A]">
            <dt>Final payable</dt>
            <dd className="font-mono-tabular">{formatInr(Number(order.amountInr || 0))}</dd>
          </div>
          <p className="mt-2 text-[9px] text-[#858599]">
            Server order {String(order.order?.id || '')} · Amount shown here comes from the server, not this page.
          </p>
        </dl>
      )}

      {status === 'idle' && (
        <button
          type="button"
          onClick={handlePrepare}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-[#D4AF37]/60 px-3 py-2.5 text-xs font-semibold text-[#ECC86A] hover:bg-[#D4AF37]/10 disabled:opacity-60"
        >
          <CreditCard className="h-3.5 w-3.5" />
          {isLiveMode ? 'Review Razorpay Live order' : 'Review Razorpay Test order'}
        </button>
      )}

      {status === 'ready' && (
        <div className="space-y-2.5">
          {isLiveMode && (
            <label className="flex items-start gap-2 rounded-md border border-[#2B2B3C] bg-[#0B0B11] p-2.5 text-[11px] leading-relaxed text-[#C5C5D6] cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                data-testid="razorpay-live-terms-checkbox"
                className="mt-0.5 h-3.5 w-3.5 accent-[#D4AF37]"
              />
              <span>
                I confirm the server-calculated payable amount (including applicable GST), accept the
                Refund &amp; Cancellation Policy, and acknowledge there is no automatic renewal.
              </span>
            </label>
          )}
          <button
            type="button"
            onClick={handleOpen}
            disabled={busy || (isLiveMode && !termsAccepted)}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#D4AF37] px-3 py-2.5 text-xs font-bold text-[#08080A] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CreditCard className="h-3.5 w-3.5" />
            {isLiveMode ? 'Continue to Razorpay checkout' : 'Continue to Razorpay Test checkout'}
          </button>
        </div>
      )}

      {busy && (
        <div role="status" className="flex items-center gap-2 text-[11px] text-[#C5C5D6]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {status === 'verifying'
            ? 'Verifying the payment signature on the server...'
            : status === 'opening'
              ? 'Opening the official Razorpay checkout...'
              : isLiveMode
                ? 'Creating the server-authoritative Live order...'
                : 'Creating the server-authoritative test order...'}
        </div>
      )}

      {status === 'verified_pending' && (
        <div role="status" className="flex gap-2 rounded-md border border-amber-500/35 bg-amber-950/15 p-3 text-[11px] leading-relaxed text-[#D8C7A5]">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Payment signature verified. Entitlement is still pending — this browser callback does not
            mark the order PAID. A verified server webhook completes activation. Do not pay again.
          </span>
        </div>
      )}

      {status === 'dismissed' && (
        <div role="status" className="rounded-md border border-[#2B2B3C] bg-[#101018] p-3 text-[11px] text-[#A3A3B5]">
          Razorpay checkout was closed. No payment was confirmed and entitlement remains unchanged.
        </div>
      )}

      {status === 'opening' && paymentFailure && (
        <div role="alert" className="flex gap-2 rounded-md border border-red-500/35 bg-red-950/15 p-3 text-[11px] leading-relaxed text-red-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{formatRazorpayPaymentFailedMessage(paymentFailure)}</span>
        </div>
      )}

      {status === 'failed' && (
        <div role="alert" className="flex gap-2 rounded-md border border-red-500/35 bg-red-950/15 p-3 text-[11px] leading-relaxed text-red-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error || 'Razorpay Test checkout failed. No entitlement was activated.'}</span>
        </div>
      )}

      {status !== 'verified_pending' && (
        <button
          type="button"
          onClick={() => {
            if (busy) return;
            setPrepared(null);
            setOrder(null);
            setError('');
            setPaymentFailure(null);
            setStatus(availability ? 'idle' : 'unavailable');
          }}
          disabled={busy}
          className="text-[10px] text-[#8E8EA2] underline underline-offset-2 hover:text-white disabled:opacity-50"
        >
          {isLiveMode ? 'Reset checkout' : 'Reset test checkout'}
        </button>
      )}
    </section>
  );
};

export default RazorpayTestCheckout;
