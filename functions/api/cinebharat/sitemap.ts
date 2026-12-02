// ============================================================================
// GET /api/cinebharat/sitemap?websiteId=...
// Generates dynamic XML sitemap for published CineBharat portals.
// ============================================================================

import { PagesContext, errorJson, sanitizeText } from '../_shared';
import { escapeHtml, OFFICIAL_SITE_URL } from '../../../shared/seo';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  const slugParam = sanitizeText(url.searchParams.get('slug') || '', 120).toLowerCase();
  if (!websiteId && !slugParam) return errorJson('websiteId or slug is required.', 400);

  const pub = await env.DB.prepare(
    websiteId
      ? `SELECT website_id, public_slug, status, updated_at FROM customer_website_publications WHERE website_id = ? LIMIT 1`
      : `SELECT website_id, public_slug, status, updated_at FROM customer_website_publications WHERE LOWER(public_slug) = ? LIMIT 1`
  )
    .bind(websiteId || slugParam)
    .first<{ website_id: string; public_slug: string; status: string; updated_at: string }>();

  if (!pub || pub.status !== 'published') {
    return errorJson('Published CineBharat portal not found for sitemap generation.', 404);
  }

  const origin = `${new URL(request.url).origin || OFFICIAL_SITE_URL}`;
  const baseUrl = `${origin}/site/${encodeURIComponent(pub.public_slug)}`;

  const [moviesRes, newsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT slug, updated_at FROM cinebharat_movies
       WHERE website_id = ? AND status IN ('released', 'upcoming')
       ORDER BY id DESC LIMIT 500`
    )
      .bind(pub.website_id)
      .all<{ slug: string; updated_at: string }>(),
    env.DB.prepare(
      `SELECT slug, updated_at FROM cinebharat_news
       WHERE website_id = ? AND status = 'published'
       ORDER BY id DESC LIMIT 500`
    )
      .bind(pub.website_id)
      .all<{ slug: string; updated_at: string }>(),
  ]);

  const entries: string[] = [
    `<url><loc>${escapeHtml(baseUrl)}</loc><lastmod>${escapeHtml(String(pub.updated_at || '').slice(0, 10) || '2026-12-01')}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`,
  ];
  for (const m of moviesRes.results || []) {
    entries.push(
      `<url><loc>${escapeHtml(`${baseUrl}?movie=${encodeURIComponent(m.slug)}`)}</loc><lastmod>${escapeHtml(String(m.updated_at || '').slice(0, 10) || '2026-12-01')}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
    );
  }
  for (const n of newsRes.results || []) {
    entries.push(
      `<url><loc>${escapeHtml(`${baseUrl}?news=${encodeURIComponent(n.slug)}`)}</loc><lastmod>${escapeHtml(String(n.updated_at || '').slice(0, 10) || '2026-12-01')}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>`
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>`;
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
