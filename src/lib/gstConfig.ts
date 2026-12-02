// ============================================================================
// GST REGISTRATION STATUS / DOCUMENT SAFETY
// Preview-only local configuration. No status, GSTIN, rate or approval is
// inferred from a formatted identifier or from a payment setting.
// ============================================================================

export type GstRegistrationStatus = 'NOT_REGISTERED' | 'REGISTERED';

export const GST_REGISTRATION_STATUSES: readonly GstRegistrationStatus[] = [
  'NOT_REGISTERED',
  'REGISTERED',
] as const;

export const GST_NOT_CHARGED_NOTE = 'GST has not been charged.';
export const GST_NO_INPUT_TAX_CREDIT_NOTE =
  'This document is not a GST tax invoice and cannot be used to claim input tax credit.';
export const GST_CONFIGURATION_NOTE =
  'GST status is explicit configuration. A GSTIN-shaped value never enables tax collection.';

export interface GstSnapshot {
  registrationStatus: GstRegistrationStatus;
  taxRegistrationId: string;
  gstPercent: number;
  gstAmountInr: number;
  gstCharged: boolean;
  documentType: 'tax_invoice' | 'commercial_invoice';
  taxNote: string;
  noInputTaxCredit: boolean;
  capturedAt?: string;
}

export function parseGstRegistrationStatus(value: unknown): GstRegistrationStatus | null {
  const normalized = String(value ?? '').trim().toUpperCase();
  return GST_REGISTRATION_STATUSES.find((status) => status === normalized) || null;
}

/** Clamps any configured rate. Unregistered status always resolves to zero. */
export function resolveEffectiveGstPercent(
  registrationStatus: unknown,
  configuredPercent: unknown
): number {
  const status = parseGstRegistrationStatus(registrationStatus);
  if (status !== 'REGISTERED') return 0;
  const raw = Number(configuredPercent);
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(28, Math.round(raw)));
}

/**
 * Document treatment is based on the status snapshot captured at purchase time.
 * Missing, malformed or unregistered snapshots are always treated as commercial
 * documents with no GST claim.
 */
export function describeGstTreatment(input: {
  registrationStatus?: unknown;
  taxRegistrationId?: unknown;
  gstAmountInr?: unknown;
  verifiedPaidAndReceipt?: boolean;
}): GstSnapshot {
  const status = parseGstRegistrationStatus(input.registrationStatus) || 'NOT_REGISTERED';
  const taxRegistrationId = String(input.taxRegistrationId ?? '').trim();
  const amountRaw = Number(input.gstAmountInr);
  const gstAmountInr = Number.isFinite(amountRaw) && amountRaw > 0 ? Math.round(amountRaw) : 0;
  const gstCharged = status === 'REGISTERED' && gstAmountInr > 0;
  const taxInvoice =
    status === 'REGISTERED' &&
    taxRegistrationId.length > 0 &&
    gstCharged &&
    input.verifiedPaidAndReceipt === true;

  return {
    registrationStatus: status,
    taxRegistrationId: taxInvoice ? taxRegistrationId : '',
    gstPercent: 0,
    gstAmountInr: gstCharged ? gstAmountInr : 0,
    gstCharged,
    documentType: taxInvoice ? 'tax_invoice' : 'commercial_invoice',
    taxNote: gstCharged ? 'GST charged at the configured rate.' : GST_NOT_CHARGED_NOTE,
    noInputTaxCredit: !taxInvoice,
  };
}

/** Safely parses a stored tax snapshot; malformed data fails closed. */
export function parseGstSnapshot(raw: unknown): GstSnapshot | null {
  if (!raw) return null;
  let parsed: Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  } else if (typeof raw === 'object' && !Array.isArray(raw)) {
    parsed = raw as Record<string, unknown>;
  } else {
    return null;
  }

  const described = describeGstTreatment({
    registrationStatus: parsed.registrationStatus,
    taxRegistrationId: parsed.taxRegistrationId,
    gstAmountInr: parsed.gstAmountInr,
    verifiedPaidAndReceipt: parsed.documentType === 'tax_invoice',
  });
  const rateRaw = Number(parsed.gstPercent);
  return {
    ...described,
    gstPercent:
      described.gstCharged && Number.isFinite(rateRaw)
        ? Math.max(0, Math.min(28, Math.round(rateRaw)))
        : 0,
    capturedAt: parsed.capturedAt ? String(parsed.capturedAt) : undefined,
  };
}
