// CineBharat pre-purchase customization editor.
// Customers customize the template before buying. Drafts are saved to localStorage
// and can be revisited. The original master template is never modified.
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Palette,
  Image,
  User,
  Phone,
  Mail,
  MapPin,
  Save,
  Play,
  ArrowRight,
  Film,
  Settings,
} from 'lucide-react';

interface CineBharatCustomization {
  businessName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  logoUrl: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
}

const DEFAULT_CUSTOMIZATION: CineBharatCustomization = {
  businessName: 'My CineBharat Portal',
  tagline: 'One India. Every Cinema. Every Review.',
  primaryColor: '#D4AF37',
  accentColor: '#C62828',
  logoUrl: '',
  contactEmail: '',
  contactPhone: '',
  address: '',
};

const STORAGE_KEY = 'vv_cinebharat_draft';

interface CineBharatCustomizerProps {
  open: boolean;
  onClose: () => void;
  onCustomizationComplete: (customization: CineBharatCustomization) => void;
  onNotify: (msg: string) => void;
  /** Auth token for server-side draft persistence (from authenticated session). */
  authToken?: string | null;
}

export const CineBharatCustomizer: React.FC<CineBharatCustomizerProps> = ({
  open,
  onClose,
  onCustomizationComplete,
  onNotify,
  authToken = null,
}) => {
  const [customization, setCustomization] = useState<CineBharatCustomization>(DEFAULT_CUSTOMIZATION);
  const [draftStatus, setDraftStatus] = useState<'idle' | 'saving' | 'saved' | 'server'>('idle');
  const [serverDraftLoaded, setServerDraftLoaded] = useState(false);

  const API_BASE = '';

  useEffect(() => {
    if (!open) return;

    // 1. Try server-side draft first (if authenticated)
    if (authToken) {
      fetch(`${API_BASE}/api/customer/cinebharat-draft/load?templateId=cinebharat-premium`, {
        headers: { Authorization: `Bearer ${authToken}` },
      })
        .then(async (res) => {
          if (!res.ok) return null;
          return res.json();
        })
        .then((data) => {
          if (data?.draft) {
            const d = data.draft as Partial<CineBharatCustomization>;
            setCustomization((prev) => ({ ...prev, ...d }));
            setServerDraftLoaded(true);
            onNotify('Saved draft loaded from server.');
          }
        })
        .catch(() => {
          // Silently fall back to localStorage
        });
    }

    // 2. Load localStorage draft (fallback or supplement)
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw && !serverDraftLoaded) {
        const parsed = JSON.parse(raw) as Partial<CineBharatCustomization>;
        setCustomization((prev) => ({ ...prev, ...parsed }));
      }
    } catch {}
  }, [open, authToken, serverDraftLoaded]);

  const saveDraft = useCallback(async () => {
    setDraftStatus('saving');

    // Always save to localStorage (immediate fallback)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(customization));
    } catch {}

    // Try server-side save (if authenticated)
    if (authToken) {
      try {
        const res = await fetch(`${API_BASE}/api/customer/cinebharat-draft/save`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            draft: customization,
            draftName: customization.businessName || 'CineBharat Draft',
            templateId: 'cinebharat-premium',
          }),
        });
        if (res.ok) {
          setDraftStatus('server');
          setTimeout(() => setDraftStatus('idle'), 1500);
          onNotify('Draft saved to server and local storage.');
          return;
        }
      } catch {}
    }

    setDraftStatus('saved');
    setTimeout(() => setDraftStatus('idle'), 1500);
    onNotify('Draft saved locally. You can return and edit before purchase.');
  }, [customization, authToken, onNotify]);

  const handleComplete = useCallback(async () => {
    // Save to server first (if authenticated), then proceed
    if (authToken) {
      try {
        await fetch(`${API_BASE}/api/customer/cinebharat-draft/save`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            draft: customization,
            draftName: customization.businessName || 'CineBharat Draft',
            templateId: 'cinebharat-premium',
          }),
        });
      } catch {}
    }

    // Always save to localStorage
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(customization));
    } catch {}

    setDraftStatus('saved');
    onCustomizationComplete(customization);
  }, [customization, authToken, onCustomizationComplete]);

  const updateField = useCallback(
    (key: keyof CineBharatCustomization, value: string) => {
      setCustomization((prev) => ({ ...prev, [key]: value }));
      setDraftStatus('idle');
    },
    []
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 px-4 py-8"
      role="dialog"
      aria-modal="true"
      aria-label="CineBharat template customizer"
    >
      <div className="max-h-full w-full max-w-4xl overflow-auto rounded-2xl border border-[#2A2A38] bg-[#0D0D14] p-6 sm:p-8 flex flex-col lg:flex-row gap-6">
        {/* Editor panel */}
        <div className="flex-1 lg:w-[45%] space-y-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-3 py-1 text-[11px] font-semibold text-[#D4AF37]">
              <Settings className="w-3 h-3" /> Customize Before Purchase
            </div>
            <h2 className="mt-2 font-luxury text-2xl font-bold text-white">Design Your CineBharat Portal</h2>
            <p className="mt-1 text-xs text-[#A3A3B5]">
              Personalize your standalone CineBharat template. Changes apply only to your copy — the master template is never modified.
            </p>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border border-[#242433] bg-[#101018] p-4">
              <label className="flex items-center gap-2 mb-3 text-xs font-semibold text-white">
                <User className="w-3.5 h-3.5" /> Business / website name
              </label>
              <input
                type="text"
                value={customization.businessName}
                onChange={(e) => updateField('businessName', e.target.value)}
                placeholder="e.g. Chennai Cinema Hub"
                className="w-full rounded border border-[#2A2A38] bg-[#08080A] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-[#242433] bg-[#101018] p-4">
              <label className="flex items-center gap-2 mb-3 text-xs font-semibold text-white">
                <Mail className="w-3.5 h-3.5" /> Contact email
              </label>
              <input
                type="email"
                value={customization.contactEmail}
                onChange={(e) => updateField('contactEmail', e.target.value)}
                placeholder="you@cinemahub.in"
                className="w-full rounded border border-[#2A2A38] bg-[#08080A] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-[#242433] bg-[#101018] p-4">
              <label className="flex items-center gap-2 mb-3 text-xs font-semibold text-white">
                <Phone className="w-3.5 h-3.5" /> Contact phone (WhatsApp)
              </label>
                <input
                type="tel"
                value={customization.contactPhone}
                onChange={(e) => updateField('contactPhone', e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded border border-[#2A2A38] bg-[#08080A] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-[#242433] bg-[#101018] p-4">
              <label className="flex items-center gap-2 mb-3 text-xs font-semibold text-white">
                <MapPin className="w-3.5 h-3.5" /> Business address
              </label>
              <input
                type="text"
                value={customization.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="123 Cinema Road, Chennai, Tamil Nadu 600002"
                className="w-full rounded border border-[#2A2A38] bg-[#08080A] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-[#242433] bg-[#101018] p-4">
              <label className="flex items-center gap-2 mb-3 text-xs font-semibold text-white">
                <Image className="w-3.5 h-3.5" /> Logo URL (optional)
              </label>
              <input
                type="text"
                value={customization.logoUrl}
                onChange={(e) => updateField('logoUrl', e.target.value)}
                placeholder="https://your-domain.com/logo.png"
                className="w-full rounded border border-[#2A2A38] bg-[#08080A] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-[#858599]">Must be an absolute HTTPS URL.</p>
            </div>

            <div className="rounded-lg border border-[#242433] bg-[#101018] p-4">
              <label className="flex items-center gap-2 mb-3 text-xs font-semibold text-white">
                <Palette className="w-3.5 h-3.5" /> Brand colours
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#A3A3B5]">Primary colour</label>
                  <input
                    type="color"
                    value={customization.primaryColor}
                    onChange={(e) => updateField('primaryColor', e.target.value)}
                    className="w-full h-10 rounded border-none bg-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A3A3B5]">Accent colour</label>
                  <input
                    type="color"
                    value={customization.accentColor}
                    onChange={(e) => updateField('accentColor', e.target.value)}
                    className="w-full h-10 rounded border-none bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={saveDraft}
              disabled={draftStatus === 'saving'}
              className={`inline-flex items-center gap-2 rounded-md border border-[#2B2B3C] px-4 py-2.5 text-xs font-bold transition-colors ${
                draftStatus === 'saving'
                  ? 'border-[#2A2A38] bg-[#101018] text-[#8E8EA2] cursor-not-allowed opacity-60'
                  : draftStatus === 'server'
                    ? 'border-[#D4AF37]/60 bg-[#D4AF37]/10 text-[#ECC86A]'
                    : 'border-[#D4AF37]/60 text-[#ECC86A] hover:bg-[#D4AF37]/10'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              {draftStatus === 'server' ? 'Draft saved on server' : draftStatus === 'saved' ? 'Draft saved locally' : 'Save draft'}
            </button>
            <span className={`text-[10px] ${draftStatus === 'server' || draftStatus === 'saved' ? 'text-[#10B981]' : 'text-[#858599]'}`}>
              {draftStatus === 'server' ? 'Synced to server' : draftStatus === 'saved' ? 'Local only' : 'Not saved yet'}
            </span>
          </div>
        </div>

        {/* Preview panel */}
        <div className="flex-1 lg:w-[55%] space-y-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-3 py-1 text-[11px] font-semibold text-[#D4AF37]">
              <Play className="w-3 h-3" /> Live Preview
            </div>
            <h3 className="mt-2 font-semibold text-white">Desktop preview</h3>
          </div>

          <div className="rounded-xl border border-[#242433] bg-[#08080A] p-6 shadow-2xl relative overflow-hidden" style={{
            backgroundColor: customization.primaryColor,
            color: customization.accentColor === '#000000' ? '#08080A' : '#FFFFFF',
          }}>
            <div className="absolute top-4 left-4">
              {customization.logoUrl ? (
                <img
                  src={customization.logoUrl}
                  alt="Logo"
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  className="h-8 w-auto object-contain"
                />
              ) : (
                <div className="h-8 w-24 rounded border border-white/30 bg-white/10 flex items-center justify-center text-[10px] font-bold">
                  {customization.businessName.slice(0, 12)}
                </div>
              )}
            </div>
            <div className="mt-12 text-center">
              <h1 className="text-3xl sm:text-4xl font-serif font-bold mb-2">{customization.businessName}</h1>
              <p className="text-sm sm:text-base mb-6 opacity-90">{customization.tagline}</p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button className="px-6 py-2 rounded-lg bg-white text-[#08080A] font-semibold text-sm hover:bg-[#D4AF37] transition-colors">
                  Explore Latest Releases
                </button>
              </div>
              <div className="mt-8 pt-6 border-t border-white/20 text-[10px] opacity-70">
                <p>{customization.contactEmail || 'contact@cinemaportal.in'} · {customization.contactPhone || '+91 98765 43210'}</p>
                <p>{customization.address || 'Cinema Road, Chennai, Tamil Nadu'}</p>
              </div>
            </div>
          </div>

          <div className="text-[10px] text-[#858599] text-center">
            Desktop preview · Mobile and tablet layouts use the same customized configuration.
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={handleComplete}
              disabled={draftStatus === 'saving'}
              className="inline-flex items-center gap-2 w-full rounded-lg bg-[#D4AF37] px-6 py-3 text-[#08080A] font-bold hover:brightness-110 disabled:opacity-60 transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
              Buy This Template — ₹8,999 + GST
            </button>
          </div>
        </div>
      </div>

      <div className="absolute top-4 right-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customizer"
          className="rounded-md border border-[#2A2A38] p-2 text-[#B8B8C8] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

export default CineBharatCustomizer;
