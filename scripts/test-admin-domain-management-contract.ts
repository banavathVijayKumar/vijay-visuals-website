// ============================================================================
// SUPER ADMIN DOMAIN MANAGEMENT CONTRACT REGRESSIONS
// Local mocks only. No network, no OTP, no database writes, no DNS actions,
// no Production resource, and no secret value is logged by this test.
// ============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  ADMIN_DIAGNOSTIC_REDACTED,
  buildAdminDomainsSummary,
  normalizeAdminDomainRow,
  normalizePricingConfigRow,
  toSafeAdminDomainEvent,
  toSafeAdminHealthCheck,
  toSafeAdminNotification,
} from '../functions/api/admin/domains/_contract.ts';
import { onRequestGet as getAdminDomainActivity } from '../functions/api/admin/domains/[domainId]/activity';
import {
  DOMAIN_ACTION_ALIASES,
  onRequestPatch as patchAdminDomain,
  resolveDomainAdminAction,
} from '../functions/api/admin/domains/[domainId]/action';
import { PLATFORM_OWNER_EMAIL } from '../functions/api/_ownerRole.ts';

// Minimal browser stubs: some lazily imported UI modules initialize from
// localStorage and dispatch a store event at module load. No real browser
// storage, network, or DNS action is used.
if (typeof globalThis.window === 'undefined') {
  Object.defineProperty(globalThis, 'window', {
    value: {
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
      location: { hostname: '' },
    },
    configurable: true,
  });
}
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, String(value)),
      removeItem: (key: string) => void store.delete(key),
      clear: () => store.clear(),
    },
    configurable: true,
  });
}

const { AdminDomainManagement } = await import('../src/components/AdminDomainManagement.tsx');

let passed = 0;
const test = async (name: string, fn: () => void | Promise<void>) => {
  await fn();
  passed += 1;
  console.log(`PASS ${passed.toString().padStart(2, '0')} — ${name}`);
};

const read = (p: string) => fs.readFileSync(p, 'utf8');

/** Exact snake_case field set observed from GET /api/admin/domains on Preview. */
const previewApiRow = {
  id: 1,
  website_id: 'preview-business-website',
  owner_id: 'preview-owner-id',
  domain_name: 'preview.example.com',
  domain_source: 'external_owned',
  registrar_name: 'External Registrar',
  status: 'pending_dns',
  is_primary: 1,
  www_mode: 'redirect_to_root',
  www_status: 'pending',
  dns_verification_status: 'pending',
  dns_verified_at: null,
  // Placeholder only. The real value is never printed or asserted anywhere.
  verification_token: 'vv-verify-must-not-reach-client',
  dns_target: 'vijay-visuals-site.pages.dev',
  ssl_status: 'pending',
  ssl_issuer: '',
  ssl_expires_at: null,
  purchase_status: 'not_applicable',
  registrar_order_id: '',
  expiry_date: null,
  renewal_date: null,
  auto_renew: 0,
  auto_renew_supported: 0,
  last_checked_at: null,
  last_error: '',
  admin_notes: '',
  approved_by: null,
  approved_at: null,
  created_at: '2026-11-28 10:00:00',
  updated_at: '2026-11-28 10:00:00',
  public_slug: 'preview-business',
  business_name: 'Preview Business',
  website_status: 'published',
  owner_email: 'owner@example.invalid',
  owner_name: 'Preview Owner',
};

const renderConsole = (rows: ReturnType<typeof normalizeAdminDomainRow>[]) =>
  renderToStaticMarkup(
    React.createElement(AdminDomainManagement, {
      onNotify: () => {},
      initialDomains: rows,
    })
  );

await test('normalizes the exact current Preview snake_case response', () => {
  const row = normalizeAdminDomainRow(previewApiRow, {
    tenantName: previewApiRow.business_name,
    tenantSlug: previewApiRow.public_slug,
    ownerName: previewApiRow.owner_name,
    ownerEmail: previewApiRow.owner_email,
  });
  assert.equal(row.id, 1);
  assert.equal(row.domainName, 'preview.example.com');
  assert.equal(row.extension, '.com');
  assert.equal(row.domainType, 'subdomain');
  assert.equal(row.tenantName, 'Preview Business');
  assert.equal(row.tenantSlug, 'preview-business');
  assert.equal(row.connectionStatus, 'dns_pending');
  assert.equal(row.workflowStep, 4);
  assert.equal(row.dnsStatus, 'pending');
  assert.equal(row.sslStatus, 'pending');
  assert.equal(row.wwwStatus, 'not_applicable');
  assert.equal(row.renewalStatus, 'active');
  assert.deepEqual(row.recentErrors, []);
  assert.ok(!Object.prototype.hasOwnProperty.call(row, 'verification_token'));
  assert.ok(!JSON.stringify(row).includes(String(previewApiRow.verification_token)));
});

await test('never maps DNS verification token into the client contract', () => {
  const row = normalizeAdminDomainRow(previewApiRow);
  const serialized = JSON.stringify(row);
  assert.ok(!serialized.includes('verification_token'));
  assert.ok(!serialized.includes('dnsInstructions'));
  assert.ok(!serialized.includes('vv-verify-'));
});

await test('handles missing and null optional fields without throwing', () => {
  const row = normalizeAdminDomainRow({
    id: null,
    domain_name: null,
    status: null,
    expiry_date: null,
    ssl_status: null,
    www_status: null,
    last_error: null,
    recentErrors: null,
  });
  assert.equal(row.domainName, 'Unnamed domain');
  assert.equal(row.connectionStatus, 'dns_pending');
  assert.equal(row.workflowStep, 4);
  assert.equal(row.dnsStatus, 'pending');
  assert.equal(row.sslStatus, 'pending');
  assert.equal(row.wwwStatus, 'pending');
  assert.equal(row.expiryDate, '');
  assert.equal(row.renewalStatus, 'active');
  assert.deepEqual(row.recentErrors, []);

  const markup = renderConsole([row]);
  assert.match(markup, /Unnamed domain/);
  assert.doesNotMatch(markup, /undefined|NaN/);
});

await test('renders normalized Preview rows without an Error Boundary path', () => {
  const row = normalizeAdminDomainRow(previewApiRow, {
    tenantName: previewApiRow.business_name,
    tenantSlug: previewApiRow.public_slug,
    ownerName: previewApiRow.owner_name,
    ownerEmail: previewApiRow.owner_email,
  });
  const markup = renderConsole([row]);
  assert.match(markup, /preview\.example\.com/);
  assert.match(markup, /dns pending/);
  assert.match(markup, /Step 4\/12/);
  assert.match(markup, /Preview Business/);
  assert.doesNotMatch(markup, /Dashboards Hub Temporarily Unavailable/);
  assert.doesNotMatch(markup, /undefined|NaN/);
});

await test('renders an empty domain list with the existing empty-state message', () => {
  const markup = renderConsole([]);
  assert.match(markup, /No customer domains match your filter\./);
  assert.doesNotMatch(markup, /Loading all customer domains\.\.\./);
  assert.doesNotMatch(markup, /Dashboards Hub Temporarily Unavailable/);
});

await test('preserves lifecycle status and workflow-step business rules', () => {
  const cases: Array<[string, string, number]> = [
    ['live', 'live', 12],
    ['ssl_pending', 'ssl_provisioning', 9],
    ['dns_verified', 'ownership_verified', 7],
    ['dns_error', 'error', 6],
    ['ssl_error', 'error', 6],
    ['rejected', 'error', 6],
    ['suspended', 'suspended', 4],
    ['disconnected', 'disconnected', 4],
    ['expiring_soon', 'expiring_soon', 4],
    ['expired', 'expired', 4],
  ];
  for (const [rawStatus, connectionStatus, workflowStep] of cases) {
    const row = normalizeAdminDomainRow({ id: 1, domain_name: 'status.example.com', status: rawStatus });
    assert.equal(row.connectionStatus, connectionStatus, rawStatus);
    assert.equal(row.workflowStep, workflowStep, rawStatus);
  }
});

await test('preserves summary counts and redacts error-event details', () => {
  const rows = [
    normalizeAdminDomainRow({ id: 1, domain_name: 'a.example.com', status: 'live', dns_verification_status: 'verified', ssl_status: 'active' }),
    normalizeAdminDomainRow({ id: 2, domain_name: 'b.example.com', status: 'suspended' }),
    normalizeAdminDomainRow({
      id: 3,
      domain_name: 'c.example.com',
      status: 'expired',
      recentErrors: [{ id: 9, title: 'domain_error', details: 'DNS failed', createdAt: '2026-11-28 11:00:00' }],
    }),
  ];
  const summary = buildAdminDomainsSummary(rows);
  assert.deepEqual(summary, { total: 3, live: 1, pendingDns: 2, sslActive: 1, expiringSoon: 1, suspended: 1 });
  assert.equal(rows[2].recentErrors[0].details, ADMIN_DIAGNOSTIC_REDACTED);
  assert.equal(rows[1].suspendedReason, '');
});

await test('normalizes D1 pricing rows into PricingConfigRow', () => {
  const row = normalizePricingConfigRow({
    extension: '.com',
    registration_inr: 999,
    renewal_inr: 1199,
    gst_percent: 18,
    service_fee_inr: 0,
    notes: 'Indicative reference rate.',
  });
  assert.equal(row.registrationFeeInr, 999);
  assert.equal(row.renewalFeeInr, 1199);
  assert.equal(row.gstPct, 18);
  assert.equal(row.managementServiceFeeInr, 0);
  assert.equal(row.promoNote, 'Indicative reference rate.');
});

await test('component source has no unsafe row-field .replace() calls', () => {
  const component = read('src/components/AdminDomainManagement.tsx');
  assert.doesNotMatch(component, /\.replace\(/);
  assert.match(component, /formatToken\(dom\.connectionStatus\)/);
  assert.match(component, /formatToken\(dom\.renewalStatus\)/);
  assert.match(component, /formatUpperToken\(dom\.dnsStatus\)/);
  assert.match(component, /formatUpperToken\(dom\.sslStatus\)/);
  assert.match(component, /formatUpperToken\(dom\.lastHealthStatus\)/);
  assert.match(component, /formatErrorCount\(dom\.recentErrors\)/);
  // Existing Super Admin actions remain wired to the same controls.
  for (const action of [
    'approve_manual',
    'reject_manual',
    'send_dns_instructions',
    'send_renewal_reminder',
    'confirm_registrar_renewal',
    'suspend',
    'disconnect',
    'reactivate',
  ]) {
    assert.match(component, new RegExp(action));
  }
});

await test('admin handlers use the documented contract and do not select the token', () => {
  const listHandler = read('functions/api/admin/domains/index.ts');
  assert.match(listHandler, /normalizeAdminDomainRow/);
  assert.match(listHandler, /normalizePricingConfigRow/);
  assert.match(listHandler, /ownershipGuardrail/);
  assert.doesNotMatch(listHandler, /buildDnsInstructions/);
  assert.doesNotMatch(listHandler, /SELECT \* FROM tenant_domains/);
  assert.doesNotMatch(listHandler, /td\.verification_token/);
  assert.doesNotMatch(listHandler, /\.\.\.d,/);

  const activityHandler = read('functions/api/admin/domains/[domainId]/activity.ts');
  assert.match(activityHandler, /normalizeAdminDomainRow\(domain\)/);
  assert.doesNotMatch(activityHandler, /SELECT \* FROM tenant_domains WHERE id/);

  const actionHandler = read('functions/api/admin/domains/[domainId]/action.ts');
  assert.match(actionHandler, /normalizeAdminDomainRow\(refreshed\)/);

  const editRoute = read('src/routes/domains.ts');
  assert.match(editRoute, /withoutDomainToken\(d\)/);
  assert.match(editRoute, /withoutDomainToken\(updated\)/);
});

const fakeNotificationToken = 'vv-fake-notification-token-9f3c7b';

await test('safe notification projection strips token-bearing message and title', () => {
  const safe = toSafeAdminNotification({
    id: 77,
    notification_type: 'dns_instructions',
    milestone_key: null,
    severity: 'info',
    is_read: 0,
    read_at: null,
    created_at: '2026-11-29 10:00:00',
    message: `TXT record = ${fakeNotificationToken}`,
    title: `DNS Setup Instructions ${fakeNotificationToken}`,
    verification_token: fakeNotificationToken,
  });
  assert.deepEqual(Object.keys(safe).sort(), [
    'createdAt',
    'id',
    'isRead',
    'milestoneKey',
    'notificationType',
    'readAt',
    'severity',
  ]);
  assert.equal(safe.id, 77);
  assert.equal(safe.notificationType, 'dns_instructions');
  assert.equal(safe.severity, 'info');
  assert.equal(safe.isRead, false);
  assert.equal(safe.createdAt, '2026-11-29 10:00:00');
  const serialized = JSON.stringify(safe);
  assert.ok(!serialized.includes(fakeNotificationToken));
  assert.ok(!serialized.includes('message'));
  assert.ok(!serialized.includes('verification_token'));
});

await test('safe event and health-check projections strip token-bearing diagnostics', () => {
  // Actual Preview D1 domain_events column shape (no severity/title columns).
  const event = toSafeAdminDomainEvent({
    id: 12,
    domain_id: 1,
    website_id: 'preview-business-website',
    owner_id: 'preview-owner-id',
    event_type: 'dns_verification_failed',
    actor_role: 'super_admin',
    actor_id: 'admin@example.invalid',
    reason: `TXT record ${fakeNotificationToken} not found`,
    details_json: `{"token":"${fakeNotificationToken}"}`,
    created_at: '2026-11-29 09:00:00',
  });
  assert.deepEqual(Object.keys(event).sort(), [
    'actorEmail',
    'actorRole',
    'createdAt',
    'details',
    'domainId',
    'eventType',
    'id',
    'severity',
    'title',
  ]);
  assert.equal(event.actorEmail, 'admin@example.invalid');
  assert.equal(event.eventType, 'dns_verification_failed');
  assert.equal(event.severity, 'error');
  assert.equal(event.title, 'DNS verification failed');
  assert.equal(event.details, ADMIN_DIAGNOSTIC_REDACTED);

  const check = toSafeAdminHealthCheck({
    id: 34,
    domain_id: 1,
    check_source: 'cloudflare_doh',
    txt_matched: 0,
    cname_matched: 1,
    a_record_matched: 1,
    www_matched: 1,
    https_reachable: 0,
    http_status: 0,
    error_summary: `TXT record ${fakeNotificationToken} not found`,
    observed_records_json: `{"txt":["${fakeNotificationToken}"]}`,
    checked_at: '2026-11-29 09:05:00',
  });
  assert.equal(check.txtMatched, false);
  assert.equal(check.cnameMatched, true);
  assert.equal(check.checkSource, 'cloudflare_doh');
  assert.equal(check.errorSummary, ADMIN_DIAGNOSTIC_REDACTED);
  const serialized = JSON.stringify({ event, check });
  assert.ok(!serialized.includes(fakeNotificationToken));
  assert.ok(!serialized.includes('metadata_json'));
  assert.ok(!serialized.includes('details_json'));
  assert.ok(!serialized.includes('observed_records_json'));
});

await test('Pages admin activity response never exposes token-bearing text or logs it', async () => {
  // Fake stored rows: deliberately include token-bearing free text in every
  // admin-visible history table, including diagnostics and observed DNS data.
  const storedNotification = {
    id: 77,
    domain_id: 1,
    website_id: 'preview-business',
    owner_id: 'preview-owner',
    notification_type: 'dns_instructions',
    milestone_key: null,
    title: 'DNS Setup Instructions',
    message: `TXT (_vijayvisuals-verify.notify.example.com): ${fakeNotificationToken}`,
    severity: 'info',
    is_read: 0,
    read_at: null,
    created_at: '2026-11-29 10:00:00',
  };
  // Realistic Preview D1 domain_events row: only columns in the deployed table.
  const storedEvent = {
    id: 12,
    domain_id: 1,
    website_id: 'preview-business',
    owner_id: 'preview-owner',
    event_type: 'dns_verification_failed',
    actor_role: 'super_admin',
    actor_id: 'admin@example.invalid',
    reason: `TXT record ${fakeNotificationToken} not found`,
    details_json: `{"token":"${fakeNotificationToken}"}`,
    created_at: '2026-11-29 09:00:00',
  };
  const storedHealthCheck = {
    id: 34,
    domain_id: 1,
    check_source: 'cloudflare_doh',
    txt_matched: 0,
    cname_matched: 1,
    a_record_matched: 1,
    www_matched: 1,
    https_reachable: 0,
    http_status: 0,
    error_summary: `TXT record ${fakeNotificationToken} not found`,
    observed_records_json: `{"txt":["${fakeNotificationToken}"]}`,
    checked_at: '2026-11-29 09:05:00',
  };

  type MockStatement = {
    bind: (...values: unknown[]) => MockStatement;
    all: <T>() => Promise<{ results: T[] }>;
    first: <T>() => Promise<T | null>;
    run: () => Promise<void>;
  };

  const db = {
    prepare(sql: string): MockStatement {
      const statement: MockStatement = {
        bind: () => statement,
        all: async <T>() => {
          if (sql.includes('FROM domain_events')) {
            // Mirror the explicit SELECT: no raw website_id/owner_id are passed
            // into the response projection by this admin endpoint.
            const projectedD1Event = {
              id: storedEvent.id,
              domain_id: storedEvent.domain_id,
              actor_id: storedEvent.actor_id,
              actor_role: storedEvent.actor_role,
              event_type: storedEvent.event_type,
              reason: storedEvent.reason,
              details_json: storedEvent.details_json,
              created_at: storedEvent.created_at,
            };
            return { results: [projectedD1Event as unknown as T] };
          }
          if (sql.includes('FROM domain_health_checks')) {
            return { results: [storedHealthCheck as unknown as T] };
          }
          if (sql.includes('FROM domain_notifications')) {
            return { results: [storedNotification as unknown as T] };
          }
          if (sql.includes('FROM tenant_domains')) {
            return { results: [{ id: 1, domain_name: 'notify.example.com', status: 'live' } as unknown as T] };
          }
          return { results: [] as T[] };
        },
        first: async <T>() => {
          if (sql.includes('FROM platform_owner')) return null as T | null;
          if (sql.includes('FROM vv_users')) {
            return {
              id: 'vv-user-1',
              auth_subject: 'auth-user-1',
              role: 'super_admin',
              status: 'active',
              full_name: 'Test Admin',
            } as unknown as T;
          }
          if (sql.includes('FROM platform_staff')) return null as T | null;
          if (sql.includes('FROM tenant_domains')) {
            return { id: 1, domain_name: 'notify.example.com', status: 'live' } as unknown as T;
          }
          return null as T | null;
        },
        run: async () => {},
      };
      return statement;
    },
  };

  const env = {
    DB: db,
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'local-test-anon-key-0123456789',
  } as any;

  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const originalError = console.error;
  const captured: string[] = [];
  console.log = (...args: unknown[]) => {
    captured.push(args.map(String).join(' '));
  };
  console.error = (...args: unknown[]) => {
    captured.push(args.map(String).join(' '));
  };
  globalThis.fetch = (async (input: unknown) => {
    const url = String(typeof input === 'string' ? input : (input as { url?: string })?.url || '');
    const headers = { 'content-type': 'application/json' };
    if (url.includes('/auth/v1/user')) {
      return new Response(
        JSON.stringify({
          id: 'auth-user-1',
          email: 'admin@example.invalid',
          user_metadata: { full_name: 'Test Admin' },
          email_confirmed_at: '2026-11-29T00:00:00Z',
        }),
        { status: 200, headers }
      );
    }
    if (url.includes('/rest/v1/profiles')) {
      return new Response(
        JSON.stringify([{ role: 'super_admin', full_name: 'Test Admin' }]),
        { status: 200, headers }
      );
    }
    throw new Error(`Unexpected mocked fetch: ${url}`);
  }) as typeof fetch;

  let response: Response;
  try {
    response = await getAdminDomainActivity({
      request: new Request('https://preview.example.invalid/api/admin/domains/1/activity', {
        headers: { Authorization: 'Bearer local-test-token' },
      }),
      env,
      params: { domainId: '1' },
    } as any);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;
    console.error = originalError;
  }

  assert.equal(response.status, 200);
  const body = (await response.json()) as any;
  const serialized = JSON.stringify(body);
  assert.ok(!serialized.includes(fakeNotificationToken));
  assert.ok(!serialized.includes('verification_token'));
  assert.ok(!serialized.includes('dnsInstructions'));
  assert.ok(!serialized.includes('TXT (_vijayvisuals-verify'));
  assert.ok(!serialized.includes('metadata_json'));
  assert.ok(!serialized.includes('details_json'));
  assert.ok(!serialized.includes('observed_records_json'));
  assert.ok(!serialized.includes('error_summary'));
  assert.equal(body.events.length, 1);
  assert.equal(body.events[0].eventType, 'dns_verification_failed');
  assert.equal(body.events[0].actorEmail, 'admin@example.invalid');
  assert.equal(body.events[0].severity, 'error');
  assert.equal(body.events[0].title, 'DNS verification failed');
  assert.equal(body.events[0].details, ADMIN_DIAGNOSTIC_REDACTED);
  assert.equal(body.healthChecks.length, 1);
  assert.equal(body.healthChecks[0].txtMatched, false);
  assert.equal(body.healthChecks[0].errorSummary, ADMIN_DIAGNOSTIC_REDACTED);
  assert.equal(body.notifications.length, 1);
  assert.deepEqual(body.notifications[0], {
    id: 77,
    notificationType: 'dns_instructions',
    milestoneKey: '',
    severity: 'info',
    isRead: false,
    readAt: '',
    createdAt: '2026-11-29 10:00:00',
  });
  assert.ok(!captured.some((line) => line.includes(fakeNotificationToken)));
});

await test('Express admin activity uses the same safe history projections', () => {
  const route = read('src/routes/domains.ts');
  assert.match(route, /toSafeAdminNotification/);
  assert.match(route, /toSafeAdminDomainEvent/);
  assert.match(route, /toSafeAdminHealthCheck/);
  assert.match(route, /notificationType: domainNotifications\.notificationType/);
  assert.match(route, /events: events\.map\(\(e\) => toSafeAdminDomainEvent\(e\)\)/);
  assert.match(route, /healthChecks: healthChecks\.map\(\(h\) => toSafeAdminHealthCheck\(h\)\)/);
  assert.doesNotMatch(route, /res\.json\(\{ events, healthChecks, notifications \}\)/);
  assert.doesNotMatch(route, /message: domainNotifications\.message/);
  assert.doesNotMatch(route, /details: domainEvents\.details/);
  assert.doesNotMatch(route, /errorSummary: domainHealthChecks\.errorSummary/);
});

await test('all admin domain response paths avoid token-bearing free text', () => {
  const activity = read('functions/api/admin/domains/[domainId]/activity.ts');
  assert.match(activity, /toSafeAdminNotification/);
  assert.match(activity, /toSafeAdminDomainEvent/);
  assert.match(activity, /toSafeAdminHealthCheck/);
  assert.doesNotMatch(activity, /SELECT \* FROM domain_(notifications|events|health_checks)/);
  assert.doesNotMatch(activity, /notifications: notificationsRes\.results/);
  assert.doesNotMatch(activity, /events: eventsRes\.results/);
  assert.doesNotMatch(activity, /healthChecks: checksRes\.results/);
  assert.doesNotMatch(activity, /console\.(log|error)/);

  const list = read('functions/api/admin/domains/index.ts');
  assert.match(list, /toSafeAdminDomainEvent/);
  assert.doesNotMatch(list, /td\.verification_token|buildDnsInstructions|dnsInstructions:/);

  const action = read('functions/api/admin/domains/[domainId]/action.ts');
  assert.match(
    action,
    /return json\(\{ message, domain: refreshed \? normalizeAdminDomainRow\(refreshed\) : null \}\)/
  );
  assert.doesNotMatch(action, /return json\(\{[^}]*verification_token/);

  const pricing = read('functions/api/admin/domains/pricing/[extension].ts');
  assert.doesNotMatch(pricing, /verification_token|dnsInstructions/);

  const exportHandler = read('functions/api/admin/domains/export.ts');
  assert.doesNotMatch(exportHandler, /verification_token|dnsInstructions/);

  const express = read('src/routes/domains.ts');
  assert.match(express, /withoutDomainToken\(d\)/);
  assert.match(express, /withoutDomainToken\(updated\)/);
  assert.match(express, /ADMIN_DIAGNOSTIC_REDACTED/);
  assert.match(express, /toSafeAdminNotification\(n\)/);
  assert.match(express, /toSafeAdminDomainEvent\(e\)/);
  assert.match(express, /toSafeAdminHealthCheck\(h\)/);
  assert.match(express, /toSafeAdminHealthCheck\(matchedCheck\)/);
});

type AdminActionAuthMode = 'super_admin' | 'customer' | 'owner' | 'unauthenticated';
type CapturedStatement = { sql: string; values: unknown[] };

const aliasDomainRow = {
  id: 1,
  domain_name: 'alias.example.com',
  website_id: 'site-1',
  owner_id: 'owner-1',
  domain_source: 'external_owned',
  registrar_name: 'External Registrar',
  status: 'expiring_soon',
  is_primary: 1,
  www_mode: 'redirect_to_root',
  www_status: 'pending',
  dns_verification_status: 'verified',
  ssl_status: 'active',
  expiry_date: '2026-12-31',
  renewal_date: '2026-12-31',
  admin_notes: '',
  verification_token: 'vv-fake-action-token-never-logged',
  dns_target: 'vijay-visuals-site.pages.dev',
};

/** Drives the real Pages action handler with fully mocked D1 + Supabase Auth. */
async function callAdminDomainAction(input: {
  action: string;
  body?: Record<string, unknown>;
  auth?: AdminActionAuthMode;
}) {
  const authMode = input.auth ?? 'super_admin';
  const statements: CapturedStatement[] = [];
  const ownerRow = {
    singleton_id: 1,
    user_id: 'auth-user-1',
    email: PLATFORM_OWNER_EMAIL,
    full_name: 'Vijay Kumar',
    status: 'active',
  };
  const targetSite = { website_id: 'site-2', owner_id: 'owner-1', business_name: 'Target Website' };
  const refreshed = {
    id: 1,
    domain_name: 'alias.example.com',
    status: 'live',
    is_primary: 1,
    www_mode: 'redirect_to_root',
    www_status: 'pending',
  };

  const db = {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          bound = values;
          return statement;
        },
        async all<T>(): Promise<{ results: T[] }> {
          return { results: [] as T[] };
        },
        async first<T>(): Promise<T | null> {
          if (sql.includes('FROM platform_owner')) {
            return (authMode === 'owner' ? ownerRow : null) as unknown as T | null;
          }
          if (sql.includes('FROM vv_users')) {
            return {
              id: 'vv-user-1',
              auth_subject: 'auth-user-1',
              role: authMode === 'super_admin' ? 'admin' : 'customer',
              status: 'active',
              full_name: 'Test User',
            } as unknown as T;
          }
          if (sql.includes('FROM platform_staff')) return null as T | null;
          if (sql.includes('SELECT * FROM tenant_domains')) return { ...aliasDomainRow } as unknown as T;
          if (sql.includes('SELECT id, domain_name')) return { ...refreshed } as unknown as T;
          if (sql.includes('FROM customer_website_publications')) return { ...targetSite } as unknown as T;
          return null as T | null;
        },
        async run(): Promise<{ meta?: { changes?: number } }> {
          statements.push({ sql, values: bound });
          return { meta: { changes: 1 } };
        },
      };
      return statement;
    },
  };

  const env = {
    DB: db,
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'local-test-anon-key-0123456789',
  } as any;

  const originalFetch = globalThis.fetch;
  const headers = { 'content-type': 'application/json' };
  globalThis.fetch = (async (input: unknown) => {
    const url = String(typeof input === 'string' ? input : (input as { url?: string })?.url || '');
    if (url.includes('/auth/v1/user')) {
      if (authMode === 'unauthenticated') {
        return new Response(JSON.stringify({}), { status: 401, headers });
      }
      return new Response(
        JSON.stringify({
          id: 'auth-user-1',
          email: authMode === 'owner' ? PLATFORM_OWNER_EMAIL : 'admin@example.invalid',
          user_metadata: { full_name: 'Test User' },
          email_confirmed_at: '2026-11-29T00:00:00Z',
        }),
        { status: 200, headers }
      );
    }
    if (url.includes('/rest/v1/profiles')) {
      return new Response(
        JSON.stringify([
          {
            role: authMode === 'super_admin' ? 'super_admin' : 'customer',
            full_name: 'Test User',
          },
        ]),
        { status: 200, headers }
      );
    }
    throw new Error(`Unexpected mocked fetch: ${url}`);
  }) as typeof fetch;

  try {
    const response = await patchAdminDomain({
      request: new Request('https://preview.example.invalid/api/admin/domains/1/action', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer local-test-token' },
        body: JSON.stringify({ action: input.action, ...(input.body || {}) }),
      }),
      env,
      params: { domainId: '1' },
    } as any);
    const body = (await response.json().catch(() => null)) as any;
    return { response, body, statements };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

const statementsFor = (statements: CapturedStatement[], fragment: string) =>
  statements.filter((entry) => entry.sql.includes(fragment));
/** Auth itself writes a vv_users sync row; only count domain-action mutations. */
const actionStatements = (statements: CapturedStatement[]) =>
  statements.filter(
    (entry) =>
      entry.sql.includes('UPDATE tenant_domains') ||
      entry.sql.includes('INSERT INTO domain_events') ||
      entry.sql.includes('domain_notifications') ||
      entry.sql.includes('INSERT INTO vv_audit_log')
  );
const eventTypeOf = (statements: CapturedStatement[]) =>
  statementsFor(statements, 'INSERT INTO domain_events')[0]?.values[3];
const auditActionOf = (statements: CapturedStatement[]) =>
  statementsFor(statements, 'INSERT INTO vv_audit_log')[0]?.values[2];

await test('action alias map is explicit and rejects unknown actions', () => {
  assert.deepEqual(DOMAIN_ACTION_ALIASES, {
    approve_manual: 'approve',
    reject_manual: 'reject',
    confirm_registrar_renewal: 'confirm_renewal',
    assign_staff: 'assign_website',
  });
  for (const [alias, canonical] of Object.entries(DOMAIN_ACTION_ALIASES)) {
    assert.equal(resolveDomainAdminAction(alias), canonical, alias);
    assert.equal(resolveDomainAdminAction(canonical), canonical, canonical);
  }
  assert.equal(resolveDomainAdminAction('  approve_manual  '), 'approve');
  assert.equal(resolveDomainAdminAction('delete_all'), null);
  assert.equal(resolveDomainAdminAction(undefined), null);
});

await test('all four aliases match canonical responses, mutations, notifications, events and audit actions', async () => {
  const payload = {
    reason: 'Verified support note',
    targetWebsiteId: 'site-2',
    newExpiryDate: '2027-01-15',
  };
  const results: Record<string, Awaited<ReturnType<typeof callAdminDomainAction>>> = {};

  for (const [alias, canonical] of Object.entries(DOMAIN_ACTION_ALIASES)) {
    const aliased = await callAdminDomainAction({ action: alias, body: payload });
    const canonicalRun = await callAdminDomainAction({ action: canonical, body: payload });
    results[alias] = aliased;
    results[canonical] = canonicalRun;

    assert.equal(aliased.response.status, 200, alias);
    assert.equal(canonicalRun.response.status, 200, canonical);
    assert.deepEqual(aliased.body, canonicalRun.body, alias);
    assert.deepEqual(
      statementsFor(aliased.statements, 'UPDATE tenant_domains'),
      statementsFor(canonicalRun.statements, 'UPDATE tenant_domains'),
      alias
    );
    assert.deepEqual(
      statementsFor(aliased.statements, 'domain_notifications'),
      statementsFor(canonicalRun.statements, 'domain_notifications'),
      alias
    );
    assert.equal(eventTypeOf(aliased.statements), `admin_${canonical}`, alias);
    assert.equal(eventTypeOf(canonicalRun.statements), `admin_${canonical}`, canonical);
    assert.equal(auditActionOf(aliased.statements), `domain_${canonical}`, alias);
    assert.equal(auditActionOf(canonicalRun.statements), `domain_${canonical}`, canonical);
  }

  const approveUpdate = statementsFor(results.approve_manual.statements, 'UPDATE tenant_domains')[0];
  assert.match(approveUpdate.sql as string, /approved_by/);
  assert.equal(approveUpdate.values[0], 'live');

  const rejectUpdate = statementsFor(results.reject_manual.statements, 'UPDATE tenant_domains')[0];
  assert.match(rejectUpdate.sql as string, /status = 'rejected'/);

  const renewalUpdate = statementsFor(results.confirm_registrar_renewal.statements, 'UPDATE tenant_domains')[0];
  assert.equal(renewalUpdate.values[0], '2027-01-15');
  assert.equal(renewalUpdate.values[1], '2027-01-15');

  const assignUpdate = statementsFor(results.assign_staff.statements, 'UPDATE tenant_domains')[0];
  assert.match(assignUpdate.sql as string, /SET website_id/);
  assert.equal(assignUpdate.values[0], 'site-2');
});

await test('aliases preserve canonical validation and never mutate on invalid input', async () => {
  const invalidCases = [
    { alias: 'reject_manual', canonical: 'reject', body: { reason: 'bad' } },
    { alias: 'confirm_registrar_renewal', canonical: 'confirm_renewal', body: {} },
    {
      alias: 'assign_staff',
      canonical: 'assign_website',
      body: { reason: 'Verified support note' },
    },
  ];

  for (const { alias, canonical, body } of invalidCases) {
    const aliased = await callAdminDomainAction({ action: alias, body });
    const canonicalRun = await callAdminDomainAction({ action: canonical, body });
    assert.equal(aliased.response.status, 400, alias);
    assert.deepEqual(aliased.body, canonicalRun.body, alias);
    assert.equal(actionStatements(aliased.statements).length, 0, alias);
    assert.equal(actionStatements(canonicalRun.statements).length, 0, canonical);
  }

  const unknown = await callAdminDomainAction({ action: 'delete_all' });
  assert.equal(unknown.response.status, 400);
  assert.equal(unknown.body?.error, 'Unsupported domain admin action.');
  assert.equal(actionStatements(unknown.statements).length, 0);
});

await test('alias resolution never bypasses Super Admin authorization', async () => {
  for (const action of ['approve_manual', 'approve']) {
    const unauthenticated = await callAdminDomainAction({ action, auth: 'unauthenticated' });
    assert.equal(unauthenticated.response.status, 401, `${action} unauthenticated`);
    assert.equal(actionStatements(unauthenticated.statements).length, 0, `${action} unauthenticated`);

    const customer = await callAdminDomainAction({ action, auth: 'customer' });
    assert.equal(customer.response.status, 403, `${action} customer`);
    assert.equal(actionStatements(customer.statements).length, 0, `${action} customer`);

    const owner = await callAdminDomainAction({ action, auth: 'owner' });
    assert.equal(owner.response.status, 403, `${action} owner`);
    assert.equal(actionStatements(owner.statements).length, 0, `${action} owner`);
  }
});

await test('canonical action is used for event and audit names after alias resolution', () => {
  const source = read('functions/api/admin/domains/[domainId]/action.ts');
  const authIndex = source.indexOf('const auth = await requireAdmin(request, env);');
  const resolveIndex = source.indexOf('const action = resolveDomainAdminAction(body.action);');
  const switchIndex = source.indexOf('switch (action)');
  assert.ok(authIndex >= 0 && resolveIndex > authIndex && switchIndex > resolveIndex);
  assert.ok(source.includes('eventType: `admin_${action}`'));
  assert.ok(source.includes('action: `domain_${action}`'));
  assert.ok(!source.includes('eventType: `admin_${body.action}`'));
  assert.ok(!source.includes('action: `domain_${body.action}`'));
  assert.match(source, /Unsupported domain admin action/);
});

// ---------------------------------------------------------------------------
// REALISTIC PREVIEW D1 ACTIVITY REGRESSIONS
// These mocks reproduce the deployed D1 domain_events column set. They must not
// be replaced by Supabase/Express-shaped rows: the prior Supabase-shaped mock
// hid the actor_email/severity/title schema mismatch that produced HTTP 500.
// ---------------------------------------------------------------------------

type ActivityRows = {
  events?: Record<string, unknown>[];
  checks?: Record<string, unknown>[];
  notifications?: Record<string, unknown>[];
};

async function callPagesActivity(rows: ActivityRows) {
  const db = {
    prepare(sql: string) {
      const statement = {
        bind: () => statement,
        all: async <T>(): Promise<{ results: T[] }> => {
          if (sql.includes('FROM domain_events')) {
            return { results: (rows.events ?? []) as unknown as T[] };
          }
          if (sql.includes('FROM domain_health_checks')) {
            return { results: (rows.checks ?? []) as unknown as T[] };
          }
          if (sql.includes('FROM domain_notifications')) {
            return { results: (rows.notifications ?? []) as unknown as T[] };
          }
          return { results: [] as T[] };
        },
        first: async <T>(): Promise<T | null> => {
          if (sql.includes('FROM platform_owner')) return null as T | null;
          if (sql.includes('FROM vv_users')) {
            return {
              id: 'vv-user-1',
              auth_subject: 'auth-user-1',
              role: 'super_admin',
              status: 'active',
              full_name: 'Test Admin',
            } as unknown as T;
          }
          if (sql.includes('FROM platform_staff')) return null as T | null;
          if (sql.includes('FROM tenant_domains')) {
            return {
              id: 1,
              domain_name: 'activity.example.com',
              status: 'pending_dns',
              is_primary: 1,
              www_mode: 'redirect_to_root',
              www_status: 'pending',
            } as unknown as T;
          }
          return null as T | null;
        },
        run: async () => {},
      };
      return statement;
    },
  };

  const env = {
    DB: db,
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'local-test-anon-key-0123456789',
  } as any;

  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const originalError = console.error;
  const captured: string[] = [];
  console.log = (...args: unknown[]) => captured.push(args.map(String).join(' '));
  console.error = (...args: unknown[]) => captured.push(args.map(String).join(' '));
  globalThis.fetch = (async (input: unknown) => {
    const url = String(typeof input === 'string' ? input : (input as { url?: string })?.url || '');
    const headers = { 'content-type': 'application/json' };
    if (url.includes('/auth/v1/user')) {
      return new Response(
        JSON.stringify({
          id: 'auth-user-1',
          email: 'admin@example.invalid',
          user_metadata: { full_name: 'Test Admin' },
          email_confirmed_at: '2026-11-29T00:00:00Z',
        }),
        { status: 200, headers }
      );
    }
    if (url.includes('/rest/v1/profiles')) {
      return new Response(
        JSON.stringify([{ role: 'super_admin', full_name: 'Test Admin' }]),
        { status: 200, headers }
      );
    }
    throw new Error(`Unexpected mocked fetch: ${url}`);
  }) as typeof fetch;

  try {
    const response = await getAdminDomainActivity({
      request: new Request('https://preview.example.invalid/api/admin/domains/1/activity', {
        headers: { Authorization: 'Bearer local-test-token' },
      }),
      env,
      params: { domainId: '1' },
    } as any);
    const body = (await response.json()) as any;
    return { response, body, serialized: JSON.stringify(body), captured };
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;
    console.error = originalError;
  }
}

const actualD1Event = {
  id: 12,
  domain_id: 1,
  website_id: 'preview-business-website',
  owner_id: 'preview-owner-id',
  event_type: 'dns_verification_failed',
  actor_role: 'super_admin',
  actor_id: 'admin@example.invalid',
  reason: `TXT record ${fakeNotificationToken} not found`,
  details_json: `{"verification_token":"${fakeNotificationToken}"}`,
  created_at: '2026-11-29 09:00:00',
};

await test('Pages activity selects real D1 columns and normalizes populated history', async () => {
  const source = read('functions/api/admin/domains/[domainId]/activity.ts');
  const eventSelect = source.match(
    /SELECT id, domain_id, actor_id, actor_role, event_type, reason, details_json, created_at\s+FROM domain_events[\s\S]*?LIMIT 100/
  )?.[0];
  assert.ok(eventSelect, 'activity handler must select the actual D1 domain_events columns');
  assert.doesNotMatch(eventSelect, /actor_email|severity|title|verification_token|dnsInstructions/);
  assert.match(source, /toSafeAdminDomainEvent\(e as object\)/);
  assert.doesNotMatch(source, /console\.(log|error|warn)/);

  const projectedD1Event = {
    id: actualD1Event.id,
    domain_id: actualD1Event.domain_id,
    actor_id: actualD1Event.actor_id,
    actor_role: actualD1Event.actor_role,
    event_type: actualD1Event.event_type,
    reason: actualD1Event.reason,
    details_json: actualD1Event.details_json,
    created_at: actualD1Event.created_at,
  };
  const result = await callPagesActivity({ events: [projectedD1Event] });

  assert.equal(result.response.status, 200);
  assert.deepEqual(Object.keys(result.body.events[0]).sort(), [
    'actorEmail',
    'actorRole',
    'createdAt',
    'details',
    'domainId',
    'eventType',
    'id',
    'severity',
    'title',
  ]);
  assert.equal(result.body.events[0].id, 12);
  assert.equal(result.body.events[0].domainId, 1);
  assert.equal(result.body.events[0].actorEmail, 'admin@example.invalid');
  assert.equal(result.body.events[0].actorRole, 'super_admin');
  assert.equal(result.body.events[0].eventType, 'dns_verification_failed');
  assert.equal(result.body.events[0].severity, 'error');
  assert.equal(result.body.events[0].title, 'DNS verification failed');
  assert.equal(result.body.events[0].details, ADMIN_DIAGNOSTIC_REDACTED);
  assert.equal(result.body.events[0].createdAt, '2026-11-29 09:00:00');
  assert.ok(!result.serialized.includes(fakeNotificationToken));
  assert.ok(!result.serialized.includes('details_json'));
  assert.ok(!result.serialized.includes('"reason"'));
  assert.ok(!result.serialized.includes('website_id'));
  assert.ok(!result.serialized.includes('owner_id'));
  assert.ok(!result.captured.some((line) => line.includes(fakeNotificationToken)));
});

await test('Pages activity handles empty D1 history without throwing', async () => {
  const result = await callPagesActivity({});
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.body.events, []);
  assert.deepEqual(result.body.healthChecks, []);
  assert.deepEqual(result.body.notifications, []);
  assert.equal(result.body.domain.domainName, 'activity.example.com');
  assert.ok(!result.serialized.includes(fakeNotificationToken));
});

await test('Pages activity tolerates missing and null optional D1 fields', async () => {
  const result = await callPagesActivity({
    events: [
      {
        id: 9,
        domain_id: 1,
        actor_id: null,
        actor_role: null,
        event_type: null,
        reason: null,
        details_json: null,
        created_at: null,
      },
    ],
    checks: [
      {
        id: 5,
        domain_id: 1,
        check_source: null,
        txt_matched: null,
        cname_matched: null,
        a_record_matched: null,
        www_matched: null,
        https_reachable: null,
        http_status: null,
        checked_at: null,
      },
    ],
    notifications: [
      {
        id: 8,
        domain_id: 1,
        notification_type: null,
        milestone_key: null,
        severity: null,
        is_read: null,
        read_at: null,
        created_at: null,
      },
    ],
  });

  assert.equal(result.response.status, 200);
  assert.equal(result.body.events.length, 1);
  assert.equal(result.body.events[0].actorEmail, 'system');
  assert.equal(result.body.events[0].actorRole, 'system');
  assert.equal(result.body.events[0].eventType, 'domain_event');
  assert.equal(result.body.events[0].severity, 'info');
  assert.equal(result.body.events[0].title, 'Domain event');
  assert.equal(result.body.events[0].details, '');
  assert.equal(result.body.events[0].createdAt, '');
  assert.equal(result.body.healthChecks[0].txtMatched, false);
  assert.equal(result.body.healthChecks[0].checkSource, '');
  assert.equal(result.body.healthChecks[0].errorSummary, '');
  assert.equal(result.body.notifications[0].notificationType, '');
  assert.equal(result.body.notifications[0].severity, 'info');
  assert.equal(result.body.notifications[0].isRead, false);
  assert.equal(result.body.notifications[0].createdAt, '');
});

await test('token-bearing D1 and Express diagnostics are redacted by the shared projection', () => {
  const d1Safe = toSafeAdminDomainEvent(actualD1Event);
  const expressSafe = toSafeAdminDomainEvent({
    id: 13,
    domainId: 1,
    actorEmail: 'admin@example.invalid',
    actorRole: 'super_admin',
    eventType: 'dns_verification_failed',
    severity: 'error',
    title: `DNS failed ${fakeNotificationToken}`,
    details: `TXT record ${fakeNotificationToken} not found`,
    metadataJson: `{"token":"${fakeNotificationToken}"}`,
    createdAt: '2026-11-29 10:00:00',
  });

  assert.equal(d1Safe.details, ADMIN_DIAGNOSTIC_REDACTED);
  assert.equal(expressSafe.details, ADMIN_DIAGNOSTIC_REDACTED);
  assert.equal(expressSafe.title, 'DNS verification failed');
  const serialized = JSON.stringify({ d1Safe, expressSafe });
  assert.ok(!serialized.includes(fakeNotificationToken));
  assert.ok(!serialized.includes('details_json'));
  assert.ok(!serialized.includes('metadataJson'));

  const route = read('src/routes/domains.ts');
  const expressActivity = route.match(
    /router\.get\('\/api\/admin\/domains\/:domainId\/activity'[\s\S]*?\n  \}\);/
  )?.[0];
  assert.ok(expressActivity, 'Express admin activity route must exist');
  assert.match(expressActivity, /assertSuperAdmin\(req, res\)/);
  assert.match(expressActivity, /events: events\.map\(\(e\) => toSafeAdminDomainEvent\(e\)\)/);
  assert.match(expressActivity, /healthChecks: healthChecks\.map\(\(h\) => toSafeAdminHealthCheck\(h\)\)/);
  assert.match(expressActivity, /notifications: notifications\.map\(\(n\) => toSafeAdminNotification\(n\)\)/);
  assert.doesNotMatch(expressActivity, /message: domainNotifications\.message/);
  assert.doesNotMatch(expressActivity, /details: domainEvents\.details/);
  assert.doesNotMatch(expressActivity, /metadataJson:/);
});

console.log(`\n${passed} Super Admin domain management contract tests passed.`);
