// ============================================================================
// Shared preview UI for SaaS modules: responsive PreviewModal + per-module
// preview renderers that show REAL saved data only (no fake/hardcoded data).
// Missing required details produce a helpful notice instead of placeholder content.
// ============================================================================

import React, { useEffect } from 'react';
import { X, Loader2, AlertTriangle, CheckCircle2, Star, MapPin, Phone, Mail, Globe, Clock, Utensils, Sparkles } from 'lucide-react';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function MissingData({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function PreviewModal({ open, onClose, title, subtitle, loading, missingMessage, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  loading?: boolean;
  missingMessage?: string | null;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-xl sm:rounded-xl border border-neutral-200 bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-neutral-900">{title}</h2>
            {subtitle ? <p className="text-xs text-neutral-500">{subtitle}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="rounded-md border border-neutral-300 bg-white p-1.5 text-neutral-600 hover:bg-neutral-100" aria-label="Close preview">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-neutral-500">
              <Loader2 className="w-6 h-6 animate-spin" /> Loading preview…
            </div>
          ) : missingMessage ? (
            <MissingData message={missingMessage} />
          ) : (
            <div className="mx-auto w-full max-w-2xl">{children}</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------- VCard -------------------------------
export interface VCardData {
  id: string;
  businessName?: string | null;
  tagline?: string | null;
  description?: string | null;
  profilePhotoUrl?: string | null;
  logoUrl?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  title?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
  socialLinks?: Record<string, string> | null;
  nfcUrl?: string | null;
  isPublic?: boolean | null;
}

export function VCardPreview({ vcard }: { vcard: VCardData }) {
  const missing = !vcard.businessName || (!vcard.firstName && !vcard.lastName) || (!vcard.email && !vcard.phone);
  const primary = vcard.brandPrimaryColor || '#0D0D13';
  const accent = vcard.brandAccentColor || '#D4AF37';
  const media = vcard.logoUrl || vcard.profilePhotoUrl;
  const name = [vcard.firstName, vcard.lastName].filter(Boolean).join(' ') || vcard.businessName;
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      {missing ? <div className="mb-4"><MissingData message="Add a business name and at least one contact (email or phone) to preview this card." /></div> : null}
      <div className="rounded-lg p-5 text-white" style={{ background: primary }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: accent }}>{vcard.businessName}</p>
            <h3 className="mt-1 text-xl font-bold">{name || '—'}</h3>
            {vcard.title ? <p className="text-sm opacity-90">{vcard.title}</p> : null}
            {vcard.tagline ? <p className="mt-1 text-sm opacity-80">{vcard.tagline}</p> : null}
            {vcard.description ? <p className="mt-2 text-sm opacity-90">{vcard.description}</p> : null}
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/20 text-sm font-bold" style={{ color: accent }}>
            {media ? (
              <img src={media} alt="" width={48} height={48} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            ) : (
              (vcard.businessName || 'VV').slice(0, 2).toUpperCase()
            )}
          </div>
        </div>
        <div className="mt-4 space-y-1 text-sm">
          {vcard.email ? <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" /> {vcard.email}</p> : null}
          {vcard.phone ? <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" /> {vcard.phone}</p> : null}
          {vcard.whatsapp ? <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" /> WhatsApp {vcard.whatsapp}</p> : null}
          {vcard.website ? <p className="flex items-center gap-2"><Globe className="w-3.5 h-3.5" /> {vcard.website}</p> : null}
          {vcard.address || vcard.city || vcard.country ? <p className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" /> {[vcard.address, vcard.city, vcard.country].filter(Boolean).join(', ')}</p> : null}
        </div>
        {vcard.socialLinks && Object.keys(vcard.socialLinks).length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(vcard.socialLinks).filter(([, v]) => v).map(([k, v]) => {
              const href = /^https?:\/\//i.test(v) ? v : undefined;
              return href ? (
                <a key={k} href={href} target="_blank" rel="noreferrer" className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] capitalize hover:bg-white/25">{k}: {v}</a>
              ) : (
                <span key={k} className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] capitalize">{k}: {v}</span>
              );
            })}
          </div>
        ) : null}
      </div>
      {vcard.nfcUrl ? <p className="mt-3 break-all text-[11px] text-neutral-500">Public link: {vcard.nfcUrl}</p> : null}
    </div>
  );
}

// ------------------------------- Loyalty -------------------------------
export interface LoyaltyData {
  id: string;
  programName?: string | null;
  programTagline?: string | null;
  pointsPerRupee?: number | null;
  rupeePerPoint?: number | null;
  welcomePoints?: number | null;
  tierBronzeThreshold?: number | null;
  tierSilverThreshold?: number | null;
  tierGoldThreshold?: number | null;
  tierPlatinumThreshold?: number | null;
  isActive?: boolean | null;
  qrCodeUrl?: string | null;
}

export function LoyaltyPreview({ program }: { program: LoyaltyData }) {
  const missing = !program.programName;
  const tiers = [
    { name: 'Bronze', at: program.tierBronzeThreshold ?? 0 },
    { name: 'Silver', at: program.tierSilverThreshold ?? 0 },
    { name: 'Gold', at: program.tierGoldThreshold ?? 0 },
    { name: 'Platinum', at: program.tierPlatinumThreshold ?? 0 },
  ].filter((t) => (t.at ?? 0) > 0);
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      {missing ? <div className="mb-4"><MissingData message="Add a program name to preview this loyalty program." /></div> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-600">Loyalty Program</p>
          <h3 className="mt-1 text-xl font-bold text-neutral-900">{program.programName}</h3>
          {program.programTagline ? <p className="text-sm text-neutral-600">{program.programTagline}</p> : null}
        </div>
        <span className={cx('rounded-full border px-2 py-0.5 text-[11px] font-semibold',
          program.isActive === false ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700')}>
          {program.isActive === false ? 'Paused' : 'Active'}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Info label="Points per ₹1" value={program.pointsPerRupee != null ? `${program.pointsPerRupee}` : '—'} />
        <Info label="₹ per point" value={program.rupeePerPoint != null ? `₹${program.rupeePerPoint}` : '—'} />
        <Info label="Welcome points" value={program.welcomePoints != null ? `${program.welcomePoints}` : '—'} />
        <Info label="Reward tiers" value={tiers.length ? `${tiers.length}` : '—'} />
      </div>
      {tiers.length > 0 ? (
        <ul className="mt-4 space-y-1 text-sm text-neutral-700">
          {tiers.map((t) => <li key={t.name} className="flex items-center gap-2"><Sparkles className="w-3.5 h-3.5 text-amber-500" /> {t.name} from {t.at} points</li>)}
        </ul>
      ) : null}
      {program.qrCodeUrl ? <p className="mt-3 break-all text-[11px] text-neutral-500">Public link: {program.qrCodeUrl}</p> : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-neutral-50 p-2">
      <p className="text-[11px] text-neutral-500">{label}</p>
      <p className="font-semibold text-neutral-900">{value}</p>
    </div>
  );
}

// ------------------------------- Restaurant -------------------------------
export interface RestaurantMenuCategory { id: string; name: string; displayOrder?: number; isActive?: boolean }
export interface RestaurantMenuItem {
  id: string; categoryId?: string | null; itemName: string; itemDescription?: string | null;
  price?: number | null; currency?: string | null; isAvailable?: boolean | null;
  isVeg?: boolean | null; isSpicy?: boolean | null; allergens?: string[] | null;
  preparationTimeMinutes?: number | null;
}
export interface RestaurantData {
  id: string; restaurantName?: string | null; tagline?: string | null; description?: string | null;
  phone?: string | null; email?: string | null; address?: string | null; city?: string | null;
  cuisineType?: string | null; operatingHours?: Record<string, string> | null;
  tableCount?: number | null; brandPrimaryColor?: string | null; brandAccentColor?: string | null;
  logoUrl?: string | null; bannerUrl?: string | null; qrCodeUrl?: string | null;
  isActive?: boolean | null; allowOnlineOrdering?: boolean | null; allowTableBooking?: boolean | null;
}

export function RestaurantPreview({ restaurant, categories = [], items = [] }: {
  restaurant: RestaurantData; categories?: RestaurantMenuCategory[]; items?: RestaurantMenuItem[];
}) {
  const missing = !restaurant.restaurantName || (!restaurant.phone && !restaurant.address);
  const primary = restaurant.brandPrimaryColor || '#0D0D13';
  const accent = restaurant.brandAccentColor || '#D4AF37';
  const visibleCategories = (categories || []).filter((c) => c.isActive !== false);
  const visibleItems = (items || []).filter((i) => i.isAvailable !== false);
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      {missing ? <div className="mb-4"><MissingData message="Add a restaurant name and at least one contact or address to preview this menu." /></div> : null}
      <div className="rounded-lg p-5 text-white" style={{ background: primary }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: accent }}>{restaurant.cuisineType || 'Menu'}</p>
            <h3 className="mt-1 text-xl font-bold">{restaurant.restaurantName}</h3>
            {restaurant.tagline ? <p className="text-sm opacity-90">{restaurant.tagline}</p> : null}
            {restaurant.description ? <p className="mt-1 text-sm opacity-80">{restaurant.description}</p> : null}
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 text-sm font-bold" style={{ color: accent }}>
            {(restaurant.restaurantName || 'R').slice(0, 2).toUpperCase()}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {restaurant.phone ? <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {restaurant.phone}</span> : null}
          {restaurant.address ? <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {[restaurant.address, restaurant.city].filter(Boolean).join(', ')}</span> : null}
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
          {restaurant.allowOnlineOrdering ? <span className="rounded-full bg-white/20 px-2 py-0.5">Online ordering</span> : null}
          {restaurant.allowTableBooking ? <span className="rounded-full bg-white/20 px-2 py-0.5">Table booking</span> : null}
        </div>
      </div>

      {visibleCategories.length === 0 && visibleItems.length === 0 ? (
        <div className="mt-4"><MissingData message="No menu items yet. Add categories and items to build this menu." /></div>
      ) : (
        <div className="mt-4 space-y-4">
          {visibleCategories.map((cat) => {
            const catItems = visibleItems.filter((i) => i.categoryId === cat.id);
            if (catItems.length === 0) return null;
            return (
              <div key={cat.id}>
                <h4 className="flex items-center gap-2 text-sm font-bold text-neutral-900"><Utensils className="w-3.5 h-3.5 text-amber-600" /> {cat.name}</h4>
                <ul className="mt-1 space-y-1">
                  {catItems.map((it) => (
                    <li key={it.id} className="flex items-start justify-between gap-3 text-sm">
                      <span className="min-w-0 text-neutral-800">
                        <span className="font-medium">{it.itemName}</span>
                        {it.isVeg ? <span className="ml-1 text-[10px] text-emerald-600">Veg</span> : null}
                        {it.isSpicy ? <span className="ml-1 text-[10px] text-red-600">Spicy</span> : null}
                        {it.itemDescription ? <p className="text-xs text-neutral-500">{it.itemDescription}</p> : null}
                        {it.allergens && it.allergens.length ? <p className="text-[11px] text-amber-700">Allergens: {it.allergens.join(', ')}</p> : null}
                      </span>
                      <span className="shrink-0 font-semibold text-neutral-900">₹{it.price != null ? it.price : 0}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      {restaurant.qrCodeUrl ? <p className="mt-3 break-all text-[11px] text-neutral-500">Public link: {restaurant.qrCodeUrl}</p> : null}
    </div>
  );
}

// ------------------------------- Reviews -------------------------------
export interface ReviewData {
  id: string; reviewerName?: string | null; rating?: number | null; reviewText?: string | null;
  reviewUrl?: string | null; reviewTime?: string | null; ownerReply?: string | null; isPublished?: boolean | null;
}
export interface GmbConnectionData {
  id: string; businessName?: string | null; isConnected?: boolean | null; aiReplyEnabled?: boolean | null;
}

export function ReviewsPreview({ connection, reviews }: { connection: GmbConnectionData | null; reviews: ReviewData[] }) {
  const published = (reviews || []).filter((r) => r.isPublished !== false);
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-600">Google Reviews</p>
          <h3 className="mt-1 text-xl font-bold text-neutral-900">{connection?.businessName || 'Business'}</h3>
        </div>
        <span className={cx('rounded-full border px-2 py-0.5 text-[11px] font-semibold',
          connection?.isConnected === false ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700')}>
          {connection?.isConnected === false ? 'Not connected' : 'Connected'}
        </span>
      </div>
      {published.length === 0 ? (
        <div className="mt-4"><MissingData message="No published reviews yet. Connect Google Business and publish reviews to show them here." /></div>
      ) : (
        <ul className="mt-4 space-y-3">
          {published.map((r) => (
            <li key={r.id} className="rounded-lg border border-neutral-200 p-3">
              <div className="flex items-center gap-2">
                <span className="font-medium text-neutral-900">{r.reviewerName || 'Customer'}</span>
                <span className="flex text-amber-500">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={`w-3.5 h-3.5 ${i < (r.rating ?? 0) ? 'fill-amber-400' : 'text-neutral-300'}`} />
                  ))}
                </span>
              </div>
              {r.reviewText ? <p className="mt-1 text-sm text-neutral-700">{r.reviewText}</p> : null}
              {r.ownerReply ? <p className="mt-2 text-sm text-neutral-600"><span className="font-semibold">Owner reply:</span> {r.ownerReply}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <div className="py-8 text-center text-sm text-neutral-500">{message}</div>;
}
