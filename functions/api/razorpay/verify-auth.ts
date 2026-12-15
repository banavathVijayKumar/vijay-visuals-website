// ============================================================================
// GET / POST /api/razorpay/verify-auth — Owner-only read-only Razorpay auth check
// - Verifies RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET via GET /v1/orders?count=1.
// - Enforces strict Preview (rzp_test_) vs Production (rzp_live_) isolation.
// - Creates ZERO orders, ZERO payments, ZERO refunds, and ZERO D1 writes.
// - Exposes only masked Key ID metadata and safe booleans.
// ============================================================================

import { requireOwner } from '../_auth';
import type { PagesContext } from '../_shared';
import { json } from '../_shared';
import { verifyRazorpayAuth } from './_shared';

async function handleVerifyAuth(context: PagesContext): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const verification = await verifyRazorpayAuth(context.env, context.request);
  return json(verification.result, verification.httpCode);
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleVerifyAuth(context);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleVerifyAuth(context);
}
