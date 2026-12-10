// Automated, credential-free Preview verification.
// Checks the public marketplace across mobile/tablet/desktop widths plus
// key routes and API health. No login, OTP, payment, DB or deploy actions.
//
// Usage:
//   PREVIEW_URL=https://... node scripts/verify-preview-responsive.mjs
//   WIDTHS=360,390,768,1280 node scripts/verify-preview-responsive.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.PREVIEW_URL || 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev').replace(/\/$/, '');
const WIDTHS = (process.env.WIDTHS || '360,390,768,1280').split(',').map((w) => Number(w.trim())).filter(Boolean);
const OUT_DIR = path.join(process.cwd(), 'reports', 'preview-responsive');
fs.mkdirSync(OUT_DIR, { recursive: true });

const failures = [];
const checks = [];
const record = (name, ok, detail) => {
  checks.push({ name, ok, detail });
  if (!ok) failures.push({ name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${detail ? ` :: ${detail}` : ''}`);
};

const browser = await chromium.launch({ headless: true });

try {
  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const consoleErrors = [];
    const failedRequests = [];
    const httpErrors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('requestfailed', (req) => failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText || 'unknown'}`));
    page.on('response', (res) => { if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`); });

    await page.goto(`${BASE}/templates`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const loaded = await page
      .waitForFunction(() => /Showing\s+49\s+of\s+49\s+templates/.test(document.body.innerText), null, { timeout: 45000 })
      .then(() => true)
      .catch(() => false);

    const data = await page.evaluate(() => ({
      articles: document.querySelectorAll('article').length,
      showing: (document.body.innerText.match(/Showing[^\n]*templates[^\n]*/i) || [''])[0],
      header: (document.body.innerText.match(/\d+ free \+ \d+ premium[^\n]*/i) || [''])[0],
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    await page.screenshot({ path: path.join(OUT_DIR, `templates-${width}.png`), fullPage: true });

    record(`templates@${width}: loaded 49 templates`, loaded, data.showing);
    record(`templates@${width}: card count >= 49`, data.articles >= 49, `articles=${data.articles}`);
    record(`templates@${width}: no horizontal overflow`, !data.overflow, `scroll=${data.scrollWidth} client=${data.clientWidth}`);
    record(`templates@${width}: no console errors`, consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
    record(`templates@${width}: no failed requests`, failedRequests.length === 0, failedRequests.slice(0, 3).join(' | '));
    record(`templates@${width}: no HTTP 4xx/5xx`, httpErrors.length === 0, httpErrors.slice(0, 3).join(' | '));

    await context.close();
  }

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  const routes = [
    { path: '/', expect: /VIJAY|Visuals/i, name: 'homepage' },
    { path: '/template/grocery-store', expect: /Grocery|Sri Krishna|Kirana/i, name: 'template detail' },
    { path: '/categories', expect: /Categor/i, name: 'categories' },
    { path: '/packages', expect: /₹2,999|₹7,999|₹14,999/, name: 'packages' },
    { path: '/privacy', expect: /Privacy Policy/i, name: 'privacy policy' },
    { path: '/terms', expect: /Terms of Service/i, name: 'terms policy' },
    { path: '/refund', expect: /Refund, Cancellation/i, name: 'refund policy' },
    { path: '/shipping', expect: /Shipping Policy/i, name: 'shipping policy' },
    { path: '/cancellation', expect: /Refund, Cancellation/i, name: 'cancellation policy' },
    { path: '/templates', expect: /49 of 49 templates/i, name: 'templates' },
    { path: '/template-sales/photography-studio', expect: /Photography|photography/i, name: 'template sales' },
    { path: '/marketplace', expect: /Storefront|Marketplace|Live Business/i, name: 'storefronts' },
  ];

  for (const route of routes) {
    const errors = [];
    const httpErrors = [];
    page.removeAllListeners('console');
    page.removeAllListeners('response');
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('response', (res) => { if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`); });
    const res = await page.goto(`${BASE}${route.path}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(1200);
    const text = await page.evaluate(() => document.body.innerText);
    record(`${route.name} HTTP 200`, res?.status() === 200, `status=${res?.status()}`);
    record(`${route.name} content`, route.expect.test(text), `matched=${route.expect}`);
    record(`${route.name} no console errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
    record(`${route.name} no HTTP 4xx/5xx`, httpErrors.length === 0, httpErrors.slice(0, 3).join(' | '));
  }

  // Refund policy must stay honest about its draft/approval state.
  await page.goto(`${BASE}/refund`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(800);
  const refundText = await page.evaluate(() => document.body.innerText);
  record('refund policy states draft status', /Draft|pending Owner approval/i.test(refundText), '');
  record('refund policy retains proposed disclaimer', /This is a proposed policy/i.test(refundText), '');

  // Health + payment readiness + catalogue APIs.
  const apiChecks = [
    { path: '/api/health', test: (b) => b.status === 'online' },
    { path: '/api/razorpay/config', test: (b) => b.mode === 'test' && String(b.keyIdPrefix).startsWith('rzp_test_') && b.available === true },
    { path: '/api/platform/pricing/templates', test: (b) => Array.isArray(b.templates) && b.templates.filter((t) => t.active).length === 13 },
    { path: '/api/platform/pricing/packages', test: (b) => Array.isArray(b.packages) && b.packages.filter((p) => String(p.code).startsWith('tpl-') && p.active && p.code !== 'tpl-premium-portfolio-37').length === 36 },
  ];
  for (const api of apiChecks) {
    const res = await context.request.get(`${BASE}${api.path}`);
    let body = null;
    try { body = await res.json(); } catch {}
    record(`API ${api.path}`, res.status() === 200 && !!body && api.test(body), `status=${res.status()}`);
  }

  // Premium detail modal must actually open and render its sample preview.
  for (const width of [360, 1280]) {
    const modalContext = await browser.newContext({ viewport: { width, height: 900 } });
    const modalPage = await modalContext.newPage();
    const modalErrors = [];
    modalPage.on('console', (msg) => { if (msg.type() === 'error') modalErrors.push(msg.text()); });
    await modalPage.goto(`${BASE}/templates`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await modalPage
      .waitForFunction(() => /Showing\s+49\s+of\s+49\s+templates/.test(document.body.innerText), null, { timeout: 45000 })
      .catch(() => {});
    const trigger = modalPage.locator('[data-testid="template-detail-open"]').first();
    const triggerCount = await trigger.count();
    let opened = false;
    if (triggerCount > 0) {
      await trigger.click();
      opened = await modalPage
        .waitForSelector('[role="dialog"][aria-modal="true"][data-template-id]', { timeout: 10000 })
        .then(() => true)
        .catch(() => false);
    }
    const modal = await modalPage.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"][data-template-id]');
      if (!dialog) return null;
      return {
        templateId: dialog.getAttribute('data-template-id') || '',
        preview: Boolean(dialog.querySelector('[data-testid="template-detail-preview"]')),
        sampleCards: dialog.querySelectorAll('[data-testid="sample-item-card"]').length,
        hasSalesLink: /Go to Sales Page/i.test(dialog.textContent || ''),
        overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      };
    });
    record(`premium@${width}: detail trigger present`, triggerCount > 0, `count=${triggerCount}`);
    record(`premium@${width}: detail modal opens`, opened, '');
    record(`premium@${width}: modal resolves catalogue slug`, !!modal && !modal.templateId.startsWith('tpl-'), modal?.templateId || 'none');
    record(`premium@${width}: sample preview renders`, !!modal?.preview && modal.sampleCards === 3, `preview=${modal?.preview} cards=${modal?.sampleCards}`);
    record(`premium@${width}: sales-page handoff visible`, !!modal?.hasSalesLink, '');
    record(`premium@${width}: no modal horizontal overflow`, !!modal && modal.overflow <= 2, `overflow=${modal?.overflow}`);
    record(`premium@${width}: no console errors`, modalErrors.length === 0, modalErrors.slice(0, 3).join(' | '));
    await modalContext.close();
  }

  await context.close();
} finally {
  await browser.close();
}

const summary = {
  baseUrl: BASE,
  widths: WIDTHS,
  generatedAt: new Date().toISOString(),
  total: checks.length,
  passed: checks.length - failures.length,
  failed: failures.length,
  failures,
};
fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify({ summary, checks }, null, 2));
console.log(`\n${summary.passed}/${summary.total} checks passed, ${summary.failed} failed`);
if (failures.length) process.exitCode = 1;
