// ============================================================================
// src/components/onboarding/PackageSelector.tsx
// Subscription package selection for self-service onboarding.
// ============================================================================

import React, { useCallback, useState } from 'react';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Lang } from '../../data/content';
import type { PlatformPlanRecord } from '../../types/platform';

interface PackageSelectorProps {
  selectedPackageCode: string | null;
  onSelect: (packageCode: string) => void;
  lang?: Lang;
}

interface PlanFetchResult {
  plans: PlatformPlanRecord[];
}

const PLAN_LABELS: Record<string, string> = {
  starter: 'Starter',
  business: 'Business',
  ecommerce: 'E-Commerce Pro',
  premium: 'Premium Growth',
  enterprise: 'Enterprise',
};

const PLAN_DESCRIPTIONS: Record<string, string> = {
  starter: 'Ideal for small shops and local businesses getting online.',
  business: 'Growing businesses with multiple products and staff needs.',
  ecommerce: 'Full online store with cart, checkout and delivery.',
  premium: 'Fast-growing brands with advanced automation needs.',
  enterprise: 'Large-scale operations with dedicated support.',
};

const PLAN_FEATURES: Record<string, string[]> = {
  starter: ['1 Website', '1 Custom Domain', '50 Products', 'Basic CRM', 'SSL'],
  business: ['2 Websites', '2 Custom Domains', '500 Products', 'CRM + Bookings', '10 Staff'],
  ecommerce: ['Full E-Commerce', '5 Custom Domains', '2500 Products', 'Delivery Partner App', 'Seller Payouts'],
  premium: ['5 Websites', '10 Custom Domains', '10000 Products', 'Priority Support', 'AI Automation'],
  enterprise: ['Unlimited Scale', 'Cloudflare for SaaS', 'Dedicated Onboarding', 'Custom SLA', 'Multi-Branch ERP'],
};

const PLAN_BADGES: Record<string, string> = {
  starter: 'Most Affordable',
  business: 'Best Value',
  ecommerce: 'Most Popular',
  premium: 'Advanced',
  enterprise: 'Custom Scale',
};

function planCardClass(selected: boolean): string {
  const base = 'group relative rounded-xl border p-6 transition-all duration-200 cursor-pointer';
  if (selected) {
    return base + ' border-[#D4AF37] bg-[#14141D]/60 shadow-[0_0_0_1px_rgba(212,175,55,0.4)]';
  }
  return base + ' border-[#252534] bg-[#0E0E15] hover:border-[#3A3A4E] hover:bg-[#12121D]';
}

function badgeClass(hasBadge: boolean): string {
  const base = 'text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded border';
  if (hasBadge) {
    return base + ' border-[#D4AF3720] bg-[#D4AF37]/10 text-[#D4AF37]';
  }
  return base + ' border-[#252534] bg-[#252534] text-[#8E8EA2]';
}

export function PackageSelector({
  selectedPackageCode,
  onSelect,
  lang = 'en',
}: PackageSelectorProps) {
  const [plans, setPlans] = useState<PlatformPlanRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const handleSelect = useCallback(
    (code: string) => {
      onSelect(code);
    },
    [onSelect]
  );

  const isSelected = (code: string) => selectedPackageCode === code;

  React.useEffect(() => {
    apiFetch<PlanFetchResult>('/api/plans')
      .then((res) => {
        setPlans(res.plans || []);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <section className="w-full space-y-6">
        <h2 className="text-lg font-semibold text-[#E8E8ED]">Select Your Package</h2>
        <div className="flex flex-col gap-3">
          <div key="s1" className="rounded-xl border border-[#252534] bg-[#0E0E15] p-6 animate-pulse">
            <div className="h-4 w-20 rounded bg-[#252534] mb-4" />
            <div className="h-3 w-full rounded bg-[#252534] mb-2" />
            <div className="h-3 w-3/4 rounded bg-[#252534]" />
          </div>
          <div key="s2" className="rounded-xl border border-[#252534] bg-[#0E0E15] p-6 animate-pulse">
            <div className="h-4 w-20 rounded bg-[#252534] mb-4" />
            <div className="h-3 w-full rounded bg-[#252534] mb-2" />
            <div className="h-3 w-3/4 rounded bg-[#252534]" />
          </div>
          <div key="s3" className="rounded-xl border border-[#252534] bg-[#0E0E15] p-6 animate-pulse">
            <div className="h-4 w-20 rounded bg-[#252534] mb-4" />
            <div className="h-3 w-full rounded bg-[#252534] mb-2" />
            <div className="h-3 w-3/4 rounded bg-[#252534]" />
          </div>
        </div>
      </section>
    );
  }

  const displayPlans: PlatformPlanRecord[] = plans.length > 0 ? plans : [
    { code: 'starter', name: 'Starter', category: 'starter', priceInr: 499, setupFeeInr: 0, gstPercent: 18, featuresJson: '[]', max_products: 50, max_websites: 1, max_custom_domains: 1, max_staff: 2, storage_quota_mb: 250, monthly_ai_credits: 50, is_active: 1, updated_at: '', id: 'starter', billingCycle: 'monthly', includesPwa: false, aiCreditsIncluded: 50, storageGb: 250, thirdPartyDisclosure: '', active: true } as unknown as PlatformPlanRecord,
    { code: 'business', name: 'Business', category: 'business', priceInr: 1499, setupFeeInr: 0, gstPercent: 18, featuresJson: '[]', max_products: 500, max_websites: 2, max_custom_domains: 2, max_staff: 10, storage_quota_mb: 1024, monthly_ai_credits: 300, is_active: 1, updated_at: '', id: 'business', billingCycle: 'monthly', includesPwa: false, aiCreditsIncluded: 300, storageGb: 1024, thirdPartyDisclosure: '', active: true } as unknown as PlatformPlanRecord,
    { code: 'ecommerce', name: 'E-Commerce Pro', category: 'ecommerce', priceInr: 2999, setupFeeInr: 0, gstPercent: 18, featuresJson: '[]', max_products: 2500, max_websites: 3, max_custom_domains: 5, max_staff: 25, storage_quota_mb: 5120, monthly_ai_credits: 1000, is_active: 1, updated_at: '', id: 'ecommerce', billingCycle: 'monthly', includesPwa: false, aiCreditsIncluded: 1000, storageGb: 5120, thirdPartyDisclosure: '', active: true } as unknown as PlatformPlanRecord,
  ];

  return (
    <section className="w-full space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#E8E8ED]">Select Your Package</h2>
        <span className="text-xs text-[#8E8EA2]">Monthly billing · All prices include GST</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayPlans.map((plan) => {
          const selected = isSelected(plan.code);
          const features = PLAN_FEATURES[plan.code] || JSON.parse(plan.featuresJson || '[]');
          const price = plan.priceInr || 0;
          const hasBadge = !!PLAN_BADGES[plan.code];

          return (
            <div
              key={plan.code}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              onClick={() => handleSelect(plan.code)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSelect(plan.code);
                }
              }}
              className={planCardClass(selected)}
            >
              <div className="flex items-start gap-2 mb-4">
                {plan.code === 'ecommerce' && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[10px] text-[#D4AF37]">
                    <Sparkles className="w-3 h-3" />
                    Popular
                  </span>
                )}
                <span className={badgeClass(hasBadge)}>
                  {PLAN_BADGES[plan.code] || 'Plan'}
                </span>
              </div>

              <h3 className="text-sm font-semibold text-[#E8E8ED]">
                {PLAN_LABELS[plan.code] || plan.name}
              </h3>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-xl font-bold text-[#E8E8ED]">₹{price}</span>
                <span className="text-xs text-[#8E8EA2]">/month</span>
              </div>
              <p className="text-[11px] text-[#8E8EA2] mt-2 line-clamp-2">
                {PLAN_DESCRIPTIONS[plan.code] || ''}
              </p>

              <ul className="mt-4 space-y-1.5">
                {features.slice(0, 5).map((feature, i) => (
                  <li key={i} className="flex items-start gap-2 text-[11px] text-[#A7A7BA]">
                    <Check className="w-3 h-3 text-[#10B981] shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 pt-4 border-t border-[#252534] flex items-center justify-between">
                <span className="text-[10px] text-[#6B6B80]">Setup fee: ₹0</span>
                {selected ? (
                  <Check className="w-4 h-4 text-[#D4AF37]" />
                ) : (
                  <ArrowRight className="w-3 h-3 text-[#4B4B60]" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
