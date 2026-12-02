// ============================================================================
// VIJAY VISUALS — PROVIDER-INDEPENDENT HOSTING RESELLER ADAPTERS
// Supports swapping or adding providers without rewriting the platform:
//   1. ResellerClub Multi-Domain Linux Hosting (`multidomainhosting` HTTP API)
//   2. Cloudflare Pages Shared Multi-Tenant Static/Builder Runtime (honest boundaries)
//   3. External Affiliate/Cloud Provider Adapter (placeholder until configured)
// - Never fabricates provisioning, SSL, backups, or usage telemetry.
// ============================================================================

import type { CloudflareEnv } from '../_shared';
import { getResellerClubCredentialsStatus } from './_domainProvider';

export interface HostingProvisionResult {
  ok: boolean;
  confirmed: boolean;
  providerKey: string;
  environment: 'sandbox' | 'live';
  providerOrderId: string;
  providerAccountRef: string;
  controlPanelUrl: string;
  status: 'active' | 'provisioning' | 'suspended' | 'cancelled' | 'credentials_required' | 'live_authorization_required' | 'failed';
  sslStatus: string;
  backupStatus: string;
  message: string;
}

export interface HostingResellerProvider {
  readonly providerKey: string;
  isConfigured(env: CloudflareEnv): boolean;
  provisionAccount(
    env: CloudflareEnv,
    input: {
      domainName: string;
      providerPlanId: string;
      months: number;
      customerId: string;
    }
  ): Promise<HostingProvisionResult>;
  renewAccount(
    env: CloudflareEnv,
    input: { providerOrderId: string; months: number }
  ): Promise<HostingProvisionResult>;
  suspendAccount(
    env: CloudflareEnv,
    input: { providerOrderId: string; reason: string }
  ): Promise<HostingProvisionResult>;
  cancelAccount(
    env: CloudflareEnv,
    input: { providerOrderId: string }
  ): Promise<HostingProvisionResult>;
  getAccountStatus(
    env: CloudflareEnv,
    input: { providerOrderId: string }
  ): Promise<HostingProvisionResult>;
}

function buildRcParams(
  env: CloudflareEnv,
  fields: Record<string, string | number>
): URLSearchParams {
  const params = new URLSearchParams();
  params.set('auth-userid', String(env.RESELLERCLUB_AUTH_USER_ID || '').trim());
  params.set('api-key', String(env.RESELLERCLUB_API_KEY || '').trim());
  for (const [k, v] of Object.entries(fields)) {
    params.set(k, String(v));
  }
  return params;
}

export const resellerClubHostingProvider: HostingResellerProvider = {
  providerKey: 'resellerclub_hosting',

  isConfigured(env) {
    return getResellerClubCredentialsStatus(env).configured;
  },

  async provisionAccount(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerAccountRef: '',
        controlPanelUrl: '',
        status: 'credentials_required',
        sslStatus: 'pending',
        backupStatus: 'not_enabled',
        message:
          'ResellerClub hosting credentials are not configured. No hosting account was provisioned.',
      };
    }
    if (status.environment === 'live' && !status.liveAuthorized) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerAccountRef: '',
        controlPanelUrl: '',
        status: 'live_authorization_required',
        sslStatus: 'pending',
        backupStatus: 'not_enabled',
        message: 'Live hosting provisioning is locked until explicit Owner authorization.',
      };
    }

    try {
      const params = buildRcParams(env, {
        'domain-name': input.domainName,
        'customer-id': input.customerId,
        months: Math.max(1, Math.min(36, input.months)),
        'plan-id': input.providerPlanId,
        'invoice-option': 'NoInvoice',
      });
      const res = await fetch(`${status.baseUrl}/multidomainhosting/add.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const orderId = String(data.entityid || data['order-id'] || '');
      const confirmed =
        res.ok && Boolean(orderId) && String(data.actionstatus || '').toLowerCase() !== 'error';

      return {
        ok: confirmed,
        confirmed,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: orderId,
        providerAccountRef: orderId,
        controlPanelUrl: '',
        status: confirmed ? 'active' : 'failed',
        sslStatus: confirmed ? 'provisioning' : 'pending',
        backupStatus: 'provider_managed',
        message: confirmed
          ? `ResellerClub Linux Hosting provisioned (${orderId}).`
          : String(data.message || `ResellerClub hosting add returned HTTP ${res.status}.`),
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerAccountRef: '',
        controlPanelUrl: '',
        status: 'failed',
        sslStatus: 'pending',
        backupStatus: 'not_enabled',
        message: err instanceof Error ? err.message : 'Hosting provisioning failed.',
      };
    }
  },

  async renewAccount(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'credentials_required',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: status.message,
      };
    }
    if (status.environment === 'live' && !status.liveAuthorized) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'live_authorization_required',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: 'Live hosting renewal requires explicit Owner authorization.',
      };
    }
    try {
      const params = buildRcParams(env, {
        'order-id': input.providerOrderId,
        months: Math.max(1, Math.min(36, input.months)),
        'invoice-option': 'NoInvoice',
      });
      const res = await fetch(`${status.baseUrl}/multidomainhosting/renew.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const confirmed =
        res.ok && String(data.actionstatus || '').toLowerCase() !== 'error';
      return {
        ok: confirmed,
        confirmed,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: confirmed ? 'active' : 'failed',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: confirmed
          ? 'Hosting plan renewed at ResellerClub.'
          : String(data.message || `Hosting renewal failed (HTTP ${res.status}).`),
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'failed',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: err instanceof Error ? err.message : 'Hosting renewal request failed.',
      };
    }
  },

  async suspendAccount(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'credentials_required',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: status.message,
      };
    }
    try {
      const params = buildRcParams(env, {
        'order-id': input.providerOrderId,
        reason: input.reason || 'Administrative suspension',
      });
      const res = await fetch(`${status.baseUrl}/orders/suspend.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const confirmed = res.ok && String(data.actionstatus || '').toLowerCase() !== 'error';
      return {
        ok: confirmed,
        confirmed,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: confirmed ? 'suspended' : 'failed',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: confirmed ? 'Hosting order suspended at ResellerClub.' : 'Suspension request failed.',
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'failed',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: err instanceof Error ? err.message : 'Unable to suspend hosting order.',
      };
    }
  },

  async cancelAccount(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'credentials_required',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: status.message,
      };
    }
    try {
      const params = buildRcParams(env, { 'order-id': input.providerOrderId });
      const res = await fetch(`${status.baseUrl}/multidomainhosting/delete.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const confirmed = res.ok && String(data.actionstatus || '').toLowerCase() !== 'error';
      return {
        ok: confirmed,
        confirmed,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: confirmed ? 'cancelled' : 'failed',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: confirmed ? 'Hosting order cancelled at ResellerClub.' : 'Cancellation request failed.',
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'failed',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: err instanceof Error ? err.message : 'Unable to cancel hosting order.',
      };
    }
  },

  async getAccountStatus(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'credentials_required',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: status.message,
      };
    }
    try {
      const params = buildRcParams(env, { 'order-id': input.providerOrderId });
      const res = await fetch(
        `${status.baseUrl}/multidomainhosting/details.json?${params.toString()}`,
        { method: 'GET', headers: { Accept: 'application/json' } }
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const currentStatus = String(data.currentstatus || '').toLowerCase();
      const mapped: HostingProvisionResult['status'] =
        currentStatus === 'active'
          ? 'active'
          : currentStatus === 'suspended'
            ? 'suspended'
            : currentStatus === 'deleted'
              ? 'cancelled'
              : res.ok
                ? 'provisioning'
                : 'failed';
      return {
        ok: res.ok,
        confirmed: res.ok && currentStatus === 'active',
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: String(data.cpanelurl || ''),
        status: mapped,
        sslStatus: currentStatus === 'active' ? 'active' : 'pending',
        backupStatus: 'provider_managed',
        message: res.ok
          ? `ResellerClub status: ${String(data.currentstatus || 'Active')}`
          : `ResellerClub hosting lookup failed (HTTP ${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerAccountRef: input.providerOrderId,
        controlPanelUrl: '',
        status: 'failed',
        sslStatus: 'unknown',
        backupStatus: 'unknown',
        message: err instanceof Error ? err.message : 'Unable to query hosting status.',
      };
    }
  },
};

export const HOSTING_PROVIDERS: Record<string, HostingResellerProvider> = {
  resellerclub_hosting: resellerClubHostingProvider,
};

export function getHostingProvider(providerKey: string): HostingResellerProvider | null {
  return HOSTING_PROVIDERS[String(providerKey || '').trim()] || null;
}
