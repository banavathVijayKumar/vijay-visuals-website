import React, { useCallback, useEffect, useState } from 'react';
import {
  Building,
  Calendar,
  Check,
  CreditCard,
  Download,
  FileSpreadsheet,
  Globe,
  Plug,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { fetchPaymentReadiness, isCheckoutEnabledForHost, DEFAULT_READINESS } from '../lib/paymentReadiness';
import {
  PACKAGE_CHECKOUT_BLOCKED_LABEL,
  PACKAGE_CHECKOUT_BLOCKED_NOTICE,
} from '../lib/packageCheckoutDisclosure';
import {
  formatRecordedAmountInr,
  maskPaymentReference,
} from '../lib/paymentDisplay';
import { RazorpayTestCheckout } from './RazorpayTestCheckout';
import { PLUGIN_CATALOG } from '../data/content';
import { DRAFT_REFUND_CANCELLATION_POLICY } from './PolicyView';
import {
  AppointmentRecord,
  CrmLeadRecord,
  FinanceRecordItem,
  PlatformPaymentRecord,
  PlatformPlanRecord,
  SellerPayoutAccountRecord,
  SellerTransferRecord,
  StaffAttendanceRecord,
  StaffMemberRecord,
  SupplierRecord,
  TenantPluginRecord,
  TenantRecord,
  WarehouseRecord,
} from '../types/platform';

export type OperationsTab = 'payments' | 'crm_bookings' | 'finance' | 'supply_hr' | 'plugins_dns';

interface OwnerOperationsSuiteProps {
  tenant: TenantRecord;
  staff: StaffMemberRecord[];
  activeSection: OperationsTab;
  onRefreshTenant: () => void;
  onNotify: (msg: string) => void;
}



export const OwnerOperationsSuite: React.FC<OwnerOperationsSuiteProps> = ({
  tenant,
  staff,
  activeSection,
  onRefreshTenant,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [paymentReadiness, setPaymentReadiness] = useState(DEFAULT_READINESS);
  const checkoutEnabled = isCheckoutEnabledForHost(paymentReadiness);
  const [refundPolicyApproval, setRefundPolicyApproval] = useState<{
    status: 'idle' | 'loading' | 'success' | 'error';
    approvalId?: string;
    policyHash?: string;
    message?: string;
  }>({ status: 'idle' });

  // Payments & Settlements State
  const [gatewayStatus, setGatewayStatus] = useState<{
    configured: boolean;
    mode: string;
    message: string;
    webhookConfigured: boolean;
  } | null>(null);
  const [plans, setPlans] = useState<PlatformPlanRecord[]>([]);
  const [platformPayments, setPlatformPayments] = useState<PlatformPaymentRecord[]>([]);
  const [sellerAccount, setSellerAccount] = useState<SellerPayoutAccountRecord | null>(null);
  const [transfers, setTransfers] = useState<SellerTransferRecord[]>([]);
  const [codSummary, setCodSummary] = useState({ codCollectedInr: 0, codPendingInr: 0 });
  const [kycLegalName, setKycLegalName] = useState(tenant.name);
  const [kycPan, setKycPan] = useState('');
  const [kycGstin, setKycGstin] = useState('');
  const [kycHolder, setKycHolder] = useState('');
  const [kycLast4, setKycLast4] = useState('');
  const [kycIfsc, setKycIfsc] = useState('');

  // CRM & Bookings State (Module 11 & 15)
  const [leads, setLeads] = useState<CrmLeadRecord[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadSource, setLeadSource] = useState('whatsapp');
  const [leadConsent, setLeadConsent] = useState(true);
  const [leadFollowup, setLeadFollowup] = useState('');

  // Finance & GST State (Module 12)
  const [financeRecords, setFinanceRecords] = useState<FinanceRecordItem[]>([]);
  const [financeSummary, setFinanceSummary] = useState({
    grossSalesInr: 0,
    totalExpensesInr: 0,
    totalCreditNotesInr: 0,
    netProfitEstimateInr: 0,
    inputGstInr: 0,
    estimatedOutputGstInr: 0,
  });
  const [finType, setFinType] = useState<'expense' | 'quotation' | 'credit_note'>('expense');
  const [finParty, setFinParty] = useState('');
  const [finCat, setFinCat] = useState('Operations');
  const [finAmount, setFinAmount] = useState(2500);
  const [finGstRate, setFinGstRate] = useState(18);
  const [finNotes, setFinNotes] = useState('');

  // Supply Chain & HR State (Module 13 & 14)
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [attendance, setAttendance] = useState<StaffAttendanceRecord[]>([]);
  const [whName, setWhName] = useState('');
  const [whCity, setWhCity] = useState('Hyderabad');
  const [whCap, setWhCap] = useState(1000);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [attStaffId, setAttStaffId] = useState<number>(staff[0]?.id || 0);
  const [attStatus, setAttStatus] = useState<'present' | 'absent' | 'leave' | 'half_day'>('present');
  const [attSalary, setAttSalary] = useState(0);

  // Plugins State (Module 21)
  const [installedPlugins, setInstalledPlugins] = useState<TenantPluginRecord[]>([]);
  const [pluginDraftConfig, setPluginDraftConfig] = useState<Record<string, string>>({});

  useEffect(() => {
    if (staff[0] && !attStaffId) setAttStaffId(staff[0].id);
  }, [staff, attStaffId]);

  useEffect(() => {
    fetchPaymentReadiness().then(setPaymentReadiness);
  }, []);

  const loadSectionData = useCallback(async () => {
    setLoading(true);
    setSectionError(null);
    try {
      if (activeSection === 'payments') {
        const [payoutRes, histRes, plansRes] = await Promise.all([
          apiFetch<{
            account: SellerPayoutAccountRecord | null;
            transfers: SellerTransferRecord[];
            codSummary: { codCollectedInr: number; codPendingInr: number };
            razorpay?: { configured: boolean; mode: string; message: string; webhookConfigured: boolean };
          }>(`/api/owner/tenants/${tenant.id}/payout-account`),
          apiFetch<{ payments: PlatformPaymentRecord[] }>('/api/payments/platform/history'),
          apiFetch<{ plans: PlatformPlanRecord[] }>('/api/plans'),
        ]);
        setSellerAccount(payoutRes.account);
        setTransfers(payoutRes.transfers);
        setCodSummary(payoutRes.codSummary);
        setGatewayStatus(payoutRes.razorpay || null);
        setPlatformPayments(histRes.payments);
        setPlans(plansRes.plans);
        if (payoutRes.account) {
          setKycLegalName(payoutRes.account.legalBusinessName);
          setKycPan(payoutRes.account.panNumber);
          setKycGstin(payoutRes.account.gstin);
          setKycHolder(payoutRes.account.bankAccountHolder);
          setKycLast4(payoutRes.account.bankAccountLast4);
          setKycIfsc(payoutRes.account.ifscCode);
        }
      } else if (activeSection === 'crm_bookings') {
        const [crmRes, apptRes] = await Promise.all([
          apiFetch<{ leads: CrmLeadRecord[] }>(`/api/owner/tenants/${tenant.id}/crm`),
          apiFetch<{ appointments: AppointmentRecord[] }>(`/api/owner/tenants/${tenant.id}/appointments`),
        ]);
        setLeads(crmRes.leads);
        setAppointments(apptRes.appointments);
      } else if (activeSection === 'finance') {
        const finRes = await apiFetch<{
          records: FinanceRecordItem[];
          summary: {
            totalSales?: number;
            totalExpenses?: number;
            netProfit?: number;
            gstPayable?: number;
            grossSalesInr?: number;
            totalExpensesInr?: number;
            totalCreditNotesInr?: number;
            netProfitEstimateInr?: number;
            inputGstInr?: number;
            estimatedOutputGstInr?: number;
          };
        }>(`/api/owner/tenants/${tenant.id}/finance`);
        const finSummary = finRes.summary || {};
        const finiteAmount = (value: unknown): number => {
          const amount = Number(value);
          return Number.isFinite(amount) ? amount : 0;
        };
        setFinanceRecords(finRes.records);
        setFinanceSummary({
          grossSalesInr: finiteAmount(finSummary.totalSales ?? finSummary.grossSalesInr),
          totalExpensesInr: finiteAmount(finSummary.totalExpenses ?? finSummary.totalExpensesInr),
          totalCreditNotesInr: finiteAmount(finSummary.totalCreditNotesInr),
          netProfitEstimateInr: finiteAmount(finSummary.netProfit ?? finSummary.netProfitEstimateInr),
          inputGstInr: finiteAmount(finSummary.inputGstInr),
          estimatedOutputGstInr: finiteAmount(finSummary.gstPayable ?? finSummary.estimatedOutputGstInr),
        });
      } else if (activeSection === 'supply_hr') {
        const supRes = await apiFetch<{
          warehouses: WarehouseRecord[];
          suppliers: SupplierRecord[];
          attendance: StaffAttendanceRecord[];
        }>(`/api/owner/tenants/${tenant.id}/supply-chain`);
        setWarehouses(supRes.warehouses);
        setSuppliers(supRes.suppliers);
        setAttendance(supRes.attendance);
      } else if (activeSection === 'plugins_dns') {
        const plugRes = await apiFetch<{ installed: TenantPluginRecord[] }>(
          `/api/owner/tenants/${tenant.id}/plugins`
        );
        setInstalledPlugins(plugRes.installed);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load operations module.';
      setSectionError(message);
      onNotify(message);
    } finally {
      setLoading(false);
    }
  }, [activeSection, tenant.id, onNotify]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  // Platform online checkout stays disabled until Razorpay Live activation
  // is confirmed and launch is explicitly approved.
  const handleBuyPlatformPlan = async (_plan: PlatformPlanRecord) => {
    onNotify('Razorpay online checkout is disabled until Live activation is confirmed and launch is approved.');
  };

  const handleSaveSellerKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/owner/tenants/${tenant.id}/payout-account`, {
        method: 'PUT',
        body: JSON.stringify({
          legalBusinessName: kycLegalName,
          panNumber: kycPan,
          gstin: kycGstin,
          bankAccountHolder: kycHolder,
          bankAccountLast4: kycLast4,
          ifscCode: kycIfsc,
        }),
      });
      onNotify('Seller bank details saved successfully.');
      loadSectionData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save KYC details.');
    }
  };

  const handleExportFinanceCsv = () => {
    const header = ['Reference', 'Type', 'Party', 'Category', 'Amount_INR', 'GST_Pct', 'GST_INR', 'Status', 'Date'];
    const rows = financeRecords.map((r) => [
      r.referenceNo,
      r.recordType,
      `"${String(r.partyName ?? '').replace(/"/g, '""')}"`,
      r.category,
      r.amountInr,
      r.gstRatePct,
      r.gstAmountInr,
      r.status,
      r.createdAt,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tenant.slug}-gst-finance-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Downloaded GST & Finance CSV report.');
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-8 text-center text-xs text-[#9E9EB2]">
        Loading {activeSection.replace('_', ' & ')} data from database...
      </div>
    );
  }

  if (sectionError) {
    return (
      <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-6 text-xs text-rose-300 space-y-3">
        <p className="font-semibold">{activeSection.replace('_', ' & ')} data could not be loaded.</p>
        <p className="text-[#C8B8B8]">{sectionError}</p>
        <button
          type="button"
          onClick={() => loadSectionData()}
          className="rounded-md border border-rose-400/40 px-3 py-1.5 text-rose-200 hover:bg-rose-950/40"
        >
          Retry
        </button>
      </div>
    );
  }

  // ==================== 1. PAYMENTS & SETTLEMENTS ====================
  if (activeSection === 'payments') {
    return (
      <div className="space-y-6">
        {/* Status Banner */}
        <div className="rounded-xl border border-[#2A2A38] bg-[#0D0D13] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#ECC86A] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Payment & Settlement Management</span>
            </p>
            <p className="text-xs text-[#A3A3B5] mt-1">
              {gatewayStatus?.message || 'Payment processing is currently disabled.'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`px-3 py-1 rounded border font-mono-tabular ${
                gatewayStatus?.configured
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-950/20 text-amber-300'
              }`}
            >
              Mode: {(gatewayStatus?.mode || 'razorpay').toUpperCase()}
            </span>
            <span className="px-3 py-1 rounded border border-[#2A2A38] text-[#B8B8C8]">
              Webhook: {gatewayStatus?.webhookConfigured ? 'Verified Secret Set' : 'Secret Pending'}
            </span>
          </div>
        </div>

        {/* Refund Policy Approval */}
        <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span>Owner Refund Policy Approval</span>
            </h3>
            <p className="text-[11px] text-[#8E8EA2] mt-1">
              Approve the current Refund, Cancellation &amp; Payment Policy to unblock Production Live checkout.
              Live payments remain blocked until this genuine Owner approval is recorded.
            </p>
          </div>

          <div className="rounded-lg border border-[#222230] bg-[#09090D] p-4 space-y-3">
            <p className="text-xs font-semibold text-white uppercase tracking-[0.1em]">
              Refund Policy Content (exact, server-hashed on approval)
            </p>
            <div className="rounded border border-[#1F1F2D] bg-[#060609] p-3 text-xs text-[#A3A3B5] overflow-x-auto whitespace-pre-wrap max-h-48 overflow-y-auto">
              {DRAFT_REFUND_CANCELLATION_POLICY.sections.map(
                (s: { heading: string; points: string[] }, si: number) => (
                  <React.Fragment key={si}>
                    <div className="font-semibold text-[#D4AF37]">{s.heading}</div>
                    {s.points.map((p: string, pi: number) => (
                      <div key={pi} className="ml-2">
                        • {p}
                      </div>
                    ))}
                  </React.Fragment>
                )
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#8E8EA2]">
              <span className="font-mono-tabular">
                {paymentReadiness.refundPolicyApproved
                  ? 'Approved'
                  : 'Not yet approved'}
              </span>
              {paymentReadiness.refundPolicyApproved && (
                <span className="px-2 py-0.5 rounded bg-emerald-950/30 border border-emerald-500/40 text-emerald-300 text-[10px]">
                  Active
                </span>
              )}
            </div>
            <button
              onClick={async () => {
                setRefundPolicyApproval({ status: 'loading' });
                try {
                  const policyContent = JSON.stringify(DRAFT_REFUND_CANCELLATION_POLICY, null, 2);
                  const res = await apiFetch<{
                    approvalId: string;
                    policyHash: string;
                    policyVersion: string;
                    approvedAt: string;
                    isReplay: boolean;
                    message: string;
                  }>('/api/owner/refund-policy/approve', {
                    method: 'POST',
                    body: JSON.stringify({
                      policyContent,
                      policyVersion: 'v1.0-20261217',
                      policyTitle: 'Refund, Cancellation & Payment Policy',
                    }),
                  });
                setRefundPolicyApproval({
                  status: 'success',
                  approvalId: res.approvalId,
                  policyHash: res.policyHash,
                  message: res.message,
                });
                setPaymentReadiness((prev) => ({ ...prev, refundPolicyApproved: true }));
                } catch (err: any) {
                  setRefundPolicyApproval({
                    status: 'error',
                    message: err?.message || 'Approval failed.',
                  });
                }
              }}
              disabled={refundPolicyApproval.status === 'loading'}
              className={`px-4 py-2 rounded border font-medium text-xs ${
                paymentReadiness.refundPolicyApproved
                  ? 'border-[#222230] bg-[#09090D] text-[#6B6B85] cursor-not-allowed'
                  : 'border-emerald-500/50 bg-emerald-950/20 hover:bg-emerald-950/40 text-emerald-300'
              }`}
            >
              {refundPolicyApproval.status === 'loading'
                ? 'Recording Approval...'
                : paymentReadiness.refundPolicyApproved
                  ? 'Already Approved'
                  : 'Approve Refund Policy'}
            </button>
          </div>

          {refundPolicyApproval.status === 'success' && (
            <div className="rounded border border-emerald-500/40 bg-emerald-950/20 p-3 space-y-1">
              <p className="text-xs font-semibold text-emerald-300">
                Approval Recorded
              </p>
              <p className="text-[10px] text-[#A3A3B5] font-mono-tabular">
                Approval ID: {refundPolicyApproval.approvalId}
              </p>
              <p className="text-[10px] text-[#A3A3B5] font-mono-tabular">
                Policy Hash: {refundPolicyApproval.policyHash}
              </p>
              <p className="text-[10px] text-[#A3A3B5]">{refundPolicyApproval.message}</p>
            </div>
          )}
          {refundPolicyApproval.status === 'error' && (
            <div className="rounded border border-red-500/40 bg-red-950/20 p-3 space-y-1">
              <p className="text-xs font-semibold text-red-300">Approval Failed</p>
              <p className="text-[10px] text-[#B06B6B]">{refundPolicyApproval.message}</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* System A: Vijay Visuals Platform Packages */}
          <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#D4AF37]" />
                <span>System A · Vijay Visuals Platform Upgrades</span>
              </h3>
              <p className="text-[11px] text-[#8E8EA2] mt-1">
                {!checkoutEnabled ? (
                  <>
                    <span className="font-semibold text-amber-300">{PACKAGE_CHECKOUT_BLOCKED_LABEL}. </span>
                    {PACKAGE_CHECKOUT_BLOCKED_NOTICE}
                  </>
                ) : (
                  'Preview platform checkout uses Razorpay Test Mode only. Licenses, PWA add-ons & AI credits remain pending until the verified server webhook.'
                )}
              </p>
            </div>
            <div className="space-y-2.5">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-3.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{p.name}</p>
                    <p className="text-[11px] text-[#8E8EA2]">
                      {formatRecordedAmountInr(p.priceInr)} · {p.billingCycle.replace('_', ' ')}
                      {p.includesPwa ? ' · Includes PWA' : ''}
                    </p>
                  </div>
                  <div className="w-full max-w-sm shrink-0">
                    <RazorpayTestCheckout
                      planCode={p.code}
                      itemName={p.name}
                      billingCycle={p.billingCycle === 'yearly' ? 'yearly' : 'monthly'}
                      purpose="platform_subscription"
                      websiteId={tenant.websiteId || undefined}
                      disabled={!checkoutEnabled || !p.priceInr || !tenant.websiteId}
                      disabledReason={
                        !checkoutEnabled
                          ? PACKAGE_CHECKOUT_BLOCKED_NOTICE
                          : !p.priceInr
                            ? 'Server-authoritative price is unavailable. Razorpay Test checkout is blocked.'
                            : !tenant.websiteId
                              ? 'Select or save a website draft with an active website ID before upgrading.'
                              : 'Razorpay Test checkout is unavailable in this state.'
                      }
                      onVerified={() =>
                        onNotify(
                          'Razorpay Test signature verified. Platform license activation remains pending until the verified server webhook; do not pay again.'
                        )
                      }
                    />
                  </div>
                </div>
              ))}
            </div>

            {platformPayments.length > 0 && (
              <div className="pt-3 border-t border-[#1E1E2B] space-y-2">
                <p className="text-xs font-semibold text-white">Verified Platform Receipts</p>
                {platformPayments.slice(0, 5).map((pp) => {
                  const rawPayment = pp as unknown as Record<string, unknown>;
                  const receiptLabel =
                    pp.receiptNumber ||
                    String(rawPayment.receipt || '') ||
                    'Receipt unavailable — data error';
                  const planLabel =
                    pp.planName || String(rawPayment.plan_name || '') || 'Plan unavailable — data error';
                  const amountLabel = formatRecordedAmountInr(
                    pp.amountInr ?? rawPayment.amount_inr
                  );
                  return (
                    <div key={pp.id} className="flex justify-between text-[11px] text-[#B8B8C8]">
                      <span>
                        {receiptLabel} · {planLabel}
                      </span>
                      <span className="font-mono-tabular text-[#ECC86A]">
                        {amountLabel} ({pp.status || 'status unavailable'})
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* System B: Seller Payouts & Razorpay Easy Split */}
          <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#D4AF37]" />
                <span>System B · Seller Payouts</span>
              </h3>
              <p className="text-[11px] text-[#8E8EA2] mt-1">
                Seller payouts are tracked in the database ledger. Automated payouts are currently disabled.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-3">
                <p className="text-[11px] text-[#8E8EA2]">Split Status</p>
                <p className="font-semibold text-amber-300 capitalize mt-0.5">
                  Pending Activation
                </p>
              </div>
              <div className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-3">
                <p className="text-[11px] text-[#8E8EA2]">COD Collected</p>
                <p className="font-semibold text-emerald-400 font-mono-tabular mt-0.5">
                  {formatRecordedAmountInr(codSummary.codCollectedInr)}
                </p>
              </div>
              <div className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-3">
                <p className="text-[11px] text-[#8E8EA2]">COD Pending</p>
                <p className="font-semibold text-amber-300 font-mono-tabular mt-0.5">
                  {formatRecordedAmountInr(codSummary.codPendingInr)}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSellerKyc} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={kycLegalName}
                  onChange={(e) => setKycLegalName(e.target.value)}
                  placeholder="Legal Business Name"
                  className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
                />
                <input
                  type="text"
                  value={kycPan}
                  onChange={(e) => setKycPan(e.target.value)}
                  placeholder="Business PAN (Required for Split)"
                  className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white uppercase"
                />
                <input
                  type="text"
                  value={kycGstin}
                  onChange={(e) => setKycGstin(e.target.value)}
                  placeholder="GSTIN (Optional)"
                  className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white uppercase"
                />
                <input
                  type="text"
                  required
                  value={kycHolder}
                  onChange={(e) => setKycHolder(e.target.value)}
                  placeholder="Bank Account Holder"
                  className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
                />
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={kycLast4}
                  onChange={(e) => setKycLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="Account Last 4 Digits"
                  className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white font-mono-tabular"
                />
                <input
                  type="text"
                  required
                  value={kycIfsc}
                  onChange={(e) => setKycIfsc(e.target.value.toUpperCase())}
                  placeholder="IFSC Code (e.g. HDFC0001234)"
                  className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white font-mono-tabular"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-md bg-gold-gradient text-[#08080A] font-semibold"
              >
                Submit Seller Bank Details
              </button>
            </form>

            {transfers.length > 0 && (
              <div className="pt-3 border-t border-[#1E1E2B] space-y-1.5 text-[11px]">
                <p className="font-semibold text-white">Seller Settlement Ledger</p>
                {transfers.slice(0, 5).map((tr) => (
                  <div key={tr.id} className="flex justify-between text-[#B8B8C8]">
                    <span>
                      Gross ₹{tr.grossAmountInr} · Fee ₹{tr.platformCommissionInr}
                    </span>
                    <span className="text-emerald-300 font-mono-tabular">
                      Net ₹{tr.sellerNetAmountInr} ({tr.status})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. CRM LEADS & SERVICE APPOINTMENTS ====================
  if (activeSection === 'crm_bookings') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CRM & Loyalty */}
        <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D4AF37]" />
            <span>CRM Leads, Loyalty & Marketing Consent</span>
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/owner/tenants/${tenant.id}/crm`, {
                  method: 'POST',
                  body: JSON.stringify({
                    name: leadName,
                    phone: leadPhone,
                    email: leadEmail,
                    source: leadSource,
                    marketingConsent: leadConsent,
                    nextFollowupDate: leadFollowup,
                  }),
                });
                setLeadName('');
                setLeadPhone('');
                setLeadEmail('');
                onNotify('CRM lead added.');
                loadSectionData();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to add lead.');
              }
            }}
            className="space-y-2.5 text-xs border-b border-[#1E1E2B] pb-4"
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="Customer / Lead Name"
                className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
              />
              <input
                type="text"
                required
                value={leadPhone}
                onChange={(e) => setLeadPhone(e.target.value)}
                placeholder="Phone Number"
                className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
              />
              <input
                type="email"
                value={leadEmail}
                onChange={(e) => setLeadEmail(e.target.value)}
                placeholder="Email (Optional)"
                className="rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
              />
              <select
                value={leadSource}
                onChange={(e) => setLeadSource(e.target.value)}
                className="rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-white"
              >
                <option value="website">Website Inquiry</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="referral">Referral Program</option>
                <option value="walk_in">Walk-in</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[#CFCFDA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={leadConsent}
                  onChange={(e) => setLeadConsent(e.target.checked)}
                  className="accent-[#D4AF37]"
                />
                <span>Explicit marketing consent obtained</span>
              </label>
              <input
                type="date"
                value={leadFollowup}
                onChange={(e) => setLeadFollowup(e.target.value)}
                className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1 text-white"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded bg-gold-gradient text-[#08080A] font-semibold">
              Add CRM Lead
            </button>
          </form>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
            {leads.length === 0 ? (
              <p className="text-[#8E8EA2]">No CRM leads yet. Add your first customer lead above.</p>
            ) : (
              leads.map((lead) => (
                <div key={lead.id} className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-3 space-y-2">
                  <div className="flex justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">{lead.name}</p>
                      <p className="text-[11px] text-[#8E8EA2]">
                        {lead.phone} · {lead.source} · Loyalty: {lead.loyaltyPoints} pts
                      </p>
                    </div>
                    <select
                      value={lead.stage}
                      onChange={async (e) => {
                        try {
                          await apiFetch(`/api/owner/crm/${lead.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ stage: e.target.value }),
                          });
                          loadSectionData();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Unable to update lead stage.');
                        }
                      }}
                      className="rounded border border-[#2A2A38] bg-[#101018] px-2 py-1 text-[11px] text-[#ECC86A]"
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="qualified">Qualified</option>
                      <option value="won">Won</option>
                      <option value="lost">Lost</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={lead.unsubscribed ? 'text-rose-300' : 'text-emerald-300'}>
                      {lead.unsubscribed ? 'Unsubscribed from marketing' : lead.marketingConsent ? 'Marketing consented' : 'Transactional only'}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch(`/api/owner/crm/${lead.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ loyaltyPoints: lead.loyaltyPoints + 50 }),
                            });
                            loadSectionData();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to update loyalty points.');
                          }
                        }}
                        className="text-[#ECC86A] hover:underline"
                      >
                        +50 Pts
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch(`/api/owner/crm/${lead.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ unsubscribed: !lead.unsubscribed }),
                            });
                            loadSectionData();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to update marketing consent.');
                          }
                        }}
                        className="text-[#A3A3B5] hover:text-white"
                      >
                        {lead.unsubscribed ? 'Re-enable' : 'Unsubscribe'}
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Service Appointments & Calendar */}
        <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#D4AF37]" />
            <span>Appointments & Service Bookings ({appointments.length})</span>
          </h3>
          <p className="text-[11px] text-[#8E8EA2]">
            Customers can book consultations, salon slots, studio shoots, or hotel stays directly on your live storefront at /site/{tenant.slug}.
          </p>
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1 text-xs">
            {appointments.length === 0 ? (
              <p className="text-[#8E8EA2]">No appointments booked yet.</p>
            ) : (
              appointments.map((ap) => (
                <div key={ap.id} className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-3.5 space-y-2">
                  <div className="flex justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">{ap.serviceName}</p>
                      <p className="text-[11px] text-[#A3A3B5]">
                        {ap.customerName} ({ap.customerPhone}) · {ap.bookingDate} at {ap.timeSlot}
                      </p>
                    </div>
                    <select
                      value={ap.status}
                      onChange={async (e) => {
                        try {
                          await apiFetch(`/api/owner/appointments/${ap.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: e.target.value }),
                          });
                          onNotify('Booking status updated.');
                          loadSectionData();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Unable to update booking status.');
                        }
                      }}
                      className="rounded border border-[#2A2A38] bg-[#101018] px-2 py-1 text-[11px] text-[#ECC86A]"
                    >
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                      <option value="no_show">No Show</option>
                    </select>
                  </div>
                  {ap.notes && <p className="text-[11px] text-[#8E8EA2]">{ap.notes}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 3. FINANCE, GST, QUOTATIONS & P&L ====================
  if (activeSection === 'finance') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-4">
            <p className="text-[#8E8EA2]">Gross Store Sales</p>
            <p className="text-lg font-bold text-white font-mono-tabular mt-1">
              {formatRecordedAmountInr(financeSummary.grossSalesInr)}
            </p>
          </div>
          <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-4">
            <p className="text-[#8E8EA2]">Recorded Expenses</p>
            <p className="text-lg font-bold text-amber-300 font-mono-tabular mt-1">
              {formatRecordedAmountInr(financeSummary.totalExpensesInr)}
            </p>
          </div>
          <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-4">
            <p className="text-[#8E8EA2]">Estimated Net Profit</p>
            <p className="text-lg font-bold text-emerald-400 font-mono-tabular mt-1">
              {formatRecordedAmountInr(financeSummary.netProfitEstimateInr)}
            </p>
          </div>
          <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-4">
            <p className="text-[#8E8EA2]">GST Output / Input</p>
            <p className="text-sm font-bold text-[#ECC86A] font-mono-tabular mt-1">
              {formatRecordedAmountInr(financeSummary.estimatedOutputGstInr)} / {formatRecordedAmountInr(financeSummary.inputGstInr)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/owner/tenants/${tenant.id}/finance`, {
                  method: 'POST',
                  body: JSON.stringify({
                    recordType: finType,
                    partyName: finParty,
                    category: finCat,
                    amountInr: Number(finAmount),
                    gstRatePct: Number(finGstRate),
                    notes: finNotes,
                  }),
                });
                setFinParty('');
                setFinNotes('');
                onNotify('GST finance entry saved.');
                loadSectionData();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to save entry.');
              }
            }}
            className="lg:col-span-5 rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#D4AF37]" />
              <span>Record Expense, Quotation or Credit Note</span>
            </h3>
            <select
              value={finType}
              onChange={(e) => setFinType(e.target.value as typeof finType)}
              className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
            >
              <option value="expense">Business Expense (Input GST)</option>
              <option value="quotation">Customer Quotation</option>
              <option value="credit_note">Credit Note / Return Adjustment</option>
            </select>
            <input
              type="text"
              required
              value={finParty}
              onChange={(e) => setFinParty(e.target.value)}
              placeholder="Vendor or Customer Name"
              className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={finCat}
                onChange={(e) => setFinCat(e.target.value)}
                placeholder="Category"
                className="rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-white"
              />
              <input
                type="number"
                required
                min={1}
                value={finAmount}
                onChange={(e) => setFinAmount(Number(e.target.value))}
                placeholder="Amount ₹"
                className="rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-white font-mono-tabular"
              />
              <select
                value={finGstRate}
                onChange={(e) => setFinGstRate(Number(e.target.value))}
                className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-2 text-white"
              >
                <option value={0}>0% GST</option>
                <option value={5}>5% GST</option>
                <option value={12}>12% GST</option>
                <option value={18}>18% GST</option>
                <option value={28}>28% GST</option>
              </select>
            </div>
            <input
              type="text"
              value={finNotes}
              onChange={(e) => setFinNotes(e.target.value)}
              placeholder="Invoice / HSN / Remarks"
              className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
            />
            <button type="submit" className="w-full py-2.5 rounded bg-gold-gradient text-[#08080A] font-semibold">
              Save GST Record
            </button>
            <p className="text-[11px] text-[#88889C]">
              Statutory notice: Validate GST rates, HSN codes, and filings with your Chartered Accountant per applicable Indian GST law.
            </p>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Financial Ledger ({financeRecords.length})</h3>
              <button
                type="button"
                onClick={handleExportFinanceCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#D4AF37]/40 text-xs text-[#ECC86A] hover:bg-[#19170E]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1 text-xs">
              {financeRecords.length === 0 ? (
                <p className="text-[#8E8EA2]">No finance entries recorded yet.</p>
              ) : (
                financeRecords.map((r) => (
                  <div key={r.id} className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-3 flex justify-between gap-3">
                    <div>
                      <p className="font-semibold text-white">
                        {r.referenceNo} · {r.partyName}
                      </p>
                      <p className="text-[11px] text-[#8E8EA2] capitalize">
                        {r.recordType.replace('_', ' ')} · {r.category} · GST {r.gstRatePct}% (₹{r.gstAmountInr})
                      </p>
                    </div>
                    <p className="font-mono-tabular font-semibold text-[#ECC86A]">
                      {formatRecordedAmountInr(r.amountInr)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 4. WAREHOUSES, SUPPLIERS & STAFF HR ====================
  if (activeSection === 'supply_hr') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
        {/* Warehouses */}
        <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Building className="w-4 h-4 text-[#D4AF37]" />
            <span>Warehouses ({warehouses.length})</span>
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/owner/tenants/${tenant.id}/warehouses`, {
                  method: 'POST',
                  body: JSON.stringify({ name: whName, city: whCity, capacityUnits: whCap }),
                });
                setWhName('');
                onNotify('Warehouse added.');
                loadSectionData();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to add warehouse.');
              }
            }}
            className="space-y-2"
          >
            <input
              type="text"
              required
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              placeholder="Warehouse Name"
              className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={whCity}
                onChange={(e) => setWhCity(e.target.value)}
                placeholder="City"
                className="rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-white"
              />
              <input
                type="number"
                value={whCap}
                onChange={(e) => setWhCap(Number(e.target.value))}
                placeholder="Capacity"
                className="rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-white font-mono-tabular"
              />
            </div>
            <button type="submit" className="w-full py-2 rounded bg-gold-gradient text-[#08080A] font-semibold">
              Add Warehouse
            </button>
          </form>
          <div className="space-y-2">
            {warehouses.map((w) => (
              <div key={w.id} className="rounded border border-[#1F1F2D] bg-[#09090D] p-2.5">
                <p className="font-semibold text-white">{w.name}</p>
                <p className="text-[11px] text-[#8E8EA2]">
                  {w.city} · Capacity {w.capacityUnits} units
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Suppliers */}
        <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Suppliers ({suppliers.length})</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/owner/tenants/${tenant.id}/suppliers`, {
                  method: 'POST',
                  body: JSON.stringify({ name: supName, contactPhone: supPhone, gstin: supGstin }),
                });
                setSupName('');
                setSupPhone('');
                setSupGstin('');
                onNotify('Supplier added.');
                loadSectionData();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to add supplier.');
              }
            }}
            className="space-y-2"
          >
            <input
              type="text"
              required
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              placeholder="Supplier / Wholesaler Name"
              className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
            />
            <input
              type="text"
              required
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              placeholder="Phone Number"
              className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white"
            />
            <input
              type="text"
              value={supGstin}
              onChange={(e) => setSupGstin(e.target.value)}
              placeholder="GSTIN (Optional)"
              className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-white uppercase"
            />
            <button type="submit" className="w-full py-2 rounded bg-gold-gradient text-[#08080A] font-semibold">
              Add Supplier
            </button>
          </form>
          <div className="space-y-2">
            {suppliers.map((s) => (
              <div key={s.id} className="rounded border border-[#1F1F2D] bg-[#09090D] p-2.5">
                <p className="font-semibold text-white">{s.name}</p>
                <p className="text-[11px] text-[#8E8EA2]">
                  {s.contactPhone} {s.gstin ? `· ${s.gstin}` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Staff Attendance & Salary */}
        <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Staff Attendance & Payroll</h3>
          {staff.length === 0 ? (
            <p className="text-[#8E8EA2]">Add staff members in the Team & Fleet tab first.</p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch(`/api/owner/tenants/${tenant.id}/attendance`, {
                    method: 'POST',
                    body: JSON.stringify({
                      staffId: attStaffId,
                      status: attStatus,
                      salaryPaidInr: Number(attSalary) || 0,
                    }),
                  });
                  setAttSalary(0);
                  onNotify('Staff attendance/salary recorded.');
                  loadSectionData();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Unable to record attendance.');
                }
              }}
              className="space-y-2"
            >
              <select
                value={attStaffId}
                onChange={(e) => setAttStaffId(Number(e.target.value))}
                className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-white"
              >
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.staffRole})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={attStatus}
                  onChange={(e) => setAttStatus(e.target.value as typeof attStatus)}
                  className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-2 text-white"
                >
                  <option value="present">Present</option>
                  <option value="half_day">Half Day</option>
                  <option value="leave">Leave</option>
                  <option value="absent">Absent</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={attSalary}
                  onChange={(e) => setAttSalary(Number(e.target.value))}
                  placeholder="Salary Paid ₹"
                  className="rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-white font-mono-tabular"
                />
              </div>
              <button type="submit" className="w-full py-2 rounded bg-gold-gradient text-[#08080A] font-semibold">
                Log Attendance / Payout
              </button>
            </form>
          )}
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {attendance.map((a) => {
              const member = staff.find((s) => s.id === a.staffId);
              return (
                <div key={a.id} className="rounded border border-[#1F1F2D] bg-[#09090D] p-2 flex justify-between">
                  <span className="text-white">
                    {member?.name || `Staff #${a.staffId}`} · {a.recordDate}
                  </span>
                  <span className="text-[#ECC86A] capitalize">
                    {a.status} {a.salaryPaidInr > 0 ? `· ₹${a.salaryPaidInr}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 5. PLUGIN MARKETPLACE & DOMAIN DNS ====================
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
      <div className="lg:col-span-7 rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Plug className="w-4 h-4 text-[#D4AF37]" />
            <span>Verified Plugin & Integration Marketplace</span>
          </h3>
          <p className="text-[11px] text-[#8E8EA2] mt-1">
            Strict security architecture: plugins use scoped webhooks & declarative connectors only—untrusted third-party code execution is prohibited.
          </p>
        </div>

        <div className="space-y-3">
          {PLUGIN_CATALOG.map((plug) => {
            const installed = installedPlugins.find(
              (p) => String(p.pluginCode || (p as any).code || '') === plug.code
            );
            return (
              <div key={plug.code} className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">{plug.name}</p>
                    <p className="text-[11px] text-[#8E8EA2] mt-0.5">{plug.description}</p>
                    <p className="text-[10px] font-mono-tabular text-[#D4AF37] mt-1">
                      Scope: {plug.permissionScope} · {plug.pricing}
                    </p>
                  </div>
                  {installed?.enabled && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-[10px] shrink-0">
                      <Check className="w-3 h-3" /> Active
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pluginDraftConfig[plug.code] ?? ''}
                    onChange={(e) =>
                      setPluginDraftConfig((prev) => ({ ...prev, [plug.code]: e.target.value }))
                    }
                    placeholder={
                      plug.code === 'google_analytics'
                        ? 'GA4 Measurement ID (e.g. G-XXXXXXXX)'
                        : 'Webhook Endpoint URL or Connector ID'
                    }
                    className="flex-1 rounded border border-[#2A2A38] bg-[#0D0D13] px-2.5 py-1.5 text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const configValue = pluginDraftConfig[plug.code] || '';
                        await apiFetch(`/api/owner/tenants/${tenant.id}/plugins`, {
                          method: 'POST',
                          body: JSON.stringify({
                            pluginCode: plug.code,
                            pluginName: plug.name,
                            permissionScope: plug.permissionScope,
                            configJson: JSON.stringify({ value: configValue }),
                            enabled: true,
                          }),
                        });
                        onNotify(`${plug.name} saved.`);
                        loadSectionData();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to save plugin configuration.');
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-gold-gradient text-[#08080A] font-semibold"
                  >
                    {installed ? 'Update' : 'Install'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom Domain, DNS & SSL Setup Panel (Module 18) */}
      <div className="lg:col-span-5 rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#D4AF37]" />
          <span>Domain, DNS & Hosting Status</span>
        </h3>
        <div className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-4 space-y-2">
          <div className="flex justify-between">
            <span className="text-[#8E8EA2]">Default Live URL</span>
            <span className="font-mono-tabular text-[#ECC86A]">/site/{tenant.slug}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E8EA2]">Custom Domain</span>
            <span className="font-mono-tabular text-white">{tenant.customDomain || 'Not configured'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8E8EA2]">SSL / Cloudflare Edge</span>
            <span className="text-amber-300">
              {tenant.customDomain ? 'Awaiting DNS CNAME Verification' : 'Platform SSL Active'}
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-[#1F1F2D] bg-[#09090D] p-4 space-y-2 text-[11px] text-[#B8B8C8]">
          <p className="font-semibold text-white">Cloudflare Pages Custom Domain DNS Steps:</p>
          <p>1. Set your custom domain in the Website Builder.</p>
          <p>2. In your domain registrar DNS panel, add a <code className="text-[#ECC86A]">CNAME</code> record pointing to <code className="text-[#ECC86A]">vijay-visuals-site.pages.dev</code>.</p>
          <p>3. Activate the Custom Hostname in Cloudflare for SaaS to auto-issue TLS/SSL certificates.</p>
        </div>
      </div>
    </div>
  );
};
