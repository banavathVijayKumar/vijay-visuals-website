// ============================================================================
// VIJAY VISUALS — PROPOSAL BUILDER COMPONENT
// Creates customer proposals with dynamic server-side pricing.
// Integrates with /api/proposals (create) and /api/platform/pricing/calculate.
// ============================================================================

import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  Lock,
  MessageCircle,
  Printer,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  calculatePrice,
  getPackages,
  getTemplates,
  getHostingPlans,
  getAddOns,
  type PricingCalculateRequest,
  type PackageOption,
  type TemplateOption,
  type HostingPlan,
  type AddOn,
} from '../lib/pricingClient';

interface ProposalBuilderProps {
  onNotify: (msg: string) => void;
  onProposalCreated?: (proposal: any, secureToken: string) => void;
  className?: string;
}

interface ProposalFormData {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  businessName: string;
  businessCategory: string;
  packageCode: string;
  packageTier: 'STARTER' | 'GOLD' | 'PREMIUM';
  templateId: string;
  domainOwned: boolean;
  domainExtension: string;
  domainYears: number;
  hostingIncluded: boolean;
  hostingPlanCode: string;
  hostingMonths: number;
  addOnCodes: string[];
  couponCode: string;
  businessLogoUrl: string;
  coverImageUrl: string;
  businessAddress: string;
  city: string;
  state: string;
  pincode: string;
  openingHours: string;
}

export const ProposalBuilder: React.FC<ProposalBuilderProps> = ({
  onNotify,
  onProposalCreated,
  className,
}) => {
  const [packages, setPackages] = useState<PackageOption[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [hostingPlans, setHostingPlans] = useState<HostingPlan[]>([]);
  const [addOns, setAddOns] = useState<AddOn[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [pricingResult, setPricingResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState(1);

  const [form, setForm] = useState<ProposalFormData>({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    businessName: '',
    businessCategory: 'small_business',
    packageCode: '',
    packageTier: 'STARTER',
    templateId: '',
    domainOwned: false,
    domainExtension: '',
    domainYears: 1,
    hostingIncluded: false,
    hostingPlanCode: '',
    hostingMonths: 12,
    addOnCodes: [],
    couponCode: '',
    businessLogoUrl: '',
    coverImageUrl: '',
    businessAddress: '',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500081',
    openingHours: 'Mon–Sat: 10:00 AM – 9:00 PM',
  });

  useEffect(() => {
    const loadReferenceData = async () => {
      try {
        await Promise.all([
          getPackages().then((res) => setPackages(res.packages)),
          getTemplates().then((res) => setTemplates(res.templates)),
          getHostingPlans().then((res) => setHostingPlans(res.plans)),
          getAddOns().then((res) => setAddOns(res.addOns)),
        ]);
      } catch {
        setError('Unable to load pricing reference data.');
      } finally {
        setLoading(false);
      }
    };
    loadReferenceData();
  }, []);

  const handlePricingCalculate = useCallback(async () => {
    if (!form.packageCode) return;
    try {
      const request: PricingCalculateRequest = {
        packageCode: form.packageCode,
        templateId: form.templateId || undefined,
        domainOwned: form.domainOwned,
        domainExtension: form.domainExtension || undefined,
        domainYears: form.domainYears > 0 ? form.domainYears : undefined,
        hostingIncluded: form.hostingIncluded,
        hostingPlanCode: form.hostingPlanCode || undefined,
        hostingMonths: form.hostingMonths > 0 ? form.hostingMonths : undefined,
        addOnCodes: form.addOnCodes.length > 0 ? form.addOnCodes : undefined,
        couponCode: form.couponCode || undefined,
      };
      const res = await calculatePrice(request);
      setPricingResult(res);
    } catch (err: any) {
      setError(err?.message || 'Pricing calculation failed.');
    }
  }, [form]);

  const handleCreateProposal = useCallback(async () => {
    if (!form.customerName || !form.customerEmail || !form.businessName || !form.packageCode) {
      setError('Customer name, email, business name, and package are required.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const body = {
        customerName: form.customerName,
        customerEmail: form.customerEmail,
        customerPhone: form.customerPhone,
        businessName: form.businessName,
        businessCategory: form.businessCategory,
        packageCode: form.packageCode,
        packageTier: form.packageTier,
        websiteId: undefined,
        maintenanceMonthlyInr: 0,
        domainHostingYearlyInr: form.hostingIncluded ? (pricingResult?.breakdown?.hostingInr || 0) : 0,
        featureBreakdown: [],
        products: [],
        businessPhotos: [],
        socialLinks: {},
        preferredColors: { primary: '#D4AF37', accent: '#0D0D12', theme: 'luxury_gold' },
        businessLogoUrl: form.businessLogoUrl,
        coverImageUrl: form.coverImageUrl,
        businessAddress: form.businessAddress,
        area: '',
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        openingHours: form.openingHours,
        pricingSnapshot: pricingResult?.breakdown || null,
      };

      const res = await apiFetch<{ proposal: any; secureToken: string; proposalNumber: string }>(
        '/api/proposals',
        { method: 'POST', body: JSON.stringify(body) }
      );

      setActiveStep(3);
      onProposalCreated?.(res.proposal, res.secureToken);
      onNotify(`Proposal ${res.proposalNumber} created successfully. Share the secure link with your customer.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to create proposal.');
    } finally {
      setCreating(false);
    }
  }, [form, pricingResult, onNotify, onProposalCreated]);

  const toggleAddOn = (code: string) => {
    setForm((prev) => ({
      ...prev,
      addOnCodes: prev.addOnCodes.includes(code)
        ? prev.addOnCodes.filter((c) => c !== code)
        : [...prev.addOnCodes, code],
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const stepLabel = activeStep === 1 ? 'Package & Pricing' : activeStep === 2 ? 'Business Details' : 'Proposal Created';

  return (
    <section className={`${className} space-y-6`}>
      {/* Progress Steps */}
      <div className="flex items-center gap-4 text-xs text-[#8E8EA2]">
        {[1, 2, 3].map((step) => (
          <div key={step} className="flex items-center gap-2">
            <div
              className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-bold ${
                activeStep >= step
                  ? 'bg-[#D4AF37] border-[#D4AF37] text-black'
                  : 'border-[#2B2B3E] text-[#8E8EA2]'
              }`}
            >
              {step}
            </div>
            <span className={activeStep === step ? 'text-[#D4AF37] font-semibold' : 'text-[#8E8EA2]'}>
              {step === 1 ? 'Package & Pricing' : step === 2 ? 'Business Details' : 'Proposal Created'}
            </span>
            {step < 3 && <ArrowRight className="w-3 h-3" />}
          </div>
        ))}
      </div>

      {activeStep === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Package & Template Selection */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4">
              <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">Select Package</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {packages.map((pkg) => {
                  const tier = pkg.code === 'starter' ? 'STARTER' : pkg.code === 'business' ? 'GOLD' : 'PREMIUM';
                  return (
                    <button
                      key={pkg.code}
                      onClick={() => {
                        setForm((prev) => ({ ...prev, packageCode: pkg.code, packageTier: tier as any }));
                        handlePricingCalculate();
                      }}
                      className={`w-full text-left p-4 rounded-xl border transition-colors ${
                        form.packageCode === pkg.code
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50'
                          : 'border-transparent hover:bg-[#181824]'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-semibold text-sm">{pkg.name}</span>
                        <span className="text-xs text-[#8E8EA2]">{tier}</span>
                      </div>
                      <div className="text-xl font-bold text-[#D4AF37]">
                        ₹{pkg.priceInr.toLocaleString('en-IN')}
                      </div>
                      <div className="mt-2 text-xs text-[#8E8EA2]">{pkg.features.slice(0, 3).join(', ')}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4">
              <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">Options</h3>
              <div className="space-y-3">
                <label className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={form.domainOwned}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        domainOwned: e.target.checked,
                        domainExtension: e.target.checked ? '' : form.domainExtension,
                      }))
                    }
                    className="rounded bg-[#181824] border-[#2B2B3E] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  Customer-owned domain
                </label>
                {!form.domainOwned && (
                  <div className="space-y-1 ml-6">
                    {['.com', '.in', '.co.in', '.org', '.net'].map((ext) => (
                      <button
                        key={ext}
                        onClick={() => setForm((prev) => ({ ...prev, domainExtension: ext }))}
                        className={`w-full text-left px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                          form.domainExtension === ext
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                            : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
                        }`}
                      >
                        {ext} registration
                      </button>
                    ))}
                    {form.domainExtension && (
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-[10px] text-[#8E8EA2]">Years:</span>
                        <select
                          value={form.domainYears}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, domainYears: Number(e.target.value) }))
                          }
                          className="text-xs bg-[#181824] border border-[#2B2B3E] rounded px-2 py-1 text-[#E4E4E7]"
                        >
                          {[1, 2, 3, 5].map((y) => (
                            <option key={y} value={y}>{y}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
                <label className="flex items-center gap-2 cursor-pointer text-sm mt-4">
                  <input
                    type="checkbox"
                    checked={form.hostingIncluded}
                    onChange={(e) => setForm((prev) => ({ ...prev, hostingIncluded: e.target.checked }))}
                    className="rounded bg-[#181824] border-[#2B2B3E] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  Include hosting
                </label>
                {form.hostingIncluded && hostingPlans.length > 0 && (
                  <div className="space-y-1 ml-6">
                    {hostingPlans.map((plan) => (
                      <button
                        key={plan.planCode}
                        onClick={() => setForm((prev) => ({ ...prev, hostingPlanCode: plan.planCode }))}
                        className={`w-full text-left px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                          form.hostingPlanCode === plan.planCode
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                            : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
                        }`}
                      >
                        {plan.name} — ₹{plan.priceInitialInr.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-4">
                  <span className="text-xs font-bold text-[#8E8EA2] uppercase block mb-2">Add-ons</span>
                  <div className="flex flex-wrap gap-2">
                    {addOns.map((addon) => (
                      <button
                        key={addon.code}
                        onClick={() => toggleAddOn(addon.code)}
                        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                          form.addOnCodes.includes(addon.code)
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                            : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
                        }`}
                      >
                        {addon.name} — ₹{addon.priceInr.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-4">
                  <input
                    type="text"
                    value={form.couponCode}
                    onChange={(e) => setForm((prev) => ({ ...prev, couponCode: e.target.value.toUpperCase() }))}
                    placeholder="Coupon code"
                    className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Pricing Preview */}
          <div className="lg:col-span-1">
            <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4 sticky top-4">
              <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">Pricing Preview</h3>
              <button
                onClick={handlePricingCalculate}
                disabled={!form.packageCode}
                className="w-full px-3 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors mb-3"
              >
                Calculate
              </button>
              {pricingResult && pricingResult.ok && (
                <div className="space-y-2">
                  <div className="border-b border-[#2B2B3E] pb-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#8E8EA2]">Subtotal</span>
                      <span className="text-[#E4E4E7]">₹{pricingResult.breakdown.taxableSubtotalInr.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#8E8EA2]">GST {pricingResult.breakdown.gstPercent}%</span>
                      <span className="text-[#E4E4E7]">₹{pricingResult.breakdown.gstAmountInr.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                  <div className="flex justify-between text-lg font-bold pt-2 border-t border-[#2B2B3E]">
                    <span className="text-[#D4AF37]">Final Payable</span>
                    <span className="text-[#D4AF37]">₹{pricingResult.breakdown.finalPayableInr.toLocaleString('en-IN')}</span>
                  </div>
                  {pricingResult.breakdown.notes.slice(0, 3).map((note: string, i: number) => (
                    <div key={i} className="text-[10px] text-[#8E8EA2] mt-1">• {note}</div>
                  ))}
                </div>
              )}
              {pricingResult && !pricingResult.ok && (
                <div className="text-xs text-red-400">{pricingResult.error}</div>
              )}
              <p className="text-[10px] text-[#8E8EA2] italic mt-3">Server-calculated. No client-side pricing.</p>
            </div>
          </div>
        </div>
      )}

      {activeStep === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="lg:col-span-1 space-y-4">
            <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4">
              <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">Customer Details</h3>
              <div className="space-y-3">
                <input
                  value={form.customerName}
                  onChange={(e) => setForm((prev) => ({ ...prev, customerName: e.target.value }))}
                  placeholder="Customer Name"
                  className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                />
                <input
                  value={form.customerEmail}
                  onChange={(e) => setForm((prev) => ({ ...prev, customerEmail: e.target.value }))}
                  placeholder="customer@example.com"
                  className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                />
                <input
                  value={form.customerPhone}
                  onChange={(e) => setForm((prev) => ({ ...prev, customerPhone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                />
              </div>
            </div>
            <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4">
              <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">Business Details</h3>
              <div className="space-y-3">
                <input
                  value={form.businessName}
                  onChange={(e) => setForm((prev) => ({ ...prev, businessName: e.target.value }))}
                  placeholder="Business Name"
                  className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                />
                <select
                  value={form.businessCategory}
                  onChange={(e) => setForm((prev) => ({ ...prev, businessCategory: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                >
                  <option value="small_business">Small Business</option>
                  <option value="retail">Retail</option>
                  <option value="services">Services</option>
                  <option value="restaurant">Restaurant</option>
                  <option value="ecommerce">E-Commerce</option>
                </select>
              </div>
            </div>
          </div>
          <div className="lg:col-span-1">
            <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4">
              <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">Selected Package</h3>
              <div className="space-y-2">
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-[#8E8EA2]">Package</span>
                  <span className="text-[#E4E4E7] font-semibold">{form.packageCode}</span>
                </div>
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-[#8E8EA2]">Tier</span>
                  <span className="text-[#D4AF37] font-semibold">{form.packageTier}</span>
                </div>
                {pricingResult && (
                  <div className="flex justify-between text-sm font-bold pt-2 border-t border-[#2B2B3E]">
                    <span>Payable</span>
                    <span className="text-[#D4AF37]">₹{pricingResult.breakdown.finalPayableInr.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={() => setActiveStep(1)}
              className="w-full px-4 py-2 rounded-lg border border-[#2B2B3E] text-sm text-[#8E8EA2] hover:bg-[#181824] transition-colors"
            >
              ← Back to Pricing
            </button>
          </div>
        </div>
      )}

      {activeStep === 3 && (
        <div className="bg-[#12121C] border border-[#D4AF37]/40 rounded-xl p-6 text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-[#E4E4E7]">Proposal Created</h3>
          <p className="text-xs text-[#8E8EA2] mt-2">Your proposal has been created with server-calculated pricing.</p>
          <button
            onClick={handleCreateProposal}
            disabled={creating}
            className="mt-6 px-6 py-2.5 rounded-lg bg-[#D4AF37] text-black font-bold text-sm hover:bg-[#e6c86b] disabled:opacity-50 transition-colors"
          >
            {creating ? 'Creating...' : 'Create Proposal'}
          </button>
          {error && (
            <div className="mt-4 rounded-lg bg-red-500/10 border border-red-500/30 p-3">
              <AlertCircle className="w-4 h-4 text-red-400" />
              <span className="text-xs text-red-300">{error}</span>
            </div>
          )}
        </div>
      )}

      {activeStep < 3 && (
        <div className="flex justify-end">
          <button
            onClick={handleCreateProposal}
            disabled={creating || !form.packageCode || !form.customerName || !form.customerEmail || !form.businessName}
            className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-black font-bold text-sm hover:bg-[#e6c86b] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {creating ? 'Creating...' : 'Create Proposal'}
          </button>
        </div>
      )}
    </section>
  );
};