import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { BannerStudioBanner } from '../types/platform';
import { BannerPreview } from './BannerPreview';
import { BannerMediaLibrary } from './BannerMediaLibrary';
import { BannerSettings } from './BannerSettings';
import { BannerOfferManager } from './BannerOfferManager';
import { BannerVersionHistory } from './BannerVersionHistory';

interface OwnerBannerStudioProps {
  lang: 'en' | 'te';
  onNavigate: (view: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface BannerFormState {
  id: number | null;
  title: string;
  subtitle: string | null;
  imageUrl: string;
  videoUrl: string | null;
  ctaLabel: string;
  ctaHref: string;
  startDate: string | null;
  endDate: string | null;
  active: boolean;
  displayOrder: number;
  layout: 'hero' | 'split' | 'center' | 'floating';
  textAlignment: 'left' | 'center' | 'right';
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  textColor: string;
  backgroundColor: string;
  overlayOpacity: number;
  buttonTextColor: string;
  buttonBgColor: string;
  focalX: number;
  focalY: number;
  cropMode: 'cover' | 'contain' | 'fill';
  slideDuration: number;
  transitionStyle: 'slide' | 'fade' | 'zoom';
  isDraft: boolean;
  publishedAt: string | null;
  versionNumber: number;
  selectedMediaId: number | null;
}

const INITIAL_STATE: BannerFormState = {
  id: null,
  title: '',
  subtitle: null,
  imageUrl: '',
  videoUrl: null,
  ctaLabel: 'Learn More',
  ctaHref: '/',
  startDate: null,
  endDate: null,
  active: true,
  displayOrder: 0,
  layout: 'hero',
  textAlignment: 'center',
  fontSize: 'lg',
  textColor: '#FFFFFF',
  backgroundColor: '#05050A',
  overlayOpacity: 0.5,
  buttonTextColor: '#08080A',
  buttonBgColor: '#D4AF37',
  focalX: 50,
  focalY: 50,
  cropMode: 'cover',
  slideDuration: 5000,
  transitionStyle: 'slide',
  isDraft: true,
  publishedAt: null,
  versionNumber: 1,
  selectedMediaId: null,
};

export function OwnerBannerStudio({ lang, onNavigate, onNotify }: OwnerBannerStudioProps) {
  const te = lang === 'te';

  const T = {
    studio: te ? 'బ్యానర్ స్టూడియో' : 'Banner Studio',
    back: te ? 'వెనుకకు' : 'Back',
    ownerDashboard: te ? 'యజమanine డ్యాష్‌బోర్డు' : 'Owner Dashboard',
    newBanner: te ? 'కొత్త బ్యానర్' : 'New Banner',
    editBanner: te ? 'బ్యానర్ సవరించు' : 'Edit Banner',
    draft: te ? 'డ్రాఫ్ట్' : 'Draft',
    publish: te ? 'ప్రచురించు' : 'Publish',
    unpublish: te ? 'ప్రచురణ రద్దు' : 'Unpublish',
    delete: te ? 'తొలగించు' : 'Delete',
    save: te ? 'సేవ్' : 'Save',
    creating: te ? 'సృష్టిస్తోంది...' : 'Creating...',
    updating: te ? 'సవరిస్తోంది...' : 'Updating...',
    publishing: te ? 'ప్రచురిస్తోంది...' : 'Publishing...',
    unpublishing: te ? 'రద్దు చేస్తోంది...' : 'Unpublishing...',
    deleting: te ? 'తొలగిస్తోంది...' : 'Deleting...',
    banners: te ? 'బ్యానర్లు' : 'Banners',
    draftBanners: te ? 'డ్రాఫ్ట్ బ్యానర్లు' : 'Draft Banners',
    publishedBanners: te ? 'ప్రచురిత బ్యానర్లు' : 'Published Banners',
    activeBanners: te ? 'సక్రియ బ్యానర్లు' : 'Active Banners',
    preview: te ? 'లైవ్ ప్రివ్యూ' : 'Live Preview',
    settings: te ? 'సెట్టింగ్స్' : 'Settings',
    media: te ? 'మాధ్యమ లైబ్రరీ' : 'Media Library',
    offers: te ? 'ఆఫర్ నిర్వాహణ' : 'Offer Management',
    versions: te ? 'వెర్షన్ చరిత్ర' : 'Version History',
    noBanners: te ? 'బ్యానర్లు లేదు' : 'No banners yet',
    createFirst: te ? 'మొదటి బ్యానర్ సృష్టించండి' : 'Create your first banner',
    bannerCreated: te ? 'బ్యానర్ సృష్టించబడింది' : 'Banner created successfully.',
    bannerUpdated: te ? 'బ్యానర్ సవరించబడింది' : 'Banner updated successfully.',
    bannerPublished: te ? 'బ్యానర్ ప్రచురించబడింది' : 'Banner published successfully.',
    bannerUnpublished: te ? 'బ్యానర్ రద్దు చేయబడింది' : 'Banner unpublished successfully.',
    bannerDeleted: te ? 'బ్యానర్ తొలగించబడింది' : 'Banner deleted successfully.',
    draftPublished: te ? 'డ్రాఫ్ట్ ప్రచురించబడింది' : 'Draft published as new version.',
    errorLoad: te ? 'లోడింగ్ లోపం' : 'Failed to load banners.',
    errorSave: te ? 'సేవ్ లోపం' : 'Failed to save banner.',
    errorPublish: te ? 'ప్రచురణ లోపం' : 'Failed to publish banner.',
    errorUnpublish: te ? 'రద్దు లోపం' : 'Failed to unpublish banner.',
    errorDelete: te ? 'తొలగణ లోపం' : 'Failed to delete banner.',
    confirmDelete: te ? 'తొలగించాలా?' : 'Are you sure you want to delete this banner?',
    draftWarning: te ? 'అసేవ్ చేయబడిన మార్పులు కోల్పోతారు' : 'Unsaved changes will be lost.',
  };

  const [banners, setBanners] = useState<BannerStudioBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<BannerFormState>(INITIAL_STATE);
  const [saving, setSaving] = useState(false);
  const [publishingId, setPublishingId] = useState<number | null>(null);
  const [unpublishingId, setUnpublishingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'studio' | 'preview' | 'settings' | 'media' | 'offers' | 'versions'>('studio');

  const loadBanners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ banners: BannerStudioBanner[] }>('/api/platform-owner/banners');
      setBanners(res.banners || []);
    } catch {
      setError(T.errorLoad);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  const resetForm = useCallback(() => {
    setForm(INITIAL_STATE);
    setEditingId(null);
    setActiveTab('studio');
  }, []);

  const selectBanner = useCallback((banner: BannerStudioBanner) => {
    setForm({
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle ?? null,
      imageUrl: banner.imageUrl,
      videoUrl: banner.videoUrl ?? null,
      ctaLabel: banner.ctaLabel,
      ctaHref: banner.ctaHref,
      startDate: banner.startDate ?? null,
      endDate: banner.endDate ?? null,
      active: banner.active,
      displayOrder: banner.displayOrder,
      layout: banner.layout,
      textAlignment: banner.textAlignment,
      fontSize: banner.fontSize,
      textColor: banner.textColor,
      backgroundColor: banner.backgroundColor,
      overlayOpacity: banner.overlayOpacity,
      buttonTextColor: banner.buttonTextColor,
      buttonBgColor: banner.buttonBgColor,
      focalX: banner.focalX,
      focalY: banner.focalY,
      cropMode: banner.cropMode,
      slideDuration: banner.slideDuration,
      transitionStyle: banner.transitionStyle,
      isDraft: banner.isDraft,
      publishedAt: banner.publishedAt ?? null,
      versionNumber: banner.versionNumber,
      selectedMediaId: null,
    });
    setEditingId(banner.id);
    setActiveTab('studio');
  }, []);

  const handleMediaSelect = useCallback((media: { id: number; storageUrl: string; originalName: string; fileType: 'image' | 'video' } | null) => {
    if (media) {
      setForm((prev) => ({
        ...prev,
        imageUrl: media.storageUrl,
        videoUrl: media.fileType === 'video' ? media.storageUrl : prev.videoUrl,
      }));
    }
  }, []);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await apiFetch('/api/platform-owner/banners', {
          method: 'PATCH',
          body: JSON.stringify({
            id: editingId,
            title: form.title,
            subtitle: form.subtitle,
            image_url: form.imageUrl,
            video_url: form.videoUrl,
            cta_label: form.ctaLabel,
            cta_href: form.ctaHref,
            start_date: form.startDate,
            end_date: form.endDate,
            active: form.active,
            display_order: form.displayOrder,
            layout: form.layout,
            text_alignment: form.textAlignment,
            font_size: form.fontSize,
            text_color: form.textColor,
            background_color: form.backgroundColor,
            overlay_opacity: form.overlayOpacity,
            button_text_color: form.buttonTextColor,
            button_bg_color: form.buttonBgColor,
            focal_x: form.focalX,
            focal_y: form.focalY,
            crop_mode: form.cropMode,
            slide_duration: form.slideDuration,
            transition_style: form.transitionStyle,
          }),
        });
        onNotify(T.bannerUpdated, 'success');
      } else {
        await apiFetch('/api/platform-owner/banners', {
          method: 'POST',
          body: JSON.stringify({
            title: form.title,
            subtitle: form.subtitle,
            image_url: form.imageUrl,
            video_url: form.videoUrl,
            cta_label: form.ctaLabel,
            cta_href: form.ctaHref,
            start_date: form.startDate,
            end_date: form.endDate,
            active: form.active,
            display_order: form.displayOrder,
            layout: form.layout,
            text_alignment: form.textAlignment,
            font_size: form.fontSize,
            text_color: form.textColor,
            background_color: form.backgroundColor,
            overlay_opacity: form.overlayOpacity,
            button_text_color: form.buttonTextColor,
            button_bg_color: form.buttonBgColor,
            focal_x: form.focalX,
            focal_y: form.focalY,
            crop_mode: form.cropMode,
            slide_duration: form.slideDuration,
            transition_style: form.transitionStyle,
          }),
        });
        onNotify(T.bannerCreated, 'success');
      }
      resetForm();
      await loadBanners();
    } catch (err: any) {
      setError(err.message || T.errorSave);
    } finally {
      setSaving(false);
    }
  }, [editingId, form, loadBanners, resetForm, onNotify, T.bannerUpdated, T.bannerCreated, T.errorSave]);

  const handlePublish = useCallback(async (id: number) => {
    setPublishingId(id);
    try {
      await apiFetch('/api/platform-owner/banners/publish', {
        method: 'POST',
        body: JSON.stringify({ id }),
      });
      onNotify(T.bannerPublished, 'success');
      setPublishingId(null);
      await loadBanners();
      setEditingId(null);
      setActiveTab('studio');
    } catch (err: any) {
      setError(err.message || T.errorPublish);
      setPublishingId(null);
    }
  }, [loadBanners, onNotify, T.bannerPublished, T.errorPublish]);

  const handleUnpublish = useCallback(async (id: number) => {
    setUnpublishingId(id);
    try {
      await apiFetch('/api/platform-owner/banners/unpublish', {
        method: 'POST',
        body: JSON.stringify({ id }),
      });
      onNotify(T.bannerUnpublished, 'success');
      setUnpublishingId(null);
      await loadBanners();
    } catch (err: any) {
      setError(err.message || T.errorUnpublish);
      setUnpublishingId(null);
    }
  }, [loadBanners, onNotify, T.bannerUnpublished, T.errorUnpublish]);

  const handleDelete = useCallback(async (id: number) => {
    if (!window.confirm(T.confirmDelete)) return;
    setDeletingId(id);
    try {
      await apiFetch(`/api/platform-owner/banners?id=${id}`, { method: 'DELETE' });
      onNotify(T.bannerDeleted, 'success');
      setDeletingId(null);
      await loadBanners();
      if (editingId === id) resetForm();
    } catch {
      setError(T.errorDelete);
      setDeletingId(null);
    }
  }, [editingId, loadBanners, resetForm, onNotify, T.bannerDeleted, T.errorDelete, T.confirmDelete]);

  const currentBanner = useMemo(() => {
    const found = banners.find((b) => b.id === editingId);
    return found || {
      ...form,
      id: form.id,
    } as BannerStudioBanner;
  }, [banners, editingId, form]);

  const draftBanners = banners.filter((b) => b.isDraft);
  const publishedBanners = banners.filter((b) => !b.isDraft);
  const activeBanners = banners.filter(
    (b) => !b.isDraft && b.active && (!b.startDate || new Date(b.startDate) <= new Date()) && (!b.endDate || new Date(b.endDate) >= new Date())
  );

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
            <span className="text-sm font-medium">{T.back}</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">{T.studio}</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto px-6 sm:px-8 py-8">
        {error && (
          <div className="mb-6 rounded-md border border-[#7a1f1f] bg-[#3a1414]/30 p-3 text-[11px] text-[#fca5a5]">
            {error}
          </div>
        )}

        {/* Banner List - Left */}
        <div className="lg:w-1/3 lg:pr-6 mb-8 lg:mb-0">
          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8 h-full">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-base font-bold text-white">{T.banners}</h2>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setActiveTab('studio');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#242433] bg-[#0A0A0F] text-xs text-[#E8E8ED] hover:bg-[#1A1A26] transition-colors"
              >
                <Plus className="w-3 h-3" />
                {T.newBanner}
              </button>
            </div>

            <div className="space-y-2">
              {[
                { label: T.banners, count: banners.length, key: 'all' },
                { label: T.draftBanners, count: draftBanners.length, key: 'draft' },
                { label: T.publishedBanners, count: publishedBanners.length, key: 'published' },
                { label: T.activeBanners, count: activeBanners.length, key: 'active' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-transparent text-xs font-medium hover:bg-[#1A1A26] hover:border-[#242433] transition-colors"
                >
                  <span className="text-[#B8B8C8]">{item.label}</span>
                  <span className="text-[#D4AF37] font-mono">{item.count}</span>
                </button>
              ))}
            </div>

            <div className="mt-6">
              {loading ? (
                <div className="px-4 py-8 text-center text-[#8E8EA2] text-xs">{T.errorLoad}</div>
              ) : banners.length === 0 ? (
                <div className="px-4 py-8 text-center text-[#8E8EA2]">
                  <Plus className="w-6 h-6 mx-auto mb-3 text-[#6B6B84]" />
                  <p className="text-xs">{T.noBanners}</p>
                  <p className="text-[10px] text-[#6B6B84]">{T.createFirst}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {banners.map((banner) => {
                    const isEditing = editingId === banner.id;
                    const now = new Date();
                    const visible =
                      !banner.isDraft &&
                      banner.active &&
                      (!banner.startDate || new Date(banner.startDate) <= now) &&
                      (!banner.endDate || new Date(banner.endDate) >= now);
                    return (
                      <div
                        key={banner.id}
                        className={`group cursor-pointer rounded-lg border p-3 transition-colors ${
                          isEditing
                            ? 'border-[#D4AF37] bg-[#1A1A26]/50'
                            : 'border-[#242433] hover:border-[#3A3A48] hover:bg-[#0A0A0F]/50'
                        }`}
                        onClick={() => selectBanner(banner)}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <h3 className="text-sm font-medium text-white truncate">{banner.title}</h3>
                          <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
                            banner.isDraft
                              ? 'bg-[#1A1A26] text-[#6B6B84] border border-[#2A2A38]'
                              : visible
                                ? 'bg-emerald-950/30 text-emerald-300 border border-emerald-500/30'
                                : 'bg-[#1A1A26] text-[#6B6B84] border border-[#2A2A38]'
                          }`}>
                            {banner.isDraft ? T.draft : visible ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#8E8EA2] truncate">{banner.ctaHref}</p>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-[9px] text-[#6B6B84]">v{banner.versionNumber}</span>
                          <div className="flex gap-1">
                            {banner.isDraft ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePublish(banner.id);
                                }}
                                disabled={publishingId === banner.id}
                                className="px-2 py-1 rounded border border-[#D4AF37]/40 bg-[#0A0A0F] text-[9px] text-[#D4AF37] hover:bg-[#D4AF37]/10 disabled:opacity-50"
                              >
                                {publishingId === banner.id ? T.publishing : T.publish}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUnpublish(banner.id);
                                }}
                                disabled={unpublishingId === banner.id}
                                className="px-2 py-1 rounded border border-[#6B6B84]/40 bg-[#0A0A0F] text-[9px] text-[#B8B8C8] hover:bg-[#6B6B84]/10 disabled:opacity-50"
                              >
                                {unpublishingId === banner.id ? T.unpublishing : T.unpublish}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(banner.id);
                              }}
                              disabled={deletingId === banner.id}
                              className="px-2 py-1 rounded border border-[#242433] bg-[#0A0A0F] text-[9px] text-[#6B6B84] hover:text-[#fca5a5] disabled:opacity-50"
                            >
                              {deletingId === banner.id ? <X className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Editor / Preview - Right */}
        <div className="lg:w-2/3 space-y-6">
          {/* Tab navigation */}
          <div className="flex gap-1 rounded-lg border border-[#242433] bg-[#060609]">
            {[
              { key: 'studio', label: T.studio },
              { key: 'preview', label: T.preview },
              { key: 'settings', label: T.settings },
              { key: 'media', label: T.media },
              { key: 'offers', label: T.offers },
              { key: 'versions', label: T.versions },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key as 'studio' | 'preview' | 'settings' | 'media' | 'offers' | 'versions')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  activeTab === tab.key
                    ? 'bg-[#D4AF37] text-[#08080A]'
                    : 'text-[#B8B8C8] hover:text-white hover:bg-[#1A1A26]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'studio' && (
            <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
              <h3 className="text-sm font-bold text-white mb-6">
                {editingId ? T.editBanner : T.newBanner}
              </h3>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">Banner Title</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Starter Preview Package — ₹50"
                    className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">Image URL</label>
                  <input
                    type="text"
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="https://example.com/banner.jpg"
                    className="w-full rounded border border-[#242433] bg-[#060609] px-3 py-2 text-sm text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-3 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#ECC86A] transition-colors"
                  >
                    {saving ? (editingId ? T.updating : T.creating) : editingId ? T.save : 'Create Banner'}
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={saving}
                    className="px-4 py-3 rounded-lg border border-[#242433] bg-[#0A0A0F] text-xs text-[#B8B8C8] disabled:opacity-50 hover:bg-[#1A1A26] transition-colors"
                  >
                    Cancel
                  </button>
                </div>
                {editingId && !form.isDraft && (
                  <div className="rounded-lg border border-[#D4AF37]/40 bg-[#14141D]/50 p-3">
                    <p className="text-xs text-[#D4AF37]">Banner is published. Use Publish/Unpublish in the banner list to change status.</p>
                  </div>
                )}
              </form>
            </div>
          )}

          {activeTab === 'preview' && <BannerPreview banner={currentBanner} lang={lang} />}

          {activeTab === 'settings' && (
            <BannerSettings banner={currentBanner} onUpdate={(patch) => setForm({ ...form, ...patch })} lang={lang} />
          )}

          {activeTab === 'media' && (
            <BannerMediaLibrary selectedMediaId={form.selectedMediaId} onSelectMedia={handleMediaSelect} lang={lang} />
          )}

          {activeTab === 'offers' && (
            <BannerOfferManager banner={currentBanner} onUpdate={(patch) => setForm({ ...form, ...patch })} lang={lang} />
          )}

          {activeTab === 'versions' && editingId ? (
            <BannerVersionHistory bannerId={editingId} lang={lang} />
          ) : activeTab === 'versions' && !editingId ? (
            <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
              <p className="text-xs text-[#8E8EA2]">Select a banner to view version history.</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
