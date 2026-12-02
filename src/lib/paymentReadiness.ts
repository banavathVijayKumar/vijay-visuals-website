// ============================================================================
// VIJAY VISUALS — CLIENT PAYMENT READINESS FETCHER
// Fetches authoritative readiness from GET /api/payments/readiness (server-side).
// Never hardcodes testReady=true — the server is the single source of truth.
// Test Mode readiness does NOT require refund policy approval (sandbox-only).
// Live Mode readiness requires full approval (refund policy + test-mode verification + live authorization).
// ============================================================================

export interface PaymentReadinessStatus {
  refundPolicyApproved: boolean;
  testReady: boolean;
  liveReady: boolean;
  merchantApprovalVerified: boolean;
  livePaymentAuthorizationVerified: boolean;
  readyForLivePayments: boolean;
  message: string;
}

const DEFAULT_READINESS: PaymentReadinessStatus = {
  refundPolicyApproved: false,
  testReady: false,
  liveReady: false,
  merchantApprovalVerified: false,
  livePaymentAuthorizationVerified: false,
  readyForLivePayments: false,
  message: 'Loading payment readiness...',
};

let cachedReadiness: PaymentReadinessStatus | null = null;
let readinessPromise: Promise<PaymentReadinessStatus> | null = null;

export async function fetchPaymentReadiness(): Promise<PaymentReadinessStatus> {
  if (cachedReadiness) return cachedReadiness;
  if (readinessPromise) return readinessPromise;

  readinessPromise = (async () => {
    try {
      const { apiFetch } = await import('./api');
      const data = await apiFetch<PaymentReadinessStatus>('/api/payments/readiness', {
        method: 'GET',
      });
      cachedReadiness = {
        refundPolicyApproved: Boolean(data.refundPolicyApproved),
        testReady: Boolean(data.testReady),
        liveReady: Boolean(data.liveReady),
        merchantApprovalVerified: Boolean(data.merchantApprovalVerified),
        livePaymentAuthorizationVerified: Boolean(data.livePaymentAuthorizationVerified),
        readyForLivePayments: Boolean(data.readyForLivePayments),
        message: String(data.message || ''),
      };
      return cachedReadiness;
    } catch {
      cachedReadiness = DEFAULT_READINESS;
      return DEFAULT_READINESS;
    }
  })();

  return readinessPromise;
}

export { DEFAULT_READINESS };
