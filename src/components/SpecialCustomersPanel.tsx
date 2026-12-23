// ============================================================================
// SpecialCustomersPanel — Owner Dashboard Special Customers Management
// Allows Platform Owner to grant/revoke complimentary package/template access
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  X,
  Calendar,
  Clock,
  UserCheck,
  UserX,
  RefreshCw,
  Trash2,
  Edit3,
  Eye,
  Filter,
  ChevronDown,
  ChevronUp,
  Mail,
  Package,
  Layout,
  AlertCircle,
  CheckCircle2,
  History,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatInr } from '../lib/customerPricing';

interface SpecialCustomerGrant {
  id: number;
  entitlementId: number;
  customerUserId: string;
  customerEmail: string;
  grantedByOwnerId: string;
  grantedByOwnerEmail: string;
  planCode: string;
  planName: string;
  planPriceInr: number;
  templateId: string | null;
  accessType: 'package' | 'template' | 'both';
  durationMonths: number | null;
  isLifetime: boolean;
  expiryDate: string | null;
  status: 'active' | 'expired' | 'revoked';
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
  revokedBy: string | null;
  entitlementStatus: string;
}

interface GrantHistoryEntry {
  id: number;
  grantId: number;
  action: 'granted' | 'renewed' | 'extended' | 'revoked' | 'expired';
  previousStatus: string | null;
  newStatus: string;
  performedByOwnerId: string;
  performedByOwnerEmail: string;
  detailsJson: string;
  createdAt: string;
}

interface CreateGrantData {
  customerEmail: string;
  websiteId?: string;
  publicSlug?: string;
  planCode: string;
  templateId?: string;
  accessType: 'package' | 'template' | 'both';
  durationMonths?: number;
  isLifetime?: boolean;
  expiryDate?: string;
  reason?: string;
}

const ACCESS_TYPE_LABELS: Record<string, string> = {
  package: 'Package Only',
  template: 'Template Only',
  both: 'Package + Template',
};

const PLAN_CODE_LABELS: Record<string, string> = {
  'starter-website': 'Starter Website Package (₹2,999)',
  'business-website': 'Business Website Package (₹7,999)',
  'ecommerce-website': 'E-Commerce Website Package (₹14,999)',
  'website-only': 'Website-Only Business Package (₹14,999)',
  'website-plus-pwa': 'Website + Branded PWA Add-On (₹22,999)',
  'custom-dev-enterprise': 'Custom Development & Multi-Branch Enterprise (₹49,999)',
  'portal-cinebharat-premium': 'CineBharat Premium Portal (Standalone)',
  'starter-preview': 'Starter Preview (Free Tier)',
};

const PLAN_CODES = [
  'starter-website',
  'business-website',
  'ecommerce-website',
  'website-only',
  'website-plus-pwa',
  'custom-dev-enterprise',
  'portal-cinebharat-premium',
  'starter-preview',
] as const;

const VALID_TEMPLATE_IDS = new Set([
  'grocery-store', 'supermarket', 'clothing-store', 'fashion-boutique',
  'mobile-store', 'electronics-store', 'medical-store', 'pharmacy',
  'hospital-clinic', 'restaurant', 'cloud-kitchen', 'hotel', 'bakery',
  'jewellery-store', 'photography-studio', 'video-editing-studio', 'wedding-photography',
  'event-management', 'real-estate', 'automobile-showroom', 'bike-garage',
  'beauty-salon', 'spa-wellness', 'gym-fitness', 'education-coaching',
  'travel-agency', 'furniture-store', 'interior-design', 'hardware-store',
  'pet-store', 'organic-farming', 'dairy-business', 'florist-gift-store',
  'legal-financial', 'digital-marketing', 'custom-business',
]);

function isValidTemplateId(id: string): boolean {
  return VALID_TEMPLATE_IDS.has(id.toLowerCase().trim());
}

const STATUS_BADGES: Record<string, string> = {
  active: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  expired: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  revoked: 'border-rose-400/30 bg-rose-400/10 text-rose-200',
};

const ACTION_LABELS: Record<string, string> = {
  granted: 'Granted',
  renewed: 'Renewed',
  extended: 'Extended',
  revoked: 'Revoked',
  expired: 'Expired',
};

const ACTION_COLORS: Record<string, string> = {
  granted: 'text-emerald-300',
  renewed: 'text-blue-300',
  extended: 'text-amber-300',
  revoked: 'text-rose-300',
  expired: 'text-slate-300',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${STATUS_BADGES[status] || STATUS_BADGES.revoked}`}
    >
      {status}
    </span>
  );
}

function AccessTypeBadge({ type }: { type: string }) {
  const colors: Record<string, string> = {
    package: 'border-blue-400/30 bg-blue-400/10 text-blue-200',
    template: 'border-purple-400/30 bg-purple-400/10 text-purple-200',
    both: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  };
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${colors[type] || colors.package}`}>
      {ACCESS_TYPE_LABELS[type] || type}
    </span>
  );
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function formatDateTime(dateStr: string | null): string {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

interface SpecialCustomersPanelProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function SpecialCustomersPanel({ onNotify }: SpecialCustomersPanelProps) {
  const [grants, setGrants] = useState<SpecialCustomerGrant[]>([]);
  const [history, setHistory] = useState<GrantHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchEmail, setSearchEmail] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired' | 'revoked'>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [selectedGrant, setSelectedGrant] = useState<SpecialCustomerGrant | null>(null);
  const [createForm, setCreateForm] = useState<CreateGrantData>({
    customerEmail: '',
    planCode: '',
    accessType: 'package',
    durationMonths: undefined,
    isLifetime: false,
    expiryDate: '',
    reason: '',
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<Record<number, boolean>>({});

  const loadGrants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchEmail) params.set('customerEmail', searchEmail);
      const response = await apiFetch<{ ok: boolean; grants: SpecialCustomerGrant[] }>(
        `/api/platform-owner/special-customers?${params.toString()}`
      );
      setGrants(response.grants || []);
    } catch (err: any) {
      setError(String(err?.message || 'Failed to load grants.'));
      onNotify('Failed to load special customer grants.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchEmail, onNotify]);

  const loadHistory = useCallback(async (grantId: number) => {
    try {
      const response = await apiFetch<{ ok: boolean; history: GrantHistoryEntry[] }>(
        `/api/platform-owner/special-customers/${grantId}/history`
      );
      setHistory(response.history || []);
    } catch (err: any) {
      onNotify('Failed to load grant history.', 'error');
    }
  }, [onNotify]);

  useEffect(() => {
    loadGrants();
  }, [loadGrants]);

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    // Client-side validation
    if (!createForm.customerEmail.trim()) {
      setCreateError('Customer email is required.');
      return;
    }
    if (!createForm.planCode) {
      setCreateError('Plan is required.');
      return;
    }
    if ((createForm.accessType === 'template' || createForm.accessType === 'both') && !createForm.templateId) {
      setCreateError('Template ID is required for template access.');
      return;
    }
    if (createForm.templateId && !isValidTemplateId(createForm.templateId)) {
      setCreateError('Invalid template ID. Please select a valid registered template.');
      return;
    }
    if (!createForm.isLifetime) {
      if (!createForm.durationMonths && !createForm.expiryDate) {
        setCreateError('Either duration (months) or expiry date is required for time-limited grants.');
        return;
      }
      if (createForm.durationMonths && (createForm.durationMonths < 1 || createForm.durationMonths > 120)) {
        setCreateError('Duration must be between 1 and 120 months.');
        return;
      }
      if (createForm.expiryDate) {
        const expiry = new Date(createForm.expiryDate);
        const now = new Date();
        if (expiry <= now) {
          setCreateError('Expiry date must be in the future.');
          return;
        }
      }
    } else {
      // Lifetime grant - clear duration and expiry
      if (createForm.durationMonths || createForm.expiryDate) {
        setCreateForm({ ...createForm, durationMonths: undefined, expiryDate: '' });
      }
    }

    setCreateLoading(true);

    try {
      const response = await apiFetch<{ ok: boolean; granted: boolean; grantId: number }>(
        '/api/platform-owner/special-customers',
        {
          method: 'POST',
          body: JSON.stringify(createForm),
        }
      );

      if (response.ok && response.granted) {
        onNotify('Complimentary access granted successfully.', 'success');
        setShowCreateModal(false);
        setCreateForm({
          customerEmail: '',
          planCode: '',
          accessType: 'package',
          durationMonths: undefined,
          isLifetime: false,
          expiryDate: '',
          reason: '',
        });
        loadGrants();
      } else {
        setCreateError('Failed to create grant.');
      }
    } catch (err: any) {
      setCreateError(String(err?.message || 'Failed to create grant.'));
    } finally {
      setCreateLoading(false);
    }
  };

  const handleRevokeGrant = async (grantId: number, reason?: string) => {
    setActionLoading((prev) => ({ ...prev, [grantId]: true }));
    try {
      const response = await apiFetch<{ ok: boolean; revoked: boolean }>(
        `/api/platform-owner/special-customers/${grantId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action: 'revoke', reason }),
        }
      );

      if (response.ok && response.revoked) {
        onNotify('Grant revoked successfully.', 'success');
        loadGrants();
      } else {
        onNotify('Failed to revoke grant.', 'error');
      }
    } catch (err: any) {
      onNotify(String(err?.message || 'Failed to revoke grant.'), 'error');
    } finally {
      setActionLoading((prev) => ({ ...prev, [grantId]: false }));
    }
  };

  const handleExtendGrant = async (grantId: number, additionalMonths: number) => {
    setActionLoading((prev) => ({ ...prev, [grantId]: true }));
    try {
      const response = await apiFetch<{ ok: boolean; extended: boolean }>(
        `/api/platform-owner/special-customers/${grantId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action: 'extend', additionalMonths }),
        }
      );

      if (response.ok && response.extended) {
        onNotify('Grant extended successfully.', 'success');
        loadGrants();
      } else {
        onNotify('Failed to extend grant.', 'error');
      }
    } catch (err: any) {
      onNotify(String(err?.message || 'Failed to extend grant.'), 'error');
    } finally {
      setActionLoading((prev) => ({ ...prev, [grantId]: false }));
    }
  };

  const handleRenewGrant = async (grantId: number, durationMonths: number, useRestoreAction = false) => {
    setActionLoading((prev) => ({ ...prev, [grantId]: true }));
    try {
      const payload = useRestoreAction
        ? durationMonths > 0
          ? { action: 'restore', durationMonths }
          : { action: 'restore' }
        : { action: 'renew', durationMonths };
      const response = await apiFetch<{ ok: boolean; renewed?: boolean; restored?: boolean }>(
        `/api/platform-owner/special-customers/${grantId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );

      if (response.ok && (response.renewed || response.restored)) {
        onNotify(response.restored ? 'Grant restored successfully.' : 'Grant renewed successfully.', 'success');
        loadGrants();
      } else {
        onNotify('Failed to renew grant.', 'error');
      }
    } catch (err: any) {
      onNotify(String(err?.message || 'Failed to renew grant.'), 'error');
    } finally {
      setActionLoading((prev) => ({ ...prev, [grantId]: false }));
    }
  };

  const handleViewHistory = (grant: SpecialCustomerGrant) => {
    setSelectedGrant(grant);
    setShowHistoryModal(true);
    loadHistory(grant.id);
  };

  const filteredGrants = grants.filter((grant) => {
    if (statusFilter !== 'all' && grant.status !== statusFilter) return false;
    if (searchEmail && !grant.customerEmail.toLowerCase().includes(searchEmail.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header with Create Grant button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="font-luxury text-xl text-[#F5E2AC]">Special Customer Grants</h3>
          <p className="mt-1 text-sm text-[#8E8EA2]">
            Manage complimentary package/template access for verified customers. No payment or Razorpay transaction is created.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-full bg-gold-gradient px-4 py-2 text-sm font-semibold text-[#08080A] hover:brightness-110"
        >
          <Plus className="h-4 w-4" /> Create Grant
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#606072]" />
          <input
            type="text"
            placeholder="Search by customer email..."
            value={searchEmail}
            onChange={(e) => setSearchEmail(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#242433] bg-[#101019] text-white placeholder-[#606072] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="px-4 py-2 rounded-lg border border-[#242433] bg-[#101019] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      {/* Grants Table */}
      <div className="rounded-2xl border border-[#242433] bg-[#0D0D14]/95 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-[#8E8EA2]">Loading grants…</div>
        ) : error ? (
          <div className="p-6 text-center text-rose-300">{error}</div>
        ) : filteredGrants.length === 0 ? (
          <div className="p-8 text-center text-[#8E8EA2]">
            {grants.length === 0 ? 'No grants created yet.' : 'No grants match the current filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[#77778A] bg-[#101019] border-b border-[#242433]">
                <tr>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Plan / Template</th>
                  <th className="p-3">Access Type</th>
                  <th className="p-3">Duration</th>
                  <th className="p-3">Expiry</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Created</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1D28] text-[#D7D7E2]">
                {filteredGrants.map((grant) => (
                  <tr key={grant.id} className="hover:bg-[#14141E]">
                    <td className="p-3">
                      <div>
                        <p className="font-medium text-white">{grant.customerEmail}</p>
                        <p className="text-[10px] text-[#8E8EA2]">{grant.customerUserId.slice(0, 12)}…</p>
                      </div>
                    </td>
                    <td className="p-3">
                      <div>
                        <p className="font-medium text-white">{grant.planName || grant.planCode}</p>
                        {grant.templateId && (
                          <p className="text-[10px] text-[#8E8EA2]">Template: {grant.templateId}</p>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <AccessTypeBadge type={grant.accessType} />
                    </td>
                    <td className="p-3">
                      {grant.isLifetime ? (
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <Clock className="h-3 w-3" /> Lifetime
                        </span>
                      ) : grant.durationMonths ? (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> {grant.durationMonths} month(s)
                        </span>
                      ) : (
                        <span className="text-[#8E8EA2]">—</span>
                      )}
                    </td>
                    <td className="p-3">
                      {grant.expiryDate ? formatDate(grant.expiryDate) : grant.isLifetime ? 'Lifetime' : '—'}
                    </td>
                    <td className="p-3">
                      <StatusBadge status={grant.status} />
                    </td>
                    <td className="p-3 text-[#8E8EA2]">{formatDate(grant.createdAt)}</td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleViewHistory(grant)}
                          disabled={actionLoading[grant.id]}
                          className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#8E8EA2] hover:text-white hover:bg-[#242433] disabled:opacity-50"
                          title="View History"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        {grant.status === 'active' && !grant.isLifetime && grant.durationMonths && (
                          <button
                            type="button"
                            onClick={() => {
                              const months = prompt('Additional months to extend (1-120):', '12');
                              if (months) handleExtendGrant(grant.id, parseInt(months, 10));
                            }}
                            disabled={actionLoading[grant.id]}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#8E8EA2] hover:text-white hover:bg-[#242433] disabled:opacity-50"
                            title="Extend Grant"
                          >
                            <ChevronDown className="h-4 w-4" />
                          </button>
                        )}
                        {grant.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => {
                              const reason = prompt('Reason for revocation (optional):');
                              if (reason !== null) handleRevokeGrant(grant.id, reason);
                            }}
                            disabled={actionLoading[grant.id]}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#8E8EA2] hover:text-rose-300 hover:bg-[#242433] disabled:opacity-50"
                            title="Revoke Grant"
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        )}
                        {(grant.status === 'expired' || grant.status === 'revoked') && (
                          <button
                            type="button"
                            onClick={() => {
                              if (grant.isLifetime) {
                                handleRenewGrant(grant.id, 0, true);
                              } else {
                                const months = prompt('Duration in months for renewal (1-120):', String(grant.durationMonths || 12));
                                const parsed = months ? parseInt(months, 10) : NaN;
                                if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 120) {
                                  handleRenewGrant(grant.id, parsed, grant.status === 'revoked');
                                }
                              }
                            }}
                            disabled={actionLoading[grant.id]}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#8E8EA2] hover:text-white hover:bg-[#242433] disabled:opacity-50"
                            title={grant.isLifetime || grant.status === 'revoked' ? 'Restore Grant' : 'Renew Grant'}
                          >
                            <RefreshCw className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Grant Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#0E0E16] border border-[#2B2B3C] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#1E1E2C] mb-4">
              <h3 className="font-luxury font-bold text-white text-lg">Create Complimentary Grant</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="inline-flex h-10 w-10 items-center justify-center text-[#848496] hover:text-white"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateGrant} className="space-y-4">
              {createError && (
                <div className="p-3 rounded bg-[#2D1418] border border-[#E53E3E]/50 text-[#FFBDBD] text-xs">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-[11px] text-[#B0B0C0] mb-1">
                  Customer Email <span className="text-rose-400">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={createForm.customerEmail}
                  onChange={(e) => setCreateForm({ ...createForm, customerEmail: e.target.value })}
                  placeholder="customer@example.com"
                  className="w-full px-4 py-2 rounded bg-[#14141E] border border-[#262636] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                />
                <p className="mt-1 text-[10px] text-[#8E8EA2]">Must be an active verified customer account.</p>
              </div>

              <div>
                <label className="block text-[11px] text-[#B0B0C0] mb-1">
                  Target Website ID (optional, recommended for existing sites)
                </label>
                <input
                  type="text"
                  value={createForm.websiteId || ''}
                  onChange={(e) => setCreateForm({ ...createForm, websiteId: e.target.value })}
                  placeholder="e.g., web_03e6e8030eb5cdf38bf7"
                  className="w-full px-4 py-2 rounded bg-[#14141E] border border-[#262636] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                />
                <p className="mt-1 text-[10px] text-[#8E8EA2]">
                  Use this to grant publish entitlement to an existing customer-owned website (owner+website scoped). Leave blank to create a new unpublished draft.
                </p>
              </div>

              <div>
                <label className="block text-[11px] text-[#B0B0C0] mb-1">
                  Target Public Slug (optional)
                </label>
                <input
                  type="text"
                  value={createForm.publicSlug || ''}
                  onChange={(e) => setCreateForm({ ...createForm, publicSlug: e.target.value })}
                  placeholder="e.g., sweetys-kithan"
                  className="w-full px-4 py-2 rounded bg-[#14141E] border border-[#262636] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#B0B0C0] mb-1">
                  Plan <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={createForm.planCode}
                  onChange={(e) => setCreateForm({ ...createForm, planCode: e.target.value })}
                  className="w-full px-4 py-2 rounded bg-[#14141E] border border-[#262636] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                >
                  <option value="">Select a plan</option>
                  {PLAN_CODES.map((code) => (
                    <option key={code} value={code}>{PLAN_CODE_LABELS[code] || code}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#B0B0C0] mb-1">Access Type <span className="text-rose-400">*</span></label>
                <div className="grid grid-cols-3 gap-2">
                  {(['package', 'template', 'both'] as const).map((type) => (
                    <button
                      type="button"
                      key={type}
                      onClick={() => setCreateForm({ ...createForm, accessType: type })}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                        createForm.accessType === type
                          ? 'bg-gold-gradient text-[#08080A] border-[#D4AF37]'
                          : 'text-[#8E8EA2] border-[#242433] hover:border-[#D4AF37]'
                      }`}
                    >
                      {ACCESS_TYPE_LABELS[type]}
                    </button>
                  ))}
                </div>
              </div>

              {createForm.accessType === 'template' || createForm.accessType === 'both' ? (
                <div>
                  <label className="block text-[11px] text-[#B0B0C0] mb-1">
                    Template ID <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required={createForm.accessType === 'template' || createForm.accessType === 'both'}
                    value={createForm.templateId || ''}
                    onChange={(e) => setCreateForm({ ...createForm, templateId: e.target.value })}
                    placeholder="e.g., grocery-store"
                    className={`w-full px-4 py-2 rounded bg-[#14141E] border border-[#262636] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] ${
                      createForm.templateId && !isValidTemplateId(createForm.templateId)
                        ? 'border-rose-400/50 bg-rose-400/05'
                        : ''
                    }`}
                  />
                  {createForm.templateId && !isValidTemplateId(createForm.templateId) && (
                    <p className="mt-1 text-[10px] text-rose-400">
                      Invalid template ID. Must match a registered template (e.g., grocery-store, clothing-store, etc.).
                    </p>
                  )}
                  <p className="mt-1 text-[10px] text-[#8E8EA2]">
                    36 registered templates: grocery-store, supermarket, clothing-store, fashion-boutique, mobile-store,
                    electronics-store, medical-store, pharmacy, hospital-clinic, restaurant, cloud-kitchen, hotel,
                    bakery, jewellery-store, photography-studio, video-editing-studio, wedding-photography,
                    event-management, real-estate, automobile-showroom, bike-garage, beauty-salon, spa-wellness,
                    gym-fitness, education-coaching, travel-agency, furniture-store, interior-design, hardware-store,
                    pet-store, organic-farming, dairy-business, florist-gift-store, legal-financial, digital-marketing,
                    custom-business.
                  </p>
                </div>
              ) : null}

              <div>
                <label className="block text-[11px] text-[#B0B0C0] mb-1">Duration Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateForm({ ...createForm, isLifetime: true, durationMonths: undefined, expiryDate: '' })}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                      createForm.isLifetime
                        ? 'bg-gold-gradient text-[#08080A] border-[#D4AF37]'
                        : 'text-[#8E8EA2] border-[#242433] hover:border-[#D4AF37]'
                    }`}
                  >
                    Lifetime Access
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateForm({ ...createForm, isLifetime: false })}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                      !createForm.isLifetime
                        ? 'bg-gold-gradient text-[#08080A] border-[#D4AF37]'
                        : 'text-[#8E8EA2] border-[#242433] hover:border-[#D4AF37]'
                    }`}
                  >
                    Time-Limited
                  </button>
                </div>
              </div>

              {!createForm.isLifetime && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#B0B0C0] mb-1">Duration (months)</label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={createForm.durationMonths || ''}
                      onChange={(e) => setCreateForm({ ...createForm, durationMonths: e.target.value ? parseInt(e.target.value, 10) : undefined })}
                      placeholder="e.g., 12"
                      className="w-full px-4 py-2 rounded bg-[#14141E] border border-[#262636] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#B0B0C0] mb-1">Expiry Date (optional)</label>
                    <input
                      type="date"
                      value={createForm.expiryDate || ''}
                      onChange={(e) => setCreateForm({ ...createForm, expiryDate: e.target.value })}
                      className="w-full px-4 py-2 rounded bg-[#14141E] border border-[#262636] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-[#B0B0C0] mb-1">Internal Reason / Note</label>
                <textarea
                  value={createForm.reason || ''}
                  onChange={(e) => setCreateForm({ ...createForm, reason: e.target.value })}
                  rows={3}
                  placeholder="Why is this grant being created?"
                  className="w-full px-4 py-2 rounded bg-[#14141E] border border-[#262636] text-white focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 rounded-lg border border-[#242433] bg-[#101019] text-[#B8B8C8] font-semibold hover:bg-[#171722] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoading}
                  className="flex-1 py-2.5 rounded-lg bg-gold-gradient text-[#08080A] font-semibold hover:brightness-110 disabled:opacity-50"
                >
                  {createLoading ? 'Creating…' : 'Create Grant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal */}
      {showHistoryModal && selectedGrant && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0E0E16] border border-[#2B2B3C] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#1E1E2C] mb-4">
              <div>
                <h3 className="font-luxury font-bold text-white text-lg">Grant History</h3>
                <p className="text-sm text-[#8E8EA2]">{selectedGrant.customerEmail} · {selectedGrant.planName}</p>
              </div>
              <button
                type="button"
                onClick={() => { setShowHistoryModal(false); setSelectedGrant(null); }}
                className="inline-flex h-10 w-10 items-center justify-center text-[#848496] hover:text-white"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {history.length === 0 ? (
              <div className="text-center py-8 text-[#8E8EA2]">No history entries.</div>
            ) : (
              <div className="space-y-3">
                {history.map((entry) => (
                  <div key={entry.id} className="rounded-lg border border-[#242433] bg-[#101019] p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className={`font-semibold ${ACTION_COLORS[entry.action] || 'text-white'}`}>
                          {ACTION_LABELS[entry.action] || entry.action}
                        </span>
                        <span className="text-[10px] text-[#8E8EA2]">{formatDateTime(entry.createdAt)}</span>
                      </div>
                      <span className="text-[10px] text-[#8E8EA2]">By {entry.performedByOwnerEmail}</span>
                    </div>
                    {entry.detailsJson && (
                      <details className="mt-3">
                        <summary className="text-[10px] text-[#8E8EA2] cursor-pointer">View Details</summary>
                        <pre className="mt-2 p-2 rounded bg-[#0A0A0F] text-[10px] text-[#B8B8C8] overflow-x-auto">
                          {JSON.stringify(JSON.parse(entry.detailsJson), null, 2)}
                        </pre>
                      </details>
                    )}
                    <div className="mt-2 flex justify-between text-[10px] text-[#8E8EA2]">
                      <span>Previous: {entry.previousStatus || '—'}</span>
                      <span>New: {entry.newStatus}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}