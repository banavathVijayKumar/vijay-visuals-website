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

  // Fetch all websites owned by or delegated (active tenant_memberships) to this user
  let websitesRes: { results: any[]; meta?: any };
  try {
    try {
      websitesRes = await env.DB.prepare(
        `SELECT rowid AS tenant_row_id, website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
         FROM customer_website_publications
         WHERE owner_id = ? OR owner_id = ?
            OR website_id IN (
              SELECT website_id FROM tenant_memberships
              WHERE (user_id = ? OR user_id = ? OR LOWER(email) = LOWER(?)) AND status = 'active'
            )
         ORDER BY updated_at DESC`
      )
        .bind(userId, authSub, userId, authSub, auth.user.email || '')
        .all<Record<string, any>>();
    } catch {
      websitesRes = await env.DB.prepare(
        `SELECT rowid AS tenant_row_id, website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
         FROM customer_website_publications
         WHERE owner_id = ? OR owner_id = ?
         ORDER BY updated_at DESC`
      )
        .bind(userId, authSub)
        .all<Record<string, any>>();
    }
  } catch {
    websitesRes = { results: [], meta: {} };
  }

  const websites = (websitesRes.results || []).map((row) => {
    let parsed: Record<string, any> = {};
    try {
      parsed = row.website_json ? JSON.parse(row.website_json) : {};
    } catch {}
    return {
      id: Number(row.tenant_row_id || 0),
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

    // Load hosting grants (no provider credentials exposed)
    let hostingGrants: any[] = [];
    try {
      const hr = await env.DB.prepare(
        `SELECT hg.id, hg.hosting_plan_code, hg.domain_name, hg.grant_mode, hg.status, hg.provider_confirmed,
                hg.storage_limit_gb, hg.bandwidth_limit_gb, hg.backup_enabled, hg.auto_renew, hg.expiry_date,
                COALESCE(hc.name, hg.hosting_plan_code) AS plan_name
         FROM owner_hosting_grants hg
         LEFT JOIN hosting_plans_catalog hc ON hc.plan_code = hg.hosting_plan_code
         WHERE hg.website_id = ? ORDER BY hg.created_at DESC`
      ).bind(w.websiteId).all();
      hostingGrants = hr.results || [];
    } catch {}

    // Load customer-safe resale package / pricing & invoices (NEVER expose Owner cost/margin!)
    let resaleDeal: Record<string, any> | null = null;
    try {
      const dealRow = await env.DB.prepare(
        `SELECT id, deal_number, package_name, billing_cycle, base_package_inr, design_charge_inr,
                development_charge_inr, domain_charge_inr, hosting_charge_inr, maintenance_charge_inr,
                addons_json, addons_total_inr, discount_inr, selling_price_inr, payment_mode, payment_status,
                auto_renew, renewal_date, expiry_date, customer_edit_access, customer_publish_permission, deal_status
         FROM owner_reseller_deals WHERE website_id = ? LIMIT 1`
      ).bind(w.websiteId).first<Record<string, any>>();
      if (dealRow) {
        let parsedAddons: unknown[] = [];
        try {
          parsedAddons = dealRow.addons_json ? JSON.parse(String(dealRow.addons_json)) : [];
        } catch {}
        resaleDeal = {
          id: Number(dealRow.id),
          dealNumber: String(dealRow.deal_number),
          packageName: String(dealRow.package_name),
          billingCycle: String(dealRow.billing_cycle),
          basePackageInr: Number(dealRow.base_package_inr || 0),
          designChargeInr: Number(dealRow.design_charge_inr || 0),
          developmentChargeInr: Number(dealRow.development_charge_inr || 0),
          domainChargeInr: Number(dealRow.domain_charge_inr || 0),
          hostingChargeInr: Number(dealRow.hosting_charge_inr || 0),
          maintenanceChargeInr: Number(dealRow.maintenance_charge_inr || 0),
          addons: parsedAddons,
          discountInr: Number(dealRow.discount_inr || 0),
          sellingPriceInr: Number(dealRow.selling_price_inr || 0),
          paymentMode: String(dealRow.payment_mode),
          paymentStatus: String(dealRow.payment_status),
          autoRenew: Boolean(dealRow.auto_renew),
          renewalDate: dealRow.renewal_date || null,
          expiryDate: dealRow.expiry_date || null,
          customerEditAccess: Boolean(dealRow.customer_edit_access),
          customerPublishPermission: Boolean(dealRow.customer_publish_permission),
          dealStatus: String(dealRow.deal_status),
        };
      }
    } catch {}

    let invoices: any[] = [];
    try {
      const invRes = await env.DB.prepare(
        `SELECT id, invoice_number, subtotal_inr, discount_inr, gst_percent, gst_amount_inr, total_inr,
                payment_method, razorpay_payment_id, external_receipt_ref, status, issued_at
         FROM owner_reseller_invoices WHERE website_id = ? ORDER BY issued_at DESC LIMIT 25`
      ).bind(w.websiteId).all();
      invoices = invRes.results || [];
    } catch {}

    // Load customer-safe offline Cash/UPI/Bank payment entries so split payments and balances are transparent
    let offlinePayments: any[] = [];
    let offlineSummary = {
      totalVerifiedInr: 0,
      totalPendingInr: 0,
      expectedAmountInr: Number(resaleDeal?.sellingPriceInr || 0),
    };
    try {
      const offRes = await env.DB.prepare(
        `SELECT id, method, amount_inr, expected_amount_inr, payment_kind, status, payment_date,
                reference_number, receipt_note, created_at, verified_at
         FROM offline_payment_records
         WHERE website_id = ?
         ORDER BY created_at DESC
         LIMIT 25`
      ).bind(w.websiteId).all<Record<string, any>>();
      offlinePayments = (offRes.results || []).map((row) => ({
        id: Number(row.id),
        method: String(row.method || 'cash'),
        amountInr: Number(row.amount_inr || 0),
        expectedAmountInr: Number(row.expected_amount_inr || 0),
        paymentKind: String(row.payment_kind || 'full'),
        status: String(row.status || 'recorded'),
        paymentDate: row.payment_date || null,
        referenceNumber: String(row.reference_number || ''),
        receiptNote: String(row.receipt_note || ''),
        createdAt: row.created_at || null,
        verifiedAt: row.verified_at || null,
      }));
      offlineSummary.totalVerifiedInr = offlinePayments
        .filter((p) => p.status === 'verified')
        .reduce((sum, p) => sum + Number(p.amountInr || 0), 0);
      offlineSummary.totalPendingInr = offlinePayments
        .filter((p) => p.status === 'recorded' || p.status === 'pending')
        .reduce((sum, p) => sum + Number(p.amountInr || 0), 0);
      const maxExpected = offlinePayments.reduce(
        (m, p) => Math.max(m, Number(p.expectedAmountInr || 0)),
        Number(resaleDeal?.sellingPriceInr || 0)
      );
      offlineSummary.expectedAmountInr = maxExpected;
    } catch {}

    // Load active/latest subscription metadata (cycle, expiry) for customer dashboard display
    let subscription: Record<string, any> | null = null;
    try {
      const subMeta = await env.DB.prepare(
        `SELECT plan_code, status, billing_cycle, current_period_start, current_period_end, cancel_at_period_end
         FROM tenant_subscriptions
         WHERE website_id = ? OR owner_id = ? OR owner_id = ?
         ORDER BY id DESC LIMIT 1`
      )
        .bind(w.websiteId, userId, authSub)
        .first<Record<string, any>>();
      if (subMeta?.plan_code) {
        subscription = {
          planCode: String(subMeta.plan_code),
          status: String(subMeta.status || 'active'),
          billingCycle: String(subMeta.billing_cycle || 'one_time'),
          currentPeriodStart: subMeta.current_period_start || null,
          currentPeriodEnd: subMeta.current_period_end || null,
          cancelAtPeriodEnd: Boolean(subMeta.cancel_at_period_end),
        };
      }
    } catch {}

    // Resolve authoritative packageCode from durable entitlements / active subscriptions
    // when website_json does not already carry it (e.g. reseller deals + offline settlements).
    let authoritativePackageCode = w.packageCode;
    let authoritativePackageName = w.packageName;
    const isDealLocked =
      resaleDeal && (resaleDeal.dealStatus === 'suspended' || resaleDeal.dealStatus === 'revoked');
    if (isDealLocked) {
      authoritativePackageCode = 'free-start';
      authoritativePackageName = 'Suspended';
    } else {
      try {
        const entRow = await env.DB.prepare(
          `SELECT le.plan_code, COALESCE(sp.name, '') AS plan_name
           FROM tenant_lifetime_entitlements le
           LEFT JOIN subscription_plans sp ON sp.code = le.plan_code
           WHERE le.website_id = ? AND le.status = 'active'
           ORDER BY CASE le.entitlement_type
             WHEN 'one_time_purchase' THEN 3
             WHEN 'owner_comp' THEN 2
             ELSE 1
           END DESC, le.id DESC
           LIMIT 1`
        )
          .bind(w.websiteId)
          .first<{ plan_code: string; plan_name: string }>();
        if (entRow?.plan_code) {
          authoritativePackageCode = String(entRow.plan_code);
          authoritativePackageName =
            String(entRow.plan_name || '').trim() || resaleDeal?.packageName || authoritativePackageName;
        }
      } catch {}

      if (!authoritativePackageCode || authoritativePackageCode === 'free-start') {
        try {
          const subRow = await env.DB.prepare(
            `SELECT ts.plan_code, COALESCE(sp.name, '') AS plan_name
             FROM tenant_subscriptions ts
             LEFT JOIN subscription_plans sp ON sp.code = ts.plan_code
             WHERE (ts.owner_id = ? OR ts.owner_id = ?) AND ts.status = 'active'
             ORDER BY ts.id DESC
             LIMIT 1`
          )
            .bind(userId, authSub)
            .first<{ plan_code: string; plan_name: string }>();
          if (subRow?.plan_code) {
            authoritativePackageCode = String(subRow.plan_code);
            authoritativePackageName =
              String(subRow.plan_name || '').trim() || resaleDeal?.packageName || authoritativePackageName;
          }
        } catch {}
      }
    }

    dashboardWebsites.push({
      ...w,
      packageCode: authoritativePackageCode,
      packageName: authoritativePackageName || resaleDeal?.packageName || w.packageName,
      canEdit: auth.user.isOwner || !resaleDeal || (resaleDeal.dealStatus === 'active' && resaleDeal.customerEditAccess),
      canPublish: auth.user.isOwner || !resaleDeal || (resaleDeal.dealStatus === 'active' && resaleDeal.customerPublishPermission),
      productCount,
      orderCount,
      totalRevenue,
      lastOrderAt,
      domains,
      hostingGrants,
      resaleDeal,
      invoices,
      offlinePayments,
      offlineSummary,
      subscription,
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
