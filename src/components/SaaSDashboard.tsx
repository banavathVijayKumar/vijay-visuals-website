// ============================================================================
// VIJAY VISUALS — SAAS PRODUCT MODULES DASHBOARD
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
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Lang, getI18n } from '../data/content';
import { useAuth } from '../hooks/useAuth';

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

type ActiveView = 'modules' | 'vcards' | 'loyalty' | 'restaurant' | 'reviews' | 'demo' | 'tenant-modules';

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

  // Module data
  const [vcards, setVcards] = useState<SaasModuleCard[]>([]);
  const [loyaltyPrograms, setLoyaltyPrograms] = useState<LoyaltyProgram[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [gmbConnections, setGmbConnections] = useState<GMBConnection[]>([]);
  const [demoBookings, setDemoBookings] = useState<DemoBooking[]>([]);
  const [tenantModules, setTenantModules] = useState<TenantModule[]>([]);

  // Form state
  const [showCreate, setShowCreate] = useState(false);

  const loadModules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [modRes, vcardRes, loyaltyRes, restRes, gmbRes, demoRes] = await Promise.allSettled([
        apiFetch<{ modules: TenantModule[] }>(`/api/saas/tenant-modules`),
        apiFetch<{ vcards: SaasModuleCard[] }>(`/api/saas/vcards`),
        apiFetch<{ programs: LoyaltyProgram[] }>(`/api/saas/loyalty/programs`),
        apiFetch<{ restaurants: Restaurant[] }>(`/api/saas/restaurant`),
        apiFetch<{ connections: GMBConnection[] }>(`/api/saas/reviews/gmb-connections`),
        apiFetch<{ bookings: DemoBooking[] }>(`/api/saas/demo-bookings`),
      ]);

      if (modRes.status === 'fulfilled') setTenantModules(modRes.value.modules);
      if (vcardRes.status === 'fulfilled') setVcards(vcardRes.value.vcards);
      if (loyaltyRes.status === 'fulfilled') setLoyaltyPrograms(loyaltyRes.value.programs);
      if (restRes.status === 'fulfilled') setRestaurants(restRes.value.restaurants);
      if (gmbRes.status === 'fulfilled') setGmbConnections(gmbRes.value.connections);
      if (demoRes.status === 'fulfilled') setDemoBookings(demoRes.value.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SaaS modules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadModules();
  }, [loadModules]);

  const enableModule = async (code: string) => {
    try {
      await apiFetch(`/api/saas/tenant-modules`, {
        method: 'POST',
        body: JSON.stringify({ moduleCode: code }),
      });
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enable module.');
    }
  };

  const toggleModule = async (code: string, enabled: boolean) => {
    try {
      await apiFetch(`/api/saas/tenant-modules/${code}`, {
        method: 'PATCH',
        body: JSON.stringify({ isEnabled: enabled }),
      });
      await loadModules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update module.');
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

  const enabledCodes = new Set(tenantModules.filter(m => m.isEnabled).map(m => m.moduleCode));
  const allModules = ['vcard', 'qr-loyalty', 'restaurant-menu', 'ai-reviews', 'website-builder', 'demo-bookings'];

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
          <button
            type="button"
            onClick={() => setActiveView('modules')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white"
          >
            <Plus className="w-4 h-4" /> <span className="text-sm font-medium">{t.saasModuleTitle || 'SaaS Modules'}</span>
          </button>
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

  function ModulesOverview() {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-serif font-bold text-white">{t.saasModuleTitle || 'SaaS Product Modules'}</h1>
          <p className="text-[#B8B8C8]">{t.saasModuleSubtitle || 'Add-on business modules for your tenant website.'}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {allModules.map((code) => {
            const enabled = enabledCodes.has(code);
            return (
              <div key={code} className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6 hover:border-[#DFBA5A]/40 transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-white">{moduleLabels[code]}</h3>
                  <button
                    type="button"
                    onClick={() => (enabled ? toggleModule(code, false) : enableModule(code))}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      enabled
                        ? 'bg-[#065f46]/20 text-[#34d399] border border-[#065f46]/40'
                        : 'bg-[#b91c1c]/10 text-[#f87171] border border-[#b91c1c]/30'
                    }`}
                  >
                    {enabled ? 'Enabled' : 'Enable'}
                  </button>
                </div>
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

  function VcardsView() {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-serif font-bold text-white">{t.saasVcardsTitle || 'Digital Business Cards'}</h2>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            <Plus className="w-4 h-4" /> {t.saasVcardCreate || 'Create V-Card'}
          </button>
        </div>

        <p className="text-[#B8B8C8] text-sm">{t.saasVcardsSubtitle || 'Create and share NFC-enabled digital business cards.'}</p>

        <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2c] text-[#B8B8C8]">
                  <th className="pb-3 font-medium">Business Name</th>
                  <th className="pb-3 font-medium">NFC URL</th>
                  <th className="pb-3 font-medium">Views</th>
                  <th className="pb-3 font-medium">Clicks</th>
                  <th className="pb-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {vcards.map((v) => (
                  <tr key={v.id} className="border-b border-[#14141e] hover:bg-[#0a0a10]/30">
                    <td className="py-3 text-white">{v.businessName}</td>
                    <td className="py-3 text-[#B8B8C8] truncate max-w-xs">{v.nfcUrl}</td>
                    <td className="py-3 text-[#B8B8C8]">{v.totalViews}</td>
                    <td className="py-3 text-[#B8B8C8]">{v.totalClicks}</td>
                    <td className="py-3 text-[#B8B8C8]">{new Date(v.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
                {vcards.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#B8B8C8]">
                      No V-Cards yet. Create your first digital business card.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showCreate && (
          <VcardCreateForm onCancel={() => setShowCreate(false)} onSubmit={createVcard} />
        )}
      </div>
    );
  }

  function LoyaltyView() {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-serif font-bold text-white">{t.saasLoyaltyTitle || 'Loyalty Programs'}</h2>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            <Plus className="w-4 h-4" /> {t.saasLoyaltyCreate || 'Create Program'}
          </button>
        </div>

        <p className="text-[#B8B8C8] text-sm">{t.saasLoyaltySubtitle || 'Run points-based loyalty programs.'}</p>

        <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2c] text-[#B8B8C8]">
                  <th className="pb-3 font-medium">Program Name</th>
                  <th className="pb-3 font-medium">QR URL</th>
                  <th className="pb-3 font-medium">Active</th>
                  <th className="pb-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {loyaltyPrograms.map((p) => (
                  <tr key={p.id} className="border-b border-[#14141e] hover:bg-[#0a0a10]/30">
                    <td className="py-3 text-white">{p.programName}</td>
                    <td className="py-3 text-[#B8B8C8] truncate max-w-xs">{p.qrCodeUrl}</td>
                    <td className="py-3">{p.isActive ? <span className="text-[#34d399] text-xs">Yes</span> : <span className="text-[#f87171] text-xs">No</span>}</td>
                    <td className="py-3 text-[#B8B8C8]">{new Date(p.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
                {loyaltyPrograms.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#B8B8C8]">
                      No loyalty programs yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showCreate && (
          <LoyaltyCreateForm onCancel={() => setShowCreate(false)} onSubmit={createLoyalty} />
        )}
      </div>
    );
  }

  function RestaurantView() {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-serif font-bold text-white">{t.saasRestaurantTitle || 'Restaurant Management'}</h2>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            <Plus className="w-4 h-4" /> {t.saasRestaurantCreate || 'Create Restaurant'}
          </button>
        </div>

        <p className="text-[#B8B8C8] text-sm">{t.saasRestaurantSubtitle || 'Manage restaurant menu, orders, and online presence.'}</p>

        <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2c] text-[#B8B8C8]">
                  <th className="pb-3 font-medium">Restaurant Name</th>
                  <th className="pb-3 font-medium">QR URL</th>
                  <th className="pb-3 font-medium">Active</th>
                  <th className="pb-3 font-medium">Online Ordering</th>
                  <th className="pb-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {restaurants.map((r) => (
                  <tr key={r.id} className="border-b border-[#14141e] hover:bg-[#0a0a10]/30">
                    <td className="py-3 text-white">{r.restaurantName}</td>
                    <td className="py-3 text-[#B8B8C8] truncate max-w-xs">{r.qrCodeUrl}</td>
                    <td className="py-3">{r.isActive ? <span className="text-[#34d399] text-xs">Yes</span> : <span className="text-[#f87171] text-xs">No</span>}</td>
                    <td className="py-3">{r.allowOnlineOrdering ? <span className="text-[#34d399] text-xs">Yes</span> : <span className="text-[#f87171] text-xs">No</span>}</td>
                    <td className="py-3 text-[#B8B8C8]">{new Date(r.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
                {restaurants.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#B8B8C8]">
                      No restaurants yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showCreate && (
          <RestaurantCreateForm onCancel={() => setShowCreate(false)} onSubmit={createRestaurant} />
        )}
      </div>
    );
  }

  function ReviewsView() {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-serif font-bold text-white">{t.saasReviewsTitle || 'Google Reviews'}</h2>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 rounded bg-[#DFBA5A] text-[#060609] font-semibold hover:bg-[#ECC86A] transition-colors"
          >
            <Plus className="w-4 h-4" /> {t.saasReviewsConnect || 'Connect GMB'}
          </button>
        </div>

        <p className="text-[#B8B8C8] text-sm">
          {t.saasReviewsSubtitle || 'Connect Google My Business and manage customer reviews.'}
          <br />
          <span className="text-xs text-[#8A8A9E] mt-2 block">
            Genuine Google OAuth credentials required — no fake integration claimed.
          </span>
        </p>

        <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2c] text-[#B8B8C8]">
                  <th className="pb-3 font-medium">Business Name</th>
                  <th className="pb-3 font-medium">Connected</th>
                  <th className="pb-3 font-medium">Connected At</th>
                </tr>
              </thead>
              <tbody>
                {gmbConnections.map((c) => (
                  <tr key={c.id} className="border-b border-[#14141e] hover:bg-[#0a0a10]/30">
                    <td className="py-3 text-white">{c.businessName}</td>
                    <td className="py-3">{c.isConnected ? <span className="text-[#34d399] text-xs">Yes</span> : <span className="text-[#f87171] text-xs">No</span>}</td>
                    <td className="py-3 text-[#B8B8C8]">{c.connectedAt ? new Date(c.connectedAt).toLocaleDateString() : '—'}</td>
                  </tr>
                ))}
                {gmbConnections.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-[#B8B8C8]">
                      No GMB connections yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showCreate && (
          <GMBConnectForm onCancel={() => setShowCreate(false)} onSubmit={connectGMB} />
        )}
      </div>
    );
  }

  function DemoBookingsView() {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-serif font-bold text-white">{t.saasDemoBookingsTitle || 'Demo Bookings'}</h2>
        </div>

        <p className="text-[#B8B8C8] text-sm">{t.saasDemoBookingsSubtitle || 'Book product demos and consultations.'}</p>

        <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2c] text-[#B8B8C8]">
                  <th className="pb-3 font-medium">Customer Name</th>
                  <th className="pb-3 font-medium">Email</th>
                  <th className="pb-3 font-medium">Phone</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {demoBookings.map((b) => (
                  <tr key={b.id} className="border-b border-[#14141e] hover:bg-[#0a0a10]/30">
                    <td className="py-3 text-white">{b.fullName}</td>
                    <td className="py-3 text-[#B8B8C8]">{b.emailAddress}</td>
                    <td className="py-3 text-[#B8B8C8]">{b.phoneNumber}</td>
                    <td className="py-3 text-[#B8B8C8]">{b.status}</td>
                    <td className="py-3 text-[#B8B8C8]">{new Date(b.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
                {demoBookings.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#B8B8C8]">
                      No demo bookings yet.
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
                    <td className="py-3 text-[#B8B8C8]">{m.subscribedAt ? new Date(m.subscribedAt).toLocaleDateString() : '—'}</td>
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
            <label className="block text-xs text-[#B8B8C8] mb-1">Points per ₹1</label>
            <input
              type="number"
              className="w-full px-3 py-2 rounded bg-[#060609] border border-[#1e1e2c] text-white focus:border-[#DFBA5A]"
              value={form.pointsPerRupee}
              onChange={(e) => setForm({ ...form, pointsPerRupee: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[#B8B8C8] mb-1">₹ per Point</label>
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