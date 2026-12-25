import { defineConfig } from 'vitest/config';

// Scoped to the two Vitest-native suites only. All other scripts/test-*.ts
// suites are plain tsx scripts and are run directly with `npx tsx`.
export default defineConfig({
  test: {
    include: [
      'scripts/test-registration-load.ts',
      'scripts/test-special-customers.test.ts',
      'scripts/test-saas-security.test.ts',
      'scripts/test-saas-entitlement-resolver.test.ts',
      'scripts/test-saas-subscription-ui.test.ts',
      'scripts/test-auth-recovery.test.ts',
      'scripts/test-preview-supabase-routing.test.ts',
      'scripts/test-saas-e2e.test.ts',
      'scripts/test-api-auth-mechanism.test.ts',
      'scripts/test-saas-module-enable-buttons.test.ts',
      'scripts/test-saas-subscription-checkout.test.ts',
      'scripts/test-saas-trial-grant.test.ts',
      'scripts/test-saas-price-config-admin.test.ts',
      'scripts/test-saas-demo-bookings-interests.test.ts',
      'scripts/test-auth-modal-reset-routing.test.ts',
      'scripts/test-auth-reset-complete-chain.test.ts',
      'scripts/test-demo-booking-validation.test.ts',
      'scripts/test-hosting-section.test.ts',
      'scripts/test-owner-login-flow.test.ts',
      'scripts/test-saas-free-entitlement.test.ts',
      'scripts/test-banner-slider-resilience.test.tsx',
      'scripts/test-moduleconfigs-vcard-resilience.test.ts',
      'scripts/test-owner-complimentary-grants.test.ts',
      'scripts/test-owner-offline-payments.test.ts',
      'scripts/test-production-recovery-link-e2e.test.ts',
      'scripts/test-customer-dashboard-and-50-templates.test.ts',
      'scripts/test-owner-reseller-crm.test.ts',
      'scripts/test-template-marketplace-sales-readiness.test.ts',
      'scripts/test-guest-draft-and-demo-cart-a11y.test.tsx',
    ],
    testTimeout: 600000,
    hookTimeout: 600000,
  },
});
