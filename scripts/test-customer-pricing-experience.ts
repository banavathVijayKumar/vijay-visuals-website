// ============================================================================
// CUSTOMER EXPERIENCE / PRICING CLARITY CHECKS — LOCAL SOURCE ONLY
// No D1 writes, no deploy, no payment, no account creation, no OTP/email.
// ============================================================================

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BUSINESS_PACKAGE_SCOPE,
  CUSTOM_REQUIREMENT_MESSAGE,
  CUSTOMER_RESPONSIBILITIES,
  DOMAIN_AND_HOSTING_NOTE,
  PACKAGE_EXCLUSIONS,
  PACKAGE_MILESTONES,
  PAYMENT_READINESS,
  PROPOSED_TEMPLATE_PRICE_BY_ID,
  TAX_CONFIRMATION_NOTE,
  detectCustomRequirement,
  describeBusinessPackagePrice,
  describePlanCheckoutPrice,
  getProposedTemplatePrice,
} from '../src/lib/customerPricing';
import { TEMPLATES_DATA } from '../src/lib/templatesData';
import type { PlatformPlanRecord } from '../src/types/platform';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (relativePath: string): string =>
  fs.readFileSync(path.join(root, relativePath), 'utf8');

let passed = 0;
let failed = 0;

function it(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error: any) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${error?.message || error}`);
  }
}

console.log('====================================================================');
console.log('CUSTOMER EXPERIENCE & PRICING CLARITY CHECK (SOURCE ONLY)');
console.log('====================================================================');

const pricingLib = read('src/lib/customerPricing.ts');
const marketplace = read('src/components/TemplateMarketplace.tsx');
const packageGuide = read('src/components/PackagePurchaseGuide.tsx');
const studio = read('src/components/StudioLanding.tsx');
const calculator = read('functions/api/proposals/calculate.ts');
const ownerPricing = read('src/components/OwnerTemplatePricing.tsx');
const ownerDashboard = read('src/components/BusinessOwnerDashboard.tsx');
const customerDashboard = read('src/components/DashboardsHub.tsx');
const app = read('src/App.tsx');
const packageStatusApi = read('functions/api/customer/package-status.ts');
const middleware = read('functions/_middleware.ts');
const plansApi = read('functions/api/plans.ts');
const content = read('src/data/content.ts');
const builder = read('src/components/WebsiteBuilder.tsx');
const templatePricing = read('src/lib/templatePricing.ts');
const templatesData = read('src/lib/templatesData.ts');
const storefront = read('src/components/StorefrontView.tsx');
const businessFuture = read('src/components/BusinessFuturePreview.tsx');
const seed = read('src/db/seed.ts');
const supabase = read('src/lib/supabase.ts');
const report = read('reports/vijay-visuals-36-template-pricing-schedule.md');
const packageDisclosure = read('src/lib/packageCheckoutDisclosure.ts');

it('all 36 catalogue templates have an exact proposed price and tpl-* SKU', () => {
  assert.equal(Object.keys(PROPOSED_TEMPLATE_PRICE_BY_ID).length, 36);
  for (const template of TEMPLATES_DATA) {
    const row = getProposedTemplatePrice(template.id);
    assert.ok(row, `Missing proposed price for ${template.id}`);
    assert.equal(row.sku, `tpl-${template.id}`);
    assert.ok([50, 199, 499, 999, 1499].includes(row.priceInr));
  }
});

it('client price schedule matches the approved tier pricing', () => {
  const expected: Record<string, number> = {
    // Basic tier — ₹50
    'tpl-bakery': 50, 'tpl-pet-store': 50, 'tpl-florist-gift-store': 50, 'tpl-dairy-business': 50,
    'tpl-organic-farming': 50, 'tpl-gym-fitness': 50, 'tpl-spa-wellness': 50, 'tpl-beauty-salon': 50,
    'tpl-bike-garage': 50, 'tpl-hardware-store': 50,
    // Standard tier — ₹199
    'tpl-grocery-store': 199, 'tpl-supermarket': 199, 'tpl-mobile-store': 199, 'tpl-medical-store': 199,
    'tpl-pharmacy': 199, 'tpl-cloud-kitchen': 199, 'tpl-restaurant': 199, 'tpl-travel-agency': 199,
    'tpl-furniture-store': 199, 'tpl-digital-marketing': 199,
    // Professional tier — ₹499
    'tpl-clothing-store': 499, 'tpl-fashion-boutique': 499, 'tpl-electronics-store': 499,
    'tpl-event-management': 499, 'tpl-real-estate': 499, 'tpl-automobile-showroom': 499,
    'tpl-interior-design': 499, 'tpl-legal-financial': 499,
    // Premium tier — ₹999
    'tpl-hospital-clinic': 999, 'tpl-hotel': 999, 'tpl-jewellery-store': 999,
    'tpl-photography-studio': 999, 'tpl-wedding-photography': 999,
    // Advanced E-Commerce — ₹1,499
    'tpl-education-coaching': 1499, 'tpl-video-editing-studio': 1499, 'tpl-custom-business': 1499,
  };
  for (const template of TEMPLATES_DATA) {
    const sku = `tpl-${template.id}`;
    const price = getProposedTemplatePrice(template.id)?.priceInr;
    assert.equal(price, expected[sku], `Price mismatch for ${sku}: expected ${expected[sku]}, got ${price}`);
  }
});

it('proposed schedule total is Rs 15,974 across 36 templates', () => {
  const total = Object.values(PROPOSED_TEMPLATE_PRICE_BY_ID).reduce((sum, value) => sum + value, 0);
  assert.equal(total, 15974);
});

it('₹7,999 package breakdown keeps template at zero and separates recurring costs', () => {
  const plan = {
    id: 2,
    code: 'business-website',
    name: 'Business Website Package',
    category: 'website',
    billingCycle: 'one_time',
    priceInr: 7999,
    includesPwa: false,
    active: true,
    featuresJson: '[]',
    thirdPartyDisclosure: '',
  } as PlatformPlanRecord;
  const price = describeBusinessPackagePrice([plan]);
  assert.deepEqual(price, {
    name: 'Business Website Package',
    code: 'business-website',
    basePriceInr: 7999,
    setupFeeInr: 0,
    templateAddOnInr: 0,
    gstPercent: 0,
    gstAmountInr: 0,
    finalPayableInr: 7999,
    taxNote:
      'GST has not been charged. This document is not a GST tax invoice and cannot be used to claim input tax credit.',
    recurringInr: 0,
    gstRegistrationStatus: 'NOT_REGISTERED',
  });
  assert.equal(describeBusinessPackagePrice([]), null);
});

it('NOT_REGISTERED never adds GST even when a legacy 18% rate is configured', () => {
  const plan = {
    id: 2,
    code: 'business-website',
    name: 'Business Website Package',
    category: 'website',
    billingCycle: 'one_time',
    priceInr: 7999,
    setupFeeInr: 0,
    gstPercent: 18,
    gstRegistrationStatus: 'NOT_REGISTERED',
    includesPwa: false,
    active: true,
    featuresJson: '[]',
    thirdPartyDisclosure: '',
  } as PlatformPlanRecord;
  const price = describePlanCheckoutPrice(plan);
  assert.ok(price);
  assert.equal(price.basePriceInr, 7999);
  assert.equal(price.gstPercent, 0);
  assert.equal(price.gstAmountInr, 0);
  assert.equal(price.finalPayableInr, 7999);
  assert.ok(price.taxNote.includes('GST has not been charged.'));
  assert.ok(pricingLib.includes('Math.round((taxableSubtotalInr * gstPercent) / 100)'));
  assert.ok(plansApi.includes('resolveEffectiveGstPercent('));
});

it('REGISTERED uses the explicit configured rate in the authoritative formula', () => {
  const plan = {
    id: 2,
    code: 'business-website',
    name: 'Business Website Package',
    category: 'website',
    billingCycle: 'one_time',
    priceInr: 7999,
    setupFeeInr: 0,
    gstPercent: 18,
    gstRegistrationStatus: 'REGISTERED',
    includesPwa: false,
    active: true,
    featuresJson: '[]',
    thirdPartyDisclosure: '',
  } as PlatformPlanRecord;
  const price = describePlanCheckoutPrice(plan);
  assert.ok(price);
  assert.equal(price.gstPercent, 18);
  assert.equal(price.gstAmountInr, 1440);
  assert.equal(price.finalPayableInr, 9439);
});

it('Test Mode checkout readiness is fetched from server; not hardcoded', () => {
  assert.equal(PAYMENT_READINESS.refundPolicyApproved, false);
  assert.equal(PAYMENT_READINESS.testReady, false);
  assert.equal(PAYMENT_READINESS.merchantApprovalVerified, false);
  assert.equal(PAYMENT_READINESS.livePaymentAuthorizationVerified, false);
  assert.ok(pricingLib.includes('refundPolicyApproved: false'));
  assert.ok(pricingLib.includes('testReady: false'));
  assert.ok(pricingLib.includes('merchantApprovalVerified: false'));
  assert.ok(pricingLib.includes('livePaymentAuthorizationVerified: false'));
  for (const surface of [packageGuide, studio, builder]) {
    assert.ok(surface.includes('paymentReadiness.testReady'), 'Missing test-readiness guard');
  }
  for (const surface of [packageGuide, studio, builder]) {
    assert.ok(surface.includes('PACKAGE_CHECKOUT_BLOCKED_LABEL'), 'Missing shared blocked checkout label');
  }
  assert.ok(
    packageDisclosure.includes(
      'Checkout temporarily unavailable — final Owner-approved refund/cancellation policy pending'
    ),
    'Missing visible Owner-approved refund/cancellation policy label'
  );
  assert.ok(pricingLib.includes('No approved refund/cancellation policy is published'));
});

it('inactive template SKUs use preview/activation CTAs instead of an actionable buy action (CineBharat is the only approved price exception)', () => {
  assert.ok(marketplace.includes(' industry templates'));
  assert.ok(!marketplace.includes(' verified industry templates'));
  // Non-CineBharat templates: no purchase displays, no buy buttons, no price badges
  assert.ok(!marketplace.includes('display.purchasable ?'), 'Non-CineBharat templates must not expose purchase displays');
  assert.ok(!marketplace.includes('detailDisplay?.purchasable'), 'Non-CineBharat templates must not expose detail purchase displays');
  assert.ok(!marketplace.includes('purchaseDisplay.purchasable'), 'Non-CineBharat templates must not expose purchase summary displays');
  assert.ok(!marketplace.includes('Preview / Request Activation'), 'Legacy purchase CTA must be removed from non-CineBharat templates');
  // Approved activation CTA for non-CineBharat templates
  assert.ok(marketplace.includes('Request Activation / Owner Review'), 'Non-CineBharat templates must offer owner-review activation only');
  // CineBharat is the sole approved standalone price exception
  assert.ok(marketplace.includes('₹8,999'), 'CineBharat ₹8,999 price must be displayed as approved exception');
  assert.ok(marketplace.includes('Buy This Template'), 'CineBharat buy button must be present as approved exception');
});

it('duplicate requirement submissions produce a duplicate-aware customer confirmation', () => {
  assert.ok(packageGuide.includes('duplicateEnquiry'));
  assert.ok(packageGuide.includes('This requirement was already saved'));
});

it('₹7,999 scope includes all requested bounded deliverables', () => {
  const labels = BUSINESS_PACKAGE_SCOPE.map((item) => item.label);
  const required = [
    'One selected premium template',
    'Up to 7 agreed website pages',
    'Business logo, brand colours and business details setup',
    'Product/service catalogue setup',
    'WhatsApp enquiry integration',
    'Contact form and Google Maps integration',
    'Responsive desktop, tablet and mobile design',
    'Basic SEO setup',
    'Customer Dashboard access',
    'Admin Dashboard access where applicable',
    'Two agreed revision rounds',
    '30 days of technical support after handover',
    'Website handover and basic usage training',
  ];
  for (const label of required) assert.ok(labels.includes(label), `Missing scope item: ${label}`);
  assert.ok(PACKAGE_MILESTONES.length >= 5);
  assert.ok(CUSTOMER_RESPONSIBILITIES.length >= 5);
  assert.ok(PACKAGE_EXCLUSIONS.length >= 8);
});

it('scope bounds revisions, support and handover instead of promising unlimited service', () => {
  const scopeText = BUSINESS_PACKAGE_SCOPE.map((item) => `${item.label} ${item.detail}`)
    .join(' ')
    .toLowerCase();
  assert.ok(scopeText.includes('two agreed revision rounds'));
  assert.ok(scopeText.includes('30 days of technical support after handover'));
  assert.ok(scopeText.includes('not lifetime or unlimited support'));
  assert.ok(scopeText.includes('owner-delivered service'));
  const exclusions = PACKAGE_EXCLUSIONS.join(' ').toLowerCase();
  assert.ok(exclusions.includes('unlimited revisions'));
  assert.ok(exclusions.includes('free lifetime hosting'));
  assert.ok(exclusions.includes('guaranteed rankings'));
});

it('custom requirements are detected without generating a price', () => {
  const overPages = detectCustomRequirement({ pageCount: 9, specialFeatures: '', domainPreference: '' });
  assert.equal(overPages.outsidePackage, true);
  assert.match(overPages.reasons.join(' '), /exceed the agreed 7-page/);
  const custom = detectCustomRequirement({
    pageCount: 5,
    specialFeatures: 'ERP integration and data migration',
    domainPreference: '',
  });
  assert.equal(custom.outsidePackage, true);
  const normal = detectCustomRequirement({ pageCount: 7, specialFeatures: 'None', domainPreference: '' });
  assert.equal(normal.outsidePackage, false);
});

it('marketplace shows the exact required customer-facing sections and disclosures', () => {
  const customerJourney = `${pricingLib}\n${marketplace}\n${packageGuide}\n${templatePricing}\n${templatesData}\n${content}`;
  const required = [
    'A · Website Templates',
    'B · Complete Website Packages',
    'Your selected template is included in this package.',
    'No live demo yet',
    'Buy This Template',
    'Proposed',
    'Not included unless separately purchased',
    'Razorpay Test Mode is the only active payment gateway',
    'Get Your Complete Business Website',
    CUSTOM_REQUIREMENT_MESSAGE,
    'Final payable amount',
    TAX_CONFIRMATION_NOTE,
    'Custom domain connection/setup does not include a free domain',
    'Design scope:',
    'Payment, refund/cancellation and support transparency',
  ];
  for (const needle of required) {
    assert.ok(customerJourney.includes(needle), `Customer journey missing: ${needle}`);
  }
});

it('Telugu heading keys exist in the shared i18n system', () => {
  for (const key of [
    'customerTemplateChoiceTitle',
    'customerTemplateChoiceSubtitle',
    'customerPackageChoiceTitle',
    'customerPackageChoiceSubtitle',
  ]) {
    assert.ok(content.includes(key), `Missing i18n key: ${key}`);
  }
});

it('package cards and package calculator exclude template SKUs', () => {
  assert.ok(studio.includes("p.category === 'website'"));
  assert.ok(calculator.includes('uniqueCodes.some(isTemplatePlanCode)'));
  assert.ok(calculator.includes('Template SKUs are priced separately'));
});

it('owner template wording correctly separates templates from packages and SaaS', () => {
  assert.ok(ownerPricing.includes('one-time website package plans and any'));
  assert.ok(ownerPricing.includes('recurring SaaS plans'));
});

it('unverified payment cannot be shown as success by the browser', () => {
  const rzpClient = read('src/lib/razorpayPreviewClient.ts');
  const rzpUi = read('src/components/RazorpayTestCheckout.tsx');
  assert.ok(rzpClient.includes("'/api/razorpay/verify'"));
  assert.ok(rzpUi.includes('verified_pending'));
  assert.ok(rzpUi.includes('Entitlement is activated only by the verified server webhook.'));
});

it('verified entitlement display is wired to the server package-status source', () => {
  assert.ok(customerDashboard.includes("'/api/customer/package-status'"));
  assert.ok(customerDashboard.includes('formatVerifiedPaymentLabel'));
  assert.ok(packageStatusApi.includes('signatureVerified'));
  assert.ok(!packageStatusApi.includes('paymentStatus ==='));
});

it('customer dashboard presents only the signed-in customer workspace records', () => {
  assert.ok(customerDashboard.includes('Only records connected to'));
  assert.ok(customerDashboard.includes('No other customer'));
  assert.ok(customerDashboard.includes("'/api/customer/orders'"));
  assert.ok(customerDashboard.includes("'/api/customer/tickets'"));
  assert.ok(customerDashboard.includes("'/api/customer/appointments'"));
  assert.ok(customerDashboard.includes('My Website Project, Requirements &amp; Handover'));
});

it('owner pricing module separates packages, 36 template prices and special offers', () => {
  for (const heading of [
    'Existing Packages &amp; Subscriptions',
    '36 Website Template Prices',
    'Special Offers',
  ]) {
    assert.ok(ownerDashboard.includes(heading), `Owner dashboard missing: ${heading}`);
  }
});

it('existing package prices are not redefined by this customer-experience change', () => {
  assert.ok(plansApi.includes("code: 'business-website'"));
  assert.ok(plansApi.includes('priceInr: 7999'));
  assert.ok(plansApi.includes("code: 'starter-website'"));
  assert.ok(plansApi.includes('priceInr: 2999'));
  assert.ok(plansApi.includes("code: 'ecommerce-website'"));
  assert.ok(plansApi.includes('priceInr: 14999'));
});

it('white-label head injection contains no platform credit by source design', () => {
  assert.ok(middleware.includes('buildTenantHeadInjection'));
  assert.ok(middleware.includes('No platform credit appears in customer HTML.'));
});

it('customer sections use responsive mobile-first layout classes', () => {
  assert.ok(marketplace.includes('sm:grid-cols-2'));
  assert.ok(marketplace.includes('lg:grid-cols-3'));
  assert.ok(marketplace.includes('sm:px-6'));
  assert.ok(packageGuide.includes('lg:grid-cols-[0.9fr_1.1fr]'));
  assert.ok(packageGuide.includes('sm:grid-cols-2'));
  assert.ok(customerDashboard.includes('grid-cols-1'));
  assert.ok(customerDashboard.includes('md:grid-cols-2'));
});

it('free package shows ₹0 total and paid packages use exact tax-confirmation wording', () => {
  const surfaces = `${pricingLib}\n${marketplace}\n${packageGuide}\n${studio}\n${builder}\n${templatePricing}\n${plansApi}`;
  assert.ok(surfaces.includes(TAX_CONFIRMATION_NOTE), 'Exact tax-confirmation note is missing');
  assert.ok(builder.includes('Total ₹0 · no tax'), 'Free package must show a ₹0 total with no tax');
  assert.ok(!surfaces.includes('₹0 + 18% GST (Total Free)'), 'Confusing free-package GST text remains');
  assert.ok(!surfaces.includes('+ 18% GST'), 'Fixed 18% GST claim remains on a customer surface');
  assert.ok(!surfaces.includes('GST (18%)'), 'Fixed GST row remains on a customer surface');
  assert.ok(!surfaces.includes('₹9,439'), 'Stale final payable claim remains');
  assert.ok(!surfaces.includes('₹1,440'), 'Stale GST amount claim remains');
});

it('domain connection is not advertised as a free domain', () => {
  const surfaces = `${pricingLib}\n${packageGuide}\n${builder}\n${plansApi}\n${templatePricing}`;
  assert.ok(DOMAIN_AND_HOSTING_NOTE.includes('Custom domain connection/setup does not include a free domain.'));
  assert.ok(surfaces.includes(DOMAIN_AND_HOSTING_NOTE));
  assert.ok(plansApi.includes('registration, renewal and hosting charges are separate'));
  assert.ok(builder.includes('Registration, renewal, third-party hosting, storage overages, business email and gateway MDR/settlement charges are separate.'));
});

it('₹14,999 package advertises only verified e-commerce behaviour', () => {
  assert.ok(plansApi.includes('low-stock counts in dashboards'));
  assert.ok(plansApi.includes('configured coupons'));
  assert.ok(plansApi.includes('GST invoices, refund workflows and custom fulfilment are not included by default'));
  assert.ok(seed.includes('GST invoices, automated stock alerts, refund workflows and custom fulfilment are not included by default'));
  assert.ok(builder.includes('Automated alerts, GST invoices and custom fulfilment workflows are not included by default.'));
  assert.ok(!plansApi.includes('stock alerts & coupons'));
  assert.ok(!plansApi.includes('GST invoices & order tracking'));
  assert.ok(!plansApi.includes('refund tracking'));
  assert.ok(!seed.includes('GST invoice generator'));
});

it('all 36 template claims avoid unsupported delivery, certification and AI promises', () => {
  assert.equal((templatesData.match(/badge: '/g) ?? []).length, 36);
  assert.equal((templatesData.match(/description: '/g) ?? []).length, 36);
  assert.ok(templatesData.includes('TEMPLATE_CLAIM_DISCLOSURE'));
  assert.ok(marketplace.includes('Design scope:'));
  const forbidden = [
    'express 30-minute delivery dispatch',
    '360° Ring Viewer',
    'Same-Day 2-Hour Delivery',
    'Warranty Assured',
    'Accredited',
    '5-Star Luxury',
    'Certified Organic',
    '100% Pure',
    'Dedicated AI engines',
    'Instant WhatsApp Ordering',
  ];
  for (const phrase of forbidden) {
    assert.ok(!templatesData.includes(phrase), `Unsupported template claim remains: ${phrase}`);
    assert.ok(!supabase.includes(phrase), `Unsupported dead-template claim remains: ${phrase}`);
  }
  assert.ok(!supabase.includes('UNUSED_OLD_TEMPLATES'), 'Historical misleading template block should be removed');
});

it('Sri Lakshmi demo storefront is fictional, labelled and non-contactable', () => {
  const surfaces = `${builder}\n${storefront}\n${businessFuture}`;
  assert.ok(businessFuture.includes('Illustrative Demo — Not a real business'));
  assert.ok(storefront.includes('Illustrative Demo — Not a real business'));
  assert.ok(storefront.includes('Phone, address, opening hours, delivery, return policy,'));
  assert.ok(storefront.includes('Sample phone (fictional — not for calls)'));
  assert.ok(storefront.includes('Sample WhatsApp (fictional — messaging disabled)'));
  assert.ok(storefront.includes('Orders, payments, messages and form submissions are disabled.'));
  assert.ok(storefront.includes('Illustrative demo: quote requests are disabled. No message was sent.'));
  assert.ok(storefront.includes('modules.whatsappOrder && tenant.whatsapp && !demoSample'));
  assert.ok(storefront.includes('seoConfig?.googleMapsUrl && !demoSample'));
  assert.ok(builder.includes('+91 00000 00000 (sample)'));
  assert.ok(!builder.includes("+91 93813 62201"));
  assert.ok(!builder.includes('919381362201'));
});

console.log('--------------------------------------------------------------------');
console.log(`RESULT: ${passed} passed, ${failed} failed`);
console.log('====================================================================');

if (failed > 0) process.exit(1);
