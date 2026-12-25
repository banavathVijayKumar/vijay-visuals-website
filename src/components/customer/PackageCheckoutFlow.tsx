import React, { useCallback, useState } from 'react';
import { RazorpayTestCheckout } from '../RazorpayTestCheckout';
import { CongratulationsScreen } from './CongratulationsScreen';
import type { RazorpayVerifyResult, RazorpayServerOrder } from '../../lib/razorpayPreviewClient';
import { isProductionCheckoutHost } from '../../lib/razorpayPreviewClient';

interface PackageCheckoutFlowProps {
  lang?: string;
  packageCode: string;
  packageName: string;
  packagePrice: string;
  email: string;
  phone: string;
  fullName: string;
  templateCount?: number;
  onPurchaseComplete: (packageCode: string) => void;
  onClose?: () => void;
}

export function PackageCheckoutFlow({
  lang = 'en',
  packageCode,
  packageName,
  packagePrice,
  email,
  phone,
  fullName,
  templateCount,
  onPurchaseComplete,
  onClose,
}: PackageCheckoutFlowProps) {
  const [showCongrats, setShowCongrats] = useState(false);
  const [verifiedCallback, setVerifiedCallback] = useState<{ orderId: string; paymentId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const isLiveMode = isProductionCheckoutHost();

  const handlePurchaseVerified = useCallback(
    async (result: RazorpayVerifyResult, order: RazorpayServerOrder) => {
      setBusy(true);
      try {
        setVerifiedCallback({
          orderId: result?.razorpayOrderId || String(order?.order?.id || ''),
          paymentId: result?.razorpayPaymentId || '',
        });
      } finally {
        setBusy(false);
      }
    },
    []
  );

  if (showCongrats) {
    return (
      <CongratulationsScreen
        lang={lang}
        packageName={packageName}
        packagePrice={packagePrice}
        packageCode={packageCode}
        email={email}
        phone={phone}
        templateCount={templateCount}
        onGoToDashboard={() => {
          setShowCongrats(false);
          onClose?.();
        }}
        onCreateWebsite={() => {
          setShowCongrats(false);
          onClose?.();
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-md overflow-y-auto bg-[#0E0E16] border border-[#2B2B3C] rounded-2xl p-6 shadow-2xl relative"
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#1E1E2C] mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B2B3C] bg-[#101018] text-[#D4AF37]">
              <CreditCardIcon />
            </div>
            <div>
              <h3 className="font-luxury font-bold text-white text-lg">Purchase Package</h3>
              <p className="text-[11px] text-[#868698]">
                {isLiveMode ? 'Secure Razorpay Live Checkout' : 'Secure Razorpay Test Checkout'}
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center text-[#848496] hover:text-white"
              aria-label="Close"
            >
              <XIcon />
            </button>
          )}
        </div>

        <div className="space-y-5">
          <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4">
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <span className="text-xs text-[#8E8EA2]">Package</span>
              <span className="text-lg font-bold text-white">{packageName}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <span className="text-xs text-[#8E8EA2]">Price</span>
              <span className="text-2xl font-bold text-[#D4AF37]">{packagePrice}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-[#8E8EA2]">Payment Mode</span>
              <span className="text-sm text-[#A3A3B5]">
                {isLiveMode ? 'Razorpay Live Mode' : 'Razorpay Test Mode'}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="h-5 w-5 rounded-full border border-[#2B2B3C] bg-[#101018] text-[#DFBA5A] flex items-center justify-center text-[10px]">
                1
              </div>
              <div className="h-5 w-5 rounded-full border border-[#2B2B3C] bg-[#101018] text-[#868698] flex items-center justify-center text-[10px]">
                2
              </div>
              <div className="h-5 w-5 rounded-full border border-[#2B2B3C] bg-[#101018] text-[#868698] flex items-center justify-center text-[10px]">
                3
              </div>
            </div>
            <p className="text-xs text-[#A3A3B5] mb-4">
              {isLiveMode
                ? 'Complete your payment securely in the official Razorpay Checkout window. Entitlement activates after verified webhook settlement.'
                : 'Enter your payment details in the Razorpay Test window. No real money is charged.'}
            </p>
            <RazorpayTestCheckout
              planCode={packageCode}
              itemName={`${packageName} — Website Package`}
              purpose="platform_subscription"
              prefill={{ name: fullName, email, contact: phone }}
              onVerified={handlePurchaseVerified}
            />
          </div>

          {verifiedCallback && (
            <div
              role="status"
              className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4 text-xs text-[#D8C7A5] space-y-2"
            >
              <p className="font-semibold text-amber-300">
                Payment Signature Verified — Awaiting Webhook Settlement
              </p>
              <p>
                Order {verifiedCallback.orderId} is verified. Entitlement and invoice activation complete
                automatically once Razorpay&apos;s signed server webhook settles. Do not pay again.
              </p>
              <button
                type="button"
                onClick={() => {
                  onPurchaseComplete(packageCode);
                  onClose?.();
                }}
                className="inline-flex items-center justify-center rounded-md border border-[#D4AF37]/60 px-3 py-1.5 text-[11px] font-semibold text-[#ECC86A] hover:bg-[#D4AF37]/10"
              >
                Close &amp; Check Dashboard
              </button>
            </div>
          )}

          {busy && (
            <div className="flex items-center gap-2 text-xs text-[#DFBA5A]">
              <div className="h-3 w-3 rounded-full border-2 border-[#DFBA5A] border-t-transparent rounded-full animate-spin" />
              <span>Checking payment status…</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CreditCardIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
      <line x1="1" y1="10" x2="7" y2="10" />
      <line x1="1" y1="14" x2="7" y2="14" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
