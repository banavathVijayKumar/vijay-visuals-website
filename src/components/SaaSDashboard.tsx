// ============================================================================
// VIJAY VISUALS â€” SAAS PRODUCT MODULES DASHBOARD
// Connects frontend workflows to all six /api/saas/* backend APIs.
// Tenant isolation enforced server-side; UI calls authenticated endpoints only.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  X,
  CheckCircle2,
  AlertCircle,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  Users,
  Star,
  BarChart3,
  Globe,
  Link,
  Download,
  Clock,
  Shield,
  Eye,
  ExternalLink,
  Settings,
  Crown,
  ShoppingCart,
  Loader2,
  RefreshCw,
  Receipt,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Lang, getI18n } from '../data/content';
import { useAuth } from '../hooks/useAuth';
import { formatRecordedAmountInr, maskPaymentReference } from '../lib/paymentDisplay';
import {
  formatRazorpayPaymentFailedMessage,
  prepareRazorpayCheckout,
  RazorpayCheckoutDismissedError,
  type RazorpayServerOrder,
} from '../lib/razorpayPreviewClient';
import {
  buildSaasOrderRequest,
  getModuleAccessState,
  getTrialDisplayState,
  isActiveSubscriptionStatus,
  type ModuleAccessState,
} from '../lib/saasSubscriptionDisplay';
import { CrudModuleSection } from './saas/CrudModuleSection';
import { vcardConfig, loyaltyConfig, restaurantProfileConfig, RestaurantMenuManager } from './saas/moduleConfigs';
import { ReviewsModuleSection } from './saas/ReviewsSection';
import { DemoBookingsSection } from './saas/DemoBookingsSection';

const MODULE_CODES = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'demo-bookings'] as const;

interface SaasModuleCard {
  id: string;
  businessName: string;
  nfcUrl: string;
  qrCodeUrl: string;
  isPublic: boolean;
  totalViews: number;
  totalClicks: number;
  createdAt: string;
}

interface LoyaltyProgram {
  id: string;
  programName: string;
  qrCodeUrl: string;
  isActive: boolean;
  createdAt: string;
}

interface Restaurant {
  id: string;
  restaurantName: string;
  qrCodeUrl: string;
  isActive: boolean;
  allowOnlineOrdering: boolean;
  createdAt: string;
}

interface GMBConnection {
  id: string;
  businessName: string;
  isConnected: boolean;
  connectedAt: string;
}

interface DemoBooking {
  id: string;
  fullName: string;
  emailAddress: string;
  phoneNumber: string;
  status: string;
  createdAt: string;
}

interface TenantModule {
  moduleCode: string;
  isEnabled: boolean;
  subscribedAt: string;
}

interface SaasSubscriptionInfo {
  id: number;
  module_code: string;
  plan_code: string;
  billing_cycle: string;
  status: string;
  amount_inr: number;
  currency: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  starts_at?: string | null;
  ends_at?: string | null;
  activated_at?: string | null;
  created_at?: string;
}

interface SaasPaymentInfo {
  id: number;
  plan_code: string;
  plan_name: string;
  billing_cycle: string;
  amount_inr: number;
  gst_amount_inr: number;
  currency: string;
  status: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  created_at?: string;
  paid_at?: string | null;
}

interface SaasEntitlementInfo {
  ok: boolean;
  source: 'paid_subscription' | 'trial' | 'owner_free' | 'none';
  reason: string;
  trialEligible: boolean;
  trialActive: boolean;
  trialConsumed: boolean;
  trialStartedAt: string | null;
  trialExpiresAt: string | null;
  trialRemainingDays: number | null;
  paidActive: boolean;
  activeModuleCodes: string[];
}

type ActiveView = 'modules' | 'subscriptions' | 'vcards' | 'loyalty' | 'restaurant' | 'reviews' | 'demo' | 'tenant-modules';

function canAccessSaaS(profile: { role: string | null | undefined } | null, isPlatformOwner: boolean, ownedTenants: { id: number | string }[] | null | undefined): boolean {
  if (isPlatformOwner === true) return true;
  const role = String(profile?.role || 'customer').trim().toLowerCase();
  if (role === 'business_owner' || role === 'super_admin') return true;
  if (ownedTenants && ownedTenants.length > 0) return true;
  return false;
}

export function SaaSDashboard({ lang }: { lang: Lang }) {
  const t = getI18n(lang);
  const { profile, ownedTenants, isPlatformOwner } = useAuth();
  const [activeView, setActiveView] = useState<ActiveView>('modules');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Module data â€” hooks called unconditionally before any early return (Rules of Hooks).
  // Moving these above the canAccessSaaS guard prevents React error #310 caused by
  // conditional hook invocation when access state changes between renders.
  const [vcards, setVcards] = useState<SaasModuleCard[]>([]);
  const [loyaltyPrograms, setLoyaltyPrograms] = useState<LoyaltyProgram[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [gmbConnections, setGmbConnections] = useState<GMBConnection[]>([]);
  const [demoBookings, setDemoBookings] = useState<DemoBooking[]>([]);
  const [tenantModules, setTenantModules] = useState<TenantModule[]>([]);
  const [entitlement, setEntitlement] = useState<SaasEntitlementInfo | null>(null);
  const [subscriptions, setSubscriptions] = useState<SaasSubscriptionInfo[]>([]);
  const [payments, setPayments] = useState<SaasPaymentInfo[]>([]);
  const [modulePlans, setModulePlans] = useState<any[]>([]);
  const [subLoading, setSubLoading] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);
  const [subUnauthorized, setSubUnauthorized] = useState(false);
  const [cycleByModule, setCycleByModule] = useState<Record<string, 'monthly' | 'yearly'>>({});
  const [checkoutBusy, setCheckoutBusy] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [moduleBusy, setModuleBusy] = useState<Record<string, boolean>>({});
  const [moduleError, setModuleError] = useState<Record<string, string | null>>({});
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialError, setTrialError] = useState<string | null>(null);
  const [moduleNotice, setModuleNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form state
  const [showCreate, setShowCreate] = useState(false);

  const loadModules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const fetchAll = async () => {
        const [modRes, vcardRes, loyaltyRes, restRes, gmbRes, demoRes] = await Promise.allSettled([
          apiFetch<{ modules: TenantModule[] }>(`/api/saas/tenant-modules`),
          apiFetch<{ vcards: SaasModuleCard[] }>(`/api/saas/vcards`),
          apiFetch<{ programs: LoyaltyProgram[] }>(`/api/saas/loyalty/programs`),
          apiFetch<{ restaurants: Restaurant[] }>(`/api/saas/restaurant`),
          apiFetch<{ connections: GMBConnection[] }>(`/api/saas/reviews/gmb-connections`),
          apiFetch<{ bookings: DemoBooking[] }>(`/api/saas/demo-bookings`),
        ]);
        return { modRes, vcardRes, loyaltyRes, restRes, gmbRes, demoRes };
      };

      let { modRes, vcardRes, loyaltyRes, restRes, gmbRes, demoRes } = await fetchAll();

      // Owner self-service provisioning: if no tenant exists yet, provision once (idempotent, server-owned) then retry.
      if (modRes.status === 'rejected') {
        const msg = String((modRes.reason as any)?.message || modRes.reason || '');
        if (msg.includes('NO_TENANT') || msg.toLowerCase().includes('no tenant associated')) {
          try {
            await apiFetch(`/api/saas/tenant-provisioning`, { method: 'POST', body: JSON.stringify({}) });
            ({ modRes, vcardRes, loyaltyRes, restRes, gmbRes, demoRes } = await fetchAll());
          } catch {
            // Fall through to surface the original actionable error.
          }
        }
      }

      if (modRes.status === 'fulfilled') setTenantModules(modRes.value.modules);
      if (vcardRes.status === 'fulfilled') setVcards(vcardRes.value.vcards);
      if (loyaltyRes.status === 'fulfilled') setLoyaltyPrograms(loyaltyRes.value.programs);
      if (restRes.status === 'fulfilled') setRestaurants(restRes.value.restaurants);
      if (gmbRes.status === 'fulfilled') setGmbConnections(gmbRes.value.connections);
      if (demoRes.status === 'fulfilled') setDemoBookings(demoRes.value.bookings);

      if (modRes.status === 'rejected') {
        const msg = String((modRes.reason as any)?.message || modRes.reason || 'Failed to load SaaS modules.');
        setError(msg);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SaaS modules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canAccessSaaS(profile, isPlatformOwner, ownedTenants)) return;
    loadModules();
  }, [loadModules, profile, isPlatformOwner, ownedTenants]);

  const loadSubscriptions = useCallback(async () => {
    setSubLoading(true);
    setSubError(null);
    setSubUnauthorized(false);
    try {
      const fetchSubscriptionData = () => apiFetch<{
        entitlement: SaasEntitlementInfo;
        subscriptions: SaasSubscriptionInfo[];
        payments: SaasPaymentInfo[];
        plans: any[];
      }>('/api/saas/subscriptions');

      let res: Awaited<ReturnType<typeof fetchSubscriptionData>>;
      try {
        res = await fetchSubscriptionData();
      } catch (err: any) {
        const code = String(err?.code || '');
        const message = String(err?.message || '');
        const status = Number(err?.status || 0);
        if (code === 'NO_TENANT' || message.toLowerCase().includes('no tenant associated')) {
          await apiFetch('/api/saas/tenant-provisioning', { method: 'POST', body: {} });
          res = await fetchSubscriptionData();
        } else if (status === 401 || status === 403 || /unauthor|forbidden|not authorized/i.test(message)) {
          setSubUnauthorized(true);
          return;
        } else {
          throw err;
        }
      }
      setEntitlement(res.entitlement || null);
      setSubscriptions(res.subscriptions || []);
      setPayments(res.payments || []);
      setModulePlans(res.plans || []);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Unable to load subscription details.');
    } finally {
      setSubLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canAccessSaaS(profile, isPlatformOwner, ownedTenants)) return;
    loadSubscriptions();
  }, [loadSubscriptions, profile, isPlatformOwner, ownedTenants]);

  // Access check AFTER all hooks â€” unconditional hook order preserved
  if (!canAccessSaaS(profile, isPlatformOwner, ownedTenants)) {
    return (
      <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex items-center justify-center">
        <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-8 text-center max-w-sm px-6">
          <Shield className="w-10 h-10 mx-auto mb-4 text-[#f87171]" />
          <h2 className="text-xl font-serif font-bold text-white mb-2">{t.saasModuleTitle || 'SaaS Product Modules'}</h2>
          <p className="text-[#B8B8C8] text-sm mb-6">
            Access restricted to business owners, platform owners, and super admins.
          </p>
          <button
            type="button"
            onClick={() => setActiveView('modules')}
            className="px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const enableModule = async (code: string) => {
    setModuleBusy((prev) => ({ ...prev, [code]: true }));
    setModuleError((prev) => ({ ...prev, [code]: null }));
    try {
      await apiFetch(`/api/saas/tenant-modules`, {
        method: 'POST',
        body: JSON.stringify({ moduleCode: code }),
      });
      await Promise.all([loadModules(), loadSubscriptions()]);
      setModuleNotice({ type: 'success', text: 'Module enabled successfully. You can now add and publish its content.' });
      setModuleBusy((prev) => ({ ...prev, [code]: false }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to enable module.';
      setModuleError((prev) => ({ ...prev, [code]: msg }));
      setModuleNotice({ type: 'error', text: msg });
      setModuleBusy((prev) => ({ ...prev, [code]: false }));
    }
  };

  const toggleModule = async (code: string, enabled: boolean) => {
    setModuleBusy((prev) => ({ ...prev, [code]: true }));
    setModuleError((prev) => ({ ...prev, [code]: null }));
    try {
      await apiFetch(`/api/saas/tenant-modules/${code}`, {
        method: 'PATCH',
        body: JSON.stringify({ isEnabled: enabled }),
      });
      await Promise.all([loadModules(), loadSubscriptions()]);
      setModuleNotice({ type: 'success', text: enabled ? 'Module enabled successfully.' : 'Module disabled.' });
      setModuleBusy((prev) => ({ ...prev, [code]: false }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update module.';
      setModuleError((prev) => ({ ...prev, [code]: msg }));
      setModuleNotice({ type: 'error', text: msg });
      setModuleBusy((prev) => ({ ...prev, [code]: false }));
    }
  };

  const moduleEnabled = (code: string) => enabledCodes.has(code);

  const startTrial = async () => {
    setTrialBusy(true);
    setTrialError(null);
    try {
      await apiFetch(`/api/saas/trial`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadSubscriptions();
      setTrialBusy(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start 7-day free trial.';
      setTrialError(msg);
      setTrialBusy(false);
    }
  };

  const createVcard = async (data: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/saas/vcards`, { method: 'POST', body: JSON.stringify(data) });
      setShowCreate(false);
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create V-Card.');
    }
  };

  const createLoyalty = async (data: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/saas/loyalty/programs`, { method: 'POST', body: JSON.stringify(data) });
      setShowCreate(false);
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create loyalty program.');
    }
  };

  const createRestaurant = async (data: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/saas/restaurant`, { method: 'POST', body: JSON.stringify(data) });
      setShowCreate(false);
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create restaurant.');
    }
  };

  const connectGMB = async (data: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/saas/reviews/gmb-connections`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setShowCreate(false);
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect GMB.');
    }
  };

  const createDemoBooking = async (data: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/saas/demo-bookings`, { method: 'POST', body: JSON.stringify(data) });
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create demo booking.');
    }
  };

  const startCheckout = async (moduleCode: string, action: 'renew' | 'recharge' | 'upgrade') => {
    const billingCycle = cycleByModule[moduleCode] === 'yearly' ? 'yearly' : 'monthly';
    const key = `${moduleCode}:${action}:${billingCycle}`;
    setCheckoutBusy(key);
    setCheckoutNotice(null);
    setSubError(null);
    try {
      const requestBody = buildSaasOrderRequest(moduleCode, billingCycle, action);
      const prepared = await prepareRazorpayCheckout({
        planCode: `saas:${requestBody.moduleCode}:${requestBody.billingCycle}`,
        itemName: moduleLabels[requestBody.moduleCode] || requestBody.moduleCode,
        billingCycle: requestBody.billingCycle,
        purpose: 'addon',
        createOrder: async (request) => {
          const order = await request<RazorpayServerOrder>('/api/saas/subscriptions', {
            method: 'POST',
            body: JSON.stringify(requestBody),
            headers: { 'Content-Type': 'application/json' },
          });
          if (order.status !== 'created') {
            throw new Error(order.message || (order as any).error || 'Unable to create the module order.');
          }
          return order;
        },
        notes: { purpose: 'saas_module', module_code: requestBody.moduleCode, action: requestBody.action },
        onDismiss: () => {
          setCheckoutNotice(t.saasCheckoutDismissed || 'Checkout dismissed. No payment was made.');
        },
        onSignatureSubmitted: () => {
          setCheckoutNotice(t.saasPaymentVerifying || 'Verifying payment signature…');
        },
        onPaymentFailed: (diagnostic) => {
          setCheckoutNotice(formatRazorpayPaymentFailedMessage(diagnostic));
        },
      });
      await prepared.open();
      setCheckoutNotice(t.saasAwaitingWebhook || 'Payment signature verified. Entitlement activates only after the verified Razorpay webhook.');
      await loadSubscriptions();
    } catch (err) {
      if (err instanceof RazorpayCheckoutDismissedError) {
        setCheckoutNotice(t.saasCheckoutDismissed || 'Checkout dismissed. No payment was made.');
      } else {
        setSubError(err instanceof Error ? err.message : 'Razorpay checkout could not continue.');
      }
    } finally {
      setCheckoutBusy(null);
    }
  };

  const enabledCodes = new Set(tenantModules.filter(m => m.isEnabled).map(m => m.moduleCode));
  const allModules = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'demo-bookings'];

  const moduleLabels: Record<string, string> = {
    vcard: t.saasVcardsTitle || 'Digital Business Cards',
    'qr-loyalty': t.saasLoyaltyTitle || 'Loyalty Programs',
    'restaurant-menu': t.saasRestaurantTitle || 'Restaurant Management',
    'ai-reviews': t.saasReviewsTitle || 'Google Reviews',
    'website-builder': t.saasTenantModulesTitle || 'Tenant Modules',
    'demo-bookings': t.saasDemoBookingsTitle || 'Demo Bookings',
  };

  const moduleViewMap: Record<string, ActiveView> = {
    vcard: 'vcards',
    'qr-loyalty': 'loyalty',
    'restaurant-menu': 'restaurant',
    'ai-reviews': 'reviews',
    'website-builder': 'tenant-modules',
    'demo-bookings': 'demo',
  };

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED]">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('modules')}
              className={`flex items-center gap-2 text-sm font-medium ${activeView === 'modules' ? 'text-[#ECC86A]' : 'text-[#B8B8C8] hover:text-white'}`}
            >
              <Plus className="w-4 h-4" /> <span>{t.saasModuleTitle || 'SaaS Modules'}</span>
            </button>
            <button
              type="button"
              onClick={() => { setActiveView('subscriptions'); loadSubscriptions(); }}
              className={`flex items-center gap-2 text-sm font-medium ${activeView === 'subscriptions' ? 'text-[#ECC86A]' : 'text-[#B8B8C8] hover:text-white'}`}
            >
              <Receipt className="w-4 h-4" /> <span>{t.saasSubscriptionsTitle || 'Subscriptions & Payments'}</span>
            </button>
          </div>
          <div className="flex items-center gap-4">
            {error && (
              <div className="flex items-center gap-2 px-3 py-1 rounded bg-[#1a1a1e] border border-[#333344] text-[#ef4444] text-xs">
                <AlertCircle className="w-3 h-3" /> {error}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 py-8">
        {activeView === 'modules' ? (
          <ModulesOverview />
        ) : activeView === 'subscriptions' ? (
          <SubscriptionView />
        ) : activeView === 'vcards' ? (
          <VcardsView />
        ) : activeView === 'loyalty' ? (
          <LoyaltyView />
        ) : activeView === 'restaurant' ? (
          <RestaurantView />
        ) : activeView === 'reviews' ? (
          <ReviewsView />
        ) : activeView === 'demo' ? (
          <DemoBookingsView />
        ) : (
          <TenantModulesView />
        )}
      </div>
    </div>
  );

  // ============================================================================
  // SUB-COMPONENTS
  // ============================================================================

  function SubscriptionView() {
    const activeSubscriptions = subscriptions.filter((s) => isActiveSubscriptionStatus(s.status));
    const trial = getTrialDisplayState(entitlement);
    const locale = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    const formatDate = (value: unknown) => {
      const raw = typeof value === 'string' ? value : '';
      if (!raw) return '—';
      const date = new Date(raw);
      return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(locale);
    };
    const statusClass = (status: string) => {
      const value = String(status || '').toLowerCase();
      if (value === 'active') return 'text-[#34d399] border-[#065f46]/50 bg-[#065f46]/15';
      if (value === 'pending' || value === 'created') return 'text-[#FBBF24] border-[#92400e]/50 bg-[#92400e]/15';
      if (value === 'failed') return 'text-[#f87171] border-[#b91c1c]/50 bg-[#b91c1c]/15';
      return 'text-[#B8B8C8] border-[#333344] bg-[#1a1a1e]/60';
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[#D4AF37]">VIJAY VISUALS · {t.saasModuleTitle || 'SaaS Modules'}</p>
            <h1 className="text-2xl font-serif font-bold text-white">{t.saasSubscriptionsTitle || 'Subscriptions & Payments'}</h1>
            <p className="text-sm text-[#B8B8C8] mt-1">{t.saasSubscriptionsSubtitle || 'Review your trial, module entitlement, renewals and payment history.'}</p>
          </div>
          <button
            type="button"
            onClick={() => loadSubscriptions()}
            disabled={subLoading}
            className="flex items-center gap-2 rounded-md border border-[#2A2A38] bg-[#12121A] px-3 py-2 text-xs text-[#D5D5E2] hover:border-[#D4AF37] disabled:opacity-50"
          >
            {subLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {t.saasRetry || 'Refresh'}
          </button>
        </div>

        {subUnauthorized && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-4 text-sm text-rose-200">
            {t.saasUnauthorized || 'You are not authorized to view subscription details.'}
          </div>
        )}
        {subError && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-4 text-sm text-rose-200">
            {subError}
          </div>
        )}
        {checkoutNotice && (
          <div role="status" className="rounded-lg border border-[#D4AF37]/30 bg-[#1D1A10]/60 p-4 text-sm text-[#ECC86A]">
            {checkoutNotice}
          </div>
        )}
        {subLoading && (
          <div className="flex items-center gap-2 text-xs text-[#B8B8C8]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t.saasLoading || 'Loading subscription details…'}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">{t.saasCurrentPackage || 'Current package'}</h2>
              <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase ${entitlement?.ok ? 'text-[#34d399] border-[#065f46]/50' : 'text-[#f87171] border-[#b91c1c]/40'}`}>
                {entitlement?.ok ? (t.saasEntitled || 'Entitled') : (t.saasNotEntitled || 'Not entitled')}
              </span>
            </div>
            {activeSubscriptions.length === 0 ? (
              <p className="text-sm text-[#8E8EA2]">{t.saasNoSubscriptions || 'No active paid module subscription yet.'}</p>
            ) : (
              <div className="space-y-2">
                {activeSubscriptions.map((sub) => (
                  <div key={sub.id} className="rounded-lg border border-[#1E1E2B] bg-[#09090D] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#ECC86A]">{moduleLabels[sub.module_code] || sub.module_code}</p>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase ${statusClass(sub.status)}`}>{sub.status}</span>
                    </div>
                    <p className="text-[11px] text-[#9A9AAE] mt-1">
                      {sub.plan_code} · {sub.billing_cycle} · {formatRecordedAmountInr(sub.amount_inr)}
                    </p>
                    <p className="text-[11px] text-[#9A9AAE]">{t.saasSubscriptionPeriod || 'Period'}: {formatDate(sub.starts_at)} → {formatDate(sub.ends_at)}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">{t.saasTrialStatus || '7-day trial'}</h2>
              <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase ${
                trial.label === 'active'
                  ? 'text-[#34d399] border-[#065f46]/50'
                  : trial.label === 'expired'
                    ? 'text-[#f87171] border-[#b91c1c]/40'
                    : 'text-[#B8B8C8] border-[#333344]'
              }`}>
                {trial.label === 'active' ? (t.saasTrialActive || 'Active') : trial.label === 'expired' ? (t.saasTrialExpired || 'Expired') : (t.saasTrialNotStarted || 'Not started')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-[#8E8EA2]">{t.saasTrialStart || 'Started'}</p>
                <p className="text-white mt-0.5">{formatDate(trial.startedAt)}</p>
              </div>
              <div>
                <p className="text-[#8E8EA2]">{t.saasTrialExpiry || 'Expires'}</p>
                <p className="text-white mt-0.5">{formatDate(trial.expiresAt)}</p>
              </div>
              <div>
                <p className="text-[#8E8EA2]">{t.saasTrialRemaining || 'Days remaining'}</p>
                <p className="text-white mt-0.5">{trial.remainingDays ?? '—'}</p>
              </div>
            </div>
            <p className="text-[11px] text-[#8E8EA2]">
              {trial.label === 'expired' && (t.saasNoTrial || 'One-time trial has already been used.')}
              {trial.label === 'unused' && (t.saasTrialEligible || 'Your one-time 7-day trial starts on first eligible module access.')}
              {trial.label === 'unavailable' && (t.saasTrialUnavailable || 'Trial status is unavailable on this deployment.')}
            </p>
          </section>
        </div>

        <section className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">{t.saasModuleEntitlement || 'SaaS module entitlement'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {allModules.map((code) => {
              const enabled = enabledCodes.has(code);
              const accessState = getModuleAccessState(code, entitlement, enabled);
              const cycle = cycleByModule[code] || 'monthly';
              const canEnable = accessState === 'trial-disabled';
              return (
                <div key={code} className="rounded-lg border border-[#1E1E2B] bg-[#09090D] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">{moduleLabels[code] || code}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] ${
                        accessState === 'paid-active' || accessState === 'trial-enabled' || accessState === 'free-active'
                          ? 'text-[#34d399] border-[#065f46]/50'
                          : accessState === 'trial-disabled'
                            ? 'text-[#ECC86A] border-[#D4AF37]/40'
                            : 'text-[#f87171] border-[#b91c1c]/40'
                      }`}>
                        {accessState === 'paid-active' ? (t.saasEntitledPaid || 'Paid active')
                          : accessState === 'trial-enabled' ? (t.saasEntitledTrial || 'Trial enabled')
                          : accessState === 'trial-disabled' ? (t.saasTrialEligible || 'Trial eligible')
                          : accessState === 'free-active' ? (t.saasFree || 'FREE')
                            : (t.saasNotEntitled || 'Not entitled')}
                      </span>
                      {canEnable && (
                        <button
                          type="button"
                          onClick={() => enableModule(code)}
                          disabled={loading || subLoading}
                          className="rounded border border-[#D4AF37]/40 bg-[#1D1A10] px-2 py-1 text-xs font-medium text-[#ECC86A] hover:border-[#D4AF37] disabled:opacity-50"
                        >
                          {t.saasEnable || 'Enable'}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#8E8EA2]">
                    {accessState === 'paid-active' ? 'Active paid subscription for this module.'
                    : accessState === 'trial-enabled' ? 'Trial entitled — module is enabled.'
                    : accessState === 'trial-disabled' ? 'Trial entitled — enable to use this module.'
                    : accessState === 'free-active' ? 'FREE core module — enable to use, no payment required.'
                    : 'No active trial or paid subscription.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={t.saasBillingCycle || 'Billing cycle'}
                      value={cycle}
                      onChange={(e) => setCycleByModule((prev) => ({ ...prev, [code]: e.target.value === 'yearly' ? 'yearly' : 'monthly' }))}
                      className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-xs text-white"
                      disabled={accessState === 'not-entitled' || accessState === 'free-active'}
                    >
                      <option value="monthly">{t.saasBillingMonthly || 'Monthly'}</option>
                      <option value="yearly">{t.saasBillingYearly || 'Yearly'}</option>
                    </select>
                    {(['renew', 'recharge', 'upgrade'] as const).map((action) => {
                      const busy = checkoutBusy === `${code}:${action}:${cycle}`;
                      const label = action === 'renew' ? (t.saasRenew || 'Renew') : action === 'upgrade' ? (t.saasUpgrade || 'Upgrade') : (t.saasRecharge || 'Recharge');
                      return (
                        <button
                          key={action}
                          type="button"
                          disabled={Boolean(checkoutBusy) || accessState === 'not-entitled' || accessState === 'trial-disabled' || accessState === 'free-active'}
                          onClick={() => startCheckout(code, action)}
                          className="rounded border border-[#D4AF37]/40 bg-[#1D1A10] px-3 py-1.5 text-xs font-medium text-[#ECC86A] hover:border-[#D4AF37] disabled:opacity-50"
                        >
                          {busy ? <Loader2 className="w-3 h-3 animate-spin inline mr-1" /> : null}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[#8E8EA2]">{t.saasNoAutoRenewal || 'No auto-renewal. Every payment is started manually; no charges are made automatically.'}</p>
          <p className="text-[11px] text-[#B8B8C8]">{t.saasManualRenewalNote || 'Recurring auto-renewal is not yet available. Use the Renew button to manually recharge and renew each cycle.'}</p>
        </section>

        <section className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">{t.saasPaymentHistory || 'Payment history'}</h2>
          {payments.length === 0 ? (
            <p className="text-sm text-[#8E8EA2]">{t.saasNoPayments || 'No payments recorded yet.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E1E2B] text-[#8E8EA2]">
                    <th className="py-2 pr-3">{t.saasPaymentDate || 'Date'}</th>
                    <th className="py-2 pr-3">{t.saasPaymentModule || 'Module / plan'}</th>
                    <th className="py-2 pr-3">{t.saasPaymentAmount || 'Amount'}</th>
                    <th className="py-2 pr-3">{t.saasSubscriptionStatus || 'Status'}</th>
                    <th className="py-2 pr-3">{t.saasPaymentReference || 'Reference'}</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} className="border-b border-[#14141e] last:border-0">
                      <td className="py-2 pr-3 text-[#B8B8C8]">{formatDate(payment.created_at)}</td>
                      <td className="py-2 pr-3 text-white">
                        {moduleLabels[String(payment.plan_code || '').split(':')[1]] || payment.plan_name || payment.plan_code}
                        <span className="block text-[10px] text-[#8E8EA2]">{payment.billing_cycle}</span>
                      </td>
                      <td className="py-2 pr-3 text-white">{formatRecordedAmountInr(payment.amount_inr)}</td>
                      <td className="py-2 pr-3">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] uppercase ${statusClass(payment.status)}`}>{payment.status}</span>
                      </td>
                      <td className="py-2 pr-3 font-mono-tabular text-[#9A9AAE]">{maskPaymentReference(payment.razorpay_payment_id || payment.razorpay_order_id)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11px] text-[#8E8EA2]">
            <Receipt className="w-3 h-3 inline mr-1" />
            {t.saasReceiptUnavailable || 'Receipt/invoice links are not available yet.'}
          </p>
        </section>
      </div>
    );
  }

  function ModulesOverview() {
    const trialEligible = Boolean(entitlement?.trialEligible && !entitlement?.trialActive && !entitlement?.trialConsumed);
    const trialActive = Boolean(entitlement?.trialActive);
    const trialConsumed = Boolean(entitlement?.trialConsumed);
    const trialRemainingDays = entitlement?.trialRemainingDays ?? null;
    const trialStartedAt = entitlement?.trialStartedAt ?? null;
    const trialExpiresAt = entitlement?.trialExpiresAt ?? null;
    const formatDate = (value: string | null) => {
      if (!value) return '—';
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    };

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-serif font-bold text-white">{t.saasModuleTitle || 'SaaS Product Modules'}</h1>
          <p className="text-[#B8B8C8]">{t.saasModuleSubtitle || 'Add-on business modules for your tenant website.'}</p>
        </div>

        {isPlatformOwner || entitlement?.source === 'owner_free' ? (
          <section className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-serif font-bold text-emerald-300 mb-1">
                  Platform Owner Full Access — All 5 SaaS Modules Unlocked Free
                </h2>
                <p className="text-sm text-[#D5E6DF]">
                  Digital Business Cards, QR Loyalty, Restaurant Management, Google Reviews, and Demo Bookings are unlocked free (₹0) with zero trial consumption or upgrade charges.
                </p>
              </div>
              <div className="px-4 py-2 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-xs font-semibold shrink-0">
                Owner Complimentary Active
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-[#D4AF37]/40 bg-[#1D1A10]/60 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-serif font-bold text-[#ECC86A] mb-1">7 Days Free Trial</h2>
                <p className="text-sm text-[#B8B8C8]">
                  Try all five SaaS modules — Digital Business Cards, Loyalty Programs, Restaurant Management, Google Reviews, Demo Bookings.
                </p>
                <p className="text-xs text-[#8E8EA2] mt-2">No payment required to start · No automatic charges · One trial per customer</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                {trialEligible && !trialActive && !trialConsumed ? (
                  <button
                    type="button"
                    onClick={startTrial}
                    disabled={trialBusy}
                    className="px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A] disabled:opacity-50"
                  >
                    {trialBusy ? <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> : null}Start 7-Day Free Trial
                  </button>
                ) : trialActive ? (
                  <div className="px-4 py-2 rounded bg-[#065f46]/20 text-[#34d399] border border-[#065f46]/40 text-sm">
                    Trial active · {trialRemainingDays} days remaining · Expires {formatDate(trialExpiresAt)}
                  </div>
                ) : (
                  <div className="px-4 py-2 rounded bg-[#b91c1c]/20 text-[#f87171] border border-[#b91c1c]/40 text-sm">
                    Trial already used · One trial per customer
                  </div>
                )}
                {trialError && (
                  <div className="px-4 py-2 rounded bg-[#b91c1c]/20 text-[#f87171] border border-[#b91c1c]/40 text-sm">
                    {trialError}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {allModules.map((code) => {
            const enabled = enabledCodes.has(code);
            const busy = moduleBusy[code] === true;
            const mErr = moduleError[code] || null;
            return (
              <div key={code} className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6 hover:border-[#DFBA5A]/40 transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-white">{moduleLabels[code]}</h3>
                  <button
                    type="button"
                    onClick={() => (enabled ? toggleModule(code, false) : enableModule(code))}
                    disabled={busy}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      enabled
                        ? 'bg-[#065f46]/20 text-[#34d399] border border-[#065f46]/40'
                        : busy
                          ? 'bg-[#1D1A10] text-[#B8B8C8] border border-[#2A2A38]/40 disabled:opacity-50 cursor-not-allowed'
                          : 'bg-[#D4AF37]/10 text-[#ECC86A] border border-[#D4AF37]/40 hover:border-[#D4AF37] hover:bg-[#D4AF37]/20'
                    }`}
                  >
                    {busy ? (
                      <Loader2 className="w-3 h-3 animate-spin inline mr-1" />
                    ) : null}
                    {enabled ? 'Enabled' : 'Enable'}
                  </button>
                </div>
                {mErr && (
                  <p className="text-[10px] text-[#f87171] mt-1 mb-3">{mErr}</p>
                )}
                <p className="text-[#B8B8C8] text-sm mb-4">
                  {enabled ? 'Module is active for this tenant.' : 'Enable this module to access its features.'}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView(moduleViewMap[code] || 'modules')}
                  className="text-xs font-medium text-[#DFBA5A] hover:text-white underline"
                >
                  Manage
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  function ViewNotice({ notice }: { notice: { type: 'success' | 'error'; text: string } | null }) {
    if (!notice) return null;
    return (
      <div role="status" className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${notice.type === 'success' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'}`}>
        {notice.type === 'success' ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
        <span className="flex-1">{notice.text}</span>
        <button type="button" onClick={() => setModuleNotice(null)} className="rounded p-0.5 hover:bg-black/5" aria-label="Dismiss"><X className="w-3.5 h-3.5" /></button>
      </div>
    );
  }

  function VcardsView() {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-serif font-bold text-white">{t.saasVcardsTitle || 'Digital Business Cards'}</h2>
            <p className="text-sm text-[#B8B8C8] mt-1">{t.saasVcardsSubtitle || 'Create, preview and publish your public V-Card.'}</p>
          </div>
        </div>
        <ViewNotice notice={moduleNotice} />
        <CrudModuleSection
          config={vcardConfig}
          enabled={moduleEnabled('vcard')}
          onEnable={() => enableModule('vcard')}
        />
      </div>
    );
  }

  function LoyaltyView() {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-serif font-bold text-white">{t.saasLoyaltyTitle || 'Loyalty Programs'}</h2>
            <p className="text-sm text-[#B8B8C8] mt-1">{t.saasLoyaltySubtitle || 'Set up a loyalty program, preview it, and publish its public page.'}</p>
          </div>
        </div>
        <ViewNotice notice={moduleNotice} />
        <CrudModuleSection
          config={loyaltyConfig}
          enabled={moduleEnabled('qr-loyalty')}
          onEnable={() => enableModule('qr-loyalty')}
        />
      </div>
    );
  }

  function RestaurantView() {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-serif font-bold text-white">{t.saasRestaurantTitle || 'Restaurant Management'}</h2>
            <p className="text-sm text-[#B8B8C8] mt-1">{t.saasRestaurantSubtitle || 'Set up your profile and menu, preview, and publish your public QR page.'}</p>
          </div>
        </div>
        <ViewNotice notice={moduleNotice} />
        <CrudModuleSection
          config={restaurantProfileConfig}
          enabled={moduleEnabled('restaurant-menu')}
          onEnable={() => enableModule('restaurant-menu')}
          onChange={() => loadModules()}
        />
        {moduleEnabled('restaurant-menu') && restaurants.length > 0 ? (
          <RestaurantMenuManager restaurantId={restaurants[0].id} onChanged={() => loadModules()} />
        ) : null}
      </div>
    );
  }

  function ReviewsView() {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-serif font-bold text-white">{t.saasReviewsTitle || 'Google Reviews'}</h2>
            <p className="text-sm text-[#B8B8C8] mt-1">Connect Google Business, manage replies, and publish reviews to your public page.</p>
          </div>
        </div>
        <ViewNotice notice={moduleNotice} />
        <ReviewsModuleSection enabled={moduleEnabled('ai-reviews')} onEnable={() => enableModule('ai-reviews')} />
      </div>
    );
  }

  function DemoBookingsView() {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-serif font-bold text-white">{t.saasDemoBookingsTitle || 'Demo Bookings'}</h2>
            <p className="text-sm text-[#B8B8C8] mt-1">{t.saasDemoBookingsSubtitle || 'Share a public demo-booking form and capture leads.'}</p>
          </div>
        </div>
        <ViewNotice notice={moduleNotice} />
        <DemoBookingsSection enabled={moduleEnabled('demo-bookings')} onEnable={() => enableModule('demo-bookings')} />
      </div>
    );
  }

  function TenantModulesView() {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-serif font-bold text-white">{t.saasTenantModulesTitle || 'Tenant Modules'}</h2>
        <p className="text-[#B8B8C8] text-sm">{t.saasTenantModulesSubtitle || 'Enable or disable SaaS modules per tenant.'}</p>

        <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2c] text-[#B8B8C8]">
                  <th className="pb-3 font-medium">Module</th>
                  <th className="pb-3 font-medium">Enabled</th>
                  <th className="pb-3 font-medium">Subscribed</th>
                </tr>
              </thead>
              <tbody>
                {tenantModules.map((m) => (
                  <tr key={m.moduleCode} className="border-b border-[#14141e] hover:bg-[#0a0a10]/30">
                    <td className="py-3 text-white">{moduleLabels[m.moduleCode]}</td>
                    <td className="py-3">{m.isEnabled ? <span className="text-[#34d399] text-xs">Yes</span> : <span className="text-[#f87171] text-xs">No</span>}</td>
                    <td className="py-3 text-[#B8B8C8]">{m.subscribedAt ? new Date(m.subscribedAt).toLocaleDateString() : 'â€”'}</td>
                  </tr>
                ))}
                {tenantModules.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-[#B8B8C8]">
                      No modules configured yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // CREATE FORMS
  // ============================================================================

  function VcardCreateForm({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (data: Record<string, unknown>) => void }) {
    const [form, setForm] = useState({
      businessName: '', firstName: '', lastName: '', email: '', phone: '',
      tagline: '', title: '', whatsapp: '', website: '', address: '', city: '',
      country: '', brandPrimaryColor: '#0D0D13', brandAccentColor: '#D4AF37',
      templateStyle: 'modern',
    });

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      onSubmit(form);
    };

    return (
      <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6 mt-6">
        <h3 className="font-semibold text-white mb-4">{t.saasVcardCreate || 'Create Digital Business Card'}</h3>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-xs text-[#B8B8C8] mb-1">Business Name</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">First Name</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Last Name</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Email</label>
            <input
              type="email"
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Phone</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              required
            />
          </div>
          <div className="col-span-2 flex gap-2">
            <button type="submit" className="flex-1 px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A]">
              {t.saasVcardCreate || 'Create'}
            </button>
            <button type="button" onClick={onCancel} className="px-4 py-2 rounded bg-[#14141e] border border-[#1e1e2c] text-[#B8B8C8] hover:text-white">
              Cancel
            </button>
          </div>
        </form>
      </div>
    );
  }

  function LoyaltyCreateForm({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (data: Record<string, unknown>) => void }) {
    const [form, setForm] = useState({
      programName: '', programTagline: '', pointsPerRupee: '1', rupeePerPoint: '100',
      welcomePoints: '0', tierBronze: '0', tierSilver: '500', tierGold: '1500', tierPlatinum: '5000',
    });

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      onSubmit(form);
    };

    return (
      <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6 mt-6">
        <h3 className="font-semibold text-white mb-4">{t.saasLoyaltyCreate || 'Create Loyalty Program'}</h3>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-xs text-[#B8B8C8] mb-1">Program Name</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.programName}
              onChange={(e) => setForm({ ...form, programName: e.target.value })}
              required
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-[#B8B8C8] mb-1">Tagline</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.programTagline}
              onChange={(e) => setForm({ ...form, programTagline: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Points per â‚¹1</label>
            <input
              type="number"
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.pointsPerRupee}
              onChange={(e) => setForm({ ...form, pointsPerRupee: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">â‚¹ per Point</label>
            <input
              type="number"
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.rupeePerPoint}
              onChange={(e) => setForm({ ...form, rupeePerPoint: e.target.value })}
            />
          </div>
          <div className="col-span-2 flex gap-2">
            <button type="submit" className="flex-1 px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A]">
              {t.saasLoyaltyCreate || 'Create'}
            </button>
            <button type="button" onClick={onCancel} className="px-4 py-2 rounded bg-[#14141e] border border-[#1e1e2c] text-[#B8B8C8] hover:text-white">
              Cancel
            </button>
          </div>
        </form>
      </div>
    );
  }

  function RestaurantCreateForm({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (data: Record<string, unknown>) => void }) {
    const [form, setForm] = useState({
      restaurantName: '', phone: '', email: '', address: '', city: '',
      cuisineType: '', tagline: '', description: '', tableCount: '1',
    });

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      onSubmit(form);
    };

    return (
      <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6 mt-6">
        <h3 className="font-semibold text-white mb-4">{t.saasRestaurantCreate || 'Create Restaurant'}</h3>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-xs text-[#B8B8C8] mb-1">Restaurant Name</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.restaurantName}
              onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Phone</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Email</label>
            <input
              type="email"
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-[#B8B8C8] mb-1">Address</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">City</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Cuisine Type</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.cuisineType}
              onChange={(e) => setForm({ ...form, cuisineType: e.target.value })}
            />
          </div>
          <div className="col-span-2 flex gap-2">
            <button type="submit" className="flex-1 px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A]">
              {t.saasRestaurantCreate || 'Create'}
            </button>
            <button type="button" onClick={onCancel} className="px-4 py-2 rounded bg-[#14141e] border border-[#1e1e2c] text-[#B8B8C8] hover:text-white">
              Cancel
            </button>
          </div>
        </form>
      </div>
    );
  }

  function GMBConnectForm({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (data: Record<string, unknown>) => void }) {
    const [form, setForm] = useState({
      businessName: '', googlePlaceId: '', googleBusinessAccountId: '',
      aiReplyEnabled: 'true', ownerApprovalRequired: 'true',
    });

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      onSubmit(form);
    };

    return (
      <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6 mt-6">
        <h3 className="font-semibold text-white mb-4">{t.saasReviewsConnect || 'Connect Google My Business'}</h3>
        <p className="text-[#B8B8C8] text-sm mb-4">
          Requires genuine Google OAuth credentials. Tokens are stored encrypted and rotated via OAuth.
        </p>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-xs text-[#B8B8C8] mb-1">Business Name</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Google Place ID</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.googlePlaceId}
              onChange={(e) => setForm({ ...form, googlePlaceId: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">Google Business Account ID</label>
            <input
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.googleBusinessAccountId}
              onChange={(e) => setForm({ ...form, googleBusinessAccountId: e.target.value })}
            />
          </div>
          <div className="col-span-2 flex gap-2 items-end">
            <button type="submit" className="flex-1 px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A]">
              {t.saasReviewsConnect || 'Connect'}
            </button>
            <button type="button" onClick={onCancel} className="px-4 py-2 rounded bg-[#14141e] border border-[#1e1e2c] text-[#B8B8C8] hover:text-white">
              Cancel
            </button>
          </div>
        </form>
      </div>
    );
  }
}
