// ============================================================================
// src/components/customer/SellerGateway.tsx
// Seller KYC / payout account setup for customers who want to receive
// payments directly via Razorpay (Test Mode in Preview).
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle,
  CreditCard,
  FileText,
  User,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface SellerAccount {
  id: number;
  legalBusinessName: string;
  panNumber: string;
  gstin: string;
  bankAccountHolder: string;
  bankAccountLast4: string;
  ifscCode: string;
  razorpayAccountId: string;
  kycStatus: 'not_submitted' | 'pending_review' | 'verified' | 'rejected';
  platformCommissionPct: number;
  settlementHoldDays: number;
  routeEnabled: boolean;
  updatedAt?: string;
}

interface SellerGatewayProps {
  lang?: string;
  websiteId?: string;
}

export function SellerGateway({ lang = 'en', websiteId }: SellerGatewayProps) {
  const [account, setAccount] = useState<SellerAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [openForm, setOpenForm] = useState(false);

  const [formData, setFormData] = useState({
    legalBusinessName: '',
    panNumber: '',
    gstin: '',
    bankAccountHolder: '',
    bankAccountNumber: '',
    ifscCode: '',
  });

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: true; account: SellerAccount | null }>(
        `/api/customer/seller-account?websiteId=${encodeURIComponent(websiteId || '')}`
      );
      if (res.ok) {
        setAccount(res.account || null);
      } else {
        setError('Failed to load seller account.');
      }
    } catch {
      // Endpoint may not exist yet — that's OK in Preview
      setAccount(null);
    } finally {
      setLoading(false);
    }
  }, [websiteId]);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: true; account: SellerAccount }>(
        '/api/customer/seller-account',
        {
          method: 'POST',
          body: {
            websiteId,
            ...formData,
          },
        }
      );
      if (res.ok && res.account) {
        setAccount(res.account);
        setOpenForm(false);
      } else {
        setError('Failed to submit KYC details.');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to submit KYC details.');
    } finally {
      setSubmitting(false);
    }
  };

  const kycLabel = (s: string) => {
    switch (s) {
      case 'not_submitted': return 'Not Submitted';
      case 'pending_review': return 'Pending Review';
      case 'verified': return 'Verified';
      case 'rejected': return 'Rejected';
      default: return s;
    }
  };

  const kycColor = (s: string) => {
    switch (s) {
      case 'verified': return 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20';
      case 'pending_review': return 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/20';
      case 'rejected': return 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/20';
      default: return 'bg-[#6B6B80]/10 text-[#6B6B80] border-[#6B6B80]/20';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#E8E8ED]">Seller Payout Account</h2>
          <p className="text-[#8E8EA2] text-sm">
            Set up your KYC and bank details to receive customer payouts directly via Razorpay.
          </p>
        </div>
        {!account && (
          <button
            onClick={() => setOpenForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            <Banknote className="w-4 h-4" /> Set Up Payout Account
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-[#4A1A1A] bg-[#2E1A1A]/30 p-4 text-[#F8AFAF] text-sm">
          {error}
        </div>
      )}

      {account ? (
        <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            <div className="p-4 rounded-lg border border-[#1A1A24] bg-[#08080A]/50">
              <div className="text-xs text-[#6B6B80] uppercase mb-1">KYC Status</div>
              <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold ${kycColor(account.kycStatus)}`}>
                <CheckCircle className="w-3 h-3" />
                {kycLabel(account.kycStatus)}
              </span>
            </div>
            <div className="p-4 rounded-lg border border-[#1A1A24] bg-[#08080A]/50">
              <div className="text-xs text-[#6B6B80] uppercase mb-1">Platform Commission</div>
              <div className="text-lg font-bold text-[#E8E8ED]">{account.platformCommissionPct}%</div>
            </div>
            <div className="p-4 rounded-lg border border-[#1A1A24] bg-[#08080A]/50">
              <div className="text-xs text-[#6B6B80] uppercase mb-1">Settlement Hold</div>
              <div className="text-lg font-bold text-[#E8E8ED]">{account.settlementHoldDays} days</div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#6B6B80] uppercase mb-1">Legal Business Name</div>
                <div className="text-sm text-[#E8E8ED]">{account.legalBusinessName}</div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#6B6B80] uppercase mb-1">PAN Number</div>
                <div className="text-sm text-[#E8E8ED]">{account.panNumber}</div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#6B6B80] uppercase mb-1">GSTIN</div>
                <div className="text-sm text-[#E8E8ED]">{account.gstin || 'Not provided'}</div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#6B6B80] uppercase mb-1">Bank Account Holder</div>
                <div className="text-sm text-[#E8E8ED]">{account.bankAccountHolder}</div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#6B6B80] uppercase mb-1">Bank Account</div>
                <div className="text-sm text-[#E8E8ED]">•••• {account.bankAccountLast4}</div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#6B6B80] uppercase mb-1">IFSC Code</div>
                <div className="text-sm text-[#E8E8ED]">{account.ifscCode}</div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#6B6B80] uppercase mb-1">Razorpay Account</div>
                <div className="text-sm text-[#E8E8ED]">{account.razorpayAccountId || 'Linked pending verification'}</div>
              </div>
            </div>
          </div>

          {account.kycStatus === 'rejected' && (
            <div className="mt-4 rounded-lg border border-[#EF4444]/20 bg-[#2E1A1A]/30 p-4 text-[#FCA5A5] text-sm">
              <AlertTriangle className="w-4 h-4 mr-2" /> Your KYC submission was rejected. Please update your details and resubmit.
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-[#08080A]/50 border border-[#1A1A24] flex items-center justify-center mx-auto mb-4 text-[#6B6B80]">
              <User className="w-6 h-6" />
            </div>
          <h3 className="text-white font-semibold mb-2">No payout account set up</h3>
          <p className="text-[#8E8EA2] text-sm max-w-xs mx-auto mb-6">
            Complete KYC verification to enable direct payouts to your bank account via Razorpay.
          </p>
          <button
            onClick={() => setOpenForm(true)}
            className="px-6 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            Set Up Payout Account
          </button>
        </div>
      )}

      {openForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpenForm(false)} />
          <div className="relative w-full max-w-md bg-[#0E0E15] rounded-xl border border-[#252534] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-[#E8E8ED]">Set Up Payout Account</h3>
              <button onClick={() => setOpenForm(false)} className="rounded p-2 hover:bg-[#1A1A24] text-[#8E8EA2] hover:text-[#E8E8ED]">
                <span className="sr-only">Close</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs text-[#6B6B80] uppercase mb-1">Legal Business Name</label>
                <input
                  className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                  value={formData.legalBusinessName}
                  onChange={(e) => setFormData({ ...formData, legalBusinessName: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#6B6B80] uppercase mb-1">PAN Number</label>
                  <input
                    className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                    value={formData.panNumber}
                    onChange={(e) => setFormData({ ...formData, panNumber: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#6B6B80] uppercase mb-1">GSTIN</label>
                  <input
                    className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                    value={formData.gstin}
                    onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#6B6B80] uppercase mb-1">Bank Account Holder Name</label>
                <input
                  className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                  value={formData.bankAccountHolder}
                  onChange={(e) => setFormData({ ...formData, bankAccountHolder: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-[#6B6B80] uppercase mb-1">Bank Account Number</label>
                <input
                  className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                  value={formData.bankAccountNumber}
                  onChange={(e) => setFormData({ ...formData, bankAccountNumber: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-[#6B6B80] uppercase mb-1">IFSC Code</label>
                <input
                  className="w-full px-3 py-2 rounded bg-[#08080A] border border-[#1A1A24] text-[#E8E8ED] focus:border-[#D4AF37] outline-none"
                  value={formData.ifscCode}
                  onChange={(e) => setFormData({ ...formData, ifscCode: e.target.value })}
                  required
                />
              </div>
              <div className="pt-4 border-t border-[#1A1A24]">
                <p className="text-xs text-[#6B6B80] mb-3">
                  Payouts are processed via Razorpay Test Mode in Preview. Live payouts require Owner approval.
                </p>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setOpenForm(false)}
                    className="px-4 py-2 rounded bg-[#1A1A24] text-[#8E8EA2] hover:text-[#E8E8ED] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded bg-[#D4AF37] text-[#08080A] font-semibold disabled:opacity-50 hover:bg-[#ECC86A] transition-colors"
                  >
                    {submitting ? 'Submitting...' : 'Submit KYC'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
