// ============================================================================
// POST /api/customer/website-draft/create — Draft-only website creation
// Authenticated, owner-scoped. Creates exactly one unpublished draft row in
// customer_website_publications. No writes to any other table. No payment,
// entitlement, publishing, or audit-log writes.
// ============================================================================

import { requireUser } from '../../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  json,
  parseJsonBody,
  randomHex,
  sanitizeText,
  toSlug,
} from '../../_shared';
import { TEMPLATES_DATA } from '../../../../src/lib/templatesData';

interface DraftCreateBody {
  business_name?: string;
  template_id?: string;
  category?: string;
  primary_color?: string;
  accent_color?: string;
  font_family?: string;
}

interface WebsitePayload {
  businessName: string;
  name: string;
  category: string;
  templateId: string;
  template: { id: string; name: string; features: Record<string, unknown> };
  tagline: string;
  heroHeadline: string;
  heroSubheadline: string;
  ctaText: string;
  description: string;
  logoText: string;
  bannerImage: string;
  primaryColor: string;
  themeColor: string;
  accentColor: string;
  fontFamily: string;
  currency: string;
  language: string;
  timezone: string;
}

const LEGACY_TEMPLATE_NAMES: Record<string, string> = {
  'tpl-b2b-wholesale': 'B2B Wholesale',
  'tpl-beauty-salon': 'Beauty Salon',
  'tpl-cafe-bakery': 'Cafe & Bakery',
  'tpl-clothing-store': 'Clothing Store',
  'tpl-grocery-mart': 'Grocery Mart',
  'tpl-gym-fitness': 'Gym & Fitness',
  'tpl-local-services': 'Local Services',
  'tpl-photography': 'Photography Studio',
  'tpl-real-estate': 'Real Estate',
  'tpl-restaurant-cafe': 'Restaurant & Cafe',
  'tpl-restaurant': 'Restaurant',
  'tpl-retail-boutique': 'Retail Boutique',
  'tpl-small-business': 'Small Business',
  'cinebharat-premium': 'CineBharat Studio Portal',
};

const TEMPLATE_NAMES: Record<string, string> = {
  ...LEGACY_TEMPLATE_NAMES,
  ...Object.fromEntries(TEMPLATES_DATA.map((tpl) => [tpl.id, tpl.name])),
};

const ALLOWED_TEMPLATE_IDS = new Set<string>(Object.keys(TEMPLATE_NAMES));

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  // 1. Authenticate — verified Supabase session required.
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  // 2. Database binding required.
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  // 3. Parse and validate request body.
  const body = await parseJsonBody<DraftCreateBody>(request);
  if (!body) {
    return errorJson('Invalid JSON request body.', 400);
  }

  const rawBusinessName = sanitizeText(body.business_name || '', 120);
  if (!rawBusinessName) {
    return errorJson('business_name is required.', 400);
  }

  const rawTemplateId = sanitizeText(body.template_id || '', 100);
  if (!rawTemplateId || !ALLOWED_TEMPLATE_IDS.has(rawTemplateId)) {
    return errorJson('Invalid or unsupported template_id.', 400);
  }

  // 4. Derive values.
  const websiteId = `web_${randomHex(10)}`;
  const slug = toSlug(rawBusinessName) || 'my-business';
  const nowIso = new Date().toISOString();

  const websitePayload: WebsitePayload = {
    businessName: rawBusinessName,
    name: rawBusinessName,
    category: sanitizeText(body.category || 'clothing', 80),
    templateId: rawTemplateId,
    template: {
      id: rawTemplateId,
      name: TEMPLATE_NAMES[rawTemplateId] || 'Template',
      features: {},
    },
    tagline: '',
    heroHeadline: rawBusinessName,
    heroSubheadline: '',
    ctaText: 'Shop Now',
    description: '',
    logoText: rawBusinessName.slice(0, 8).toUpperCase() || 'VV',
    bannerImage: '',
    primaryColor: sanitizeText(body.primary_color || '#0D0D14', 20),
    themeColor: sanitizeText(body.primary_color || '#0D0D14', 20),
    accentColor: sanitizeText(body.accent_color || '#D4AF37', 20),
    fontFamily: sanitizeText(body.font_family || 'Cinzel', 60),
    currency: 'INR',
    language: 'en',
    timezone: 'Asia/Kolkata',
  };

  // 5. Exactly one INSERT into customer_website_publications.
  // status = 'unpublished', published_at = '' (empty string, matching tenants.ts pattern).
  // No writes to any other table.
  await env.DB.prepare(
    `INSERT INTO customer_website_publications
     (website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'unpublished', ?, ?, ?)`
  )
    .bind(
      websiteId,
      auth.user.id,
      slug,
      rawBusinessName,
      JSON.stringify(websitePayload),
      '',
      nowIso,
      nowIso
    )
    .run();

  // 6. Return the created row (read-back only, no further writes).
  let createdRow: {
    website_id: string;
    owner_id: string;
    public_slug: string;
    business_name: string;
    status: string;
    published_at: string | null;
    created_at: string;
    updated_at: string;
  } | null = null;
  try {
    createdRow = await env.DB.prepare(
      `SELECT website_id, owner_id, public_slug, business_name, status, published_at, created_at, updated_at
       FROM customer_website_publications
       WHERE website_id = ? LIMIT 1`
    )
      .bind(websiteId)
      .first<{
        website_id: string;
        owner_id: string;
        public_slug: string;
        business_name: string;
        status: string;
        published_at: string | null;
        created_at: string;
        updated_at: string;
      }>();
  } catch {
    createdRow = null;
  }

  if (!createdRow) {
    return errorJson('Draft was created but could not be read back.', 500);
  }

  return json({
    ok: true,
    draft: {
      websiteId: createdRow.website_id,
      ownerId: createdRow.owner_id,
      publicSlug: createdRow.public_slug,
      businessName: createdRow.business_name,
      status: createdRow.status,
      publishedAt: createdRow.published_at,
      createdAt: createdRow.created_at,
      updatedAt: createdRow.updated_at,
      templateId: rawTemplateId,
      websitePayload,
    },
    message: 'Unpublished draft created successfully.',
  }, 201);
}
