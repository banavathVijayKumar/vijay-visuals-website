// ============================================================================
// POST /api/marketplace/payments/create
// Online payments use Razorpay Test Mode (Preview only).
// ============================================================================

import { CloudflareEnv, errorJson, handleOptions } from '../../_shared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(_context: { request: Request; env: CloudflareEnv }): Promise<Response> {
  return errorJson(
    'Online payments are currently disabled. Razorpay Test Mode activation is pending owner approval.',
    410
  );
}
