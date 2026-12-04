import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Image, Video, Trash2, RefreshCw, Link, X, CheckCircle2, Upload, Eye, Replace } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { BannerMedia } from '../types/platform';
import { readAndOptimizeImageFile } from '../lib/imageUpload';

interface BannerMediaLibraryProps {
  selectedMediaId: number | null;
  onSelectMedia: (media: BannerMedia | null) => void;
  lang?: 'en' | 'te';
}

interface MediaItem {
  id: number;
  originalName: string;
  storageUrl: string;
  fileType: 'image' | 'video';
  mimeType: string;
  fileSizeBytes: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  uploadedBy?: string;
  uploadedAt?: string;
  replacedBy?: number | null;
  isActive: boolean;
}

interface AddMediaForm {
  originalName: string;
  storageUrl: string;
  fileType: 'image' | 'video';
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  durationSeconds: number;
  previewUrl: string | null;
  uploading: boolean;
}

export function BannerMediaLibrary({ selectedMediaId, onSelectMedia, lang = 'en' }: BannerMediaLibraryProps) {
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingError, setAddingError] = useState<string | null>(null);
  const [form, setForm] = useState<AddMediaForm>({
    originalName: '',
    storageUrl: '',
    fileType: 'image',
    mimeType: 'image/webp',
    fileSizeBytes: 0,
    width: 1200,
    height: 400,
    durationSeconds: 0,
    previewUrl: null,
    uploading: false,
  });
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [replacingId, setReplacingId] = useState<number | null>(null);

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setForm(prev => ({ ...prev, uploading: true, originalName: file.name }));
    try {
      const dataUrl = await readAndOptimizeImageFile(file);
      setForm(prev => ({
        ...prev,
        storageUrl: dataUrl,
        fileType: 'image',
        mimeType: 'image/webp',
        fileSizeBytes: dataUrl.length,
        previewUrl: dataUrl,
        uploading: false,
      }));
    } catch (err: any) {
      setAddingError(err.message || 'Failed to process image.');
      setForm(prev => ({ ...prev, uploading: false }));
    }
  }, []);

  const handleReplaceFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setForm(prev => ({ ...prev, uploading: true, originalName: file.name }));
    try {
      const dataUrl = await readAndOptimizeImageFile(file);
      setForm(prev => ({
        ...prev,
        storageUrl: dataUrl,
        fileType: 'image',
        mimeType: 'image/webp',
        fileSizeBytes: dataUrl.length,
        previewUrl: dataUrl,
        uploading: false,
      }));
    } catch (err: any) {
      setAddingError(err.message || 'Failed to process image.');
      setForm(prev => ({ ...prev, uploading: false }));
    }
  }, []);

  const handleUrlPaste = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const url = e.target.value.trim();
    setForm(prev => ({
      ...prev,
      storageUrl: url,
      previewUrl: url.startsWith('data:') || url.startsWith('http') ? url : null,
    }));
  }, []);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ media: BannerMedia[] }>('/api/platform-owner/banner-media');
      setMedia((res.media || []).map((m: BannerMedia) => ({
        id: m.id,
        originalName: m.originalName,
        storageUrl: m.storageUrl,
        fileType: m.fileType,
        mimeType: m.mimeType,
        fileSizeBytes: m.fileSizeBytes,
        width: m.width,
        height: m.height,
        durationSeconds: m.durationSeconds,
        uploadedBy: m.uploadedBy,
        uploadedAt: m.uploadedAt,
        replacedBy: m.replacedBy,
        isActive: m.isActive,
      })));
    } catch {
      setError('Failed to load media library.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  const handleAddMedia = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    setAddingError(null);
    try {
      await apiFetch('/api/platform-owner/banner-media', {
        method: 'POST',
        body: JSON.stringify({
          original_name: form.originalName,
          storage_url: form.storageUrl,
          file_type: form.fileType,
          mime_type: form.mimeType,
          file_size_bytes: form.fileSizeBytes,
          width: form.width,
          height: form.height,
          duration_seconds: form.durationSeconds || null,
        }),
      });
      setForm({
        originalName: '',
        storageUrl: '',
        fileType: 'image',
        mimeType: 'image/webp',
        fileSizeBytes: 0,
        width: 1200,
        height: 400,
        durationSeconds: 0,
        previewUrl: null,
        uploading: false,
      });
      await loadMedia();
    } catch (err: any) {
      setAddingError(err.message || 'Failed to add media.');
    } finally {
      setAdding(false);
    }
  }, [form, loadMedia]);

  const handleDelete = useCallback(async (id: number) => {
    if (!window.confirm('Are you sure you want to remove this media from the library?')) return;
    setDeletingId(id);
    try {
      await apiFetch(`/api/platform-owner/banner-media?id=${id}`, { method: 'DELETE' });
      await loadMedia();
    } catch {
      setError('Failed to remove media.');
    } finally {
      setDeletingId(null);
    }
  }, [loadMedia]);

  const startReplace = useCallback((mediaItem: MediaItem) => {
    setReplacingId(mediaItem.id);
    setForm({
      originalName: mediaItem.originalName,
      storageUrl: '',
      fileType: mediaItem.fileType,
      mimeType: mediaItem.mimeType,
      fileSizeBytes: 0,
      width: mediaItem.width || 1200,
      height: mediaItem.height || 400,
      durationSeconds: mediaItem.durationSeconds || 0,
      previewUrl: null,
      uploading: false,
    });
    setAdding(false);
  }, []);

  const handleReplaceMedia = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacingId || !form.storageUrl) return;
    setForm(prev => ({ ...prev, uploading: true }));
    setAddingError(null);
    try {
      await apiFetch('/api/platform-owner/banner-media/replace', {
        method: 'POST',
        body: JSON.stringify({
          id: replacingId,
          new_storage_url: form.storageUrl,
          new_original_name: form.originalName,
          new_file_type: form.fileType,
          new_mime_type: form.mimeType,
          new_file_size_bytes: form.fileSizeBytes,
          new_width: form.width,
          new_height: form.height,
          new_duration_seconds: form.durationSeconds || null,
        }),
      });
      setForm({
        originalName: '',
        storageUrl: '',
        fileType: 'image',
        mimeType: 'image/webp',
        fileSizeBytes: 0,
        width: 1200,
        height: 400,
        durationSeconds: 0,
        previewUrl: null,
        uploading: false,
      });
      setReplacingId(null);
      await loadMedia();
    } catch (err: any) {
      setAddingError(err.message || 'Failed to replace media.');
    } finally {
      setForm(prev => ({ ...prev, uploading: false }));
    }
  }, [replacingId, form, loadMedia]);

  const t = {
    addMedia: lang === 'te' ? 'మాధ్యమాన్ని జోడించండి' : 'Add Media',
    mediaLibrary: lang === 'te' ? 'మाध्यమ లైబ్రరీ' : 'Media Library',
    select: lang === 'te' ? 'ఎంపిక చేయండి' : 'Select',
    image: lang === 'te' ? 'చిత్రం' : 'Image',
    video: lang === 'te' ? 'వీడియో' : 'Video',
    originalName: lang === 'te' ? 'అసలు పేరు' : 'Original Name',
    url: lang === 'te' ? 'URL' : 'URL',
    size: lang === 'te' ? 'పరిమాణం' : 'Size',
    uploaded: lang === 'te' ? 'అపలోడ్ చేయబడింది' : 'Uploaded',
    active: lang === 'te' ? 'స్క్రియాక్టివ్' : 'Active',
    archived: lang === 'te' ? 'ఆర్కైవ్ చేయబడింది' : 'Archived',
    delete: lang === 'te' ? ' తొలగించండి' : 'Delete',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-white">{t.mediaLibrary}</h3>
        <button
          type="button"
          onClick={() => setAdding(!adding)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#242433] bg-[#0A0A0F] text-xs text-[#E8E8ED] hover:bg-[#1A1A26] transition-colors"
        >
          <Plus className="w-3 h-3" />
          {t.addMedia}
        </button>
      </div>

      {adding && (
        <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-4">
          <form onSubmit={handleAddMedia} className="space-y-3">
            <div>
              <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">Upload Image (PNG, JPG, WebP — max 5 MB, auto-compressed to ~240 KB)</label>
              <div className="relative">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  disabled={form.uploading || adding}
                  className="w-full rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none disabled:opacity-50"
                />
                {form.uploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#000000]/50 rounded">
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-[#D4AF37] border-t-transparent" />
                  </div>
                )}
              </div>
            </div>

            {form.previewUrl && (
              <div className="relative rounded border border-[#D4AF37]/30 bg-[#0A0A0F] p-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-semibold text-[#D4AF37]">Preview (auto-compressed, ready to save)</span>
                  <button
                    type="button"
                    onClick={() => setForm(prev => ({ ...prev, previewUrl: null, storageUrl: '', originalName: '' }))}
                    className="p-1 rounded hover:bg-[#1A1A26] text-[#6B6B84]"
                    title="Remove preview"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <img
                  src={form.previewUrl}
                  alt="Preview"
                  width={form.width || 320}
                  height={form.height || 180}
                  loading="lazy"
                  decoding="async"
                  className="max-w-full h-auto rounded object-contain"
                />
                <div className="mt-1 text-[9px] text-[#8E8EA2]">
                  Size: ~{Math.round(form.fileSizeBytes / 1024)} KB · Format: WebP/JPEG
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{t.originalName}</label>
                <input
                  type="text"
                  value={form.originalName}
                  onChange={(e) => setForm({ ...form, originalName: e.target.value })}
                  placeholder="banner-hero.jpg"
                  className="w-full rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{t.url} (optional — auto-filled from upload)</label>
                <input
                  type="text"
                  value={form.storageUrl}
                  onChange={handleUrlPaste}
                  placeholder="https://example.com/banner.jpg or data:image/..."
                  className="w-full rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">Type</label>
                <select
                  value={form.fileType}
                  onChange={(e) => setForm({ ...form, fileType: e.target.value as 'image' | 'video', mimeType: e.target.value === 'video' ? 'video/mp4' : 'image/webp' })}
                  className="w-full rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                >
                  <option value="image">{t.image}</option>
                  <option value="video">{t.video}</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">MIME</label>
                <input
                  type="text"
                  value={form.mimeType}
                  onChange={(e) => setForm({ ...form, mimeType: e.target.value })}
                  className="w-full rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">{t.size} (bytes)</label>
                <input
                  type="number"
                  value={form.fileSizeBytes}
                  onChange={(e) => setForm({ ...form, fileSizeBytes: Number(e.target.value) || 0 })}
                  className="w-full rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">W × H</label>
                <div className="grid gap-2 grid-cols-2">
                  <input
                    type="number"
                    value={form.width}
                    onChange={(e) => setForm({ ...form, width: Number(e.target.value) || 0 })}
                    className="rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                  />
                  <input
                    type="number"
                    value={form.height}
                    onChange={(e) => setForm({ ...form, height: Number(e.target.value) || 0 })}
                    className="rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>
            </div>
            {addingError && (
              <div className="rounded border border-[#7a1f1f] bg-[#3a1414]/30 p-2 text-[10px] text-[#fca5a5]">{addingError}</div>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={adding || form.uploading || !form.storageUrl}
                className="flex-1 py-2 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {adding ? 'Adding...' : 'Add to Library'}
              </button>
              <button
                type="button"
                onClick={() => { setAdding(false); setForm({ originalName: '', storageUrl: '', fileType: 'image', mimeType: 'image/webp', fileSizeBytes: 0, width: 1200, height: 400, durationSeconds: 0, previewUrl: null, uploading: false }); }}
                className="flex-1 py-2 rounded-lg border border-[#242433] bg-[#0A0A0F] text-xs text-[#B8B8C8] hover:bg-[#1A1A26] transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {replacingId && (
        <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-4">
          <form onSubmit={handleReplaceMedia} className="space-y-3">
            <h4 className="text-sm font-semibold text-[#D4AF37]">Replace Media</h4>
            <div>
              <label className="text-[10px] font-semibold text-[#8E8EA2] block mb-1">Upload New Image (PNG, JPG, WebP — max 5 MB, auto-compressed to ~240 KB)</label>
              <div className="relative">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleReplaceFileChange}
                  disabled={form.uploading}
                  className="w-full rounded border border-[#242433] bg-[#060609] px-2 py-1.5 text-xs text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none disabled:opacity-50"
                />
                {form.uploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#000000]/50 rounded">
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-[#D4AF37] border-t-transparent" />
                  </div>
                )}
              </div>
            </div>

              {form.previewUrl && (
                <div className="relative rounded border border-[#D4AF37]/30 bg-[#0A0A0F] p-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-semibold text-[#D4AF37]">New Preview (auto-compressed, ready to save)</span>
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, previewUrl: null, storageUrl: '', originalName: '' }))}
                      className="p-1 rounded hover:bg-[#1A1A26] text-[#6B6B84]"
                      title="Remove preview"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <img
                    src={form.previewUrl}
                    alt="Preview"
                    width={form.width || 320}
                    height={form.height || 180}
                    loading="lazy"
                    decoding="async"
                    className="max-w-full h-auto rounded object-contain"
                  />
                  <div className="mt-1 text-[9px] text-[#8E8EA2]">
                    Size: ~{Math.round(form.fileSizeBytes / 1024)} KB · Format: WebP/JPEG
                  </div>
                </div>
              )}

              <div className="flex gap-2">
              <button
                type="submit"
                disabled={form.uploading || !form.storageUrl}
                className="flex-1 py-2 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save Replacement
              </button>
              <button
                type="button"
                onClick={() => { setReplacingId(null); setForm({ originalName: '', storageUrl: '', fileType: 'image', mimeType: 'image/webp', fileSizeBytes: 0, width: 1200, height: 400, durationSeconds: 0, previewUrl: null, uploading: false }); }}
                className="flex-1 py-2 rounded-lg border border-[#242433] bg-[#0A0A0F] text-xs text-[#B8B8C8] hover:bg-[#1A1A26] transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-3">
        {loading ? (
          <div className="px-4 py-8 text-center text-[#8E8EA2] text-xs">Loading media library...</div>
        ) : media.length === 0 ? (
          <div className="px-4 py-8 text-center text-[#8E8EA2] text-xs">
            <Image className="w-8 h-8 mx-auto mb-2 text-[#6B6B84]" />
            <p>No media in library. Add images or videos above.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {media.map((m) => {
              const isSelected = m.id === selectedMediaId;
              const isImage = m.fileType === 'image';
              return (
                <div
                  key={m.id}
                  className={`relative group cursor-pointer rounded border p-1 transition-colors ${isSelected ? 'border-[#D4AF37] bg-[#1A1A26]/50' : 'border-[#242433] hover:border-[#3A3A48]'}`}
                  onClick={() => onSelectMedia(m)}
                >
                  <div className="aspect-video rounded overflow-hidden mb-1 bg-[#060609]">
                    {isImage ? (
                      <img
                        src={m.storageUrl}
                        alt={m.originalName}
                        width={400}
                        height={200}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#060609]">
                        <Video className="w-8 h-8 text-[#B8B8C8]" />
                      </div>
                    )}
                  </div>
                  <div className="absolute top-1 right-1 flex items-center gap-1">
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${m.isActive ? 'bg-emerald-950/30 text-emerald-300 border border-emerald-500/30' : 'bg-[#1A1A26] text-[#6B6B84] border border-[#2A2A38]'}`}>
                      {m.isActive ? 'Active' : 'Archived'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startReplace(m);
                      }}
                      disabled={replacingId === m.id || deletingId === m.id}
                      className="p-1 rounded hover:bg-[#1A1A26] text-[#6B6B84] disabled:opacity-50"
                      title="Replace"
                    >
                      <Replace className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(m.id);
                      }}
                      disabled={deletingId === m.id}
                      className="p-1 rounded hover:bg-[#1A1A26] text-[#6B6B84] disabled:opacity-50"
                      title="Delete"
                    >
                      {deletingId === m.id ? (
                        <X className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  <div className="truncate text-[9px] text-[#8E8EA2]" title={m.originalName}>{m.originalName}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded border border-[#7a1f1f] bg-[#3a1414]/30 p-2 text-[10px] text-[#fca5a5]">{error}</div>
      )}
    </div>
  );
}
