// ============================================================================
// GET /api/razorpay/config — Preview-only Razorpay Test Mode status
// Returns safe booleans and the fixed key prefix only. Never returns secrets.
// ============================================================================

import type { PagesContext } from '../_shared';
import { json } from '../_shared';
import {
  isRazorpayProductionRequest,
  isRazorpayRequest,
  isRazorpayPreviewRequest,
  resolveRazorpayRuntimeStatus,
} from './_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  // Environment check runs before any secret is read. Production always fails closed.
  if (!isRazorpayRequest(context.env, context.request)) {
    return json({ gateway: 'Razorpay', available: false, message: 'Razorpay is unavailable on this host.' }, 410);
  }

  const status = await resolveRazorpayRuntimeStatus(context.env);
  if (!isRazorpayPreviewRequest(context.env, context.request) && status.mode === 'test') {
    return json({ gateway: 'Razorpay', available: false, mode: 'test_blocked', message: 'Test keys are blocked in Production.' }, 410);
  }
  if (status.mode === 'live' && !isRazorpayProductionRequest(context.env, context.request)) {
    return json(
      {
        gateway: 'Razorpay',
        available: false,
        mode: 'live_locked',
        keyIdPrefix: status.keyIdPrefix,
        webhookConfigured: status.webhookConfigured,
        productionBlocked: false,
        message: 'Live Razorpay keys are authorized only on the Production host.',
      },
      403
    );
  }
  const safeStatus = {
    gateway: 'Razorpay',
    mode: status.mode,
    keyIdPrefix: status.keyIdPrefix,
    webhookConfigured: status.webhookConfigured,
    available: status.configured && (status.mode === 'test' || status.mode === 'live'),
    productionBlocked: status.mode === 'live_locked' || status.mode === 'unconfigured',
    message: status.message,
  };

  if (!status.configured || (status.mode !== 'test' && status.mode !== 'live')) {
    const httpStatus = status.mode === 'live_locked' ? 403 : 503;
    return json(safeStatus, httpStatus);
  }

  return json(safeStatus);
}
