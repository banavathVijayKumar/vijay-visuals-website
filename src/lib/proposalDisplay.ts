// ============================================================================
// Legacy proposal/quotation display normalization.
// /api/proposals returns snake_case D1 rows; the legacy quotation workspace
// consumes camelCase fields. Normalize at the boundary so malformed or absent
// values render as visible data errors instead of throwing on undefined.
// ============================================================================

import { formatRecordedAmountInr, toFiniteAmountInr } from './paymentDisplay';

export interface LegacyProposalItem {
  name: string;
  lineTotalInr: number | null | undefined;
  cycleLabel: string;
}

export interface LegacyProposalRecord {
  id: number;
  proposalNumber: string;
  customerName: string;
  customerEmail: string;
  businessName: string;
  billingPeriod: string;
  itemsJson: string;
  oneTimeSubtotalInr: number | null | undefined;
  recurringSubtotalInr: number | null | undefined;
  gstInr: number | null | undefined;
  grandTotalInr: number | null | undefined;
  status: string;
  lockedAt: string | null;
  acceptedAt: string | null;
  createdAt: string;
}

/** First non-empty value wins; an absent field stays absent for visible fallback. */
function firstDefined(...values: unknown[]): unknown {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return null;
}

function safeText(value: unknown, fallback: string): string {
  const text = String(value ?? '').trim();
  return text || fallback;
}

export function normalizeProposalForLegacyView(raw: unknown): LegacyProposalRecord {
  const row = (raw || {}) as Record<string, any>;
  const itemsSource = firstDefined(
    row.itemsJson,
    row.items_json,
    row.feature_breakdown_json,
    row.included_items_json,
    '[]'
  );
  return {
    id: Number(firstDefined(row.id, 0)) || 0,
    proposalNumber: safeText(
      firstDefined(row.proposalNumber, row.proposal_number),
      'Proposal number unavailable — data error'
    ),
    customerName: safeText(
      firstDefined(row.customerName, row.customer_name),
      'Customer unavailable — data error'
    ),
    customerEmail: safeText(
      firstDefined(row.customerEmail, row.customer_email),
      'Email unavailable — data error'
    ),
    businessName: safeText(
      firstDefined(row.businessName, row.business_name),
      'Business unavailable — data error'
    ),
    billingPeriod: safeText(
      firstDefined(row.billingPeriod, row.billing_period, row.package_tier),
      'Billing period unavailable — data error'
    ),
    itemsJson: typeof itemsSource === 'string' ? itemsSource : JSON.stringify(itemsSource),
    oneTimeSubtotalInr: toFiniteAmountInr(
      firstDefined(row.oneTimeSubtotalInr, row.one_time_subtotal_inr, row.development_fee_inr, row.subtotal_inr)
    ),
    recurringSubtotalInr: toFiniteAmountInr(
      firstDefined(row.recurringSubtotalInr, row.recurring_subtotal_inr, row.maintenance_monthly_inr)
    ),
    gstInr: toFiniteAmountInr(firstDefined(row.gstInr, row.gst_inr)),
    grandTotalInr: toFiniteAmountInr(firstDefined(row.grandTotalInr, row.grand_total_inr)),
    status: safeText(row.status, 'unknown'),
    lockedAt: (firstDefined(row.lockedAt, row.locked_at, row.approved_at) as string | null) || null,
    acceptedAt:
      (firstDefined(row.acceptedAt, row.accepted_at, row.customer_confirmed_at) as string | null) || null,
    createdAt: safeText(firstDefined(row.createdAt, row.created_at), 'Date unavailable — data error'),
  };
}

/** Parses both legacy cart items and current feature-breakdown rows safely. */
export function parseLegacyProposalItems(raw: unknown): LegacyProposalItem[] {
  let parsed: unknown;
  try {
    parsed = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw;
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.map((entry) => {
    const item = (entry || {}) as Record<string, any>;
    return {
      name: safeText(
        firstDefined(item.name, item.featureName, item.title),
        'Line item unavailable — data error'
      ),
      lineTotalInr: toFiniteAmountInr(
        firstDefined(item.lineTotalInr, item.individualValueInr, item.price, item.amountInr)
      ),
      cycleLabel: safeText(
        firstDefined(item.cycleLabel, item.packageStatus, item.billingCycle),
        'details unavailable'
      ),
    };
  });
}

export { formatRecordedAmountInr };
