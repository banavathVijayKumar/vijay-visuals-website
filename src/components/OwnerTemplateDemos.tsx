// ============================================================================
// src/components/OwnerTemplateDemos.tsx — Template Demo Management for Owner
// Lists all 36 templates with demo activation status and activate/deactivate controls.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Monitor,
  XCircle,
  AlertCircle,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { TEMPLATES_DATA, type BusinessTemplate } from '../lib/templatesData';

interface TemplateDemoStatus {
  templateId: string;
  demoActive: boolean;
  demoSlug: string | null;
  demoUrl: string | null;
  updatedAt: string | null;
}

interface OwnerTemplateDemosProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const OwnerTemplateDemos: React.FC<OwnerTemplateDemosProps> = ({ onNotify }) => {
  const [demos, setDemos] = useState<Map<string, TemplateDemoStatus>>(new Map());
  const [loading, setLoading] = useState(true);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch all template demo configs
      const response = await apiFetch<{ ok: boolean; demos: TemplateDemoStatus[] }>(
        '/api/platform-owner/template-demos'
      );
      if (response.ok && response.demos) {
        const map = new Map<string, TemplateDemoStatus>();
        for (const demo of response.demos) {
          map.set(demo.templateId, demo);
        }
        setDemos(map);
      } else {
        setError('Failed to load template demos.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load template demos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleDemo = useCallback(
    async (templateId: string, currentStatus: TemplateDemoStatus | undefined) => {
      const newActive = !currentStatus?.demoActive;
      setBusyIds((prev) => new Set(prev).add(templateId));
      try {
        const response = await apiFetch<{ ok: boolean; demoActive: boolean; demoUrl: string | null }>(
          `/api/platform-owner/template-demo/${templateId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ demoActive: newActive }),
          }
        );
        if (response.ok) {
          // Get canonical slug from TEMPLATES_DATA (source of truth)
          const template = TEMPLATES_DATA.find((t) => t.id === templateId);
          const canonicalSlug = template?.demo_slug || null;
          setDemos((prev) => {
            const next = new Map(prev);
            next.set(templateId, {
              templateId,
              demoActive: newActive,
              demoSlug: canonicalSlug,
              demoUrl: newActive ? response.demoUrl : null,
              updatedAt: new Date().toISOString(),
            });
            return next;
          });
          onNotify(
            newActive ? 'Live demo activated.' : 'Live demo deactivated.',
            newActive ? 'success' : 'info'
          );
        } else {
          throw new Error('Failed to update demo status.');
        }
      } catch (err: any) {
        onNotify(err?.message || 'Failed to update demo status.', 'error');
      } finally {
        setBusyIds((prev) => {
          const next = new Set(prev);
          next.delete(templateId);
          return next;
        });
      }
    },
    [onNotify]
  );

  const openDemo = useCallback((demoUrl: string | null) => {
    if (demoUrl) {
      window.open(demoUrl, '_blank', 'noopener,noreferrer');
    }
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#242433] bg-[#0D0D14]/95 p-6 text-center text-[#9E9EB2]">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#D4AF37]" />
        <p className="mt-3">Loading template demos…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6 text-center text-rose-200">
        <AlertCircle className="mx-auto h-6 w-6" />
        <p className="mt-3">{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-gold-gradient px-4 py-2 text-sm font-semibold text-[#08080A]"
        >
          <Loader2 className="h-4 w-4" />
          Retry
        </button>
      </div>
    );
  }

  // Build rows: all templates from TEMPLATES_DATA with their demo status
  const rows = TEMPLATES_DATA.map((template) => {
    const canonicalSlug = template.demo_slug;
    const status = demos.get(template.id);
    const isActive = status?.demoActive ?? false;
    const demoSlug = status?.demoSlug || canonicalSlug || null;
    const demoUrl = status?.demoUrl || (isActive && demoSlug ? `/demo/${demoSlug}` : null);
    const isBusy = busyIds.has(template.id);
    const hasConfig = !!status;

    return {
      template,
      canonicalSlug,
      isActive,
      demoSlug,
      demoUrl,
      isBusy,
      hasConfig,
    };
  });

  const activeCount = rows.filter((r) => r.isActive).length;
  const configuredCount = rows.filter((r) => r.hasConfig).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="font-luxury text-xl text-[#F5E2AC]">Template Demos</h3>
          <p className="mt-1 text-sm text-[#9E9EB2]">
            Manage live demo visibility for all {TEMPLATES_DATA.length} marketplace templates. Demos are client-side
            rendered from template data — no published website required.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatCard label="Total Templates" value={rows.length} icon={Monitor} accent />
          <StatCard label="Active Demos" value={activeCount} icon={CheckCircle2} />
          <StatCard label="Configured" value={configuredCount} icon={Eye} />
        </div>
      </div>

      <div className="rounded-2xl border border-[#242433] bg-[#0D0D14]/95 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="bg-[#0A0A11] text-[#77778A]">
              <tr className="border-b border-[#242433]">
                <th className="px-4 py-3 font-semibold">Template</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Canonical Demo Slug</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Demo URL</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D1D28] text-[#D7D7E2]">
              {rows.map(({ template, canonicalSlug, isActive, demoSlug, demoUrl, isBusy, hasConfig }) => (
                <tr key={template.id} className="hover:bg-[#14141F] transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{template.name}</div>
                    <div className="text-xs text-[#8E8EA2]">{template.id}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-full border border-[#242433] bg-[#101019] px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] text-[#A5A5B8]">
                      {template.category}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-xs">
                    {canonicalSlug ? (
                      <code className="bg-[#101019] px-1.5 py-0.5 rounded text-[#D4AF37]">{canonicalSlug}</code>
                    ) : (
                      <span className="text-rose-400">Not mapped</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isActive
                          ? 'bg-emerald-400/15 border-emerald-400/30 text-emerald-300'
                          : 'bg-rose-400/15 border-rose-400/30 text-rose-300'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          Active
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3 w-3" />
                          Inactive
                        </>
                      )}
                    </span>
                    {!hasConfig && (
                      <span className="ml-2 inline-flex rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        No config
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-xs text-[#A5A5B8]">
                    {demoUrl ? <span className="text-[#D4AF37]">{demoUrl}</span> : <span>—</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      {demoUrl && !isBusy && (
                        <button
                          type="button"
                          onClick={() => openDemo(demoUrl)}
                          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#F5E2AC] hover:bg-[#171722] transition-colors"
                          title="Open live demo"
                        >
                          <ExternalLink className="h-3 w-3" />
                          View
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleDemo(template.id, demos.get(template.id))}
                        disabled={isBusy}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isActive
                            ? 'bg-rose-400/15 border border-rose-400/30 text-rose-300 hover:bg-rose-400/25'
                            : 'bg-emerald-400/15 border border-emerald-400/30 text-emerald-300 hover:bg-emerald-400/25'
                        } ${isBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : isActive ? (
                          <>
                            <XCircle className="h-3 w-3" />
                            Deactivate
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Activate
                          </>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-[#242433] bg-[#0D0D14]/95 p-4 text-xs text-[#8E8EA2]">
        <p>
          <strong className="text-[#A5A5B8]">Note:</strong> Demo slugs are canonical and sourced from the platform template
          registry ({'src/lib/templatesData.ts'}). The Owner cannot override slugs — this prevents broken links and
          ensures consistent customer-facing demo URLs (e.g., <code className="bg-[#101019] px-1.5 py-0.5 rounded">/demo/krishna-grocery</code>).
          Activating a demo makes it publicly accessible at the demo URL. No customer pricing is affected.
        </p>
      </div>
    </div>
  );
};

function StatCard({
  label,
  value,
  icon: Icon,
  accent = false,
}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  accent?: boolean;
}) {
  return (
    <div
      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border p-3 ${
        accent
          ? 'border-[#D4AF37]/40 bg-gradient-to-br from-[#D4AF37]/12 to-[#0D0D14]'
          : 'border-[#242433] bg-[#101019]'
      }`}
    >
      <Icon className={`h-4 w-4 ${accent ? 'text-[#ECC86A]' : 'text-[#9E9EB2]'}`} />
      <div>
        <p className="text-[10px] uppercase tracking-[0.12em] text-[#77778A]">{label}</p>
        <p className="font-mono-tabular text-lg font-semibold text-white">{value}</p>
      </div>
    </div>
  );
}