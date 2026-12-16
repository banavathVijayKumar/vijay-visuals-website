// Fetch no-cost Pexels License photography for the template visual kits.
// Search metadata and image bytes are fetched with curl. Local asset writes only.
// No DB, payment, activation, deploy, commit or repo action.
// Usage: npx tsx scripts/fetch-template-photos.ts [templateId ...]
//   With template IDs, fetches only those kits and merges them into the
//   existing provenance (existing kits and photo choices are preserved).
import { execFile } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const ROOT = process.cwd();
const TEMPLATE_DIR = path.join(ROOT, 'public', 'templates');
const PROVENANCE_PATH = path.join(TEMPLATE_DIR, 'photo-provenance.json');
// Pexels rejects the longer automation-style UA on search pages; this browser UA is stable.
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36';
const LICENSE_URL = 'https://www.pexels.com/license/';
const execFileAsync = promisify(execFile);

const QUERIES: Record<string, string> = {
  'grocery-store': 'fresh grocery vegetables market produce',
  supermarket: 'supermarket aisle shelves shopping cart',
  'clothing-store': 'indian saree boutique woman traditional dress',
  'fashion-boutique': 'designer saree fashion boutique',
  'mobile-store': 'smartphone mobile phone accessories shop',
  'electronics-store': 'wireless headphones product photography neutral background',
  'medical-store': 'pharmacy medicine shelves',
  pharmacy: 'modern pharmacy wellness products',
  'hospital-clinic': 'modern clinic reception interior hospital',
  restaurant: 'biryani indian restaurant food',
  'cloud-kitchen': 'chef cooking commercial kitchen restaurant',
  hotel: 'luxury hotel room interior',
  bakery: 'artisan bakery pastries bread',
  'jewellery-store': 'gold jewellery diamonds shop',
  'photography-studio': 'photography studio camera equipment',
  'video-editing-studio': 'video editing studio workstation',
  'wedding-photography': 'wedding photography bride groom',
  'event-management': 'wedding stage decoration event venue',
  'real-estate': 'luxury house exterior property',
  'automobile-showroom': 'modern car showroom interior neutral vehicles',
  'bike-garage': 'motorcycle garage workshop',
  'beauty-salon': 'beauty salon interior styling',
  'spa-wellness': 'spa wellness massage interior',
  'gym-fitness': 'modern gym fitness equipment',
  'education-coaching': 'classroom coaching students study',
  'travel-agency': 'tropical beach resort travel destination',
  'furniture-store': 'furniture store sofa showroom',
  'interior-design': 'modern interior design living room',
  'hardware-store': 'hardware store tools aisle shelves',
  'pet-store': 'pet store dog supplies',
  'organic-farming': 'organic farm fresh vegetables harvest',
  'dairy-business': 'dairy cows farm barn countryside',
  'florist-gift-store': 'flower shop bouquet florist',
  'legal-financial': 'law office corporate advisory',
  'digital-marketing': 'digital marketing office team',
  'custom-business': 'modern office desk workspace team',
  'laundry-dry-cleaning': 'laundry washing machine folded clothes service',
  'pet-grooming': 'dog grooming salon bath pet',
  'car-wash-detailing': 'car wash detailing foam cleaning',
  'interior-design-studio': 'modern home interior design studio living room',
  'architecture-firm': 'modern architecture building design exterior',
  'event-planning': 'event planning wedding venue decoration celebration',
  'catering-service': 'catering buffet food service event',
  'food-truck': 'food truck street food serving',
  'ice-cream-parlour': 'ice cream parlour scoop dessert',
  'sweet-shop': 'indian sweets mithai shop colorful',
  'tea-stall': 'indian tea stall chai cup street',
  'juice-bar': 'fresh juice bar oranges smoothie',
  'coffee-shop': 'coffee shop cafe interior latte',
};

const BLOCKED_TERMS = [
  'apple', 'iphone', 'ipad', 'samsung', 'google', 'amazon', 'facebook', 'instagram',
  'whatsapp', 'nike', 'adidas', 'bmw', 'audi', 'mercedes', 'toyota', 'honda',
  'ford ', 'starbucks', 'mcdonald', 'coca-cola', 'logo', 'billboard', 'brand sign', 'trademark',
  'beats by', 'nikon', 'sony', 'bose', 'canon', 'dell', 'macbook', 'lamborghini', 'ferrari',
  'porsche', 'rolls royce', 'maserati', 'xiaomi', 'oneplus', 'panasonic', 'philips',
  'dress shirt', 'push cart', 'shopping cart', 'statue', 'instrument cluster',
  'tripod', 'warehouse', 'toothpaste', 'medical skeleton', 'luxury interior design in hotel',
];

interface PexelsPhoto {
  id: string;
  title: string;
  description: string;
  width: number;
  height: number;
  contentUrl: string;
  photographer: string;
  photographerUrl: string;
  sourceUrl: string;
  licenseUrl: string;
  landscape: boolean;
}

interface PhotoChoice {
  photoId: string;
  role: 'hero' | 'gallery-1' | 'gallery-2' | 'gallery-3';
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
  generatedAt: string;
  provider: 'Pexels';
  license: 'Pexels License';
  licenseUrl: typeof LICENSE_URL;
  note: string;
  templates: Record<string, { query: string; photos: PhotoChoice[] }>;
}

function safeText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function isBlocked(photo: PexelsPhoto): boolean {
  const text = `${photo.title} ${photo.description}`.toLowerCase();
  return BLOCKED_TERMS.some((term) => text.includes(term));
}

async function fetchSearchPhotos(query: string): Promise<PexelsPhoto[]> {
  const url = `https://www.pexels.com/search/${encodeURIComponent(query)}/`;
  const { stdout: html } = await execFileAsync('curl.exe', [
    '-L', '--fail', '--silent', '--show-error',
    '-A', USER_AGENT,
    '-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    '-H', 'Accept-Language: en-US,en;q=0.9',
    '-H', 'Sec-Fetch-Dest: document',
    '-H', 'Sec-Fetch-Mode: navigate',
    '-H', 'Sec-Fetch-Site: none',
    '-H', 'Upgrade-Insecure-Requests: 1',
    url,
  ], { encoding: 'utf8', maxBuffer: 24 * 1024 * 1024 });

  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) throw new Error(`No Pexels next-data found for ${query}`);
  const entries = JSON.parse(match[1])?.props?.pageProps?.initialData?.data;
  if (!Array.isArray(entries)) throw new Error(`No Pexels search results found for ${query}`);

  return entries.map((entry: any) => {
    const attributes = entry?.attributes || {};
    const user = attributes.user || {};
    const image = attributes.image || {};
    const id = safeText(entry?.id) || String(attributes.id || '');
    const originalUrl = safeText(image.download_link || image.large || '').split('?')[0];
    const width = Number(attributes.width) || 0;
    const height = Number(attributes.height) || 0;
    return {
      id,
      title: safeText(attributes.title),
      description: safeText(attributes.alt || attributes.description),
      width,
      height,
      contentUrl: originalUrl,
      photographer: `${safeText(user.first_name)} ${safeText(user.last_name)}`.trim() || 'Pexels contributor',
      photographerUrl: user.slug ? `https://www.pexels.com/@${safeText(user.slug)}/` : 'https://www.pexels.com/',
      sourceUrl: `https://www.pexels.com/photo/${id}/`,
      licenseUrl: attributes.license === 'Pexels' ? LICENSE_URL : '',
      landscape: width / Math.max(height, 1) >= 1.15,
    };
  });
}

function choosePhotos(photos: PexelsPhoto[], usedIds: Set<string>): PexelsPhoto[] {
  const seen = new Set<string>();
  const usable = photos.filter((photo) => {
    if (!photo.id || !photo.contentUrl || seen.has(photo.id) || usedIds.has(photo.id) || isBlocked(photo)) return false;
    if (photo.width < 1200 || photo.height < 700 || !photo.licenseUrl) return false;
    seen.add(photo.id);
    return true;
  });
  return [...usable.filter((photo) => photo.landscape), ...usable.filter((photo) => !photo.landscape)].slice(0, 4);
}

async function downloadPhoto(sourceUrl: string, target: string, width: number, height: number): Promise<void> {
  const url = new URL(sourceUrl);
  url.searchParams.set('auto', 'compress');
  url.searchParams.set('cs', 'tinysrgb');
  url.searchParams.set('fit', 'crop');
  url.searchParams.set('w', String(width));
  url.searchParams.set('h', String(height));
  url.searchParams.set('fm', 'jpg');
  await execFileAsync('curl.exe', [
    '-L', '--fail', '--silent', '--show-error',
    '-A', USER_AGENT,
    '-H', 'Accept: image/jpeg',
    '-o', target,
    url.toString(),
  ], { maxBuffer: 1024 * 1024 });

  const info = await stat(target);
  if (info.size < 12000) throw new Error(`Image too small (${info.size} bytes): ${url.toString()}`);
  const bytes = await readFile(target);
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error(`Image is not JPEG: ${url.toString()}`);
}

async function main(): Promise<void> {
  const requestedIds = process.argv.slice(2);
  const provenance: Provenance = {
    generatedAt: new Date().toISOString(),
    provider: 'Pexels',
    license: 'Pexels License',
    licenseUrl: LICENSE_URL,
    note: 'No-cost Pexels License photography fetched for sample/demo template previews only. Photographers are credited below. No third-party sample logo or business identity is derived from these photos.',
    templates: {},
  };
  const usedIds = new Set<string>();
  let ids = Object.keys(QUERIES);

  if (requestedIds.length > 0) {
    const unknown = requestedIds.filter((id) => !QUERIES[id]);
    if (unknown.length) throw new Error(`Unknown template IDs: ${unknown.join(', ')}`);
    ids = requestedIds;
    try {
      const existing = JSON.parse(await readFile(PROVENANCE_PATH, 'utf8')) as Provenance;
      provenance.templates = existing.templates || {};
      provenance.generatedAt = existing.generatedAt || provenance.generatedAt;
      for (const entry of Object.values(provenance.templates)) {
        for (const photo of entry.photos || []) usedIds.add(photo.photoId);
      }
      console.log(`Subset mode: preserving ${Object.keys(provenance.templates).length} existing kits, fetching ${ids.length}.`);
    } catch {
      console.log('Subset mode: no existing provenance found, starting fresh.');
    }
  }

  for (const [index, templateId] of ids.entries()) {
    const targetDir = path.join(TEMPLATE_DIR, templateId);
    await mkdir(targetDir, { recursive: true });
    const photos = choosePhotos(await fetchSearchPhotos(QUERIES[templateId]), usedIds);
    if (photos.length < 4) throw new Error(`Only ${photos.length} usable Pexels photos for ${templateId}`);

    const roles: PhotoChoice['role'][] = ['hero', 'gallery-1', 'gallery-2', 'gallery-3'];
    const choices: PhotoChoice[] = [];
    for (const [photoIndex, photo] of photos.entries()) {
      const role = roles[photoIndex];
      const fileName = `${role}.jpg`;
      const localPath = `/templates/${templateId}/${fileName}`;
      const [width, height] = role === 'hero' ? [1600, 900] : [900, 700];
      await downloadPhoto(photo.contentUrl, path.join(targetDir, fileName), width, height);
      usedIds.add(photo.id);
      choices.push({
        photoId: photo.id,
        role,
        title: photo.title,
        description: photo.description,
        photographer: photo.photographer,
        photographerUrl: photo.photographerUrl,
        sourceUrl: photo.sourceUrl,
        licenseUrl: photo.licenseUrl,
        originalUrl: photo.contentUrl,
        localPath,
        width,
        height,
      });
    }
    provenance.templates[templateId] = { query: QUERIES[templateId], photos: choices };
    console.log(`${index + 1}/${ids.length} ${templateId}: ${choices.map((p) => p.photoId).join(', ')}`);
  }

  await writeFile(PROVENANCE_PATH, `${JSON.stringify(provenance, null, 2)}\n`);
  console.log(`Wrote ${PROVENANCE_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
