import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CreditCard,
  Package,
  RefreshCw,
  Save,
  Zap,
} from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { apiFetch } from '../lib/api';
import { OwnerTemplatePricing } from './OwnerTemplatePricing';
import { OwnerPricingManagement } from './OwnerPricingManagement';

interface OwnerPackageTemplateManagementProps {
  lang: Lang;
  onNavigate: (view: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function OwnerPackageTemplateManagement({ lang, onNavigate, onNotify }: OwnerPackageTemplateManagementProps) {
  const t = getI18n(lang);
  const [activeTab, setActiveTab] = useState<'packages' | 'templates' | 'gst'>('packages');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([
        apiFetch<{ packages: any[] }>('/api/platform-owner/pricing/config'),
        apiFetch<{ premiumTemplates: any[] }>('/api/platform-owner/premium-templates'),
      ]);
    } catch {
      setError('Failed to load management data.');
    } finally {
      setLoading(false);
    }
  }, []);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('owner-dashboard')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Owner Dashboard</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">Package & Template Management</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-6xl mx-auto px-6 sm:px-8 py-12">
        {error && (
          <div className="mb-6 rounded-md border border-[#7a1f1f] bg-[#3a1414]/30 p-3 text-[11px] text-[#fca5a5]">
            {error}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 mb-8 border-b border-[#1A1A26]">
          {[
            { id: 'packages' as const, label: 'Packages', icon: <Package className="w-4 h-4" /> },
            { id: 'templates' as const, label: 'Template Pricing', icon: <Package className="w-4 h-4" /> },
            { id: 'gst' as const, label: 'GST & Tax Settings', icon: <CreditCard className="w-4 h-4" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-3 rounded-t-lg text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-b-2 border-[#D4AF37]'
                  : 'text-[#B8B8C8] hover:text-white hover:bg-[#0A0A0F]/50'
              }`}
            >
              {tab.icon}
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Packages Tab */}
        {activeTab === 'packages' && (
          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
            <h2 className="text-base font-bold text-white mb-6">Package Pricing Management</h2>
            <p className="text-sm text-[#8E8EA2] mb-6">
              View and manage package pricing configuration. Changes require Owner authorization and are validated server-side.
            </p>
            <OwnerPricingManagement onNotify={onNotify} className="mt-4" />
          </div>
        )}

        {/* Templates Tab */}
        {activeTab === 'templates' && (
          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
            <h2 className="text-base font-bold text-white mb-6">Template Pricing Management</h2>
            <p className="text-sm text-[#8E8EA2] mb-6">
              Manage per-template one-time prices, active state, and terms. Only tpl-* SKUs can be modified.
            </p>
            <OwnerTemplatePricing onNotify={onNotify} />
          </div>
        )}

        {/* GST Tab */}
        {activeTab === 'gst' && (
          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
            <h2 className="text-base font-bold text-white mb-6">GST & Tax Settings</h2>
            <p className="text-sm text-[#8E8EA2] mb-6">
              Configure GST registration status and tax rates. These rates apply to all package and template purchases.
            </p>
            <div className="rounded-lg border border-[#242433] bg-[#060609] p-6">
              <div className="space-y-6">
                <div>
                  <label className="text-xs font-semibold text-[#B8B8C8] block mb-2">GST Registration Status</label>
                  <select className="w-full sm:w-64 rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none">
                    <option>Registered</option>
                    <option>Not Registered</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#B8B8C8] block mb-2">GST Rate (%)</label>
                  <input
                    type="number"
                    value="18"
                    className="w-full sm:w-64 rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#B8B8C8] block mb-2">GSTIN</label>
                  <input
                    type="text"
                    placeholder="29ABCDE1234F1Z5"
                    className="w-full sm:w-64 rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="button"
                className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-sm hover:bg-[#ECC86A] transition-colors"
              >
                Save GST Settings
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
