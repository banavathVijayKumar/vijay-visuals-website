// ============================================================================
// VIJAY VISUALS — GUEST BUILDER DRAFT & DEMO CART ACCESSIBILITY REGRESSIONS
// Covers:
// 1. Versioned guest draft save, reload/restore, template & identity fields
// 2. Malformed, outdated, and oversized draft handling (safe fail-closed)
// 3. Authenticated user isolation (never overwrites auth tenants; explicit import)
// 4. Clearing rules (only on explicit discard or authenticated server save)
// 5. Demo Cart dialog semantics, focus management, Escape key, and ARIA labels
// ============================================================================

import { describe, it, expect, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('../src/lib/api', () => ({
  apiFetch: vi.fn(async () => ({ gst: { registrationStatus: 'NOT_REGISTERED', taxRatePercent: 0 } })),
}));

import {
  GUEST_BUILDER_DRAFT_STORAGE_KEY,
  GUEST_BUILDER_DRAFT_VERSION,
  LEGACY_GUEST_DRAFT_KEYS,
  canAutoRestoreGuestDraft,
  clearGuestBuilderDraft,
  loadGuestBuilderDraft,
  parseGuestBuilderDraft,
  saveGuestBuilderDraft,
  shouldOfferGuestDraftImport,
  type StorageLike,
} from '../src/lib/guestBuilderDraft';
import { TemplateDemoPage } from '../src/components/TemplateDemoPage';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

const SAMPLE_DRAFT_INPUT = {
  templateId: 'laundry-dry-cleaning',
  templateName: 'Dhobi Express Laundry & Dry Cleaning',
  templateFeatures: ['Express pickup', 'Garment tracker'],
  category: 'Laundry & Dry Cleaning',
  name: 'CleanWave Guest Laundry',
  slug: 'cleanwave-guest-laundry',
  tagline: '24-hour doorstep wash and fold',
  heroHeadline: 'Crisp Garments Every Day',
  heroSubheadline: 'Local guest preview draft',
  ctaText: 'Book Pickup',
  description: 'Independent local guest business draft.',
  logoText: 'CWL',
  primaryColor: '#D4AF37',
  accentColor: '#0D0D12',
  fontFamily: 'Cinzel',
  phone: '+91 90000 12345',
  whatsapp: '9000012345',
  address: 'Madhapur, Hyderabad',
  mapLocation: 'https://maps.google.com/?q=Hyderabad',
  businessHours: '8 AM - 9 PM',
  seoTitle: 'CleanWave Guest Laundry',
  seoDescription: 'Fast doorstep laundry',
  currency: 'INR',
  language: 'en' as const,
};

describe('Task 1 — Guest Website Builder Draft Persistence', () => {
  it('saves and restores a versioned guest draft preserving selected template and business identity', () => {
    const storage = createMemoryStorage();
    const saved = saveGuestBuilderDraft(SAMPLE_DRAFT_INPUT, storage);

    expect(saved).not.toBeNull();
    expect(storage.store.has(GUEST_BUILDER_DRAFT_STORAGE_KEY)).toBe(true);
    expect(saved?.version).toBe(GUEST_BUILDER_DRAFT_VERSION);

    // Simulate page reload / reopening /builder
    const restored = loadGuestBuilderDraft(storage);
    expect(restored).not.toBeNull();
    expect(restored?.templateId).toBe('laundry-dry-cleaning');
    expect(restored?.templateName).toBe('Dhobi Express Laundry & Dry Cleaning');
    expect(restored?.templateFeatures).toEqual(['Express pickup', 'Garment tracker']);
    expect(restored?.name).toBe('CleanWave Guest Laundry');
    expect(restored?.slug).toBe('cleanwave-guest-laundry');
    expect(restored?.tagline).toBe('24-hour doorstep wash and fold');
    expect(restored?.category).toBe('Laundry & Dry Cleaning');
    expect(restored?.whatsapp).toBe('9000012345');
  });

  it('rejects and cleans up malformed or outdated local drafts safely without throwing', () => {
    const malformed = createMemoryStorage({
      [GUEST_BUILDER_DRAFT_STORAGE_KEY]: '{not-valid-json',
    });
    expect(loadGuestBuilderDraft(malformed)).toBeNull();
    expect(malformed.store.has(GUEST_BUILDER_DRAFT_STORAGE_KEY)).toBe(false);

    const outdated = createMemoryStorage({
      [GUEST_BUILDER_DRAFT_STORAGE_KEY]: JSON.stringify({
        version: 0,
        templateId: 'laundry-dry-cleaning',
        name: 'Old Draft',
      }),
    });
    expect(loadGuestBuilderDraft(outdated)).toBeNull();
    expect(outdated.store.has(GUEST_BUILDER_DRAFT_STORAGE_KEY)).toBe(false);

    const unversioned = parseGuestBuilderDraft(
      JSON.stringify({ templateId: 'laundry-dry-cleaning', name: 'No Version' })
    );
    expect(unversioned).toBeNull();

    const oversized = parseGuestBuilderDraft('x'.repeat(200_000));
    expect(oversized).toBeNull();
  });

  it('isolates authenticated users from automatic guest draft overwrites and requires explicit import', () => {
    const storage = createMemoryStorage();
    const guestDraft = saveGuestBuilderDraft(SAMPLE_DRAFT_INPUT, storage);

    expect(
      canAutoRestoreGuestDraft({
        profilePresent: true,
        editingTenantId: 14,
        hasTemplateSeed: false,
      })
    ).toBe(false);

    expect(
      canAutoRestoreGuestDraft({
        profilePresent: true,
        editingTenantId: null,
        hasTemplateSeed: false,
      })
    ).toBe(false);

    expect(
      canAutoRestoreGuestDraft({
        profilePresent: false,
        editingTenantId: null,
        hasTemplateSeed: true,
      })
    ).toBe(false);

    expect(
      canAutoRestoreGuestDraft({
        profilePresent: false,
        editingTenantId: null,
        hasTemplateSeed: false,
      })
    ).toBe(true);

    expect(
      shouldOfferGuestDraftImport({
        profilePresent: true,
        guestDraft,
        alreadyImportedOrDismissed: false,
      })
    ).toBe(true);

    expect(
      shouldOfferGuestDraftImport({
        profilePresent: true,
        guestDraft,
        alreadyImportedOrDismissed: true,
      })
    ).toBe(false);
  });

  it('clears both versioned and legacy guest drafts only on explicit clear', () => {
    const storage = createMemoryStorage({
      [LEGACY_GUEST_DRAFT_KEYS[0]]: '{"name":"legacy"}',
    });
    saveGuestBuilderDraft(SAMPLE_DRAFT_INPUT, storage);
    expect(storage.store.size).toBe(2);

    clearGuestBuilderDraft(storage);
    expect(storage.store.size).toBe(0);
  });

  it('enforces auth boundaries and draft banners in WebsiteBuilder source', () => {
    const builderSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/WebsiteBuilder.tsx'),
      'utf8'
    );
    expect(builderSrc).toMatch(/if\s*\(!profile\)\s*\{\s*openAuthModal\('signin'\)/);
    expect(builderSrc).toContain('canAutoRestoreGuestDraft');
    expect(builderSrc).toContain('shouldOfferGuestDraftImport');
    expect(builderSrc).toContain('saveGuestBuilderDraft');
    expect(builderSrc).toContain('loadGuestBuilderDraft');
    expect(builderSrc).toContain('clearGuestBuilderDraft');
    expect(builderSrc).toContain('guest-builder-draft-banner');
    expect(builderSrc).toContain('import-guest-draft-button');
    expect(builderSrc).toContain('discard-guest-draft-button');
  });
});

describe('Task 2 — Demo Cart Accessibility', () => {
  it('renders accessible product add buttons and dialog trigger on TemplateDemoPage SSR', () => {
    const html = renderToStaticMarkup(
      <TemplateDemoPage
        slug="vogue-couture"
        onBack={() => {}}
        onReturnToSales={() => {}}
        onUseTemplate={() => {}}
      />
    );
    expect(html).toContain('View Cart (0)');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-label="Add ');
    expect(html).toContain('to cart"');
  });

  it('implements dialog semantics, Escape dismissal, focus management, and labeled controls in TemplateDemoPage', () => {
    const demoSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/TemplateDemoPage.tsx'),
      'utf8'
    );
    expect(demoSrc).toContain('role="dialog"');
    expect(demoSrc).toContain('aria-modal="true"');
    expect(demoSrc).toContain('aria-labelledby="demo-cart-title"');
    expect(demoSrc).toContain('id="demo-cart-title"');
    expect(demoSrc).toContain("if (event.key === 'Escape')");
    expect(demoSrc).toContain('cartCloseBtnRef.current?.focus()');
    expect(demoSrc).toContain('cartTriggerRef.current?.focus()');
    expect(demoSrc).toContain('aria-label="Close shopping cart"');
    expect(demoSrc).toContain('aria-label={`Decrease quantity for ${item.product.name}`}');
    expect(demoSrc).toContain('aria-label={`Increase quantity for ${item.product.name}`}');
    expect(demoSrc).toContain('aria-label={`Remove ${item.product.name} from cart`}');
    expect(demoSrc).toContain('aria-labelledby="demo-checkout-title"');
    expect(demoSrc).toContain('aria-label="Close simulated checkout"');
  });
});
