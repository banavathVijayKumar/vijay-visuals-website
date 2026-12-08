// ============================================================================
// GET /api/razorpay/verify-auth — Owner-only, Preview-only Razorpay Test auth check
// - Uses read-only `GET https://api.razorpay.com/v1/orders?count=1`.
// - Production fails closed (HTTP 410) before any secret is read.
// - Requires Platform Owner session (`401` unauthenticated, `403` non-owner).
// - Zero D1 writes, zero orders/payments/refunds, zero secret/PII exposure.
// ============================================================================

import { requireOwner } from '../_auth';
import type { PagesContext } from '../_shared';
import { handleOptions, json } from '../_shared';
import {
  isRazorpayPreviewRequest,
  isRazorpayProductionRequest,
  razorpayPreviewBlockedResponse,
  verifyRazorpayPreviewAuth,
} from './_shared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  if (
    isRazorpayProductionRequest(context.env, context.request) ||
    !isRazorpayPreviewRequest(context.env, context.request)
  ) {
    return razorpayPreviewBlockedResponse();
  }

  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;

  const verification = await verifyRazorpayPreviewAuth(context.env);
  return json(verification.result, verification.httpCode, {
    'Cache-Control': 'no-store',
  });
}
