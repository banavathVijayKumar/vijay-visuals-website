// ============================================================================
// SUPER ADMIN DOMAIN CONSOLE — SHARED RESPONSE CONTRACT
// ============================================================================
// The Cloudflare Pages D1 handler and AdminDomainManagement must agree on one
// documented shape. D1 tenant_domains columns are snake_case; the React admin
// console consumes the camelCase shape already produced by the Express route.
// This module is the single normalization boundary for both sides.
//
// SECURITY: tenant_domains.verification_token is intentionally NOT part of
// this contract. DNS verification actions read it server-side from D1; the
// Super Admin list/activity views never need the token in a client response.
// ============================================================================

import { connectionStatusFor, domainKind, healthStatusFromCheck, workflowStepFor } from '../../domains/_helpers';

export interface AdminDomainRecentError {
  id: number;
  title: string;
  details: string;
  createdAt: string;
}

export interface AdminDomainRow {
  id: number;
  tenantId: number;
  tenantName: string;
  tenantSlug: string;
  ownerName: string;
  ownerEmail: string;
  domainName: string;
  extension: string;
  domainType: string;
  isPrimary: boolean;
  wwwPreference: string;
  wwwStatus: string;
  registrarName: string;
  connectionStatus: string;
  workflowStep: number;
  approvalStatus: string;
  dnsStatus: string;
  sslStatus: string;
  expiryDate: string;
  renewalDate: string;
  renewalStatus: string;
  renewalPaymentStatus: string;
  assignedSupportStaff: string;
  lastHealthStatus: string;
  dnsErrorDetail: string;
  suspendedReason: string;
  recentErrors: AdminDomainRecentError[];
}

export interface PricingConfigRow {
  id: number;
  extension: string;
  registrationFeeInr: number;
  renewalFeeInr: number;
  transferFeeInr: number;
  managementServiceFeeInr: number;
  hostingFeeInr: number;
  sslFeeInr: number;
  websiteDevFeeInr: number;
  gstPct: number;
  isPromotional: boolean;
  promoNote: string;
}

export interface AdminDomainsSummary {
  total: number;
  live: number;
  pendingDns: number;
  sslActive: number;
  expiringSoon: number;
  suspended: number;
}

export interface AdminDomainsResponse {
  domains: AdminDomainRow[];
  pricing: PricingConfigRow[];
  summary: AdminDomainsSummary;
  ownershipGuardrail: string;
  /** Legacy D1 KPI block retained for backward compatibility. */
  kpis?: Record<string, number>;
}

/**
 * Safe notification metadata for admin activity views. `message` and `title`
 * are deliberately omitted: the DNS-instruction action writes the domain
 * verification token into the stored message, and Super Admin history does not
 * need that text. The token remains available server-side to DNS flows only.
 */
export interface AdminDomainNotification {
  id: number;
  notificationType: string;
  milestoneKey: string;
  severity: string;
  isRead: boolean;
  readAt: string;
  createdAt: string;
}

export function toSafeAdminNotification(row: object): AdminDomainNotification {
  const source = row as UnknownRow;
  return {
    id: toNumber(firstOf(source, 'id')),
    notificationType: toText(firstOf(source, 'notification_type', 'notificationType')),
    milestoneKey: toText(firstOf(source, 'milestone_key', 'milestoneKey')),
    severity: toText(firstOf(source, 'severity'), 'info'),
    isRead: toBool(firstOf(source, 'is_read', 'isRead')),
    readAt: toText(firstOf(source, 'read_at', 'readAt')),
    createdAt: toText(firstOf(source, 'created_at', 'createdAt')),
  };
}

/**
 * Verification error summaries and observed DNS records can contain the
 * verification token. Admin responses keep structural metadata only; the raw
 * diagnostic text is replaced with this non-sensitive placeholder.
 */
export const ADMIN_DIAGNOSTIC_REDACTED =
  'Diagnostic details withheld to protect DNS verification credentials.';

export interface AdminDomainEvent {
  id: number;
  domainId: number;
  actorEmail: string;
  actorRole: string;
  eventType: string;
  severity: string;
  title: string;
  details: string;
  createdAt: string;
}

export function toSafeAdminDomainEvent(row: object): AdminDomainEvent {
  const source = row as UnknownRow;
  // D1 domain_events stores diagnostics in reason/details_json; Express/Supabase
  // uses details/metadata_json. Neither raw value is ever returned to clients.
  const hasDiagnostic = Boolean(
    firstOf(
      source,
      'reason',
      'details',
      'details_json',
      'detailsJson',
      'metadata_json',
      'metadataJson',
      'error_summary',
      'errorSummary',
      'last_error',
      'lastError'
    )
  );
  const eventType = toText(firstOf(source, 'event_type', 'eventType'), 'domain_event');
  return {
    id: toNumber(firstOf(source, 'id')),
    domainId: toNumber(firstOf(source, 'domain_id', 'domainId')),
    actorEmail: safeActorLabel(firstOf(source, 'actor_email', 'actorEmail', 'actor_id', 'actorId')),
    actorRole: safeActorLabel(firstOf(source, 'actor_role', 'actorRole')),
    eventType,
    severity: safeEventSeverity(firstOf(source, 'severity'), eventType),
    title: safeEventTitle(firstOf(source, 'title'), eventType),
    details: hasDiagnostic ? ADMIN_DIAGNOSTIC_REDACTED : '',
    createdAt: toText(firstOf(source, 'created_at', 'createdAt')),
  };
}

/**
 * D1 has no severity/title columns on domain_events. Derive safe display values
 * from the enum-like event_type instead of reading token-bearing reason text.
 */
const safeEventSeverity = (explicit: unknown, eventType: string): string => {
  const value = toText(explicit);
  if (['info', 'warning', 'error', 'critical'].includes(value)) return value;
  if (!/^[a-z0-9_]+$/.test(eventType)) return 'info';
  if (/fail|error|reject|suspend|disconnect/.test(eventType)) return 'error';
  if (/expir|remind|renew|warning/.test(eventType)) return 'warning';
  return 'info';
};

const safeEventTitle = (explicit: unknown, eventType: string): string => {
  const value = toText(explicit);
  // Never echo arbitrary stored text into an admin label. Only accept a simple
  // token-like supplied title; otherwise derive one from the enum event type.
  if (/^[A-Za-z0-9 _-]{1,80}$/.test(value) && !/vv-(verify|fake)[-_]/i.test(value)) return value;
  const labels: Record<string, string> = {
    dns_verification_failed: 'DNS verification failed',
    dns_verified: 'DNS verified',
    dns_instructions_sent: 'DNS instructions sent',
    renewal_reminder_sent: 'Renewal reminder sent',
    renewal_confirmed: 'Renewal confirmed',
    domain_approved: 'Domain approved',
    domain_rejected: 'Domain rejected',
    domain_suspended: 'Domain suspended',
    domain_disconnected: 'Domain disconnected',
    website_assigned: 'Support staff assigned',
  };
  if (!/^[a-z0-9_]+$/.test(eventType)) return 'Domain event';
  return labels[eventType] ?? eventType.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
};

const safeActorLabel = (value: unknown): string => {
  const text = toText(value, 'system');
  return /^[\w@.:-]+$/.test(text) && !/vv-(verify|fake)[-_]/i.test(text) ? text : 'system';
};

export interface AdminDomainHealthCheck {
  id: number;
  domainId: number;
  checkSource: string;
  txtMatched: boolean;
  cnameMatched: boolean;
  aRecordMatched: boolean;
  wwwMatched: boolean;
  httpsReachable: boolean;
  httpStatus: number;
  dnsHealthy: boolean;
  sslHealthy: boolean;
  httpsAvailable: boolean;
  httpStatusCode: number;
  wwwRedirectHealthy: boolean;
  responseTimeMs: number;
  sslIssuer: string;
  sslValidTo: string;
  checkedAt: string;
  errorSummary: string;
}

/** Supports both D1 (snake_case) and Express (camelCase) health-check rows. */
export function toSafeAdminHealthCheck(row: object): AdminDomainHealthCheck {
  const source = row as UnknownRow;
  const hasDiagnostic = Boolean(
    firstOf(
      source,
      'error_summary',
      'errorSummary',
      'last_error',
      'lastError',
      'observed_records_json',
      'observedRecordsJson'
    )
  );
  const httpsReachable = toBool(firstOf(source, 'https_reachable', 'httpsReachable', 'https_available', 'httpsAvailable'));
  const httpStatus = toNumber(firstOf(source, 'http_status', 'httpStatus', 'http_status_code', 'httpStatusCode'));
  const wwwMatched = toBool(firstOf(source, 'www_matched', 'wwwMatched', 'www_redirect_healthy', 'wwwRedirectHealthy'));
  return {
    id: toNumber(firstOf(source, 'id')),
    domainId: toNumber(firstOf(source, 'domain_id', 'domainId')),
    checkSource: toText(firstOf(source, 'check_source', 'checkSource')),
    txtMatched: toBool(firstOf(source, 'txt_matched', 'txtMatched')),
    cnameMatched: toBool(firstOf(source, 'cname_matched', 'cnameMatched')),
    aRecordMatched: toBool(firstOf(source, 'a_record_matched', 'aRecordMatched')),
    wwwMatched,
    httpsReachable,
    httpStatus,
    dnsHealthy: toBool(firstOf(source, 'dns_healthy', 'dnsHealthy', 'txt_matched', 'txtMatched')),
    sslHealthy: toBool(firstOf(source, 'ssl_healthy', 'sslHealthy')),
    httpsAvailable: httpsReachable,
    httpStatusCode: httpStatus,
    wwwRedirectHealthy: wwwMatched,
    responseTimeMs: toNumber(firstOf(source, 'response_time_ms', 'responseTimeMs')),
    sslIssuer: toText(firstOf(source, 'ssl_issuer', 'sslIssuer')),
    sslValidTo: toText(firstOf(source, 'ssl_valid_to', 'sslValidTo')),
    checkedAt: toText(firstOf(source, 'checked_at', 'checkedAt')),
    errorSummary: hasDiagnostic ? ADMIN_DIAGNOSTIC_REDACTED : '',
  };
}

export const ADMIN_DOMAIN_OWNERSHIP_GUARDRAIL =
  'Super Admin Governance Rule: Super Admin can monitor, approve, send reminders/DNS instructions, assign support staff, or suspend/disconnect with full audit trail, and can NEVER take ownership of a customer’s domain.';

type UnknownRow = Record<string, unknown>;

const toText = (value: unknown, fallback = ''): string => {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  return text || fallback;
};

const toNumber = (value: unknown, fallback = 0): number => {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const toBool = (value: unknown): boolean =>
  value === true || value === 1 || value === '1' || value === 'true';

const firstOf = (row: UnknownRow, ...keys: string[]): unknown => {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== '') return row[key];
  }
  return undefined;
};

/** Mirrors deriveDomainFields() in the owner domain route; no DNS side effects. */
const dnsStatusFor = (dnsVerificationStatus: string, lifecycleStatus: string): string => {
  if (dnsVerificationStatus === 'verified') return 'verified';
  if (dnsVerificationStatus === 'failed' || lifecycleStatus === 'dns_error') return 'dns_error';
  return 'pending';
};

const sslStatusFor = (sslStatus: string): string => {
  if (sslStatus === 'failed') return 'error';
  if (sslStatus === 'active' || sslStatus === 'provisioning') return sslStatus;
  return 'pending';
};

export interface NormalizeAdminDomainContext {
  tenantName?: unknown;
  tenantSlug?: unknown;
  ownerName?: unknown;
  ownerEmail?: unknown;
  latestHealthCheck?: UnknownRow | null;
  recentErrors?: AdminDomainRecentError[];
}

/**
 * Convert a raw D1 tenant_domains row (optionally joined with publication/user
 * data) into the AdminDomainRow shape. Every optional value gets a safe
 * fallback so a missing column cannot throw inside React rendering.
 */
export function normalizeAdminDomainRow(
  row: UnknownRow,
  context: NormalizeAdminDomainContext = {}
): AdminDomainRow {
  const domainName = toText(firstOf(row, 'domain_name', 'domainName'), 'Unnamed domain');
  const { extension, domainType } = domainKind(domainName);
  const lifecycleStatus = toText(firstOf(row, 'status', 'connectionStatus'));
  const connectionStatus = connectionStatusFor(lifecycleStatus);
  const dnsVerificationStatus = toText(firstOf(row, 'dns_verification_status', 'dnsStatus'));
  const sslStatus = sslStatusFor(toText(firstOf(row, 'ssl_status', 'sslStatus')));
  const hasLastError = Boolean(firstOf(row, 'last_error', 'dnsErrorDetail', 'lastError'));
  const rawRecentErrors = context.recentErrors ?? firstOf(row, 'recentErrors');
  const recentErrors: AdminDomainRecentError[] = Array.isArray(rawRecentErrors)
    ? (rawRecentErrors as AdminDomainRecentError[]).map((error) => ({
        id: toNumber(error?.id),
        title: toText(error?.title, 'domain_error'),
        details: error?.details ? ADMIN_DIAGNOSTIC_REDACTED : '',
        createdAt: toText(error?.createdAt),
      }))
    : [];
  const expiryDate = toText(firstOf(row, 'expiry_date', 'expiryDate'));
  const renewalDate = toText(firstOf(row, 'renewal_date', 'renewalDate'));
  const renewalStatus =
    lifecycleStatus === 'expired'
      ? 'expired'
      : lifecycleStatus === 'expiring_soon'
        ? 'expiring_soon'
        : 'active';
  const renewalPaymentStatus =
    lifecycleStatus === 'expired'
      ? 'overdue'
      : lifecycleStatus === 'expiring_soon'
        ? 'pending_customer_consent'
        : 'not_due';

  return {
    id: toNumber(firstOf(row, 'id'), 0),
    // D1 tenant_domains has no tenant_id column; 0 is the documented sentinel.
    tenantId: toNumber(firstOf(row, 'tenant_id', 'tenantId'), 0),
    tenantName: toText(context.tenantName ?? firstOf(row, 'tenant_name', 'tenantName'), 'Unlinked business'),
    tenantSlug: toText(context.tenantSlug ?? firstOf(row, 'tenant_slug', 'tenantSlug')),
    ownerName: toText(context.ownerName ?? firstOf(row, 'owner_name', 'ownerName'), 'Business Owner'),
    ownerEmail: toText(context.ownerEmail ?? firstOf(row, 'owner_email', 'ownerEmail')),
    domainName,
    extension,
    domainType,
    isPrimary: toBool(firstOf(row, 'is_primary', 'isPrimary')),
    wwwPreference: toText(firstOf(row, 'www_mode', 'wwwPreference'), 'redirect_to_root'),
    wwwStatus:
      domainType === 'subdomain'
        ? 'not_applicable'
        : toText(firstOf(row, 'www_status', 'wwwStatus'), 'pending'),
    registrarName: toText(
      firstOf(row, 'registrar_name', 'registrarName'),
      'External Registrar (Customer Owned)'
    ),
    connectionStatus,
    workflowStep: workflowStepFor(connectionStatus),
    approvalStatus: lifecycleStatus === 'rejected' ? 'rejected' : 'auto',
    dnsStatus: dnsStatusFor(dnsVerificationStatus, lifecycleStatus),
    sslStatus,
    expiryDate,
    renewalDate,
    renewalStatus,
    renewalPaymentStatus,
    assignedSupportStaff: toText(firstOf(row, 'assigned_support_staff', 'assignedSupportStaff')),
    lastHealthStatus: healthStatusFromCheck(context.latestHealthCheck ?? null),
    // Raw last_error can contain the verification token; admin clients only
    // need to know that a diagnostic exists.
    dnsErrorDetail: hasLastError ? ADMIN_DIAGNOSTIC_REDACTED : '',
    suspendedReason: lifecycleStatus === 'suspended' && hasLastError ? ADMIN_DIAGNOSTIC_REDACTED : '',
    recentErrors,
  };
}

/** Normalize the D1 domain_pricing_config row into PricingConfigRow. */
export function normalizePricingConfigRow(row: UnknownRow): PricingConfigRow {
  return {
    id: toNumber(firstOf(row, 'id'), 0),
    extension: toText(firstOf(row, 'extension')),
    registrationFeeInr: toNumber(firstOf(row, 'registration_inr', 'registrationFeeInr', 'registrationInr')),
    renewalFeeInr: toNumber(firstOf(row, 'renewal_inr', 'renewalFeeInr', 'renewalInr')),
    // D1 has no dedicated columns for these fee components; zero is the explicit default.
    transferFeeInr: toNumber(firstOf(row, 'transfer_fee_inr', 'transferFeeInr')),
    managementServiceFeeInr: toNumber(
      firstOf(row, 'service_fee_inr', 'managementServiceFeeInr', 'serviceFeeInr')
    ),
    hostingFeeInr: toNumber(firstOf(row, 'hosting_fee_inr', 'hostingFeeInr')),
    sslFeeInr: toNumber(firstOf(row, 'ssl_fee_inr', 'sslFeeInr')),
    websiteDevFeeInr: toNumber(firstOf(row, 'website_dev_fee_inr', 'websiteDevFeeInr')),
    gstPct: toNumber(firstOf(row, 'gst_percent', 'gstPct', 'gstPercent'), 18),
    isPromotional: toBool(firstOf(row, 'is_promotional', 'isPromotional')),
    promoNote: toText(firstOf(row, 'notes', 'promoNote')),
  };
}

export function buildAdminDomainsSummary(domains: AdminDomainRow[]): AdminDomainsSummary {
  return {
    total: domains.length,
    live: domains.filter((d) => d.connectionStatus === 'live').length,
    pendingDns: domains.filter((d) => d.dnsStatus !== 'verified').length,
    sslActive: domains.filter((d) => d.sslStatus === 'active').length,
    expiringSoon: domains.filter((d) =>
      ['expiring_soon', 'renewal_due', 'expired'].includes(d.renewalStatus)
    ).length,
    suspended: domains.filter((d) => d.connectionStatus === 'suspended').length,
  };
}
