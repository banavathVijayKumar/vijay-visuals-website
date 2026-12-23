// ============================================================================
// GET & PATCH /api/payments/seller/transfers
// Shop Owner Settlement Reports & Seller Payment Transfers Ledger
// Note: Seller-owned online checkout and automated split payouts remain disabled
// until separate merchant/provider approval. Historical records are read-only
// and no synthetic settlement rows are ever fabricated.
// ============================================================================

import { requireAdmin, requireUser, requireWebsiteAccess } from '../../_auth';
import { PagesContext, errorJson, json, parseJsonBody, sanitizeText, writeAuditLog } from '../../_shared';

interface SellerTransferRow {
  id?: number;
  website_id?: string;
  seller_owner_id?: string;
  store_order_id?: number;
  order_number?: string;
  gross_amount_inr?: number;
  platform_fee_inr?: number;
  seller_net_amount_inr?: number;
  currency?: string;
  razorpay_mode?: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string | null;
  razorpay_transfer_id?: string | null;
  status?: string;
  created_at?: string;
  updated_at?: string;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const url = new URL(request.url);
  const websiteId = sanitizeText(url.searchParams.get('websiteId') || '', 120);

  // Seller-owned online checkout and automated split settlement stay disabled
  // until explicit Razorpay Route / seller gateway onboarding is authorized.
  const razorpaySplitActive = false;

  // Super Admin global seller onboarding & transfer report
  if (!websiteId) {
    if (!auth.user.isOwner && !auth.user.isSuperAdmin) {
      return errorJson('websiteId query parameter is required.', 400);
    }
    const accountsRes = await env.DB.prepare(
      `SELECT spa.*, p.business_name, p.public_slug
       FROM seller_payout_accounts spa
       LEFT JOIN customer_website_publications p ON p.website_id = spa.website_id
       ORDER BY spa.updated_at DESC LIMIT 200`
    ).all();

    let transfers: SellerTransferRow[] = [];
    try {
      const transfersRes = await env.DB.prepare(
        `SELECT id, website_id, seller_owner_id, store_order_id, order_number,
                gross_amount_inr, platform_fee_inr, seller_net_amount_inr, currency,
                razorpay_mode, razorpay_order_id, razorpay_payment_id, razorpay_transfer_id,
                status, created_at, updated_at
         FROM seller_payment_transfers
         ORDER BY created_at DESC LIMIT 200`
      ).all<SellerTransferRow>();
      transfers = transfersRes.results || [];
    } catch {
      transfers = [];
    }

    return json({
      paymentGateway: 'Razorpay Payments',
      splitSettlementActive: razorpaySplitActive,
      sellerAccounts: accountsRes.results || [],
      settlements: transfers,
    });
  }

  const access = await requireWebsiteAccess(env, auth.user, websiteId, [
    'business_owner',
    'business_manager',
  ]);
  if (!access.ok) return access.response;

  const account = await env.DB.prepare(
    'SELECT * FROM seller_payout_accounts WHERE website_id = ? LIMIT 1'
  )
    .bind(websiteId)
    .first<Record<string, unknown>>();

  let rows: SellerTransferRow[] = [];
  try {
    const transfersRes = await env.DB.prepare(
      `SELECT id, website_id, seller_owner_id, store_order_id, order_number,
              gross_amount_inr, platform_fee_inr, seller_net_amount_inr, currency,
              razorpay_mode, razorpay_order_id, razorpay_payment_id, razorpay_transfer_id,
              status, created_at, updated_at
       FROM seller_payment_transfers
       WHERE website_id = ?
       ORDER BY created_at DESC LIMIT 100`
    )
      .bind(websiteId)
      .all<SellerTransferRow>();
    rows = transfersRes.results || [];
  } catch {
    rows = [];
  }

  const summary = {
    totalTransactions: rows.length,
    totalGrossInr: rows.reduce((s, r) => s + Number(r.gross_amount_inr || 0), 0),
    totalPlatformFeeInr: rows.reduce((s, r) => s + Number(r.platform_fee_inr || 0), 0),
    totalSellerPayableInr: rows.reduce((s, r) => s + Number(r.seller_net_amount_inr || 0), 0),
    settledCount: rows.filter((r) => r.status === 'settled').length,
    pendingActivationCount: rows.filter(
      (r) => r.status === 'created' || r.status === 'paid_pending_transfer'
    ).length,
  };

  return json({
    paymentGateway: 'Razorpay Payments',
    splitSettlementActive: razorpaySplitActive,
    settlementStatus: razorpaySplitActive ? 'active' : 'pending_activation',
    activationRequirements: [
      'Razorpay Route feature approval on merchant account',
      'Merchant Sub-account / Vendor registration with verified Bank Account + IFSC',
      'Razorpay Split Settlement Addendum verification',
    ],
    pendingNotice:
      'Seller-owned online checkout and automated Razorpay split settlement are disabled pending separate merchant approval. Only real recorded transfers are shown below.',
    payoutAccount: account || null,
    summary,
    settlements: rows,
  });
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<{
    websiteId?: string;
    kycStatus?: 'pending_kyc' | 'under_review' | 'verified' | 'rejected';
    notes?: string;
  }>(request);

  if (!body || !body.websiteId) {
    return errorJson('websiteId is required.', 400);
  }

  const websiteId = sanitizeText(body.websiteId, 120);
  const kycStatus = body.kycStatus || 'under_review';

  await env.DB.prepare(
    `UPDATE seller_payout_accounts
     SET kyc_status = ?,
         notes = ?,
         updated_at = datetime('now')
     WHERE website_id = ?`
  )
    .bind(kycStatus, sanitizeText(body.notes || '', 500), websiteId)
    .run();

  await writeAuditLog(env, {
    actorId: auth.user.id,
    actorRole: auth.user.platformRole,
    action: 'seller_payout_kyc_updated',
    targetType: 'seller_payout_account',
    targetId: websiteId,
    details: { kycStatus },
  });

  return json({ ok: true, websiteId, kycStatus });
}
