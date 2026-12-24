import React, { useState, useEffect } from 'react';
import { ArrowRight, CheckCircle2, Mail, Lock, Phone, ShieldCheck, User, Zap } from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { AuthModal } from './auth/AuthModal';
import { useAuth } from '../hooks/useAuth';

interface LoginRegisterPageProps {
  lang: Lang;
  onNavigate: (view: string) => void;
}

export function LoginRegisterPage({ lang, onNavigate }: LoginRegisterPageProps) {
  const t = getI18n(lang);
  const [authOpen, setAuthOpen] = useState(true);
  const [authMode, setAuthMode] = useState<'signin' | 'register' | 'verify_otp' | 'register_bo' | 'verify_bo_email' | 'verify_bo_sms'>(() => {
    if (typeof window !== 'undefined') {
      const normalized = window.location.pathname.replace(/\/+$/, '');
      if (normalized === '/register') return 'register';
    }
    return 'signin';
  });
  const {
    supabaseUser,
    profile,
    isPlatformOwner,
    loading,
    authError,
    authModalOpen,
    authModalMode,
    handleSupabaseAuthSuccess,
  } = useAuth();
  const [signedInRole, setSignedInRole] = useState<string | null>(null);
  const recoveryFlowActive = authModalOpen && authModalMode === 'reset_password';

  // After login, wait for auth to settle and navigate to correct dashboard
  useEffect(() => {
    if (loading || authOpen || recoveryFlowActive) return;
    if (!supabaseUser && !profile) return;
    if (isPlatformOwner || signedInRole === 'platform_owner') {
      onNavigate('owner-dashboard');
    } else {
      onNavigate('customer-dashboard');
    }
  }, [loading, authOpen, recoveryFlowActive, supabaseUser, profile, signedInRole, isPlatformOwner, onNavigate]);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#060609] text-[#E8E8ED] flex flex-col items-center justify-center py-20 px-4 sm:px-6">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Home</span>
          </button>
          <div className="mt-6 flex items-center justify-center gap-2">
            <div className="w-10 h-10 rounded bg-[#D4AF37] flex items-center justify-center">
              <User className="w-5 h-5 text-[#08080A]" />
            </div>
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">Sign In to Vijay Visuals</h1>
          </div>
          <p className="text-sm text-[#8E8EA2] mt-3">
            Access your Customer Dashboard, manage your websites, and track your orders.
          </p>
        </div>

        <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8 shadow-[0_0_30px_rgba(212,175,55,0.15)]">
          {authError && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
              {authError}
            </div>
          )}
          <AuthModal
            isOpen={authOpen && !recoveryFlowActive}
            initialMode={authMode}
            onClose={() => setAuthOpen(false)}
            onSuccess={async (sbUser) => {
              const outcome = await handleSupabaseAuthSuccess(sbUser);
              setSignedInRole(outcome.isPlatformOwner ? 'platform_owner' : sbUser.role);
              setAuthOpen(false);
            }}
          />
        </div>

        <div className="mt-8 rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
          <h3 className="text-sm font-bold text-white mb-4">Why Create an Account?</h3>
          <ul className="space-y-3 text-sm text-[#B8B8C8]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Manage your purchased websites and packages</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Track orders and payment history</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Submit and track support tickets</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Edit your website before publishing</span>
            </li>
          </ul>
        </div>

        <div className="mt-6 text-center">
          <p className="text-xs text-[#6B6B84]">
            Email OTP verification only — no SMS code is required to register or verify your customer account.
          </p>
        </div>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => { setAuthMode('register_bo'); setAuthOpen(true); }}
            className="w-full py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#0A0A0F] text-[#D4AF37] text-xs font-semibold hover:bg-[#D4AF37]/10 hover:text-white transition-colors"
          >
            Register as Business Owner
          </button>
          <p className="text-[10px] text-[#6B6B84] mt-1">
            Requires dual email + mobile verification. Account activated only after both OTPs are verified.
          </p>
        </div>
      </div>
    </div>
  );
}
