import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { apiFetch } from '../lib/api';

interface OwnerBanner {
  id: number;
  title: string;
  subtitle?: string;
  imageUrl: string;
  ctaLabel: string;
  ctaHref: string;
  startDate?: string;
  endDate?: string;
  active: boolean;
  displayOrder: number;
}

interface OwnerBannerManagementProps {
  lang: Lang;
  onNavigate: (view: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function OwnerBannerManagement({ lang, onNavigate, onNotify }: OwnerBannerManagementProps) {
  const t = getI18n(lang);
  const [banners, setBanners] = useState<OwnerBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<OwnerBanner | null>(null);
  const [form, setForm] = useState<{
    title: string;
    subtitle: string;
    imageUrl: string;
    ctaLabel: string;
    ctaHref: string;
    startDate: string;
    endDate: string;
    active: boolean;
    displayOrder: number;
  }>({
    title: '',
    subtitle: '',
    imageUrl: '',
    ctaLabel: 'Learn More',
    ctaHref: '/',
    startDate: '',
    endDate: '',
    active: true,
    displayOrder: 0,
  });
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBanners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ banners: OwnerBanner[] }>('/api/platform-owner/banners');
      setBanners(res.banners || []);
    } catch {
      setError('Failed to load banners.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  const resetForm = useCallback(() => {
    setForm({
      title: '',
      subtitle: '',
      imageUrl: '',
      ctaLabel: 'Learn More',
      ctaHref: '/',
      startDate: '',
      endDate: '',
      active: true,
      displayOrder: 0,
    });
    setEditing(null);
  }, []);

  const editBanner = useCallback((banner: OwnerBanner) => {
    setEditing(banner);
    setForm({
      title: banner.title,
      subtitle: banner.subtitle || '',
      imageUrl: banner.imageUrl,
      ctaLabel: banner.ctaLabel,
      ctaHref: banner.ctaHref,
      startDate: banner.startDate || '',
      endDate: banner.endDate || '',
      active: banner.active,
      displayOrder: banner.displayOrder,
    });
  }, []);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await apiFetch('/api/platform-owner/banners', {
          method: 'PATCH',
          body: JSON.stringify({
            id: editing.id,
            title: form.title,
            subtitle: form.subtitle || null,
            image_url: form.imageUrl,
            cta_label: form.ctaLabel,
            cta_href: form.ctaHref,
            start_date: form.startDate || null,
            end_date: form.endDate || null,
            active: form.active,
            display_order: form.displayOrder,
          }),
        });
        onNotify('Banner updated successfully.', 'success');
      } else {
        await apiFetch('/api/platform-owner/banners', {
          method: 'POST',
          body: JSON.stringify({
            title: form.title,
            subtitle: form.subtitle || null,
            image_url: form.imageUrl,
            cta_label: form.ctaLabel,
            cta_href: form.ctaHref,
            start_date: form.startDate || null,
            end_date: form.endDate || null,
            active: form.active,
            display_order: form.displayOrder,
          }),
        });
        onNotify('Banner created successfully.', 'success');
      }
      resetForm();
      await loadBanners();
    } catch (err: any) {
      setError(err.message || 'Failed to save banner.');
    } finally {
      setSaving(false);
    }
  }, [editing, form, loadBanners, resetForm, onNotify]);

  const handleDelete = useCallback(async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this banner?')) return;
    setDeletingId(id);
    try {
      await apiFetch(`/api/platform-owner/banners?id=${id}`, { method: 'DELETE' });
      onNotify('Banner deleted.', 'success');
      await loadBanners();
    } catch {
      setError('Failed to delete banner.');
    } finally {
      setDeletingId(null);
    }
  }, [loadBanners, onNotify]);

  const isBannerExpired = (banner: OwnerBanner): boolean => {
    if (!banner.active) return true;
    const now = new Date();
    if (banner.startDate && new Date(banner.startDate) > now) return true;
    if (banner.endDate && new Date(banner.endDate) < now) return true;
    return false;
  };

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
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">Offers & Banner Management</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-6xl mx-auto px-6 sm:px-8 py-12">
        {error && (
          <div className="mb-6 rounded-md border border-[#7a1f1f] bg-[#3a1414]/30 p-3 text-[11px] text-[#fca5a5]">
            {error}
          </div>
        )}

        {/* Create/Edit Banner Form */}
        <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8 mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-base font-bold text-white">{editing ? 'Edit Banner' : 'Create New Banner'}</h2>
            <button
              type="button"
              onClick={resetForm}
              className="text-[10px] text-[#8E8EA2] hover:text-white transition-colors"
            >
              {editing ? 'Cancel' : 'Cancel'}
            </button>
          </div>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="text-xs font-semibold text-[#B8B8C8] block mb-1">Banner Title</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Starter Preview Package — ₹50"
                className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1 lg:col-span-2">
              <label className="text-xs font-semibold text-[#B8B8C8] block mb-1">Subtitle</label>
              <input
                type="text"
                value={form.subtitle}
                onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                placeholder="Short promotional text"
                className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-xs font-semibold text-[#B8B8C8] block mb-1">Image URL</label>
              <input
                type="text"
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="https://example.com/banner.jpg"
                className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-xs font-semibold text-[#B8B8C8] block mb-1">CTA Label</label>
              <input
                type="text"
                value={form.ctaLabel}
                onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                placeholder="Learn More"
                className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-xs font-semibold text-[#B8B8C8] block mb-1">CTA Destination</label>
              <input
                type="text"
                value={form.ctaHref}
                onChange={(e) => setForm({ ...form, ctaHref: e.target.value })}
                placeholder="/templates or /packages"
                className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="text-xs font-semibold text-[#B8B8C8] block mb-1">Start Date</label>
              <input
                type="datetime-local"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="text-xs font-semibold text-[#B8B8C8] block mb-1">End Date</label>
              <input
                type="datetime-local"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-xs font-semibold text-[#B8B8C8] block mb-1">Display Order</label>
              <input
                type="number"
                value={form.displayOrder}
                onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#B8B8C8]">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="rounded border-[#242433] bg-[#060609] text-[#D4AF37] focus:ring-[#D4AF37]"
                />
                Active
              </label>
            </div>
            <div className="col-span-2 sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#ECC86A] transition-colors"
              >
                {saving ? 'Saving...' : editing ? 'Update Banner' : 'Create Banner'}
              </button>
            </div>
          </form>
        </div>

        {/* Banner List */}
        <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-base font-bold text-white">Managed Banners</h2>
            <button
              type="button"
              onClick={() => {
                setRefreshing(true);
                loadBanners().finally(() => setRefreshing(false));
              }}
              disabled={loading}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-xs text-[#B8B8C8] disabled:opacity-50 hover:border-[#D4AF37]/60 transition-colors"
            >
              <RefreshCw className="w-3 h-3 animate-spin" />
            </button>
          </div>

          {loading ? (
            <div className="px-4 py-8 text-center text-[#8E8EA2]">Loading banners...</div>
          ) : banners.length === 0 ? (
            <div className="px-4 py-8 text-center text-[#8E8EA2]">
              <Plus className="w-6 h-6 mx-auto mb-3 text-[#6B6B84]" />
              <p>No banners created yet. Create your first promotional banner above.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#242433] bg-[#060609]">
                    <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Title</th>
                    <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">CTA Destination</th>
                    <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Status</th>
                    <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Dates</th>
                    <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2] text-center">Order</th>
                    <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2] text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {banners.map((banner) => (
                    <tr key={banner.id} className="border-b border-[#1A1A26] hover:bg-[#0A0A0F]/50 transition-colors">
                      <td className="px-4 py-3 text-sm font-medium text-white">
                        {banner.title}
                        {banner.subtitle && <p className="text-[10px] text-[#8E8EA2] mt-1">{banner.subtitle}</p>}
                      </td>
                      <td className="px-4 py-3 text-sm text-[#B8B8C8] font-mono">
                        {banner.ctaHref}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          isBannerExpired(banner)
                            ? 'bg-[#1A1A26] text-[#6B6B84] border border-[#2A2A38]'
                            : 'bg-emerald-950/30 text-emerald-300 border border-emerald-500/30'
                        }`}>
                          {isBannerExpired(banner) ? 'Inactive/Expired' : 'Active'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-[#B8B8C8]">
                        {banner.startDate ? new Date(banner.startDate).toLocaleDateString() : '—'}
                        {banner.endDate ? ` to ${new Date(banner.endDate).toLocaleDateString()}` : ''}
                      </td>
                      <td className="px-4 py-3 text-sm text-center text-[#8E8EA2] font-mono">
                        {banner.displayOrder}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => editBanner(banner)}
                          className="p-1.5 rounded hover:bg-[#1A1A26] text-[#B8B8C8] hover:text-white transition-colors"
                          title="Edit"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(banner.id)}
                          disabled={deletingId === banner.id}
                          className="p-1.5 rounded hover:bg-[#1A1A26] text-[#6B6B84] hover:text-[#fca5a5] transition-colors disabled:opacity-50"
                          title="Delete"
                        >
                          {deletingId === banner.id ? (
                            <X className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-6 rounded-lg border border-[#242433] bg-[#060609]/50 p-4">
          <h3 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">Banner Rules</h3>
          <ul className="space-y-2 text-xs text-[#B8B8C8]">
            <li className="flex items-start gap-2">
              <Clock className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Expired offers (past end date) automatically stop appearing.</span>
            </li>
            <li className="flex items-start gap-2">
              <Clock className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Future-dated banners (start date in the future) do not appear until the date arrives.</span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Only Owner can create, edit, or delete banners.</span>
            </li>
            <li className="flex items-start gap-2">
              <Zap className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
              <span>Promotions never alter actual package or template prices — they are display-only.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
