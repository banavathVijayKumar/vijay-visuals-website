import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Browser-only modules transitively imported by templateTransfer/demo expect localStorage.
const memStore = new Map<string, string>();
if (typeof (globalThis as Record<string, unknown>).localStorage === 'undefined') {
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => memStore.get(k) ?? null,
    setItem: (k: string, v: string) => { memStore.set(k, String(v)); },
    removeItem: (k: string) => { memStore.delete(k); },
    clear: () => { memStore.clear(); },
  };
}

const { onRequestGet: getAddOns } = await import('../functions/api/platform/pricing/addons');
const { onRequestGet: loadWebsiteDraft } = await import('../functions/api/customer/website-draft/load');
const { TEMPLATES_DATA } = await import('../src/lib/templatesData');
const { DEMO_STORE_TEMPLATE_MAP } = await import('../src/lib/templateTransfer');
const { getDemoStorefront } = await import('../src/data/demo');

let passed = 0;

async function checkAsync(name: string, fn: () => Promise<void>): Promise<void> {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

await checkAsync('Issue 1: /api/platform/pricing/addons returns 200 with ok:true and empty addOns when none active', async () => {
  const mockDb = {
    prepare: () => ({
      all: async () => ({ results: [], success: true }),
    }),
  };
  const res = await getAddOns({
    request: new Request('https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/platform/pricing/addons'),
    env: { DB: mockDb },
  } as never);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok?: boolean; addOns?: unknown[] };
  assert.equal(body.ok, true);
  assert.deepEqual(body.addOns, []);
});

check('Issue 1: AddOnCatalogue treats valid empty addOns as empty state and preserves error handling', () => {
  const src = readFileSync('src/components/AddOnCatalogue.tsx', 'utf8');
  assert.match(src, /data && data\.ok !== false && Array\.isArray\(data\.addOns\)/);
  assert.match(src, /if \(addOns\.length === 0\)/);
  assert.match(src, /No add-ons currently available\./);
  assert.match(src, /Unable to load add-ons right now\./);
  assert.equal(src.includes('Failed to load add-ons'), false);
});

await checkAsync('Issue 2: /api/customer/website-draft/load fails closed with 401 when signed out (never 404 or draft leak)', async () => {
  const res = await loadWebsiteDraft({
    request: new Request(
      'https://preview-vijay-visuals-p0-saf.vijay-visuals-site.pages.dev/api/customer/website-draft/load?templateId=grocery-store'
    ),
    env: {
      VITE_SUPABASE_URL: 'https://nflqxcrgwxoqvqbveisq.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_BxyDJmuSmWNZaCFK1All7w_qqRN-LHW',
    },
  } as never);
  assert.equal(res.status, 401);
  const text = await res.text();
  assert.equal(text.includes('draft_json'), false);
});

check('Issue 2: TemplateSalesPage skips /api/customer/website-draft/load when signed out and shows sign-in prompt', () => {
  const src = readFileSync('src/components/TemplateSalesPage.tsx', 'utf8');
  assert.match(src, /const isAuthenticated = Boolean\(supabaseUser && profile\);/);
  assert.match(src, /if \(!isAuthenticated\) \{\s*return \(\) => \{\s*active = false;\s*\};/);
  assert.match(src, /data-testid="sales-draft-signin-prompt"/);
  assert.match(src, /openAuthModal\('signin'\)/);
});

check('Issue 3: all 36 marketplace templates map to valid /demo/<slug> targets and marketplace uses demo navigation', () => {
  assert.equal(TEMPLATES_DATA.length, 36);
  assert.equal(DEMO_STORE_TEMPLATE_MAP['krishna-grocery'], 'grocery-store');

  for (const template of TEMPLATES_DATA) {
    const mappedEntries = Object.entries(DEMO_STORE_TEMPLATE_MAP).filter(([, tid]) => tid === template.id);
    assert.equal(mappedEntries.length, 1, `${template.id} must have exactly one DEMO_STORE_TEMPLATE_MAP slug`);
    const [demoSlug] = mappedEntries[0];
    assert.equal(demoSlug, template.demo_slug, `${template.id} demo_slug mismatch`);
    assert.ok(getDemoStorefront(demoSlug), `missing safe demo fixture for ${demoSlug}`);
  }

  const appSrc = readFileSync('src/App.tsx', 'utf8');
  const marketplaceMatch = appSrc.match(/activeView === 'marketplace'[\s\S]*?onOpenStorefront=\{\(slug\) => navigateTo\('([^']+)'/);
  const templatesMatch = appSrc.match(/activeView === 'templates'[\s\S]*?onOpenStorefront=\{\(slug\) => navigateTo\('([^']+)'/);
  assert.equal(marketplaceMatch?.[1], 'demo');
  assert.equal(templatesMatch?.[1], 'demo');
});

console.log(`PASS preview 3 remaining fixes regression tests: ${passed}/5`);
