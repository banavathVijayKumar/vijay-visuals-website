// ============================================================================
// src/components/security/AccessDenied.tsx
// Access-denied page shown when a user attempts an unauthorized route.
// Never reveals another user's private information.
// ============================================================================

import React from 'react';
import { AlertTriangle, Shield, ArrowLeft, LogOut } from 'lucide-react';

interface AccessDeniedProps {
  lang?: string;
  reason?: 'cross_tenant' | 'insufficient_permission' | 'wrong_account_type' | 'unauthenticated' | 'suspended';
  onGoHome?: () => void;
  onLogout?: () => void;
}

type ReasonKey = 'cross_tenant' | 'insufficient_permission' | 'wrong_account_type' | 'unauthenticated' | 'suspended';
interface ReasonEntry { title: string; message: string; }
const REASON_MESSAGES: Record<string, Record<ReasonKey, ReasonEntry>> = {
  en: {
    cross_tenant: {
      title: 'Access Denied',
      message: 'You do not have permission to access this business account. Each Business Owner account is completely isolated.',
    },
    insufficient_permission: {
      title: 'Insufficient Permission',
      message: 'Your staff account does not have the required permission for this operation. Please contact the Business Owner.',
    },
    wrong_account_type: {
      title: 'Wrong Account Type',
      message: 'This area is for Business Owner accounts only. Store Customer accounts cannot access Business Owner dashboards.',
    },
    unauthenticated: {
      title: 'Authentication Required',
      message: 'Please sign in to access this page.',
    },
    suspended: {
      title: 'Account Suspended',
      message: 'Your account has been suspended. Please contact platform support.',
    },
  },
};

export function AccessDenied({
  lang = 'en',
  reason = 'cross_tenant',
  onGoHome,
  onLogout,
}: AccessDeniedProps) {
  const messages = REASON_MESSAGES[lang] || REASON_MESSAGES.en;
  const msg = messages[reason] || messages.cross_tenant;

  return (
    <div className="min-h-screen bg-[#08080A] text-[#E8E8ED] flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full text-center">
        <div className="w-16 h-16 rounded-full bg-[#2E1A1A] border border-[#4A1A1A] flex items-center justify-center mx-auto mb-6 text-[#F8AFAF]">
          <Shield className="w-8 h-8" />
        </div>

        <AlertTriangle className="w-6 h-6 text-[#EF4444] mb-4" />

        <h1 className="text-2xl font-bold text-[#E8E8ED] mb-2">{msg.title}</h1>
        <p className="text-[#8E8EA2] text-sm mb-8 leading-relaxed">{msg.message}</p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {onGoHome && (
            <button
              onClick={onGoHome}
              className="px-6 py-3 rounded-lg bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors"
            >
              <ArrowLeft className="w-4 h-4 mr-2" /> Go to Dashboard
            </button>
          )}
          {onLogout && (
            <button
              onClick={onLogout}
              className="px-6 py-3 rounded-lg border border-[#252534] bg-[#0E0E15] text-[#A7A7BA] font-semibold hover:text-[#E8E8ED] hover:border-[#3A3A4E] transition-colors"
            >
              <LogOut className="w-4 h-4 mr-2" /> Sign Out
            </button>
          )}
        </div>

        <p className="mt-8 text-xs text-[#6B6B80]">
          If you believe this is an error, please contact platform support with your account email.
        </p>
      </div>
    </div>
  );
}
