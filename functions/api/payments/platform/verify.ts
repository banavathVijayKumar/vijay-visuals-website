// ============================================================================
// POST /api/payments/platform/verify
// Flow 1: Platform Payment Verification (Razorpay Sole Provider)
// Forwards to official Razorpay verification engine
// ============================================================================

import { PagesContext } from '../../_shared';
import { onRequestPost as verifyRazorpayPlatformOrder } from '../../razorpay/verify';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return verifyRazorpayPlatformOrder(context);
}
