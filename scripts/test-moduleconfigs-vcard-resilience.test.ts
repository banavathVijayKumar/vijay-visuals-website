// ============================================================================
// VIJAY VISUALS — VCard MODULECONFIGS REGRESSION TESTS
// Verifies vcardConfig.create returns full data including nfcUrl from the API
// response, and that publicUrl correctly resolves the public V-Card link.
// Regression for: V-Card public link not visible / Copy Link not working.
// Root causes:
//   - create() discarded nfcUrl/qrCodeUrl from API response
//   - nfcUrl domain hardcoded to production instead of request origin
// ============================================================================

// Mock apiFetch BEFORE importing moduleConfigs (moduleConfigs imports ../lib/api
// which pulls in supabase/saasServices that access localStorage at module load).
const mockApiFetch = vi.hoisted(() => vi.fn());

vi.mock('../src/lib/api', () => ({
  apiFetch: mockApiFetch,
}));

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { vcardConfig } from '../src/components/saas/moduleConfigs';

const MOCK_VCARD_RESPONSE = {
  vcard: {
    id: 'vcard_abc123def456',
    nfcUrl: 'https://preview.vijay-visuals-site.pages.dev/vcard/vcard_abc123def456',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=https%3A%2F%2Fpreview.vijay-visuals-site.pages.dev%2Fvcard%2Fvcard_abc123def456',
    businessName: 'Acme Corp',
  },
  message: 'V-Card created successfully.',
};

beforeEach(() => {
  vi.restoreAllMocks();
  mockApiFetch.mockReset();
});

describe('vcardConfig.create returns full API data', () => {
  it('returns id, nfcUrl, qrCodeUrl, and businessName from API response', async () => {
    mockApiFetch.mockResolvedValue(MOCK_VCARD_RESPONSE);

    const result = await vcardConfig.create({ businessName: 'Acme Corp', email: 'jane@acme.com', phone: '1234567890', firstName: 'Jane', lastName: 'Doe' });

    expect(mockApiFetch).toHaveBeenCalledTimes(1);
    expect(result.id).toBe('vcard_abc123def456');
    expect(result.nfcUrl).toBe('https://preview.vijay-visuals-site.pages.dev/vcard/vcard_abc123def456');
    expect(result.qrCodeUrl).toContain('api.qrserver.com');
    expect(result.businessName).toBe('Acme Corp');
  });

  it('throws when API create fails', async () => {
    mockApiFetch.mockRejectedValue(new Error('API error'));

    await expect(vcardConfig.create({ businessName: 'Acme Corp', email: 'jane@acme.com', phone: '1234567890', firstName: 'Jane', lastName: 'Doe' })).rejects.toThrow('API error');
  });
});

describe('vcardConfig.publicUrl resolves public link', () => {
  it('returns nfcUrl when present', () => {
    const item = { id: 'vcard_1', nfcUrl: 'https://preview.vijay-visuals-site.pages.dev/vcard/vcard_1', isPublic: true };
    expect(vcardConfig.publicUrl(item)).toBe('https://preview.vijay-visuals-site.pages.dev/vcard/vcard_1');
  });

  it('returns null when nfcUrl is null', () => {
    const item = { id: 'vcard_1', nfcUrl: null, isPublic: true };
    expect(vcardConfig.publicUrl(item)).toBeNull();
  });

  it('returns null when nfcUrl is undefined', () => {
    const item = { id: 'vcard_1', isPublic: true };
    expect(vcardConfig.publicUrl(item)).toBeNull();
  });

  it('returns empty string when nfcUrl is empty string (falsy, hides link in UI)', () => {
    const item = { id: 'vcard_1', nfcUrl: '', isPublic: true };
    expect(vcardConfig.publicUrl(item)).toBe('');
  });
});

describe('vcardConfig.isPublic', () => {
  it('returns true when isPublic is true', () => {
    expect(vcardConfig.isPublic({ isPublic: true })).toBe(true);
  });

  it('returns false when isPublic is false', () => {
    expect(vcardConfig.isPublic({ isPublic: false })).toBe(false);
  });

  it('returns false when isPublic is undefined', () => {
    expect(vcardConfig.isPublic({})).toBe(false);
  });
});
