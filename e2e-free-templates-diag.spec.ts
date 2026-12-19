import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PREVIEW_URL || 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev';

test.describe('VIJAY VISUALS Free Templates Full Diagnostic', () => {
  test('Capture all requests and console', async ({ page }) => {
    const consoleMessages: string[] = [];
    const allRequests: { method: string; url: string }[] = [];
    const allResponses: { url: string; status: number; body: string }[] = [];
    const requestFailures: { url: string; error: string }[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('request', (req) => {
      allRequests.push({ method: req.method(), url: req.url() });
    });
    page.on('response', async (res) => {
      const url = res.url();
      let body = '';
      try { body = await res.text(); } catch {}
      allResponses.push({ url, status: res.status(), body: body.substring(0, 300) });
    });
    page.on('requestfailed', (req) => {
      requestFailures.push({ url: req.url(), error: req.failure()?.errorText || 'unknown' });
    });

    await page.goto(`${BASE_URL}/templates`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(5000);

    // Log everything
    console.log('\n===== PAGE ERRORS =====');
    pageErrors.forEach(e => console.log(e));
    console.log('\n===== CONSOLE MESSAGES =====');
    consoleMessages.forEach(m => console.log(m));
    console.log('\n===== ALL REQUESTS =====');
    allRequests.forEach(r => console.log(`${r.method} ${r.url}`));
    console.log('\n===== API RESPONSES =====');
    allResponses.filter(r => r.url.includes('/api/')).forEach(r => {
      console.log(`URL: ${r.url}`);
      console.log(`Status: ${r.status}`);
      console.log(`Body: ${r.body}`);
      console.log('---');
    });
    console.log('\n===== REQUEST FAILURES =====');
    requestFailures.forEach(f => console.log(`${f.url}: ${f.error}`));
    console.log('\n===== PAGE TEXT =====');
    const showingText = await page.getByText(/Showing \d+ of \d+ templates/i).textContent().catch(() => 'NOT FOUND');
    console.log('Showing text:', showingText);
    const articles = await page.locator('article').count();
    console.log('Article count:', articles);

    await page.screenshot({ path: 'e2e-screenshots/diag-full.png', fullPage: true });
  });
});
