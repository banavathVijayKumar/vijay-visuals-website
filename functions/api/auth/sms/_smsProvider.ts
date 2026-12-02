// ============================================================================
// VIJAY VISUALS — SMS PROVIDER ADAPTER (CLOUDFLARE EDGE)
// Sends SMS OTP codes via a configured SMS provider.
// Uses SMS_PROVIDER_API_KEY from Cloudflare Pages Secrets.
// No hardcoded credentials. No pretending SMS delivery without real provider.
// ============================================================================

import { CloudflareEnv } from '../../_shared';

export interface SmsSendResult {
  ok: boolean;
  status: 'sent' | 'setup_required' | 'failed';
  providerMessageId?: string;
  error?: string;
}

/**
 * Normalizes a phone number to E.164 format.
 * Assumes Indian numbers (+91) when no country code is present.
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length > 0) {
    return `+${digits}`;
  }
  return '';
}

/**
 * Validates that a phone number is in E.164 format.
 */
export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{1,14}$/.test(phone);
}

/**
 * Sends an SMS OTP code via the configured provider.
 * When no provider is configured, returns setup_required — never pretends
 * that an SMS was delivered.
 */
export async function sendSms(phone: string, message: string, env: CloudflareEnv): Promise<SmsSendResult> {
  const apiKey = String(env.SMS_PROVIDER_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 'setup_required',
      error: 'SMS provider not configured. Set SMS_PROVIDER_API_KEY in Cloudflare Pages Secrets.',
    };
  }

  // MSG91/Twilio-compatible HTTPS adapter.
  // The exact provider endpoint and payload depend on the operator's choice.
  // This implementation uses a generic JSON POST that can be adapted.
  try {
    const providerUrl = String(env.SMS_PROVIDER_ENDPOINT || '').trim();
    if (!providerUrl) {
      return {
        ok: false,
        status: 'setup_required',
        error: 'SMS provider endpoint not configured. Set SMS_PROVIDER_ENDPOINT in Cloudflare Pages Secrets.',
      };
    }

    const payload = JSON.stringify({
      to: phone,
      message,
      template: 'otp_verification',
    });

    const res = await fetch(providerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: payload,
    });

    if (!res.ok) {
      return {
        ok: false,
        status: 'failed',
        error: `SMS provider returned ${res.status}`,
      };
    }

    const body = (await res.json()) as any;
    return {
      ok: true,
      status: 'sent',
      providerMessageId: body.messageId || body.id || undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 'failed',
      error: err instanceof Error ? err.message : 'Unknown SMS provider error',
    };
  }
}
