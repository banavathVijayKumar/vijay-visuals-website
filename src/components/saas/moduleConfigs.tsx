// ============================================================================
// Per-module configs for the generic CRUD section, plus the restaurant menu
// manager (categories + items). All data is loaded/saved from the real APIs;
// previews render saved data only.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { Plus, Pencil, Trash2, Loader2, AlertCircle, X, CheckCircle2 } from 'lucide-react';
import { CrudModuleSection, type CrudConfig, type FieldDef } from './CrudModuleSection';
import { VCardPreview, LoyaltyPreview, RestaurantPreview, cx, type VCardData, type LoyaltyData, type RestaurantData, type RestaurantMenuCategory, type RestaurantMenuItem } from './previews';

export const vcardConfig: CrudConfig<any> = {
  title: 'V-Card',
  subtitle: 'Create a digital business card with a public link you can share.',
  emptyMessage: 'No V-Cards yet. Create one to get your public link.',
  fetchList: async () => {
    const r = await apiFetch<{ vcards: any[] }>('/api/saas/vcards');
    return r.vcards ?? [];
  },
  fetchDetail: async (id: string) => {
    const r = await apiFetch<{ vcard: any }>(`/api/saas/vcards/${id}`);
    return r.vcard;
  },
  create: async (payload: Record<string, unknown>) => {
    const r = await apiFetch<{ vcard: { id: string; nfcUrl: string; qrCodeUrl: string; businessName: string } }>('/api/saas/vcards', { method: 'POST', body: payload });
    return { id: r.vcard.id, nfcUrl: r.vcard.nfcUrl, qrCodeUrl: r.vcard.qrCodeUrl, businessName: r.vcard.businessName };
  },
  update: async (id: string, payload: Record<string, unknown>) => {
    await apiFetch(`/api/saas/vcards/${id}`, { method: 'PATCH', body: payload });
  },
  remove: async (id: string) => {
    await apiFetch(`/api/saas/vcards/${id}`, { method: 'DELETE' });
  },
  setPublic: async (id: string, isPublic: boolean) => {
    await apiFetch(`/api/saas/vcards/${id}`, { method: 'PATCH', body: { isPublic } });
  },
  isPublic: (v: any) => v.isPublic === true,
  publicUrl: (v: any) => v.nfcUrl ?? null,
  toForm: (v: any) => {
    const social = v?.socialLinks || {};
    return v ? {
      businessName: v.businessName ?? '', tagline: v.tagline ?? '', description: v.description ?? '',
      firstName: v.firstName ?? '', lastName: v.lastName ?? '', title: v.title ?? '', email: v.email ?? '',
      phone: v.phone ?? '', whatsapp: v.whatsapp ?? '', website: v.website ?? '', address: v.address ?? '',
      city: v.city ?? '', country: v.country ?? '', profilePhotoUrl: v.profilePhotoUrl ?? '',
      logoUrl: v.logoUrl ?? '', brandPrimaryColor: v.brandPrimaryColor || '#0D0D13',
      brandAccentColor: v.brandAccentColor || '#D4AF37', templateStyle: v.templateStyle || 'modern',
      instagram: social.instagram ?? '', facebook: social.facebook ?? '', youtube: social.youtube ?? '',
      linkedin: social.linkedin ?? '', twitter: social.twitter ?? '',
    } : {
      businessName: '', tagline: '', description: '', firstName: '', lastName: '', title: '', email: '',
      phone: '', whatsapp: '', website: '', address: '', city: '', country: '', profilePhotoUrl: '',
      logoUrl: '', brandPrimaryColor: '#0D0D13', brandAccentColor: '#D4AF37', templateStyle: 'modern',
      instagram: '', facebook: '', youtube: '', linkedin: '', twitter: '',
    };
  },
  fromForm: (form: Record<string, unknown>) => {
    const pick = (k: string) => String(form[k] ?? '').trim();
    const socialLinks: Record<string, string> = {};
    for (const key of ['instagram', 'facebook', 'youtube', 'linkedin', 'twitter']) {
      const val = pick(key);
      if (val) socialLinks[key] = val;
    }
    return {
      businessName: pick('businessName'),
      tagline: pick('tagline'),
      description: pick('description'),
      firstName: pick('firstName'),
      lastName: pick('lastName'),
      title: pick('title'),
      email: pick('email'),
      phone: pick('phone'),
      whatsapp: pick('whatsapp'),
      website: pick('website'),
      address: pick('address'),
      city: pick('city'),
      country: pick('country'),
      profilePhotoUrl: pick('profilePhotoUrl'),
      logoUrl: pick('logoUrl'),
      brandPrimaryColor: String(form.brandPrimaryColor ?? '#0D0D13'),
      brandAccentColor: String(form.brandAccentColor ?? '#D4AF37'),
      templateStyle: String(form.templateStyle ?? 'modern'),
      socialLinks,
    };
  },
  fields: [
    { name: 'businessName', label: 'Business name', required: true },
    { name: 'firstName', label: 'First name', required: true },
    { name: 'lastName', label: 'Last name', required: true },
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'phone', label: 'Phone', type: 'tel', required: true },
    { name: 'title', label: 'Title / role' },
    { name: 'tagline', label: 'Tagline', type: 'textarea' },
    { name: 'whatsapp', label: 'WhatsApp' },
    { name: 'website', label: 'Website' },
    { name: 'address', label: 'Address', type: 'textarea' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'city', label: 'City' },
    { name: 'country', label: 'Country' },
    { name: 'profilePhotoUrl', label: 'Profile photo URL' },
    { name: 'logoUrl', label: 'Logo URL' },
    { name: 'instagram', label: 'Instagram URL' },
    { name: 'facebook', label: 'Facebook URL' },
    { name: 'youtube', label: 'YouTube URL' },
    { name: 'linkedin', label: 'LinkedIn URL' },
    { name: 'twitter', label: 'Twitter/X URL' },
    { name: 'brandPrimaryColor', label: 'Primary color', type: 'color' },
    { name: 'brandAccentColor', label: 'Accent color', type: 'color' },
    { name: 'templateStyle', label: 'Template style' },
  ],
  renderPreview: (d: any) => <VCardPreview vcard={d} />,
  missingMessage: (d: any) => (!d.businessName || (!d.email && !d.phone))
    ? 'Add a business name and at least one contact (email or phone) to preview this card.'
    : null,
  itemTitle: (v: any) => v.businessName || 'Untitled V-Card',
  itemSubtitle: (v: any) => [v.firstName, v.lastName, v.title].filter(Boolean).join(' · ') || v.email || v.phone || '',
};

export const loyaltyConfig: CrudConfig<any> = {
  title: 'QR Loyalty',
  subtitle: 'Set up a loyalty program with tiers and earn/redeem rules, then share its public page.',
  emptyMessage: 'No loyalty programs yet. Create one to get your public page.',
  fetchList: async () => {
    const r = await apiFetch<{ programs: any[] }>('/api/saas/loyalty/programs');
    return r.programs ?? [];
  },
  fetchDetail: async (id: string) => {
    const r = await apiFetch<{ program: any }>(`/api/saas/loyalty/programs/${id}`);
    return r.program;
  },
  create: async (payload: Record<string, unknown>) => {
    const r = await apiFetch<{ programId: string }>('/api/saas/loyalty/programs', { method: 'POST', body: payload });
    return { id: r.programId };
  },
  update: async (id: string, payload: Record<string, unknown>) => {
    await apiFetch(`/api/saas/loyalty/programs/${id}`, { method: 'PATCH', body: payload });
  },
  remove: async (id: string) => {
    await apiFetch(`/api/saas/loyalty/programs/${id}`, { method: 'DELETE' });
  },
  setPublic: async (id: string, isActive: boolean) => {
    await apiFetch(`/api/saas/loyalty/programs/${id}`, { method: 'PATCH', body: { isActive } });
  },
  isPublic: (p: any) => p.isActive === true,
  publicUrl: (p: any) => p.qrCodeUrl ?? null,
  toForm: (p: any) => p ? {
    programName: p.programName ?? '', programTagline: p.programTagline ?? '',
    pointsPerRupee: p.pointsPerRupee ?? 1, rupeePerPoint: p.rupeePerPoint ?? 100,
    welcomePoints: p.welcomePoints ?? 0, tierBronzeThreshold: p.tierBronzeThreshold ?? 0,
    tierSilverThreshold: p.tierSilverThreshold ?? 500, tierGoldThreshold: p.tierGoldThreshold ?? 1500,
    tierPlatinumThreshold: p.tierPlatinumThreshold ?? 5000,
  } : {
    programName: '', programTagline: '', pointsPerRupee: 1, rupeePerPoint: 100,
    welcomePoints: 0, tierBronzeThreshold: 0, tierSilverThreshold: 500, tierGoldThreshold: 1500, tierPlatinumThreshold: 5000,
  },
  fromForm: (form: Record<string, unknown>) => ({
    programName: String(form.programName ?? '').trim(),
    programTagline: String(form.programTagline ?? '').trim(),
    pointsPerRupee: Math.max(1, Number(form.pointsPerRupee) || 1),
    rupeePerPoint: Math.max(1, Number(form.rupeePerPoint) || 100),
    welcomePoints: Math.max(0, Number(form.welcomePoints) || 0),
    tierBronzeThreshold: Math.max(0, Number(form.tierBronzeThreshold) || 0),
    tierSilverThreshold: Math.max(0, Number(form.tierSilverThreshold) || 0),
    tierGoldThreshold: Math.max(0, Number(form.tierGoldThreshold) || 0),
    tierPlatinumThreshold: Math.max(0, Number(form.tierPlatinumThreshold) || 0),
  }),
  fields: [
    { name: 'programName', label: 'Program name', required: true },
    { name: 'programTagline', label: 'Tagline', type: 'textarea' },
    { name: 'pointsPerRupee', label: 'Points per ₹1', type: 'number', min: 1 },
    { name: 'rupeePerPoint', label: '₹ per point', type: 'number', min: 1 },
    { name: 'welcomePoints', label: 'Welcome points', type: 'number', min: 0 },
    { name: 'tierBronzeThreshold', label: 'Bronze threshold (points)', type: 'number', min: 0 },
    { name: 'tierSilverThreshold', label: 'Silver threshold (points)', type: 'number', min: 0 },
    { name: 'tierGoldThreshold', label: 'Gold threshold (points)', type: 'number', min: 0 },
    { name: 'tierPlatinumThreshold', label: 'Platinum threshold (points)', type: 'number', min: 0 },
  ],
  renderPreview: (d: any) => <LoyaltyPreview program={d} />,
  missingMessage: (d: any) => (!d.programName ? 'Add a program name to preview this loyalty program.' : null),
  itemTitle: (p: any) => p.programName || 'Untitled program',
  itemSubtitle: (p: any) => `${p.pointsPerRupee ?? 1} pts/₹ · ₹${p.rupeePerPoint ?? 100}/pt`,
};

export const restaurantProfileConfig: CrudConfig<any> = {
  title: 'Restaurant Menu',
  subtitle: 'Set up your restaurant profile and public menu, then share your QR link.',
  emptyMessage: 'No restaurant yet. Create one to start building your public menu.',
  fetchList: async () => {
    const r = await apiFetch<{ restaurants: any[] }>('/api/saas/restaurant');
    return r.restaurants ?? [];
  },
  fetchDetail: async (id: string) => {
    const [rr, mm] = await Promise.all([
      apiFetch<{ restaurant: any }>(`/api/saas/restaurant/${id}`),
      apiFetch<{ categories: RestaurantMenuCategory[]; items: RestaurantMenuItem[] }>(`/api/saas/restaurant/${id}/menu`),
    ]);
    return { restaurant: rr.restaurant, categories: mm.categories ?? [], items: mm.items ?? [] };
  },
  create: async (payload: Record<string, unknown>) => {
    const r = await apiFetch<{ restaurantId: string }>('/api/saas/restaurant', { method: 'POST', body: payload });
    return { id: r.restaurantId };
  },
  update: async (id: string, payload: Record<string, unknown>) => {
    await apiFetch(`/api/saas/restaurant/${id}`, { method: 'PATCH', body: payload });
  },
  remove: async (id: string) => {
    await apiFetch(`/api/saas/restaurant/${id}`, { method: 'DELETE' });
  },
  setPublic: async (id: string, isActive: boolean) => {
    await apiFetch(`/api/saas/restaurant/${id}`, { method: 'PATCH', body: { isActive } });
  },
  isPublic: (r: any) => r.isActive === true,
  publicUrl: (r: any) => r.qrCodeUrl ?? null,
  toForm: (r: any) => r ? {
    restaurantName: r.restaurantName ?? '', tagline: r.tagline ?? '', description: r.description ?? '',
    phone: r.phone ?? '', email: r.email ?? '', address: r.address ?? '', city: r.city ?? '',
    cuisineType: r.cuisineType ?? '', tableCount: r.tableCount ?? 1,
    brandPrimaryColor: r.brandPrimaryColor || '#0D0D13', brandAccentColor: r.brandAccentColor || '#D4AF37',
    allowOnlineOrdering: r.allowOnlineOrdering !== false, allowTableBooking: r.allowTableBooking === true,
  } : {
    restaurantName: '', tagline: '', description: '', phone: '', email: '', address: '', city: '',
    cuisineType: '', tableCount: 1, brandPrimaryColor: '#0D0D13', brandAccentColor: '#D4AF37',
    allowOnlineOrdering: true, allowTableBooking: false,
  },
  fromForm: (form: Record<string, unknown>) => ({
    restaurantName: String(form.restaurantName ?? '').trim(),
    tagline: String(form.tagline ?? '').trim(),
    description: String(form.description ?? '').trim(),
    phone: String(form.phone ?? '').trim(),
    email: String(form.email ?? '').trim(),
    address: String(form.address ?? '').trim(),
    city: String(form.city ?? '').trim(),
    cuisineType: String(form.cuisineType ?? '').trim(),
    tableCount: Math.max(1, Number(form.tableCount) || 1),
    brandPrimaryColor: String(form.brandPrimaryColor ?? '#0D0D13'),
    brandAccentColor: String(form.brandAccentColor ?? '#D4AF37'),
    allowOnlineOrdering: Boolean(form.allowOnlineOrdering),
    allowTableBooking: Boolean(form.allowTableBooking),
  }),
  fields: [
    { name: 'restaurantName', label: 'Restaurant name', required: true },
    { name: 'phone', label: 'Phone', type: 'tel', required: true },
    { name: 'tagline', label: 'Tagline', type: 'textarea' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'address', label: 'Address', type: 'textarea' },
    { name: 'city', label: 'City' },
    { name: 'cuisineType', label: 'Cuisine type' },
    { name: 'tableCount', label: 'Table count', type: 'number', min: 1 },
    { name: 'brandPrimaryColor', label: 'Primary color', type: 'color' },
    { name: 'brandAccentColor', label: 'Accent color', type: 'color' },
    { name: 'allowOnlineOrdering', label: 'Allow online ordering', type: 'checkbox' },
    { name: 'allowTableBooking', label: 'Allow table booking', type: 'checkbox' },
  ],
  renderPreview: (d: any) => <RestaurantPreview restaurant={d.restaurant} categories={d.categories} items={d.items} />,
  missingMessage: (d: any) => (!d.restaurant?.restaurantName || (!d.restaurant?.phone && !d.restaurant?.address))
    ? 'Add a restaurant name and at least one contact or address to preview this menu.'
    : null,
  itemTitle: (r: any) => r.restaurantName || 'Untitled restaurant',
  itemSubtitle: (r: any) => [r.cuisineType, r.city].filter(Boolean).join(' · ') || r.phone || '',
};

// ------------------------- Restaurant menu (categories + items) -------------------------
export function RestaurantMenuManager({ restaurantId, onChanged }: { restaurantId: string; onChanged?: () => void }) {
  const [categories, setCategories] = useState<RestaurantMenuCategory[]>([]);
  const [items, setItems] = useState<RestaurantMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [catForm, setCatForm] = useState<{ id?: string; name: string } | null>(null);
  const [itemForm, setItemForm] = useState<{ id?: string; categoryId: string; itemName: string; price: string; description: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const r = await apiFetch<{ categories: RestaurantMenuCategory[]; items: RestaurantMenuItem[] }>(`/api/saas/restaurant/${restaurantId}/menu`);
      setCategories(r.categories ?? []); setItems(r.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load menu.');
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => { load(); }, [load]);

  const flash = (msg: string) => { setNotice(msg); window.setTimeout(() => setNotice(null), 4000); };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm) return;
    const name = catForm.name.trim();
    if (!name) { setError('Category name is required.'); return; }
    if (busy) return;
    setBusy(true);
    try {
      if (catForm.id) {
        await apiFetch(`/api/saas/restaurant/${restaurantId}/categories/${catForm.id}`, { method: 'PATCH', body: { categoryName: name } });
      } else {
        await apiFetch(`/api/saas/restaurant/${restaurantId}/categories`, { method: 'POST', body: { categoryName: name } });
      }
      setCatForm(null); flash('Category saved.'); await load(); onChanged?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Save failed.'); }
    finally { setBusy(false); }
  };

  const deleteCategory = async (id: string) => {
    if (busy) return;
    if (!window.confirm('Delete this category and its items? This cannot be undone.')) return;
    setBusy(true);
    try {
      await apiFetch(`/api/saas/restaurant/${restaurantId}/categories/${id}`, { method: 'DELETE' });
      flash('Category deleted.'); await load(); onChanged?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Delete failed.'); }
    finally { setBusy(false); }
  };

  const saveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm) return;
    if (!itemForm.categoryId) { setError('Select a category.'); return; }
    if (!itemForm.itemName.trim()) { setError('Item name is required.'); return; }
    if (busy) return;
    setBusy(true);
    const payload = {
      categoryId: itemForm.categoryId,
      itemName: itemForm.itemName.trim(),
      itemDescription: itemForm.description.trim(),
      price: Math.max(0, Number(itemForm.price) || 0),
    };
    try {
      if (itemForm.id) {
        await apiFetch(`/api/saas/restaurant/${restaurantId}/menu/${itemForm.id}`, { method: 'PATCH', body: payload });
      } else {
        await apiFetch(`/api/saas/restaurant/${restaurantId}/menu`, { method: 'POST', body: payload });
      }
      setItemForm(null); flash('Menu item saved.'); await load(); onChanged?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Save failed.'); }
    finally { setBusy(false); }
  };

  const deleteItem = async (id: string) => {
    if (busy) return;
    if (!window.confirm('Delete this menu item?')) return;
    setBusy(true);
    try {
      await apiFetch(`/api/saas/restaurant/${restaurantId}/menu/${id}`, { method: 'DELETE' });
      flash('Menu item deleted.'); await load(); onChanged?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Delete failed.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-white">Menu items &amp; categories</h3>
        <button type="button" onClick={load} disabled={loading} className="rounded border border-[#2A2A38] bg-[#12121A] px-3 py-1 text-xs text-[#D5D5E2] hover:text-white disabled:opacity-50">
          {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Refresh'}
        </button>
      </div>

      {notice ? <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-2 text-sm text-emerald-900"><CheckCircle2 className="w-4 h-4" />{notice}</div> : null}
      {error ? <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-2 text-sm text-red-900"><AlertCircle className="w-4 h-4 mt-0.5" />{error}</div> : null}

      {/* Categories */}
      <section className="space-y-2 rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-4">
        <h4 className="text-sm font-semibold text-white">Categories</h4>
        <form onSubmit={saveCategory} className="flex flex-wrap items-center gap-2">
          <input
            value={catForm?.name ?? ''}
            onChange={(e) => setCatForm({ id: catForm?.id, name: e.target.value })}
            placeholder={catForm?.id ? 'Rename category' : 'New category name'}
            className="flex-1 min-w-[180px] rounded-md border border-[#2A2A38] bg-[#060609] px-3 py-2 text-sm text-white focus:border-[#DFBA5A] focus:outline-none"
          />
          <button type="submit" disabled={busy} className="flex items-center gap-1 rounded-md bg-[#DFBA5A] px-3 py-2 text-sm font-semibold text-[#060609] disabled:opacity-50">
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />} {catForm?.id ? 'Update' : 'Add'}
          </button>
          {catForm?.id ? <button type="button" onClick={() => setCatForm(null)} disabled={busy} className="rounded border border-[#2A2A38] px-3 py-2 text-sm text-[#D5D5E2]">Cancel</button> : null}
        </form>
        {loading ? <p className="text-xs text-[#8E8EA2]">Loading…</p> :
          categories.length === 0 ? <p className="text-xs text-[#8E8EA2]">No categories yet.</p> :
          <ul className="divide-y divide-[#1e1e2c]">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                <span className="text-sm text-[#D5D5E2]">{c.name}</span>
                <span className="flex gap-1">
                  <button type="button" onClick={() => setCatForm({ id: c.id, name: c.name })} disabled={busy} className="rounded border border-[#2A2A38] px-2 py-0.5 text-xs text-[#D5D5E2] hover:text-white disabled:opacity-50"><Pencil className="w-3 h-3" /></button>
                  <button type="button" onClick={() => deleteCategory(c.id)} disabled={busy} className="rounded border border-red-300 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="w-3 h-3" /></button>
                </span>
              </li>
            ))}
          </ul>
        }
      </section>

      {/* Items */}
      <section className="space-y-2 rounded-xl border border-[#1e1e2c] bg-[#0a0a10]/50 p-4">
        <h4 className="text-sm font-semibold text-white">Items</h4>
        <form onSubmit={saveItem} className="grid grid-cols-1 gap-2 sm:grid-cols-6">
          <select value={itemForm?.categoryId ?? ''} onChange={(e) => setItemForm({ ...itemForm, categoryId: e.target.value } as any)} className="rounded-md border border-[#2A2A38] bg-[#060609] px-2 py-2 text-sm text-white sm:col-span-2">
            <option value="">Select category…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input value={itemForm?.itemName ?? ''} onChange={(e) => setItemForm({ ...itemForm, itemName: e.target.value } as any)} placeholder="Item name" className="rounded-md border border-[#2A2A38] bg-[#060609] px-2 py-2 text-sm text-white sm:col-span-2" />
          <input value={itemForm?.price ?? ''} onChange={(e) => setItemForm({ ...itemForm, price: e.target.value } as any)} placeholder="Price ₹" type="number" min={0} className="rounded-md border border-[#2A2A38] bg-[#060609] px-2 py-2 text-sm text-white" />
          <input value={itemForm?.description ?? ''} onChange={(e) => setItemForm({ ...itemForm, description: e.target.value } as any)} placeholder="Description (optional)" className="rounded-md border border-[#2A2A38] bg-[#060609] px-2 py-2 text-sm text-white sm:col-span-3" />
          <div className="flex gap-2 sm:col-span-6">
            <button type="submit" disabled={busy} className="flex flex-1 items-center justify-center gap-1 rounded-md bg-[#DFBA5A] px-3 py-2 text-sm font-semibold text-[#060609] disabled:opacity-50">
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />} {itemForm?.id ? 'Update item' : 'Add item'}
            </button>
            {itemForm?.id ? <button type="button" onClick={() => setItemForm(null)} disabled={busy} className="rounded border border-[#2A2A38] px-3 py-2 text-sm text-[#D5D5E2]">Cancel</button> : null}
          </div>
        </form>
        {loading ? <p className="text-xs text-[#8E8EA2]">Loading…</p> :
          items.length === 0 ? <p className="text-xs text-[#8E8EA2]">No items yet.</p> :
          <ul className="divide-y divide-[#1e1e2c]">
            {items.map((it) => {
              const cat = categories.find((c) => c.id === it.categoryId);
              return (
                <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-sm text-[#D5D5E2]">
                    <span className="font-medium">{it.itemName}</span>
                    <span className="ml-2 text-xs text-[#8E8EA2]">{cat?.name ?? '—'} · ₹{it.price}{it.isVeg ? ' · Veg' : ''}{it.isSpicy ? ' · Spicy' : ''}</span>
                  </span>
                  <span className="flex gap-1">
                    <button type="button" onClick={() => setItemForm({ id: it.id, categoryId: it.categoryId ?? '', itemName: it.itemName, price: String(it.price ?? 0), description: it.itemDescription ?? '' })} disabled={busy} className="rounded border border-[#2A2A38] px-2 py-0.5 text-xs text-[#D5D5E2] hover:text-white disabled:opacity-50"><Pencil className="w-3 h-3" /></button>
                    <button type="button" onClick={() => deleteItem(it.id)} disabled={busy} className="rounded border border-red-300 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="w-3 h-3" /></button>
                  </span>
                </li>
              );
            })}
          </ul>
        }
      </section>
    </div>
  );
}
