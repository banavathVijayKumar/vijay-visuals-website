// ============================================================================
// VIJAY VISUALS — OWNER PRICING MANAGEMENT COMPONENT
// Platform Owner UI for viewing and updating dynamic pricing configuration.
// Calls /api/platform-owner/pricing/config (GET/PATCH). Owner-only.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  RefreshCw,
  RotateCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface OwnerPricingManagementProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  className?: string;
}

interface GstConfig {
  registrationStatus: string;
  taxRatePercent: number;
  gstin?: string;
}

interface PackageRow {
  code: string;
  name: string;
  priceInr: number;
  gstPercent: number;
  active: boolean;
}

interface HostingRow {
  planCode: string;
  name: string;
  initialInr: number;
  renewalInr: number;
  active: boolean;
}

interface AddOnRow {
  code: string;
  name: string;
  category: string;
  priceInr: number;
  active: boolean;
}

interface PricingConfigResponse {
  gst: GstConfig;
  packages: PackageRow[];
  hosting: HostingRow[];
  addOns: AddOnRow[];
}

export const OwnerPricingManagement: React.FC<OwnerPricingManagementProps> = ({
  onNotify,
  className,
}) => {
  const [config, setConfig] = useState<PricingConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Edit drafts
  const [gstDraft, setGstDraft] = useState({ registrationStatus: '', taxRatePercent: '' });
  const [packageEdits, setPackageEdits] = useState<Record<string, { priceInr: string; gstPercent: string; active: boolean }>>({});
  const [hostingEdits, setHostingEdits] = useState<Record<string, { initialInr: string; renewalInr: string; active: boolean }>>({});
  const [addonEdits, setAddonEdits] = useState<Record<string, { priceInr: string; active: boolean }>>({});

  const loadConfig = useCallback(async () => {
    try {
      const res = await apiFetch<PricingConfigResponse>('/api/platform-owner/pricing/config');
      setConfig(res);
      if (res.gst) {
        setGstDraft({
          registrationStatus: res.gst.registrationStatus,
          taxRatePercent: String(res.gst.taxRatePercent),
        });
      }
      res.packages.forEach((p) => {
        setPackageEdits((prev) => ({ ...prev, [p.code]: { priceInr: String(p.priceInr), gstPercent: String(p.gstPercent), active: p.active } }));
      });
      res.hosting.forEach((h) => {
        setHostingEdits((prev) => ({ ...prev, [h.planCode]: { initialInr: String(h.initialInr), renewalInr: String(h.renewalInr), active: h.active } }));
      });
      res.addOns.forEach((a) => {
        setAddonEdits((prev) => ({ ...prev, [a.code]: { priceInr: String(a.priceInr), active: a.active } }));
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to load pricing configuration.');
      onNotify(err?.message || 'Failed to load pricing configuration.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSaveGst = async () => {
    if (!config) return;
    setSaving(true);
    try {
      await apiFetch('/api/platform-owner/pricing/config', {
        method: 'PATCH',
        body: JSON.stringify({
          configType: 'gst',
          configKey: 'platform',
          newValue: {
            registrationStatus: gstDraft.registrationStatus,
            taxRatePercent: Number(gstDraft.taxRatePercent) || 0,
          },
          reason: 'Owner updated GST configuration via dashboard',
        }),
      });
      await loadConfig();
      onNotify('GST configuration updated.', 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to update GST configuration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePackage = async (code: string) => {
    const edit = packageEdits[code];
    if (!edit) return;
    setSaving(true);
    try {
      await apiFetch('/api/platform-owner/pricing/config', {
        method: 'PATCH',
        body: JSON.stringify({
          configType: 'package',
          configKey: code,
          newValue: {
            priceInr: Number(edit.priceInr) || 0,
            gstPercent: Number(edit.gstPercent) || 18,
            active: edit.active,
          },
          reason: `Owner updated package ${code} pricing via dashboard`,
        }),
      });
      await loadConfig();
      onNotify(`Package ${code} updated.`, 'success');
    } catch (err: any) {
      onNotify(err?.message || `Failed to update package ${code}.`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAddon = async (code: string) => {
    const edit = addonEdits[code];
    if (!edit) return;
    setSaving(true);
    try {
      await apiFetch('/api/platform-owner/pricing/config', {
        method: 'PATCH',
        body: JSON.stringify({
          configType: 'addon',
          configKey: code,
          newValue: {
            priceInr: Number(edit.priceInr) || 0,
            active: edit.active,
          },
          reason: `Owner updated add-on ${code} pricing via dashboard`,
        }),
      });
      await loadConfig();
      onNotify(`Add-on ${code} updated.`, 'success');
    } catch (err: any) {
      onNotify(err?.message || `Failed to update add-on ${code}.`, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-4">
        <AlertCircle className="w-4 h-4 text-red-400" />
        <span className="text-sm text-red-300">{error || 'Unable to load pricing configuration.'}</span>
      </div>
    );
  }

  return (
    <section className={`${className} space-y-6`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#E4E4E7]">Dynamic Pricing Management</h2>
          <p className="text-xs text-[#8E8EA2]">Server-authoritative pricing configuration. Changes apply to new quotations immediately.</p>
        </div>
        <button
          onClick={loadConfig}
          className="px-3 py-1.5 rounded-lg border border-[#2B2B3E] text-xs text-[#8E8EA2] hover:bg-[#181824] transition-colors"
        >
          <RefreshCw className="w-3 h-3 mr-1" /> Refresh
        </button>
      </div>

      {/* GST Configuration */}
      <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
          <h3 className="text-sm font-bold text-[#E4E4E7]">GST Configuration</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-[#8E8EA2] block mb-1">Registration Status</label>
            <select
              value={gstDraft.registrationStatus}
              onChange={(e) => setGstDraft({ ...gstDraft, registrationStatus: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
            >
              <option value="NOT_REGISTERED">Not Registered</option>
              <option value="REGISTERED">Registered</option>
              <option value="COMPOSITION_DEALER">Composition Dealer</option>
              <option value="EXEMPTED">Exempted</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-[#8E8EA2] block mb-1">Tax Rate (%)</label>
            <input
              type="number"
              value={gstDraft.taxRatePercent}
              onChange={(e) => setGstDraft({ ...gstDraft, taxRatePercent: e.target.value })}
              min="0" max="28"
              className="w-full px-3 py-2 rounded-lg bg-[#181824] border border-[#2B2B3E] text-sm text-[#E4E4E7] focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={handleSaveGst}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-sm disabled:opacity-50 transition-colors"
            >
              {saving ? 'Saving...' : 'Save GST'}
            </button>
          </div>
        </div>
        <p className="text-[10px] text-[#8E8EA2]">
          GST {config.gst.taxRatePercent}% {config.gst.registrationStatus === 'REGISTERED' ? 'is charged.' : 'is not charged.'}
        </p>
      </div>

      {/* Package Pricing */}
      <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Copy className="w-4 h-4 text-[#D4AF37]" />
          <h3 className="text-sm font-bold text-[#E4E4E7]">Website Packages</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#2B2B3E]">
                <th className="text-left pb-2 text-xs text-[#8E8EA2]">Package</th>
                <th className="text-right pb-2 text-xs text-[#8E8EA2]">Price (₹)</th>
                <th className="text-center pb-2 text-xs text-[#8E8EA2]">GST %</th>
                <th className="text-center pb-2 text-xs text-[#8E8EA2]">Active</th>
                <th className="text-right pb-2 text-xs text-[#8E8EA2]">Action</th>
              </tr>
            </thead>
            <tbody>
              {config.packages.map((pkg) => {
                const edit = packageEdits[pkg.code];
                return (
                  <tr key={pkg.code} className="border-b border-[#1E1E2C] hover:bg-[#181824]">
                    <td className="py-3">
                      <span className="font-semibold text-[#E4E4E7]">{pkg.name}</span>
                      <div className="text-[10px] text-[#8E8EA2]">{pkg.code}</div>
                    </td>
                    <td className="py-3 text-right">
                      <input
                        type="number"
                        value={edit?.priceInr ?? ''}
                        onChange={(e) => setPackageEdits((prev) => ({ ...prev, [pkg.code]: { ...prev[pkg.code], priceInr: e.target.value } }))}
                        className="w-full px-2 py-1 rounded bg-[#181824] border border-[#2B2B3E] text-xs text-[#E4E4E7] focus:border-[#D4AF37]"
                      />
                    </td>
                    <td className="py-3 text-center">
                      <input
                        type="number"
                        value={edit?.gstPercent ?? ''}
                        onChange={(e) => setPackageEdits((prev) => ({ ...prev, [pkg.code]: { ...prev[pkg.code], gstPercent: e.target.value } }))}
                        min="0" max="28"
                        className="w-full px-2 py-1 rounded bg-[#181824] border border-[#2B2B3E] text-xs text-[#E4E4E7] focus:border-[#D4AF37]"
                      />
                    </td>
                    <td className="py-3 text-center">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={edit?.active ?? pkg.active}
                          onChange={(e) => setPackageEdits((prev) => ({ ...prev, [pkg.code]: { ...prev[pkg.code], active: e.target.checked } }))}
                          className="rounded bg-[#181824] border-[#2B2B3E] text-[#D4AF37] focus:ring-[#D4AF37]"
                        />
                        {edit?.active ?? pkg.active ? 'Active' : 'Inactive'}
                      </label>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => handleSavePackage(pkg.code)}
                        disabled={saving}
                        className="px-3 py-1 rounded bg-[#D4AF37]/20 text-[#D4AF37] text-xs border border-[#D4AF37]/40 hover:bg-[#D4AF37]/40 transition-colors disabled:opacity-50"
                      >
                        Save
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add-ons */}
      <div className="bg-[#12121C] border border-[#2B2B3E] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <RotateCw className="w-4 h-4 text-[#D4AF37]" />
          <h3 className="text-sm font-bold text-[#E4E4E7]">Add-on Services</h3>
        </div>
        <div className="space-y-3">
          {config.addOns.map((addon) => {
            const edit = addonEdits[addon.code];
            return (
              <div key={addon.code} className="flex items-center justify-between py-2 border-b border-[#1E1E2C]">
                <div>
                  <span className="text-sm font-semibold text-[#E4E4E7]">{addon.name}</span>
                  <div className="text-[10px] text-[#8E8EA2]">{addon.category} · {addon.code}</div>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    value={edit?.priceInr ?? ''}
                    onChange={(e) => setAddonEdits((prev) => ({ ...prev, [addon.code]: { ...prev[addon.code], priceInr: e.target.value } }))}
                    className="w-24 px-2 py-1.5 rounded bg-[#181824] border border-[#2B2B3E] text-xs text-[#E4E4E7] focus:border-[#D4AF37]"
                  />
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={edit?.active ?? addon.active}
                      onChange={(e) => setAddonEdits((prev) => ({ ...prev, [addon.code]: { ...prev[addon.code], active: e.target.checked } }))}
                      className="rounded bg-[#181824] border-[#2B2B3E] text-[#D4AF37] focus:ring-[#D4AF37]"
                    />
                    {edit?.active ?? addon.active ? 'Active' : 'Inactive'}
                  </label>
                  <button
                    onClick={() => handleSaveAddon(addon.code)}
                    disabled={saving}
                    className="px-3 py-1 rounded bg-[#D4AF37]/20 text-[#D4AF37] text-xs border border-[#D4AF37]/40 hover:bg-[#D4AF37]/40 transition-colors disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-[10px] text-[#8E8EA2] italic">
        All pricing is server-calculated. Client never submits amounts. Changes apply to new quotations only — existing accepted proposals retain their frozen price snapshot.
      </p>
    </section>
  );
};