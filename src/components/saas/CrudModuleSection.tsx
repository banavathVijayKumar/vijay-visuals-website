// ============================================================================
// Generic CRUD section for single-record SaaS modules (VCard, Loyalty Program,
// Restaurant profile). Handles: list, create/edit (validation + success toast +
// duplicate-submit guard + reload after save), responsive preview of real data,
// publish/unpublish with a shareable public URL, and delete.
// ============================================================================

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import {
  Plus, Pencil, Trash2, Eye, Globe, Link2, CheckCircle2, AlertCircle,
  Loader2, ExternalLink, Copy, Share2, X,
} from 'lucide-react';
import { PreviewModal, cx } from './previews';

export interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'number' | 'textarea' | 'color' | 'checkbox';
  required?: boolean;
  placeholder?: string;
  min?: number;
  max?: number;
}

export interface CrudConfig<T> {
  title: string;
  subtitle: string;
  emptyMessage: string;
  fetchList: () => Promise<T[]>;
  fetchDetail: (id: string) => Promise<T>;
  create: (payload: Record<string, unknown>) => Promise<{ id: string } | void>;
  update: (id: string, payload: Record<string, unknown>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setPublic: (id: string, isPublic: boolean) => Promise<void>;
  isPublic: (item: T) => boolean;
  publicUrl: (item: T) => string | null;
  toForm: (item: T) => Record<string, unknown>;
  fromForm: (form: Record<string, unknown>, existing?: T) => Record<string, unknown>;
  fields: FieldDef[];
  renderPreview: (detail: T) => React.ReactNode;
  missingMessage: (detail: T) => string | null;
  itemTitle: (item: T) => string;
  itemSubtitle?: (item: T) => string;
}

interface Notice { type: 'success' | 'error'; text: string }

export function CrudModuleSection({ config, enabled, onEnable, onChange }: {
  config: CrudConfig<any>;
  enabled: boolean;
  onEnable: () => Promise<void>;
  onChange?: () => void;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ mode: 'create' | 'edit'; item?: any; form: Record<string, unknown> } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ detail: any; loading: boolean; missing: string | null } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 5000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await config.fetchList();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load.');
    } finally {
      setLoading(false);
    }
  }, [config.fetchList]);

  useEffect(() => {
    if (enabled) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => () => { if (noticeTimer.current) window.clearTimeout(noticeTimer.current); }, []);

  const startCreate = () => {
    setEditing({ mode: 'create', form: config.toForm(undefined as any) });
    setFormError(null);
  };
  const startEdit = (item: any) => {
    setEditing({ mode: 'edit', item, form: config.toForm(item) });
    setFormError(null);
  };

  const validate = (form: Record<string, unknown>): string | null => {
    for (const f of config.fields) {
      if (!f.required) continue;
      const val = form[f.name];
      if (val === undefined || val === null) return `${f.label} is required.`;
      if (typeof val === 'string' && val.trim() === '') return `${f.label} is required.`;
      if (f.type === 'number' && val !== '' && Number(val) < (f.min ?? 0)) return `${f.label} must be at least ${f.min ?? 0}.`;
    }
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const err = validate(editing.form);
    if (err) { setFormError(err); return; }
    if (saving) return; // duplicate-submit guard
    setSaving(true);
    setFormError(null);
    try {
      const payload = config.fromForm(editing.form, editing.item);
      if (editing.mode === 'create') {
        await config.create(payload);
        showNotice('success', `${config.title} saved successfully. Publish to activate your public link.`);
      } else {
        if (editing.item) await config.update(editing.item.id, payload);
        showNotice('success', `${config.title} updated successfully.`);
      }
      setEditing(null);
      await load();
      onChange?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublic = async (item: any) => {
    const next = !config.isPublic(item);
    try {
      await config.setPublic(item.id, next);
      showNotice('success', next ? 'Published — a public link is now available.' : 'Unpublished — the public link is now disabled.');
      await load();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update visibility.');
    }
  };

  const handleDelete = async (item: any) => {
    if (deletingId) return;
    if (!window.confirm('Delete this item? This cannot be undone.')) return;
    setDeletingId(item.id);
    try {
      await config.remove(item.id);
      showNotice('success', 'Deleted successfully.');
      await load();
      onChange?.();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeletingId(null);
    }
  };

  const openPreview = async (item: any) => {
    setPreview({ detail: null, loading: true, missing: null });
    try {
      const detail = await config.fetchDetail(item.id);
      const missing = config.missingMessage(detail);
      setPreview({ detail, loading: false, missing });
    } catch (err) {
      setPreview({ detail: null, loading: false, missing: err instanceof Error ? err.message : 'Could not load preview.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-serif font-bold text-white">{config.title}</h2>
          <p className="text-sm text-[#B8B8C8] mt-1">{config.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          disabled={!enabled}
          className="flex items-center gap-2 rounded-md bg-[#DFBA5A] px-4 py-2 text-sm font-semibold text-[#060609] hover:bg-[#ECC86A] disabled:opacity-50"
        >
          <Plus className="w-4 h-4" /> {config.title}
        </button>
      </div>

      {!enabled ? (
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#1D1A10]/60 p-6 text-center">
          <p className="text-sm text-[#ECC86A]">This module is not enabled for your account yet.</p>
          <button type="button" onClick={onEnable} className="mt-3 rounded-md bg-[#DFBA5A] px-4 py-2 text-sm font-semibold text-[#060609] hover:bg-[#ECC86A]">
            Enable module
          </button>
        </div>
      ) : (
        <>
          {notice ? (
            <div role="status" className={cx('flex items-start gap-2 rounded-lg border p-3 text-sm',
              notice.type === 'success' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900')}>
              {notice.type === 'success' ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
              <span className="flex-1">{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="rounded p-0.5 hover:bg-black/5" aria-label="Dismiss"><X className="w-3.5 h-3.5" /></button>
            </div>
          ) : null}

          {loadError ? <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{loadError}</div> : null}

          {loading ? (
            <div className="flex items-center gap-2 text-sm text-[#B8B8C8]"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-8 text-center text-sm text-[#B8B8C8]">{config.emptyMessage}</div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => {
                const pub = config.isPublic(item);
                const url = config.publicUrl(item);
                return (
                  <li key={item.id} className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-white">{config.itemTitle(item)}</p>
                        {config.itemSubtitle ? <p className="text-xs text-[#8E8EA2] mt-0.5">{config.itemSubtitle(item)}</p> : null}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={cx('rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                            pub ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-neutral-300 bg-neutral-100 text-neutral-600')}>
                            {pub ? 'Published' : 'Draft'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => openPreview(item)} className="flex items-center gap-1 rounded border border-[#2A2A38] bg-[#12121A] px-2 py-1 text-xs text-[#D5D5E2] hover:border-[#DFBA5A]">
                          <Eye className="w-3 h-3" /> Preview
                        </button>
                        <button type="button" onClick={() => startEdit(item)} className="flex items-center gap-1 rounded border border-[#2A2A38] bg-[#12121A] px-2 py-1 text-xs text-[#D5D5E2] hover:border-[#DFBA5A]">
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                        <button type="button" onClick={() => handleTogglePublic(item)} className={cx('flex items-center gap-1 rounded border px-2 py-1 text-xs',
                          pub ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100' : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100')}>
                          <Globe className="w-3 h-3" /> {pub ? 'Unpublish' : 'Publish'}
                        </button>
                        <button type="button" onClick={() => handleDelete(item)} disabled={deletingId === item.id} className="flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-1 text-xs text-red-800 hover:bg-red-100 disabled:opacity-50">
                          {deletingId === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />} Delete
                        </button>
                      </div>
                    </div>
                    {url ? (
                      <div className="mt-3 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#1e1e2c] bg-[#060609] p-2">
                          <Link2 className="w-3.5 h-3.5 text-[#8E8EA2]" />
                          <span className="flex-1 truncate font-mono text-[11px] text-[#B8B8C8]">{url}</span>
                          {pub ? (
                            <>
                              <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A] hover:bg-[#2A2418]">
                                <ExternalLink className="w-3 h-3" /> Open
                              </a>
                              <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); showNotice('success', 'Public link copied.'); } catch { showNotice('error', 'Copy failed.'); } }} className="flex items-center gap-1 rounded bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A] hover:bg-[#2A2418]">
                                <Copy className="w-3 h-3" /> Copy
                              </button>
                              <button type="button" onClick={async () => {
                                const shareText = `${config.itemTitle(item)} — ${url}`;
                                try {
                                  if (navigator.share) await navigator.share({ title: config.itemTitle(item), text: shareText, url });
                                  else { await navigator.clipboard.writeText(shareText); showNotice('success', 'Share text copied.'); }
                                } catch { /* user cancelled */ }
                              }} className="flex items-center gap-1 rounded bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A] hover:bg-[#2A2418]">
                                <Share2 className="w-3 h-3" /> Share
                              </button>
                            </>
                          ) : (
                            <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">Draft — link disabled</span>
                          )}
                        </div>
                        {!pub ? (
                          <p className="text-[11px] text-amber-700">This link is not publicly accessible until you click Publish.</p>
                        ) : null}
                        {pub && item.qrCodeUrl ? (
                          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#1e1e2c] bg-[#060609] p-2">
                            <img src={item.qrCodeUrl} alt="QR code for this public link" width={64} height={64} loading="lazy" decoding="async" className="h-16 w-16 rounded border border-white/10 bg-white" />
                            <div className="text-[11px] text-[#B8B8C8]">
                              <p className="font-semibold text-[#ECC86A]">QR code</p>
                              <a href={item.qrCodeUrl} target="_blank" rel="noreferrer" className="underline">Open QR image</a>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          {editing ? (
            <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">{editing.mode === 'create' ? `New ${config.title}` : `Edit ${config.title}`}</h3>
                <button type="button" onClick={() => setEditing(null)} className="rounded p-1 text-[#8E8EA2] hover:text-white" aria-label="Close form"><X className="w-4 h-4" /></button>
              </div>
              {formError ? <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{formError}</div> : null}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {config.fields.map((f) => (
                  <div key={f.name} className={f.type === 'textarea' || f.type === 'color' ? 'sm:col-span-2' : ''}>
                    <label className="mb-1 block text-xs font-medium text-[#B8B8C8]">
                      {f.label} {f.required ? <span className="text-red-400">*</span> : null}
                    </label>
                    {f.type === 'textarea' ? (
                      <textarea
                        value={String(editing.form[f.name] ?? '')}
                        onChange={(e) => setEditing({ ...editing, form: { ...editing.form, [f.name]: e.target.value } })}
                        required={f.required}
                        rows={3}
                        className="w-full rounded-md border border-[#2A2A38] bg-[#060609] px-3 py-2 text-sm text-white focus:border-[#DFBA5A] focus:outline-none"
                      />
                    ) : f.type === 'checkbox' ? (
                      <label className="flex items-center gap-2 text-sm text-[#D5D5E2]">
                        <input
                          type="checkbox"
                          checked={Boolean(editing.form[f.name])}
                          onChange={(e) => setEditing({ ...editing, form: { ...editing.form, [f.name]: e.target.checked } })}
                          className="h-4 w-4 rounded border-[#2A2A38]"
                        />
                        {f.label}
                      </label>
                    ) : f.type === 'color' ? (
                      <input
                        type="color"
                        value={String(editing.form[f.name] ?? '#0D0D13')}
                        onChange={(e) => setEditing({ ...editing, form: { ...editing.form, [f.name]: e.target.value } })}
                        className="h-10 w-16 cursor-pointer rounded border border-[#2A2A38] bg-[#060609]"
                      />
                    ) : (
                      <input
                        type={f.type ?? 'text'}
                        value={String(editing.form[f.name] ?? '')}
                        onChange={(e) => setEditing({ ...editing, form: { ...editing.form, [f.name]: e.target.value } })}
                        required={f.required}
                        min={f.min}
                        max={f.max}
                        placeholder={f.placeholder}
                        className="w-full rounded-md border border-[#2A2A38] bg-[#060609] px-3 py-2 text-sm text-white focus:border-[#DFBA5A] focus:outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-md bg-[#DFBA5A] px-4 py-2 text-sm font-semibold text-[#060609] hover:bg-[#ECC86A] disabled:opacity-50">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null} {saving ? 'Saving…' : 'Save changes'}
                </button>
                <button type="button" onClick={() => setEditing(null)} disabled={saving} className="rounded-md border border-[#2A2A38] bg-[#12121A] px-4 py-2 text-sm text-[#D5D5E2] hover:text-white disabled:opacity-50">
                  Cancel
                </button>
              </div>
            </form>
          ) : null}
        </>
      )}

      <PreviewModal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Preview"
        subtitle="This is how your public page will look (desktop & mobile)."
        loading={preview?.loading}
        missingMessage={preview?.missing ?? null}
      >
        {preview?.detail ? config.renderPreview(preview.detail) : null}
      </PreviewModal>
    </div>
  );
}
