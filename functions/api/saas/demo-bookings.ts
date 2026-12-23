// ============================================================================
// POST /api/saas/demo-bookings — Free Live Demo Lead Capture
// Public endpoint (no auth required). Captures demo booking leads with input
// validation, consent tracking, duplicate detection, and audit logging.
// GET /api/saas/demo-bookings — Admin-only list of demo bookings with status filter.
// ============================================================================

import { requireUser } from '../_auth';
import {
  PagesContext,
  checkRateLimit,
  getClientIp,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { isMissingTableError } from '../_tenantAccess';

const PRODUCT_INTERESTS = [
  'vcard',
  'qr-loyalty',
  'restaurant-menu',
  'ai-reviews',
  'website-builder',
];

const DEMO_BOOKING_STATUSES = ['new', 'contacted', 'scheduled', 'completed', 'not_interested'] as const;
type DemoBookingStatus = (typeof DEMO_BOOKING_STATUSES)[number];
const DEMO_BOOKING_ADMIN_NOTES_MAX = 1000;
const DEMO_BOOKING_MEETING_LINK_MAX = 500;

// Consent evidence (schema-compatible): consent is mandatory and server-validated.
// The schema stores only consent_given (0/1) and no consent timestamp/version
// columns, so the server records authoritative UTC timestamp + stable policy
// identifier in audit metadata (no schema change / no D1 migration).
const DEMO_BOOKING_CONSENT_POLICY_VERSION = 'demo-booking-consent-v1';
const DEMO_BOOKING_CONSENT_POLICY_SUMMARY = 'User consented to privacy terms and to be contacted about demo request.';

// Demo booking timezone policy:
// - Preferred date is interpreted as a calendar date in Asia/Kolkata (IST,
//   UTC+05:30), the business's operating timezone. The server compares against
//   "today" in IST, not the server/UTC calendar day, to avoid rejecting a
//   same-day booking near midnight IST or accepting a past IST date.
// - Preferred time is stored as the customer-selected local wall-clock time
//   (HH:mm, 24-hour). It is NOT converted to UTC and no timezone suffix is
//   added. Slot availability/timezone-aware scheduling is a documented
//   limitation until a slot model exists.
const DEMO_BOOKING_TIMEZONE = 'Asia/Kolkata';
const DEMO_BOOKING_UTC_OFFSET_MINUTES = 330; // IST = UTC+05:30, fixed (no DST)

// Idempotency (application-level, no schema change):
// - Client may send an optional idempotencyKey per submission attempt.
// - Server derives a deterministic booking id (PRIMARY KEY) from that key.
//   This gives atomic duplicate protection for the same key via the existing
//   PK constraint, including concurrent repeats/races.
// - Same key => same deterministic id => at most one stored booking. Repeats
//   return a safe generic response without creating another row.
// - Limitations: no DB column/migration means key is not stored separately;
//   protection applies only when the same key is reused. Different keys (or no
//   key) can still create duplicates; email/24h check remains a separate,
//   non-atomic guard. Retention is effectively the row lifetime (PK exists).
const DEMO_BOOKING_IDEMPOTENCY_KEY_MIN = 16;
const DEMO_BOOKING_IDEMPOTENCY_KEY_MAX = 128;
const DEMO_BOOKING_IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]+$/;

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function getTodayInDemoTimezone(now: Date = new Date()): string {
  // Derive the calendar date in IST without relying on server-local timezone.
  const istMs = now.getTime() + DEMO_BOOKING_UTC_OFFSET_MINUTES * 60_000;
  const ist = new Date(istMs);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidCalendarDate(value: string): boolean {
  // Strict YYYY-MM-DD with real calendar validation (rejects 2026-02-30, month 13, etc.).
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function validatePreferredDate(value: string, now: Date = new Date()): string | null {
  if (!value) return 'Please select a preferred date.';
  if (!isValidCalendarDate(value)) return 'Please enter a valid preferred date (YYYY-MM-DD).';
  const todayIst = getTodayInDemoTimezone(now);
  if (value < todayIst) return 'Preferred date cannot be in the past.';
  return null;
}

function isValidTime(value: string): boolean {
  // Strict 24-hour HH:mm (00:00-23:59). Rejects 24:00, 25:90, 9:30, 9pm, seconds.
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return Boolean(match);
}

function validatePreferredTime(value: string): string | null {
  if (!value) return 'Please select a preferred time.';
  if (!isValidTime(value)) return 'Please enter a valid preferred time (HH:mm, 24-hour).';
  return null;
}

function validateIdempotencyKey(value: unknown): { key: string | null; error: string | null } {
  if (value === undefined || value === null || value === '') {
    return { key: null, error: null };
  }
  if (typeof value !== 'string') {
    return { key: null, error: 'Idempotency key must be a string.' };
  }
  const trimmed = value.trim();
  if (trimmed.length < DEMO_BOOKING_IDEMPOTENCY_KEY_MIN || trimmed.length > DEMO_BOOKING_IDEMPOTENCY_KEY_MAX) {
    return {
      key: null,
      error: `Idempotency key must be ${DEMO_BOOKING_IDEMPOTENCY_KEY_MIN}-${DEMO_BOOKING_IDEMPOTENCY_KEY_MAX} characters.`,
    };
  }
  if (!DEMO_BOOKING_IDEMPOTENCY_KEY_PATTERN.test(trimmed)) {
    return { key: null, error: 'Idempotency key contains invalid characters.' };
  }
  return { key: trimmed, error: null };
}

function isValidDemoBookingStatus(value: unknown): value is DemoBookingStatus {
  return typeof value === 'string' && (DEMO_BOOKING_STATUSES as readonly string[]).includes(value);
}

function validateMeetingLink(value: unknown): { value: string | null; error: string | null } {
  if (value === undefined || value === null || value === '') return { value: '', error: null };
  if (typeof value !== 'string') return { value: null, error: 'Meeting link must be a string.' };
  const trimmed = value.trim();
  if (!trimmed) return { value: '', error: null };
  if (trimmed.length > DEMO_BOOKING_MEETING_LINK_MAX) {
    return { value: null, error: `Meeting link must be ${DEMO_BOOKING_MEETING_LINK_MAX} characters or fewer.` };
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { value: null, error: 'Meeting link must be a valid HTTPS URL.' };
  }
  if (url.protocol !== 'https:') {
    return { value: null, error: 'Meeting link must use HTTPS.' };
  }
  if (url.username || url.password) {
    return { value: null, error: 'Meeting link must not contain credentials.' };
  }
  return { value: trimmed, error: null };
}

function validateAdminNotes(value: unknown): { value: string | null; error: string | null } {
  if (value === undefined || value === null) return { value: '', error: null };
  if (typeof value !== 'string') return { value: null, error: 'Admin notes must be a string.' };
  const cleaned = sanitizeText(value, DEMO_BOOKING_ADMIN_NOTES_MAX);
  return { value: cleaned, error: null };
}

function mapDemoBookingRow(row: Record<string, any>) {
  let productInterests: string[] = [];
  try {
    const parsed = row.product_interests_json ? JSON.parse(row.product_interests_json) : [];
    productInterests = Array.isArray(parsed) ? parsed.filter((p) => typeof p === 'string') : [];
  } catch {
    productInterests = [];
  }
  return {
    id: row.id,
    fullName: row.full_name,
    phoneNumber: row.phone_number,
    emailAddress: row.email_address,
    currentProfession: row.current_profession,
    startingBudget: row.starting_budget,
    productInterests,
    preferredDate: row.preferred_date,
    preferredTime: row.preferred_time,
    consentGiven: Boolean(row.consent_given),
    status: row.status,
    adminNotes: row.admin_notes || '',
    googleMeetLink: row.google_meet_link || '',
    notificationSent: Boolean(row.notification_sent),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function deterministicBookingIdFromIdempotencyKey(key: string): Promise<string> {
  // Deterministic, non-secret mapping: same key => same booking primary key.
  // Uses SHA-256 so the raw key is not stored in the id field in plain form.
  const bytes = new TextEncoder().encode(`demo-booking:${key}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
  return `demo_${hex}`;
}

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(msg);
}

export const __demoBookingValidation = {
  DEMO_BOOKING_TIMEZONE,
  DEMO_BOOKING_UTC_OFFSET_MINUTES,
  DEMO_BOOKING_IDEMPOTENCY_KEY_MIN,
  DEMO_BOOKING_IDEMPOTENCY_KEY_MAX,
  getTodayInDemoTimezone,
  isValidCalendarDate,
  validatePreferredDate,
  isValidTime,
  validatePreferredTime,
  validateIdempotencyKey,
  deterministicBookingIdFromIdempotencyKey,
  isUniqueConstraintError,
};

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

function getDemoBookingIdFromRequest(request: Request): string | null {
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  // /api/saas/demo-bookings/:id
  const idx = parts.findIndex((p) => p === 'demo-bookings');
  if (idx === -1) return null;
  const id = parts[idx + 1];
  if (!id) return null;
  // allow only safe id chars (existing ids are demo_<hex>; be conservative)
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) return null;
  return id;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  // Rate limit by IP to prevent spam.
  const clientIp = getClientIp(request);
  const rl = await checkRateLimit(
    env,
    `demo_booking:${clientIp || 'unknown'}`,
    5,
    3600
  );
  if (!rl.allowed) {
    return rateLimitResponse(rl, 'Too many demo booking requests. Please try again later.');
  }

  let body: {
    fullName?: string;
    phoneNumber?: string;
    emailAddress?: string;
    currentProfession?: string;
    startingBudget?: string;
    productInterests?: string[];
    preferredDate?: string;
    preferredTime?: string;
    consentGiven?: boolean;
    idempotencyKey?: string;
  };
  try {
    const parsed = await parseJsonBody<{
      fullName?: string;
      phoneNumber?: string;
      emailAddress?: string;
      currentProfession?: string;
      startingBudget?: string;
      productInterests?: string[];
      preferredDate?: string;
      preferredTime?: string;
      consentGiven?: boolean;
      idempotencyKey?: string;
    }>(request);
    if (!parsed) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }

  // Validate required fields.
  const fullName = sanitizeText(body.fullName || '', 120).trim();
  const phoneNumber = sanitizeText(body.phoneNumber || '', 30).trim();
  const emailAddress = sanitizeText(body.emailAddress || '', 200).trim().toLowerCase();
  const currentProfession = sanitizeText(body.currentProfession || '', 120).trim();
  const startingBudget = sanitizeText(body.startingBudget || '', 80).trim();
  const productInterests = Array.isArray(body.productInterests)
    ? body.productInterests.filter((p) => PRODUCT_INTERESTS.includes(p))
    : [];
  const preferredDateRaw: unknown = body.preferredDate;
  const preferredTimeRaw: unknown = body.preferredTime;
  if (preferredDateRaw !== undefined && preferredDateRaw !== null && typeof preferredDateRaw !== 'string') {
    return jsonResponse({ error: 'Preferred date must be a YYYY-MM-DD string.' }, 400);
  }
  if (preferredTimeRaw !== undefined && preferredTimeRaw !== null && typeof preferredTimeRaw !== 'string') {
    return jsonResponse({ error: 'Preferred time must be a HH:mm string.' }, 400);
  }
  const preferredDate = sanitizeText(preferredDateRaw, 40).trim();
  const preferredTime = sanitizeText(preferredTimeRaw, 40).trim();
  const consentGiven = Boolean(body.consentGiven);
  const { key: idempotencyKey, error: idempotencyKeyError } = validateIdempotencyKey(body.idempotencyKey);
  if (idempotencyKeyError) {
    return jsonResponse({ error: idempotencyKeyError, code: 'INVALID_IDEMPOTENCY_KEY' }, 400);
  }

  if (!fullName || fullName.length < 2) {
    return jsonResponse({ error: 'Please enter your full name (2+ characters).' }, 400);
  }
  if (!isValidPhone(phoneNumber)) {
    return jsonResponse({ error: 'Please enter a valid phone number.' }, 400);
  }
  if (!isValidEmail(emailAddress)) {
    return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
  }
  if (!productInterests.length) {
    return jsonResponse({ error: 'Please select at least one product of interest.' }, 400);
  }
  const preferredDateError = validatePreferredDate(preferredDate);
  if (preferredDateError) {
    return jsonResponse({ error: preferredDateError, code: 'INVALID_PREFERRED_DATE' }, 400);
  }
  const preferredTimeError = validatePreferredTime(preferredTime);
  if (preferredTimeError) {
    return jsonResponse({ error: preferredTimeError, code: 'INVALID_PREFERRED_TIME' }, 400);
  }
  if (!consentGiven) {
    return jsonResponse({ error: 'You must consent to our privacy terms to book a demo.' }, 400);
  }

  // Consent evidence (authoritative server-side). No client-supplied timestamp is trusted.
  // Schema has no consent timestamp/version columns, so evidence is recorded in audit metadata.
  const consentCapturedAtUtc = new Date().toISOString();
  const consentEvidence = {
    consentGiven: true,
    consentPolicyVersion: DEMO_BOOKING_CONSENT_POLICY_VERSION,
    consentPolicySummary: DEMO_BOOKING_CONSENT_POLICY_SUMMARY,
    consentCapturedAtUtc,
    consentCaptureSource: 'public_demo_booking_form',
  };

  // Duplicate protection (application-level):
  // - If an idempotency key is provided, the booking id is deterministic and the
  //   PRIMARY KEY gives atomic "first insert wins" behavior for same-key repeats
  //   (including concurrent requests). Repeats return a safe generic response and
  //   do NOT create another row.
  // - Without a key (legacy clients), fall back to the existing email-within-24h
  //   check. This is NOT atomic and has a race window (see audit report).
  // - Email/phone are not treated as unique customer identity.
  const bookingId = idempotencyKey
    ? await deterministicBookingIdFromIdempotencyKey(idempotencyKey)
    : `demo_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  if (idempotencyKey) {
    try {
      const existingByKey = await env.DB.prepare(
        `SELECT id FROM saas_demo_bookings WHERE id = ? LIMIT 1`
      )
        .bind(bookingId)
        .first<{ id: string }>();
      if (existingByKey) {
        return jsonResponse(
          {
            status: 'received',
            duplicate: true,
            message: 'Demo booking request already received. We will contact you shortly.',
          },
          200
        );
      }
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse(
          { error: 'Demo booking storage is not available on this deployment.', code: 'MIGRATION_REQUIRED' },
          503
        );
      }
      return jsonResponse({ error: 'Unable to verify demo booking request.' }, 500);
    }
  } else {
    // Legacy duplicate lead detection: same email within last 24 hours.
    try {
      const existing = await env.DB.prepare(
        `SELECT id FROM saas_demo_bookings
         WHERE email_address = ? AND created_at > datetime('now', '-1 day')
         LIMIT 1`
      )
        .bind(emailAddress)
        .first<{ id: string }>();
      if (existing) {
        return jsonResponse(
          {
            error: 'A demo booking already exists for this email within the last 24 hours. Please wait or contact support.',
            code: 'DUPLICATE_LEAD',
          },
          409
        );
      }
    } catch (err) {
      if (isMissingTableError(err)) {
        return jsonResponse(
          { error: 'Demo booking storage is not available on this deployment.', code: 'MIGRATION_REQUIRED' },
          503
        );
      }
      return jsonResponse({ error: 'Unable to check for duplicate bookings.' }, 500);
    }
  }

  try {
    await env.DB.prepare(
      `INSERT INTO saas_demo_bookings (
        id, full_name, phone_number, email_address, current_profession,
        starting_budget, product_interests_json, preferred_date, preferred_time,
        consent_given, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'new', datetime('now'), datetime('now'))`
    )
      .bind(
        bookingId,
        fullName,
        phoneNumber,
        emailAddress,
        currentProfession,
        startingBudget,
        JSON.stringify(productInterests),
        preferredDate,
        preferredTime
      )
      .run();
  } catch (err) {
    // Same-key concurrent race: another request won the PK insert. Treat as a
    // safe duplicate replay (no second row created). Do NOT claim a new save.
    if (idempotencyKey && isUniqueConstraintError(err)) {
      return jsonResponse(
        {
          status: 'received',
          duplicate: true,
          message: 'Demo booking request already received. We will contact you shortly.',
        },
        200
      );
    }
    if (isMissingTableError(err)) {
      return jsonResponse(
        { error: 'Demo booking storage is not available on this deployment.', code: 'MIGRATION_REQUIRED' },
        503
      );
    }
    return jsonResponse({ error: 'Unable to save demo booking.' }, 500);
  }

  // Audit log (best-effort; only for a newly inserted booking).
  // Privacy: do NOT log customer name/email/phone or full payload.
  try {
    await writeAuditLog(env, {
      actorId: 'public',
      actorRole: 'public',
      action: 'saas_demo_booking_created',
      targetType: 'saas_demo_booking',
      targetId: bookingId,
      details: {
        productInterests,
        preferredDate,
        preferredTime,
        idempotencyKeyProvided: Boolean(idempotencyKey),
        ...consentEvidence,
      },
    });
  } catch {
    // Audit write is non-fatal; booking is already recorded.
  }

  return jsonResponse(
    {
      bookingId,
      status: 'new',
      message: 'Demo booking recorded successfully. We will contact you shortly.',
      productInterests,
      preferredDate,
      preferredTime,
    },
    201
  );
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  // Only platform_owner and super_admin can list demo bookings.
  if (!['platform_owner', 'super_admin'].includes(auth.user.platformRole)) {
    return jsonResponse({ error: 'Insufficient permissions to view demo bookings.' }, 403);
  }

  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get('status') || '';
  const search = url.searchParams.get('search') || '';
  const limit = Math.min(Number(url.searchParams.get('limit') || '50'), 200);
  const offset = Math.max(Number(url.searchParams.get('offset') || '0'), 0);

  try {
    let query = `
      SELECT id, full_name, phone_number, email_address, current_profession,
             starting_budget, product_interests_json, preferred_date, preferred_time,
             consent_given, status, admin_notes, google_meet_link,
             notification_sent, created_at, updated_at
      FROM saas_demo_bookings
    `;
    const params: unknown[] = [];
    const conditions: string[] = [];

    if (statusFilter && statusFilter !== 'all') {
      if (!isValidDemoBookingStatus(statusFilter)) {
        return jsonResponse({ error: 'Invalid status filter.' }, 400);
      }
      conditions.push('status = ?');
      params.push(statusFilter);
    }
    if (search) {
      conditions.push('(full_name LIKE ? OR email_address LIKE ? OR phone_number LIKE ?)');
      params.push(`%${sanitizeText(search, 80)}%`, `%${sanitizeText(search, 80)}%`, `%${sanitizeText(search, 80)}%`);
    }
    if (conditions.length) {
      query += ' WHERE ' + conditions.join(' AND ');
    }
    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const res = await env.DB.prepare(query).bind(...params).all<Record<string, any>>();
    const rows = res.results || [];
    const bookings = rows.map((row: Record<string, any>) => mapDemoBookingRow(row));
    return jsonResponse({ bookings, count: bookings.length }, 200);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ bookings: [], count: 0 }, 200);
    }
    return jsonResponse({ error: 'Unable to load demo bookings.' }, 500);
  }
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  // Only platform_owner and super_admin can manage demo bookings.
  if (!['platform_owner', 'super_admin'].includes(auth.user.platformRole)) {
    return jsonResponse({ error: 'Insufficient permissions to manage demo bookings.' }, 403);
  }
  if (!env.DB) {
    return jsonResponse({ error: 'Database binding is not configured.' }, 503);
  }

  const bookingId = getDemoBookingIdFromRequest(request);
  if (!bookingId) {
    return jsonResponse({ error: 'Demo booking id is required.' }, 400);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await parseJsonBody<Record<string, unknown>>(request);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }
    body = parsed;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
  }

  const allowed = new Set(['status', 'adminNotes', 'googleMeetLink']);
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) {
      return jsonResponse({ error: `Unsupported field: ${key}` }, 400);
    }
  }

  const updates: string[] = [];
  const binds: unknown[] = [];
  const details: Record<string, unknown> = {};

  if ('status' in body) {
    if (!isValidDemoBookingStatus(body.status)) {
      return jsonResponse({ error: 'Invalid booking status.', code: 'INVALID_STATUS' }, 400);
    }
    updates.push('status = ?');
    binds.push(body.status);
    details.status = body.status;
  }

  if ('adminNotes' in body) {
    const { value, error } = validateAdminNotes(body.adminNotes);
    if (error) return jsonResponse({ error, code: 'INVALID_ADMIN_NOTES' }, 400);
    updates.push('admin_notes = ?');
    binds.push(value);
    details.adminNotesUpdated = true;
  }

  if ('googleMeetLink' in body) {
    const { value, error } = validateMeetingLink(body.googleMeetLink);
    if (error) return jsonResponse({ error, code: 'INVALID_MEETING_LINK' }, 400);
    updates.push('google_meet_link = ?');
    binds.push(value);
    details.googleMeetLinkUpdated = Boolean(value);
  }

  if (updates.length === 0) {
    return jsonResponse({ error: 'No valid fields to update.' }, 400);
  }

  try {
    const existing = await env.DB.prepare(
      `SELECT id, status, admin_notes, google_meet_link FROM saas_demo_bookings WHERE id = ? LIMIT 1`
    ).bind(bookingId).first<Record<string, any>>();
    if (!existing) {
      return jsonResponse({ error: 'Demo booking not found.' }, 404);
    }

    updates.push("updated_at = datetime('now')");
    const res = await env.DB.prepare(
      `UPDATE saas_demo_bookings SET ${updates.join(', ')} WHERE id = ?`
    ).bind(...binds, bookingId).run();
    if ((res?.meta?.changes || 0) === 0) {
      return jsonResponse({ error: 'Demo booking not found.' }, 404);
    }

    const updated = await env.DB.prepare(
      `SELECT id, status, admin_notes, google_meet_link, updated_at FROM saas_demo_bookings WHERE id = ? LIMIT 1`
    ).bind(bookingId).first<Record<string, any>>();

    try {
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole || 'platform_owner',
        action: 'saas_demo_booking_updated',
        targetType: 'saas_demo_booking',
        targetId: bookingId,
        details: {
          before: { status: existing.status, hasNotes: Boolean(existing.admin_notes), hasMeetLink: Boolean(existing.google_meet_link) },
          after: details,
        },
      });
    } catch {
      // Audit write is non-fatal; update already recorded.
    }

    return jsonResponse({
      booking: {
        id: updated?.id || bookingId,
        status: updated?.status,
        adminNotes: updated?.admin_notes || '',
        googleMeetLink: updated?.google_meet_link || '',
        updatedAt: updated?.updated_at || null,
      },
      message: 'Demo booking updated.',
    });
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse(
        { error: 'Demo bookings storage is not available on this deployment.', code: 'MIGRATION_REQUIRED' },
        503
      );
    }
    return jsonResponse({ error: 'Unable to update demo booking.' }, 500);
  }
}
