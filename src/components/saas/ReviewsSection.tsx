// ============================================================================
// AI Reviews module: GMB connection management + Google review replies/publish.
// Preview shows the public reviews page data (saved records only). Publish makes
// a review/connection visible on the public page. No fake data.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { Plus, Pencil, Trash2, Eye, Globe, Link2, CheckCircle2, AlertCircle, Loader2, ExternalLink, Copy, Share2, X } from 'lucide-react';
import { PreviewModal, cx, type ReviewData, type GmbConnectionData } from './previews';

interface Connection { id: string; businessName: string; isConnected: boolean; aiReplyEnabled: boolean; ownerApprovalRequired: boolean }
interface Review { id: string; gmbConnectionId?: string; reviewerName?: string; rating?: number; reviewText?: string; ownerReply?: string; isPublished?: boolean; reviewUrl?: string }

export function ReviewsModuleSection({ enabled, onEnable }: { enabled: boolean; onEnable: () => Promise<void> }) {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id?: string; businessName: string; googlePlaceId: string; googleBusinessAccountId: string; aiReplyEnabled: boolean; ownerApprovalRequired: boolean; isConnected: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [previewConn, setPreviewConn] = useState<Connection | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewReviews, setPreviewReviews] = useState<Review[]>([]);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [c, r] = await Promise.all([
        apiFetch<{ connections: Connection[] }>('/api/saas/reviews/gmb-connections'),
        apiFetch<{ reviews: Review[] }>('/api/saas/reviews/google-reviews'),
      ]);
      setConnections(c.connections ?? []);
      setReviews(r.reviews ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reviews.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (enabled) load(); }, [enabled, load]);

  const flash = (msg: string) => { setNotice(msg); window.setTimeout(() => setNotice(null), 4000); };

  const reviewsFor = (connId: string) => reviews.filter((r) => r.gmbConnectionId === connId);
  const publishedFor = (connId: string) => reviewsFor(connId).filter((r) => r.isPublished);

  const saveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.businessName.trim()) { setError('Business name is required.'); return; }
    if (busy) return;
    setBusy(true);
    try {
      const body = {
        businessName: editing.businessName.trim(),
        googlePlaceId: editing.googlePlaceId.trim(),
        googleBusinessAccountId: editing.googleBusinessAccountId.trim(),
        aiReplyEnabled: editing.aiReplyEnabled,
        ownerApprovalRequired: editing.ownerApprovalRequired,
        isConnected: editing.isConnected,
      };
      if (editing.id) await apiFetch(`/api/saas/reviews/gmb-connections/${editing.id}`, { method: 'PATCH', body });
      else await apiFetch('/api/saas/reviews/gmb-connections', { method: 'POST', body });
      setEditing(null); flash('Connection saved.'); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Save failed.'); }
    finally { setBusy(false); }
  };

  const toggleConnected = async (conn: Connection) => {
    if (busy) return;
    const next = !conn.isConnected;
    setBusy(true);
    try {
      await apiFetch(`/api/saas/reviews/gmb-connections/${conn.id}`, { method: 'PATCH', body: { isConnected: next } });
      flash(next ? 'Published — the public reviews page is live.' : 'Unpublished — the public reviews page is disabled.');
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Update failed.'); }
    finally { setBusy(false); }
  };

  const togglePublished = async (review: Review) => {
    if (busy) return;
    const next = !review.isPublished;
    setBusy(true);
    try {
      await apiFetch(`/api/saas/reviews/google-reviews/${review.id}`, { method: 'PATCH', body: { isPublished: next } });
      flash(next ? 'Review published.' : 'Review unpublished.');
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Update failed.'); }
    finally { setBusy(false); }
  };

  const saveReply = async (review: Review) => {
    if (busy) return;
    setBusy(true);
    try {
      await apiFetch(`/api/saas/reviews/google-reviews/${review.id}`, { method: 'PATCH', body: { ownerReply: replyDrafts[review.id] ?? '' } });
      flash('Reply saved.'); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Save failed.'); }
    finally { setBusy(false); }
  };

  const openPreview = async (conn: Connection) => {
    setPreviewConn(conn); setPreviewLoading(true); setPreviewReviews([]);
    try {
      const r = await apiFetch<{ reviews: Review[] }>(`/api/saas/reviews/google-reviews`);
      setPreviewReviews(r.reviews.filter((x) => x.gmbConnectionId === conn.id));
    } catch { /* preview shows available data */ }
    finally { setPreviewLoading(false); }
  };

  const publicUrl = (conn: Connection) => `${window.location.origin}/reviews/${conn.id}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-serif font-bold text-white">AI Reviews</h2>
          <p className="text-sm text-[#B8B8C8] mt-1">Connect Google Business, manage replies and publish reviews to your public page.</p>
        </div>
        <button type="button" onClick={() => setEditing({ businessName: '', googlePlaceId: '', googleBusinessAccountId: '', aiReplyEnabled: true, ownerApprovalRequired: true, isConnected: false })} disabled={!enabled}
          className="flex items-center gap-2 rounded-md bg-[#DFBA5A] px-4 py-2 text-sm font-semibold text-[#060609] hover:bg-[#ECC86A] disabled:opacity-50">
          <Plus className="w-4 h-4" /> {connections.length ? 'Add connection' : 'Connect Google Business'}
        </button>
      </div>

      {!enabled ? (
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#1D1A10]/60 p-6 text-center">
          <p className="text-sm text-[#ECC86A]">This module is not enabled for your account yet.</p>
          <button type="button" onClick={onEnable} className="mt-3 rounded-md bg-[#DFBA5A] px-4 py-2 text-sm font-semibold text-[#060609] hover:bg-[#ECC86A]">Enable module</button>
        </div>
      ) : (
        <>
          {notice ? <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900"><CheckCircle2 className="w-4 h-4" />{notice}</div> : null}
          {error ? <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900"><AlertCircle className="w-4 h-4 mt-0.5" />{error}</div> : null}

          {editing ? (
            <form onSubmit={saveConnection} className="space-y-3 rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">{editing.id ? 'Edit connection' : 'Connect Google Business'}</h3>
                <button type="button" onClick={() => setEditing(null)} className="rounded p-1 text-[#8E8EA2] hover:text-white" aria-label="Close"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs text-[#B8B8C8]">Business name<input value={editing.businessName} onChange={(e) => setEditing({ ...editing, businessName: e.target.value })} required className="mt-1 w-full rounded-md border border-[#2A2A38] bg-[#060609] px-3 py-2 text-sm text-white" /></label>
                <label className="block text-xs text-[#B8B8C8]">Google Place ID<input value={editing.googlePlaceId} onChange={(e) => setEditing({ ...editing, googlePlaceId: e.target.value })} className="mt-1 w-full rounded-md border border-[#2A2A38] bg-[#060609] px-3 py-2 text-sm text-white" /></label>
                <label className="block text-xs text-[#B8B8C8]">Google Business Account ID<input value={editing.googleBusinessAccountId} onChange={(e) => setEditing({ ...editing, googleBusinessAccountId: e.target.value })} className="mt-1 w-full rounded-md border border-[#2A2A38] bg-[#060609] px-3 py-2 text-sm text-white" /></label>
                <div className="flex flex-col gap-2 text-sm text-[#D5D5E2]">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={editing.aiReplyEnabled} onChange={(e) => setEditing({ ...editing, aiReplyEnabled: e.target.checked })} className="h-4 w-4" /> AI reply enabled</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={editing.ownerApprovalRequired} onChange={(e) => setEditing({ ...editing, ownerApprovalRequired: e.target.checked })} className="h-4 w-4" /> Owner approval required</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={editing.isConnected} onChange={(e) => setEditing({ ...editing, isConnected: e.target.checked })} className="h-4 w-4" /> Connected / published</label>
                </div>
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="flex items-center gap-2 rounded-md bg-[#DFBA5A] px-4 py-2 text-sm font-semibold text-[#060609] disabled:opacity-50">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Save connection</button>
                <button type="button" onClick={() => setEditing(null)} disabled={busy} className="rounded-md border border-[#2A2A38] bg-[#12121A] px-4 py-2 text-sm text-[#D5D5E2]">Cancel</button>
              </div>
            </form>
          ) : null}

          {loading ? <div className="flex items-center gap-2 text-sm text-[#B8B8C8]"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div> :
            connections.length === 0 ? <div className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-8 text-center text-sm text-[#B8B8C8]">No Google Business connections yet. Connect one to start managing reviews.</div> :
            <ul className="space-y-3">
              {connections.map((conn) => {
                const total = reviewsFor(conn.id).length;
                const pub = conn.isConnected;
                return (
                  <li key={conn.id} className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-white">{conn.businessName}</p>
                        <p className="text-xs text-[#8E8EA2] mt-0.5">{total} review{total === 1 ? '' : 's'} · AI replies {conn.aiReplyEnabled ? 'on' : 'off'}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={cx('rounded-full border px-2 py-0.5 text-[11px] font-semibold', pub ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-neutral-300 bg-neutral-100 text-neutral-600')}>{pub ? 'Published' : 'Draft'}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => openPreview(conn)} className="flex items-center gap-1 rounded border border-[#2A2A38] bg-[#12121A] px-2 py-1 text-xs text-[#D5D5E2] hover:border-[#DFBA5A]"><Eye className="w-3 h-3" /> Preview</button>
                        <button type="button" onClick={() => setEditing({ id: conn.id, businessName: conn.businessName, googlePlaceId: '', googleBusinessAccountId: '', aiReplyEnabled: conn.aiReplyEnabled, ownerApprovalRequired: true, isConnected: conn.isConnected })} disabled={busy} className="flex items-center gap-1 rounded border border-[#2A2A38] bg-[#12121A] px-2 py-1 text-xs text-[#D5D5E2] hover:border-[#DFBA5A] disabled:opacity-50"><Pencil className="w-3 h-3" /> Edit</button>
                        <button type="button" onClick={() => toggleConnected(conn)} disabled={busy} className={cx('flex items-center gap-1 rounded border px-2 py-1 text-xs disabled:opacity-50', pub ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900')}><Globe className="w-3 h-3" /> {pub ? 'Unpublish' : 'Publish'}</button>
                      </div>
                    </div>
                    {pub ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#1e1e2c] bg-[#060609] p-2">
                        <Link2 className="w-3.5 h-3.5 text-[#8E8EA2]" />
                        <span className="flex-1 truncate font-mono text-[11px] text-[#B8B8C8]">{publicUrl(conn)}</span>
                        <a href={publicUrl(conn)} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A]"><ExternalLink className="w-3 h-3" /> Open</a>
                        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(publicUrl(conn)); flash('Public link copied.'); } catch { flash('Copy failed.'); } }} className="rounded bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A]"><Copy className="w-3 h-3" /></button>
                        <button type="button" onClick={async () => { try { if (navigator.share) await navigator.share({ title: conn.businessName, url: publicUrl(conn) }); else { await navigator.clipboard.writeText(publicUrl(conn)); flash('Link copied.'); } } catch { /* cancel */ } }} className="rounded bg-[#1D1A10] px-2 py-1 text-[11px] text-[#ECC86A]"><Share2 className="w-3 h-3" /></button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          }

          {/* Reviews management */}
          {connections.length > 0 ? (
            <section className="space-y-3">
              <h3 className="font-semibold text-white">Review replies &amp; publishing</h3>
              {reviews.length === 0 ? <p className="text-sm text-[#B8B8C8]">No Google reviews synced yet.</p> :
                <ul className="space-y-3">
                  {reviews.map((rv) => {
                    const conn = connections.find((c) => c.id === rv.gmbConnectionId);
                    return (
                      <li key={rv.id} className="rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">{rv.reviewerName || 'Customer'} {conn ? `· ${conn.businessName}` : ''}</p>
                            <p className="text-[11px] text-[#8E8EA2]">Rating {rv.rating ?? 0}/5</p>
                            {rv.reviewText ? <p className="mt-1 text-sm text-[#D5D5E2] whitespace-pre-wrap">{rv.reviewText}</p> : null}
                          </div>
                          <span className={cx('rounded-full border px-2 py-0.5 text-[11px] font-semibold', rv.isPublished ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-neutral-300 bg-neutral-100 text-neutral-600')}>{rv.isPublished ? 'Published' : 'Draft'}</span>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input value={replyDrafts[rv.id] ?? rv.ownerReply ?? ''} onChange={(e) => setReplyDrafts({ ...replyDrafts, [rv.id]: e.target.value })} placeholder="Write an owner reply…" className="min-w-[220px] flex-1 rounded-md border border-[#2A2A38] bg-[#060609] px-3 py-2 text-sm text-white" />
                          <button type="button" onClick={() => saveReply(rv)} disabled={busy} className="rounded-md bg-[#DFBA5A] px-3 py-2 text-sm font-semibold text-[#060609] disabled:opacity-50">{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Save reply'}</button>
                          <button type="button" onClick={() => togglePublished(rv)} disabled={busy} className={cx('rounded border px-3 py-2 text-sm', rv.isPublished ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900')}>{rv.isPublished ? 'Unpublish' : 'Publish'}</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              }
            </section>
          ) : null}
        </>
      )}

      <PreviewModal open={Boolean(previewConn)} onClose={() => setPreviewConn(null)} title="Reviews preview" subtitle="How your public reviews page looks (desktop & mobile)."
        loading={previewLoading} missingMessage={previewConn && previewReviews.length === 0 ? 'No published reviews yet for this connection. Publish a review to see it here.' : null}>
        {previewConn ? <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-600">Google Reviews</p>
          <h3 className="mt-1 text-xl font-bold text-neutral-900">{previewConn.businessName}</h3>
          {previewReviews.length === 0 ? <p className="mt-3 text-sm text-neutral-600">No reviews to display yet.</p> :
            <ul className="mt-3 space-y-3">{previewReviews.filter((r) => r.isPublished).map((r) => (
              <li key={r.id} className="rounded-lg border border-neutral-200 p-3">
                <p className="text-sm font-medium text-neutral-900">{r.reviewerName || 'Customer'} · {r.rating ?? 0}/5</p>
                {r.reviewText ? <p className="mt-1 text-sm text-neutral-700">{r.reviewText}</p> : null}
                {r.ownerReply ? <p className="mt-2 text-sm text-neutral-600"><span className="font-semibold">Owner reply:</span> {r.ownerReply}</p> : null}
              </li>
            ))}</ul>}
        </div> : null}
      </PreviewModal>
    </div>
  );
}
