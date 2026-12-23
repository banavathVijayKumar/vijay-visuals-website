// ============================================================================
// PASSWORD RESET — MODAL ROUTING REGRESSION TESTS
// Verifies the forgot → verify_reset_otp → reset_password decision logic and
// that the AuthModal submit branches use it, including the Supabase
// recovery-link fallback and the one-time reset token handoff.
// ============================================================================

import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  resolveResetRequestMode,
  type ResetRequestDelivery,
} from '../src/lib/authRecovery';

const modalSource = fs.readFileSync(
  path.resolve(__dirname, '..', 'src', 'components', 'auth', 'AuthModal.tsx'),
  'utf8'
);

describe('reset request delivery routing', () => {
  it.each([
    ['otp', 'verify_reset_otp'],
    [undefined, 'verify_reset_otp'],
    ['recovery_link', 'forgot'],
  ] as const)('routes %s delivery to %s', (delivery, expected) => {
    expect(resolveResetRequestMode(delivery)).toBe(expected);
  });

  it('treats only an explicit recovery_link fallback as a link', () => {
    const deliveries: Array<ResetRequestDelivery | undefined> = [
      'otp',
      undefined,
      'recovery_link',
    ];
    for (const delivery of deliveries) {
      if (delivery === 'recovery_link') {
        expect(resolveResetRequestMode(delivery)).toBe('forgot');
      } else {
        expect(resolveResetRequestMode(delivery)).toBe('verify_reset_otp');
      }
    }
  });
});

describe('AuthModal reset submit wiring', () => {
  it('routes a successful OTP request into the verify_reset_otp screen', () => {
    expect(modalSource).toContain('resolveResetRequestMode(result.delivery)');
    expect(modalSource).toContain("setMode('verify_reset_otp')");
    expect(modalSource).toContain('setResetOtpDigits(');
    expect(modalSource).toContain('Enter the 6-digit reset code sent to your email');
  });

  it('keeps the user on forgot when the server used a recovery link', () => {
    expect(modalSource).toContain("if (nextMode === 'forgot')");
    expect(modalSource).toContain('a recovery link has been sent');
    expect(modalSource).not.toContain('Recovery links expire in 1 hour');
  });

  it('transitions to reset_password with the token returned by reset-verify', () => {
    expect(modalSource).toContain('setResetToken(result.resetToken || null)');
    expect(modalSource).toContain("setMode('reset_password')");
    expect(modalSource).toContain('Reset code verified. Please enter your new password.');
  });

  it('completes the reset through submitPasswordReset when a token exists', () => {
    expect(modalSource).toContain('const hasResetToken = Boolean(resetToken)');
    expect(modalSource).toContain('submitPasswordReset(');
    expect(modalSource).toContain('recoveryHashPresent');
    expect(modalSource).toContain('resetToken: null');
    expect(modalSource).toContain('client: undefined');
  });

  it('labels the request as a reset code, not a recovery link', () => {
    expect(modalSource).toContain("'Send Reset Code'");
    expect(modalSource).toContain("We'll send a 6-digit reset code to your email.");
    expect(modalSource).toContain('Codes expire in 10 minutes.');
  });
});