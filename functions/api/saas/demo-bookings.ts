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

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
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
  const preferredDate = sanitizeText(body.preferredDate || '', 40).trim();
  const preferredTime = sanitizeText(body.preferredTime || '', 40).trim();
  const consentGiven = Boolean(body.consentGiven);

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
  if (!preferredDate || !preferredTime) {
    return jsonResponse({ error: 'Please select a preferred date and time.' }, 400);
  }
  if (!consentGiven) {
    return jsonResponse({ error: 'You must consent to our privacy terms to book a demo.' }, 400);
  }

  // Duplicate lead detection: same email within last 24 hours.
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

  const bookingId = `demo_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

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
    if (isMissingTableError(err)) {
      return jsonResponse(
        { error: 'Demo booking storage is not available on this deployment.', code: 'MIGRATION_REQUIRED' },
        503
      );
    }
    return jsonResponse({ error: 'Unable to save demo booking.' }, 500);
  }

  // Audit log.
  try {
    await writeAuditLog(env, {
      actorId: 'public',
      actorRole: 'public',
      action: 'saas_demo_booking_created',
      targetType: 'saas_demo_booking',
      targetId: bookingId,
      details: {
        email: emailAddress,
        phone: phoneNumber,
        productInterests,
        preferredDate,
        preferredTime,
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
      conditions.push('status = ?');
      params.push(statusFilter);
    }
    if (search) {
      conditions.push('(full_name LIKE ? OR email_address LIKE ? OR phone_number LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (conditions.length) {
      query += ' WHERE ' + conditions.join(' AND ');
    }
    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const res = await env.DB.prepare(query).bind(...params).all<Record<string, any>>();
    const rows = res.results || [];

    const bookings = rows.map((row: Record<string, any>) => ({
      id: row.id,
      fullName: row.full_name,
      phoneNumber: row.phone_number,
      emailAddress: row.email_address,
      currentProfession: row.current_profession,
      startingBudget: row.starting_budget,
      productInterests: (() => {
        try {
          return JSON.parse(row.product_interests_json || '[]');
        } catch {
          return [];
        }
      })(),
      preferredDate: row.preferred_date,
      preferredTime: row.preferred_time,
      consentGiven: Boolean(row.consent_given),
      status: row.status,
      adminNotes: row.admin_notes || '',
      googleMeetLink: row.google_meet_link || '',
      notificationSent: Boolean(row.notification_sent),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return jsonResponse({ bookings, count: bookings.length }, 200);
  } catch (err) {
    if (isMissingTableError(err)) {
      return jsonResponse({ bookings: [], count: 0 }, 200);
    }
    return jsonResponse({ error: 'Unable to load demo bookings.' }, 500);
  }
}
