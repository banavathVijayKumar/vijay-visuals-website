// ============================================================================
// GET /api/customer/services
// Customer Dashboard "My Services" Endpoint:
//   - MY DOMAINS (with registrant details, expiry, renewal price, nameservers, status)
//   - MY HOSTING (provider, plan, website/domain connected, SSL/backups/usage, expiry)
//   - MY WEBSITE (selected package, template, status, domain, hosting status)
//   - RENEWAL HISTORY & PAYMENT HISTORY
// Strictly scoped to authenticated user's owner_id / authSubject (no leakage!).
// ============================================================================

import { requireUser } from '../_auth';
import { PagesContext, errorJson, handleOptions, jsonResponse } from '../_shared';
import { getResellerClubCredentialsStatus } from '../reseller/_domainProvider';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const userId = auth.user.id;
  const authSub = auth.user.authSubject;

  try {
    const [
      websitesRes,
      domainsRes,
      hostingRes,
      ordersRes,
      renewalsRes,
      subscriptionsRes,
    ] = await Promise.all([
      env.DB.prepare(
        `SELECT rowid, website_id, owner_id, public_slug, business_name, website_json, status, published_at, updated_at
         FROM customer_website_publications
         WHERE owner_id = ? OR owner_id = ?
         ORDER BY updated_at DESC`
      )
        .bind(userId, authSub)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT td.*, m.registrant_name, m.registrant_email, m.registration_date,
                m.nameservers_json, m.transfer_status, m.initial_price_inr,
                m.renewal_price_inr, m.auto_renew_consent_at, m.provider_key, m.provider_order_id
         FROM tenant_domains td
         LEFT JOIN tenant_domain_reseller_meta m ON m.domain_id = td.id
         WHERE td.owner_id = ? OR td.owner_id = ?
         ORDER BY td.is_primary DESC, td.created_at DESC`
      )
        .bind(userId, authSub)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT h.*, p.business_name, p.public_slug
         FROM tenant_hosting_accounts h
         LEFT JOIN customer_website_publications p ON p.website_id = h.website_id
         WHERE h.owner_id = ? OR h.owner_id = ?
         ORDER BY h.created_at DESC`
      )
        .bind(userId, authSub)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT id, idempotency_key, website_id, order_type, domain_name, hosting_plan_code,
                website_plan_code, billing_years, provider_key, provider_transaction_ref,
                provider_confirmed, payment_gateway, gateway_order_id, payment_status,
                service_status, subtotal_inr, tax_inr, total_payable_inr, renewal_price_inr,
                tax_snapshot_json, environment, created_at
         FROM reseller_service_orders
         WHERE owner_id = ? OR owner_id = ?
         ORDER BY created_at DESC LIMIT 100`
      )
        .bind(userId, authSub)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT * FROM service_renewal_history
         WHERE owner_id = ? OR owner_id = ?
         ORDER BY created_at DESC LIMIT 100`
      )
        .bind(userId, authSub)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT * FROM tenant_subscriptions
         WHERE owner_id = ? OR owner_id = ?
         ORDER BY id DESC`
      )
        .bind(userId, authSub)
        .all<Record<string, unknown>>(),
    ]);

    const domains = domainsRes.results || [];
    const hosting = hostingRes.results || [];
    const subs = subscriptionsRes.results || [];

    const websites = (websitesRes.results || []).map((w) => {
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(String(w.website_json || '{}')) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
      const wId = String(w.website_id || '');
      const connectedDomains = domains.filter((d) => String(d.website_id) === wId);
      const primaryDom =
        connectedDomains.find((d) => Number(d.is_primary) === 1) || connectedDomains[0] || null;
      const hostAcct = hosting.find((h) => String(h.website_id) === wId) || null;
      const activeSub = subs.find((s) => String(s.website_id) === wId) || subs[0] || null;

      return {
        tenantId: Number(w.rowid || 0),
        websiteId: wId,
        slug: String(w.public_slug || ''),
        businessName: String(w.business_name || ''),
        websiteStatus: String(w.status || 'unpublished'),
        packageCode: String(activeSub?.plan_code || parsed.planCode || parsed.planTier || 'draft'),
        templateId: String(parsed.templateId || 'custom-business'),
        templateName: String(parsed.templateName || 'Custom Template'),
        connectedDomain: primaryDom ? String(primaryDom.domain_name) : null,
        domainStatus: primaryDom ? String(primaryDom.status) : 'none',
        hostingStatus: hostAcct
          ? String(hostAcct.status)
          : w.status === 'published'
            ? 'shared_edge_active'
            : 'draft_only',
        managementUrl: `/site/${String(w.public_slug || '')}`,
        updatedAt: String(w.updated_at || ''),
      };
    });

    const rcStatus = getResellerClubCredentialsStatus(env);

    return jsonResponse({
      ok: true,
      providerReadiness: {
        resellerClubConfigured: rcStatus.configured,
        environment: rcStatus.environment,
        liveAuthorized: rcStatus.liveAuthorized,
      },
      myWebsites: websites,
      myDomains: domains.map((d) => {
        let nameservers: string[] = [];
        try {
          const parsedNs = JSON.parse(String(d.nameservers_json || '[]'));
          if (Array.isArray(parsedNs)) nameservers = parsedNs.map(String);
        } catch {}
        return {
          id: Number(d.id),
          websiteId: String(d.website_id || ''),
          domainName: String(d.domain_name || ''),
          registrantName: String(d.registrant_name || ''),
          registrantEmail: String(d.registrant_email || ''),
          registrationDate: d.registration_date || d.created_at || null,
          expiryDate: d.expiry_date || null,
          renewalDate: d.renewal_date || null,
          renewalPriceInr: Number(d.renewal_price_inr || 0),
          autoRenew: Boolean(Number(d.auto_renew || 0)),
          autoRenewSupported: Boolean(Number(d.auto_renew_supported || 0)),
          autoRenewConsentAt: d.auto_renew_consent_at || null,
          nameservers,
          transferStatus: String(d.transfer_status || 'not_requested'),
          status: String(d.status || 'pending_dns'),
          dnsStatus: String(d.dns_verification_status || 'pending'),
          sslStatus: String(d.ssl_status || 'pending'),
          registrarName: String(d.registrar_name || ''),
          providerOrderId: String(d.provider_order_id || d.registrar_order_id || ''),
        };
      }),
      myHosting: hosting,
      renewalHistory: renewalsRes.results || [],
      paymentHistory: ordersRes.results || [],
    });
  } catch (err) {
    return errorJson(
      err instanceof Error ? `Unable to load customer services: ${err.message}` : 'Unable to load customer services.',
      503
    );
  }
}
