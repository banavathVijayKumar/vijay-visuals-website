// ============================================================================
// PATCH /api/platform-owner/template-demo/:templateId — OWNER DEMO ACTIVATION
// Owner activates or deactivates a public live demo for a template.
// No customer prices are activated just to make demos visible.
// Server-side authorization: requireOwner (singleton platform_owner D1 row).
// Demo slug is validated against canonical TEMPLATES_DATA mapping.
// ============================================================================

import { requireOwner } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  writeAuditLog,
} from '../_shared';

interface DemoPatchBody {
  demoActive?: unknown;
  demoSlug?: unknown;
}

// Canonical demo_slug mapping from TEMPLATES_DATA (src/lib/templatesData.ts)
// Must match exactly — any mismatch indicates a data drift.
const CANONICAL_DEMO_SLUGS: Record<string, string> = {
  'grocery-store': 'krishna-grocery',
  'supermarket': 'megamart-super',
  'clothing-store': 'vastra-clothing',
  'fashion-boutique': 'vogue-couture',
  'mobile-store': 'apex-mobiles',
  'electronics-store': 'electrovision',
  'medical-store': 'sanjeevani-medico',
  'pharmacy': 'auracare-pharmacy',
  'hospital-clinic': 'prana-hospital',
  'restaurant': 'royal-feast',
  'cloud-kitchen': 'spiceroute-kitchen',
  'hotel': 'grand-heritage',
  'bakery': 'velvet-bakery',
  'jewellery-store': 'kalyan-jewelry',
  'photography-studio': 'portrait-business',
  'video-editing-studio': 'creator-portfolio',
  'wedding-photography': 'wedding-photography-business',
  'event-management': 'shree-utsav',
  'real-estate': 'apex-properties',
  'automobile-showroom': 'speedcraft-cars',
  'bike-garage': 'motofix-garage',
  'beauty-salon': 'luxe-salon',
  'spa-wellness': 'ananda-spa',
  'gym-fitness': 'spartan-fitness',
  'education-coaching': 'chanakya-academy',
  'travel-agency': 'wanderlust-travel',
  'furniture-store': 'teakwood-furniture',
  'interior-design': 'sylvan-interiors',
  'hardware-store': 'buildtech-hardware',
  'pet-store': 'happypaws-pets',
  'organic-farming': 'dharti-organic',
  'dairy-business': 'prakriti-dairy',
  'florist-gift-store': 'blossom-petals',
  'legal-financial': 'nyaya-legal',
  'digital-marketing': 'elevate-marketing',
  'custom-business': 'custom-portal',
};

// Reverse mapping for duplicate detection
const DEMO_SLUG_TO_TEMPLATE: Record<string, string> = Object.fromEntries(
  Object.entries(CANONICAL_DEMO_SLUGS).map(([templateId, demoSlug]) => [demoSlug, templateId])
);

const VALID_TEMPLATE_IDS = new Set(Object.keys(CANONICAL_DEMO_SLUGS));

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const templateId = url.pathname.split('/').pop() || '';
  if (!VALID_TEMPLATE_IDS.has(templateId)) {
    return errorJson('Invalid template identifier.', 400);
  }

  const body = await parseJsonBody<DemoPatchBody>(request);
  if (!body) {
    return errorJson('Valid update body is required.', 400);
  }

  if (typeof body.demoActive !== 'boolean') {
    return errorJson('demoActive must be true or false.', 400);
  }

  // Canonical demo_slug for this template — Owner cannot override it.
  const canonicalDemoSlug = CANONICAL_DEMO_SLUGS[templateId];

  // If caller provides demoSlug, validate it matches canonical.
  if (typeof body.demoSlug === 'string' && body.demoSlug.trim().length > 0) {
    const providedSlug = sanitizeDemoSlug(body.demoSlug.trim());
    if (!providedSlug) {
      return errorJson('Invalid demo slug format.', 400);
    }
    if (providedSlug !== canonicalDemoSlug) {
      return errorJson(`Demo slug must match canonical value: ${canonicalDemoSlug}.`, 400);
    }
  }

  // Duplicate check: ensure no other template uses this demo_slug in DB.
  // This guards against data drift if canonical mapping is ever wrong.
  const existing = await env.DB.prepare(
    `SELECT template_id FROM template_demo_config WHERE demo_slug = ? AND template_id != ? LIMIT 1`
  )
    .bind(canonicalDemoSlug, templateId)
    .first<{ template_id: string }>();
  if (existing) {
    return errorJson(`Demo slug "${canonicalDemoSlug}" already assigned to another template.`, 409);
  }

  try {
    // Ensure the demo config row exists (backfill if missing) with canonical demo_slug
    await env.DB.prepare(
      `INSERT OR IGNORE INTO template_demo_config (template_id, demo_active, demo_slug, updated_at)
       VALUES (?, 0, ?, datetime('now'))`
    )
      .bind(templateId, canonicalDemoSlug)
      .run();

    // Update with canonical demo_slug (always enforced)
    await env.DB.prepare(
      `UPDATE template_demo_config
       SET demo_active = ?, demo_slug = ?, updated_at = datetime('now')
       WHERE template_id = ?`
    )
      .bind(body.demoActive ? 1 : 0, canonicalDemoSlug, templateId)
      .run();

    const updated = await env.DB.prepare(
      `SELECT template_id, demo_active, demo_slug, updated_at
       FROM template_demo_config WHERE template_id = ? LIMIT 1`
    )
      .bind(templateId)
      .first<{
        template_id: string;
        demo_active: number;
        demo_slug: string;
        updated_at?: string;
      }>();

    if (!updated) {
      return errorJson('Template demo configuration not found after update.', 404);
    }

    await writeAuditLog(env, {
      actorId: auth.user.id || auth.user.email,
      actorRole: auth.user.platformRole,
      action: 'OWNER_TEMPLATE_DEMO_UPDATED',
      targetType: 'template_demo_config',
      targetId: templateId,
      details: {
        demoActive: body.demoActive,
        demoSlug: updated.demo_slug,
      },
    });

    return jsonResponse({
      ok: true,
      templateId: updated.template_id,
      demoActive: Boolean(updated.demo_active),
      demoSlug: updated.demo_slug || null,
      demoUrl: Boolean(updated.demo_active) && updated.demo_slug
        ? `/demo/${updated.demo_slug}`
        : null,
      message: body.demoActive
        ? 'Live demo activated for this template.'
        : 'Live demo deactivated for this template.',
    });
  } catch {
    return errorJson('Unable to update demo configuration.', 500);
  }
}

function sanitizeDemoSlug(raw: string): string | null {
  const slug = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug || slug.length < 2 || slug.length > 63) return null;
  return slug;
}