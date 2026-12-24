import fs from 'node:fs';
import path from 'node:path';
import { onRequest } from '../functions/_middleware';
import {
  LEGACY_PLATFORM_REDIRECTS,
  OFFICIAL_SITE_URL,
  resolveLegacyPlatformRedirect,
} from '../shared/seo';

const checks: string[] = [];
function assertCheck(name: string, condition: boolean): void {
  checks.push(`${condition ? 'PASS' : 'FAIL'} ${name}`);
}

const mockNext = async (input?: Request | string) => {
  const targetUrl = typeof input === 'string' ? input : input?.url || OFFICIAL_SITE_URL;
  return new Response(`<!doctype html><html><head><title>App</title></head><body>ok:${targetUrl}</body></html>`, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
};

async function invokeMiddleware(urlPath: string, method: 'GET' | 'HEAD' = 'GET'): Promise<Response> {
  const request = new Request(`${OFFICIAL_SITE_URL}${urlPath}`, { method });
  return onRequest({
    request,
    env: {},
    params: {},
    next: mockNext,
  });
}

const expectedRedirects: Array<{ from: string; to: string }> = [
  { from: '/explore', to: '/#templates' },
  { from: '/hosting', to: '/#hosting' },
  { from: '/policy/privacy', to: '/privacy' },
  { from: '/policy/terms', to: '/terms' },
  { from: '/policy/refund', to: '/refund' },
  { from: '/policy/delivery', to: '/shipping' },
  { from: '/dashboard', to: '/customer-dashboard' },
];

for (const { from, to } of expectedRedirects) {
  const resExact = await invokeMiddleware(from, 'GET');
  assertCheck(
    `GET ${from} -> 301 ${to}`,
    resExact.status === 301 && resExact.headers.get('Location') === `${OFFICIAL_SITE_URL}${to}`
  );

  const resHead = await invokeMiddleware(from, 'HEAD');
  assertCheck(
    `HEAD ${from} -> 301 ${to}`,
    resHead.status === 301 && resHead.headers.get('Location') === `${OFFICIAL_SITE_URL}${to}`
  );

  const resTrailing = await invokeMiddleware(`${from}/`, 'GET');
  assertCheck(
    `GET ${from}/ -> 301 ${to}`,
    resTrailing.status === 301 && resTrailing.headers.get('Location') === `${OFFICIAL_SITE_URL}${to}`
  );

  const resQuery = await invokeMiddleware(`${from}?utm_source=qa&v=1`, 'GET');
  const expectedQueryUrl = new URL(to, OFFICIAL_SITE_URL);
  expectedQueryUrl.search = '?utm_source=qa&v=1';
  assertCheck(
    `GET ${from}?utm_source=qa&v=1 preserves query`,
    resQuery.status === 301 && resQuery.headers.get('Location') === expectedQueryUrl.toString()
  );

  const targetPath = to.split('#')[0] || '/';
  const targetRes = await invokeMiddleware(targetPath, 'GET');
  assertCheck(
    `target ${targetPath} returns 200 without redirect loop`,
    targetRes.status === 200 && resolveLegacyPlatformRedirect(targetPath) === null
  );
}

// Verify legacy storefront redirect and unknown 404 still behave properly
const legacySitesRes = await invokeMiddleware('/sites/demo-store?ref=1', 'GET');
assertCheck(
  'GET /sites/demo-store -> 301 /site/demo-store?ref=1',
  legacySitesRes.status === 301 &&
    legacySitesRes.headers.get('Location') === `${OFFICIAL_SITE_URL}/site/demo-store?ref=1`
);

const platformOwnerRes = await invokeMiddleware('/dashboards/platform-owner', 'GET');
assertCheck('/dashboards/platform-owner is not hijacked by /dashboard redirect', platformOwnerRes.status === 200);

const registerRes = await invokeMiddleware('/register', 'GET');
assertCheck('/register returns 200 SPA shell', registerRes.status === 200);

const notFoundRes = await invokeMiddleware('/this-route-does-not-exist-404', 'GET');
assertCheck('unknown route still returns 404', notFoundRes.status === 404);

// Verify public/_redirects stays synchronized with LEGACY_PLATFORM_REDIRECTS
const redirectsFile = fs.readFileSync(path.join(process.cwd(), 'public', '_redirects'), 'utf8');
for (const [from, to] of Object.entries(LEGACY_PLATFORM_REDIRECTS)) {
  const escapedFrom = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedTo = to.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assertCheck(
    `public/_redirects has 301 rule for ${from} and ${from}/`,
    new RegExp(`^${escapedFrom}\\s+${escapedTo}\\s+301!?$`, 'm').test(redirectsFile) &&
      new RegExp(`^${escapedFrom}/\\s+${escapedTo}\\s+301!?$`, 'm').test(redirectsFile)
  );
}

console.log(checks.join('\n'));
const failed = checks.filter((c) => c.startsWith('FAIL')).length;
console.log(`${checks.length - failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
