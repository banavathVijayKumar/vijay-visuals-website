// ============================================================================
// PATCH & DELETE /api/customer/products/:id
// Routes dynamic :id calls cleanly to the tenant-scoped product handlers.
// ============================================================================

export { onRequestOptions, onRequestPatch, onRequestDelete } from '../products';
