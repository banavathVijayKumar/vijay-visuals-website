import fs from 'node:fs';
import path from 'node:path';
import { onRequestGet, onRequestOptions } from '../functions/api/templates';
import { TEMPLATES_DATA, TEMPLATE_CLAIM_DISCLOSURE } from '../src/lib/templatesData';

const checks: string[] = [];
function assertCheck(name: string, condition: boolean): void {
  checks.push(`${condition ? 'PASS' : 'FAIL'} ${name}`);
}

const optRes = await onRequestOptions();
assertCheck('OPTIONS returns 204', optRes.status === 204);

const res = await onRequestGet();
const body = (await res.json()) as {
  ok?: boolean;
  count?: number;
  disclosure?: string;
  source?: string;
  templates?: Array<{
    id: string;
    name: string;
    name_te: string;
    name_hi: string;
    category: string;
    description: string;
    badge: string;
    accent_color: string;
    preview_bg: string;
    features: string[];
    demo_slug: string;
    package_code: string | null;
    package_name: string | null;
    assets?: { hero?: string; gallery?: string[]; logo?: string };
  }>;
};

assertCheck('GET returns HTTP 200', res.status === 200);
assertCheck('response ok is true', body.ok === true);
assertCheck(
  'count matches TEMPLATES_DATA length',
  Array.isArray(body.templates) &&
    body.count === TEMPLATES_DATA.length &&
    body.templates.length === TEMPLATES_DATA.length &&
    body.templates.length > 0
);
assertCheck('disclosure preserved', body.disclosure === TEMPLATE_CLAIM_DISCLOSURE);
assertCheck('source identifies templatesData', body.source === 'src/lib/templatesData.ts');

const firstTemplate = TEMPLATES_DATA[0];
const firstApi = body.templates?.find((t) => t.id === firstTemplate.id);
assertCheck(
  'preserves real template fields (id, name, category, features, demo_slug)',
  Boolean(
    firstApi &&
      firstApi.name === firstTemplate.name &&
      firstApi.category === firstTemplate.category &&
      firstApi.demo_slug === firstTemplate.demo_slug &&
      Array.isArray(firstApi.features) &&
      firstApi.features.length > 0
  )
);
assertCheck(
  'contains well-known real catalogue entries',
  Boolean(
    body.templates?.some((t) => t.id === 'grocery-store' && t.demo_slug === 'krishna-grocery') &&
      body.templates?.some((t) => t.id === 'fashion-boutique') &&
      body.templates?.some((t) => t.id === 'custom-business')
  )
);

const uniqueIds = new Set((body.templates || []).map((t) => t.id));
assertCheck('no duplicate template IDs', uniqueIds.size === (body.templates || []).length);

const assetsExist = (body.templates || []).every((t) => {
  const hero = t.assets?.hero || '';
  const logo = t.assets?.logo || '';
  const heroPath = path.join(process.cwd(), 'public', hero.replace(/^\/+/, ''));
  const logoPath = path.join(process.cwd(), 'public', logo.replace(/^\/+/, ''));
  return hero.startsWith('/templates/') && logo.startsWith('/templates/') && fs.existsSync(heroPath) && fs.existsSync(logoPath);
});
assertCheck('all returned template hero/logo assets exist under public/templates', assetsExist);

console.log(checks.join('\n'));
const failed = checks.filter((c) => c.startsWith('FAIL')).length;
console.log(`${checks.length - failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
