// ============================================================================
// GET /api/admin/overview — Strictly Protected Super Admin Console Endpoint
// Enforces backend `requireAdmin` (Supabase role === 'admin' | 'super_admin').
// Non-admin accounts ALWAYS receive HTTP 403. Zero hardcoded passwords.
// ============================================================================

import { requireAdmin } from '../_auth';
import { listSupabaseEmailVerification } from '../auth/_supabaseAdmin';
import { PagesContext, handleOptions, jsonResponse } from '../_shared';
import { mapOrderRowToUi } from '../_tenantAccess';
import { PublicationRow, mapPublicationToTenant } from '../_tenantMapper';
import {
  isLikelyEmail,
  maskEmailAddress,
  maskPersonName,
  maskPhoneNumber,
  redactPiiText,
  tokenizePii,
} from '../_pii';

const AUDIT_DETAIL_ALLOWLIST = new Set([
  'action',
  'status',
  'previousStatus',
  'nextStatus',
  'planCode',
  'planName',
  'domainName',
  'websiteId',
  'orderId',
  'purpose',
  'result',
]);

function safeAuditDetails(raw: unknown): string {
  try {
    const parsed =
      typeof raw === 'string'
        ? raw.trim()
          ? JSON.parse(raw)
          : null
        : raw && typeof raw === 'object'
          ? raw
          : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return '[details withheld]';

    const safe: Record<string, string> = {};
    for (const key of AUDIT_DETAIL_ALLOWLIST) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === 'string') {
        const redacted = redactPiiText(value);
        if (redacted) safe[key] = redacted;
      } else if (typeof value === 'number' || typeof value === 'boolean') {
        safe[key] = String(value);
      }
    }

    return Object.keys(safe).length > 0 ? JSON.stringify(safe) : '[details withheld]';
  } catch {
    return '[details withheld]';
  }
}

function maskAuditActor(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value) return 'system';
  if (isLikelyEmail(value)) return maskEmailAddress(value);
  return tokenizePii(value);
}

function maskSupportCustomer(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value) return '[name withheld]';
  if (isLikelyEmail(value)) return maskEmailAddress(value);
  return maskPersonName(value);
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;

  const tenants: Array<Record<string, unknown>> = [];
  const users: Array<Record<string, unknown>> = [];
  const orders: Array<Record<string, unknown>> = [];
  const tickets: Array<Record<string, unknown>> = [];
  const plans: Array<Record<string, unknown>> = [];
  const audits: Array<Record<string, unknown>> = [];
  const proposals: Array<Record<string, unknown>> = [];
  const domains: Array<Record<string, unknown>> = [];

  let totalGmv = 0;
  let totalAiUsed = 0;
  let verifiedDomainsCount = 0;
  let totalPlatformOrders = 0;
  let totalDeliveredWebsites = 0;
  let totalFailedDeliveries = 0;

  if (env.DB) {
    // 1. All websites / tenants
    try {
      let rows: PublicationRow[] = [];
      try {
        const res = await env.DB.prepare(
          `SELECT rowid, website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
           FROM customer_website_publications
           ORDER BY updated_at DESC LIMIT 200`
        ).all<PublicationRow>();
        rows = res.results || [];
      } catch {
        const res = await env.DB.prepare(
          `SELECT website_id, owner_id, public_slug, business_name, website_json, status, published_at, created_at, updated_at
           FROM customer_website_publications
           ORDER BY updated_at DESC LIMIT 200`
        ).all<PublicationRow>();
        rows = res.results || [];
      }
      for (const row of rows) {
        let parsed: Record<string, any> = {};
        try {
          parsed = row.website_json ? JSON.parse(row.website_json) : {};
        } catch {}
        const mappedTenant = mapPublicationToTenant(row, parsed, {})
        delete (mappedTenant as unknown as Record<string, unknown>).razorpayOnlineReady;
        tenants.push(mappedTenant as unknown as Record<string, unknown>);
      }
    } catch {}

    // 2. Users from vv_users. Email confirmation is read from the identity
    // provider, not inferred from D1 ledger rows.
    try {
      let ownerRow: { user_id?: string; email?: string } | null = null;
      try {
        ownerRow = await env.DB.prepare(
          `SELECT user_id, email FROM platform_owner WHERE singleton_id = 1 AND status = 'active' LIMIT 1`
        ).first<{ user_id?: string; email?: string }>();
      } catch {
        ownerRow = null;
      }
      const ownerUserId = String(ownerRow?.user_id || '').trim();
      const ownerEmail = String(ownerRow?.email || '').trim().toLowerCase();

      const verification = await listSupabaseEmailVerification(env);
      const userRes = await env.DB.prepare(
        `SELECT id, email, full_name, role, status, created_at
         FROM vv_users ORDER BY created_at DESC LIMIT 200`
      ).all<Record<string, any>>();
      (userRes.results || []).forEach((u) => {
        const email = String(u.email || '').trim().toLowerCase();
        const verified = verification.available
          ? verification.byId.get(String(u.id)) ?? verification.byEmail.get(email) ?? false
          : null;
        const stableId = String(u.id || '');
        const isProtectedOwner =
          Boolean(ownerUserId && stableId === ownerUserId) ||
          Boolean(ownerEmail && email === ownerEmail);
        users.push({
          id: stableId,
          uid: stableId,
          email: String(u.email || ''),
          name: String(u.full_name || u.email || 'User'),
          phone: '',
          role: isProtectedOwner ? 'platform_owner' : u.role === 'admin' ? 'admin' : 'customer',
          isProtectedOwner,
          preferredLang: 'en',
          savedAddressesJson: '[]',
          accountStatus: String(u.status || 'active'),
          emailVerified: verified,
          verificationStatus: !verification.available
            ? 'unavailable'
            : verified
              ? 'verified'
              : 'pending',
          createdAt: String(u.created_at || ''),
        });
      });
    } catch {}

    // 3. Orders & GMV (optional migration 0003)
    try {
      const ordRes = await env.DB.prepare(
        `SELECT * FROM store_orders ORDER BY created_at DESC LIMIT 100`
      ).all<Record<string, any>>();
      for (const o of ordRes.results || []) {
        const mapped = mapOrderRowToUi(o, 0) as Record<string, unknown>;
        orders.push({
          ...mapped,
          customerName: maskPersonName(mapped.customerName),
          customerEmail: maskEmailAddress(mapped.customerEmail),
          customerPhone: maskPhoneNumber(mapped.customerPhone),
        });
        if (o.order_status !== 'cancelled' && o.order_status !== 'returned') {
          totalGmv += Number(o.total_inr || 0);
        }
      }
    } catch {}

    // 4. Support tickets (optional migration 0003)
    try {
      const tktRes = await env.DB.prepare(
        `SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT 100`
      ).all<Record<string, any>>();
      for (const t of tktRes.results || []) {
        tickets.push({
          id: Number(t.id),
          tenantId: null,
          userId: null,
          customerName: maskSupportCustomer(t.owner_id),
          customerEmail: '',
          customerPhone: '',
          subject: String(t.subject || ''),
          message: redactPiiText(String(t.messages_json || ''), { values: [String(t.owner_id || '')] }),
          category: String(t.category || 'general'),
          status: String(t.status || 'open'),
          createdAt: String(t.created_at || ''),
        });
      }
    } catch {}

    // 5. Subscription plans (optional migration 0003)
    try {
      const planRes = await env.DB.prepare(
        `SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY monthly_price_inr ASC`
      ).all<Record<string, any>>();
      (planRes.results || []).forEach((p) => {
        plans.push({
          id: String(p.code || ''),
          code: String(p.code),
          name: String(p.name),
          category: 'saas',
          priceInr: Number(p.monthly_price_inr || 0),
          billingCycle: 'monthly',
          includesPwa: Number(p.monthly_price_inr || 0) >= 2999,
          aiCreditsIncluded: Number(p.monthly_ai_credits || 0),
          storageGb: Math.round(Number(p.storage_quota_mb || 250) / 1024),
          featuresJson: String(p.features_json || '[]'),
          thirdPartyDisclosure: 'Applicable taxes will be confirmed before payment. Domain registration and renewal are paid directly to the registrar.',
          active: Boolean(p.is_active),
        });
      });
    } catch {}

    // 6. Security audit logs
    try {
      const audRes = await env.DB.prepare(
        `SELECT id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at
         FROM vv_audit_log ORDER BY created_at DESC LIMIT 100`
      ).all<Record<string, any>>();
      (audRes.results || []).forEach((a) => {
        audits.push({
          id: Number(a.id) || 0,
          actorEmail: maskAuditActor(a.actor_user_id),
          actorRole: String(a.entity_type || ''),
          tenantId: null,
          action: String(a.action || ''),
          details: safeAuditDetails(a.metadata_json),
          createdAt: String(a.created_at || ''),
        });
      });
    } catch {}

    // 7. Custom domains (optional migration 0002)
    try {
      const domRes = await env.DB.prepare(
        `SELECT id, website_id, domain_name, status, dns_verification_status, ssl_status, expiry_date
         FROM tenant_domains ORDER BY created_at DESC LIMIT 100`
      ).all<Record<string, any>>();
      for (const d of domRes.results || []) {
        if (d.dns_verification_status === 'verified' || d.status === 'live') verifiedDomainsCount += 1;
        domains.push({
          id: Number(d.id),
          tenantId: 0,
          domainName: String(d.domain_name || ''),
          dnsStatus: String(d.dns_verification_status || d.status || 'pending'),
          sslStatus: String(d.ssl_status || 'pending'),
          expiryDate: String(d.expiry_date || ''),
        });
      }
    } catch {}

    // 8. Proposals (optional migration 0005)
    try {
      const propRes = await env.DB.prepare(
        `SELECT * FROM platform_proposals ORDER BY created_at DESC LIMIT 100`
      ).all<Record<string, any>>();
      for (const p of propRes.results || []) {
        proposals.push({
          id: Number(p.id),
          proposalNumber: String(p.proposal_number || ''),
          businessName: String(p.business_name || ''),
          customerName: maskPersonName(p.customer_name),
          customerEmail: maskEmailAddress(p.customer_email),
          grandTotalInr: Number(p.grand_total_inr || 0),
          gstInr: Number(p.gst_inr || 0),
          status: String(p.status || 'draft'),
        });
      }
    } catch {}

    // 9. AI usage count
    try {
      const aiRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM vv_ai_usage').first<{
        cnt?: number;
      }>();
      totalAiUsed = Number(aiRow?.cnt || 0);
    } catch {}

    // 10. Platform website deliveries
    try {
      const pmts = await env.DB.prepare('SELECT status, notes_json FROM platform_payments').all<{ status: string; notes_json: string }>();
      for (const p of pmts.results || []) {
        totalPlatformOrders++;
        let n: any = {};
        try { n = JSON.parse(p.notes_json || '{}'); } catch {}
        if (p.status === 'paid' && (n.orderState === 'ACTIVE' || n.deliveryStatus === 'DELIVERY_READY')) totalDeliveredWebsites++;
        if (n.orderState === 'DELIVERY_FAILED' || n.deliveryStatus === 'DELIVERY_FAILED') totalFailedDeliveries++;
      }
    } catch {}
  }

  const publishedTenantsCount = tenants.filter((t) => t.published === true).length;
  const pwaEnabledCount = tenants.filter((t) => t.pwaEnabled === true).length;

  return jsonResponse({
    stats: {
      tenantCount: tenants.length,
      publishedTenantsCount,
      userCount: users.length,
      orderCount: orders.length,
      gmv: totalGmv,
      domainsCount: domains.length,
      verifiedDomainsCount,
      proposalsCount: proposals.length,
      pwaEnabledCount,
      totalAiUsed,
      totalPlatformOrders,
      totalDeliveredWebsites,
      totalFailedDeliveries,
    },
    tenants,
    users,
    orders,
    tickets,
    plans,
    audits,
    proposals,
    domains,
  });
}
