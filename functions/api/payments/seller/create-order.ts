// ============================================================================
// POST /api/payments/seller/create-order
// Razorpay Route / seller split checkout is disabled until separate approval.
// ============================================================================

import { PagesContext, errorJson } from '../../_shared';

export async function onRequestPost(_context: PagesContext): Promise<Response> {
  return errorJson(
    'Seller online checkout is disabled until a seller-owned Razorpay integration is separately approved. Use Cash on Delivery or seller-verified UPI via POST /api/orders.',
    410
  );
}
