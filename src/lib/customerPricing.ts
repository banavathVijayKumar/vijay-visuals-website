// ============================================================================
// Customer-facing purchase clarity.
// Approved public packages:
//   STARTER   ₹2,999
//   GOLD      ₹7,999
//   PREMIUM   ₹14,999
// GST: 18% where applicable. Final amount calculated server-side.
// Template purchase inclusions are one eligible demo template per package.
// No additional template prices (₹50–₹199, ₹50–₹1,499) are advertised.
// CineBharat ₹8,999 remains the only standalone template exception.
// ============================================================================

import type { PlatformPlanRecord } from '../types/platform';
import {
  GST_NOT_CHARGED_NOTE,
  GST_NO_INPUT_TAX_CREDIT_NOTE,
  GstRegistrationStatus,
  resolveEffectiveGstPercent,
} from './gstConfig';

export const APPROVED_PACKAGE_PRICES: Readonly<Record<string, number>> = Object.freeze({
  'starter-website': 2999,
  'business-website': 7999,
  'ecommerce-website': 14999,
});

export const TEMPLATE_TAX_NOTE =
  `${GST_NOT_CHARGED_NOTE} ${GST_NO_INPUT_TAX_CREDIT_NOTE}`;

export const TEMPLATE_PURCHASE_INCLUSIONS = [
  'One-time website template purchase for one website.',
  'Editable responsive design: colours, fonts, banners, images, logo, header, footer, text and section order.',
  'Product or service catalogue editor with names, descriptions, categories, prices, availability and inventory fields.',
  'Live responsive preview on desktop, tablet and mobile before purchase.',
  'Published white-label customer site using the customer brand only, once eligible.',
  'Domain connection guidance; the customer supplies and controls their own domain.',
] as const;

export const TEMPLATE_PURCHASE_EXCLUSIONS = [
  'Domain registration/renewal fees, hosting beyond the included platform allowance, and third-party app or API charges.',
  'Merchant payment-gateway approval, gateway commissions, refunds, payouts and delivery charges.',
  'Razorpay Live credentials or Live payments in Preview; only SANDBOX is usable for development testing.',
  'Unlimited storage, unlimited products, unlimited revisions, lifetime support, or guaranteed search rankings.',
  'Content creation, photography, logo design, marketing campaigns and ongoing business operations.',
] as const;

export const TEMPLATE_UPDATE_TERMS = [
  'Compatibility and bug-fix updates are included only for the published update period stated by the Owner for the purchased template.',
  'Security fixes are applied when available and technically compatible with the delivered website.',
  'Optional new features may be quoted separately and are never promised as free forever.',
  'After the support period, continued maintenance is available only as a separately accepted paid maintenance plan.',
] as const;

export const TEMPLATE_PURCHASE_DETAILS = [
  { label: 'Pages', value: 'Home, catalogue/services, gallery, contact and editable custom pages where supported by the selected template.' },
  { label: 'Edit capabilities', value: 'No-code brand, text, media, layout, catalogue, pricing, inventory, SEO, policies and publish controls.' },
  { label: 'Domain & hosting', value: 'Platform subdomain included; custom domain connection guided. Customer pays registrar and any separately quoted hosting overages.' },
  { label: 'Payment gateway', value: 'Merchant online payments require the merchant’s own approved Razorpay setup or an approved marketplace settlement arrangement. COD is recorded only after actual collection.' },
  { label: 'Renewal', value: 'One-time base price. Renewal is not automatic; optional maintenance after the stated support period is quoted separately.' },
  { label: 'Support', value: 'Support covers template usage and delivery issues for the stated support period; business outcomes are not guaranteed.' },
] as const;

export function findTemplatePlan(plans: PlatformPlanRecord[], templateId: string): PlatformPlanRecord | null {
  const code = `tpl-${String(templateId || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
  return plans.find((plan) => plan.code === code) || null;
}

export function describeTemplatePrice(plans: PlatformPlanRecord[], templateId: string): TemplatePriceView {
  const code = `tpl-${String(templateId || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
  const plan = findTemplatePlan(plans, templateId);
  if (!plan) {
    return {
      code,
      configured: false,
      active: false,
      priceInr: null,
      label: 'Owner pricing pending',
    };
  }
  if (!plan.active) {
    return {
      code,
      configured: true,
      active: false,
      priceInr: Number(plan.priceInr || 0),
      label: 'Not available yet',
    };
  }
  return {
    code,
    configured: true,
    active: true,
    priceInr: Number(plan.priceInr || 0),
    label: Number(plan.priceInr || 0) === 0 ? 'Free · ₹0 total' : `₹${Number(plan.priceInr).toLocaleString('en-IN')} base price`,
  };
}

export interface TemplatePriceView {
  code: string;
  configured: boolean;
  active: boolean;
  priceInr: number | null;
  label: string;
}

// ----- Restored exports needed by other modules (tier pricing data removed) -----

export function formatInr(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export const TAX_CONFIRMATION_NOTE = 'Applicable taxes will be confirmed before payment.';

export const PAYMENT_READINESS = Object.freeze({
  refundPolicyApproved: false,
  testReady: false,
  merchantApprovalVerified: false,
  livePaymentAuthorizationVerified: false,
  note:
    'Payment readiness: Test Mode availability is confirmed server-side via /api/payments/readiness. No approved refund/cancellation policy is published, so Live payments remain blocked until written terms are published by the Owner. Razorpay test-mode verification and explicit Live payment authorization are also required for Live Mode.',
});

export const DOMAIN_AND_HOSTING_NOTE =
  'Custom domain connection/setup does not include a free domain. Domain registration, renewal and any hosting charges are shown or paid separately wherever applicable.';

export interface PackagePriceBreakdown {
  name: string;
  code: string;
  basePriceInr: number;
  setupFeeInr: number;
  templateAddOnInr: 0;
  gstPercent: number;
  gstAmountInr: number;
  finalPayableInr: number;
  taxNote: string;
  recurringInr: 0;
  gstRegistrationStatus: GstRegistrationStatus;
}

export function calculatePriceWithConfiguredTax(input: {
  basePriceInr: number;
  setupFeeInr?: number;
  gstPercent?: number;
}): { taxableSubtotalInr: number; gstAmountInr: number; finalPayableInr: number } {
  const basePriceInr = Math.max(0, Math.round(Number(input.basePriceInr) || 0));
  const setupFeeInr = Math.max(0, Math.round(Number(input.setupFeeInr) || 0));
  const rawGstPercent = Number(input.gstPercent);
  const gstPercent = Number.isFinite(rawGstPercent)
    ? Math.max(0, Math.min(28, Math.round(rawGstPercent)))
    : 0;
  const taxableSubtotalInr = basePriceInr + setupFeeInr;
  const gstAmountInr = Math.round((taxableSubtotalInr * gstPercent) / 100);
  return {
    taxableSubtotalInr,
    gstAmountInr,
    finalPayableInr: taxableSubtotalInr + gstAmountInr,
  };
}

export function describePlanCheckoutPrice(plan: PlatformPlanRecord | null | undefined): PackagePriceBreakdown | null {
  if (!plan || !plan.active) return null;
  const basePriceInr = Math.max(0, Math.round(Number(plan.priceInr) || 0));
  const setupFeeInr = Math.max(0, Math.round(Number(plan.setupFeeInr) || 0));
  const gstRegistrationStatus: GstRegistrationStatus =
    plan.gstRegistrationStatus === 'REGISTERED' ? 'REGISTERED' : 'NOT_REGISTERED';
  const gstPercent = resolveEffectiveGstPercent(gstRegistrationStatus, plan.gstPercent);
  const tax = calculatePriceWithConfiguredTax({ basePriceInr, setupFeeInr, gstPercent });
  return {
    name: plan.name || 'Website Package',
    code: plan.code,
    basePriceInr,
    setupFeeInr,
    templateAddOnInr: 0,
    gstPercent,
    gstAmountInr: tax.gstAmountInr,
    finalPayableInr: tax.finalPayableInr,
    taxNote:
      gstRegistrationStatus === 'REGISTERED' && gstPercent > 0
        ? `GST ${gstPercent}% from the server-configured catalogue; ${formatInr(tax.gstAmountInr)} included in the payable amount.`
        : `${GST_NOT_CHARGED_NOTE} ${GST_NO_INPUT_TAX_CREDIT_NOTE}`,
    recurringInr: 0,
    gstRegistrationStatus,
  };
}

export const BUSINESS_WEBSITE_PACKAGE_CODE = 'business-website';

export function describeBusinessPackagePrice(plans: PlatformPlanRecord[]): PackagePriceBreakdown | null {
  const plan = plans.find((item) => item.code === BUSINESS_WEBSITE_PACKAGE_CODE);
  return describePlanCheckoutPrice(plan);
}

export interface PackageScopeItem {
  label: string;
  detail: string;
  kind: 'verified-platform-capability' | 'owner-service-scope';
}

export const BUSINESS_PACKAGE_SCOPE: readonly PackageScopeItem[] = Object.freeze([
  {
    label: 'One selected premium template',
    detail: 'Choose one of the 49 catalogue designs (13 Free + 36 Premium); the builder seeds an independent editable draft.',
    kind: 'verified-platform-capability',
  },
  {
    label: 'Up to 7 agreed website pages',
    detail: 'The page list is agreed in writing before work starts; extra pages require an approved quote.',
    kind: 'owner-service-scope',
  },
  {
    label: 'Business logo, brand colours and business details setup',
    detail: 'Brand fields, colours, banners and business identity are editable in the builder.',
    kind: 'verified-platform-capability',
  },
  {
    label: 'Product/service catalogue setup',
    detail: 'Names, descriptions, categories, prices, availability and inventory fields are supported.',
    kind: 'verified-platform-capability',
  },
  {
    label: 'WhatsApp enquiry integration',
    detail: 'A verified business WhatsApp number can be stored for customer enquiries.',
    kind: 'verified-platform-capability',
  },
  {
    label: 'Contact form and Google Maps integration',
    detail: 'Contact enquiries are supported; map display depends on a configured map URL/API and supported tenant view.',
    kind: 'owner-service-scope',
  },
  {
    label: 'Responsive desktop, tablet and mobile design',
    detail: 'Template previews and published storefronts are responsive where the selected template supports it.',
    kind: 'verified-platform-capability',
  },
  {
    label: 'Basic SEO setup',
    detail: 'SEO title, description, sitemap/robots and structured metadata fields are supported where configured.',
    kind: 'verified-platform-capability',
  },
  {
    label: 'Customer Dashboard access',
    detail: 'Purchased website owners can access their own dashboard after verified entitlement.',
    kind: 'verified-platform-capability',
  },
  {
    label: 'Admin Dashboard access where applicable',
    detail: 'Admin/Owner views remain role-separated; availability depends on the purchased plan and role.',
    kind: 'verified-platform-capability',
  },
  {
    label: 'Two agreed revision rounds',
    detail: 'Bounded service scope. Additional rounds require a separate Owner-approved proposal.',
    kind: 'owner-service-scope',
  },
  {
    label: '30 days of technical support after handover',
    detail: 'Bounded support period for delivery issues. Not lifetime or unlimited support.',
    kind: 'owner-service-scope',
  },
  {
    label: 'Website handover and basic usage training',
    detail: 'Handover/training is an Owner-delivered service and is recorded only when actually completed.',
    kind: 'owner-service-scope',
  },
]);

export const PACKAGE_MILESTONES = [
  '1. Confirm package, template, page list and requirements in writing.',
  '2. Prepare the editable template draft and agreed page structure.',
  '3. Apply approved brand details, catalogue and enquiry settings.',
  '4. Share preview for the two agreed revision rounds.',
  '5. Handover, basic training and support period start.',
] as const;

export const CUSTOMER_RESPONSIBILITIES = [
  'Business name, category, logo, brand colours and approved business details.',
  'Final page list (maximum 7 under this package) and products/services with prices.',
  'Verified WhatsApp/contact information and any domain access you want connected.',
  'Timely review of drafts and consolidated revision feedback.',
  'Any domain, gateway merchant approval or third-party account credentials you choose to use.',
] as const;

export const PACKAGE_EXCLUSIONS = [
  'Custom domain connection/setup is not a free domain. Domain registration and renewal are paid separately to the registrar.',
  'Hosting charges, renewals, storage overages and business email accounts are shown or paid separately wherever applicable.',
  'Premium plugins or third-party licences unless separately purchased.',
  'Payment gateway merchant approval, MDR and gateway settlement charges.',
  'Custom integrations, custom development and data migration.',
  'Content creation, professional photography and paid marketing.',
  'Ongoing paid maintenance after the stated support period.',
  'Unlimited revisions, unlimited support, free lifetime hosting or guaranteed rankings.',
] as const;

export const CUSTOM_REQUIREMENT_MESSAGE = 'Custom Requirement — Quote Required';

export function detectCustomRequirement(input: {
  pageCount: number;
  specialFeatures: string;
  domainPreference: string;
}): { outsidePackage: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (Number(input.pageCount) > 7) {
    reasons.push(`Requested pages (${input.pageCount}) exceed the agreed 7-page package scope.`);
  }
  const text = `${input.specialFeatures || ''} ${input.domainPreference || ''}`.toLowerCase();
  const outsideTerms = [
    'custom development',
    'api',
    'webhook',
    'erp',
    'pos',
    'data migration',
    'third-party integration',
    'paid ads',
    'photography',
    'unlimited',
    'lifetime',
  ];
  const matched = outsideTerms.filter((term) => text.includes(term));
  if (matched.length > 0) {
    reasons.push(`Requested work is outside the package: ${matched.join(', ')}.`);
  }
  return { outsidePackage: reasons.length > 0, reasons };
}

export interface ProposedTemplatePrice {
  templateId: string;
  sku: string;
  priceInr: number;
}

export const PROPOSED_TEMPLATE_PRICE_BY_ID: Readonly<Record<string, number>> = Object.freeze({});

export function getProposedTemplatePrice(templateId: string): ProposedTemplatePrice | null {
  return null;
}
