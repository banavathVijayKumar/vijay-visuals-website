import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Clock, History, Play, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { BannerVersion } from '../types/platform';

interface BannerVersionHistoryProps {
  bannerId: number;
  lang?: 'en' | 'te';
}

interface VersionItem {
  id: number;
  bannerId: number;
  versionNumber: number;
  title: string;
  subtitle?: string | null;
  imageUrl: string;
  videoUrl?: string | null;
  ctaLabel: string;
  ctaHref: string;
  startDate?: string | null;
  endDate?: string | null;
  active: boolean;
  displayOrder: number;
  layout: string;
  textAlignment: string;
  fontSize: string;
  textColor: string;
  backgroundColor: string;
  overlayOpacity: number;
  buttonTextColor: string;
  buttonBgColor: string;
  focalX: number;
  focalY: number;
  cropMode: string;
  slideDuration: number;
  transitionStyle: string;
  createdBy?: string;
  createdAt?: string;
  publishedAt?: string | null;
  status: string;
}

export function BannerVersionHistory({ bannerId, lang = 'en' }: BannerVersionHistoryProps) {
  const te = lang === 'te';
  const [versions, setVersions] = useState<VersionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [restored, setRestored] = useState<number | null>(null);

  const T = {
    history: te ? 'చరిత్ర' : 'Version History',
    version: te ? 'వెర్షన్' : 'Version',
    published: te ? 'ప్రచురించబడింది' : 'Published',
    restored: te ? 'పునరుద్ధరించబడింది' : 'Restored',
    restore: te ? 'పునరుద్ధరించు' : 'Restore',
    draft: te ? 'కంపొందూ' : 'Draft',
    noVersions: te ? 'వెర్షన్లే లేవు' : 'No version history yet.',
    loading: te ? 'లోడింగ్ అవుతోంది' : 'Loading versions...',
    error: te ? 'పुनère లోపం' : 'Restore error',
    rules: te ? 'నియమాలు' : 'Restore Rules',
    draftCopy: te ? 'కమ preso' : 'Restoring creates a draft copy — publish it to go live.',
    versionSnapshot: te ? 'వెర్షన్ స్నాప్‌షాట్' : 'Each publish creates a recoverable snapshot.',
  };

  // Fix mixed translations
  const TF = {
    history: te ? 'వెర్షన్ చరిత్ర' : 'Version History',
    version: te ? 'వెర్షన్' : 'Version',
    published: te ? 'ప్రచురించబడింది' : 'Published',
    restored: te ? 'పునరుద్ధరించబడింది' : 'Restored',
    restore: te ? 'పునరుద్ధరించు' : 'Restore',
    draft: te ? 'డ్రాఫ్ట్' : 'Draft',
    noVersions: te ? 'వెర్షన్ చరిత్ర లేదు' : 'No version history yet.',
    loading: te ? 'లోడింగ్ అవుతోంది' : 'Loading versions...',
    error: te ? 'పునరుద్ధరణ లోపం' : 'Restore error',
    rules: te ? 'పुनère rules' : 'Restore Rules',
    draftCopy: te ? 'పునరుద్ధరించడం డ్రాఫ్ట్ oncle' : 'Restoring creates a draft copy — publish it to go live.',
    versionSnapshot: te ? 'ప్రచురణల్ మئی' : 'Each publish creates a recoverable snapshot.',
  };

  const T2 = TF;

  const loadVersions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ versions: BannerVersion[] }>(`/api/platform-owner/banner-versions?banner_id=${bannerId}`);
      setVersions((res.versions || []).map((v: BannerVersion) => ({
        id: v.id,
        bannerId: v.bannerId,
        versionNumber: v.versionNumber,
        title: v.title,
        subtitle: v.subtitle ?? undefined,
        imageUrl: v.imageUrl,
        videoUrl: v.videoUrl ?? undefined,
        ctaLabel: v.ctaLabel,
        ctaHref: v.ctaHref,
        startDate: v.startDate ?? undefined,
        endDate: v.endDate ?? undefined,
        active: v.active,
        displayOrder: v.displayOrder,
        layout: v.layout,
        textAlignment: v.textAlignment,
        fontSize: v.fontSize,
        textColor: v.textColor,
        backgroundColor: v.backgroundColor,
        overlayOpacity: v.overlayOpacity,
        buttonTextColor: v.buttonTextColor,
        buttonBgColor: v.buttonBgColor,
        focalX: v.focalX,
        focalY: v.focalY,
        cropMode: v.cropMode,
        slideDuration: v.slideDuration,
        transitionStyle: v.transitionStyle,
        createdBy: v.createdBy,
        createdAt: v.createdAt,
        publishedAt: v.publishedAt,
        status: v.status,
      })));
    } catch {
      setError('Failed to load version history.');
    } finally {
      setLoading(false);
    }
  }, [bannerId]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const handleRestore = useCallback(async (versionId: number) => {
    setRestoringId(versionId);
    try {
      const res = await apiFetch<{ ok: boolean }>('/api/platform-owner/banner-versions/restore', {
        method: 'POST',
        body: JSON.stringify({ version_id: versionId }),
      });
      if (res.ok) {
        setRestored(versionId);
        setRestoringId(null);
        // Force reload versions after a short delay
        setTimeout(() => loadVersions(), 500);
      }
    } catch {
      setError(T2.error);
      setRestoringId(null);
    }
  }, [loadVersions, T2.error]);

  return (
    <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-sm font-bold text-white">{T2.history}</h3>
        <button
          type="button"
          onClick={() => {
            setRestored(null);
            loadVersions();
          }}
          disabled={loading}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#242433] bg-[#0A0A0F] text-xs text-[#B8B8C8] disabled:opacity-50 hover:border-[#D4AF37]/60 transition-colors"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="px-4 py-8 text-center text-[#8E8EA2] text-xs">{T2.loading}</div>
      ) : versions.length === 0 ? (
        <div className="px-4 py-8 text-center text-[#8E8EA2] text-xs">
          <History className="w-8 h-8 mx-auto mb-2 text-[#6B6B84]" />
          <p>{T2.noVersions}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#242433] bg-[#060609]">
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Version</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Title</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2]">Published At</th>
                <th className="px-4 py-3 text-xs font-semibold text-[#8E8EA2] text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.id} className="border-b border-[#1A1A26] hover:bg-[#0A0A0F]/50 transition-colors">
                  <td className="px-4 py-3 text-sm font-mono text-[#B8B8C8]">#{v.versionNumber}</td>
                  <td className="px-4 py-3 text-sm text-white">{v.title}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      v.status === 'published'
                        ? 'bg-emerald-950/30 text-emerald-300 border border-emerald-500/30'
                        : 'bg-[#1A1A26] text-[#6B6B84] border border-[#2A2A38]'
                    }`}>
                      {v.status === 'published' ? T2.published : T2.draft}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-[#B8B8C8] font-mono">
                    {v.publishedAt ? new Date(v.publishedAt).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {restored === v.id ? (
                      <div className="flex items-center justify-center gap-1 text-emerald-400">
                        <Play className="w-3 h-3" />
                        <span className="text-[10px]">{T2.restored}</span>
                      </div>
                    ) : restoringId === v.id ? (
                      <div className="flex items-center justify-center gap-1">
                        <X className="w-3 h-3 animate-spin" />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRestore(v.id)}
                        className="px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#0A0A0F] text-[10px] text-[#D4AF37] hover:bg-[#D4AF37]/10 hover:text-white transition-colors"
                      >
                        {T2.restore}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 rounded-lg border border-[#242433] bg-[#060609]/50 p-4">
        <h4 className="text-xs font-bold text-[#8E8EA2] uppercase tracking-wider mb-3">{T2.rules}</h4>
        <ul className="space-y-2 text-xs text-[#B8B8C8]">
          <li className="flex items-start gap-2">
            <Clock className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
            <span>{T2.draftCopy}</span>
          </li>
          <li className="flex items-start gap-2">
            <History className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
            <span>{T2.versionSnapshot}</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
