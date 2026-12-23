import React, { useEffect, useRef, useState } from 'react';
import { initSupabaseClient, authService, UserProfile, UserRole } from '../../lib/supabase';
import {
  PASSWORD_RESET_REQUEST_COOLDOWN_SECONDS,
  buildCleanRecoveryReturnUrl,
  clearPendingPasswordRecovery,
  extractRecoveryUrlState,
  loadPasswordResetHourlyBlock,
  loadPasswordResetRequestTimestamp,
  remainingPasswordResetHourlyBlockSeconds,
  remainingResetCooldownSeconds,
  requestPasswordReset,
  resolveResetRequestMode,
  savePasswordResetHourlyBlock,
  savePasswordResetRequestTimestamp,
  submitPasswordReset,
  verifyResetOtp,
  type PasswordRecoveryClient,
  type ResetRequestDelivery,
} from '../../lib/authRecovery';
import { X, Lock, Mail, User, Phone, KeyRound, CheckCircle2, ShieldCheck, ArrowLeft, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { VijayVisualsLogo } from '../VijayVisualsLogo';

const EMAIL_DELIVERY_UNAVAILABLE_MESSAGE =
  'Email verification is temporarily unavailable. Your account has not been created. Please try again later.';

import { classifyAuthError, type SafeAuthError } from '../../lib/authError';

export type AuthModalMode = 'signin' | 'register' | 'verify_otp' | 'verify_phone' | 'verify_bo_email' | 'verify_bo_sms' | 'verify_reset_otp' | 'register_bo' | 'forgot' | 'reset_password';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
  defaultRole?: UserRole;
  initialMode?: AuthModalMode;
  recoveryError?: string | null;
  onClearRecoveryError?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  defaultRole = 'customer',
  initialMode = 'signin',
  recoveryError = null,
  onClearRecoveryError,
}) => {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetCooldown, setResetCooldown] = useState<number>(0);
  const [lastResetRequestAt, setLastResetRequestAt] = useState<number | null>(null);
  const [hourlyBlockUntil, setHourlyBlockUntil] = useState<number | null>(null);
  const [hourlyRemainingSeconds, setHourlyRemainingSeconds] = useState<number>(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // 6-Digit Email OTP States
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpCooldown, setOtpCooldown] = useState<number>(0);
  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // SMS OTP cooldown for phone verification step
  const [smsOtpCooldown, setSmsOtpCooldown] = useState<number>(0);

  // Password reset OTP states
  const [resetOtpDigits, setResetOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resetOtpCooldown, setResetOtpCooldown] = useState<number>(0);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [recoveryLinkInvalid, setRecoveryLinkInvalid] = useState<boolean>(false);
  const resetOtpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // Business Owner dual-OTP registration state
  const [boRegistrationSessionId, setBoRegistrationSessionId] = useState<string | null>(null);
  const [boEmailOtpSent, setBoEmailOtpSent] = useState(false);
  const [boSmsOtpSent, setBoSmsOtpSent] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setError(initialMode === 'reset_password' && recoveryError ? recoveryError : null);
    setInfo(null);
    setRecoveryLinkInvalid(Boolean(initialMode === 'reset_password' && recoveryError));
    setOtpDigits(['', '', '', '', '', '']);
    setOtpCooldown(0);
    setSmsOtpCooldown(0);
    setResetOtpDigits(['', '', '', '', '', '']);
    setResetOtpCooldown(0);
    setResetToken(null);
    // Business Owner dual-OTP session must not persist across modal opens
    setBoRegistrationSessionId(null);
    setBoEmailOtpSent(false);
    setBoSmsOtpSent(false);
    // Reopening or changing the initial mode must restore, never clear, the cooldown.
    const restoredAt = loadPasswordResetRequestTimestamp();
    const restoredBlockUntil = loadPasswordResetHourlyBlock();
    setLastResetRequestAt(restoredAt);
    setResetCooldown(remainingResetCooldownSeconds(restoredAt));
    setHourlyBlockUntil(restoredBlockUntil);
    setHourlyRemainingSeconds(remainingPasswordResetHourlyBlockSeconds(restoredBlockUntil));
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen || mode !== 'reset_password' || !recoveryError) return;
    setError(recoveryError);
    setRecoveryLinkInvalid(true);
  }, [isOpen, mode, recoveryError]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const modal = document.getElementById('vv-auth-modal');
      if (!modal) return;
      const focusable = Array.from(
        modal.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Live countdowns derived from real server timestamps. The hourly block counts
  // down from the actual window end instead of restarting at a fake 60 seconds.
  useEffect(() => {
    if (!isOpen) return;
    const tick = () => {
      setResetCooldown(remainingResetCooldownSeconds(lastResetRequestAt));
      const storedBlockUntil = loadPasswordResetHourlyBlock();
      setHourlyBlockUntil(storedBlockUntil);
      setHourlyRemainingSeconds(remainingPasswordResetHourlyBlockSeconds(storedBlockUntil));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [isOpen, lastResetRequestAt]);

  // Live 60-second countdown for OTP resend
  useEffect(() => {
    let timer: any;
    if (otpCooldown > 0) {
      timer = setInterval(() => {
        setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [otpCooldown]);

  // Auto-focus first input when entering OTP verification screen
  useEffect(() => {
    if (mode === 'verify_otp' || mode === 'verify_phone' || mode === 'verify_bo_email' || mode === 'verify_bo_sms' || mode === 'verify_reset_otp') {
      setTimeout(() => {
        otpInputsRef.current[0]?.focus();
        resetOtpInputsRef.current[0]?.focus();
      }, 100);
    }
  }, [mode]);

  if (!isOpen) return null;

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setError(null);
    setInfo(null);
    if (next !== 'reset_password') {
      setRecoveryLinkInvalid(false);
      onClearRecoveryError?.();
    }
  };

  const handleOtpDigitChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const nextDigits = [...otpDigits];
    nextDigits[index] = digit;
    setOtpDigits(nextDigits);
    setError(null);

    // Advance to next input box if digit entered
    if (digit && index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasteData) return;

    const nextDigits = [...otpDigits];
    for (let i = 0; i < 6; i++) {
      nextDigits[i] = pasteData[i] || '';
    }
    setOtpDigits(nextDigits);

    const focusIdx = Math.min(pasteData.length, 5);
    otpInputsRef.current[focusIdx]?.focus();
  };

  const handleResendOtp = async () => {
    if (otpCooldown > 0 || busy) return;
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      const res = await fetch('/api/auth/otp/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          purpose: mode === 'verify_bo_email' ? 'registration' : 'registration',
          ...(boRegistrationSessionId ? { registrationSessionId: boRegistrationSessionId } : {}),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        cooldownSeconds?: number;
      };

      if (!res.ok || !data.ok) {
        const deliveryUnavailable =
          res.status === 503 || data.error === EMAIL_DELIVERY_UNAVAILABLE_MESSAGE;
        if (deliveryUnavailable) {
          // The server consumed every outstanding code on delivery failure.
          // Clear stale digits/cooldown so the customer can safely retry.
          setOtpDigits(['', '', '', '', '', '']);
          setOtpCooldown(0);
        }
        setError(
          deliveryUnavailable
            ? EMAIL_DELIVERY_UNAVAILABLE_MESSAGE
            : data.error || 'Failed to resend verification code. Please try again.'
        );
        return;
      }

      setOtpDigits(['', '', '', '', '', '']);
      setOtpCooldown(data.cooldownSeconds || 60);
      setInfo('A fresh 6-digit verification code has been dispatched to your email.');
      otpInputsRef.current[0]?.focus();
    } catch (err: any) {
      setError(err?.message || 'Failed to resend verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendSmsOtp = async () => {
    if (smsOtpCooldown > 0 || busy) return;
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      const res = await fetch('/api/auth/sms/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          purpose: mode === 'verify_bo_sms' ? 'bo_registration' : 'registration',
          ...(boRegistrationSessionId ? { registrationSessionId: boRegistrationSessionId } : {}),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        cooldownSeconds?: number;
      };

      if (!res.ok || !data.ok) {
        setError(data.error || 'Failed to resend SMS verification code. Please try again.');
        return;
      }

      setOtpDigits(['', '', '', '', '', '']);
      setSmsOtpCooldown(data.cooldownSeconds || 60);
      setInfo(`A fresh 6-digit SMS code has been dispatched to ${phone}.`);
      otpInputsRef.current[0]?.focus();
    } catch (err: any) {
      setError(err?.message || 'Failed to resend SMS verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendResetOtp = async () => {
    if (resetOtpCooldown > 0 || busy) return;
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      const res = await fetch('/api/auth/password/reset-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        cooldownSeconds?: number;
        remainingSeconds?: number;
        delivery?: ResetRequestDelivery;
      };

      if (!res.ok || !data.ok) {
        setError(data.error || 'Failed to resend reset code. Please try again.');
        return;
      }

      if (resolveResetRequestMode(data.delivery) === 'forgot') {
        setMode('forgot');
        setInfo(
          'If an account exists for this email, a recovery link has been sent. Open it from your email to continue.'
        );
        return;
      }

      setResetOtpDigits(['', '', '', '', '', '']);
      setResetToken(null);
      setResetOtpCooldown(data.cooldownSeconds || data.remainingSeconds || 60);
      setInfo('A fresh 6-digit reset code has been dispatched to your email.');
      resetOtpInputsRef.current[0]?.focus();
    } catch (err: any) {
      setError(err?.message || 'Failed to resend reset code.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      // 1. Forgot Password — send real Supabase recovery email
      if (mode === 'forgot') {
        const waitSeconds = Math.max(
          remainingResetCooldownSeconds(lastResetRequestAt),
          remainingPasswordResetHourlyBlockSeconds(hourlyBlockUntil)
        );
        if (hourlyRemainingSeconds > 0) {
          setError(`Too many reset requests. Please try again in ${hourlyRemainingSeconds} seconds.`);
          return;
        }
        if (waitSeconds > 0) {
          setError(`Please wait ${waitSeconds} seconds before requesting another reset link.`);
          return;
        }

        // Reset dispatch is server-gated; no browser Supabase client is needed here.
        // The callback origin is selected server-side; client origins are ignored.
        const result = await requestPasswordReset(null, email);
        if (!result.ok) {
          if (result.rateLimitCode === 'HOURLY_LIMIT') {
            const persistedBlockUntil = savePasswordResetHourlyBlock(
              result.blockUntil || Date.now() + (result.remainingSeconds || 0) * 1000
            );
            setHourlyBlockUntil(persistedBlockUntil);
            setHourlyRemainingSeconds(remainingPasswordResetHourlyBlockSeconds(persistedBlockUntil));
          } else if (result.remainingSeconds && result.remainingSeconds > 0) {
            // The server consumed the cooldown; mirror only that real allowance.
            const derivedAt =
              Date.now() -
              (PASSWORD_RESET_REQUEST_COOLDOWN_SECONDS - result.remainingSeconds) * 1000;
            const persistedAt = savePasswordResetRequestTimestamp(derivedAt);
            setLastResetRequestAt(persistedAt);
            setResetCooldown(remainingResetCooldownSeconds(persistedAt));
          }
          setError(result.message);
          return;
        }

        const persistedAt = savePasswordResetRequestTimestamp(Date.now());
        setLastResetRequestAt(persistedAt);
        setResetCooldown(remainingResetCooldownSeconds(persistedAt));

        const nextMode = resolveResetRequestMode(result.delivery);
        if (nextMode === 'forgot') {
          setInfo(
            'If an account exists for this email, a recovery link has been sent. Open it from your email to continue.'
          );
          return;
        }

        setResetOtpDigits(['', '', '', '', '', '']);
        setResetToken(null);
        setMode('verify_reset_otp');
        setInfo('Enter the 6-digit reset code sent to your email. It expires in 10 minutes.');
        resetOtpInputsRef.current[0]?.focus();
        return;
      }

      // 2. Verify Password Reset OTP
      if (mode === 'verify_reset_otp') {
        const enteredOtp = resetOtpDigits.join('');
        if (enteredOtp.length !== 6) {
          setError('Please enter all 6 digits of your reset code.');
          return;
        }

        const result = await verifyResetOtp(email, enteredOtp);
        if (!result.ok) {
          setError(result.message);
          return;
        }

        setResetToken(result.resetToken || null);
        setMode('reset_password');
        setResetOtpDigits(['', '', '', '', '', '']);
        setInfo('Reset code verified. Please enter your new password.');
        return;
      }

      // 3. Complete Password Reset — supports both OTP resetToken and Supabase recovery session
      if (mode === 'reset_password') {
        const hasResetToken = Boolean(resetToken);
        const recoveryHashPresent =
          typeof window !== 'undefined' &&
          (window.location.hash.includes('type=recovery') ||
            extractRecoveryUrlState(window.location.href).hasRecoveryParams);
        const client = hasResetToken ? undefined : await initSupabaseClient();
        if (!hasResetToken && !client && recoveryHashPresent) {
          console.warn('[AuthModal] Recovery link detected, but Supabase client is unavailable.');
        }
        const result = hasResetToken
          ? await submitPasswordReset({
              email,
              resetToken,
              client: undefined,
              password,
              confirmPassword,
            })
          : await submitPasswordReset({
              email,
              resetToken: null,
              client: client as unknown as PasswordRecoveryClient | null,
              password,
              confirmPassword,
            });
        if (!result.ok) {
          if (
            result.code === 'INVALID_RECOVERY_SESSION' ||
            result.code === 'INVALID_RESET_TOKEN' ||
            result.code === 'NO_CLIENT'
          ) {
            setRecoveryLinkInvalid(true);
            clearPendingPasswordRecovery();
          }
          setError(result.message);
          return;
        }

        clearPendingPasswordRecovery();
        onClearRecoveryError?.();
        setRecoveryLinkInvalid(false);
        setPassword('');
        setConfirmPassword('');
        setResetToken(null);
        if (typeof window !== 'undefined') {
          const urlState = extractRecoveryUrlState(window.location.href);
          if (urlState.hasRecoveryParams || urlState.hasError) {
            window.history.replaceState(null, '', buildCleanRecoveryReturnUrl(window.location.href));
          }
        }

        setInfo(result.message);
        setMode('signin');
        return;
      }

      // 3. Register — Dispatch 6-Digit Email OTP
      if (mode === 'register') {
        if (!fullName.trim()) {
          setError('Please enter your full name.');
          return;
        }
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
          setError('Please enter a valid email address.');
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters long.');
          return;
        }

        // Call server-side OTP generation API
        const otpRes = await fetch('/api/auth/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            fullName: fullName.trim(),
            phone: phone.trim(),
            purpose: 'registration',
          }),
        });

        const otpData = (await otpRes.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          cooldownSeconds?: number;
          message?: string;
        };

        if (!otpRes.ok || !otpData.ok) {
          setError(
            otpRes.status === 503 || otpData.error === EMAIL_DELIVERY_UNAVAILABLE_MESSAGE
              ? EMAIL_DELIVERY_UNAVAILABLE_MESSAGE
              : otpData.error || 'Failed to dispatch verification code. Please try again.'
          );
          return;
        }

        setMode('verify_otp');
        setOtpCooldown(otpData.cooldownSeconds || 60);
        setOtpDigits(['', '', '', '', '', '']);
        setInfo(`A 6-digit verification code has been dispatched to ${cleanEmail}.`);
        return;
      }

      // 4. Verify 6-Digit Email OTP
      if (mode === 'verify_otp') {
        const enteredOtp = otpDigits.join('');
        if (enteredOtp.length !== 6) {
          setError('Please enter all 6 digits of your verification code.');
          return;
        }

        const verifyRes = await fetch('/api/auth/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            otp: enteredOtp,
            purpose: 'registration',
            password,
          }),
        });

        const verifyData = (await verifyRes.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          profile?: any;
        };

        if (!verifyRes.ok || !verifyData.ok) {
          setError(
            verifyRes.status === 503
              ? 'Verification service is temporarily unavailable. Please try again later.'
              : verifyData.error || 'Invalid verification code. Please check and try again.'
          );
          return;
        }

        // Email OTP verified. Attempt SMS OTP; skip if provider not configured.
        let smsSkipped = false;
        try {
          const smsRes = await fetch('/api/auth/sms/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone: phone.trim(),
              fullName: fullName.trim(),
              email: email.trim().toLowerCase(),
              purpose: 'registration',
            }),
          });

          const smsData = (await smsRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            code?: string;
            cooldownSeconds?: number;
            message?: string;
          };

          if (!smsRes.ok || !smsData.ok) {
            if (smsData.code === 'SMS_PROVIDER_NOT_CONFIGURED') {
              smsSkipped = true;
            } else {
              setError(
                smsData.error || 'Failed to dispatch SMS verification code. Please try again.'
              );
              return;
            }
          } else {
            setMode('verify_phone');
            setSmsOtpCooldown(smsData.cooldownSeconds || 60);
            setOtpDigits(['', '', '', '', '', '']);
            setInfo(`A 6-digit verification code has been sent to ${phone}. Please enter it to complete your account.`);
            return;
          }
        } catch {
          smsSkipped = true;
        }

        if (smsSkipped) {
          try {
            await completeCustomerRegistration();
            return;
          } catch (err: any) {
            setError(classifyAuthError(err).message || 'Account creation failed. Please try again.');
            return;
          }
        }
      }

      // 6. Verify SMS OTP for phone verification, then complete account creation
      if (mode === 'verify_phone') {
        const enteredOtp = otpDigits.join('');
        if (enteredOtp.length !== 6) {
          setError('Please enter all 6 digits of your SMS verification code.');
          return;
        }

        const smsVerifyRes = await fetch('/api/auth/sms/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: phone.trim(),
            otp: enteredOtp,
            purpose: 'registration',
          }),
        });

        const smsVerifyData = (await smsVerifyRes.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
        };

        if (!smsVerifyRes.ok || !smsVerifyData.ok) {
          setError(
            smsVerifyData.error || 'Invalid SMS verification code. Please check and try again.'
          );
          return;
        }

        // SMS OTP verified. Complete account creation.
        await completeCustomerRegistration();
        return;
      }

      // ========================================================================
      // BUSINESS OWNER DUAL-OTP REGISTRATION: Step 1 — Create server session + send email OTP
      // ========================================================================
      if (mode === 'register_bo') {
        if (!fullName.trim()) {
          setError('Please enter your full name.');
          return;
        }
        if (!phone.trim()) {
          setError('Please enter your mobile number.');
          return;
        }
        const cleanEmailBo = email.trim().toLowerCase();
        if (!cleanEmailBo || !cleanEmailBo.includes('@') || !cleanEmailBo.includes('.')) {
          setError('Please enter a valid email address.');
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters long.');
          return;
        }

        setBusy(true);
        setError(null);

        try {
          // 1. Create server-authoritative BO registration session
          const sessionRes = await fetch('/api/auth/business-owner/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: cleanEmailBo,
              phone: phone.trim(),
              fullName: fullName.trim(),
            }),
          });

          const sessionData = (await sessionRes.json().catch(() => ({}))) as {
            ok?: boolean;
            registrationSessionId?: string;
            error?: string;
          };

          if (!sessionRes.ok || !sessionData.ok || !sessionData.registrationSessionId) {
            setError(sessionData.error || 'Failed to create registration session. Please try again.');
            setBusy(false);
            return;
          }

          setBoRegistrationSessionId(sessionData.registrationSessionId);

          // 2. Send email OTP bound to this session
          const otpRes = await fetch('/api/auth/otp/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: cleanEmailBo,
              fullName: fullName.trim(),
              phone: phone.trim(),
              registrationSessionId: sessionData.registrationSessionId,
              purpose: 'registration',
            }),
          });

          const otpData = (await otpRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            cooldownSeconds?: number;
            message?: string;
          };

          if (!otpRes.ok || !otpData.ok) {
            setError(
              otpRes.status === 503 || otpData.error === EMAIL_DELIVERY_UNAVAILABLE_MESSAGE
                ? EMAIL_DELIVERY_UNAVAILABLE_MESSAGE
                : otpData.error || 'Failed to dispatch email verification code. Please try again.'
            );
            setBusy(false);
            return;
          }

          setBoEmailOtpSent(true);
          setOtpCooldown(otpData.cooldownSeconds || 60);
          setMode('verify_bo_email');
          setOtpDigits(['', '', '', '', '', '']);
          setInfo(`A 6-digit verification code has been dispatched to ${cleanEmailBo}.`);
        } catch {
          setError('Registration session could not be created. Please try again.');
        } finally {
          setBusy(false);
        }
        return;
      }

      // ========================================================================
      // BUSINESS OWNER DUAL-OTP REGISTRATION: Step 2 — Verify email OTP + send SMS OTP
      // ========================================================================
      if (mode === 'verify_bo_email') {
        const enteredOtp = otpDigits.join('');
        if (enteredOtp.length !== 6) {
          setError('Please enter all 6 digits of your email verification code.');
          return;
        }
        if (!boRegistrationSessionId) {
          setError('Registration session is missing. Please start over.');
          return;
        }

        setBusy(true);
        setError(null);

        try {
          const verifyRes = await fetch('/api/auth/otp/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: email.trim().toLowerCase(),
              otp: enteredOtp,
              purpose: 'registration',
              password,
            }),
          });

          const verifyData = (await verifyRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            profile?: any;
          };

          if (!verifyRes.ok || !verifyData.ok) {
            setError(
              verifyRes.status === 503
                ? 'Verification service is temporarily unavailable. Please try again later.'
                : verifyData.error || 'Invalid email verification code. Please check and try again.'
            );
            setBusy(false);
            return;
          }

          // Email OTP verified on this session. Now send SMS OTP bound to same session.
          const smsRes = await fetch('/api/auth/sms/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone: phone.trim(),
              fullName: fullName.trim(),
              email: email.trim().toLowerCase(),
              registrationSessionId: boRegistrationSessionId,
              purpose: 'bo_registration',
            }),
          });

          const smsData = (await smsRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            cooldownSeconds?: number;
            message?: string;
            registrationSessionId?: string;
          };

          if (!smsRes.ok || !smsData.ok) {
            setError(smsData.error || 'Failed to dispatch SMS verification code. Please try again.');
            setBusy(false);
            return;
          }

          setBoSmsOtpSent(true);
          setSmsOtpCooldown(smsData.cooldownSeconds || 60);
          setMode('verify_bo_sms');
          setOtpDigits(['', '', '', '', '', '']);
          setInfo(`A 6-digit verification code has been sent to ${phone}. Please enter it to complete Business Owner registration.`);
        } catch {
          setError('Email verification could not be completed. Please try again.');
        } finally {
          setBusy(false);
        }
        return;
      }

      // ========================================================================
      // BUSINESS OWNER DUAL-OTP REGISTRATION: Step 3 — Verify SMS OTP + call bo-register
      // ========================================================================
      if (mode === 'verify_bo_sms') {
        const enteredOtp = otpDigits.join('');
        if (enteredOtp.length !== 6) {
          setError('Please enter all 6 digits of your SMS verification code.');
          return;
        }
        if (!boRegistrationSessionId) {
          setError('Registration session is missing. Please start over.');
          return;
        }

        setBusy(true);
        setError(null);

        try {
          const smsVerifyRes = await fetch('/api/auth/sms/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone: phone.trim(),
              otp: enteredOtp,
              registrationSessionId: boRegistrationSessionId,
              purpose: 'bo_registration',
            }),
          });

          const smsVerifyData = (await smsVerifyRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
          };

          if (!smsVerifyRes.ok || !smsVerifyData.ok) {
            setError(
              smsVerifyData.error || 'Invalid SMS verification code. Please check and try again.'
            );
            setBusy(false);
            return;
          }

          // Both OTPs verified on the same session. Complete BO registration.
          const registerRes = await fetch('/api/auth/business-owner/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: email.trim().toLowerCase(),
              phone: phone.trim(),
              password,
              fullName: fullName.trim(),
              emailOtp: otpDigits.join(''),
              smsOtp: enteredOtp,
              registrationSessionId: boRegistrationSessionId,
            }),
          });

          const registerData = (await registerRes.json().catch(() => ({}))) as {
            ok?: boolean;
            activated?: boolean;
            error?: string;
            user?: any;
            code?: string;
          };

          if (!registerRes.ok || !registerData.ok) {
            setError(
              registerData.error || `Business Owner registration failed (${registerRes.status}). Please try again.`
            );
            setBusy(false);
            return;
          }

          // Success only after backend confirms registration
          const profile: UserProfile = {
            id: registerData.user?.id || '',
            email: registerData.user?.email || email.trim().toLowerCase(),
            full_name: registerData.user?.fullName || fullName.trim(),
            phone: registerData.user?.phone || phone.trim(),
            role: registerData.user?.role || 'business_owner',
            status: 'active',
            email_verified: true,
            created_at: new Date().toISOString(),
          };

          authService.setCurrentUser(profile);
          onSuccess(profile);
          onClose();
          return;
        } catch {
          setError('Business Owner registration could not be completed. Please try again.');
        } finally {
          setBusy(false);
        }
        return;
      }

      // 5. Sign In
      const client = await initSupabaseClient();
      if (!client) {
        // Never accept an offline local identity: every authenticated customer
        // endpoint requires a verified Supabase session.
        throw new Error('Sign in service is unavailable. Please try again later.');
      }

      const { data: signInData, error: signInError } = await client.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signInError) throw signInError;

      const directSession = signInData?.session ?? null;
      let session: any = directSession;
      if (!session?.user) {
        const { data: sessionData } = await client.auth.getSession();
        session = sessionData.session ?? null;
      }
      if (!session?.user) {
        throw new Error('Your secure session could not be created. Please sign in again.');
      }

      const { data: profileRow } = await client
        .from('profiles')
        .select('id, full_name, role, created_at')
        .eq('id', session.user.id)
        .single();

      const role = (profileRow?.role as UserRole) || defaultRole || 'customer';
      const profileName = String(
        profileRow?.full_name || session.user.user_metadata?.full_name || fullName || 'Customer'
      );

      const profile: UserProfile = {
        id: session.user.id,
        email: session.user.email || email.trim().toLowerCase(),
        full_name: profileName,
        phone: String(session.user.user_metadata?.phone || phone || ''),
        role,
        status: 'active',
        email_verified: Boolean(session.user.email_confirmed_at),
        created_at: profileRow?.created_at || session.user.created_at || new Date().toISOString(),
      };

      authService.setCurrentUser(profile);
      onSuccess(profile);
      onClose();
    } catch (err: unknown) {
      // Never render raw Supabase/provider error messages to the user.
      // Map known error categories to safe, user-friendly messages.
      const safeError = classifyAuthError(err);
      setError(safeError.message);
      const errKeys = err && typeof err === 'object' ? Object.keys(err) : typeof err;
      console.warn(
        '[AuthModal] Sign-in failed:',
        safeError.log || 'no-log',
        '| keys:',
        errKeys,
        '| type:',
        typeof err
      );
    } finally {
      setBusy(false);
    }
  };

  // Complete customer registration after all verifications (email OTP, plus SMS OTP when provider is configured).
  // Creates the Supabase identity server-side via the verified OTP flow, then signs in client-side.
  const completeCustomerRegistration = async (): Promise<void> => {
    const client = await initSupabaseClient();
    if (!client) {
      throw new Error('Account service is unavailable. Please try again later.');
    }

    const { error: signInError } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (signInError) {
      throw new Error('Your secure session could not be created. Please sign in again.');
    }

    const { data: sessionData } = await client.auth.getSession();
    const activeSession = sessionData.session;
    if (!activeSession?.user?.id) {
      throw new Error('Your secure session could not be created. Please sign in again.');
    }
    const supabaseUserId = activeSession.user.id;

    // Server-verified role only. A client-selected default is a preference,
    // never a grant; privileged roles are assigned server-side after review.
    const role: UserRole = 'customer';
    const profile: UserProfile = {
      id: supabaseUserId,
      email: email.trim().toLowerCase(),
      full_name: fullName.trim() || 'Customer',
      phone: phone.trim(),
      role,
      status: 'active',
      email_verified: true,
      created_at: new Date().toISOString(),
    };

    authService.setCurrentUser(profile);
    onSuccess(profile);
    onClose();
  };

  const heading =
    mode === 'verify_otp'
      ? 'Verify Your Email'
      : mode === 'verify_phone'
        ? 'Verify Your Mobile'
        : mode === 'verify_bo_email'
          ? 'Verify Business Owner Email'
          : mode === 'verify_bo_sms'
            ? 'Verify Business Owner Mobile'
            : mode === 'verify_reset_otp'
              ? 'Reset Your Password'
              : mode === 'register_bo'
              ? 'Register as Business Owner'
              : mode === 'register'
                ? 'Create Your Account'
                : mode === 'forgot'
                  ? 'Recover Your Password'
                  : mode === 'reset_password'
                    ? 'Set New Password'
                    : 'Welcome Back';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        id="vv-auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vv-auth-modal-heading"
        className="max-h-[92vh] w-full max-w-md overflow-y-auto bg-[#0E0E16] border border-[#2B2B3C] rounded-2xl p-6 shadow-2xl relative text-xs"
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#1E1E2C] mb-4">
          <div className="flex items-center gap-3">
            <VijayVisualsLogo variant="icon" size="sm" mode="dark" />
            <div>
              <h3 id="vv-auth-modal-heading" className="font-luxury font-bold text-white text-base">{heading}</h3>
              <p className="text-[11px] text-[#868698]">Secure Vijay Visuals Account</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center text-[#848496] hover:text-white"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded bg-[#2D1418] border border-[#E53E3E]/50 text-[#FFBDBD] text-xs space-y-2">
            <p>{error}</p>
            {mode === 'reset_password' && (recoveryLinkInvalid || error.toLowerCase().includes('expired') || error.toLowerCase().includes('invalid') || error.toLowerCase().includes('new reset link')) && (
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="inline-flex items-center justify-center rounded-md bg-[#DFBA5A] px-3 py-1.5 text-[11px] font-bold text-[#0A0A0E] hover:bg-[#ECC86A]"
              >
                Request New Reset Link
              </button>
            )}
          </div>
        )}
        {info && (
          <div className="mb-4 p-3 rounded bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* 6-DIGIT EMAIL OTP VERIFICATION SCREEN */}
        {mode === 'verify_otp' ? (
          <div className="space-y-4 py-2">
            <div className="text-center">
              <div className="inline-flex p-3 rounded-full bg-[#DFBA5A]/10 border border-[#DFBA5A]/30 mb-2">
                <ShieldCheck className="w-6 h-6 text-[#DFBA5A]" />
              </div>
              <p className="text-xs text-[#CCCCCC] leading-relaxed">
                Enter the 6-digit verification code dispatched to:
              </p>
              <p className="text-xs font-bold text-white mt-0.5">{email}</p>
            </div>

            {/* 6 Distinct OTP Input Cells */}
            <div className="no-scrollbar flex max-w-full justify-center gap-1.5 overflow-x-auto py-2 sm:gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputsRef.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="h-12 w-10 shrink-0 text-center text-xl font-bold bg-[#14141E] border border-[#2B2B3C] focus:border-[#DFBA5A] focus:ring-1 focus:ring-[#DFBA5A] rounded-lg text-white font-mono transition-all sm:h-13 sm:w-11"
                  required
                />
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="flex items-center gap-1 text-[#868698] hover:text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Edit details
              </button>

              <div>
                {otpCooldown > 0 ? (
                  <span className="text-[#868698]">
                    Resend in <strong className="text-[#DFBA5A]">{otpCooldown}s</strong>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={busy}
                    className="flex items-center gap-1 text-[#DFBA5A] font-semibold hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Resend Code
                  </button>
                )}
              </div>
            </div>

            <button
              disabled={busy || otpDigits.join('').length !== 6}
              type="submit"
              className="w-full mt-4 py-2.5 rounded-lg bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] text-[#0A0A0E] text-xs font-bold uppercase tracking-wider disabled:opacity-50"
            >
              {busy ? 'Verifying Code…' : 'Verify & Complete Account'}
            </button>
          </div>
        ) : mode === 'verify_bo_email' ? (
          <div className="space-y-4 py-2">
            <div className="text-center">
              <div className="inline-flex p-3 rounded-full bg-[#DFBA5A]/10 border border-[#DFBA5A]/30 mb-2">
                <ShieldCheck className="w-6 h-6 text-[#DFBA5A]" />
              </div>
              <p className="text-xs text-[#CCCCCC] leading-relaxed">
                Enter the 6-digit email verification code dispatched to:
              </p>
              <p className="text-xs font-bold text-white mt-0.5">{email}</p>
            </div>

            <div className="no-scrollbar flex max-w-full justify-center gap-1.5 overflow-x-auto py-2 sm:gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputsRef.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="h-12 w-10 shrink-0 text-center text-xl font-bold bg-[#14141E] border border-[#2B2B3C] focus:border-[#DFBA5A] focus:ring-1 focus:ring-[#DFBA5A] rounded-lg text-white font-mono transition-all sm:h-13 sm:w-11"
                  required
                />
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <button
                type="button"
                onClick={() => switchMode('register_bo')}
                className="flex items-center gap-1 text-[#868698] hover:text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Edit details
              </button>

              <div>
                {otpCooldown > 0 ? (
                  <span className="text-[#868698]">
                    Resend in <strong className="text-[#DFBA5A]">{otpCooldown}s</strong>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={busy}
                    className="flex items-center gap-1 text-[#DFBA5A] font-semibold hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Resend Code
                  </button>
                )}
              </div>
            </div>

            <button
              disabled={busy || otpDigits.join('').length !== 6}
              type="submit"
              className="w-full mt-4 py-2.5 rounded-lg bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] text-[#0A0A0E] text-xs font-bold uppercase tracking-wider disabled:opacity-50"
            >
              {busy ? 'Verifying Code…' : 'Verify Email'}
            </button>
          </div>
        ) : mode === 'verify_phone' || mode === 'verify_bo_sms' ? (
          <div className="space-y-4 py-2">
            <div className="text-center">
              <div className="inline-flex p-3 rounded-full bg-[#DFBA5A]/10 border border-[#DFBA5A]/30 mb-2">
                <ShieldCheck className="w-6 h-6 text-[#DFBA5A]" />
              </div>
              <p className="text-xs text-[#CCCCCC] leading-relaxed">
                {mode === 'verify_bo_sms'
                  ? 'Enter the 6-digit SMS verification code dispatched to your mobile:'
                  : 'Enter the 6-digit verification code dispatched to your mobile:'}
              </p>
              <p className="text-xs font-bold text-white mt-0.5">{phone}</p>
            </div>

            <div className="no-scrollbar flex max-w-full justify-center gap-1.5 overflow-x-auto py-2 sm:gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputsRef.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="h-12 w-10 shrink-0 text-center text-xl font-bold bg-[#14141E] border border-[#2B2B3C] focus:border-[#DFBA5A] focus:ring-1 focus:ring-[#DFBA5A] rounded-lg text-white font-mono transition-all sm:h-13 sm:w-11"
                  required
                />
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1">
              {mode === 'verify_bo_sms' ? (
                <button
                  type="button"
                  onClick={() => switchMode('verify_bo_email')}
                  className="flex items-center gap-1 text-[#868698] hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('verify_otp')}
                  className="flex items-center gap-1 text-[#868698] hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
              )}

              <div>
                {smsOtpCooldown > 0 ? (
                  <span className="text-[#868698]">
                    Resend in <strong className="text-[#DFBA5A]">{smsOtpCooldown}s</strong>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendSmsOtp}
                    disabled={busy}
                    className="flex items-center gap-1 text-[#DFBA5A] font-semibold hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Resend Code
                  </button>
                )}
              </div>
            </div>

            <button
              disabled={busy || otpDigits.join('').length !== 6}
              type="submit"
              className="w-full mt-4 py-2.5 rounded-lg bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] text-[#0A0A0E] text-xs font-bold uppercase tracking-wider disabled:opacity-50"
            >
              {busy ? 'Verifying Code…' : mode === 'verify_bo_sms' ? 'Verify Mobile' : 'Verify & Complete Account'}
            </button>
          </div>
        ) : mode === 'verify_reset_otp' ? (
          <div className="space-y-4 py-2">
            <div className="text-center">
              <div className="inline-flex p-3 rounded-full bg-[#DFBA5A]/10 border border-[#DFBA5A]/30 mb-2">
                <ShieldCheck className="w-6 h-6 text-[#DFBA5A]" />
              </div>
              <p className="text-xs text-[#CCCCCC] leading-relaxed">
                Enter the 6-digit reset code dispatched to:
              </p>
              <p className="text-xs font-bold text-white mt-0.5">{email}</p>
            </div>

            <div className="no-scrollbar flex max-w-full justify-center gap-1.5 overflow-x-auto py-2 sm:gap-2">
              {resetOtpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    resetOtpInputsRef.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => {
                    const digit = e.target.value.replace(/\D/g, '').slice(-1);
                    const nextDigits = [...resetOtpDigits];
                    nextDigits[idx] = digit;
                    setResetOtpDigits(nextDigits);
                    setError(null);
                    if (digit && idx < 5) {
                      resetOtpInputsRef.current[idx + 1]?.focus();
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !resetOtpDigits[idx] && idx > 0) {
                      resetOtpInputsRef.current[idx - 1]?.focus();
                    }
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                    if (!pasteData) return;
                    const nextDigits = [...resetOtpDigits];
                    for (let i = 0; i < 6; i++) {
                      nextDigits[i] = pasteData[i] || '';
                    }
                    setResetOtpDigits(nextDigits);
                    const focusIdx = Math.min(pasteData.length, 5);
                    resetOtpInputsRef.current[focusIdx]?.focus();
                  }}
                  className="h-12 w-10 shrink-0 text-center text-xl font-bold bg-[#14141E] border border-[#2B2B3C] focus:border-[#DFBA5A] focus:ring-1 focus:ring-[#DFBA5A] rounded-lg text-white font-mono transition-all sm:h-13 sm:w-11"
                  required
                />
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="flex items-center gap-1 text-[#868698] hover:text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>

              <div>
                {resetOtpCooldown > 0 ? (
                  <span className="text-[#868698]">
                    Resend in <strong className="text-[#DFBA5A]">{resetOtpCooldown}s</strong>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendResetOtp}
                    disabled={busy}
                    className="flex items-center gap-1 text-[#DFBA5A] font-semibold hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Resend Code
                  </button>
                )}
              </div>
            </div>

            <button
              disabled={busy || resetOtpDigits.join('').length !== 6}
              type="submit"
              className="w-full mt-4 py-2.5 rounded-lg bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] text-[#0A0A0E] text-xs font-bold uppercase tracking-wider disabled:opacity-50"
            >
              {busy ? 'Verifying Code…' : 'Verify Reset Code'}
            </button>
          </div>
        ) : (
            <>
              {mode === 'register' && (
                <>
                  <label className="block text-[11px] text-[#B0B0C0]">
                    Full Name
                    <div className="relative mt-1">
                      <User className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                      <input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                        placeholder="Your name"
                      />
                    </div>
                  </label>
                  <label className="block text-[11px] text-[#B0B0C0]">
                    Mobile Number (optional)
                    <div className="relative mt-1">
                      <Phone className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                        placeholder="+91 mobile number"
                      />
                    </div>
                  </label>
                </>
              )}

              {mode === 'register_bo' && (
                <>
                  <p className="text-[11px] text-[#8E8EA2] mb-3">Business Owner registration requires dual email + mobile verification.</p>
                  <label className="block text-[11px] text-[#B0B0C0]">
                    Full Name
                    <div className="relative mt-1">
                      <User className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                      <input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                        placeholder="Your business owner name"
                      />
                    </div>
                  </label>
                  <label className="block text-[11px] text-[#B0B0C0]" htmlFor="auth-email-register">
                    Email Address
                    <div className="relative mt-1">
                      <Mail className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                      <input
                        id="auth-email-register"
                        required
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                        placeholder="you@domain.com"
                      />
                    </div>
                  </label>
                  <label className="block text-[11px] text-[#B0B0C0]">
                    Mobile Number
                    <div className="relative mt-1">
                      <Phone className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                      <input
                        required
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                        placeholder="+91 mobile number"
                      />
                    </div>
                  </label>
                  <label className="block text-[11px] text-[#B0B0C0]">
                    Password
                    <div className="relative mt-1">
                      <Lock className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                      <input
                        required
                        minLength={6}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-8 pr-12 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                        placeholder="At least 6 characters"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-2.5 text-[#606072] hover:text-white"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>
                </>
              )}

              {mode !== 'reset_password' && (
                <label className="block text-[11px] text-[#B0B0C0]" htmlFor="auth-email-signin">
                  Email Address
                  <div className="relative mt-1">
                    <Mail className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                    <input
                      id="auth-email-signin"
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                      placeholder="you@domain.com"
                    />
                  </div>
                </label>
              )}

              {(mode === 'signin' || mode === 'register' || mode === 'reset_password') && (
                <label className="block text-[11px] text-[#B0B0C0]">
                  {mode === 'reset_password' ? 'New Password' : 'Password'}
                  <div className="relative mt-1">
                    <Lock className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                    <input
                      required
                      minLength={6}
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-8 pr-12 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                      placeholder="At least 6 characters"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-[#606072] hover:text-white"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>
              )}

              {mode === 'reset_password' && (
                <label className="block text-[11px] text-[#B0B0C0]">
                  Confirm New Password
                  <div className="relative mt-1">
                    <KeyRound className="w-3.5 h-3.5 text-[#606072] absolute left-2.5 top-2.5" />
                    <input
                      required
                      minLength={6}
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full pl-8 pr-12 py-2 rounded bg-[#14141E] border border-[#262636] text-white"
                      placeholder="Re-enter new password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-2.5 text-[#606072] hover:text-white"
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>
              )}

              {mode === 'signin' && (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[11px] text-[#DFBA5A] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {mode === 'forgot' && (
                <div className="mt-2 text-[11px] text-[#8E8EA2]">
                  <p>We'll send a 6-digit reset code to your email. Codes expire in 10 minutes.</p>
                  <p>Where email OTP is unavailable, a secure recovery link is emailed directly instead.</p>
                  <p>Check your spam/junk folder if you don't see the email.</p>
                </div>
              )}

              <button
                disabled={busy || (mode === 'forgot' && (resetCooldown > 0 || hourlyRemainingSeconds > 0))}
                type="submit"
                className="w-full mt-2 py-2.5 rounded-lg bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] text-[#0A0A0E] text-xs font-bold uppercase tracking-wider disabled:opacity-60"
              >
                {busy
                  ? 'Please wait…'
                  : mode === 'register'
                    ? 'Send 6-Digit Verification Code'
                    : mode === 'forgot'
                      ? hourlyRemainingSeconds > 0
                        ? `Hourly limit: ${hourlyRemainingSeconds}s`
                        : resetCooldown > 0
                          ? `Resend in ${resetCooldown}s`
                          : 'Send Reset Code'
                      : mode === 'reset_password'
                        ? 'Update Password'
                        : 'Sign In'}
              </button>
            </>
          )}
        </form>

        <div className="mt-4 pt-3 border-t border-[#1C1C28] text-center text-[11px] text-[#8C8C9E]">
          {mode === 'register' ? (
            <>
              Already registered?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-[#DFBA5A] hover:underline font-bold"
              >
                Sign In
              </button>
            </>
          ) : mode === 'register_bo' ? (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-[#DFBA5A] hover:underline font-bold"
              >
                Sign In
              </button>
            </>
          ) : mode === 'verify_otp' || mode === 'verify_bo_email' || mode === 'verify_reset_otp' ? (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-[#DFBA5A] hover:underline font-bold"
              >
                Sign In
              </button>
            </>
          ) : mode === 'forgot' || mode === 'reset_password' ? (
            <>
              Remembered your password?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-[#DFBA5A] hover:underline font-bold"
              >
                Back to Sign In
              </button>
            </>
          ) : (
            <>
              New to Vijay Visuals?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="text-[#DFBA5A] hover:underline font-bold"
              >
                Create Account
              </button>{' '}
              <span className="text-[#666678] mx-1">•</span>
              Register as{' '}
              <button
                type="button"
                onClick={() => switchMode('register_bo')}
                className="text-[#DFBA5A] hover:underline font-bold"
              >
                Business Owner
              </button>
            </>
          )}
        </div>
        <p className="mt-3 text-[10px] text-center text-[#666678]">
          Admin access is assigned securely by the platform administrator. Choosing an admin role in
          the browser is not permitted.
        </p>
      </div>
    </div>
  );
};
