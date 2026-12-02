// ============================================================================
// POST /api/payments/seller/verify
// Seller Route verification is disabled until separate merchant approval.
// ============================================================================

import { PagesContext, errorJson } from '../../_shared';

export async function onRequestPost(_context: PagesContext): Promise<Response> {
  return errorJson(
    'Seller Route verification is disabled until a seller-owned Razorpay integration is separately approved.',
    410
  );
}
