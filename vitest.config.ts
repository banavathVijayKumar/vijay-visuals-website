import { defineConfig } from 'vitest/config';

// Scoped to the two Vitest-native suites only. All other scripts/test-*.ts
// suites are plain tsx scripts and are run directly with `npx tsx`.
export default defineConfig({
  test: {
    include: [
      'scripts/test-registration-load.ts',
      'scripts/test-special-customers.test.ts',
      'scripts/test-saas-security.test.ts',
    ],
    testTimeout: 600000,
    hookTimeout: 600000,
  },
});
