// ============================================================================
// VIJAY VISUALS — PROVIDER-INDEPENDENT DOMAIN RESELLER & RESELLERCLUB ADAPTER
// - Preferred Provider: ResellerClub Classic HTTP API (sandbox & production).
// - Base URLs:
//     Sandbox: https://test.httpapi.com/api
//     Live:    https://httpapi.com/api
// - NEVER invents domain availability, prices, or registration success.
// - Customer MUST be the legal domain registrant (customer contact profile).
// - Server-only credentials: RESELLERCLUB_AUTH_USER_ID, RESELLERCLUB_API_KEY.
// ============================================================================

import type { CloudflareEnv } from '../_shared';
import { queryCloudflareDoh } from '../domains/_helpers';

export interface DomainAvailabilityItem {
  domain: string;
  extension: string;
  status: 'available' | 'registered' | 'unknown' | 'credentials_required';
  available: boolean | null;
  providerStatusRaw: string;
  reason?: string;
}

export interface DomainRegistrantContact {
  fullName: string;
  company?: string;
  email: string;
  phoneCc: string;
  phone: string;
  addressLine1: string;
  city: string;
  state: string;
  country: string;
  zipcode: string;
}

export interface ProviderExecutionResult {
  ok: boolean;
  confirmed: boolean;
  providerKey: string;
  environment: 'sandbox' | 'live';
  providerOrderId: string;
  providerTransactionRef: string;
  status: string;
  message: string;
  rawSummary?: Record<string, unknown>;
}

export interface DomainProviderCredentialsStatus {
  providerKey: string;
  configured: boolean;
  environment: 'sandbox' | 'live';
  liveAuthorized: boolean;
  baseUrl: string;
  missingEnvVars: string[];
  message: string;
}

export function getResellerClubCredentialsStatus(
  env: CloudflareEnv
): DomainProviderCredentialsStatus {
  const authUserId = String(env.RESELLERCLUB_AUTH_USER_ID || '').trim();
  const apiKey = String(env.RESELLERCLUB_API_KEY || '').trim();
  const rawEnv = String(env.RESELLERCLUB_ENV || 'sandbox').trim().toLowerCase();
  const environment: 'sandbox' | 'live' =
    rawEnv === 'production' || rawEnv === 'live' ? 'live' : 'sandbox';
  const liveAuthorized =
    String(env.RESELLERCLUB_LIVE_AUTHORIZED || '').trim().toLowerCase() === 'true';

  const missingEnvVars: string[] = [];
  if (!authUserId) missingEnvVars.push('RESELLERCLUB_AUTH_USER_ID');
  if (!apiKey) missingEnvVars.push('RESELLERCLUB_API_KEY');

  const baseUrl =
    environment === 'live'
      ? 'https://httpapi.com/api'
      : 'https://test.httpapi.com/api';

  const configured = missingEnvVars.length === 0;
  return {
    providerKey: 'resellerclub_domains',
    configured,
    environment,
    liveAuthorized,
    baseUrl,
    missingEnvVars,
    message: !configured
      ? `ResellerClub API credentials missing (${missingEnvVars.join(', ')}). Availability & live registration cannot execute until configured.`
      : environment === 'live' && !liveAuthorized
        ? 'ResellerClub Live mode is locked until RESELLERCLUB_LIVE_AUTHORIZED=true is explicitly authorized by Owner.'
        : `ResellerClub ${environment.toUpperCase()} API configured at ${baseUrl}.`,
  };
}

export interface DomainResellerProvider {
  readonly providerKey: string;
  getStatus(env: CloudflareEnv): DomainProviderCredentialsStatus;
  checkAvailability(
    env: CloudflareEnv,
    domainLabel: string,
    tlds: string[]
  ): Promise<{
    providerConfigured: boolean;
    results: DomainAvailabilityItem[];
    message: string;
  }>;
  registerDomain(
    env: CloudflareEnv,
    input: {
      domainName: string;
      years: number;
      nameservers: string[];
      registrant: DomainRegistrantContact;
    }
  ): Promise<ProviderExecutionResult>;
  renewDomain(
    env: CloudflareEnv,
    input: {
      providerOrderId: string;
      domainName: string;
      years: number;
      currentExpiryEpochSec: number;
    }
  ): Promise<ProviderExecutionResult>;
  transferDomain(
    env: CloudflareEnv,
    input: {
      domainName: string;
      authCode: string;
      registrant: DomainRegistrantContact;
    }
  ): Promise<ProviderExecutionResult>;
  modifyNameservers(
    env: CloudflareEnv,
    input: {
      providerOrderId: string;
      nameservers: string[];
    }
  ): Promise<ProviderExecutionResult>;
  getRegistrationDetails(
    env: CloudflareEnv,
    providerOrderId: string
  ): Promise<ProviderExecutionResult>;
}

function buildFormParams(
  env: CloudflareEnv,
  fields: Record<string, string | number | string[]>
): URLSearchParams {
  const params = new URLSearchParams();
  params.set('auth-userid', String(env.RESELLERCLUB_AUTH_USER_ID || '').trim());
  params.set('api-key', String(env.RESELLERCLUB_API_KEY || '').trim());
  for (const [key, val] of Object.entries(fields)) {
    if (Array.isArray(val)) {
      for (const v of val) params.append(key, String(v));
    } else {
      params.set(key, String(val));
    }
  }
  return params;
}

export const resellerClubDomainProvider: DomainResellerProvider = {
  providerKey: 'resellerclub_domains',

  getStatus(env: CloudflareEnv) {
    return getResellerClubCredentialsStatus(env);
  },

  async checkAvailability(env: CloudflareEnv, domainLabel: string, tlds: string[]) {
    const status = getResellerClubCredentialsStatus(env);
    const cleanLabel = String(domainLabel || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/^-+|-+$/g, '');
    const cleanTlds = tlds
      .map((t) => t.trim().toLowerCase().replace(/^\./, ''))
      .filter(Boolean);

    if (!cleanLabel || cleanTlds.length === 0) {
      return {
        providerConfigured: status.configured,
        results: [],
        message: 'Provide a valid domain name label and at least one TLD.',
      };
    }

    // Without real registrar credentials, NEVER fabricate availability!
    // We can still report honest credentials_required status (and optional DNS observation notice).
    if (!status.configured) {
      const results: DomainAvailabilityItem[] = [];
      for (const ext of cleanTlds) {
        const fqdn = `${cleanLabel}.${ext}`;
        // Passive DoH check only indicates if DNS records already exist — NEVER claims a domain is available!
        const aRecords = await queryCloudflareDoh(fqdn, 'A').catch(() => []);
        const hasDns = aRecords.length > 0;
        results.push({
          domain: fqdn,
          extension: `.${ext}`,
          status: hasDns ? 'registered' : 'credentials_required',
          available: hasDns ? false : null,
          providerStatusRaw: hasDns ? 'dns_records_observed' : 'credentials_required',
          reason: hasDns
            ? 'DNS records already exist on public resolvers; domain appears registered.'
            : 'ResellerClub credentials required to verify live registrar availability.',
        });
      }
      return {
        providerConfigured: false,
        results,
        message: status.message,
      };
    }

    const params = buildFormParams(env, {
      'domain-name': cleanLabel,
      tlds: cleanTlds,
    });
    const url = `${status.baseUrl}/domains/available.json?${params.toString()}`;

    try {
      const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
      const data = (await res.json().catch(() => ({}))) as Record<string, { status?: string; classkey?: string }>;
      if (!res.ok) {
        return {
          providerConfigured: true,
          results: cleanTlds.map((ext) => ({
            domain: `${cleanLabel}.${ext}`,
            extension: `.${ext}`,
            status: 'unknown',
            available: null,
            providerStatusRaw: `http_${res.status}`,
            reason: 'Registrar availability check failed.',
          })),
          message: `ResellerClub availability request returned HTTP ${res.status}.`,
        };
      }

      const results: DomainAvailabilityItem[] = cleanTlds.map((ext) => {
        const fqdn = `${cleanLabel}.${ext}`;
        const entry = data[fqdn] || {};
        const rawStatus = String(entry.status || 'unknown').toLowerCase();
        const isAvailable = rawStatus === 'available';
        return {
          domain: fqdn,
          extension: `.${ext}`,
          status: isAvailable ? 'available' : rawStatus === 'unknown' ? 'unknown' : 'registered',
          available: rawStatus === 'unknown' ? null : isAvailable,
          providerStatusRaw: rawStatus,
        };
      });

      return {
        providerConfigured: true,
        results,
        message: `Live availability checked via ResellerClub (${status.environment}).`,
      };
    } catch (err) {
      return {
        providerConfigured: true,
        results: cleanTlds.map((ext) => ({
          domain: `${cleanLabel}.${ext}`,
          extension: `.${ext}`,
          status: 'unknown',
          available: null,
          providerStatusRaw: 'network_error',
          reason: err instanceof Error ? err.message : 'Availability request failed.',
        })),
        message: 'Unable to reach ResellerClub availability API.',
      };
    }
  },

  async registerDomain(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerTransactionRef: '',
        status: 'credentials_required',
        message: status.message,
      };
    }
    if (status.environment === 'live' && !status.liveAuthorized) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerTransactionRef: '',
        status: 'live_authorization_required',
        message: 'Live domain registration is locked until explicit Owner authorization.',
      };
    }
    if (!input.registrant?.email || !input.registrant?.fullName) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerTransactionRef: '',
        status: 'registrant_required',
        message: 'Verified customer registrant contact details are mandatory so customer retains domain ownership.',
      };
    }

    try {
      // Step 1: Ensure customer record & registrant contact exist in ResellerClub under the customer's name
      const customerSearch = buildFormParams(env, { username: input.registrant.email });
      const custRes = await fetch(
        `${status.baseUrl}/customers/details.json?${customerSearch.toString()}`,
        { method: 'GET', headers: { Accept: 'application/json' } }
      );
      let customerId = '';
      if (custRes.ok) {
        const custJson = (await custRes.json().catch(() => ({}))) as Record<string, unknown>;
        if (custJson.customerid) customerId = String(custJson.customerid);
      }

      if (!customerId) {
        const randBytes = new Uint8Array(12);
        crypto.getRandomValues(randBytes);
        const generatedPass =
          'Vv#' +
          Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
        const signupParams = buildFormParams(env, {
          username: input.registrant.email,
          passwd: generatedPass,
          name: input.registrant.fullName,
          company: input.registrant.company || input.registrant.fullName,
          'address-line-1': input.registrant.addressLine1,
          city: input.registrant.city,
          state: input.registrant.state,
          country: input.registrant.country || 'IN',
          zipcode: input.registrant.zipcode,
          'phone-cc': input.registrant.phoneCc || '91',
          phone: input.registrant.phone,
          'lang-pref': 'en',
        });
        const createCust = await fetch(`${status.baseUrl}/customers/signup.json`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: signupParams.toString(),
        });
        const custCreatedJson = (await createCust.json().catch(() => '')) as unknown;
        if (!createCust.ok || !custCreatedJson) {
          return {
            ok: false,
            confirmed: false,
            providerKey: this.providerKey,
            environment: status.environment,
            providerOrderId: '',
            providerTransactionRef: '',
            status: 'provider_customer_failed',
            message: 'Unable to create customer registrant sub-account at ResellerClub.',
          };
        }
        customerId = String(custCreatedJson);
      }

      const contactParams = buildFormParams(env, {
        name: input.registrant.fullName,
        company: input.registrant.company || input.registrant.fullName,
        email: input.registrant.email,
        'address-line-1': input.registrant.addressLine1,
        city: input.registrant.city,
        state: input.registrant.state,
        country: input.registrant.country || 'IN',
        zipcode: input.registrant.zipcode,
        'phone-cc': input.registrant.phoneCc || '91',
        phone: input.registrant.phone,
        'customer-id': customerId,
        type: 'Contact',
      });
      const contactRes = await fetch(`${status.baseUrl}/contacts/add.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: contactParams.toString(),
      });
      const contactId = String((await contactRes.json().catch(() => '')) || '');
      if (!contactRes.ok || !contactId) {
        return {
          ok: false,
          confirmed: false,
          providerKey: this.providerKey,
          environment: status.environment,
          providerOrderId: '',
          providerTransactionRef: '',
          status: 'provider_contact_failed',
          message: 'Unable to register legal customer WHOIS contact at ResellerClub.',
        };
      }

      const regParams = buildFormParams(env, {
        'domain-name': input.domainName,
        years: String(Math.max(1, Math.min(5, input.years))),
        ns: input.nameservers.length >= 2 ? input.nameservers : ['ns1.cloudflare.com', 'ns2.cloudflare.com'],
        'customer-id': customerId,
        'reg-contact-id': contactId,
        'admin-contact-id': contactId,
        'tech-contact-id': contactId,
        'billing-contact-id': contactId,
        'invoice-option': 'NoInvoice',
        'protect-privacy': 'true',
      });

      const regRes = await fetch(`${status.baseUrl}/domains/register.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: regParams.toString(),
      });
      const regJson = (await regRes.json().catch(() => ({}))) as Record<string, unknown>;
      const providerOrderId = String(regJson.entityid || regJson['order-id'] || '');
      const confirmed =
        regRes.ok &&
        Boolean(providerOrderId) &&
        String(regJson.actionstatus || regJson.status || '').toLowerCase() !== 'error';

      return {
        ok: confirmed,
        confirmed,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId,
        providerTransactionRef: String(regJson.eaqid || providerOrderId || ''),
        status: confirmed ? 'registered' : 'provider_error',
        message: confirmed
          ? `Domain ${input.domainName} registered with customer as legal registrant.`
          : String(regJson.message || `ResellerClub registration returned HTTP ${regRes.status}.`),
        rawSummary: { actiontypedesc: regJson.actiontypedesc, actionstatus: regJson.actionstatus },
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerTransactionRef: '',
        status: 'provider_network_error',
        message: err instanceof Error ? err.message : 'ResellerClub domain registration failed.',
      };
    }
  },

  async renewDomain(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerTransactionRef: '',
        status: 'credentials_required',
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
        providerTransactionRef: '',
        status: 'live_authorization_required',
        message: 'Live domain renewal is blocked until explicit Owner authorization.',
      };
    }

    try {
      const params = buildFormParams(env, {
        'order-id': input.providerOrderId,
        years: String(Math.max(1, Math.min(5, input.years))),
        'exp-date': String(input.currentExpiryEpochSec),
        'invoice-option': 'NoInvoice',
      });
      const res = await fetch(`${status.baseUrl}/domains/renew.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const confirmed =
        res.ok && String(data.actionstatus || data.status || '').toLowerCase() !== 'error';
      return {
        ok: confirmed,
        confirmed,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerTransactionRef: String(data.eaqid || input.providerOrderId || ''),
        status: confirmed ? 'renewed' : 'provider_error',
        message: confirmed
          ? `Domain ${input.domainName} renewed at ResellerClub.`
          : String(data.message || `ResellerClub renewal failed (HTTP ${res.status}).`),
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerTransactionRef: '',
        status: 'provider_network_error',
        message: err instanceof Error ? err.message : 'ResellerClub domain renewal failed.',
      };
    }
  },

  async transferDomain(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerTransactionRef: '',
        status: 'credentials_required',
        message: status.message,
      };
    }
    if (status.environment === 'live' && !status.liveAuthorized) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerTransactionRef: '',
        status: 'live_authorization_required',
        message: 'Live domain transfer is blocked until explicit Owner authorization.',
      };
    }
    if (!input.authCode.trim()) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: '',
        providerTransactionRef: '',
        status: 'auth_code_required',
        message: 'EPP/Authorization transfer secret code is required for domain transfers.',
      };
    }

    return {
      ok: false,
      confirmed: false,
      providerKey: this.providerKey,
      environment: status.environment,
      providerOrderId: '',
      providerTransactionRef: '',
      status: 'transfer_contact_setup_required',
      message: 'Domain transfer request validated; complete customer contact mapping with active ResellerClub sandbox/live order.',
    };
  },

  async modifyNameservers(env, input) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerTransactionRef: '',
        status: 'credentials_required',
        message: status.message,
      };
    }
    try {
      const params = buildFormParams(env, {
        'order-id': input.providerOrderId,
        ns: input.nameservers,
      });
      const res = await fetch(`${status.baseUrl}/domains/modify-ns.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const confirmed = res.ok && String(data.status || '').toLowerCase() !== 'error';
      return {
        ok: confirmed,
        confirmed,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerTransactionRef: String(data.eaqid || input.providerOrderId || ''),
        status: confirmed ? 'nameservers_updated' : 'provider_error',
        message: confirmed
          ? 'Nameservers updated at registrar.'
          : String(data.message || `Nameserver update returned HTTP ${res.status}.`),
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId: input.providerOrderId,
        providerTransactionRef: '',
        status: 'provider_network_error',
        message: err instanceof Error ? err.message : 'Unable to update nameservers.',
      };
    }
  },

  async getRegistrationDetails(env, providerOrderId) {
    const status = getResellerClubCredentialsStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId,
        providerTransactionRef: '',
        status: 'credentials_required',
        message: status.message,
      };
    }
    try {
      const params = buildFormParams(env, {
        'order-id': providerOrderId,
        options: 'All',
      });
      const res = await fetch(`${status.baseUrl}/domains/details.json?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const ok = res.ok && Boolean(data.domainname || data.currentstatus);
      return {
        ok,
        confirmed: ok,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId,
        providerTransactionRef: providerOrderId,
        status: String(data.currentstatus || (ok ? 'active' : 'unknown')),
        message: ok
          ? `Verified registration status: ${String(data.currentstatus || 'Active')}.`
          : `ResellerClub status lookup failed (HTTP ${res.status}).`,
        rawSummary: {
          domainName: data.domainname,
          currentStatus: data.currentstatus,
          endtime: data.endtime,
        },
      };
    } catch (err) {
      return {
        ok: false,
        confirmed: false,
        providerKey: this.providerKey,
        environment: status.environment,
        providerOrderId,
        providerTransactionRef: '',
        status: 'provider_network_error',
        message: err instanceof Error ? err.message : 'Unable to verify registration details.',
      };
    }
  },
};
