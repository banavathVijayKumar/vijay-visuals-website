// ============================================================================
// GET /api/customer/dashboard — Authenticated Customer's Own Dashboard Data
// Returns websites, products, orders, domains, apps, services for the caller's
// owned tenant publications only. Strictly scoped to verified Supabase user.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  errorJson,
  json,
  sanitizeText,
  writeAuditLog,
  checkRateLimit,
  rateLimitResponse,
  getClientIp,
} from '../_shared';
import { requireTenantOwnerAccess } from '../_tenantAccess';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const userId = auth.user.id;
  const authSub = auth.user.authSubject;

  // Rate limit: 30 requests per minute per IP per endpoint
  const rl = await checkRateLimit(env, `customer_api_dashboard:${getClientIp(request)}`, 30, 60);
  if (!rl.allowed) return rateLimitResponse(rl, 'Dashboard request rate limit exceeded. Please slow down.');

  // Fetch all websites owned by this user
  let websitesRes: { results: any[]; meta?: any };
  try {
    websitesRes = await env.DB.prepare(
      `SELECT website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
       FROM customer_website_publications
       WHERE owner_id = ? OR owner_id = ?
       ORDER BY updated_at DESC`
    )
      .bind(userId, authSub)
      .all<{
        website_id: string;
        owner_id: string;
        public_slug: string;
        business_name: string;
        website_json: string;
        status: string;
        published_at: string | null;
        created_at: string;
        updated_at: string;
      }>();
  } catch {
    websitesRes = { results: [], meta: {} };
  }

  const websites = (websitesRes.results || []).map((row) => {
    let parsed: Record<string, any> = {};
    try {
      parsed = row.website_json ? JSON.parse(row.website_json) : {};
    } catch {}
    return {
      websiteId: row.website_id,
      publicSlug: row.public_slug,
      businessName: row.business_name,
      status: row.status,
      published: row.status === 'published',
      publishedAt: row.published_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      templateId: parsed.templateId || '',
      templateName: parsed.templateName || '',
      packageCode: parsed.packageCode || '',
      packageName: parsed.packageName || '',
      primaryColor: parsed.primaryColor || '#D4AF37',
      accentColor: parsed.accentColor || '#0D0D12',
      fontFamily: parsed.fontFamily || 'Inter',
      enabledModules: parsed.modules || {
        ecommerce: true,
        cartCheckout: true,
        gallery: true,
        bookings: false,
        whatsappOrder: true,
        reviews: false,
        wishlist: false,
        coupons: false,
        wholesale: false,
      },
    };
  });

  // For each website, count products and orders
  const dashboardWebsites = [];
  for (const w of websites) {
    let productCount = 0;
    let orderCount = 0;
    let totalRevenue = 0;
    let lastOrderAt: string | null = null;

    try {
      const pc = await env.DB.prepare(
        'SELECT COUNT(*) AS count FROM store_products WHERE website_id = ?'
      ).bind(w.websiteId).first<{ count: number }>();
      productCount = Number(pc?.count || 0);
    } catch {}

    try {
      const oc = await env.DB.prepare(
        `SELECT COUNT(*) AS count, COALESCE(SUM(total_inr), 0) AS revenue, MAX(created_at) AS last_order
         FROM store_orders WHERE website_id = ?`
      ).bind(w.websiteId).first<{ count: number; revenue: number; last_order: string | null }>();
      orderCount = Number(oc?.count || 0);
      totalRevenue = Number(oc?.revenue || 0);
      lastOrderAt = oc?.last_order || null;
    } catch {}

    // Get domains for this website
    let domains: any[] = [];
    try {
      const dr = await env.DB.prepare(
        `SELECT id, domain_name, status, ssl_status, dns_verification_status, is_primary, expiry_date, renewal_date
         FROM tenant_domains WHERE website_id = ? ORDER BY is_primary DESC, created_at DESC`
      ).bind(w.websiteId).all();
      domains = (dr.results || []).map((d: any) => ({
        id: d.id,
        domain: d.domain_name,
        status: d.status,
        sslStatus: d.ssl_status,
        dnsStatus: d.dns_verification_status,
        isPrimary: Boolean(d.is_primary),
        expiryDate: d.expiry_date,
        renewalDate: d.renewal_date,
      }));
    } catch {}

    dashboardWebsites.push({
      ...w,
      productCount,
      orderCount,
      totalRevenue,
      lastOrderAt,
      domains,
    });
  }

  await writeAuditLog(env, {
    actorId: userId,
    actorRole: auth.user.platformRole,
    action: 'customer_dashboard_viewed',
    targetType: 'customer_dashboard',
    targetId: userId,
    details: { websiteCount: dashboardWebsites.length },
  });

  return json({
    ok: true,
    user: {
      id: auth.user.id,
      email: auth.user.email,
      fullName: auth.user.fullName,
      role: auth.user.platformRole,
    },
    websites: dashboardWebsites,
  });
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204 });
}
