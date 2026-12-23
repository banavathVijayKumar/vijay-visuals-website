// ============================================================================
// FINAL BLOCKER REMEDIATION V1 — targeted local regression assertions.
// No network, provider, database, secret, OTP, payment or Production access.
// ============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildAuthSubjectSync,
  resolveLinkedAuthSubject,
  verifiedEmailGuard,
} from '../functions/api/_auth';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const source = (relativePath: string): string =>
  fs.readFileSync(path.resolve(rootDir, relativePath), 'utf8');

let checks = 0;
const check = (name: string, fn: () => void) => {
  fn();
  checks += 1;
  console.log(`  PASS: ${name}`);
};

const createOrder = source('functions/api/razorpay/create-order.ts');
const razorpayShared = source('functions/api/razorpay/_shared.ts');
const proposalCheckout = source('functions/api/proposals/[id]/checkout.ts');
const orders = source('functions/api/orders.ts');
const shipping = source('functions/api/platform/shipping.ts');

check('RV1-01 owner PII fallbacks are absent from every payment/contact path', () => {
  for (const [name, text] of [
    ['razorpay create-order', createOrder],
    ['razorpay shared', razorpayShared],
    ['proposal checkout', proposalCheckout],
    ['orders', orders],
    ['shipping', shipping],
  ] as const) {
    assert.doesNotMatch(text, /vk66278@gmail\.com/, `${name} still has owner email fallback`);
    assert.doesNotMatch(text, /9381362201/, `${name} still has owner phone fallback`);
    assert.doesNotMatch(text, /customer@vijayvisuals\.com/, `${name} still has generic owner-domain email fallback`);
  }
});

check('RV1-02 create-order requires verified email and Owner test-mode readiness', () => {
  assert.match(createOrder, /import \{[^}]*\brequireVerifiedEmail\b[^}]*\} from '\.\.\/_auth'/);
  assert.match(createOrder, /const auth = await requireVerifiedEmail\(context\.request, context\.env\);/);
  assert.match(createOrder, /getPaymentReadiness\(context\.env\)\.readyForTestPayments/);
  assert.doesNotMatch(createOrder, /CASHFREE_/);
});

const auth = source('functions/api/_auth.ts');
check('RV1-03 verified-email guard exists and fail-closes non-verified sessions', () => {
  assert.match(auth, /export function verifiedEmailGuard\(user: AuthenticatedUser\): boolean/);
  assert.match(auth, /export async function requireVerifiedEmail\(/);
  assert.match(auth, /A verified email address is required for this action\./);
  assert.equal(verifiedEmailGuard({ emailVerified: true } as any), true);
  assert.equal(verifiedEmailGuard({ emailVerified: false } as any), false);
  assert.equal(verifiedEmailGuard({} as any), false);
});

check('AUTH-RECON-01 matching vv_users.id corrects a stale auth_subject', () => {
  assert.equal(
    resolveLinkedAuthSubject(
      {
        id: '33d01166-324a-42ea-9744-077e26fe48d5',
        auth_subject: 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9',
      },
      '33d01166-324a-42ea-9744-077e26fe48d5'
    ),
    '33d01166-324a-42ea-9744-077e26fe48d5'
  );
});

check('AUTH-RECON-02 matching auth_subject is idempotent', () => {
  assert.equal(
    resolveLinkedAuthSubject(
      {
        id: 'legacy-id',
        auth_subject: '33d01166-324a-42ea-9744-077e26fe48d5',
      },
      '33d01166-324a-42ea-9744-077e26fe48d5'
    ),
    '33d01166-324a-42ea-9744-077e26fe48d5'
  );
});

check('AUTH-RECON-03 ambiguous id/subject mismatch does not guess a new subject', () => {
  assert.equal(
    resolveLinkedAuthSubject(
      {
        id: 'legacy-id',
        auth_subject: 'old-subject',
      },
      '33d01166-324a-42ea-9744-077e26fe48d5'
    ),
    'old-subject'
  );
});

check('AUTH-RECON-04 stale id match updates only auth_subject and preserves email', () => {
  const sync = buildAuthSubjectSync(
    {
      id: '33d01166-324a-42ea-9744-077e26fe48d5',
      auth_subject: 'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9',
    },
    '33d01166-324a-42ea-9744-077e26fe48d5',
    { email: 'new-owner@example.invalid', fullName: 'New Name', role: 'admin' }
  );
  assert.doesNotMatch(sync.sql, /email =/);
  assert.deepEqual(sync.params, [
    '33d01166-324a-42ea-9744-077e26fe48d5',
    '33d01166-324a-42ea-9744-077e26fe48d5',
    'e97381a6-a2e2-45ef-9e55-0ac56f9d35f9',
  ]);
});

check('AUTH-RECON-05 current row keeps the full profile sync', () => {
  const sync = buildAuthSubjectSync(
    {
      id: 'legacy-id',
      auth_subject: '33d01166-324a-42ea-9744-077e26fe48d5',
    },
    '33d01166-324a-42ea-9744-077e26fe48d5',
    { email: 'new-owner@example.invalid', fullName: 'New Name', role: 'admin' }
  );
  assert.match(sync.sql, /email = \?/);
  assert.deepEqual(sync.params, [
    'new-owner@example.invalid',
    'New Name',
    'admin',
    '33d01166-324a-42ea-9744-077e26fe48d5',
    'legacy-id',
  ]);
});

const verify = source('functions/api/razorpay/verify.ts');
const client = source('src/lib/razorpayPreviewClient.ts');
check('RV1-04 Razorpay signature verify separates signature verification from PAID / activation state', () => {
  assert.match(verify, /verifyRazorpayPaymentSignature/);
  assert.match(verify, /entitlement:\s*'unchanged'/);
  assert.match(verify, /PAID status requires a verified Razorpay webhook\./);
  assert.match(client, /export interface RazorpayVerifyResult/);
  assert.match(client, /RAZORPAY_EXPECTED_KEY_PREFIX = 'rzp_test_'/);
});

const config = source('functions/api/payments/config.ts');
check('RV1-05 RiskShield is reported honestly as not activated', () => {
  assert.match(config, /riskShield:/);
  assert.match(config, /enabled: false/);
  assert.match(config, /terms: 'UNKNOWN'/);
  assert.match(config, /activation: 'not_activated'/);
  assert.match(config, /ownerDecisionRequired: true/);
});

const webhook = source('functions/api/webhooks/razorpay.ts');
const tenantAccess = source('functions/api/_tenantAccess.ts');
const commerce = source('functions/api/platform/commerce.ts');
check('RV1-06 seller refund finalization and Razorpay webhook signature verification remain fail-closed', () => {
  assert.match(webhook, /verifyRazorpayWebhookSignature/);
  assert.match(webhook, /payment_webhook_events/);
  assert.match(tenantAccess, /flowType\?: 'platform_payment' \| 'seller_order'/);
  assert.match(tenantAccess, /storeOrderId\?: number \| null/);
  assert.match(tenantAccess, /razorpay_storefront_refund_finalized/);
  assert.match(commerce, /storeOrderId: order\.id/);
});

const staff = source('functions/api/tenants/[tenantId]/staff.ts');
check('RV1-07 business_staff cannot add staff under the default policy', () => {
  assert.match(staff, /const access = await requireTenantOwnerAccess\(env, auth\.user, params\.tenantId, \[\s*'business_owner',\s*'business_manager',\s*\]\)/);
  assert.doesNotMatch(
    staff,
    /requireTenantOwnerAccess\(env, auth\.user, params\.tenantId, \[\s*'business_owner',\s*'business_manager',\s*'business_staff',/
  );
});

const checkoutUiFiles = [
  'src/components/StudioLanding.tsx',
  'src/components/WebsiteBuilder.tsx',
  'src/components/DashboardsHub.tsx',
  'src/components/OwnerOperationsSuite.tsx',
  // TemplateMarketplace intentionally hands off to TemplateSalesPage, which
  // owns the Razorpay Test checkout. It must not mount a second checkout.
] as const;
check('RV1-08 UI gates activation state and never claims payment alone is success', () => {
  const razorpayCheckout = source('src/components/RazorpayTestCheckout.tsx');
  assert.match(razorpayCheckout, /verified_pending/);
  assert.match(razorpayCheckout, /Entitlement is activated only by the verified server webhook\./);
  for (const file of checkoutUiFiles) {
    const text = source(file);
    assert.match(text, /RazorpayTestCheckout/, `${file} missing RazorpayTestCheckout`);
  }
  const storefront = source('src/components/StorefrontView.tsx');
  assert.match(storefront, /Seller-owned online checkout is disabled/);
  const purchaseGuide = source('src/components/PackagePurchaseGuide.tsx');
  // Checkout readiness is fetched from the shared readiness endpoint and enforced via host-aware gate.
  assert.match(purchaseGuide, /isCheckoutEnabledForHost\(paymentReadiness\)/);
  assert.match(purchaseGuide, /PACKAGE_CHECKOUT_BLOCKED_NOTICE/);
});

const adminRole = source('functions/api/admin/users/[id]/role.ts');
const adminPlans = source('functions/api/admin/plans/[id].ts');
const adminOverview = source('functions/api/admin/overview.ts');
const tenantMapper = source('functions/api/_tenantMapper.ts');
const middleware = source('src/middleware/auth.ts');
check('RV1-09 role mutation IDs are stable and tenant payloads stay white-label', () => {
  assert.match(adminRole, /WHERE id = \?/);
  assert.doesNotMatch(adminRole, /listed\.results\?\.\[id - 1\]/);
  assert.match(adminPlans, /WHERE code = \?/);
  assert.doesNotMatch(adminPlans, /listed\.results\?\.\[id - 1\]/);
  assert.doesNotMatch(tenantMapper, /razorpayOnlineReady/);
  assert.match(adminOverview, /delete \(mappedTenant as unknown as Record<string, unknown>\)\.razorpayOnlineReady/);
  assert.match(middleware, /\/auth\/v1\/user/);
  assert.doesNotMatch(middleware, /firebase-admin|verifyIdToken/);
});

console.log(`\nREMEDIATION V1 GUARDS: ${checks} checks PASSED`);
