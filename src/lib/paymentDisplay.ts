// ============================================================================
// Payment display helpers — keeps payment evidence separate from plan entitlement.
// A "verified payment" label requires BOTH an authoritative verification flag
// and a settled/paid status from the server.
// ============================================================================

export interface PaymentDisplayState {
  amountInr: number | null | undefined;
  paymentStatus: string | null | undefined;
  signatureVerified: boolean | null | undefined;
}

const VERIFIED_PAYMENT_STATUSES = new Set(['paid', 'success', 'succeeded', 'captured']);

export function isVerifiedPayment(state: PaymentDisplayState): boolean {
  const status = String(state.paymentStatus || '').trim().toLowerCase();
  return Boolean(state.signatureVerified) && VERIFIED_PAYMENT_STATUSES.has(status);
}

/** Gateway references are sensitive; customer-facing surfaces show only the suffix. */
export function maskPaymentReference(raw: unknown): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.length <= 4) return '••••';
  return `••••••${clean.slice(-4)}`;
}

export function formatVerifiedPaymentLabel(state: PaymentDisplayState): string {
  if (!state.amountInr || !isVerifiedPayment(state)) {
    return 'No verified payment recorded';
  }
  const amount = Number(state.amountInr);
  if (!Number.isFinite(amount) || amount <= 0) {
    return 'No verified payment recorded';
  }
  return `₹${amount.toLocaleString('en-IN')} verified payment`;
}

/** Visible, non-silent fallback for malformed or incomplete money data. */
export const PAYMENT_AMOUNT_UNAVAILABLE_LABEL = 'Amount unavailable — data error';

export function toFiniteAmountInr(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const amount = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(amount) ? amount : null;
}

/**
 * Formats recorded money for display without ever coercing missing data to ₹0.
 * A malformed value remains visibly marked as a data error.
 */
export function formatRecordedAmountInr(raw: unknown): string {
  const amount = toFiniteAmountInr(raw);
  if (amount === null) return PAYMENT_AMOUNT_UNAVAILABLE_LABEL;
  return `₹${amount.toLocaleString('en-IN')}`;
}
