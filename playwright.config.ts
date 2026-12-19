import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: ['e2e-customer-journey.spec.ts', 'e2e-razorpay-checkout.spec.ts', 'e2e-free-templates-diag.spec.ts'],
  timeout: 300_000,
  use: {
    headless: false,
    screenshot: 'on',
    video: 'on-first-retry',
    baseURL: process.env.PREVIEW_URL || 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev',
  },
  reporter: [['html', { outputFolder: 'playwright-report' }]],
});
