// ============================================================================
// GET/POST /api/platform-owner/gst-settings — OWNER-ONLY PLATFORM GST STATUS
// Vijay Visuals platform status only. Tenant/seller status is never changed
// here. REGISTERED requires explicit Owner-supplied identity and rate; a
// GSTIN-shaped value alone never enables GST collection.
// ============================================================================

import { requireOwner } from '../_auth';
import { getPlatformGstConfig } from '../_gst';
import {
  PagesContext,
  errorJson,
  handleOptions,
  jsonResponse,
  parseJsonBody,
  sanitizeText,
  writeAuditLog,
} from '../_shared';
import {
  GST_CONFIGURATION_NOTE,
  GST_NOT_CHARGED_NOTE,
  parseGstRegistrationStatus,
} from '../../../src/lib/gstConfig';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;
  if (!context.env.DB) return errorJson('Database binding is not configured.', 503);

  const settings = await getPlatformGstConfig(context.env);
  return jsonResponse({
    ok: true,
    settings,
    note:
      settings.registrationStatus === 'NOT_REGISTERED'
        ? GST_NOT_CHARGED_NOTE
        : 'GST is charged only at the explicit configured rate.',
    disclosure: GST_CONFIGURATION_NOTE,
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireOwner(context.request, context.env);
  if (!auth.ok) return auth.response;
  if (!context.env.DB) return errorJson('Database binding is not configured.', 503);

  const body = await parseJsonBody<Record<string, unknown>>(context.request);
  if (!body) return errorJson('A JSON body is required.', 400);

  const registrationStatus = parseGstRegistrationStatus(body.registrationStatus);
  if (!registrationStatus) {
    return errorJson('registrationStatus must be NOT_REGISTERED or REGISTERED.', 400);
  }

  const rawRate = Number(body.taxRatePercent ?? 0);
  if (!Number.isFinite(rawRate) || rawRate < 0 || rawRate > 28) {
    return errorJson('taxRatePercent must be between 0 and 28.', 400);
  }
  const taxRatePercent = Math.round(rawRate);
  const gstin = sanitizeText(body.gstin || '', 20).toUpperCase().replace(/\s+/g, '');

  if (registrationStatus === 'REGISTERED') {
    if (!/^[A-Z0-9]{15}$/.test(gstin)) {
      return errorJson('A valid 15-character GSTIN is required for REGISTERED status.', 400);
    }
    if (taxRatePercent <= 0) {
      return errorJson('A positive configured tax rate is required for REGISTERED status.', 400);
    }
  }

  const storedGstin = registrationStatus === 'REGISTERED' ? gstin : '';
  const storedRate = registrationStatus === 'REGISTERED' ? taxRatePercent : 0;

  await context.env.DB.prepare(
    `INSERT INTO platform_tax_settings
      (id, registration_status, tax_rate_percent, gstin, updated_by, updated_at)
     VALUES (1, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
      registration_status = excluded.registration_status,
      tax_rate_percent = excluded.tax_rate_percent,
      gstin = excluded.gstin,
      updated_by = excluded.updated_by,
      updated_at = datetime('now')`
  )
    .bind(registrationStatus, storedRate, storedGstin, auth.user.id || auth.user.email || 'owner')
    .run();

  await writeAuditLog(context.env, {
    actorId: auth.user.id || auth.user.email,
    actorRole: auth.user.platformRole,
    action: 'PLATFORM_GST_STATUS_UPDATED',
    targetType: 'platform_tax_settings',
    targetId: '1',
    details: { registrationStatus, taxRatePercent: storedRate },
  });

  const settings = await getPlatformGstConfig(context.env);
  return jsonResponse({
    ok: true,
    saved: true,
    settings,
    note:
      registrationStatus === 'NOT_REGISTERED'
        ? GST_NOT_CHARGED_NOTE
        : 'GST is charged only at the explicit configured rate.',
    disclosure: GST_CONFIGURATION_NOTE,
  });
}
