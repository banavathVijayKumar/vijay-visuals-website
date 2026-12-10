// Visual QA harness for all 36 template detail previews.
// Drives a local headless Chrome over CDP against the deployed Preview by
// default (read-only). No deploy, DB write, payment, login or external action.
// Override the target with QA_BASE_URL and the viewport list with QA_WIDTHS.
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getTemplateVisual } from '../src/lib/templateVisuals.ts';

const PREVIEW_MARKETPLACE = 'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/marketplace';
const BASE_URL = process.env.QA_BASE_URL || PREVIEW_MARKETPLACE;
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = Number(process.env.QA_CDP_PORT || 9333);
const WIDTHS = (process.env.QA_WIDTHS || '360,375,390,768,1280')
  .split(',')
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isFinite(value) && value > 0);
const HEIGHT = 900;
const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'reports', 'visual-evidence');
const SUMMARY_PATH = path.join(ROOT, 'reports', 'template-visual-qa-results.json');
const PROFILE_DIR = path.join(os.tmpdir(), `vv-template-visual-qa-${Date.now()}`);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const entry = this.pending.get(message.id);
        if (!entry) return;
        this.pending.delete(message.id);
        if (message.error) entry.reject(new Error(`${message.error.code}: ${message.error.message}`));
        else entry.resolve(message.result);
        return;
      }
      if (message.method) this.events.push({ at: Date.now(), method: message.method, params: message.params || {} });
    });
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new CDP(ws);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.ws.close();
  }
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || 'Runtime.evaluate failed');
  }
  return result.result.value;
}

async function waitFor(cdp, expression, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await evaluate(cdp, expression)) return true;
    await sleep(200);
  }
  return false;
}

function eventSummary(events) {
  const consoleErrors = [];
  const failedRequests = [];
  for (const event of events) {
    if (event.method === 'Runtime.consoleAPICalled' && event.params.level === 'error') {
      consoleErrors.push((event.params.args || []).map((arg) => arg.value || arg.description || '').join(' ').slice(0, 300));
    }
    if (event.method === 'Runtime.exceptionThrown') {
      consoleErrors.push((event.params.exceptionDetails?.exception?.description || 'Uncaught exception').slice(0, 300));
    }
    if (event.method === 'Log.entryAdded' && event.params.entry?.level === 'error') {
      consoleErrors.push(String(event.params.entry.text || '').slice(0, 300));
    }
    if (event.method === 'Network.loadingFailed') {
      failedRequests.push(String(event.params.errorText || 'request failed'));
    }
    if (event.method === 'Network.responseReceived' && event.params.response?.status >= 400) {
      failedRequests.push(`${event.params.response.status} ${event.params.response.url}`);
    }
  }
  const isKnownApiFailure = (row) =>
    /\/api\/(tenants|plans|announcements|platform\/global)/.test(row);
  return {
    consoleErrors,
    unexpectedConsoleErrors: consoleErrors.filter((row) =>
      !isKnownApiFailure(row) && !/Failed to load resource/i.test(row)
    ),
    failedRequests,
    unexpectedFailedRequests: failedRequests.filter((row) => !isKnownApiFailure(row)),
  };
}

async function launchChrome() {
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--remote-debugging-port=' + PORT,
    '--remote-allow-origins=*',
    '--user-data-dir=' + PROFILE_DIR,
    '--window-size=1280,' + HEIGHT,
    'about:blank',
  ], { stdio: 'ignore', windowsHide: true });

  let target;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const rows = await response.json();
      target = rows.find((row) => row.type === 'page');
      if (target) break;
    } catch {
      // Chrome is still starting.
    }
    await sleep(250);
  }
  if (!target) throw new Error('Headless Chrome debug target was not available');
  return { chrome, target };
}

async function openTemplate(cdp, name, id) {
  return evaluate(cdp, `(() => {
    const name = ${JSON.stringify(name)};
    const id = ${JSON.stringify(id)};
    const cards = Array.from(document.querySelectorAll('article')).filter((node) =>
      node.querySelector('h2')?.textContent?.trim() === name ||
      node.querySelector('[data-template-id]')?.getAttribute('data-template-id') === id ||
      (node.querySelector('[data-testid="template-detail-open"]') && node.textContent.includes(name))
    );
    if (!cards.length) return false;
    // Prefer the premium card, which carries the detail trigger. Free cards only
    // expose "Use Template" and would start a builder handoff instead.
    for (const card of cards) {
      const trigger =
        card.querySelector('[data-testid="template-detail-open"]') ||
        Array.from(card.querySelectorAll('button')).find((node) =>
          /See features & terms|See price|Preview \\/ Request Activation/i.test(node.textContent || '')
        );
      if (trigger) {
        trigger.click();
        return true;
      }
    }
    return false;
  })()`);
}

async function closeTemplate(cdp) {
  return evaluate(cdp, `(() => {
    const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
    if (!dialog) return true;
    const close = Array.from(dialog.querySelectorAll('button')).find((node) =>
      /close|dismiss/i.test(node.getAttribute('aria-label') || '') || /^×$|^X$/.test(node.textContent?.trim() || '')
    );
    if (!close) return false;
    close.click();
    return true;
  })()`);
}

async function diagnostics(cdp) {
  return evaluate(cdp, `(() => {
    const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
    if (!dialog) return { dialogMissing: true };
    const imgs = Array.from(dialog.querySelectorAll('img'));
    const buttons = Array.from(dialog.querySelectorAll('button'));
    const inputs = Array.from(dialog.querySelectorAll('input'));
    const links = Array.from(dialog.querySelectorAll('a'));
    const brokenImages = imgs.filter((img) => !img.complete || !img.naturalWidth).map((img) => img.currentSrc || img.src);
    const remoteImages = imgs.filter((img) => /^https?:/i.test(img.getAttribute('src') || '')).map((img) => img.src);
    const emptyLinks = links.filter((link) => {
      const href = link.getAttribute('href') || '';
      return !href || href === '#';
    }).map((link) => link.textContent?.trim() || '');
    const missingAlt = imgs.filter((img) => !img.getAttribute('alt')?.trim()).map((img) => img.currentSrc || img.src);
    const unnamedButtons = buttons.filter((button) =>
      !(button.getAttribute('aria-label') || '').trim() && !(button.textContent || '').trim()
    ).length;
    const unnamedInputs = inputs.filter((input) =>
      !(input.getAttribute('aria-label') || '').trim() &&
      !(input.getAttribute('placeholder') || '').trim() &&
      !input.labels?.length &&
      !input.getAttribute('aria-labelledby')
    ).length;
    return {
      templateId: dialog.getAttribute('data-template-id') || '',
      imageCount: imgs.length,
      brokenImages,
      remoteImages,
      emptyLinks,
      missingAlt,
      unnamedButtons,
      unnamedInputs,
      documentOverflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      dialogOverflow: Math.max(0, dialog.scrollWidth - dialog.clientWidth),
      sampleCards: dialog.querySelectorAll('[data-testid="sample-item-card"]').length,
      previewPresent: Boolean(dialog.querySelector('[data-testid="template-detail-preview"]')),
      hasSearch: Boolean(dialog.querySelector('[data-testid="sample-search"]') || dialog.querySelector('input[type="search"]')),
      hasDisclosure: /Sample business name/i.test(dialog.textContent || ''),
      hasAttribution: /Pexels License/i.test(dialog.textContent || ''),
      mentionsProvenance: /photo-provenance\.json/i.test(dialog.textContent || ''),
    };
  })()`);
}

async function interactionChecks(cdp, firstItemName) {
  const result = { search: 'SKIP', category: 'SKIP', enquiry: 'SKIP', navigation: 'SKIP', detail: '' };
  const hasPreview = await evaluate(cdp, `Boolean(document.querySelector('[role="dialog"] [data-testid="template-detail-preview"]'))`);
  if (!hasPreview) {
    result.detail = 'Preview hooks missing';
    return result;
  }

  const initialCards = await evaluate(cdp, `document.querySelectorAll('[role="dialog"] [data-testid="sample-item-card"]').length`);
  const firstTerm = firstItemName || await evaluate(cdp, `(() => {
    const card = document.querySelector('[role="dialog"] [data-testid="sample-item-card"] h5');
    return (card?.textContent || '').trim();
  })()`);
  await evaluate(cdp, `(() => {
    const input = document.querySelector('[role="dialog"] [data-testid="sample-search"]');
    if (!input) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(firstTerm)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(350);
  const filteredCards = await evaluate(cdp, `document.querySelectorAll('[role="dialog"] [data-testid="sample-item-card"]').length`);
  result.search = initialCards > 0 && filteredCards >= 1 && filteredCards <= initialCards ? 'PASS' : 'FAIL';
  result.detail = `initial=${initialCards}, filtered=${filteredCards}, term=${JSON.stringify(firstTerm)}`;

  await evaluate(cdp, `(() => {
    const input = document.querySelector('[role="dialog"] [data-testid="sample-search"]');
    if (!input) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(250);

  const chipClicked = await evaluate(cdp, `(() => {
    const chip = document.querySelector('[role="dialog"] [data-testid="sample-category-chip"]');
    if (!chip) return false;
    chip.click();
    return true;
  })()`);
  await sleep(300);
  const categoryCards = await evaluate(cdp, `document.querySelectorAll('[role="dialog"] [data-testid="sample-item-card"]').length`);
  result.category = chipClicked && categoryCards >= 1 && categoryCards <= initialCards ? 'PASS' : 'FAIL';

  await evaluate(cdp, `document.querySelector('[role="dialog"] [data-testid="sample-enquire"]')?.click()`);
  await sleep(300);
  const notice = await evaluate(cdp, `document.body.innerText`);
  result.enquiry = /no message\s+(?:was\s+)?sent/i.test(notice) ? 'PASS' : 'FAIL';

  const beforeId = await evaluate(cdp, `document.querySelector('[role="dialog"][aria-modal="true"]')?.getAttribute('data-template-id') || ''`);
  await evaluate(cdp, `document.querySelector('[role="dialog"] [data-testid="detail-next"]')?.click()`);
  await sleep(400);
  let afterId = await evaluate(cdp, `document.querySelector('[role="dialog"][aria-modal="true"]')?.getAttribute('data-template-id') || ''`);
  let forward = Boolean(beforeId && afterId && beforeId !== afterId);
  let backSelector = 'detail-prev';
  if (!forward) {
    backSelector = 'detail-next';
    await evaluate(cdp, `document.querySelector('[role="dialog"] [data-testid="detail-prev"]')?.click()`);
    await sleep(400);
    afterId = await evaluate(cdp, `document.querySelector('[role="dialog"][aria-modal="true"]')?.getAttribute('data-template-id') || ''`);
  }
  if (beforeId && afterId && beforeId !== afterId) {
    await evaluate(cdp, `document.querySelector('[role="dialog"] [data-testid="${backSelector}"]')?.click()`);
    await sleep(400);
    const restored = await evaluate(cdp, `document.querySelector('[role="dialog"][aria-modal="true"]')?.getAttribute('data-template-id') || ''`);
    result.navigation = restored === beforeId ? 'PASS' : 'FAIL';
    result.detail += `, navigation=${forward ? 'next/prev' : 'prev/next'}`;
  } else {
    result.navigation = 'FAIL';
  }
  return result;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const manifest = JSON.parse(await readFile(path.join(ROOT, 'public/templates/manifest.json'), 'utf8'));
  const { chrome, target } = await launchChrome();
  const cdp = await CDP.connect(target.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');

  const results = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    widths: WIDTHS,
    templates: {},
  };

  try {
    for (const width of WIDTHS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: HEIGHT,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
      await cdp.send('Page.navigate', { url: BASE_URL });
      if (!(await waitFor(cdp, `document.readyState === 'complete' && document.querySelectorAll('article').length >= 36`, 20000))) {
        throw new Error(`Marketplace did not render 36 cards at ${width}px`);
      }

      for (const [index, entry] of manifest.entries()) {
        const cursor = cdp.events.length;
        const opened = await openTemplate(cdp, entry.name, entry.id);
        if (!opened) throw new Error(`${entry.id}: card not found at ${width}px`);
        const dialogReady = await waitFor(cdp, `Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'))`, 8000);
        if (!dialogReady) throw new Error(`${entry.id}: detail dialog did not open at ${width}px`);

        await evaluate(cdp, `document.querySelectorAll('[role="dialog"] img').forEach((img) => { img.loading = 'eager'; img.fetchPriority = 'high'; })`);
        await waitFor(cdp, `Array.from(document.querySelectorAll('[role="dialog"] img')).every((img) => img.complete && img.naturalWidth > 0)`, 10000);
        const data = await diagnostics(cdp);
        const events = eventSummary(cdp.events.slice(cursor));
        const screenshotName = `${String(index + 1).padStart(2, '0')}-${entry.id}.jpg`;
        const screenshotPath = path.join(OUT_DIR, String(width), screenshotName);
        await mkdir(path.dirname(screenshotPath), { recursive: true });
        const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 78, captureBeyondViewport: false });
        await writeFile(screenshotPath, Buffer.from(shot.data, 'base64'));

        const checks = {
          dialogOpened: dialogReady,
          imagesLoaded: data.imageCount > 0 && data.brokenImages.length === 0,
          imagesAreLocal: data.remoteImages.length === 0,
          noEmptyLinks: data.emptyLinks.length === 0,
          imagesHaveAlt: data.missingAlt.length === 0,
          controlsLabelled: data.unnamedButtons === 0 && data.unnamedInputs === 0,
          noHorizontalOverflow: data.documentOverflow <= 1 && data.dialogOverflow <= 1,
          threeSampleCards: data.sampleCards === 3,
          previewPresent: data.previewPresent,
          searchPresent: data.hasSearch,
          sampleDisclosure: data.hasDisclosure,
          photoAttribution: data.hasAttribution && data.mentionsProvenance,
          noUnexpectedConsoleErrors: events.unexpectedConsoleErrors.length === 0,
          noUnexpectedFailedRequests: events.unexpectedFailedRequests.length === 0,
        };
        const status = Object.values(checks).every(Boolean) ? 'PASS' : 'FAIL';
        results.templates[entry.id] ||= { name: entry.name, category: entry.category, widths: {} };
        results.templates[entry.id].widths[width] = {
          status,
          checks,
          data,
          screenshot: path.relative(ROOT, screenshotPath),
          events,
        };

        if (width === 1280) {
          results.templates[entry.id].interactions = await interactionChecks(cdp, getTemplateVisual(entry.id).sampleItems[0]?.name || '');
        }

        const closed = await closeTemplate(cdp);
        if (!closed) {
          await cdp.send('Page.navigate', { url: BASE_URL });
          await waitFor(cdp, `document.readyState === 'complete' && document.querySelectorAll('article').length >= 36`, 20000);
        }
        console.log(`${width}px ${String(index + 1).padStart(2, '0')}/36 ${entry.id}: ${status}`);
      }
    }
  } finally {
    await writeFile(SUMMARY_PATH, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
    cdp.close();
    try {
      execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      chrome.kill();
    }
  }

  const rows = Object.values(results.templates);
  const pass = rows.filter((row) => WIDTHS.every((width) => row.widths[width]?.status === 'PASS')).length;
  console.log(`Local visual QA complete: ${pass}/36 templates PASS across ${WIDTHS.length} widths. Evidence: ${SUMMARY_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
