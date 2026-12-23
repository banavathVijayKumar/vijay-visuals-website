import { requireOwner } from '../_auth';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import { isAuthorizedWebsitePackageCode } from '../_planTiers';

type OfflineMethod = 'cash' | 'upi' | 'google_pay' | 'phonepe' | 'bank_transfer' | 'other';
type OfflineStatus = 'recorded' | 'verified' | 'rejected';
type PaymentKind = 'full' | 'partial';

interface OfflinePaymentRow {
  id: number;
  website_id: string;
  owner_id: string;
  customer_email: string;
  plan_code: string;
  plan_name: string;
  expected_amount_inr: number;
  amount_inr: number;
  currency: string;
  method: OfflineMethod;
  payment_date: string;
  reference_number: string;
  receipt_note: string;
  notes: string;
  payment_kind: PaymentKind;
  status: OfflineStatus;
  recorded_by_owner_id: string;
  recorded_by_owner_email: string;
  verified_by_owner_id: string | null;
  verified_by_owner_email: string | null;
  verified_at: string | null;
  rejected_by_owner_id: string | null;
  rejected_by_owner_email: string | null;
  rejected_at: string | null;
  entitlement_id: number | null;
  entitlement_activated_at: string | null;
  created_at: string;
  updated_at: string;
  public_slug?: string | null;
  business_name?: string | null;
}

const METHODS = new Set<OfflineMethod>(['cash', 'upi', 'google_pay', 'phonepe', 'bank_transfer', 'other']);
const KINDS = new Set<PaymentKind>(['full', 'partial']);

function asMoney(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n);
}

function validDate(v: unknown): string | null {
  const s = sanitizeText(String(v ?? ''), 40);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  if (!Number.isFinite(d.getTime())) return null;
  return s;
}

function normalizeMethod(v: unknown): OfflineMethod | null {
  const s = sanitizeText(String(v ?? ''), 30).toLowerCase().replace(/\s+/g, '_') as OfflineMethod;
  return METHODS.has(s) ? s : null;
}

function mapRow(row: OfflinePaymentRow) {
  return {
    id: Number(row.id),
    websiteId: String(row.website_id),
    ownerId: String(row.owner_id),
    customerEmail: String(row.customer_email || ''),
    planCode: String(row.plan_code || ''),
    planName: String(row.plan_name || ''),
    expectedAmountInr: Number(row.expected_amount_inr || 0),
    amountInr: Number(row.amount_inr || 0),
    currency: String(row.currency || 'INR'),
    method: String(row.method),
    paymentDate: String(row.payment_date),
    referenceNumber: String(row.reference_number || ''),
    receiptNote: String(row.receipt_note || ''),
    notes: String(row.notes || ''),
    paymentKind: String(row.payment_kind),
    status: String(row.status),
    recordedByOwnerId: String(row.recorded_by_owner_id),
    recordedByOwnerEmail: String(row.recorded_by_owner_email || ''),
    verifiedByOwnerId: row.verified_by_owner_id ? String(row.verified_by_owner_id) : null,
    verifiedByOwnerEmail: row.verified_by_owner_email ? String(row.verified_by_owner_email) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    rejectedByOwnerId: row.rejected_by_owner_id ? String(row.rejected_by_owner_id) : null,
    rejectedByOwnerEmail: row.rejected_by_owner_email ? String(row.rejected_by_owner_email) : null,
    rejectedAt: row.rejected_at ? String(row.rejected_at) : null,
    entitlementId: row.entitlement_id ? Number(row.entitlement_id) : null,
    entitlementActivatedAt: row.entitlement_activated_at ? String(row.entitlement_activated_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    publicSlug: row.public_slug ? String(row.public_slug) : null,
    businessName: row.business_name ? String(row.business_name) : null,
  };
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const status = sanitizeText(url.searchParams.get('status') || '', 20).toLowerCase();
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);
  const ownerId = sanitizeText(url.searchParams.get('ownerId') || '', 120);
  const q = sanitizeText(url.searchParams.get('q') || '', 120).toLowerCase();

  const where: string[] = [];
  const binds: unknown[] = [];
  if (status && ['recorded', 'verified', 'rejected'].includes(status)) { where.push('op.status = ?'); binds.push(status); }
  if (websiteId) { where.push('op.website_id = ?'); binds.push(websiteId); }
  if (ownerId) { where.push('op.owner_id = ?'); binds.push(ownerId); }
  if (q) {
    where.push('(LOWER(op.customer_email) LIKE ? OR LOWER(op.reference_number) LIKE ? OR LOWER(op.website_id) LIKE ? OR LOWER(p.public_slug) LIKE ? OR LOWER(p.business_name) LIKE ?)');
    const like = `%${q}%`;
    binds.push(like, like, like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  try {
    const rows = await env.DB.prepare(
      `SELECT op.*, p.public_slug, p.business_name
       FROM offline_payment_records op
       LEFT JOIN customer_website_publications p ON p.website_id = op.website_id
       ${whereSql}
       ORDER BY op.created_at DESC
       LIMIT 200`
    ).bind(...binds).all<OfflinePaymentRow>();

    const payments = (rows.results || []).map(mapRow);

    // Build website ledger summary (expected vs verified/pending offline payments + active entitlement)
    let websites: Array<{
      websiteId: string;
      ownerId: string;
      customerEmail: string;
      businessName: string;
      publicSlug: string;
      siteStatus: string;
      expectedAmountInr: number;
      verifiedPaidInr: number;
      recordedPendingInr: number;
      remainingBalanceInr: number;
      entitlementId: number | null;
      packageName: string;
    }> = [];
    try {
      const siteRows = await env.DB.prepare(
        `SELECT p.website_id, p.owner_id, p.public_slug, p.business_name, p.status AS site_status,
                u.email AS owner_email
         FROM customer_website_publications p
         LEFT JOIN vv_users u ON u.id = p.owner_id OR u.auth_subject = p.owner_id
         ORDER BY p.created_at DESC
         LIMIT 200`
      ).all<Record<string, any>>();

      const dealBySite = new Map<string, { sellingPriceInr: number; packageName: string }>();
      try {
        const deals = await env.DB.prepare(
          `SELECT website_id, selling_price_inr, package_name FROM owner_reseller_deals`
        ).all<Record<string, any>>();
        for (const d of deals.results || []) {
          dealBySite.set(String(d.website_id), {
            sellingPriceInr: Number(d.selling_price_inr || 0),
            packageName: String(d.package_name || ''),
          });
        }
      } catch {
        // Optional migration 0061 table
      }

      const entBySite = new Map<string, number>();
      try {
        const ents = await env.DB.prepare(
          `SELECT website_id, MAX(id) AS ent_id FROM tenant_lifetime_entitlements WHERE status = 'active' GROUP BY website_id`
        ).all<Record<string, any>>();
        for (const e of ents.results || []) {
          entBySite.set(String(e.website_id), Number(e.ent_id));
        }
      } catch {
        // Optional table
      }

      const sumsBySite = new Map<string, { verified: number; recorded: number; maxExpected: number }>();
      for (const p of payments) {
        const cur = sumsBySite.get(p.websiteId) || { verified: 0, recorded: 0, maxExpected: 0 };
        if (p.status === 'verified') cur.verified += p.amountInr;
        if (p.status === 'recorded') cur.recorded += p.amountInr;
        if (p.expectedAmountInr > cur.maxExpected) cur.maxExpected = p.expectedAmountInr;
        sumsBySite.set(p.websiteId, cur);
      }

      websites = (siteRows.results || []).map((s: Record<string, any>) => {
        const wid = String(s.website_id);
        const deal = dealBySite.get(wid);
        const sums = sumsBySite.get(wid) || { verified: 0, recorded: 0, maxExpected: 0 };
        const expected = deal?.sellingPriceInr || sums.maxExpected || 0;
        const remaining = expected > 0 ? Math.max(0, expected - sums.verified) : 0;
        return {
          websiteId: wid,
          ownerId: String(s.owner_id || ''),
          customerEmail: String(s.owner_email || ''),
          businessName: String(s.business_name || ''),
          publicSlug: String(s.public_slug || ''),
          siteStatus: String(s.site_status || 'unpublished'),
          expectedAmountInr: expected,
          verifiedPaidInr: sums.verified,
          recordedPendingInr: sums.recorded,
          remainingBalanceInr: remaining,
          entitlementId: entBySite.get(wid) || null,
          packageName: deal?.packageName || '',
        };
      });
    } catch {
      websites = [];
    }

    return jsonResponse({ ok: true, payments, websites });
  } catch (err) {
    console.error('Failed to load offline payments:', err);
    return errorJson('Unable to load offline payment records.', 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<Record<string, unknown>>(request);
  if (!body) return errorJson('Valid request body is required.', 400);

  const websiteId = sanitizeText(String(body.websiteId ?? ''), 120);
  const ownerIdInput = sanitizeText(String(body.ownerId ?? ''), 120);
  const planCode = sanitizeText(String(body.planCode ?? ''), 80).toLowerCase();
  const planName = sanitizeText(String(body.planName ?? ''), 120);
  const amountInr = asMoney(body.amountInr);
  const expectedAmountInr = body.expectedAmountInr === undefined || body.expectedAmountInr === null || body.expectedAmountInr === ''
    ? 0 : asMoney(body.expectedAmountInr);
  const method = normalizeMethod(body.method);
  const paymentDate = validDate(body.paymentDate);
  const referenceNumber = sanitizeText(String(body.referenceNumber ?? ''), 120);
  const receiptNote = sanitizeText(String(body.receiptNote ?? ''), 300);
  const notes = sanitizeText(String(body.notes ?? ''), 1000);
  const paymentKindRaw = sanitizeText(String(body.paymentKind ?? 'full'), 20).toLowerCase() as PaymentKind;
  const paymentKind = KINDS.has(paymentKindRaw) ? paymentKindRaw : null;
  const customerEmailInput = sanitizeText(String(body.customerEmail ?? ''), 254).toLowerCase();

  if (!websiteId) return errorJson('websiteId is required.', 400);
  if (!method) return errorJson('A valid payment method is required (cash, upi, google_pay, phonepe, bank_transfer, other).', 400);
  if (!paymentDate) return errorJson('A valid paymentDate (YYYY-MM-DD) is required.', 400);
  if (!Number.isInteger(amountInr) || amountInr <= 0) return errorJson('amountInr must be a positive whole-rupee amount.', 400);
  if (!Number.isInteger(expectedAmountInr) || expectedAmountInr < 0) return errorJson('expectedAmountInr must be a whole-rupee amount.', 400);
  if (!paymentKind) return errorJson('paymentKind must be "full" or "partial".', 400);
  if (planCode && !isAuthorizedWebsitePackageCode(planCode)) return errorJson('Invalid plan code.', 400);
  try {
    // Server-side exact customer+website ownership resolution.
    const site = await env.DB.prepare(
      `SELECT website_id, owner_id, public_slug, business_name FROM customer_website_publications WHERE website_id = ? LIMIT 1`
    ).bind(websiteId).first<{ website_id: string; owner_id: string; public_slug: string; business_name: string }>();
    if (!site) return errorJson('Website not found.', 404);

    const ownerId = String(site.owner_id);
    if (ownerIdInput && ownerIdInput !== ownerId) {
      return errorJson('Owner/customer does not match the selected website.', 409);
    }

    const priorVerifiedRow = await env.DB.prepare(
      `SELECT COALESCE(SUM(amount_inr), 0) AS total_verified
       FROM offline_payment_records
       WHERE website_id = ? AND owner_id = ? AND status = 'verified'`
    ).bind(websiteId, ownerId).first<{ total_verified: number }>();
    const priorVerifiedInr = Number(priorVerifiedRow?.total_verified || 0);

    if (paymentKind === 'full' && expectedAmountInr > 0 && priorVerifiedInr + amountInr < expectedAmountInr) {
      const remainingNeeded = Math.max(0, expectedAmountInr - priorVerifiedInr);
      return errorJson(
        `A full/final settlement cannot leave an unpaid balance (verified prior ₹${priorVerifiedInr} + ₹${amountInr} < expected ₹${expectedAmountInr}; remaining balance ₹${remainingNeeded}). Use "Partial" for advance payments.`,
        400
      );
    }

    // Resolve customer email from owner identity for audit/display; never trust client as authority.
    let customerEmail = customerEmailInput;
    const user = await env.DB.prepare(
      `SELECT email FROM vv_users WHERE id = ? OR auth_subject = ? LIMIT 1`
    ).bind(ownerId, ownerId).first<{ email: string }>();
    if (user?.email) {
      const actual = String(user.email).trim().toLowerCase();
      if (customerEmail && customerEmail !== actual) {
        return errorJson('Customer email does not match the website owner.', 409);
      }
      customerEmail = actual;
    }

    // Duplicate reference guard (non-empty references must be unique).
    if (referenceNumber) {
      const dup = await env.DB.prepare(
        `SELECT id FROM offline_payment_records WHERE reference_number = ? AND status != 'rejected' LIMIT 1`
      ).bind(referenceNumber).first<{ id: number }>();
      if (dup) return errorJson('A non-rejected offline payment record with this reference already exists.', 409);
    }

    const insert = await env.DB.prepare(
      `INSERT INTO offline_payment_records (
        website_id, owner_id, customer_email, plan_code, plan_name,
        expected_amount_inr, amount_inr, currency, method, payment_date,
        reference_number, receipt_note, notes, payment_kind, status,
        recorded_by_owner_id, recorded_by_owner_email, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, 'recorded', ?, ?, datetime('now'), datetime('now'))`
    ).bind(
      websiteId,
      ownerId,
      customerEmail,
      planCode,
      planName,
      expectedAmountInr,
      amountInr,
      method,
      paymentDate,
      referenceNumber,
      receiptNote,
      notes,
      paymentKind,
      auth.user.id,
      auth.user.email || ''
    ).run();

    const paymentId = Number(insert.meta?.last_row_id || 0);

    await env.DB.prepare(
      `INSERT INTO offline_payment_audit (payment_id, action, previous_status, new_status, performed_by_owner_id, performed_by_owner_email, details_json)
       VALUES (?, 'recorded', NULL, 'recorded', ?, ?, ?)`
    ).bind(
      paymentId,
      auth.user.id,
      auth.user.email || '',
      JSON.stringify({ websiteId, ownerId, planCode, amountInr, expectedAmountInr, method, paymentDate, referenceNumber, paymentKind, source: 'owner_manual_offline' })
    ).run();

    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: 'owner',
      action: 'offline_payment_recorded',
      targetType: 'offline_payment_record',
      targetId: String(paymentId),
      details: { websiteId, ownerId, planCode, amountInr, method, paymentKind, referenceNumber: referenceNumber ? '[present]' : '' },
    });

    return jsonResponse({
      ok: true,
      payment: {
        id: paymentId,
        websiteId,
        ownerId,
        customerEmail,
        planCode,
        planName,
        expectedAmountInr,
        amountInr,
        currency: 'INR',
        method,
        paymentDate,
        referenceNumber,
        receiptNote,
        notes,
        paymentKind,
        status: 'recorded',
        entitlementId: null,
      },
    }, 201);
  } catch (err) {
    console.error('Failed to record offline payment:', err);
    return errorJson('Unable to record offline payment.', 500);
  }
}
