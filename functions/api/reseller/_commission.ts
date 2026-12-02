// ============================================================================
// VIJAY VISUALS — RESELLER COMMISSION LEDGER & PRICING AUTHORITY (SERVER-ONLY)
// - Server validates all wholesale + markup + GST calculations.
// - Prevents duplicate commissions via unique idempotency keys & SQL constraints.
// - Never counts pending, failed, cancelled, or refunded orders as completed.
// - Never counts the same transaction as both affiliate & reseller margin.
// ============================================================================

import type { D1Database } from '../_shared';
import {
  calculateAuditableCommission,
  calculateCustomerSellingPrice,
  type MarkupType,
  type ResellerServiceType,
  type RevenueGroup,
  type RevenueModel,
} from '../../../src/lib/resellerCatalog';

export interface CommissionRuleRow {
  id: number;
  rule_scope: 'domain_tld' | 'hosting_plan' | 'website_package' | 'service_addon';
  item_code: string;
  display_name: string;
  provider_key: string;
  is_active: number;
  wholesale_initial_inr: number;
  wholesale_renewal_inr: number;
  wholesale_transfer_inr: number;
  markup_type: MarkupType;
  initial_markup_value: number;
  renewal_markup_value: number;
  upgrade_markup_value: number;
  affiliate_commission_pct: number;
  customer_initial_price_inr: number;
  customer_renewal_price_inr: number;
  billing_cycle: 'monthly' | 'yearly' | 'one_time';
  included_features_json: string;
  exclusions_json: string;
  mandatory_third_party_note: string;
  updated_by: string;
  updated_at: string;
}

export interface RecordCommissionInput {
  idempotencyKey: string;
  providerTransactionRef?: string;
  serviceOrderId?: number | null;
  customerId: string;
  customerName?: string;
  revenueGroup: RevenueGroup;
  serviceType: ResellerServiceType;
  planOrDomain: string;
  providerName: string;
  revenueModel: RevenueModel;
  providerWholesaleCostInr: number;
  customerSellingPriceInr: number;
  affiliateCommissionPct?: number;
  paymentProcessingCostInr?: number;
  refundsAdjustmentsInr?: number;
  transactionDate?: string;
  renewalDate?: string | null;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  settlementStatus?: 'pending' | 'settled' | 'voided' | 'refunded';
  environment: 'sandbox' | 'live';
  notes?: string;
}

export function validateCommissionRuleCalculations(input: {
  wholesaleInitialInr: number;
  wholesaleRenewalInr: number;
  markupType: MarkupType;
  initialMarkupValue: number;
  renewalMarkupValue: number;
}): {
  customerInitialPriceInr: number;
  customerRenewalPriceInr: number;
  initialMarginInr: number;
  renewalMarginInr: number;
} {
  const initialCalc = calculateCustomerSellingPrice({
    wholesaleInr: input.wholesaleInitialInr,
    markupType: input.markupType,
    markupValue: input.initialMarkupValue,
  });
  const renewalCalc = calculateCustomerSellingPrice({
    wholesaleInr: input.wholesaleRenewalInr,
    markupType: input.markupType,
    markupValue: input.renewalMarkupValue,
  });

  return {
    customerInitialPriceInr: initialCalc.sellingPriceInr,
    customerRenewalPriceInr: renewalCalc.sellingPriceInr,
    initialMarginInr: initialCalc.markupInr,
    renewalMarginInr: renewalCalc.markupInr,
  };
}

/**
 * Records a commission ledger entry idempotently.
 * Returns { created: false, duplicate: true } if idempotencyKey or
 * (serviceOrderId, serviceType) already exists.
 */
export async function recordOwnerCommissionEntry(
  db: D1Database,
  input: RecordCommissionInput
): Promise<{ created: boolean; duplicate: boolean; netEarningsInr: number }> {
  const calc = calculateAuditableCommission({
    revenueModel: input.revenueModel,
    wholesaleCostInr: input.providerWholesaleCostInr,
    sellingPriceInr: input.customerSellingPriceInr,
    affiliateCommissionPct: input.affiliateCommissionPct,
    paymentProcessingCostInr: input.paymentProcessingCostInr,
    refundsAdjustmentsInr: input.refundsAdjustmentsInr,
  });

  const settlementStatus =
    input.paymentStatus === 'refunded'
      ? 'refunded'
      : input.paymentStatus === 'failed' || input.paymentStatus === 'cancelled'
        ? 'voided'
        : input.settlementStatus || 'pending';

  // Pending, failed, cancelled, and refunded entries must never represent active positive net earnings
  const effectiveNet =
    input.paymentStatus === 'paid'
      ? calc.netEarningsInr
      : input.paymentStatus === 'refunded'
        ? Math.min(0, -Math.abs(calc.refundsAdjustmentsInr || calc.grossMarginInr))
        : 0;

  const res = await db
    .prepare(
      `INSERT OR IGNORE INTO owner_commission_ledger (
        idempotency_key, provider_transaction_ref, service_order_id, customer_id, customer_name,
        revenue_group, service_type, plan_or_domain, provider_name, revenue_model,
        provider_wholesale_cost_inr, customer_selling_price_inr, provider_commission_inr,
        vijay_visuals_markup_inr, gross_margin_inr, payment_processing_cost_inr,
        refunds_adjustments_inr, net_earnings_inr, transaction_date, renewal_date,
        payment_status, settlement_status, environment, notes, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, COALESCE(?, datetime('now')), ?,
        ?, ?, ?, ?, datetime('now'), datetime('now')
      )`
    )
    .bind(
      input.idempotencyKey,
      input.providerTransactionRef || '',
      input.serviceOrderId ?? null,
      input.customerId,
      input.customerName || '',
      input.revenueGroup,
      input.serviceType,
      input.planOrDomain,
      input.providerName,
      calc.revenueModel,
      calc.providerWholesaleCostInr,
      calc.customerSellingPriceInr,
      calc.providerCommissionInr,
      calc.vijayVisualsMarkupInr,
      calc.grossMarginInr,
      calc.paymentProcessingCostInr,
      calc.refundsAdjustmentsInr,
      effectiveNet,
      input.transactionDate ?? null,
      input.renewalDate ?? null,
      input.paymentStatus,
      settlementStatus,
      input.environment,
      input.notes || ''
    )
    .run();

  const changes = Number((res as { meta?: { changes?: number } })?.meta?.changes ?? 0);
  return {
    created: changes > 0,
    duplicate: changes === 0,
    netEarningsInr: effectiveNet,
  };
}

/**
 * Applies a verified refund or void adjustment to an existing commission entry.
 * Preserves historical rows (never deletes accounting records).
 */
export async function voidOrRefundCommissionForOrder(
  db: D1Database,
  serviceOrderId: number,
  reason: 'refunded' | 'cancelled' | 'failed',
  refundAdjustmentInr?: number
): Promise<void> {
  const rows = (
    await db
      .prepare('SELECT id, gross_margin_inr, payment_processing_cost_inr FROM owner_commission_ledger WHERE service_order_id = ?')
      .bind(serviceOrderId)
      .all<{ id: number; gross_margin_inr: number; payment_processing_cost_inr: number }>()
  ).results || [];

  for (const row of rows) {
    const gross = Number(row.gross_margin_inr || 0);
    const refundAmt =
      reason === 'refunded'
        ? Math.max(0, Number(refundAdjustmentInr ?? gross))
        : 0;
    const nextSettlement = reason === 'refunded' ? 'refunded' : 'voided';
    const nextNet = reason === 'refunded' ? 0 : 0;

    await db
      .prepare(
        `UPDATE owner_commission_ledger
         SET payment_status = ?,
             settlement_status = ?,
             refunds_adjustments_inr = ?,
             net_earnings_inr = ?,
             notes = TRIM(COALESCE(notes, '') || ' [' || ? || ' at ' || datetime('now') || ']'),
             updated_at = datetime('now')
         WHERE id = ?`
      )
      .bind(reason, nextSettlement, refundAmt, nextNet, reason, row.id)
      .run();
  }
}

export interface CommissionAggregateReport {
  totalDomainSalesInr: number;
  totalHostingSalesInr: number;
  totalDomainCommissionInr: number;
  totalHostingCommissionInr: number;
  totalDomainRenewalEarningsInr: number;
  totalHostingRenewalEarningsInr: number;
  totalWebsitePackageRevenueInr: number;
  totalProviderCostsInr: number;
  grossMarginInr: number;
  netEarningsInr: number;
  pendingEarningsInr: number;
  settledEarningsInr: number;
  refundedTransactionsCount: number;
  refundedAmountInr: number;
  sandboxTotalSalesInr: number;
  sandboxNetEarningsInr: number;
  domainBreakdown: {
    registrationEarningsInr: number;
    renewalEarningsInr: number;
    transferEarningsInr: number;
  };
  hostingBreakdown: {
    activationEarningsInr: number;
    renewalEarningsInr: number;
    upgradeEarningsInr: number;
    affiliateCommissionInr: number;
  };
  otherBreakdown: {
    websitePackageRevenueInr: number;
    additionalServicesRevenueInr: number;
  };
}

/**
 * Pure aggregator over verified ledger rows.
 * - Counts ONLY `payment_status === 'paid'` toward completed sales/margins.
 * - Pending, failed, cancelled, and refunded rows never inflate earned revenue.
 * - Live (`environment === 'live'`) and Sandbox (`environment === 'sandbox'`) are separated cleanly.
 */
export function aggregateCommissionLedgerRows(
  rows: Array<Record<string, unknown>>,
  options?: { includeSandboxInPrimary?: boolean }
): CommissionAggregateReport {
  const report: CommissionAggregateReport = {
    totalDomainSalesInr: 0,
    totalHostingSalesInr: 0,
    totalDomainCommissionInr: 0,
    totalHostingCommissionInr: 0,
    totalDomainRenewalEarningsInr: 0,
    totalHostingRenewalEarningsInr: 0,
    totalWebsitePackageRevenueInr: 0,
    totalProviderCostsInr: 0,
    grossMarginInr: 0,
    netEarningsInr: 0,
    pendingEarningsInr: 0,
    settledEarningsInr: 0,
    refundedTransactionsCount: 0,
    refundedAmountInr: 0,
    sandboxTotalSalesInr: 0,
    sandboxNetEarningsInr: 0,
    domainBreakdown: {
      registrationEarningsInr: 0,
      renewalEarningsInr: 0,
      transferEarningsInr: 0,
    },
    hostingBreakdown: {
      activationEarningsInr: 0,
      renewalEarningsInr: 0,
      upgradeEarningsInr: 0,
      affiliateCommissionInr: 0,
    },
    otherBreakdown: {
      websitePackageRevenueInr: 0,
      additionalServicesRevenueInr: 0,
    },
  };

  for (const row of rows) {
    const paymentStatus = String(row.payment_status || '').toLowerCase();
    const settlementStatus = String(row.settlement_status || '').toLowerCase();
    const envMode = String(row.environment || 'sandbox').toLowerCase();
    const group = String(row.revenue_group || '');
    const serviceType = String(row.service_type || '');
    const revenueModel = String(row.revenue_model || '');
    const selling = Number(row.customer_selling_price_inr || 0);
    const wholesale = Number(row.provider_wholesale_cost_inr || 0);
    const gross = Number(row.gross_margin_inr || 0);
    const net = Number(row.net_earnings_inr || 0);
    const refundAmt = Number(row.refunds_adjustments_inr || 0);

    if (paymentStatus === 'refunded' || settlementStatus === 'refunded') {
      report.refundedTransactionsCount += 1;
      report.refundedAmountInr = Math.round((report.refundedAmountInr + (refundAmt || selling)) * 100) / 100;
      continue;
    }

    if (paymentStatus !== 'paid') {
      if (paymentStatus === 'pending') {
        report.pendingEarningsInr = Math.round((report.pendingEarningsInr + Math.max(0, gross)) * 100) / 100;
      }
      continue;
    }

    if (envMode === 'sandbox') {
      report.sandboxTotalSalesInr = Math.round((report.sandboxTotalSalesInr + selling) * 100) / 100;
      report.sandboxNetEarningsInr = Math.round((report.sandboxNetEarningsInr + net) * 100) / 100;
      if (!options?.includeSandboxInPrimary) {
        continue;
      }
    }

    report.totalProviderCostsInr = Math.round((report.totalProviderCostsInr + wholesale) * 100) / 100;
    report.grossMarginInr = Math.round((report.grossMarginInr + gross) * 100) / 100;
    report.netEarningsInr = Math.round((report.netEarningsInr + net) * 100) / 100;

    if (settlementStatus === 'settled') {
      report.settledEarningsInr = Math.round((report.settledEarningsInr + net) * 100) / 100;
    } else if (settlementStatus === 'pending') {
      report.pendingEarningsInr = Math.round((report.pendingEarningsInr + net) * 100) / 100;
    }

    if (group === 'domain') {
      report.totalDomainSalesInr = Math.round((report.totalDomainSalesInr + selling) * 100) / 100;
      report.totalDomainCommissionInr = Math.round((report.totalDomainCommissionInr + net) * 100) / 100;
      if (serviceType === 'domain_registration') {
        report.domainBreakdown.registrationEarningsInr += net;
      } else if (serviceType === 'domain_renewal') {
        report.domainBreakdown.renewalEarningsInr += net;
        report.totalDomainRenewalEarningsInr += net;
      } else if (serviceType === 'domain_transfer') {
        report.domainBreakdown.transferEarningsInr += net;
      }
    } else if (group === 'hosting') {
      report.totalHostingSalesInr = Math.round((report.totalHostingSalesInr + selling) * 100) / 100;
      report.totalHostingCommissionInr = Math.round((report.totalHostingCommissionInr + net) * 100) / 100;
      if (serviceType === 'hosting_activation') {
        report.hostingBreakdown.activationEarningsInr += net;
      } else if (serviceType === 'hosting_renewal') {
        report.hostingBreakdown.renewalEarningsInr += net;
        report.totalHostingRenewalEarningsInr += net;
      } else if (serviceType === 'hosting_upgrade') {
        report.hostingBreakdown.upgradeEarningsInr += net;
      } else if (serviceType === 'hosting_affiliate' || revenueModel === 'affiliate_commission') {
        report.hostingBreakdown.affiliateCommissionInr += net;
      }
    } else {
      if (serviceType === 'website_package') {
        report.totalWebsitePackageRevenueInr += selling;
        report.otherBreakdown.websitePackageRevenueInr += selling;
      } else {
        report.otherBreakdown.additionalServicesRevenueInr += selling;
      }
    }
  }

  return report;
}
