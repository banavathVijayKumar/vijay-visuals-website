// ============================================================================
// GET & POST /api/reseller/webhooks/provider
// Verifies Reseller provider / renewal webhooks using HMAC SHA-256 on raw body.
// - Rejects missing or invalid signatures with HTTP 401.
// - Enforces idempotency via payment_webhook_events (flow_type = 'domain_service').
// ============================================================================

import type { PagesContext } from '../../_shared';
import { errorJson, json, sanitizeText } from '../../_shared';
import { constantTimeEqualHex } from '../../razorpay/_shared';

async function hmacHex(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const secretConfigured = Boolean(String(context.env.RESELLER_WEBHOOK_SECRET || '').trim());
  return json({
    ok: true,
    endpoint: '/api/reseller/webhooks/provider',
    secretConfigured,
    message: secretConfigured
      ? 'Reseller provider webhook verification is configured.'
      : 'RESELLER_WEBHOOK_SECRET is not configured yet.',
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const secret = String(env.RESELLER_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return errorJson('RESELLER_WEBHOOK_SECRET is not configured.', 503);
  }
  if (!env.DB) {
    return errorJson('Database binding is not configured.', 503);
  }

  const signature = (request.headers.get('x-reseller-signature') || '').trim();
  if (!signature) {
    return errorJson('Missing x-reseller-signature header.', 401);
  }

  const rawBody = await request.text();
  const expected = await hmacHex(secret, rawBody);
  if (!constantTimeEqualHex(expected, signature)) {
    return errorJson('Invalid reseller webhook signature.', 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return errorJson('Invalid JSON webhook payload.', 400);
  }

  const eventId = sanitizeText(String(payload.eventId || ''), 160);
  const eventType = sanitizeText(String(payload.eventType || 'provider.update'), 80);
  const providerOrderId = sanitizeText(String(payload.providerOrderId || ''), 120);
  const nextStatus = sanitizeText(String(payload.status || ''), 40).toLowerCase();

  if (!eventId) {
    return errorJson('Webhook eventId is required for idempotency.', 400);
  }

  const existing = await env.DB.prepare(
    'SELECT event_id FROM payment_webhook_events WHERE event_id = ? LIMIT 1'
  )
    .bind(eventId)
    .first();
  if (existing) {
    return json({ ok: true, duplicate: true, eventId });
  }

  await env.DB.prepare(
    `INSERT OR IGNORE INTO payment_webhook_events (
      event_id, provider, event_type, flow_type, reference_id, signature_verified, payload_json, processed_at
    ) VALUES (?, 'reseller_provider', ?, 'domain_service', ?, 1, ?, datetime('now'))`
  )
    .bind(eventId, eventType, providerOrderId, JSON.stringify({ eventType, providerOrderId, nextStatus }))
    .run();

  if (providerOrderId && (nextStatus === 'suspended' || nextStatus === 'active' || nextStatus === 'cancelled')) {
    await env.DB.prepare(
      `UPDATE tenant_hosting_accounts SET status = ?, updated_at = datetime('now') WHERE provider_order_id = ?`
    )
      .bind(nextStatus, providerOrderId)
      .run();
  }

  return json({ ok: true, duplicate: false, eventId, eventType, providerOrderId });
}
