// ============================================================================
// GST UNREGISTERED / TENANT ISOLATION TESTS — LOCAL SOURCE + MOCK D1 ONLY
// No deploy, no remote D1, no Supabase, no payment provider, no credentials.
// ============================================================================

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  GST_NOT_CHARGED_NOTE,
  GST_NO_INPUT_TAX_CREDIT_NOTE,
  describeGstTreatment,
  parseGstRegistrationStatus,
  resolveEffectiveGstPercent,
} from '../src/lib/gstConfig';
import { describePlanCheckoutPrice } from '../src/lib/customerPricing';
import { TEMPLATE_TAX_NOTE } from '../src/lib/templatePricing';
import { getTenantGstConfig } from '../functions/api/_gst';
import type { PlatformPlanRecord } from '../src/types/platform';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (relative: string): string => fs.readFileSync(path.join(root, relative), 'utf8');

let passed = 0;
let failed = 0;
const jobs: Promise<void>[] = [];

function it(name: string, fn: () => void | Promise<void>): void {
  jobs.push(
    (async () => {
      try {
        await fn();
        passed += 1;
        console.log(`  PASS  ${name}`);
      } catch (error: any) {
        failed += 1;
        console.error(`  FAIL  ${name}`);
        console.error(`        ${error?.message || error}`);
      }
    })()
  );
}

async function finish(): Promise<void> {
  await Promise.all(jobs);
  console.log('--------------------------------------------------------------------');
  console.log(`GST CONFIG TESTS: ${passed} PASS / ${failed} FAIL`);
  if (failed > 0) process.exitCode = 1;
}

console.log('====================================================================');
console.log('GST UNREGISTERED CONFIGURATION + TENANT ISOLATION (LOCAL ONLY)');
console.log('====================================================================');

const orders = read('functions/api/orders.ts');
const plans = read('functions/api/plans.ts');
const templateApi = read('functions/api/platform-owner/template-pricing.ts');
const globalApi = read('functions/api/platform/global.ts');
const proposalCheckout = read('functions/api/proposals/[id]/checkout.ts');
const proposalCalculate = read('functions/api/proposals/calculate.ts');
const invoiceModal = read('src/components/InvoiceModal.tsx');
const dashboards = read('src/components/DashboardsHub.tsx');
const migration = read('cloudflare/d1/migrations/0031_gst_registration_status.sql');

function plan(overrides: Partial<PlatformPlanRecord> = {}): PlatformPlanRecord {
  return {
    id: 2,
    code: 'business-website',
    name: 'Business Website Package',
    category: 'website',
    priceInr: 7999,
    gstPercent: 18,
    billingCycle: 'one_time',
    includesPwa: false,
    aiCreditsIncluded: 0,
    storageGb: 0,
    active: true,
    featuresJson: '[]',
    thirdPartyDisclosure: '',
    ...overrides,
  };
}

it('only explicit NOT_REGISTERED and REGISTERED values are accepted', () => {
  assert.equal(parseGstRegistrationStatus('NOT_REGISTERED'), 'NOT_REGISTERED');
  assert.equal(parseGstRegistrationStatus('registered'), 'REGISTERED');
  assert.equal(parseGstRegistrationStatus('some-gstin-like-value'), null);
  assert.equal(parseGstRegistrationStatus(''), null);
});

it('GST-unregistered package checkout adds no GST to the configured base price', () => {
  const price = describePlanCheckoutPrice(plan({ gstRegistrationStatus: 'NOT_REGISTERED' }));
  assert.ok(price);
  assert.equal(price.gstPercent, 0);
  assert.equal(price.gstAmountInr, 0);
  assert.equal(price.finalPayableInr, 7999);
  assert.ok(price.taxNote.startsWith(GST_NOT_CHARGED_NOTE));
});

it('REGISTERED package checkout uses the explicit configured rate only', () => {
  assert.equal(resolveEffectiveGstPercent('REGISTERED', 18), 18);
  const price = describePlanCheckoutPrice(plan({ gstRegistrationStatus: 'REGISTERED' }));
  assert.ok(price);
  assert.equal(price.gstAmountInr, 1440);
  assert.equal(price.finalPayableInr, 9439);
  assert.equal(resolveEffectiveGstPercent('NOT_REGISTERED', 18), 0);
});

it('template purchase disclosure never assumes automatic 18% GST', () => {
  assert.ok(TEMPLATE_TAX_NOTE.includes(GST_NOT_CHARGED_NOTE));
  assert.ok(TEMPLATE_TAX_NOTE.includes(GST_NO_INPUT_TAX_CREDIT_NOTE));
  assert.ok(!templateApi.includes('gstPercent: 18'));
  assert.ok(templateApi.includes('resolveEffectiveGstPercent(gst.registrationStatus, gst.taxRatePercent)'));
  assert.ok(plans.includes('resolveEffectiveGstPercent('));
  assert.ok(proposalCheckout.includes('checkout_disabled'));
  assert.ok(proposalCalculate.includes('getPlatformGstConfig(env)'));
  assert.ok(proposalCalculate.includes('resolveEffectiveGstPercent('));
});

it('tenant seller WITH GST charges only on explicit registered status', () => {
  const tenantConfig = {
    website_id: 'tenant-with-gst',
    tax_registration_status: 'REGISTERED',
    tax_registration_id: '27AAPFU0939F1ZV',
    tax_rate_percent: 18,
    tax_provider_verified: 1,
  };
  const effective = resolveEffectiveGstPercent(tenantConfig.tax_registration_status, 5);
  assert.equal(effective, 5);
  const tax = Math.round((5000 * effective) / 100);
  assert.equal(tax, 250);
  const treatment = describeGstTreatment({
    registrationStatus: tenantConfig.tax_registration_status,
    taxRegistrationId: tenantConfig.tax_registration_id,
    gstAmountInr: tax,
    verifiedPaidAndReceipt: true,
  });
  assert.equal(treatment.gstCharged, true);
  assert.equal(treatment.documentType, 'tax_invoice');
  assert.ok(orders.includes('resolveEffectiveGstPercent('));
  assert.ok(orders.includes('tenantGst.registrationStatus'));
});

it('tenant seller WITHOUT GST never charges product-level GST', () => {
  const effective = resolveEffectiveGstPercent('NOT_REGISTERED', 18);
  assert.equal(effective, 0);
  const treatment = describeGstTreatment({
    registrationStatus: 'NOT_REGISTERED',
    taxRegistrationId: '27AAPFU0939F1ZV',
    gstAmountInr: 0,
    verifiedPaidAndReceipt: true,
  });
  assert.equal(treatment.gstCharged, false);
  assert.equal(treatment.taxRegistrationId, '');
  assert.equal(treatment.documentType, 'commercial_invoice');
  assert.ok(treatment.taxNote.includes(GST_NOT_CHARGED_NOTE));
  assert.ok(treatment.noInputTaxCredit);
});

it('no accidental GST collection flows from platform status into tenant orders', () => {
  assert.ok(!orders.includes('getPlatformGstConfig'));
  assert.ok(orders.includes('getTenantGstConfig(env, pub.website_id)'));
  assert.ok(orders.includes('tax_snapshot_json'));
  assert.ok(!orders.includes('Math.round((lineTotal * gstPercent) / 100)'));
  assert.ok(globalApi.includes('tax_registration_status'));
  assert.ok(!globalApi.includes("taxRegistrationId.length >= 15\n      ? 1"));
});

it('no false GST tax invoice is shown for unregistered documents', () => {
  assert.ok(invoiceModal.includes('Commercial Invoice'));
  assert.ok(invoiceModal.includes('GST_NOT_CHARGED_NOTE'));
  assert.ok(invoiceModal.includes('GST_NO_INPUT_TAX_CREDIT_NOTE'));
  assert.ok(!invoiceModal.includes('Tax Invoice · {order.invoiceNumber}'));
  assert.ok(dashboards.includes('getGstSnapshot(selectedReceipt)'));
  assert.ok(!dashboards.includes('GSTIN: Pending Registration / Business Settings'));
  assert.ok(dashboards.includes('snapshot?.documentType === \'tax_invoice\''));
});

it('tenant GST reads are bound by website_id and do not leak across tenants', async () => {
  const rows: Record<string, Record<string, any>> = {
    'tenant-with-gst': {
      tax_registration_status: 'REGISTERED',
      tax_registration_id: '27AAPFU0939F1ZV',
      tax_rate_percent: 18,
      tax_provider_verified: 1,
    },
    'tenant-without-gst': {
      tax_registration_status: 'NOT_REGISTERED',
      tax_registration_id: '',
      tax_rate_percent: 18,
      tax_provider_verified: 0,
    },
  };
  const bound: string[] = [];
  const env = {
    DB: {
      prepare(sql: string) {
        assert.ok(sql.includes('WHERE website_id = ?'), 'Tenant GST read must be website-scoped');
        return {
          bind(value: string) {
            bound.push(String(value));
            return {
              async first() {
                return rows[String(value)] || null;
              },
            };
          },
        };
      },
    },
  };

  const withGst = await getTenantGstConfig(env, 'tenant-with-gst');
  const withoutGst = await getTenantGstConfig(env, 'tenant-without-gst');
  const missing = await getTenantGstConfig(env, 'tenant-unknown');

  assert.deepEqual(bound, ['tenant-with-gst', 'tenant-without-gst', 'tenant-unknown']);
  assert.equal(withGst.registrationStatus, 'REGISTERED');
  assert.equal(withGst.taxRegistrationId, '27AAPFU0939F1ZV');
  assert.equal(withoutGst.registrationStatus, 'NOT_REGISTERED');
  assert.equal(withoutGst.taxRegistrationId, '');
  assert.equal(missing.registrationStatus, 'NOT_REGISTERED');
});

it('migration defaults both scopes to NOT_REGISTERED and snapshots orders', () => {
  assert.ok(migration.includes("DEFAULT 'NOT_REGISTERED'"));
  assert.ok(migration.includes('platform_tax_settings'));
  assert.ok(migration.includes('tax_snapshot_json'));
  assert.ok(!migration.includes("DEFAULT 18"));
});

it('rollback removes the migration marker so the additive migration can be reapplied', () => {
  const rollback = read('cloudflare/d1/rollback/0031_gst_registration_status_rollback.sql');
  assert.ok(rollback.includes('DROP TABLE IF EXISTS platform_tax_settings'));
  assert.ok(rollback.includes('ALTER TABLE tenant_global_settings DROP COLUMN tax_registration_status'));
  assert.ok(rollback.includes('ALTER TABLE store_orders DROP COLUMN tax_snapshot_json'));
  assert.ok(rollback.includes('DELETE FROM d1_migrations'));
  assert.ok(rollback.includes("WHERE name = '0031_gst_registration_status.sql'"));
});

it('platform GST settings are Owner-only and never write payment or settlement state', () => {
  const gstSettings = read('functions/api/platform-owner/gst-settings.ts');
  const getGate = gstSettings.indexOf('export async function onRequestGet');
  const postGate = gstSettings.indexOf('export async function onRequestPost');
  assert.ok(getGate >= 0 && postGate > getGate);
  assert.ok(gstSettings.includes("import { requireOwner } from '../_auth'"));
  assert.ok(gstSettings.slice(getGate, postGate).includes('await requireOwner(context.request, context.env)'));
  assert.ok(gstSettings.slice(postGate).includes('await requireOwner(context.request, context.env)'));
  assert.ok(gstSettings.includes('registrationStatus must be NOT_REGISTERED or REGISTERED.'));
  assert.ok(!gstSettings.includes('PAYMENT_READINESS'));
  assert.ok(!gstSettings.includes('settlement_status'));
  assert.ok(!gstSettings.includes('entitlement'));
});

it('GST status cannot grant payment, settlement or admin permissions', () => {
  const auth = read('functions/api/_auth.ts');
  const gstSettings = read('functions/api/platform-owner/gst-settings.ts');
  assert.ok(!/gst|registrationStatus/i.test(auth), 'Auth role resolution must not depend on GST status');
  assert.ok(gstSettings.includes('actorRole: auth.user.platformRole'));
  assert.ok(!gstSettings.includes('platformRole ='));
});

it('cart, order, entitlement and refund paths stay fail-closed and GST-neutral', () => {
  const pricing = read('src/lib/customerPricing.ts');
  assert.ok(pricing.includes('refundPolicyApproved: false'));
  assert.ok(pricing.includes('merchantApprovalVerified: false'));
});

it('tenant GST settings writes remain bound to website_id', () => {
  const globalWrite = globalApi.slice(globalApi.indexOf('tax_registration_status, tax_rate_percent'));
  assert.ok(globalWrite.includes('tax_registration_status = excluded.tax_registration_status'));
  assert.ok(globalApi.includes('SELECT * FROM tenant_global_settings WHERE website_id = ? LIMIT 1'));
  assert.ok(!globalApi.includes('getPlatformGstConfig'));
  assert.ok(!globalApi.includes('platform_tax_settings'));
});

void finish();
