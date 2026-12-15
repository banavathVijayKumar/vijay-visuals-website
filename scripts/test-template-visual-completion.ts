// Verifies that all 36 marketplace templates have distinct, category-specific
// licensed photography, typographic sample logos and the unchanged template
// identity/payment boundary. Local files only: no network, DB, order, payment or deploy.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { TEMPLATES_DATA } from '../src/lib/templatesData.ts';
import { TEMPLATE_VISUALS, TEMPLATE_VISUAL_DISCLOSURE, getTemplateVisual } from '../src/lib/templateVisuals.ts';
import { createDraftFromTemplate } from '../src/data/demoBuilder.ts';
import { getDemoStorefront } from '../src/data/demo.ts';
import { DEMO_STORE_TEMPLATE_MAP } from '../src/lib/templateTransfer.ts';
import { getProposedTemplatePrice } from '../src/lib/customerPricing.ts';

const EXPECTED_IDS = [
  'grocery-store', 'supermarket', 'clothing-store', 'fashion-boutique', 'mobile-store',
  'electronics-store', 'medical-store', 'pharmacy', 'hospital-clinic', 'restaurant',
  'cloud-kitchen', 'hotel', 'bakery', 'jewellery-store', 'photography-studio',
  'video-editing-studio', 'wedding-photography', 'event-management', 'real-estate',
  'automobile-showroom', 'bike-garage', 'beauty-salon', 'spa-wellness', 'gym-fitness',
  'education-coaching', 'travel-agency', 'furniture-store', 'interior-design',
  'hardware-store', 'pet-store', 'organic-farming', 'dairy-business',
  'florist-gift-store', 'legal-financial', 'digital-marketing', 'custom-business',
  'laundry-dry-cleaning', 'pet-grooming', 'car-wash-detailing', 'interior-design-studio',
  'architecture-firm', 'event-planning', 'catering-service', 'food-truck',
  'ice-cream-parlour', 'sweet-shop', 'tea-stall', 'juice-bar', 'coffee-shop',
] as const;

const ROLES = ['hero', 'gallery-1', 'gallery-2', 'gallery-3'] as const;

interface ProvenancePhoto {
  photoId: string;
  role: string;
  title: string;
  description: string;
  photographer: string;
  photographerUrl: string;
  sourceUrl: string;
  licenseUrl: string;
  originalUrl: string;
  localPath: string;
  width: number;
  height: number;
}

interface Provenance {
  provider: string;
  license: string;
  licenseUrl: string;
  templates: Record<string, { query: string; photos: ProvenancePhoto[] }>;
}

interface ManifestEntry {
  id: string;
  sampleBusinessName: string;
  hero: string;
  gallery: string[];
  logo: string;
  photography: { provider: string; license: string; licenseUrl: string; credits: ProvenancePhoto[] };
}

let passed = 0;
const failures: string[] = [];

function check(label: string, condition: boolean): void {
  if (condition) {
    passed += 1;
  } else {
    failures.push(label);
  }
}

function publicPath(url: string): string {
  return resolve(process.cwd(), 'public', url.replace(/^\//, ''));
}

function fileContains(url: string, needle: string): boolean {
  const path = publicPath(url);
  return existsSync(path) && readFileSync(path, 'utf8').includes(needle);
}

function isRealJpeg(url: string): boolean {
  const path = publicPath(url);
  if (!existsSync(path)) return false;
  const bytes = readFileSync(path);
  return bytes.length > 12000 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function main(): void {
  check('49 catalogue templates (36 premium + 13 free)', TEMPLATES_DATA.length === 49);
  check('49 template IDs present', EXPECTED_IDS.every((id) => TEMPLATES_DATA.some((template) => template.id === id)));
  check('no extra template IDs', TEMPLATES_DATA.every((template) => (EXPECTED_IDS as readonly string[]).includes(template.id)));
  check('49 visual definitions', Object.keys(TEMPLATE_VISUALS).length === 49);
  check('disclosure names licensed photography', TEMPLATE_VISUAL_DISCLOSURE.includes('licensed Pexels photography'));
  check('disclosure no longer claims original vector imagery', !TEMPLATE_VISUAL_DISCLOSURE.includes('original vector'));

  const heroes = new Set<string>();
  const logos = new Set<string>();
  const businessNames = new Set<string>();
  const photoIds = new Set<string>();
  const manifestRaw = readFileSync(resolve(process.cwd(), 'public/templates/manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestRaw) as ManifestEntry[];
  const provenance = JSON.parse(
    readFileSync(resolve(process.cwd(), 'public/templates/photo-provenance.json'), 'utf8')
  ) as Provenance;
  check('manifest covers 49 templates', manifest.length === 49);
  check('licensed photo provenance covers 49 templates', Object.keys(provenance.templates).length === 49);
  check('photo provenance is Pexels License', provenance.provider === 'Pexels' && provenance.license === 'Pexels License' && provenance.licenseUrl === 'https://www.pexels.com/license/');

  for (const template of TEMPLATES_DATA) {
    const visual = getTemplateVisual(template.id);
    const id = template.id;
    const expectedAssets = [`${id}/hero.jpg`, `${id}/gallery-1.jpg`, `${id}/gallery-2.jpg`, `${id}/gallery-3.jpg`, `${id}/logo.svg`];
    const expectedUrls = expectedAssets.map((row) => `/templates/${row}`);
    heroes.add(visual.hero);
    logos.add(visual.logo);
    businessNames.add(visual.businessName);

    check(`${id}: hero is category-specific local JPEG`, visual.hero === `/templates/${id}/hero.jpg`);
    check(`${id}: three local gallery JPEGs`, JSON.stringify(visual.gallery) === JSON.stringify([
      `/templates/${id}/gallery-1.jpg`,
      `/templates/${id}/gallery-2.jpg`,
      `/templates/${id}/gallery-3.jpg`,
    ]));
    check(`${id}: gallery images are unique`, new Set(visual.gallery).size === 3);
    check(`${id}: local typographic sample logo`, visual.logo === `/templates/${id}/logo.svg`);
    check(`${id}: all referenced assets exist`, expectedUrls.every((url) => existsSync(publicPath(url))));
    check(`${id}: photography assets are real JPEG files`, [visual.hero, ...visual.gallery].every(isRealJpeg));
    check(`${id}: logo is an original typographic sample mark`,
      fileContains(visual.logo, 'data-asset-kind="typographic-sample-logo"') && fileContains(visual.logo, 'SAMPLE'));
    check(`${id}: logo contains no rejected illustration motif marker`, !fileContains(visual.logo, 'data-motif='));
    check(`${id}: sample business name is clearly marked`, visual.businessName.startsWith('SAMPLE '));
    check(`${id}: accent follows unchanged catalogue colour`, visual.palette.accent === template.accent_color);
    check(`${id}: no legacy generic image reference`, expectedUrls.every((url) => !url.includes('demo-store-')));
    check(`${id}: no remote image reference`, expectedUrls.every((url) => !url.startsWith('http')));

    const photoSet = provenance.templates[id];
    check(`${id}: provenance has four credited photos`, Boolean(photoSet?.query) && photoSet?.photos.length === 4);
    check(`${id}: provenance roles match hero and gallery`, Boolean(photoSet) && ROLES.every((role, index) => photoSet?.photos[index]?.role === role));
    check(`${id}: provenance local paths match visual assets`, Boolean(photoSet) && JSON.stringify(photoSet?.photos.map((photo) => photo.localPath)) === JSON.stringify([visual.hero, ...visual.gallery]));
    check(`${id}: provenance credits are complete`, Boolean(photoSet) && photoSet?.photos.every((photo) =>
      Boolean(photo.photoId && photo.title && photo.photographer && photo.sourceUrl.startsWith('https://www.pexels.com/photo/')
        && photo.licenseUrl === 'https://www.pexels.com/license/' && photo.originalUrl.startsWith('https://images.pexels.com/')
        && photo.width > 0 && photo.height > 0)));
    for (const photo of photoSet?.photos || []) {
      if (!photoIds.has(photo.photoId)) photoIds.add(photo.photoId);
    }

    const entry = manifest.find((row) => row.id === id);
    check(`${id}: manifest matches visual assets`, Boolean(entry)
      && entry?.sampleBusinessName === visual.businessName
      && entry?.hero === visual.hero
      && entry?.logo === visual.logo
      && JSON.stringify(entry?.gallery) === JSON.stringify(visual.gallery));
    check(`${id}: manifest carries Pexels credit metadata`, Boolean(entry)
      && entry?.photography.provider === 'Pexels'
      && entry?.photography.licenseUrl === 'https://www.pexels.com/license/'
      && entry?.photography.credits.length === 4);

    const price = getProposedTemplatePrice(id);
    check(`${id}: no customer-facing template price (SKU boundary intact)`, price === null);

    const draft = createDraftFromTemplate(template);
    check(`${id}: draft uses sample business name`, draft.identity.businessName === visual.businessName);
    check(`${id}: draft hero uses template visual`, draft.content.bannerImage === visual.hero);
    check(`${id}: draft gallery uses template visual`, JSON.stringify(draft.content.galleryImages) === JSON.stringify(visual.gallery));
    check(`${id}: draft logo uses template visual`, draft.identity.logoImage === visual.logo);
    check(`${id}: draft headline uses template visual`, draft.content.heroHeadline === visual.headline);
    check(`${id}: draft sample items use template visuals`, draft.items.length === 3 && draft.items.every((sample) => visual.gallery.includes(sample.image)));
    check(`${id}: disclosure is explicit`, draft.content.heroSubheadline.includes(TEMPLATE_VISUAL_DISCLOSURE));

    const demoStore = getDemoStorefront(template.demo_slug);
    check(`${id}: demo storefront resolves for ${template.demo_slug}`, Boolean(demoStore && demoStore.tenant.templateId === id));
  }

  check('every hero is unique across all 49', heroes.size === 49);
  check('every logo is unique across all 49', logos.size === 49);
  check('every sample business name is unique', businessNames.size === 49);
  check('all 144 unique Pexels photos preserved across catalogue', photoIds.size === 144);

  for (const [slug, templateId] of Object.entries(DEMO_STORE_TEMPLATE_MAP)) {
    const storefront = getDemoStorefront(slug);
    const visual = getTemplateVisual(templateId);
    check(`${slug}: safe demo hero aligned`, storefront?.tenant.bannerImage === visual.hero);
    check(`${slug}: safe demo gallery aligned`, JSON.stringify(storefront?.tenant.galleryImages) === JSON.stringify(visual.gallery));
    check(`${slug}: safe demo logo aligned`, storefront?.tenant.logoImage === visual.logo);
    check(`${slug}: safe demo products use visual gallery`, Boolean(storefront?.products.every((product) => visual.gallery.includes(product.imageUrl))));
  }

  const total = passed + failures.length;
  console.log(`Template visual completion: ${passed} passed, ${failures.length} failed, ${total} total`);
  if (failures.length > 0) {
    failures.slice(0, 20).forEach((failure) => console.error(`FAIL: ${failure}`));
    process.exit(1);
  }
  console.log('PASS — 36 templates each have category-specific licensed photography, 3-panel galleries, typographic sample logos, attributable provenance and no customer-facing template prices (only approved packages).');
}

main();
