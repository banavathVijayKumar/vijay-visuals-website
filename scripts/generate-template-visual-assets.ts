// Generates professional typographic sample logos and the template asset manifest.
// Hero/gallery photography is fetched separately by fetch-template-photos.ts.
// No network, no third-party logo, no DB write, no payment or deploy action.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { TEMPLATES_DATA } from '../src/lib/templatesData.ts';
import { TEMPLATE_VISUALS, type TemplateVisual, type VisualMotif } from '../src/lib/templateVisuals.ts';

interface PhotoCredit {
  role: string;
  title: string;
  photographer: string;
  sourceUrl: string;
  licenseUrl: string;
  localPath: string;
}

interface Provenance {
  provider: string;
  license: string;
  licenseUrl: string;
  templates: Record<string, { query: string; photos: PhotoCredit[] }>;
}

interface ManifestEntry {
  id: string;
  name: string;
  category: string;
  sampleBusinessName: string;
  hero: string;
  gallery: string[];
  logo: string;
  motifs: VisualMotif[];
  photography: {
    provider: string;
    license: string;
    licenseUrl: string;
    credits: Array<Pick<PhotoCredit, 'role' | 'title' | 'photographer' | 'sourceUrl' | 'licenseUrl' | 'localPath'>>;
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function monogramFor(category: string): string {
  const words = category
    .replace(/[^A-Za-z ]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2);
  const letters = (words.length > 1 ? [words[0][0], words[1][0]] : [category[0], category[1] || category[0]]);
  return letters.join('').toUpperCase();
}

function renderLogo(businessName: string, category: string, visual: TemplateVisual): string {
  const p = visual.palette;
  const monogram = monogramFor(category);
  const frame = visual.buttonStyle === 'pill'
    ? 'rx="118"'
    : visual.buttonStyle === 'square'
      ? 'rx="18"'
      : 'rx="54"';
  const detail = visual.headerStyle === 'bold'
    ? `<path d="M70 190 H186" stroke="${p.highlight}" stroke-width="5" stroke-linecap="round"/>`
    : `<circle cx="128" cy="128" r="82" fill="none" stroke="${p.highlight}" stroke-width="2" opacity=".55"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" data-asset-kind="typographic-sample-logo" aria-label="Typographic sample logo for ${escapeXml(businessName)}">
  <title>${escapeXml(businessName)} — sample logo</title>
  <defs><linearGradient id="mark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.from}"/><stop offset="1" stop-color="${p.to}"/></linearGradient></defs>
  <rect x="4" y="4" width="248" height="248" ${frame} fill="url(#mark)" stroke="${p.accent}" stroke-width="5"/>
  ${detail}
  <text x="128" y="146" text-anchor="middle" fill="#FFFFFF" font-family="${escapeXml(visual.fontFamily)}" font-size="72" font-weight="700" letter-spacing="3">${escapeXml(monogram)}</text>
  <text x="128" y="214" text-anchor="middle" fill="${p.highlight}" font-family="Inter, system-ui, sans-serif" font-size="17" font-weight="700" letter-spacing="5">SAMPLE</text>
</svg>
`;
}

function main(): void {
  const root = resolve(process.cwd(), 'public/templates');
  const provenance = JSON.parse(readFileSync(join(root, 'photo-provenance.json'), 'utf8')) as Provenance;
  const manifest: ManifestEntry[] = [];

  for (const template of TEMPLATES_DATA) {
    const visual = TEMPLATE_VISUALS[template.id];
    if (!visual) throw new Error(`Missing visual definition for ${template.id}`);
    const photoSet = provenance.templates[template.id];
    if (!photoSet || photoSet.photos.length !== 4) throw new Error(`Missing licensed photo set for ${template.id}`);

    const dir = join(root, template.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'logo.svg'), renderLogo(visual.businessName, template.category, visual), 'utf8');

    manifest.push({
      id: template.id,
      name: template.name,
      category: template.category,
      sampleBusinessName: visual.businessName,
      hero: visual.hero,
      gallery: visual.gallery,
      logo: visual.logo,
      motifs: [...visual.motifs],
      photography: {
        provider: provenance.provider,
        license: provenance.license,
        licenseUrl: provenance.licenseUrl,
        credits: photoSet.photos.map((photo) => ({
          role: photo.role,
          title: photo.title,
          photographer: photo.photographer,
          sourceUrl: photo.sourceUrl,
          licenseUrl: photo.licenseUrl,
          localPath: photo.localPath,
        })),
      },
    });
  }

  writeFileSync(join(root, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`Generated ${manifest.length} typographic sample logos and public/templates/manifest.json`);
}

main();
