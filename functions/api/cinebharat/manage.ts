// ============================================================================
// GET & POST /api/cinebharat/manage
// Complete tenant-isolated zero-code editor, 10-step wizard, Movies CMS,
// Box Office (strict source_url + verified_date), Reviews & Moderation,
// Cinema News, Ads & Monetization, and 7-Role Portal RBAC.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { checkDurablePackageEntitlement, customerApprovalBlockedResponse } from '../_tenantAccess';
import {
  type CineBharatPortalRole,
  hasPortalPermission,
  isStrictHttpsUrl,
  resolveCineBharatPortalAccess,
  sanitizeImageUrl,
  sanitizeSlug,
} from './_core';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

async function recomputeMovieRatings(db: NonNullable<PagesContext['env']['DB']>, websiteId: string, movieId: number) {
  const agg = await db
    .prepare(
      `SELECT review_type, ROUND(AVG(rating), 1) AS avg_rating
       FROM cinebharat_movie_reviews
       WHERE website_id = ? AND movie_id = ? AND moderation_status = 'approved'
       GROUP BY review_type`
    )
    .bind(websiteId, movieId)
    .all<{ review_type: string; avg_rating: number }>();

  let criticRating: number | null = null;
  let audienceRating: number | null = null;
  for (const r of agg.results || []) {
    if (r.review_type === 'critic') criticRating = Number(r.avg_rating);
    if (r.review_type === 'audience') audienceRating = Number(r.avg_rating);
  }

  await db
    .prepare(
      `UPDATE cinebharat_movies
       SET critic_rating = ?, audience_rating = ?, updated_at = datetime('now')
       WHERE id = ? AND website_id = ?`
    )
    .bind(criticRating, audienceRating, movieId, websiteId)
    .run();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  const access = await resolveCineBharatPortalAccess(env, auth.user, websiteId);
  if (!access.ok) return access.response;

  if (!hasPortalPermission(access.portalRole, 'view_workspace')) {
    return errorJson('Forbidden: registered_user role cannot open portal management workspace.', 403);
  }

  const db = env.DB!;
  const [config, license, pub, moviesRes, boxOfficeRes, reviewsRes, newsRes, adsRes, enquiriesRes, rolesRes] =
    await Promise.all([
      db.prepare('SELECT * FROM cinebharat_site_config WHERE website_id = ? LIMIT 1').bind(websiteId).first(),
      db.prepare('SELECT * FROM cinebharat_template_licenses WHERE website_id = ? LIMIT 1').bind(websiteId).first(),
      db.prepare('SELECT website_id, public_slug, business_name, status, published_at, updated_at FROM customer_website_publications WHERE website_id = ? LIMIT 1').bind(websiteId).first(),
      hasPortalPermission(access.portalRole, 'manage_movies') ||
      hasPortalPermission(access.portalRole, 'moderate_reviews')
        ? db.prepare('SELECT * FROM cinebharat_movies WHERE website_id = ? ORDER BY id DESC LIMIT 200').bind(websiteId).all()
        : Promise.resolve({ results: [] }),
      hasPortalPermission(access.portalRole, 'manage_box_office')
        ? db.prepare('SELECT * FROM cinebharat_box_office WHERE website_id = ?').bind(websiteId).all()
        : Promise.resolve({ results: [] }),
      hasPortalPermission(access.portalRole, 'moderate_reviews')
        ? db.prepare('SELECT * FROM cinebharat_movie_reviews WHERE website_id = ? ORDER BY created_at DESC LIMIT 300').bind(websiteId).all()
        : Promise.resolve({ results: [] }),
      hasPortalPermission(access.portalRole, 'manage_news')
        ? db.prepare('SELECT * FROM cinebharat_news WHERE website_id = ? ORDER BY id DESC LIMIT 200').bind(websiteId).all()
        : Promise.resolve({ results: [] }),
      hasPortalPermission(access.portalRole, 'manage_ads')
        ? db.prepare('SELECT * FROM cinebharat_ads WHERE website_id = ? ORDER BY id DESC LIMIT 100').bind(websiteId).all()
        : Promise.resolve({ results: [] }),
      hasPortalPermission(access.portalRole, 'manage_enquiries')
        ? db.prepare('SELECT * FROM cinebharat_advertiser_enquiries WHERE website_id = ? ORDER BY created_at DESC LIMIT 100').bind(websiteId).all()
        : Promise.resolve({ results: [] }),
      hasPortalPermission(access.portalRole, 'manage_roles')
        ? db.prepare('SELECT * FROM cinebharat_portal_roles WHERE website_id = ? ORDER BY created_at DESC LIMIT 100').bind(websiteId).all()
        : Promise.resolve({ results: [] }),
    ]);

  return jsonResponse({
    ok: true,
    portalRole: access.portalRole,
    isSiteOwner: access.isSiteOwner,
    publication: pub || null,
    license: license || null,
    config: config || null,
    movies: moviesRes.results || [],
    boxOffice: boxOfficeRes.results || [],
    reviews: reviewsRes.results || [],
    news: newsRes.results || [],
    ads: adsRes.results || [],
    enquiries: enquiriesRes.results || [],
    roles: rolesRes.results || [],
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<Record<string, unknown>>(request);
  if (!body) return errorJson('Invalid JSON payload.', 400);

  const websiteId = sanitizeText(body.websiteId || '', 120);
  const action = sanitizeText(body.action || '', 60);
  const access = await resolveCineBharatPortalAccess(env, auth.user, websiteId);
  if (!access.ok) return access.response;

  const db = env.DB!;

  // -------------------------------------------------------------------------
  // 1. Setup Wizard & Zero-Code Config (+ Revision History Snapshot)
  // -------------------------------------------------------------------------
  if (action === 'save_wizard_step' || action === 'update_config') {
    if (!hasPortalPermission(access.portalRole, 'edit_config')) {
      return errorJson('Forbidden: edit_config permission required.', 403);
    }
    const existingCfg = await db
      .prepare('SELECT * FROM cinebharat_site_config WHERE website_id = ? LIMIT 1')
      .bind(websiteId)
      .first<Record<string, unknown>>();
    if (!existingCfg) return errorJson('CineBharat config record not found.', 404);

    let history: Array<Record<string, unknown>> = [];
    try {
      history = JSON.parse(String(existingCfg.revision_history_json || '[]'));
    } catch {}
    history.unshift({
      savedAt: new Date().toISOString(),
      savedBy: auth.user.email,
      siteName: existingCfg.site_name,
      tagline: existingCfg.tagline,
      primaryColor: existingCfg.primary_color,
      accentColor: existingCfg.accent_color,
      bgColor: existingCfg.bg_color,
      fontFamily: existingCfg.font_family,
      navItemsJson: existingCfg.nav_items_json,
      homepageSectionsJson: existingCfg.homepage_sections_json,
      heroConfigJson: existingCfg.hero_config_json,
    });
    history = history.slice(0, 15);

    const siteName = sanitizeText(body.siteName ?? existingCfg.site_name, 100) || String(existingCfg.site_name);
    const tagline = sanitizeText(body.tagline ?? existingCfg.tagline, 180);
    const logoUrl =
      body.logoUrl !== undefined ? sanitizeImageUrl(body.logoUrl) : String(existingCfg.logo_url || '');
    const primaryColor = sanitizeText(body.primaryColor ?? existingCfg.primary_color, 20) || '#D4AF37';
    const accentColor = sanitizeText(body.accentColor ?? existingCfg.accent_color, 20) || '#C62828';
    const bgColor = sanitizeText(body.bg_color ?? body.bgColor ?? existingCfg.bg_color, 20) || '#101010';
    const fontFamily = sanitizeText(body.fontFamily ?? existingCfg.font_family, 60) || 'Cinzel';
    const primaryLanguage = sanitizeText(body.primaryLanguage ?? existingCfg.primary_language, 20) || 'en';

    const regionalJson =
      body.regionalLanguages !== undefined
        ? JSON.stringify(Array.isArray(body.regionalLanguages) ? body.regionalLanguages.slice(0, 15) : [])
        : String(existingCfg.regional_languages_json || '[]');
    const navJson =
      body.navItems !== undefined
        ? JSON.stringify(Array.isArray(body.navItems) ? body.navItems.slice(0, 25) : [])
        : String(existingCfg.nav_items_json || '[]');
    const sectionsJson =
      body.homepageSections !== undefined
        ? JSON.stringify(Array.isArray(body.homepageSections) ? body.homepageSections.slice(0, 20) : [])
        : String(existingCfg.homepage_sections_json || '[]');
    const heroJson =
      body.heroConfig !== undefined && typeof body.heroConfig === 'object'
        ? JSON.stringify(body.heroConfig)
        : String(existingCfg.hero_config_json || '{}');
    const contactJson =
      body.contactInfo !== undefined && typeof body.contactInfo === 'object'
        ? JSON.stringify(body.contactInfo)
        : String(existingCfg.contact_info_json || '{}');
    const socialJson =
      body.socialLinks !== undefined && typeof body.socialLinks === 'object'
        ? JSON.stringify(body.socialLinks)
        : String(existingCfg.social_links_json || '{}');
    const seoJson =
      body.seoSettings !== undefined && typeof body.seoSettings === 'object'
        ? JSON.stringify(body.seoSettings)
        : String(existingCfg.seo_settings_json || '{}');

    await db
      .prepare(
        `UPDATE cinebharat_site_config
         SET site_name = ?, tagline = ?, logo_url = ?, primary_color = ?, accent_color = ?,
             bg_color = ?, font_family = ?, primary_language = ?, regional_languages_json = ?,
             hero_config_json = ?, nav_items_json = ?, homepage_sections_json = ?,
             contact_info_json = ?, social_links_json = ?, seo_settings_json = ?,
             revision_history_json = ?, updated_at = datetime('now')
         WHERE website_id = ?`
      )
      .bind(
        siteName,
        tagline,
        logoUrl,
        primaryColor,
        accentColor,
        bgColor,
        fontFamily,
        primaryLanguage,
        regionalJson,
        heroJson,
        navJson,
        sectionsJson,
        contactJson,
        socialJson,
        seoJson,
        JSON.stringify(history),
        websiteId
      )
      .run();

    // Keep publication business_name & slug synced cleanly when requested
    if (body.siteName || body.publicSlug) {
      const nextSlug = body.publicSlug ? sanitizeSlug(body.publicSlug, 'cinebharat') : access.publicSlug;
      if (nextSlug !== access.publicSlug) {
        const clash = await db
          .prepare('SELECT website_id FROM customer_website_publications WHERE public_slug = ? AND website_id <> ? LIMIT 1')
          .bind(nextSlug, websiteId)
          .first();
        if (clash) return errorJson('That portal URL slug is already in use.', 409);
      }
      await db
        .prepare(
          `UPDATE customer_website_publications
           SET business_name = ?, public_slug = ?, updated_at = datetime('now')
           WHERE website_id = ?`
        )
        .bind(siteName, nextSlug, websiteId)
        .run();
    }

    if (action === 'save_wizard_step') {
      const step = Math.max(1, Math.min(10, Math.round(Number(body.wizardStep || 1))));
      const completed = body.wizardCompleted === true ? 1 : 0;
      await db
        .prepare(
          `UPDATE cinebharat_template_licenses
           SET wizard_step = ?, wizard_completed = CASE WHEN ? = 1 THEN 1 ELSE wizard_completed END,
               updated_at = datetime('now')
           WHERE website_id = ?`
        )
        .bind(step, completed, websiteId)
        .run();
    }

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: access.portalRole,
      action: 'cinebharat_config_updated',
      targetType: 'cinebharat_portal',
      targetId: websiteId,
      details: { action },
    });

    return jsonResponse({ ok: true, message: 'Portal configuration saved cleanly.' });
  }

  if (action === 'restore_revision') {
    if (!hasPortalPermission(access.portalRole, 'edit_config')) {
      return errorJson('Forbidden: edit_config permission required.', 403);
    }
    const idx = Number(body.revisionIndex ?? 0);
    const existingCfg = await db
      .prepare('SELECT revision_history_json FROM cinebharat_site_config WHERE website_id = ? LIMIT 1')
      .bind(websiteId)
      .first<{ revision_history_json: string }>();
    let history: Array<Record<string, unknown>> = [];
    try {
      history = JSON.parse(String(existingCfg?.revision_history_json || '[]'));
    } catch {}
    const snap = history[idx];
    if (!snap) return errorJson('Revision snapshot not found.', 404);

    await db
      .prepare(
        `UPDATE cinebharat_site_config
         SET site_name = ?, tagline = ?, primary_color = ?, accent_color = ?,
             bg_color = ?, font_family = ?, nav_items_json = ?, homepage_sections_json = ?,
             hero_config_json = ?, updated_at = datetime('now')
         WHERE website_id = ?`
      )
      .bind(
        String(snap.siteName || 'CineBharat Portal'),
        String(snap.tagline || ''),
        String(snap.primaryColor || '#D4AF37'),
        String(snap.accentColor || '#C62828'),
        String(snap.bgColor || '#101010'),
        String(snap.fontFamily || 'Cinzel'),
        String(snap.navItemsJson || '[]'),
        String(snap.homepageSectionsJson || '[]'),
        String(snap.heroConfigJson || '{}'),
        websiteId
      )
      .run();

    return jsonResponse({ ok: true, message: 'Revision restored safely.' });
  }

  // -------------------------------------------------------------------------
  // 2. Publish / Unpublish (Requires Verified Entitlement + Site Owner/Admin)
  // -------------------------------------------------------------------------
  if (action === 'set_publish_status') {
    if (!hasPortalPermission(access.portalRole, 'publish_site')) {
      return errorJson('Forbidden: publish_site permission required.', 403);
    }
    const targetStatus = body.publish === true ? 'published' : 'unpublished';
    if (targetStatus === 'published') {
      const approvalBlocked = await customerApprovalBlockedResponse(env, websiteId);
      if (approvalBlocked) return approvalBlocked;

      const entitlement = await checkDurablePackageEntitlement(env, websiteId, access.ownerId);
      const lic = await db
        .prepare(`SELECT status FROM cinebharat_template_licenses WHERE website_id = ? AND status = 'active' LIMIT 1`)
        .bind(websiteId)
        .first();
      if (!entitlement.canPublish && !lic) {
        return errorJson('Active purchased CineBharat licence is required before publishing.', 403);
      }
    }

    await db
      .prepare(
        `UPDATE customer_website_publications
         SET status = ?,
             published_at = CASE WHEN ? = 'published' AND (published_at IS NULL OR published_at = '') THEN datetime('now') ELSE published_at END,
             updated_at = datetime('now')
         WHERE website_id = ?`
      )
      .bind(targetStatus, targetStatus, websiteId)
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: access.portalRole,
      action: targetStatus === 'published' ? 'cinebharat_published' : 'cinebharat_unpublished',
      targetType: 'cinebharat_portal',
      targetId: websiteId,
    });
    return jsonResponse({ ok: true, status: targetStatus });
  }

  // -------------------------------------------------------------------------
  // 3. Movie Database CRUD
  // -------------------------------------------------------------------------
  if (action === 'upsert_movie') {
    if (!hasPortalPermission(access.portalRole, 'manage_movies')) {
      return errorJson('Forbidden: manage_movies permission required.', 403);
    }
    const id = Number(body.id || 0);
    const title = sanitizeText(body.title || '', 160);
    if (title.length < 2) return errorJson('Movie title is required.', 400);
    const slug = sanitizeSlug(body.slug || title, 'movie');
    const posterUrl = sanitizeImageUrl(body.posterUrl);
    const backdropUrl = sanitizeImageUrl(body.backdropUrl);
    const trailerUrl = body.trailerUrl ? (isStrictHttpsUrl(body.trailerUrl) ? String(body.trailerUrl).trim() : '') : '';
    const officialWebsite = body.officialWebsite
      ? isStrictHttpsUrl(body.officialWebsite)
        ? String(body.officialWebsite).trim()
        : ''
      : '';
    const ottWatchUrl = body.ottWatchUrl
      ? isStrictHttpsUrl(body.ottWatchUrl)
        ? String(body.ottWatchUrl).trim()
        : ''
      : '';
    const ottPlatform = sanitizeText(body.ottPlatform || '', 80);
    const ottVerified = body.ottVerified === true && Boolean(ottPlatform) ? 1 : 0;
    const status = ['released', 'upcoming', 'draft', 'archived'].includes(String(body.status || ''))
      ? String(body.status)
      : 'released';
    const featuredSlot = ['none', 'hero', 'trending', 'top_rated'].includes(String(body.featuredSlot || ''))
      ? String(body.featuredSlot)
      : 'none';
    const castCrewJson = Array.isArray(body.castCrew)
      ? JSON.stringify(body.castCrew.slice(0, 30))
      : JSON.stringify([]);
    const isSponsored = body.isSponsored === true ? 1 : 0;
    const sponsorLabel = isSponsored ? sanitizeText(body.sponsorLabel || 'Sponsored', 60) || 'Sponsored' : '';

    if (id > 0) {
      await db
        .prepare(
          `UPDATE cinebharat_movies
           SET slug = ?, title = ?, poster_url = ?, backdrop_url = ?, language = ?, industry = ?,
               release_date = ?, release_year = ?, genre = ?, runtime_minutes = ?, certification = ?,
               director = ?, producer = ?, cast_crew_json = ?, music_director = ?, production_company = ?,
               trailer_url = ?, synopsis = ?, official_website = ?, ott_platform = ?, ott_release_date = ?,
               ott_watch_url = ?, ott_verified = ?, status = ?, featured_slot = ?, is_sponsored = ?, sponsor_label = ?,
               updated_at = datetime('now')
           WHERE id = ? AND website_id = ?`
        )
        .bind(
          slug,
          title,
          posterUrl,
          backdropUrl,
          sanitizeText(body.language || 'Telugu', 50),
          sanitizeText(body.industry || 'Tollywood', 60),
          sanitizeText(body.releaseDate || '', 30),
          body.releaseYear ? Number(body.releaseYear) : null,
          sanitizeText(body.genre || 'Drama', 80),
          body.runtimeMinutes ? Number(body.runtimeMinutes) : 0,
          sanitizeText(body.certification || 'U/A', 20),
          sanitizeText(body.director || '', 120),
          sanitizeText(body.producer || '', 120),
          castCrewJson,
          sanitizeText(body.musicDirector || '', 120),
          sanitizeText(body.productionCompany || '', 120),
          trailerUrl,
          sanitizeText(body.synopsis || '', 2000),
          officialWebsite,
          ottPlatform,
          sanitizeText(body.ottReleaseDate || '', 30),
          ottWatchUrl,
          ottVerified,
          status,
          featuredSlot,
          isSponsored,
          sponsorLabel,
          id,
          websiteId
        )
        .run();
      return jsonResponse({ ok: true, id, slug });
    }

    const dup = await db
      .prepare('SELECT id FROM cinebharat_movies WHERE website_id = ? AND slug = ? LIMIT 1')
      .bind(websiteId, slug)
      .first();
    if (dup) return errorJson('A movie with this slug already exists in your portal.', 409);

    const ins = await db
      .prepare(
        `INSERT INTO cinebharat_movies (
          website_id, slug, title, poster_url, backdrop_url, language, industry, release_date,
          release_year, genre, runtime_minutes, certification, director, producer, cast_crew_json,
          music_director, production_company, trailer_url, synopsis, official_website,
          ott_platform, ott_release_date, ott_watch_url, ott_verified, status, featured_slot,
          is_sponsored, sponsor_label
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        websiteId,
        slug,
        title,
        posterUrl,
        backdropUrl,
        sanitizeText(body.language || 'Telugu', 50),
        sanitizeText(body.industry || 'Tollywood', 60),
        sanitizeText(body.releaseDate || '', 30),
        body.releaseYear ? Number(body.releaseYear) : null,
        sanitizeText(body.genre || 'Drama', 80),
        body.runtimeMinutes ? Number(body.runtimeMinutes) : 0,
        sanitizeText(body.certification || 'U/A', 20),
        sanitizeText(body.director || '', 120),
        sanitizeText(body.producer || '', 120),
        castCrewJson,
        sanitizeText(body.musicDirector || '', 120),
        sanitizeText(body.productionCompany || '', 120),
        trailerUrl,
        sanitizeText(body.synopsis || '', 2000),
        officialWebsite,
        ottPlatform,
        sanitizeText(body.ottReleaseDate || '', 30),
        ottWatchUrl,
        ottVerified,
        status,
        featuredSlot,
        isSponsored,
        sponsorLabel
      )
      .run();

    return jsonResponse({
      ok: true,
      id: Number((ins as { meta?: { last_row_id?: number } })?.meta?.last_row_id || 0),
      slug,
    }, 201);
  }

  if (action === 'delete_movie') {
    if (!hasPortalPermission(access.portalRole, 'manage_movies')) {
      return errorJson('Forbidden: manage_movies permission required.', 403);
    }
    const id = Number(body.id || 0);
    if (!Number.isInteger(id) || id <= 0) return errorJson('Valid movie id is required.', 400);
    await db.prepare('DELETE FROM cinebharat_movies WHERE id = ? AND website_id = ?').bind(id, websiteId).run();
    return jsonResponse({ ok: true, deletedId: id });
  }

  // -------------------------------------------------------------------------
  // 4. Verified Box Office Upsert (Mandatory Source URL & Verification Date)
  // -------------------------------------------------------------------------
  if (action === 'upsert_box_office') {
    if (!hasPortalPermission(access.portalRole, 'manage_box_office')) {
      return errorJson('Forbidden: manage_box_office permission required.', 403);
    }
    const movieId = Number(body.movieId || 0);
    if (!Number.isInteger(movieId) || movieId <= 0) return errorJson('Valid movieId is required.', 400);

    const movie = await db
      .prepare('SELECT id FROM cinebharat_movies WHERE id = ? AND website_id = ? LIMIT 1')
      .bind(movieId, websiteId)
      .first();
    if (!movie) return errorJson('Movie not found in this portal.', 404);

    const dataStatus = body.dataStatus === 'not_available' ? 'not_available' : 'verified';
    const sourceUrl = sanitizeText(body.sourceUrl || '', 500);
    const verifiedDate = sanitizeText(body.verifiedDate || '', 30);

    if (dataStatus === 'verified') {
      if (!isStrictHttpsUrl(sourceUrl)) {
        return errorJson(
          'A valid verification source URL (https://...) is mandatory before publishing box office numbers.',
          400
        );
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(verifiedDate)) {
        return errorJson(
          'A valid verification date (YYYY-MM-DD) is mandatory for box office figures.',
          400
        );
      }
    }

    const numOrNull = (val: unknown) =>
      dataStatus === 'not_available' || val === null || val === undefined || val === ''
        ? null
        : Number(val);

    await db
      .prepare(
        `INSERT INTO cinebharat_box_office (
          website_id, movie_id, opening_day_inr, first_weekend_inr, daily_collections_json,
          domestic_collection_inr, overseas_collection_inr, worldwide_collection_inr,
          budget_inr, verdict, source_url, verified_date, data_status, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(movie_id) DO UPDATE SET
          opening_day_inr = excluded.opening_day_inr,
          first_weekend_inr = excluded.first_weekend_inr,
          daily_collections_json = excluded.daily_collections_json,
          domestic_collection_inr = excluded.domestic_collection_inr,
          overseas_collection_inr = excluded.overseas_collection_inr,
          worldwide_collection_inr = excluded.worldwide_collection_inr,
          budget_inr = excluded.budget_inr,
          verdict = excluded.verdict,
          source_url = excluded.source_url,
          verified_date = excluded.verified_date,
          data_status = excluded.data_status,
          updated_at = datetime('now')`
      )
      .bind(
        websiteId,
        movieId,
        numOrNull(body.openingDayInr),
        numOrNull(body.firstWeekendInr),
        JSON.stringify(Array.isArray(body.dailyCollections) ? body.dailyCollections.slice(0, 60) : []),
        numOrNull(body.domesticCollectionInr),
        numOrNull(body.overseasCollectionInr),
        numOrNull(body.worldwideCollectionInr),
        numOrNull(body.budgetInr),
        dataStatus === 'not_available' ? '' : sanitizeText(body.verdict || '', 60),
        dataStatus === 'not_available' ? '' : sourceUrl,
        dataStatus === 'not_available' ? '' : verifiedDate,
        dataStatus
      )
      .run();

    return jsonResponse({ ok: true, movieId, dataStatus });
  }

  // -------------------------------------------------------------------------
  // 5. Critic Reviews & Audience Moderation
  // -------------------------------------------------------------------------
  if (action === 'write_critic_review') {
    if (!hasPortalPermission(access.portalRole, 'write_critic_review')) {
      return errorJson('Forbidden: movie_reviewer/editor/admin permission required for critic reviews.', 403);
    }
    const movieId = Number(body.movieId || 0);
    const rating = Number(body.rating);
    const title = sanitizeText(body.title || '', 140);
    const reviewBody = sanitizeText(body.body || '', 3000);
    if (!Number.isInteger(movieId) || movieId <= 0 || !Number.isFinite(rating) || rating < 0 || rating > 10) {
      return errorJson('Valid movieId and rating (0-10) required.', 400);
    }
    if (reviewBody.length < 15) return errorJson('Critic review text must be at least 15 characters.', 400);

    const movie = await db
      .prepare('SELECT id FROM cinebharat_movies WHERE id = ? AND website_id = ? LIMIT 1')
      .bind(movieId, websiteId)
      .first();
    if (!movie) return errorJson('Movie not found.', 404);

    await db
      .prepare(
        `INSERT INTO cinebharat_movie_reviews (
          website_id, movie_id, reviewer_user_id, reviewer_name, review_type,
          rating, title, body, spoiler_warning, verified_user, moderation_status
        ) VALUES (?, ?, ?, ?, 'critic', ?, ?, ?, ?, 1, 'approved')
        ON CONFLICT(website_id, movie_id, reviewer_user_id, review_type) DO UPDATE SET
          rating = excluded.rating,
          title = excluded.title,
          body = excluded.body,
          spoiler_warning = excluded.spoiler_warning,
          moderation_status = 'approved',
          updated_at = datetime('now')`
      )
      .bind(
        websiteId,
        movieId,
        auth.user.id,
        auth.user.fullName || 'Editorial Critic',
        rating,
        title,
        reviewBody,
        body.spoilerWarning === true ? 1 : 0
      )
      .run();

    await recomputeMovieRatings(db, websiteId, movieId);
    return jsonResponse({ ok: true, message: 'Critic review published.' });
  }

  if (action === 'moderate_review') {
    if (!hasPortalPermission(access.portalRole, 'moderate_reviews')) {
      return errorJson('Forbidden: moderate_reviews permission required.', 403);
    }
    const reviewId = Number(body.reviewId || 0);
    const decision = String(body.decision || '');
    if (!Number.isInteger(reviewId) || reviewId <= 0 || !['approved', 'rejected', 'flagged'].includes(decision)) {
      return errorJson('Valid reviewId and moderation decision required.', 400);
    }
    const row = await db
      .prepare('SELECT id, movie_id FROM cinebharat_movie_reviews WHERE id = ? AND website_id = ? LIMIT 1')
      .bind(reviewId, websiteId)
      .first<{ id: number; movie_id: number }>();
    if (!row) return errorJson('Review not found.', 404);

    await db
      .prepare(
        `UPDATE cinebharat_movie_reviews
         SET moderation_status = ?, updated_at = datetime('now')
         WHERE id = ? AND website_id = ?`
      )
      .bind(decision, reviewId, websiteId)
      .run();

    await recomputeMovieRatings(db, websiteId, row.movie_id);
    return jsonResponse({ ok: true, reviewId, decision });
  }

  if (action === 'delete_review') {
    if (!hasPortalPermission(access.portalRole, 'moderate_reviews')) {
      return errorJson('Forbidden: moderate_reviews permission required.', 403);
    }
    const reviewId = Number(body.reviewId || 0);
    const row = await db
      .prepare('SELECT id, movie_id FROM cinebharat_movie_reviews WHERE id = ? AND website_id = ? LIMIT 1')
      .bind(reviewId, websiteId)
      .first<{ id: number; movie_id: number }>();
    if (!row) return errorJson('Review not found.', 404);
    await db.prepare('DELETE FROM cinebharat_movie_reviews WHERE id = ? AND website_id = ?').bind(reviewId, websiteId).run();
    await recomputeMovieRatings(db, websiteId, row.movie_id);
    return jsonResponse({ ok: true, deletedId: reviewId });
  }

  // -------------------------------------------------------------------------
  // 6. Cinema News CRUD
  // -------------------------------------------------------------------------
  if (action === 'upsert_news') {
    if (!hasPortalPermission(access.portalRole, 'manage_news')) {
      return errorJson('Forbidden: manage_news permission required.', 403);
    }
    const id = Number(body.id || 0);
    const title = sanitizeText(body.title || '', 180);
    const content = sanitizeText(body.content || '', 10000);
    if (title.length < 4 || content.length < 20) {
      return errorJson('Article title and content are required.', 400);
    }
    const slug = sanitizeSlug(body.slug || title, 'news');
    const category = [
      'announcements',
      'trailers',
      'casting',
      'production',
      'music',
      'awards',
      'events',
      'industry',
    ].includes(String(body.category || ''))
      ? String(body.category)
      : 'announcements';
    const status = ['draft', 'published', 'archived'].includes(String(body.status || ''))
      ? String(body.status)
      : 'draft';
    const authorName = sanitizeText(body.authorName || auth.user.fullName || 'Editorial Desk', 100);
    const featuredImage = sanitizeImageUrl(body.featuredImage);
    const isSponsored = body.isSponsored === true ? 1 : 0;
    const sponsorLabel = isSponsored ? sanitizeText(body.sponsorLabel || 'Sponsored Article', 60) || 'Sponsored Article' : '';
    const publishedAt =
      status === 'published'
        ? sanitizeText(body.publishedAt || new Date().toISOString().slice(0, 10), 30)
        : sanitizeText(body.publishedAt || '', 30);

    if (id > 0) {
      await db
        .prepare(
          `UPDATE cinebharat_news
           SET slug = ?, title = ?, author_name = ?, published_at = ?, category = ?, featured_image = ?,
               content = ?, seo_title = ?, seo_description = ?, is_sponsored = ?, sponsor_label = ?,
               status = ?, updated_at = datetime('now')
           WHERE id = ? AND website_id = ?`
        )
        .bind(
          slug,
          title,
          authorName,
          publishedAt,
          category,
          featuredImage,
          content,
          sanitizeText(body.seoTitle || title, 160),
          sanitizeText(body.seoDescription || content.slice(0, 155), 320),
          isSponsored,
          sponsorLabel,
          status,
          id,
          websiteId
        )
        .run();
      return jsonResponse({ ok: true, id, slug });
    }

    const ins = await db
      .prepare(
        `INSERT INTO cinebharat_news (
          website_id, slug, title, author_name, published_at, category, featured_image,
          content, seo_title, seo_description, is_sponsored, sponsor_label, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        websiteId,
        slug,
        title,
        authorName,
        publishedAt,
        category,
        featuredImage,
        content,
        sanitizeText(body.seoTitle || title, 160),
        sanitizeText(body.seoDescription || content.slice(0, 155), 320),
        isSponsored,
        sponsorLabel,
        status
      )
      .run();

    return jsonResponse({
      ok: true,
      id: Number((ins as { meta?: { last_row_id?: number } })?.meta?.last_row_id || 0),
      slug,
    }, 201);
  }

  if (action === 'delete_news') {
    if (!hasPortalPermission(access.portalRole, 'manage_news')) {
      return errorJson('Forbidden: manage_news permission required.', 403);
    }
    const id = Number(body.id || 0);
    await db.prepare('DELETE FROM cinebharat_news WHERE id = ? AND website_id = ?').bind(id, websiteId).run();
    return jsonResponse({ ok: true, deletedId: id });
  }

  // -------------------------------------------------------------------------
  // 7. Advertising, AdSense & Affiliate Operations
  // -------------------------------------------------------------------------
  if (action === 'update_adsense') {
    if (!hasPortalPermission(access.portalRole, 'manage_ads')) {
      return errorJson('Forbidden: manage_ads permission required.', 403);
    }
    const clientId = sanitizeText(body.adsenseClientId || '', 60);
    const validClient = /^ca-pub-\d{10,20}$/.test(clientId);
    const enabled = body.adsenseEnabled === true && validClient ? 1 : 0;
    const status = validClient ? 'configured' : 'setup_required';
    if (body.adsenseEnabled === true && !validClient) {
      return errorJson('Valid Google AdSense publisher ID (ca-pub-XXXXXXXXXXXXXXXX) required to enable AdSense.', 400);
    }
    await db
      .prepare(
        `UPDATE cinebharat_site_config
         SET adsense_client_id = ?, adsense_enabled = ?, adsense_status = ?, updated_at = datetime('now')
         WHERE website_id = ?`
      )
      .bind(clientId, enabled, status, websiteId)
      .run();
    return jsonResponse({ ok: true, adsenseStatus: status, adsenseEnabled: Boolean(enabled) });
  }

  if (action === 'upsert_ad') {
    if (!hasPortalPermission(access.portalRole, 'manage_ads')) {
      return errorJson('Forbidden: manage_ads permission required.', 403);
    }
    const id = Number(body.id || 0);
    const title = sanitizeText(body.title || '', 140);
    if (title.length < 2) return errorJson('Advertisement title is required.', 400);
    const placement = ['hero_banner', 'sidebar', 'in_feed', 'movie_detail', 'footer', 'sponsored_article', 'banner'].includes(String(body.placement || ''))
      ? String(body.placement)
      : 'banner';
    const adType = ['banner', 'sponsored_movie', 'sponsored_article', 'ticket_affiliate', 'ott_affiliate', 'youtube_embed', 'adsense_slot'].includes(String(body.adType || ''))
      ? String(body.adType)
      : 'banner';
    const sponsorName = sanitizeText(body.sponsorName || '', 100);
    const sponsorLabel = sanitizeText(body.sponsorLabel || 'Sponsored', 60) || 'Sponsored';
    const mediaUrl = sanitizeImageUrl(body.mediaUrl);
    const targetUrl = body.targetUrl && isStrictHttpsUrl(body.targetUrl) ? String(body.targetUrl).trim() : '';
    const youtubeUrl = body.youtubeUrl && isStrictHttpsUrl(body.youtubeUrl) ? String(body.youtubeUrl).trim() : '';
    const isActive = body.isActive === true ? 1 : 0;
    const verifiedRevenueInr = Math.max(0, Number(body.verifiedRevenueInr || 0));
    const revenueStatus = ['none', 'pending', 'estimated', 'received'].includes(String(body.revenueStatus || ''))
      ? String(body.revenueStatus)
      : 'none';
    const revenueNote = sanitizeText(body.revenueSourceNote || '', 240);

    if (id > 0) {
      await db
        .prepare(
          `UPDATE cinebharat_ads
           SET title = ?, placement = ?, ad_type = ?, sponsor_name = ?, sponsor_label = ?,
               media_url = ?, target_url = ?, youtube_url = ?, is_active = ?,
               verified_revenue_inr = ?, revenue_status = ?, revenue_source_note = ?,
               updated_at = datetime('now')
           WHERE id = ? AND website_id = ?`
        )
        .bind(
          title, placement, adType, sponsorName, sponsorLabel,
          mediaUrl, targetUrl, youtubeUrl, isActive,
          verifiedRevenueInr, revenueStatus, revenueNote, id, websiteId
        )
        .run();
      return jsonResponse({ ok: true, id });
    }

    const ins = await db
      .prepare(
        `INSERT INTO cinebharat_ads (
          website_id, title, placement, ad_type, sponsor_name, sponsor_label,
          media_url, target_url, youtube_url, is_active, verified_revenue_inr,
          revenue_status, revenue_source_note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        websiteId, title, placement, adType, sponsorName, sponsorLabel,
        mediaUrl, targetUrl, youtubeUrl, isActive, verifiedRevenueInr,
        revenueStatus, revenueNote
      )
      .run();
    return jsonResponse({
      ok: true,
      id: Number((ins as { meta?: { last_row_id?: number } })?.meta?.last_row_id || 0),
    }, 201);
  }

  if (action === 'delete_ad') {
    if (!hasPortalPermission(access.portalRole, 'manage_ads')) {
      return errorJson('Forbidden: manage_ads permission required.', 403);
    }
    await db.prepare('DELETE FROM cinebharat_ads WHERE id = ? AND website_id = ?').bind(Number(body.id || 0), websiteId).run();
    return jsonResponse({ ok: true });
  }

  if (action === 'update_enquiry_status') {
    if (!hasPortalPermission(access.portalRole, 'manage_enquiries')) {
      return errorJson('Forbidden: manage_enquiries permission required.', 403);
    }
    const enquiryId = Number(body.enquiryId || 0);
    const status = ['new', 'reviewing', 'approved', 'declined'].includes(String(body.status || ''))
      ? String(body.status)
      : 'reviewing';
    await db
      .prepare(`UPDATE cinebharat_advertiser_enquiries SET status = ?, updated_at = datetime('now') WHERE id = ? AND website_id = ?`)
      .bind(status, enquiryId, websiteId)
      .run();
    return jsonResponse({ ok: true, enquiryId, status });
  }

  // -------------------------------------------------------------------------
  // 8. 7-Role Portal RBAC Assignment
  // -------------------------------------------------------------------------
  if (action === 'assign_role' || action === 'remove_role') {
    if (!hasPortalPermission(access.portalRole, 'manage_roles')) {
      return errorJson('Forbidden: portal admin/super_admin role is required to manage portal roles.', 403);
    }
    const targetEmail = sanitizeText(body.userEmail || '', 160).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      return errorJson('Valid userEmail is required.', 400);
    }
    if (action === 'remove_role') {
      await db
        .prepare('DELETE FROM cinebharat_portal_roles WHERE website_id = ? AND LOWER(user_email) = LOWER(?)')
        .bind(websiteId, targetEmail)
        .run();
      return jsonResponse({ ok: true, removedEmail: targetEmail });
    }

    const portalRole = String(body.portalRole || 'registered_user') as CineBharatPortalRole;
    if (!['super_admin', 'admin', 'editor', 'movie_reviewer', 'news_writer', 'advertiser', 'registered_user'].includes(portalRole)) {
      return errorJson('Invalid CineBharat portal role.', 400);
    }
    if ((portalRole === 'super_admin' || portalRole === 'admin') && !access.isSiteOwner && access.portalRole !== 'super_admin') {
      return errorJson('Only the portal Super Admin or site owner may assign admin roles.', 403);
    }

    await db
      .prepare(
        `INSERT INTO cinebharat_portal_roles (
          website_id, user_id, user_email, portal_role, status, assigned_by, updated_at
        ) VALUES (?, ?, ?, ?, 'active', ?, datetime('now'))
        ON CONFLICT(website_id, user_email) DO UPDATE SET
          portal_role = excluded.portal_role,
          status = 'active',
          assigned_by = excluded.assigned_by,
          updated_at = datetime('now')`
      )
      .bind(websiteId, sanitizeText(body.userId || '', 120), targetEmail, portalRole, auth.user.email)
      .run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: access.portalRole,
      action: 'cinebharat_role_assigned',
      targetType: 'cinebharat_portal_roles',
      targetId: websiteId,
      details: { portalRole },
    });

    return jsonResponse({ ok: true, userEmail: targetEmail, portalRole });
  }

  return errorJson('Unsupported CineBharat management action.', 400);
}
