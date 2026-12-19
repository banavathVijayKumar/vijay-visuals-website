import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PREVIEW_URL || 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';

test.describe('VIJAY VISUALS Customer E2E - Razorpay', () => {
  test('Template selection + package + Razorpay Test Mode', async ({ page }) => {
    // Assume already logged in from previous run (session persisted)
    // If not, uncomment the login block below
    /*
    await page.goto(BASE_URL);
    const authButton = page.getByRole('button', { name: /sign in|register|login/i }).first();
    await authButton.click();
    await page.waitForSelector('#vv-auth-modal');
    await page.locator('#auth-email-signin').fill(process.env.TEST_CUSTOMER_EMAIL || '');
    await page.locator('input[placeholder="At least 6 characters"]').fill(process.env.TEST_CUSTOMER_PASSWORD || '');
    await page.getByRole('button', { name: /sign in|login/i }).click();
    await page.waitForTimeout(2000);
    */

    // Step 1: Template marketplace
    await page.goto(`${BASE_URL}/templates`);
    await page.waitForLoadState('networkidle');
    // Wait for templates to actually render
    await expect(page.getByText(/Showing \d+ of \d+ templates/i)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: 'e2e-screenshots/rzp-01-marketplace.png', fullPage: true });

    // Verify template count from the "Showing X of Y" text
    const showingText = await page.getByText(/Showing \d+ of \d+ templates/i).textContent();
    console.log('Template display text:', showingText);
    const match = showingText?.match(/Showing (\d+) of (\d+) templates/);
    const displayedCount = match ? parseInt(match[1]) : 0;
    const totalCount = match ? parseInt(match[2]) : 0;
    console.log('Displayed:', displayedCount, 'Total:', totalCount);
    expect(totalCount).toBeGreaterThanOrEqual(36);

    // Count template cards (article elements)
    const articles = page.locator('article');
    const articleCount = await articles.count();
    console.log('Template article cards found:', articleCount);
    expect(articleCount).toBeGreaterThanOrEqual(36);

    // Step 2: Select first premium template (first article card)
    const firstCard = articles.first();
    await expect(firstCard).toBeVisible();
    await firstCard.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'e2e-screenshots/rzp-02-template-selected.png', fullPage: true });

    // Step 3: Razorpay config verification
    const rzpConfig = await page.request.get(`${BASE_URL}/api/razorpay/config`);
    const rzpBody = await rzpConfig.json();
    console.log('Razorpay config:', JSON.stringify(rzpBody));
    expect(rzpConfig.status()).toBe(200);
    expect(rzpBody.mode).toBe('test');
    expect(rzpBody.keyIdPrefix).toBe('rzp_test_');
    expect(rzpBody.available).toBe(true);

    // Step 4: Health check
    const health = await page.request.get(`${BASE_URL}/api/health`);
    const healthBody = await health.json();
    expect(health.status()).toBe(200);
    expect(healthBody.status).toBe('online');

    // Step 5: Customer dashboard
    await page.goto(`${BASE_URL}/customer-dashboard`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e-screenshots/rzp-03-dashboard.png', fullPage: true });

    console.log('\n========================================');
    console.log('MANUAL STEP: Complete Razorpay Test Mode checkout in the browser.');
    console.log('Use test card: 4111 1111 1111 1111, CVV: 123, any future expiry.');
    console.log('The browser is paused. Complete payment, then resume.');
    console.log('========================================\n');
    await page.pause();

    // After payment completion
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'e2e-screenshots/rzp-04-post-payment.png', fullPage: true });

    // Verify dashboard reflects entitlement
    await page.goto(`${BASE_URL}/customer-dashboard`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'e2e-screenshots/rzp-05-dashboard-after.png', fullPage: true });
  });
});
