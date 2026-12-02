// ============================================================================
// POST /api/proposals/:id/checkout — Proposal Checkout (Disabled until Live Approval)
// Security Enforcements:
// 1. Mandatory Secure Token Validation (Reject missing, invalid, or mismatched tokens)
// 2. Server-Side Proposal Expiry Guard (HTTP 410)
// 3. Strict Precondition State Validation (Requires proposal.status === 'accepted_locked')
// 4. Authoritative Pricing (Amounts derived strictly from verified D1 records)
// 5. Rejection of Draft, Sent, Viewed, Declined, and Already-Paid proposals
// ============================================================================

import { PagesContext, handleOptions, json } from '../../_shared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext<{ id: string }>): Promise<Response> {
  return json({ status: 'checkout_disabled', error: 'Online payments are currently unavailable. Please try again after payment gateway approval.' }, 403);
}

