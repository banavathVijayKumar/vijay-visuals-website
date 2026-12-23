// ============================================================================
// POST /api/customer/services/manage
// Strict customer-scoped lifecycle management for MY DOMAINS & MY HOSTING:
//   - update_nameservers (calls ResellerClub modify-ns when order exists)
//   - verify_domain_status (calls ResellerClub details)
//   - toggle_domain_auto_renew (enabling REQUIRES explicit consent + paymentAuthRef;
//       disabling is ALWAYS allowed!)
//   - toggle_hosting_auto_renew (same explicit consent / always-disable rule)
//   - check_hosting_status / cancel_hosting
// Never lets Customer A touch Customer B's domains or hosting (HTTP 403).
// ============================================================================

import { requireVerifiedEmail } from '../../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../../_shared';
import { resellerClubDomainProvider } from '../../reseller/_domainProvider';
import { getHostingProvider } from '../../reseller/_hostingProvider';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireVerifiedEmail(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    action?:
      | 'update_nameservers'
      | 'verify_domain_status'
      | 'toggle_domain_auto_renew'
      | 'toggle_hosting_auto_renew'
      | 'check_hosting_status'
      | 'cancel_hosting';
    domainId?: number;
    hostingId?: number;
    nameservers?: string[];
    autoRenew?: boolean;
    explicitConsent?: boolean;
    paymentAuthRef?: string;
  }>(request);

  if (!body || !body.action) return errorJson('Action is required.', 400);

  // Domain actions
  if (
    body.action === 'update_nameservers' ||
    body.action === 'verify_domain_status' ||
    body.action === 'toggle_domain_auto_renew'
  ) {
    if (!Number.isInteger(body.domainId)) return errorJson('domainId is required.', 400);

    const dom = await env.DB.prepare('SELECT * FROM tenant_domains WHERE id = ? LIMIT 1')
      .bind(body.domainId)
      .first<Record<string, unknown>>();
    if (!dom) return errorJson('Domain not found.', 404);

    if (
      dom.owner_id !== auth.user.id &&
      dom.owner_id !== auth.user.authSubject &&
      !auth.user.isOwner &&
      !auth.user.isSuperAdmin
    ) {
      return errorJson('Forbidden: you can only manage your own domains.', 403);
    }

    const meta = await env.DB.prepare(
      'SELECT * FROM tenant_domain_reseller_meta WHERE domain_id = ? LIMIT 1'
    )
      .bind(dom.id)
      .first<Record<string, unknown>>();

    if (body.action === 'toggle_domain_auto_renew') {
      const enable = Boolean(body.autoRenew);
      if (enable) {
        if (!body.explicitConsent || !sanitizeText(body.paymentAuthRef || '', 120)) {
          return errorJson(
            'Auto-renew requires explicit customer consent AND a valid authorized payment mandate reference.',
            400
          );
        }
      }

      await env.DB.prepare(
        `UPDATE tenant_domains SET auto_renew = ?, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(enable ? 1 : 0, dom.id)
        .run();

      await env.DB.prepare(
        `INSERT INTO tenant_domain_reseller_meta (
          domain_id, website_id, owner_id, auto_renew_consent_at, auto_renew_payment_auth_ref, updated_at
        ) VALUES (?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(domain_id) DO UPDATE SET
          auto_renew_consent_at = CASE WHEN excluded.auto_renew_consent_at IS NOT NULL THEN excluded.auto_renew_consent_at ELSE NULL END,
          auto_renew_payment_auth_ref = excluded.auto_renew_payment_auth_ref,
          updated_at = datetime('now')`
      )
        .bind(
          dom.id,
          dom.website_id,
          dom.owner_id,
          enable ? new Date().toISOString() : null,
          enable ? sanitizeText(body.paymentAuthRef || '', 120) : ''
        )
        .run();

      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: enable ? 'domain_auto_renew_enabled' : 'domain_auto_renew_disabled',
        targetType: 'tenant_domains',
        targetId: String(dom.id),
      });

      return jsonResponse({
        ok: true,
        domainId: dom.id,
        autoRenew: enable,
        message: enable
          ? 'Auto-renew enabled with your explicit consent.'
          : 'Auto-renew disabled. Only manual renewals will apply.',
      });
    }

    const providerOrderId = String(meta?.provider_order_id || dom.registrar_order_id || '');
    if (!providerOrderId) {
      return jsonResponse(
        {
          ok: false,
          status: 'external_registrar_or_pending',
          message:
            'This domain is external or does not have an active ResellerClub order ID yet. Manage nameservers at your registrar or complete registration first.',
        },
        400
      );
    }

    if (body.action === 'update_nameservers') {
      const ns = (Array.isArray(body.nameservers) ? body.nameservers : [])
        .map((n) => sanitizeText(n, 120).toLowerCase())
        .filter((n) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(n));
      if (ns.length < 2) {
        return errorJson('At least 2 valid nameserver hostnames are required.', 400);
      }

      const result = await resellerClubDomainProvider.modifyNameservers(env, {
        providerOrderId,
        nameservers: ns,
      });
      if (!result.confirmed) {
        return jsonResponse(
          { ok: false, status: result.status, error: result.message },
          503
        );
      }

      await env.DB.prepare(
        `UPDATE tenant_domain_reseller_meta SET nameservers_json = ?, updated_at = datetime('now') WHERE domain_id = ?`
      )
        .bind(JSON.stringify(ns), dom.id)
        .run();

      return jsonResponse({ ok: true, nameservers: ns, message: result.message });
    }

    // verify_domain_status
    const details = await resellerClubDomainProvider.getRegistrationDetails(env, providerOrderId);
    return jsonResponse({ ok: details.confirmed, details });
  }

  // Hosting actions
  if (!Number.isInteger(body.hostingId)) return errorJson('hostingId is required.', 400);

  const host = await env.DB.prepare('SELECT * FROM tenant_hosting_accounts WHERE id = ? LIMIT 1')
    .bind(body.hostingId)
    .first<Record<string, unknown>>();
  if (!host) return errorJson('Hosting account not found.', 404);

  if (
    host.owner_id !== auth.user.id &&
    host.owner_id !== auth.user.authSubject &&
    !auth.user.isOwner &&
    !auth.user.isSuperAdmin
  ) {
    return errorJson('Forbidden: you can only manage your own hosting services.', 403);
  }

  if (body.action === 'toggle_hosting_auto_renew') {
    const enable = Boolean(body.autoRenew);
    if (enable && (!body.explicitConsent || !sanitizeText(body.paymentAuthRef || '', 120))) {
      return errorJson(
        'Enabling hosting auto-renew requires explicit consent and a payment authorization reference.',
        400
      );
    }

    await env.DB.prepare(
      `UPDATE tenant_hosting_accounts
       SET auto_renew = ?,
           auto_renew_consent_at = ?,
           auto_renew_payment_auth_ref = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(
        enable ? 1 : 0,
        enable ? new Date().toISOString() : null,
        enable ? sanitizeText(body.paymentAuthRef || '', 120) : '',
        host.id
      )
      .run();

    return jsonResponse({
      ok: true,
      hostingId: host.id,
      autoRenew: enable,
      message: enable ? 'Hosting auto-renew enabled.' : 'Hosting auto-renew disabled.',
    });
  }

  const provider = getHostingProvider(String(host.provider_key || ''));
  if (!provider || !String(host.provider_order_id || '')) {
    return jsonResponse(
      {
        ok: false,
        status: 'provider_not_connected',
        message: 'No external reseller hosting provider order is attached to this record.',
      },
      400
    );
  }

  if (body.action === 'check_hosting_status') {
    const status = await provider.getAccountStatus(env, {
      providerOrderId: String(host.provider_order_id),
    });
    if (status.ok) {
      await env.DB.prepare(
        `UPDATE tenant_hosting_accounts SET status = ?, ssl_status = ?, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(status.status, status.sslStatus, host.id)
        .run();
    }
    return jsonResponse({ ok: status.ok, status });
  }

  // cancel_hosting
  const cancelRes = await provider.cancelAccount(env, {
    providerOrderId: String(host.provider_order_id),
  });
  if (!cancelRes.confirmed) {
    return jsonResponse(
      { ok: false, status: cancelRes.status, error: cancelRes.message },
      503
    );
  }

  await env.DB.prepare(
    `UPDATE tenant_hosting_accounts SET status = 'cancelled', auto_renew = 0, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(host.id)
    .run();

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole,
    action: 'customer_hosting_cancelled',
    targetType: 'tenant_hosting_accounts',
    targetId: String(host.id),
  });

  return jsonResponse({ ok: true, hostingId: host.id, status: 'cancelled' });
}
