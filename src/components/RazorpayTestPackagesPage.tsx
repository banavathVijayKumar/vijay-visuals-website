// ============================================================================
// VIJAY VISUALS — PREVIEW-ONLY RAZORPAY TEST PACKAGE CHECKOUT PAGE
// - Route: /razorpay-test-checkout (Preview hosts only; authenticated only).
// - Lists the 10 server-defined TEST ONLY packages (₹1–₹10). Display prices
//   come from the shared registry; the payable amount ALWAYS comes from the
//   server-created Razorpay order — never from this page.
// - Clicking a package button creates the server order via
//   POST /api/razorpay/create-order with {"planCode": <code>, "purpose":
//   "addon"} and opens official Razorpay Checkout.js with the publishable
//   Test Key ID returned by the server. No secret is ever handled here.
// - Success is shown ONLY after the server verifies the payment signature
//   (POST /api/razorpay/verify). Test packages grant no entitlement.
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, CreditCard, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../lib/api';
import { formatInr } from '../lib/customerPricing';
import { RAZORPAY_TEST_PACKAGES, type RazorpayTestPackage } from '../../functions/api/_planTiers';
import {
  extractRazorpayPaymentFailedDiagnostic,
  fetchRazorpayPreviewConfig,
  formatRazorpayPaymentFailedMessage,
  isPreviewLikeHost,
  isUsableRazorpayServerOrder,
  loadRazorpayCheckoutScript,
  RazorpayCheckoutDismissedError,
  RazorpayPaymentFailedError,
  verifyRazorpayTestPayment,
  type RazorpayCheckoutConstructor,
  type RazorpayServerOrder,
  type RazorpayVerifyResult,
} from '../lib/razorpayPreviewClient';

type PageStatus =
  | 'checking'
  | 'unavailable'
  | 'idle'
  | 'creating'
  | 'opening'
  | 'verifying'
  | 'verified'
  | 'failed'
  | 'dismissed';

type RazorpayWindow = Window & { Razorpay?: RazorpayCheckoutConstructor };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Razorpay Test checkout could not continue.';
}

export const RazorpayTestPackagesPage: React.FC = () => {
  const { supabaseUser, profile, isPlatformOwner, loading: authLoading, openAuthModal } = useAuth();
  const isAuthenticated = Boolean(supabaseUser && profile);
  const roleStr = String(profile?.role || '').toLowerCase();
  const isAuthorizedOperator = Boolean(
    isPlatformOwner ||
      roleStr === 'platform_owner' ||
      roleStr === 'super_admin' ||
      roleStr === 'admin'
  );
  const onPreviewHost = isPreviewLikeHost();

  const [status, setStatus] = useState<PageStatus>('checking');
  const [configError, setConfigError] = useState('');
  const [error, setError] = useState('');
  const [serverOrder, setServerOrder] = useState<RazorpayServerOrder | null>(null);
  const [activePackage, setActivePackage] = useState<RazorpayTestPackage | null>(null);
  const [verifiedResult, setVerifiedResult] = useState<RazorpayVerifyResult | null>(null);
  const generationRef = useRef(0);

  useEffect(() => {
    let active = true;
    if (!onPreviewHost) {
      setStatus('unavailable');
      setConfigError('This TEST ONLY checkout page is available only in the authorized Preview environment.');
      return () => {
        active = false;
      };
    }
    if (authLoading || !isAuthenticated) {
      setStatus(authLoading ? 'checking' : 'idle');
      return () => {
        active = false;
      };
    }
    setStatus('checking');
    fetchRazorpayPreviewConfig()
      .then(() => {
        if (!active) return;
        setConfigError('');
        setStatus('idle');
      })
      .catch((err) => {
        if (!active) return;
        setConfigError(errorMessage(err));
        setStatus('unavailable');
      });
    return () => {
      active = false;
    };
  }, [onPreviewHost, authLoading, isAuthenticated]);

  const busy = status === 'creating' || status === 'opening' || status === 'verifying';
  const canPurchase =
    onPreviewHost &&
    isAuthenticated &&
    isAuthorizedOperator &&
    !authLoading &&
    status !== 'unavailable' &&
    status !== 'checking';

  const startCheckout = async (pkg: RazorpayTestPackage) => {
    // Defense in depth: signed-out or non-Preview visitors never create orders.
    if (busy || !onPreviewHost || authLoading || !isAuthenticated || !isAuthorizedOperator) return;
    const generation = ++generationRef.current;
    const isCurrent = () => generationRef.current === generation;

    setError('');
    setVerifiedResult(null);
    setServerOrder(null);
    setActivePackage(pkg);
    setStatus('creating');

    try {
      // Server creates the order: the browser sends ONLY the plan code and
      // purpose. No amount, price, GST or currency is ever sent from here.
      const order = await apiFetch<RazorpayServerOrder>('/api/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planCode: pkg.code, purpose: 'addon' }),
      });
      if (!isCurrent()) return;
      if (!isUsableRazorpayServerOrder(order)) {
        throw new Error('The server returned an invalid Razorpay Test order. No payment was opened.');
      }
      setServerOrder(order);

      await loadRazorpayCheckoutScript();
      if (!isCurrent()) return;
      const Checkout = (window as RazorpayWindow).Razorpay;
      if (!Checkout) {
        throw new Error('Official Razorpay Checkout.js did not become available.');
      }

      setStatus('opening');
      const verified = await new Promise<RazorpayVerifyResult>((resolve, reject) => {
        let settled = false;
        let lastPaymentFailure: ReturnType<typeof extractRazorpayPaymentFailedDiagnostic> | null = null;
        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          reject(err);
        };
        try {
          const instance = new Checkout({
            key: String(order.checkoutKeyId),
            amount: Number(order.order?.amount),
            currency: String(order.order?.currency || 'INR'),
            name: pkg.name,
            description: `${order.invoiceBreakdown?.billingCycle || 'one_time'} · ${order.invoiceBreakdown?.planCode || pkg.code}`,
            order_id: String(order.order?.id),
            prefill: {
              name: profile?.name || undefined,
              email: profile?.email || undefined,
            },
            notes: {
              gateway: 'razorpay_test_preview',
              plan_code: pkg.code,
              plan_name: pkg.name,
              purpose: 'addon',
              test_only: 'true',
            },
            theme: { color: '#D4AF37' },
            modal: {
              ondismiss: () => {
                if (settled) return;
                settled = true;
                if (lastPaymentFailure) {
                  reject(new RazorpayPaymentFailedError(lastPaymentFailure));
                  return;
                }
                reject(new RazorpayCheckoutDismissedError());
              },
            },
            handler: async (callback) => {
              if (settled) return;
              if (isCurrent()) setStatus('verifying');
              if (callback.razorpay_order_id && callback.razorpay_order_id !== order.order?.id) {
                fail(new Error('Razorpay callback order does not match the server order.'));
                return;
              }
              try {
                const result = await verifyRazorpayTestPayment(callback);
                settled = true;
                resolve(result);
              } catch (verifyError) {
                fail(verifyError instanceof Error ? verifyError : new Error('Signature verification failed.'));
              }
            },
          });
          instance.on?.('payment.failed', (payload: unknown) => {
            if (settled) return;
            lastPaymentFailure = extractRazorpayPaymentFailedDiagnostic(payload);
          });
          instance.open();
        } catch (openError) {
          fail(openError instanceof Error ? openError : new Error('Unable to open Razorpay Test checkout.'));
        }
      });

      if (!isCurrent()) return;
      setVerifiedResult(verified);
      setStatus('verified');
    } catch (err) {
      if (!isCurrent()) return;
      if (err instanceof RazorpayCheckoutDismissedError) {
        setStatus('dismissed');
        return;
      }
      if (err instanceof RazorpayPaymentFailedError) {
        setError(formatRazorpayPaymentFailedMessage(err.diagnostic));
        setStatus('failed');
        return;
      }
      setError(errorMessage(err));
      setStatus('failed');
    }
  };

  const breakdown = serverOrder?.invoiceBreakdown;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10" aria-label="Razorpay TEST ONLY checkout">
      <div className="rounded-xl border border-[#D4AF37]/35 bg-[#15120A]/60 p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-[#D4AF37]">
              TEST ONLY · Preview · Razorpay Test Mode
            </p>
            <h1 className="mt-1 text-xl font-bold text-white">Razorpay Test Packages</h1>
            <p className="mt-1 text-xs leading-relaxed text-[#C5C5D6]">
              Payment-flow validation only. No real money is charged in Test Mode, and these test
              packages grant no website entitlement. The payable amount always comes from the
              server-created order, never from this page.
            </p>
          </div>
          <CreditCard className="h-6 w-6 shrink-0 text-[#D4AF37]" aria-hidden="true" />
        </div>

        <ul className="space-y-2" aria-label="TEST ONLY packages">
          {RAZORPAY_TEST_PACKAGES.map((pkg) => {
            const isTenRupee = pkg.code === 'razorpay-test-10';
            return (
              <li
                key={pkg.code}
                data-testid={`razorpay-test-package-${pkg.code}`}
                className="flex items-center justify-between gap-3 rounded-md border border-[#2B2B3C] bg-[#08080C] px-3 py-2.5"
              >
                <div>
                  <p className="text-xs font-semibold text-white">{pkg.name}</p>
                  <p className="text-[10px] text-[#8E8EA2]">
                    {pkg.code} · Display ₹{pkg.priceInr} · Final payable is set by the server order (incl. GST if any)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startCheckout(pkg)}
                  disabled={!canPurchase || busy}
                  data-testid={isTenRupee ? 'razorpay-test-10-button' : undefined}
                  className={
                    isTenRupee
                      ? 'shrink-0 rounded-md bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#08080A] hover:opacity-95 disabled:opacity-50'
                      : 'shrink-0 rounded-md border border-[#D4AF37]/60 px-3 py-2 text-xs font-semibold text-[#ECC86A] hover:bg-[#D4AF37]/10 disabled:opacity-50'
                  }
                >
                  {isTenRupee ? '₹10 TEST PACKAGE' : `Pay ₹${pkg.priceInr} TEST`}
                </button>
              </li>
            );
          })}
        </ul>

        {status === 'checking' && (
          <div role="status" className="flex items-center gap-2 text-[11px] text-[#C5C5D6]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Checking Razorpay Test Mode availability...
          </div>
        )}

        {status === 'unavailable' && (
          <div role="alert" className="rounded-md border border-[#2B2B3C] bg-[#0D0D13] p-3 text-[11px] leading-relaxed text-[#8E8EA2]">
            <p className="font-semibold text-[#C5C5D6]">Razorpay Test Mode is not available here</p>
            <p className="mt-1">{configError || 'This is available only in the authorized Preview environment.'}</p>
          </div>
        )}

        {onPreviewHost && !authLoading && !isAuthenticated && status !== 'unavailable' && (
          <section
            aria-label="Sign in required for Razorpay Test Mode checkout"
            data-testid="razorpay-test-signin-required"
            className="rounded-lg border border-[#D4AF37]/35 bg-[#15120A]/60 p-3 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-[#D4AF37]">
                  Sign in required · Preview Razorpay Test Mode
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#C5C5D6]">
                  Please sign in with a verified customer account before using a TEST ONLY package.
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
        )}

        {onPreviewHost && !authLoading && isAuthenticated && !isAuthorizedOperator && status !== 'unavailable' && (
          <div role="alert" className="rounded-md border border-amber-400/35 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100">
            <p className="font-semibold text-amber-200">Owner / Admin Access Required</p>
            <p className="mt-1">
              Test-only ₹1–₹10 checkout tools are restricted to authorized Platform Owner or Admin accounts.
            </p>
          </div>
        )}

        {serverOrder && breakdown && (
          <dl className="rounded-md border border-[#2B2B3C] bg-[#08080C] p-3 text-[11px]">
            <div className="flex justify-between gap-3 border-b border-[#1E1E2C] py-1">
              <dt className="text-[#8E8EA2]">Item</dt>
              <dd className="text-right text-white">{breakdown.planName || activePackage?.name}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#1E1E2C] py-1">
              <dt className="text-[#8E8EA2]">Base amount (server)</dt>
              <dd className="font-mono-tabular text-white">{formatInr(Number(breakdown.baseAmountInr || 0))}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#1E1E2C] py-1">
              <dt className="text-[#8E8EA2]">
                GST {Number.isFinite(Number(breakdown.gstPercent)) ? `(${Number(breakdown.gstPercent)}%)` : ''}
              </dt>
              <dd className="font-mono-tabular text-white">{formatInr(Number(breakdown.gstAmountInr || 0))}</dd>
            </div>
            <div className="flex justify-between gap-3 pt-1.5 text-sm font-bold text-[#ECC86A]">
              <dt>Final payable (server order)</dt>
              <dd className="font-mono-tabular">{formatInr(Number(serverOrder.amountInr || 0))}</dd>
            </div>
            <p className="mt-2 text-[9px] text-[#858599]">
              Server order {String(serverOrder.order?.id || '')} · Amount shown here comes from the server, not this page.
            </p>
          </dl>
        )}

        {busy && (
          <div role="status" className="flex items-center gap-2 text-[11px] text-[#C5C5D6]">
            <Loader2 className="h-4 w-4 animate-spin" />
            {status === 'creating'
              ? 'Creating the server-authoritative test order...'
              : status === 'verifying'
                ? 'Verifying the payment signature on the server...'
                : 'Opening the official Razorpay checkout...'}
          </div>
        )}

        {status === 'verified' && verifiedResult && (
          <div role="status" className="flex gap-2 rounded-md border border-emerald-500/35 bg-emerald-950/15 p-3 text-[11px] leading-relaxed text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Payment signature verified on the server. Razorpay payment {verifiedResult.razorpayPaymentId} for
              order {verifiedResult.razorpayOrderId}. This TEST ONLY package grants no entitlement. Do not pay again.
            </span>
          </div>
        )}

        {status === 'dismissed' && (
          <div role="status" className="rounded-md border border-[#2B2B3C] bg-[#101018] p-3 text-[11px] text-[#A3A3B5]">
            Razorpay checkout was closed. No payment was confirmed and entitlement remains unchanged.
            You can retry — retrying always creates a new server order.
          </div>
        )}

        {status === 'failed' && (
          <div role="alert" className="flex gap-2 rounded-md border border-red-500/35 bg-red-950/15 p-3 text-[11px] leading-relaxed text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {error || 'Razorpay Test checkout failed. No entitlement was activated.'} You can retry — retrying
              always creates a new server order; never pay the same order twice.
            </span>
          </div>
        )}
      </div>
    </main>
  );
};

export default RazorpayTestPackagesPage;
