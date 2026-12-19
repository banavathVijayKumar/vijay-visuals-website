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
    ],
    testTimeout: 600000,
    hookTimeout: 600000,
  },
});
