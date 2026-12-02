// ============================================================================
// VIJAY VISUALS — SHARED DOMAIN & HOSTING RESELLER PRICING, HOSTING MATRIX & I18N
// Shared by Cloudflare Pages Functions and React UI.
// - Never invents live registrar availability, wholesale costs, or uptime SLAs.
// - Never promises unlimited hosting, unlimited bandwidth, or lifetime free domain.
// - Never hardcodes 18% GST; delegates GST to gstConfig.ts.
// ============================================================================

import { calculatePriceWithConfiguredTax } from './customerPricing';
import {
  GST_NOT_CHARGED_NOTE,
  GST_NO_INPUT_TAX_CREDIT_NOTE,
  type GstRegistrationStatus,
  resolveEffectiveGstPercent,
} from './gstConfig';

export type MarkupType = 'fixed' | 'percentage';
export type RevenueModel = 'reseller_margin' | 'affiliate_commission' | 'direct_service';
export type RevenueGroup = 'domain' | 'hosting' | 'other';
export type ResellerServiceType =
  | 'domain_registration'
  | 'domain_renewal'
  | 'domain_transfer'
  | 'hosting_activation'
  | 'hosting_renewal'
  | 'hosting_upgrade'
  | 'hosting_affiliate'
  | 'website_package'
  | 'additional_service';

export interface CommissionRuleInput {
  wholesaleInr: number;
  markupType: MarkupType;
  markupValue: number;
}

export function calculateCustomerSellingPrice(input: CommissionRuleInput): {
  wholesaleInr: number;
  markupInr: number;
  sellingPriceInr: number;
} {
  const wholesaleInr = Math.max(0, Math.round(Number(input.wholesaleInr) || 0));
  const rawMarkup = Number(input.markupValue);
  const safeMarkup = Number.isFinite(rawMarkup) && rawMarkup >= 0 ? rawMarkup : 0;
  const markupInr =
    input.markupType === 'percentage'
      ? Math.round((wholesaleInr * safeMarkup) / 100)
      : Math.round(safeMarkup);
  return {
    wholesaleInr,
    markupInr,
    sellingPriceInr: wholesaleInr + markupInr,
  };
}

export interface CommissionCalculationInput {
  revenueModel: RevenueModel;
  wholesaleCostInr: number;
  sellingPriceInr: number;
  affiliateCommissionPct?: number;
  paymentProcessingCostInr?: number;
  refundsAdjustmentsInr?: number;
}

export interface CommissionCalculationOutput {
  revenueModel: RevenueModel;
  providerWholesaleCostInr: number;
  customerSellingPriceInr: number;
  providerCommissionInr: number;
  vijayVisualsMarkupInr: number;
  grossMarginInr: number;
  paymentProcessingCostInr: number;
  refundsAdjustmentsInr: number;
  netEarningsInr: number;
}

function roundMoney(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Computes auditable gross margin and net earnings.
 * Guarantees the same transaction is NEVER counted as both affiliate
 * commission and reseller margin.
 */
export function calculateAuditableCommission(
  input: CommissionCalculationInput
): CommissionCalculationOutput {
  const wholesale = Math.max(0, roundMoney(input.wholesaleCostInr));
  const selling = Math.max(0, roundMoney(input.sellingPriceInr));
  const processingCost = Math.max(0, roundMoney(input.paymentProcessingCostInr || 0));
  const refunds = Math.max(0, roundMoney(input.refundsAdjustmentsInr || 0));

  let providerCommissionInr = 0;
  let vijayVisualsMarkupInr = 0;

  if (input.revenueModel === 'affiliate_commission') {
    const pct = Math.max(0, Math.min(100, Number(input.affiliateCommissionPct || 0)));
    providerCommissionInr = roundMoney((selling * pct) / 100);
    vijayVisualsMarkupInr = 0;
  } else if (input.revenueModel === 'direct_service') {
    providerCommissionInr = 0;
    vijayVisualsMarkupInr = selling;
  } else {
    // reseller_margin
    providerCommissionInr = 0;
    vijayVisualsMarkupInr = roundMoney(Math.max(0, selling - wholesale));
  }

  const grossMarginInr = roundMoney(
    input.revenueModel === 'affiliate_commission' ? providerCommissionInr : vijayVisualsMarkupInr
  );
  const netEarningsInr = roundMoney(grossMarginInr - processingCost - refunds);

  return {
    revenueModel: input.revenueModel,
    providerWholesaleCostInr: wholesale,
    customerSellingPriceInr: selling,
    providerCommissionInr,
    vijayVisualsMarkupInr,
    grossMarginInr,
    paymentProcessingCostInr: processingCost,
    refundsAdjustmentsInr: refunds,
    netEarningsInr,
  };
}

export interface CombinedPriceLine {
  itemType: 'website_package' | 'domain' | 'hosting';
  code: string;
  label: string;
  billingPeriod: 'one_time' | 'monthly' | 'yearly';
  initialPriceInr: number;
  renewalPriceInr: number;
  includedInPackage: boolean;
}

export interface ClearCustomerPriceSummary {
  lines: CombinedPriceLine[];
  subtotalInr: number;
  gstRegistrationStatus: GstRegistrationStatus;
  gstPercent: number;
  gstAmountInr: number;
  finalPayableInr: number;
  totalRecurringRenewalInr: number;
  taxNote: string;
  ownershipNote: string;
}

/**
 * Produces ONE clear payable price summary for standalone or combined
 * Website + Domain + Hosting selections without double-charging bundled items.
 */
export function buildClearCustomerPriceSummary(input: {
  websitePackage?: { code: string; name: string; priceInr: number } | null;
  domain?: {
    domainName: string;
    extension: string;
    initialPriceInr: number;
    renewalPriceInr: number;
    years?: number;
  } | null;
  hosting?: {
    planCode: string;
    name: string;
    billingCycle: 'monthly' | 'yearly';
    initialPriceInr: number;
    renewalPriceInr: number;
    isSharedIncludedTier?: boolean;
  } | null;
  gstStatus: GstRegistrationStatus;
  gstPercent: number;
}): ClearCustomerPriceSummary {
  const lines: CombinedPriceLine[] = [];

  if (input.websitePackage) {
    const pkgPrice = Math.max(0, Math.round(Number(input.websitePackage.priceInr) || 0));
    lines.push({
      itemType: 'website_package',
      code: input.websitePackage.code,
      label: input.websitePackage.name,
      billingPeriod: 'one_time',
      initialPriceInr: pkgPrice,
      renewalPriceInr: 0,
      includedInPackage: false,
    });
  }

  if (input.domain) {
    const years = Math.max(1, Math.min(5, Math.round(Number(input.domain.years) || 1)));
    const firstYear = Math.max(0, Math.round(Number(input.domain.initialPriceInr) || 0));
    const renewal = Math.max(0, Math.round(Number(input.domain.renewalPriceInr) || 0));
    const multiYearTotal = firstYear + Math.max(0, years - 1) * renewal;
    lines.push({
      itemType: 'domain',
      code: input.domain.extension,
      label: `Domain Registration (${input.domain.domainName} · ${years} yr)`,
      billingPeriod: 'yearly',
      initialPriceInr: multiYearTotal,
      renewalPriceInr: renewal,
      includedInPackage: false,
    });
  }

  if (input.hosting) {
    const bundledWithWebsite =
      Boolean(input.websitePackage) && Boolean(input.hosting.isSharedIncludedTier);
    const initialPrice = bundledWithWebsite
      ? 0
      : Math.max(0, Math.round(Number(input.hosting.initialPriceInr) || 0));
    const renewalPrice = bundledWithWebsite
      ? 0
      : Math.max(0, Math.round(Number(input.hosting.renewalPriceInr) || 0));
    lines.push({
      itemType: 'hosting',
      code: input.hosting.planCode,
      label: bundledWithWebsite
        ? `${input.hosting.name} (Included with Website Package)`
        : input.hosting.name,
      billingPeriod: input.hosting.billingCycle,
      initialPriceInr: initialPrice,
      renewalPriceInr: renewalPrice,
      includedInPackage: bundledWithWebsite,
    });
  }

  const subtotalInr = lines.reduce((sum, l) => sum + l.initialPriceInr, 0);
  const effectivePct = resolveEffectiveGstPercent(input.gstStatus, input.gstPercent);
  const tax = calculatePriceWithConfiguredTax({
    basePriceInr: subtotalInr,
    setupFeeInr: 0,
    gstPercent: effectivePct,
  });
  const totalRecurringRenewalInr = lines.reduce((sum, l) => sum + l.renewalPriceInr, 0);

  return {
    lines,
    subtotalInr,
    gstRegistrationStatus: input.gstStatus,
    gstPercent: effectivePct,
    gstAmountInr: tax.gstAmountInr,
    finalPayableInr: tax.finalPayableInr,
    totalRecurringRenewalInr,
    taxNote:
      input.gstStatus === 'REGISTERED' && effectivePct > 0
        ? `GST (${effectivePct}%) applied per server-configured tax registration.`
        : `${GST_NOT_CHARGED_NOTE} ${GST_NO_INPUT_TAX_CREDIT_NOTE}`,
    ownershipNote:
      'Customer retains 100% domain registrant ownership and website data portability. No lifetime free domain or unlimited hosting is promised.',
  };
}

export interface HostingProviderComparisonEntry {
  providerKey: string;
  providerName: string;
  hostingModel: string;
  apiAutomation: 'full_http_api' | 'edge_shared_runtime' | 'referral_only' | 'adapter_ready';
  supportsAutomatedProvisioning: boolean;
  resellerCommissionType: string;
  cloudflareSharedSuitableFor: string;
  requiresSeparateHostingFor: string;
  storagePolicy: string;
  bandwidthPolicy: string;
  sslIncluded: string;
  backupsPolicy: string;
  emailAvailability: string;
  uptimePolicy: string;
  customerOwnership: string;
  cancellationAndRefundPolicy: string;
  integrationStatus: 'active_shared_runtime' | 'credentials_required' | 'placeholder_adapter';
}

/**
 * Honest engineering & commercial comparison for Section 3 (Hosting Reseller Investigation).
 * Cloudflare Pages NEVER pretends to pay automatic reseller commissions.
 */
export const HOSTING_PROVIDER_COMPARISON: readonly HostingProviderComparisonEntry[] = Object.freeze([
  {
    providerKey: 'resellerclub_hosting',
    providerName: 'ResellerClub Multi-Domain Linux Hosting',
    hostingModel: 'White-label cPanel Reseller Hosting (API + Slab Pricing)',
    apiAutomation: 'full_http_api',
    supportsAutomatedProvisioning: true,
    resellerCommissionType: 'True reseller wholesale-to-retail markup (requires prepaid reseller balance)',
    cloudflareSharedSuitableFor: 'External customer WordPress, PHP, MySQL & email hosting',
    requiresSeparateHostingFor: 'Dynamic server backends, WordPress, custom PHP, IMAP/SMTP mailboxes',
    storagePolicy: 'Bounded SSD per tier (e.g., 10 GB / 25 GB — never unlimited)',
    bandwidthPolicy: 'Bounded monthly transfer per tier (e.g., 100 GB / 250 GB)',
    sslIncluded: 'Standard AutoSSL / Let’s Encrypt via cPanel where supported',
    backupsPolicy: 'Manual cPanel backup; automated backups only on plans explicitly supporting them',
    emailAvailability: 'Included bounded mailboxes (e.g., 5–25 accounts depending on plan)',
    uptimePolicy: 'Per ResellerClub published hosting agreement (not independently guaranteed by Vijay Visuals)',
    customerOwnership: 'Provisioned under customer sub-account ID with cPanel credentials and full export',
    cancellationAndRefundPolicy: 'Subject to ResellerClub 30-day/plan refund terms & Owner-published refund policy',
    integrationStatus: 'credentials_required',
  },
  {
    providerKey: 'cloudflare_pages_shared',
    providerName: 'Cloudflare Pages Shared Multi-Tenant Infrastructure',
    hostingModel: 'Shared Static/Edge Web Delivery (NO automatic Cloudflare reseller commission)',
    apiAutomation: 'edge_shared_runtime',
    supportsAutomatedProvisioning: false,
    resellerCommissionType: 'No Cloudflare reseller commission; revenue is Vijay Visuals website package fee only',
    cloudflareSharedSuitableFor: 'Vijay Visuals 36-template static sites, React storefronts & builder pages',
    requiresSeparateHostingFor: 'WordPress, PHP/MySQL, dedicated FTP/cPanel, or custom server processes',
    storagePolicy: 'Bounded media quota (100 MB Free / 250 MB–1 GB Business per tenant)',
    bandwidthPolicy: 'Fair-use Cloudflare edge delivery under platform account limits (not unlimited)',
    sslIncluded: 'Edge SSL automatically provisioned once custom domain DNS/CNAME verifies',
    backupsPolicy: 'D1 draft/version snapshot revisions & JSON export',
    emailAvailability: 'No email mailboxes included (use Zoho / Google Workspace externally)',
    uptimePolicy: 'Best-effort edge delivery; no separate contractual uptime SLA on shared tier',
    customerOwnership: 'Customer retains website JSON/catalog export & owns their custom domain DNS',
    cancellationAndRefundPolicy: 'Bounded per Vijay Visuals written package terms (when published by Owner)',
    integrationStatus: 'active_shared_runtime',
  },
  {
    providerKey: 'partner_affiliate_hosting',
    providerName: 'External Cloud / Hosting Affiliate Program Adapter',
    hostingModel: 'Referral / Affiliate Tracking (Hostinger / DigitalOcean / Vultr referral)',
    apiAutomation: 'referral_only',
    supportsAutomatedProvisioning: false,
    resellerCommissionType: 'Affiliate percentage/bounty ONLY (never double-counted with reseller margin)',
    cloudflareSharedSuitableFor: 'High-scale VPS or managed external hosting referrals',
    requiresSeparateHostingFor: 'Isolated VPS / Node / Python / heavy compute workloads',
    storagePolicy: 'Defined by chosen third-party provider plan',
    bandwidthPolicy: 'Defined by chosen third-party provider plan',
    sslIncluded: 'Provider-dependent',
    backupsPolicy: 'Paid add-on or provider-specific',
    emailAvailability: 'Provider-dependent',
    uptimePolicy: 'Direct contract between customer and third-party host',
    customerOwnership: '100% customer-owned account at the hosting provider',
    cancellationAndRefundPolicy: 'Subject to external host billing & affiliate clawback rules',
    integrationStatus: 'placeholder_adapter',
  },
]);

export type UiLang = 'en' | 'te';

export const RESELLER_UI_LABELS: Record<
  UiLang,
  {
    myServices: string;
    buyDomain: string;
    buyHosting: string;
    myDomains: string;
    myHosting: string;
    myWebsite: string;
    renewServices: string;
    paymentHistory: string;
    combinedWizardTitle: string;
    registrantOwnershipNotice: string;
    oneClearPriceTitle: string;
    renewalCostWarning: string;
    autoRenewConsentLabel: string;
    providerPendingNotice: string;
    searchDomainPlaceholder: string;
    checkAvailabilityBtn: string;
  }
> = {
  en: {
    myServices: 'My Services',
    buyDomain: 'Buy Domain',
    buyHosting: 'Buy Hosting',
    myDomains: 'My Domains',
    myHosting: 'My Hosting',
    myWebsite: 'My Website',
    renewServices: 'Renew Services',
    paymentHistory: 'Payment History',
    combinedWizardTitle: 'Website + Domain + Hosting Launch Flow',
    registrantOwnershipNotice:
      'Your details are registered as the legal Domain Registrant. You keep full domain ownership and transfer freedom.',
    oneClearPriceTitle: 'One Clear Payable Price Breakdown',
    renewalCostWarning:
      'Review Year-2 renewal prices carefully before proceeding. Auto-renew stays OFF unless you explicitly enable it.',
    autoRenewConsentLabel:
      'I give explicit consent to enable auto-renew (requires valid payment authorization and can be disabled anytime).',
    providerPendingNotice:
      'Live registrar/hosting purchasing stays safely disabled until ResellerClub credentials & Razorpay Live authorization are approved.',
    searchDomainPlaceholder: 'Enter business domain name (e.g., srilakshmifashion)',
    checkAvailabilityBtn: 'Check Availability & Price',
  },
  te: {
    myServices: 'నా సేవలు (My Services)',
    buyDomain: 'డొమైన్ కొనండి (Buy Domain)',
    buyHosting: 'హోస్టింగ్ కొనండి (Buy Hosting)',
    myDomains: 'నా డొమైన్లు (My Domains)',
    myHosting: 'నా హోస్టింగ్ (My Hosting)',
    myWebsite: 'నా వెబ్‌సైట్ (My Website)',
    renewServices: 'సేవలు రెన్యువల్ (Renew Services)',
    paymentHistory: 'పేమెంట్ చరిత్ర (Payment History)',
    combinedWizardTitle: 'వెబ్‌సైట్ + డొమైన్ + హోస్టింగ్ ప్రారంభ విధానం',
    registrantOwnershipNotice:
      'డొమైన్ రిజిస్ట్రేషన్ మీ పేరుతోనే జరుగుతుంది. పూర్తి యాజమాన్యం మరియు ట్రాన్స్‌ఫర్ హక్కు మీ వద్దే ఉంటాయి.',
    oneClearPriceTitle: 'స్పష్టమైన ఒకే తుది ధర వివరాలు',
    renewalCostWarning:
      'మరుసటి సంవత్సరం రెన్యువల్ ధరలను ముందుగానే గమనించండి. మీ అనుమతి లేకుండా ఆటో-రెన్యువల్ ఆన్ చేయబడదు.',
    autoRenewConsentLabel:
      'ఆటో-రెన్యువల్ ఆన్ చేయడానికి నేను స్పష్టమైన అనుమతి ఇస్తున్నాను (ఎప్పుడైనా ఆఫ్ చేయవచ్చు).',
    providerPendingNotice:
      'ResellerClub మరియు Razorpay లైవ్ అనుమతి పూర్తయ్యే వరకు లైవ్ కొనుగోళ్లు సురక్షితంగా ఆపబడి ఉంటాయి.',
    searchDomainPlaceholder: 'మీ వ్యాపార డొమైన్ పేరు నమోదు చేయండి (ఉదా: srilakshmifashion)',
    checkAvailabilityBtn: 'డొమైన్ & ధర చూడండి',
  },
};
