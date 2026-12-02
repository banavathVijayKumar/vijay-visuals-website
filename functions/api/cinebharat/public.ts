// ============================================================================
// GET & POST /api/cinebharat/public
// - GET: Returns public CineBharat portal data for published sites (or owner preview).
// - POST: Authenticated audience review (0-10), review reporting, watchlist/favourites,
//   newsletter consent signup, and manual advertiser enquiries.
// ============================================================================

import { requireUser, requireVerifiedEmail } from '../_auth';
import {
  PagesContext,
  checkRateLimit,
  errorJson,
  getClientIp,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
} from '../_shared';
import { resolveCineBharatPortalAccess } from './_core';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const websiteIdParam = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  const slugParam = sanitizeText(url.searchParams.get('slug') || '', 120).toLowerCase();
  if (!websiteIdParam && !slugParam) {
    return errorJson('websiteId or slug query parameter is required.', 400);
  }

  const pub = await env.DB.prepare(
    websiteIdParam
      ? `SELECT website_id, owner_id, public_slug, business_name, status FROM customer_website_publications WHERE website_id = ? LIMIT 1`
      : `SELECT website_id, owner_id, public_slug, business_name, status FROM customer_website_publications WHERE LOWER(public_slug) = ? LIMIT 1`
  )
    .bind(websiteIdParam || slugParam)
    .first<{
      website_id: string;
      owner_id: string;
      public_slug: string;
      business_name: string;
      status: string;
    }>();

  if (!pub) return errorJson('Portal not found.', 404);

  if (pub.status !== 'published') {
    const hasAuth = Boolean(request.headers.get('Authorization'));
    if (!hasAuth) {
      return errorJson('This CineBharat website is unpublished.', 404);
    }
    const auth = await requireUser(request, env);
    if (!auth.ok) return errorJson('This CineBharat website is unpublished.', 404);
    const access = await resolveCineBharatPortalAccess(env, auth.user, pub.website_id);
    if (!access.ok) return access.response;
  }

  const [config, moviesRes, boxOfficeRes, reviewsRes, newsRes, adsRes] = await Promise.all([
    env.DB.prepare('SELECT * FROM cinebharat_site_config WHERE website_id = ? LIMIT 1')
      .bind(pub.website_id)
      .first<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT * FROM cinebharat_movies
       WHERE website_id = ? AND status IN ('released', 'upcoming')
       ORDER BY release_date DESC, id DESC LIMIT 120`
    )
      .bind(pub.website_id)
      .all<Record<string, unknown>>(),
    env.DB.prepare('SELECT * FROM cinebharat_box_office WHERE website_id = ?')
      .bind(pub.website_id)
      .all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT id, movie_id, reviewer_name, review_type, rating, title, body,
              spoiler_warning, verified_user, created_at
       FROM cinebharat_movie_reviews
       WHERE website_id = ? AND moderation_status = 'approved'
       ORDER BY created_at DESC LIMIT 200`
    )
      .bind(pub.website_id)
      .all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT id, slug, title, author_name, published_at, category, featured_image,
              content, seo_title, seo_description, is_sponsored, sponsor_label, created_at
       FROM cinebharat_news
       WHERE website_id = ? AND status = 'published'
       ORDER BY published_at DESC, id DESC LIMIT 80`
    )
      .bind(pub.website_id)
      .all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT id, title, placement, ad_type, sponsor_name, sponsor_label,
              media_url, target_url, youtube_url
       FROM cinebharat_ads
       WHERE website_id = ? AND is_active = 1
       ORDER BY id DESC LIMIT 40`
    )
      .bind(pub.website_id)
      .all<Record<string, unknown>>(),
  ]);

  return jsonResponse({
    ok: true,
    website: {
      websiteId: pub.website_id,
      publicSlug: pub.public_slug,
      businessName: pub.business_name,
      status: pub.status,
    },
    config: config || null,
    movies: moviesRes.results || [],
    boxOffice: boxOfficeRes.results || [],
    reviews: reviewsRes.results || [],
    news: newsRes.results || [],
    ads: adsRes.results || [],
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const rl = await checkRateLimit(env, `cinebharat_public:${getClientIp(request)}`, 40, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Too many requests. Please wait a moment.');

  const body = await parseJsonBody<Record<string, unknown>>(request);
  if (!body) return errorJson('Invalid JSON payload.', 400);

  const action = sanitizeText(body.action || '', 60);
  const websiteId = sanitizeText(body.websiteId || '', 120);
  if (!websiteId) return errorJson('websiteId is required.', 400);

  const pub = await env.DB.prepare(
    'SELECT website_id, status FROM customer_website_publications WHERE website_id = ? LIMIT 1'
  )
    .bind(websiteId)
    .first<{ website_id: string; status: string }>();
  if (!pub) return errorJson('Portal not found.', 404);

  if (action === 'submit_review') {
    const auth = await requireVerifiedEmail(request, env);
    if (!auth.ok) return auth.response;

    const movieId = Number(body.movieId);
    const rating = Number(body.rating);
    const title = sanitizeText(body.title || '', 140);
    const reviewBody = sanitizeText(body.body || '', 2000);
    const spoilerWarning = body.spoilerWarning === true ? 1 : 0;

    if (!Number.isInteger(movieId) || movieId <= 0) {
      return errorJson('Valid movieId is required.', 400);
    }
    if (!Number.isFinite(rating) || rating < 0 || rating > 10) {
      return errorJson('Rating must be between 0 and 10.', 400);
    }
    if (reviewBody.length < 10) {
      return errorJson('Review must be at least 10 characters.', 400);
    }

    const movie = await env.DB.prepare(
      'SELECT id FROM cinebharat_movies WHERE id = ? AND website_id = ? LIMIT 1'
    )
      .bind(movieId, websiteId)
      .first();
    if (!movie) return errorJson('Movie not found for this portal.', 404);

    // Public/registered users always submit 'audience' reviews for moderation;
    // critic reviews require portal reviewer/editor/admin role inside manage.ts.
    try {
      await env.DB.prepare(
        `INSERT INTO cinebharat_movie_reviews (
          website_id, movie_id, reviewer_user_id, reviewer_name, review_type,
          rating, title, body, spoiler_warning, verified_user, moderation_status
        ) VALUES (?, ?, ?, ?, 'audience', ?, ?, ?, ?, 1, 'pending')`
      )
        .bind(websiteId, movieId, auth.user.id, auth.user.fullName || 'Verified User', rating, title, reviewBody, spoilerWarning)
        .run();
    } catch {
      return errorJson('You have already submitted an audience review for this movie.', 409);
    }

    return jsonResponse({
      ok: true,
      moderationStatus: 'pending',
      message: 'Review submitted and queued for editorial moderation.',
    }, 201);
  }

  if (action === 'report_review') {
    const auth = await requireUser(request, env);
    if (!auth.ok) return auth.response;
    const reviewId = Number(body.reviewId);
    const reason = sanitizeText(body.reason || 'Inappropriate or spoiler content', 240);
    if (!Number.isInteger(reviewId) || reviewId <= 0) {
      return errorJson('Valid reviewId is required.', 400);
    }
    const existing = await env.DB.prepare(
      'SELECT id, report_reasons_json FROM cinebharat_movie_reviews WHERE id = ? AND website_id = ? LIMIT 1'
    )
      .bind(reviewId, websiteId)
      .first<{ id: number; report_reasons_json: string }>();
    if (!existing) return errorJson('Review not found.', 404);

    let reasons: string[] = [];
    try {
      reasons = JSON.parse(existing.report_reasons_json || '[]');
    } catch {}
    reasons.push(`${auth.user.id}:${reason}`);

    await env.DB.prepare(
      `UPDATE cinebharat_movie_reviews
       SET reported_count = reported_count + 1,
           moderation_status = CASE WHEN moderation_status = 'approved' THEN 'flagged' ELSE moderation_status END,
           report_reasons_json = ?,
           updated_at = datetime('now')
       WHERE id = ? AND website_id = ?`
    )
      .bind(JSON.stringify(reasons.slice(-20)), reviewId, websiteId)
      .run();

    return jsonResponse({ ok: true, message: 'Review reported for moderator inspection.' });
  }

  if (action === 'toggle_watchlist') {
    const auth = await requireUser(request, env);
    if (!auth.ok) return auth.response;
    const movieId = Number(body.movieId);
    const listType =
      body.listType === 'favourite' ? 'favourite' : body.listType === 'reminder' ? 'reminder' : 'watchlist';
    if (!Number.isInteger(movieId) || movieId <= 0) {
      return errorJson('Valid movieId is required.', 400);
    }
    const movie = await env.DB.prepare(
      'SELECT id FROM cinebharat_movies WHERE id = ? AND website_id = ? LIMIT 1'
    )
      .bind(movieId, websiteId)
      .first();
    if (!movie) return errorJson('Movie not found.', 404);

    const existing = await env.DB.prepare(
      `SELECT id FROM cinebharat_user_watchlist
       WHERE website_id = ? AND user_id = ? AND movie_id = ? AND list_type = ? LIMIT 1`
    )
      .bind(websiteId, auth.user.id, movieId, listType)
      .first<{ id: number }>();

    if (existing) {
      await env.DB.prepare('DELETE FROM cinebharat_user_watchlist WHERE id = ?')
        .bind(existing.id)
        .run();
      return jsonResponse({ ok: true, active: false, listType, movieId });
    }

    await env.DB.prepare(
      `INSERT INTO cinebharat_user_watchlist (website_id, user_id, movie_id, list_type)
       VALUES (?, ?, ?, ?)`
    )
      .bind(websiteId, auth.user.id, movieId, listType)
      .run();

    return jsonResponse({ ok: true, active: true, listType, movieId });
  }

  if (action === 'subscribe_newsletter') {
    const email = sanitizeText(body.email || '', 160).toLowerCase();
    const consent = body.consent === true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorJson('Enter a valid email address.', 400);
    }
    if (!consent) {
      return errorJson('Explicit newsletter consent is required.', 400);
    }
    await env.DB.prepare(
      `INSERT INTO cinebharat_newsletter_subscribers (website_id, email, consent_granted, status)
       VALUES (?, ?, 1, 'active')
       ON CONFLICT(website_id, email) DO UPDATE SET consent_granted = 1, status = 'active'`
    )
      .bind(websiteId, email)
      .run();
    return jsonResponse({ ok: true, message: 'Subscribed to portal newsletter updates.' });
  }

  if (action === 'submit_advertiser_enquiry') {
    const companyName = sanitizeText(body.companyName || '', 120);
    const contactName = sanitizeText(body.contactName || '', 120);
    const contactEmail = sanitizeText(body.contactEmail || '', 160).toLowerCase();
    const contactPhone = sanitizeText(body.contactPhone || '', 30);
    const campaignType = sanitizeText(body.campaignType || 'banner', 60);
    const budgetNote = sanitizeText(body.budgetNote || '', 120);
    const message = sanitizeText(body.message || '', 1500);

    if (companyName.length < 2 || contactName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      return errorJson('Company name, contact name, and valid business email are required.', 400);
    }
    if (message.length < 10) {
      return errorJson('Campaign brief must be at least 10 characters.', 400);
    }

    await env.DB.prepare(
      `INSERT INTO cinebharat_advertiser_enquiries (
        website_id, company_name, contact_name, contact_email, contact_phone,
        campaign_type, budget_note, message, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new')`
    )
      .bind(websiteId, companyName, contactName, contactEmail, contactPhone, campaignType, budgetNote, message)
      .run();

    return jsonResponse({
      ok: true,
      message: 'Advertiser enquiry recorded for manual editorial review. Online advertiser payments are disabled until separately approved.',
    }, 201);
  }

  return errorJson('Unknown public portal action.', 400);
}
