// ============================================================================
// POST /api/owner/refund-policy/approve — Record Owner refund policy approval
// Owner-only. Computes policy hash server-side, enforces replay protection,
// stores approval with timestamp and audit event.
// Never exposes credentials or secrets.
// ============================================================================

import { requireOwner } from '../../_auth';
import { PagesContext, handleOptions, json, randomHex, writeAuditLog } from '../../_shared';
import type { CloudflareEnv } from '../../_shared';

const TRUE_VALUES = new Set(['1', 'true', 'yes', 'approved', 'verified']);

async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readBooleanFlag(env: CloudflareEnv | undefined | null, key: string): boolean {
  const value = String(
    (env as unknown as Record<string, unknown> | undefined | null)?.[key] ?? ''
  )
    .trim()
    .toLowerCase();
  return TRUE_VALUES.has(value);
}

export async function onRequestOptions(): Promise<Response> {
  return handleOptions();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const auth = await requireOwner(request, env);
  if (!auth.ok) return auth.response;

  if (!env.DB) {
    return json({ error: 'Database binding is not configured.' }, 503);
  }

  let body: {
    policyContent?: string;
    policyVersion?: string;
    policyTitle?: string;
    metadata?: Record<string, unknown>;
  };
  try {
    const raw = await request.text();
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const policyContent = typeof body.policyContent === 'string' ? body.policyContent.trim() : '';
  const policyVersion = typeof body.policyVersion === 'string' ? body.policyVersion.trim() : '';
  const policyTitle = typeof body.policyTitle === 'string' ? body.policyTitle.trim() : '';

  if (!policyContent) {
    return json({ error: 'policyContent is required.' }, 400);
  }
  if (!policyVersion) {
    return json({ error: 'policyVersion is required.' }, 400);
  }

  // Compute policy hash server-side — client cannot forge it.
  const policyHash = await sha256Hex(policyContent);

  // Replay protection: same policy hash already actively approved.
  try {
    const existing = await env.DB.prepare(
      `SELECT id, approved_at, approved_by_email FROM refund_policy_approvals
       WHERE policy_hash = ? AND is_active = 1 LIMIT 1`
    )
      .bind(policyHash)
      .first<{ id: string; approved_at: string; approved_by_email: string }>();
    if (existing) {
      await writeAuditLog(env, {
        actorId: auth.user.id,
        actorRole: auth.user.platformRole,
        action: 'refund_policy_approval_replay_blocked',
        targetType: 'refund_policy_approval',
        targetId: String(existing.id),
        details: {
          policyHash,
          policyVersion,
          existingApprovalId: existing.id,
          existingApprovedAt: existing.approved_at,
          existingApprovedBy: existing.approved_by_email,
          reason: 'identical_policy_hash_already_approved',
        },
      });
      return json({
        approvalId: existing.id,
        policyHash,
        policyVersion,
        approvedAt: existing.approved_at,
        isReplay: true,
        message: 'This exact policy version is already approved. Replay blocked.',
      }, 200);
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      return json({ error: 'Refund policy approval table is not yet migrated.' }, 503);
    }
    return json({ error: 'Unable to check existing approvals.' }, 500);
  }

  const approvalId = `rpa_${randomHex(12)}`;
  const now = new Date().toISOString();

  try {
    await env.DB.prepare(
      `INSERT INTO refund_policy_approvals (
        id, policy_version, policy_hash, policy_title,
        approved_by_user_id, approved_by_email, approved_at,
        is_active, metadata_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, datetime('now'), datetime('now'))`
    )
      .bind(
        approvalId,
        policyVersion,
        policyHash,
        policyTitle,
        auth.user.id,
        auth.user.email,
        now,
        JSON.stringify(body.metadata || {})
      )
      .run();
  } catch (err) {
    return json({ error: 'Unable to record refund policy approval.' }, 500);
  }

  // Audit event for the approval.
  try {
    await writeAuditLog(env, {
      actorId: auth.user.id,
      actorRole: auth.user.platformRole,
      action: 'refund_policy_approved',
      targetType: 'refund_policy_approval',
      targetId: approvalId,
      details: {
        policyHash,
        policyVersion,
        policyTitle,
        approvedByEmail: auth.user.email,
        approvedAt: now,
      },
    });
  } catch {
    // Audit write is non-fatal; approval is already recorded.
  }

  return json({
    approvalId,
    policyHash,
    policyVersion,
    policyTitle,
    approvedByEmail: auth.user.email,
    approvedAt: now,
    isReplay: false,
    message: 'Refund policy approval recorded.',
  }, 201);
}

function isMissingTableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /no such table|missing table|table not found/i.test(msg);
}
