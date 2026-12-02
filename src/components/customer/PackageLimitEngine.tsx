// Package-based limit engine UI: shows current usage vs package limits,
// warnings at 80% threshold, and upgrade paths at 100%.
import React from 'react';
import { AlertTriangle, ArrowRight, Check, HardDrive, Monitor, Package, TrendingUp, Users, Globe } from 'lucide-react';
import { formatInr } from '../../lib/customerPricing';
import { PACKAGE_TIER_ORDER, tierLabel } from './CustomerDashboard';

interface PackageLimit {
  id: string;
  label: string;
  te: string;
  icon: React.ElementType;
  unit: string;
  limits: Record<string, number>; // packageCode -> limit
}

const PACKAGE_LIMITS: PackageLimit[] = [
  {
    id: 'websites',
    label: 'Websites',
    te: 'వెబ్‌సైట్లు',
    icon: Globe,
    unit: 'sites',
    limits: {
      'free-start': 1,
      'starter-website': 3,
      'business-website': 10,
      'ecommerce-website': 25,
      'website-pwa': 50,
      'enterprise-ai': 100,
    },
  },
  {
    id: 'pages',
    label: 'Pages',
    te: 'పేజీలు',
    icon: Monitor,
    unit: 'pages',
    limits: {
      'free-start': 5,
      'starter-website': 15,
      'business-website': 50,
      'ecommerce-website': 100,
      'website-pwa': 200,
      'enterprise-ai': 500,
    },
  },
  {
    id: 'products',
    label: 'Products',
    te: 'ఉತ్పత్తులు',
    icon: Package,
    unit: 'items',
    limits: {
      'free-start': 10,
      'starter-website': 50,
      'business-website': 200,
      'ecommerce-website': 1000,
      'website-pwa': 5000,
      'enterprise-ai': 20000,
    },
  },
  {
    id: 'orders_monthly',
    label: 'Orders / Month',
    te: 'నెలకు ఆర్డర్లు',
    icon: TrendingUp,
    unit: 'orders',
    limits: {
      'free-start': 50,
      'starter-website': 500,
      'business-website': 2000,
      'ecommerce-website': 10000,
      'website-pwa': 50000,
      'enterprise-ai': 200000,
    },
  },
  {
    id: 'storage',
    label: 'Storage',
    te: 'నిల్వ',
    icon: HardDrive,
    unit: 'GB',
    limits: {
      'free-start': 1,
      'starter-website': 5,
      'business-website': 20,
      'ecommerce-website': 100,
      'website-pwa': 500,
      'enterprise-ai': 2000,
    },
  },
  {
    id: 'team_members',
    label: 'Team Members',
    te: 'టీమ్ సభ్యులు',
    icon: Users,
    unit: 'members',
    limits: {
      'free-start': 1,
      'starter-website': 3,
      'business-website': 10,
      'ecommerce-website': 25,
      'website-pwa': 50,
      'enterprise-ai': 100,
    },
  },
];

const UPGRADE_PATH: Record<string, string> = {
  'free-start': 'starter-website',
  'starter-website': 'business-website',
  'business-website': 'ecommerce-website',
  'ecommerce-website': 'website-pwa',
  'website-pwa': 'enterprise-ai',
  'enterprise-ai': 'enterprise-ai',
};

interface PackageLimitEngineProps {
  lang?: string;
  currentPackage: string;
  usage: Record<string, number>; // limitId -> current usage
  onUpgrade: () => void;
}

export function PackageLimitEngine({
  lang = 'en',
  currentPackage,
  usage,
  onUpgrade,
}: PackageLimitEngineProps) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);
  const currentTier = PACKAGE_TIER_ORDER[currentPackage] ?? 0;
  const nextPackage = UPGRADE_PATH[currentPackage];
  const canUpgrade = nextPackage && nextPackage !== currentPackage;

  const getLimit = (limitId: string): number => {
    const limit = PACKAGE_LIMITS.find((l) => l.id === limitId);
    return limit ? (limit.limits[currentPackage] ?? 0) : 0;
  };

  const getNextLimit = (limitId: string): number => {
    if (!canUpgrade) return 0;
    const limit = PACKAGE_LIMITS.find((l) => l.id === limitId);
    return limit ? (limit.limits[nextPackage] ?? 0) : 0;
  };

  const getUsage = (limitId: string): number => usage[limitId] ?? 0;

  const getPercent = (limitId: string): number => {
    const limit = getLimit(limitId);
    if (limit === 0) return 0;
    return Math.min(100, Math.round((getUsage(limitId) / limit) * 100));
  };

  const isWarning = (limitId: string): boolean => {
    const pct = getPercent(limitId);
    return pct >= 80 && pct < 100;
  };

  const isAtLimit = (limitId: string): boolean => {
    return getPercent(limitId) >= 100;
  };

  const anyAtLimit = PACKAGE_LIMITS.some((l) => isAtLimit(l.id));
  const anyWarning = PACKAGE_LIMITS.some((l) => isWarning(l.id));

  return (
    <div className="space-y-6">
      {/* Limit summary banner */}
      <div
        className={`rounded-xl border p-4 ${
          anyAtLimit
            ? 'bg-[#2E1A1A] border-[#8E1A1A]'
            : anyWarning
              ? 'bg-[#2E261A] border-[#8E7A1A]'
              : 'bg-[#0E0E15] border-[#1A1A24]'
        }`}
      >
        {anyAtLimit && (
          <div className="flex items-start gap-3 mb-3">
            <AlertTriangle className="w-5 h-5 text-[#F8AFAF] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#F8AFAF]">{t('Limit Reached', 'లIMIT पहुंच गई')}</p>
              <p className="text-xs text-[#F8AFAF]/70">
                {t(
                  'You have reached the limit of your current package. Upgrade to continue.',
                  'మీ ప్రస్తుత ప్యాకేజీ యొక్క మ Sirius chegara ugripu.ांतরে అప్‌గ్రేడ్ చేయండి.'
                )}
              </p>
            </div>
          </div>
        )}
        {!anyAtLimit && anyWarning && (
          <div className="flex items-start gap-3 mb-3">
            <AlertTriangle className="w-5 h-5 text-[#F5A623] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#F5A623]">{t('Approaching Limit', 'లIMITకు దగ్గరే ఉన్నారు')}</p>
              <p className="text-xs text-[#F5A623]/70">
                {t(
                  'Some package limits are near 80%. Consider upgrading.',
                  'కुछ ప్యాకేజీ الحدود 80% దగ్గరున్నాయి. అప్‌గ్రేడ్ చేయాలి.'
                )}
              </p>
            </div>
          </div>
        )}
        {!anyAtLimit && !anyWarning && (
          <div className="flex items-center gap-3">
            <Check className="w-5 h-5 text-[#10B981]" />
            <span className="text-sm text-[#10B981]">{t('All limits within range', 'అన్ని పరimitರಲ್ಲಿ ఉన్నాయి')}</span>
          </div>
        )}
      </div>

      {/* Limit progress bars */}
      <div className="space-y-3">
        {PACKAGE_LIMITS.map((limit) => {
          const current = getLimit(limit.id);
          const currentUsage = getUsage(limit.id);
          const pct = getPercent(limit.id);
          const warning = isWarning(limit.id);
          const atLimit = isAtLimit(limit.id);
          const next = getNextLimit(limit.id);

          return (
            <div key={limit.id} className="space-y-2">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <limit.icon className="w-4 h-4 shrink-0" />
                  <span className="text-sm font-medium text-[#E8E8ED]">{t(limit.label, limit.te)}</span>
                  {atLimit && (
                    <span className="text-[10px] font-bold text-[#F8AFAF] bg-[#2E1A1A] px-1.5 py-0.5 rounded">MAX</span>
                  )}
                  {warning && !atLimit && (
                    <span className="text-[10px] font-bold text-[#F5A623] bg-[#2E261A] px-1.5 py-0.5 rounded">⚠</span>
                  )}
                </div>
                <span className="text-xs text-[#8E8EA2]">{currentUsage} / {current} {limit.unit}</span>
              </div>
              <div className="w-full bg-[#14141E] rounded-full h-2 border border-[#1A1A24] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    atLimit
                      ? 'bg-[#F8AFAF]'
                      : warning
                        ? 'bg-[#F5A623]'
                        : 'bg-gradient-to-r from-[#D4AF37] to-[#B38D2C]'
                  }`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className={atLimit ? 'text-[#F8AFAF]' : warning ? 'text-[#F5A623]' : 'text-[#6B6B80]'}>
                  {atLimit
                    ? t('Limit reached — upgrade', 'లIMITшена — అప్‌గ్రేడ్ చేయండి')
                    : warning
                      ? `${pct}% used — warning`
                      : `${pct}% used`}
                </span>
                {canUpgrade && atLimit && (
                  <button
                    onClick={onUpgrade}
                    className="text-xs text-[#D4AF37] font-semibold hover:underline"
                  >
                    {t('Upgrade now', 'ఇప్పుడు అప్‌గ్రేడ్ చేయండి')} →
                  </button>
                )}
              </div>
              {canUpgrade && atLimit && (
                <div className="flex items-center gap-2 text-xs text-[#8E8EA2] mt-1">
                  <ArrowRight className="w-3 h-3" />
                  <span>
                    {t(
                      `Upgrade to ${tierLabel(nextPackage).en} for ${next} ${limit.unit}`,
                      `${tierLabel(nextPackage).en} కు అప్‌గ్రేడ్ చేయండి ${next} ${limit.unit}`
                    )}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Upgrade CTA */}
      {canUpgrade && (anyAtLimit || anyWarning) && (
        <div className="rounded-xl border border-[#D4AF37]/30 bg-[#0E0E15] p-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] shrink-0">
              <ArrowRight className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white mb-1">{t('Upgrade Your Package', 'మీ ప్యాకేజీని అప్‌గ్రేడ్ చేయండి')}</h3>
              <p className="text-xs text-[#A3A3B5] mb-3">
                {t(
                  `Unlock higher limits with ${tierLabel(nextPackage).en} starting at ₹2,999.`,
                  `${tierLabel(nextPackage).en} కి అప్‌గ్రేడ్ చేయండి, ప్రారంభ ధర ₹2,999.`
                )}
              </p>
              <button
                onClick={onUpgrade}
                className="w-full flex items-center justify-center gap-2 rounded bg-[#D4AF37] px-3 py-2 text-[#08080A] text-xs font-bold uppercase tracking-wide hover:bg-[#ECC86A] transition-colors"
              >
                {t('Upgrade Now', 'ఇప్పుడు అప్‌గ్రేడ్ చేయండి')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
