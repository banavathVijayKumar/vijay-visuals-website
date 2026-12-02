// ============================================================================
// VIJAY VISUALS — PRICING CALCULATOR COMPONENT
// Interactive pricing calculator using server-side centralized pricing engine.
// Client never calculates prices — only submits selections.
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
  Info,
  Lock,
  MessageCircle,
  Printer,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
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

interface PricingCalculatorProps {
  onPriceChange?: (totalInr: number) => void;
  initialPackageCode?: string;
  className?: string;
}

export const PricingCalculator: React.FC<PricingCalculatorProps> = ({
  onPriceChange,
  initialPackageCode,
  className,
}) => {
  const [packages, setPackages] = useState<PackageOption[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [hostingPlans, setHostingPlans] = useState<HostingPlan[]>([]);
  const [addOns, setAddOns] = useState<AddOn[]>([]);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [packageCode, setPackageCode] = useState<string>('');
  const [templateId, setTemplateId] = useState<string>('');
  const [domainOwned, setDomainOwned] = useState(false);
  const [domainExtension, setDomainExtension] = useState<string>('');
  const [domainYears, setDomainYears] = useState(1);
  const [hostingIncluded, setHostingIncluded] = useState(false);
  const [hostingPlanCode, setHostingPlanCode] = useState<string>('');
  const [hostingMonths, setHostingMonths] = useState(12);
  const [addOnCodes, setAddOnCodes] = useState<string[]>([]);
  const [couponCode, setCouponCode] = useState('');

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

  useEffect(() => {
    if (initialPackageCode && packages.length > 0 && !packageCode) {
      setPackageCode(initialPackageCode);
    }
  }, [initialPackageCode, packages.length, packageCode]);

  const handleCalculate = useCallback(async () => {
    if (!packageCode) {
      setError('Please select a package.');
      return;
    }
    setCalculating(true);
    setError(null);
    try {
      const request: PricingCalculateRequest = {
        packageCode,
        templateId: templateId || undefined,
        domainOwned,
        domainExtension: domainExtension || undefined,
        domainYears: domainYears > 0 ? domainYears : undefined,
        hostingIncluded,
        hostingPlanCode: hostingPlanCode || undefined,
        hostingMonths: hostingMonths > 0 ? hostingMonths : undefined,
        addOnCodes: addOnCodes.length > 0 ? addOnCodes : undefined,
        couponCode: couponCode || undefined,
      };
      const res = await calculatePrice(request);
      setResult(res);
      onPriceChange?.(res.breakdown.finalPayableInr);
    } catch (err: any) {
      setError(err?.message || 'Pricing calculation failed.');
    } finally {
      setCalculating(false);
    }
  }, [
    packageCode, templateId, domainOwned, domainExtension, domainYears,
    hostingIncluded, hostingPlanCode, hostingMonths, addOnCodes, couponCode,
    onPriceChange,
  ]);

  const toggleAddOn = (code: string) => {
    setAddOnCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <section className={`${className} space-y-6`}>
      {/* Reference Data Loading Notice */}
      {packages.length === 0 && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-4">
          <HelpCircle className="w-4 h-4 text-amber-400" />
          <span className="text-xs text-amber-300">Loading pricing reference data...</span>
        </div>
      )}

      {/* Selection Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

        {/* Package Selection */}
        <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider">Website Package</h3>
          <div className="space-y-2">
            {packages.map((pkg) => (
              <button
                key={pkg.code}
                onClick={() => setPackageCode(pkg.code)}
                className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                  packageCode === pkg.code
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                    : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
                }`}
              >
                <div className="flex justify-between items-start">
                  <span className="font-semibold">{pkg.name}</span>
                  <span className="text-[#8E8EA2]">{pkg.priceInr === 0 ? 'Free' : `₹${pkg.priceInr.toLocaleString('en-IN')}`}</span>
                </div>
                <div className="mt-1 text-[10px] text-[#8E8EA2]">{pkg.limits.maxWebsites} website{pkg.limits.maxWebsites > 1 ? 's' : ''}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Template Selection */}
        <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider">Template</h3>
          <div className="space-y-2">
            <button
              onClick={() => setTemplateId('')}
              className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                !templateId
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                  : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
              }`}
            >
              Default (included)
            </button>
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => setTemplateId(tpl.id)}
                className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                  templateId === tpl.id
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                    : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
                }`}
              >
                {tpl.name} {tpl.included ? '(included)' : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Domain */}
        <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider">Domain</h3>
          <div className="space-y-2">
            <button
              onClick={() => { setDomainOwned(true); setDomainExtension(''); }}
              className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                domainOwned
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                  : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
              }`}
            >
              Customer-owned domain (no charge)
            </button>
            <label className="text-xs text-[#8E8EA2]">Register new domain:</label>
            <div className="space-y-1">
              {['.com', '.in', '.co.in', '.org', '.net'].map((ext) => (
                <button
                  key={ext}
                  onClick={() => { setDomainOwned(false); setDomainExtension(ext); }}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                    domainExtension === ext && !domainOwned
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                      : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
                  }`}
                >
                  {ext} registration
                </button>
              ))}
            </div>
            {domainExtension && !domainOwned && (
              <div className="flex items-center gap-2 mt-2">
                <span className="text-[10px] text-[#8E8EA2]">Years:</span>
                <select
                  value={domainYears}
                  onChange={(e) => setDomainYears(Number(e.target.value))}
                  className="text-xs bg-[#181824] border border-[#2B2B3E] rounded px-2 py-1 text-[#E4E4E7]"
                >
                  {[1, 2, 3, 5].map((y) => (
                    <option key={y} value={y}>{y} year{y > 1 ? 's' : ''}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Hosting */}
        <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider">Hosting</h3>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={hostingIncluded}
              onChange={(e) => setHostingIncluded(e.target.checked)}
              className="rounded bg-[#181824] border-[#2B2B3E] text-[#D4AF37] focus:ring-[#D4AF37]"
            />
            Include hosting
          </label>
          {hostingIncluded && hostingPlans.length > 0 && (
            <div className="space-y-1 mt-2">
              {hostingPlans.map((plan) => (
                <button
                  key={plan.planCode}
                  onClick={() => setHostingPlanCode(plan.planCode)}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                    hostingPlanCode === plan.planCode
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                      : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
                  }`}
                >
                  <div className="flex justify-between">
                    <span className="font-semibold">{plan.name}</span>
                    <span className="text-xs text-[#8E8EA2]">₹{plan.priceInitialInr.toLocaleString('en-IN')}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Add-ons */}
        <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4 space-y-3 lg:col-span-2">
          <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider">Add-ons</h3>
          <div className="flex flex-wrap gap-2">
            {addOns.map((addon) => (
              <button
                key={addon.code}
                onClick={() => toggleAddOn(addon.code)}
                className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                  addOnCodes.includes(addon.code)
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                    : 'border-transparent hover:bg-[#181824] text-[#E4E4E7]'
                }`}
              >
                {addon.name} — ₹{addon.priceInr.toLocaleString('en-IN')}
              </button>
            ))}
          </div>
        </div>

        {/* Coupon */}
        <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-4 space-y-2 lg:col-span-2">
          <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider">Coupon Code</h3>
          <div className="relative">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="VVWELCOME"
              className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
            />
          </div>
          <p className="text-[10px] text-[#8E8EA2]">Try: VVWELCOME (₹500 off)</p>
        </div>

      </div>

      {/* Calculate Button */}
      <div className="flex justify-end">
        <button
          onClick={handleCalculate}
          disabled={calculating || !packageCode}
          className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-black font-bold text-sm hover:bg-[#e6c86b] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {calculating ? 'Calculating...' : 'Calculate Price'}
        </button>
      </div>

      {/* Results */}
      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-4">
          <AlertCircle className="w-4 h-4 text-red-400" />
          <span className="text-xs text-red-300">{error}</span>
        </div>
      )}

      {result && result.ok && (
        <div className="bg-[#12121C] border border-[#D4AF37]/40 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider">Final Payable</span>
            <span className="text-xl font-bold text-[#D4AF37]">₹{result.breakdown.finalPayableInr.toLocaleString('en-IN')}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-[#181824] p-2 rounded border border-[#2B2B3E]">
              <div className="text-[#8E8EA2] text-[10px] uppercase">Base Package</div>
              <div className="text-[#E4E4E7]">₹{result.breakdown.basePackageInr.toLocaleString('en-IN')}</div>
            </div>
            <div className="bg-[#181824] p-2 rounded border border-[#2B2B3E]">
              <div className="text-[#8E8EA2] text-[10px] uppercase">Add-ons &amp; Extras</div>
              <div className="text-[#E4E4E7]">₹{(result.breakdown.templateAddOnInr + result.breakdown.domainRegistrationInr + result.breakdown.hostingInr + result.breakdown.addOnsInr).toLocaleString('en-IN')}</div>
            </div>
            <div className="bg-[#181824] p-2 rounded border border-[#2B2B3E]">
              <div className="text-[#8E8EA2] text-[10px] uppercase">Discount</div>
              <div className="text-[#8E8EA2]">-₹{result.breakdown.discountInr.toLocaleString('en-IN')}</div>
            </div>
            <div className="bg-[#181824] p-2 rounded border border-[#2B2B3E]">
              <div className="text-[#8E8EA2] text-[10px] uppercase">GST {result.breakdown.gstPercent}%</div>
              <div className="text-[#E4E4E7]">₹{result.breakdown.gstAmountInr.toLocaleString('en-IN')}</div>
            </div>
          </div>

          {result.breakdown.notes.length > 0 && (
            <div className="space-y-1 mt-2">
              <span className="text-[10px] font-bold text-[#8E8EA2] uppercase">Notes</span>
              {result.breakdown.notes.map((note: string, i: number) => (
                <div key={i} className="text-[10px] text-[#8E8EA2] leading-relaxed">• {note}</div>
              ))}
            </div>
          )}

          {result.warnings.length > 0 && (
            <div className="space-y-1 mt-2">
              <span className="text-[10px] font-bold text-amber-400 uppercase">Warnings</span>
              {result.warnings.map((w: string, i: number) => (
                <div key={i} className="text-[10px] text-amber-300">⚠ {w}</div>
              ))}
            </div>
          )}

          <p className="text-[10px] text-[#8E8EA2] italic">{result.noAutoChargeNotice}</p>
        </div>
      )}
    </section>
  );
};