import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PREVIEW_URL || 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';

test.describe('VIJAY VISUALS Customer E2E', () => {
  test('Full customer journey', async ({ page }) => {
    // Step 1: Open homepage
    await page.goto(BASE_URL);
    await expect(page).toHaveTitle(/VIJAY|Visuals/i);
    await page.screenshot({ path: 'e2e-screenshots/01-homepage.png', fullPage: true });

    // Step 2: Open auth modal — find Sign In / Register button
    const authButton = page.getByRole('button', { name: /sign in|register|login/i }).first();
    await expect(authButton).toBeVisible({ timeout: 10_000 });
    await authButton.click();
    await page.waitForSelector('#vv-auth-modal', { timeout: 10_000 });
    await page.screenshot({ path: 'e2e-screenshots/02-auth-modal.png' });

    // Switch to register mode if not already
    const registerTab = page.getByRole('button', { name: /register|create account|sign up/i });
    if (await registerTab.count() > 0) {
      await registerTab.first().click();
      await page.waitForTimeout(500);
    }

    // Fill registration form using placeholder-based locators
    await page.locator('input[placeholder="Your name"]').fill('E2E Test Customer');
    await page.locator('#auth-email-signin').fill(process.env.TEST_CUSTOMER_EMAIL || '');
    await page.locator('input[placeholder="+91 mobile number"]').fill('9876543210');
    await page.locator('input[placeholder="At least 6 characters"]').fill(process.env.TEST_CUSTOMER_PASSWORD || '');

    await page.screenshot({ path: 'e2e-screenshots/03-registration-filled.png' });

    // Submit registration
    await page.getByRole('button', { name: /send 6-digit verification code/i }).click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'e2e-screenshots/04-otp-sent.png' });

    // Pause for manual OTP entry
    console.log('\n========================================');
    console.log('MANUAL STEP: Enter the 6-digit OTP sent to your email.');
    console.log('The browser is paused. Enter OTP in the UI, then resume.');
    console.log('========================================\n');
    await page.pause();

    // After OTP verification
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'e2e-screenshots/05-post-otp.png', fullPage: true });

    // Step 3: Template marketplace
    await page.goto(`${BASE_URL}/templates`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e-screenshots/06-marketplace.png', fullPage: true });

    // Step 4: Razorpay config check
    const rzpConfig = await page.request.get(`${BASE_URL}/api/razorpay/config`);
    const rzpBody = await rzpConfig.json();
    console.log('Razorpay config:', JSON.stringify(rzpBody));
    expect(rzpConfig.status()).toBe(200);
    expect(rzpBody.mode).toBe('test');
    expect(rzpBody.keyIdPrefix).toBe('rzp_test_');

    // Step 5: Customer dashboard
    await page.goto(`${BASE_URL}/customer-dashboard`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e-screenshots/07-dashboard.png', fullPage: true });

    // Step 6: Health check
    const health = await page.request.get(`${BASE_URL}/api/health`);
    const healthBody = await health.json();
    console.log('Health:', JSON.stringify(healthBody));
    expect(health.status()).toBe(200);
    expect(healthBody.status).toBe('online');
  });
});
