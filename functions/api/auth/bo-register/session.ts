// ============================================================================
// POST /api/auth/business-owner/session — Create Server-Authoritative BO Session
// First step of Business Owner dual-OTP registration. Generates a session ID
// that the frontend must pass to all subsequent OTP send/verify/register calls.
// The client never invents or substitutes this ID.
// ============================================================================

import {
  PagesContext,
  checkRateLimit,
  errorJson,
  getClientIp,
  handleOptions,
  isValidEmailAddress,
  json,
  parseJsonBody,
  rateLimitResponse,
  sanitizeText,
} from '../../_shared';
import { ensureBoRegistrationSessionTable } from '../sms/_otpShared';

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

interface BoSessionInput {
  email?: string;
  phone?: string;
  fullName?: string;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) return errorJson('Database binding is not configured.', 503);

  try {
    await ensureBoRegistrationSessionTable(env.DB);
  } catch (err: any) {
    console.error('Failed to verify BO session persistence:', err);
    return errorJson('Database persistence for BO registration is currently unavailable.', 503);
  }

  const body = await parseJsonBody<BoSessionInput>(request);
  if (!body) {
    return errorJson('Invalid JSON body.', 400);
  }

  const cleanEmail = body.email ? sanitizeText(body.email, 254).trim().toLowerCase() : '';
  if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
    return errorJson('Please provide a valid email address.', 400);
  }

  const cleanPhone = body.phone ? sanitizeText(body.phone, 20) : '';
  if (cleanPhone && cleanPhone.length < 10) {
    return errorJson('Please provide a valid phone number.', 400);
  }

  const fullName = sanitizeText(body.fullName || '', 100);
  if (!fullName) {
    return errorJson('Full name is required.', 400);
  }

  if (!cleanEmail || !cleanPhone) {
    return errorJson('Email and phone are both required for Business Owner registration.', 400);
  }

  const clientIp = getClientIp(request);

  // Rate limit: session creation attempts per IP
  const ipLimit = await checkRateLimit(env, `bo_session_ip:${clientIp || 'unknown'}`, 10, 3600);
  if (!ipLimit.allowed) {
    return rateLimitResponse(ipLimit, 'Too many registration session requests. Please try again later.');
  }

  // Per-email rate limit
  const emailLimit = await checkRateLimit(env, `bo_session_email:${cleanEmail}`, 5, 3600);
  if (!emailLimit.allowed) {
    return rateLimitResponse(emailLimit, 'Too many session requests for this email. Please try again later.');
  }

  // Generate server-authoritative session ID (client never invents this)
  const registrationSessionId = crypto.randomUUID();

  // Create the BO registration session binding email + phone
  await env.DB.prepare(
    `INSERT INTO auth_bo_registration_sessions
      (id, email, phone, email_verified, sms_verified, created_at, expires_at)
     VALUES (?, ?, ?, 0, 0, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+60 minutes'))
     ON CONFLICT(id) DO UPDATE SET
      email = COALESCE(?, email),
      phone = COALESCE(?, phone),
      expires_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+60 minutes')`
  )
    .bind(registrationSessionId, cleanEmail, cleanPhone, cleanEmail, cleanPhone)
    .run();

  return json({
    ok: true,
    registrationSessionId,
    email: cleanEmail,
    phone: cleanPhone,
    expiresMinutes: 60,
    message: 'Registration session created. Verify email and SMS to complete Business Owner registration.',
  }, 201);
}
