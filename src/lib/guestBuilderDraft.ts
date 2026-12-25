// ============================================================================
// VIJAY VISUALS — VERSIONED GUEST WEBSITE BUILDER DRAFT STORAGE
// Preserves guest edits in localStorage across reloads without ever touching
// server storage, bypassing authentication, or overwriting authenticated tenants.
// ============================================================================

export const GUEST_BUILDER_DRAFT_STORAGE_KEY = 'vv_guest_builder_draft_v1';
export const GUEST_BUILDER_DRAFT_VERSION = 1;
export const LEGACY_GUEST_DRAFT_KEYS = ['vv_builder_draft_new'] as const;
const MAX_GUEST_DRAFT_BYTES = 160_000;

export interface GuestBuilderDraft {
  version: typeof GUEST_BUILDER_DRAFT_VERSION;
  savedAt: string;
  templateId: string;
  templateName: string;
  templateFeatures: string[];
  category: string;
  name: string;
  slug: string;
  tagline: string;
  heroHeadline: string;
  heroSubheadline: string;
  ctaText: string;
  description: string;
  logoText: string;
  primaryColor: string;
  accentColor: string;
  fontFamily: string;
  phone: string;
  whatsapp: string;
  address: string;
  mapLocation: string;
  businessHours: string;
  seoTitle: string;
  seoDescription: string;
  currency: string;
  language: 'en' | 'te' | 'hi';
}

export type GuestBuilderDraftInput = Omit<GuestBuilderDraft, 'version' | 'savedAt'>;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function cleanString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLen);
}

function cleanColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9A-Fa-f]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function cleanLanguage(value: unknown): 'en' | 'te' | 'hi' {
  return value === 'te' || value === 'hi' ? value : 'en';
}

function cleanFeatures(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 20);
}

/**
 * Validates and normalizes a serialized guest builder draft.
 * Returns null for malformed JSON, outdated versions, oversized payloads,
 * or records lacking valid template/business identifiers.
 */
export function parseGuestBuilderDraft(raw: string | null): GuestBuilderDraft | null {
  if (!raw || typeof raw !== 'string') return null;
  if (raw.length > MAX_GUEST_DRAFT_BYTES) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== GUEST_BUILDER_DRAFT_VERSION) return null;

  const templateId = cleanString(obj.templateId, 80).trim();
  const name = cleanString(obj.name, 140);
  if (!templateId || !name.trim()) return null;

  const savedAtRaw = cleanString(obj.savedAt, 64);
  const savedAt =
    savedAtRaw && !Number.isNaN(Date.parse(savedAtRaw))
      ? savedAtRaw
      : new Date().toISOString();

  return {
    version: GUEST_BUILDER_DRAFT_VERSION,
    savedAt,
    templateId,
    templateName: cleanString(obj.templateName, 140),
    templateFeatures: cleanFeatures(obj.templateFeatures),
    category: cleanString(obj.category, 80, 'General Business'),
    name,
    slug: cleanString(obj.slug, 80),
    tagline: cleanString(obj.tagline, 240),
    heroHeadline: cleanString(obj.heroHeadline, 200),
    heroSubheadline: cleanString(obj.heroSubheadline, 400),
    ctaText: cleanString(obj.ctaText, 80, 'Explore Collection'),
    description: cleanString(obj.description, 2000),
    logoText: cleanString(obj.logoText, 10, 'VV'),
    primaryColor: cleanColor(obj.primaryColor, '#D4AF37'),
    accentColor: cleanColor(obj.accentColor, '#0D0D12'),
    fontFamily: cleanString(obj.fontFamily, 80, 'Cinzel'),
    phone: cleanString(obj.phone, 40),
    whatsapp: cleanString(obj.whatsapp, 30),
    address: cleanString(obj.address, 400),
    mapLocation: cleanString(obj.mapLocation, 500),
    businessHours: cleanString(obj.businessHours, 200),
    seoTitle: cleanString(obj.seoTitle, 160),
    seoDescription: cleanString(obj.seoDescription, 400),
    currency: cleanString(obj.currency, 8, 'INR') || 'INR',
    language: cleanLanguage(obj.language),
  };
}

export function loadGuestBuilderDraft(storage: StorageLike | null = getDefaultStorage()): GuestBuilderDraft | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(GUEST_BUILDER_DRAFT_STORAGE_KEY);
    const parsed = parseGuestBuilderDraft(raw);
    if (!parsed && raw !== null) {
      storage.removeItem(GUEST_BUILDER_DRAFT_STORAGE_KEY);
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveGuestBuilderDraft(
  input: GuestBuilderDraftInput,
  storage: StorageLike | null = getDefaultStorage()
): GuestBuilderDraft | null {
  if (!storage) return null;
  const record: GuestBuilderDraft = {
    version: GUEST_BUILDER_DRAFT_VERSION,
    savedAt: new Date().toISOString(),
    templateId: cleanString(input.templateId, 80).trim() || 'clothing-store',
    templateName: cleanString(input.templateName, 140),
    templateFeatures: cleanFeatures(input.templateFeatures),
    category: cleanString(input.category, 80, 'General Business'),
    name: cleanString(input.name, 140),
    slug: cleanString(input.slug, 80),
    tagline: cleanString(input.tagline, 240),
    heroHeadline: cleanString(input.heroHeadline, 200),
    heroSubheadline: cleanString(input.heroSubheadline, 400),
    ctaText: cleanString(input.ctaText, 80, 'Explore Collection'),
    description: cleanString(input.description, 2000),
    logoText: cleanString(input.logoText, 10, 'VV'),
    primaryColor: cleanColor(input.primaryColor, '#D4AF37'),
    accentColor: cleanColor(input.accentColor, '#0D0D12'),
    fontFamily: cleanString(input.fontFamily, 80, 'Cinzel'),
    phone: cleanString(input.phone, 40),
    whatsapp: cleanString(input.whatsapp, 30),
    address: cleanString(input.address, 400),
    mapLocation: cleanString(input.mapLocation, 500),
    businessHours: cleanString(input.businessHours, 200),
    seoTitle: cleanString(input.seoTitle, 160),
    seoDescription: cleanString(input.seoDescription, 400),
    currency: cleanString(input.currency, 8, 'INR') || 'INR',
    language: cleanLanguage(input.language),
  };

  try {
    const serialized = JSON.stringify(record);
    if (serialized.length > MAX_GUEST_DRAFT_BYTES) return null;
    storage.setItem(GUEST_BUILDER_DRAFT_STORAGE_KEY, serialized);
    return record;
  } catch {
    return null;
  }
}

export function clearGuestBuilderDraft(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(GUEST_BUILDER_DRAFT_STORAGE_KEY);
    for (const legacyKey of LEGACY_GUEST_DRAFT_KEYS) {
      storage.removeItem(legacyKey);
    }
  } catch {
    // ignore storage quota/privacy mode failures
  }
}

/** Guest drafts auto-restore only when unauthenticated and no fresh template seed is active. */
export function canAutoRestoreGuestDraft(params: {
  profilePresent: boolean;
  editingTenantId: number | null;
  hasTemplateSeed: boolean;
}): boolean {
  return !params.profilePresent && params.editingTenantId === null && !params.hasTemplateSeed;
}

/** After sign-in, a valid guest draft is offered for explicit import rather than auto-overwriting. */
export function shouldOfferGuestDraftImport(params: {
  profilePresent: boolean;
  guestDraft: GuestBuilderDraft | null;
  alreadyImportedOrDismissed: boolean;
}): boolean {
  return params.profilePresent && params.guestDraft !== null && !params.alreadyImportedOrDismissed;
}
