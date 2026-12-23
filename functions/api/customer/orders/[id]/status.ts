// ============================================================================
// PATCH /api/customer/orders/:id/status
// Tenant-owner order fulfillment status update route (strictly separated from
// buyer cancel/return at PATCH /api/customer/orders/:id).
// ============================================================================

export { onRequestOptions, onRequestPatch } from '../../orders';
