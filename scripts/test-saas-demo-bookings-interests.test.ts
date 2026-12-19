// ============================================================================
// VIJAY VISUALS — SAAS DEMO BOOKINGS INTERESTS REGRESSION TEST
// Verifies Website Builder is excluded from customer-facing Demo Booking
// interest options in the dashboard preview. Backend PRODUCT_INTERESTS retains
// 'website-builder' for backward compatibility with existing records.
// Uses vitest with mocked apiFetch (no localStorage, no network, no D1).
// ============================================================================

import { describe, it, assert, vi, beforeAll } from 'vitest';

// Mock the API layer before importing the component that uses it.
const mockApiFetch = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/api', () => ({
  apiFetch: mockApiFetch,
}));

import { INTERESTS } from '../src/components/saas/DemoBookingsSection';

describe('SaaS Demo Bookings — Website Builder exclusion from customer interests', () => {
  it('does not include website-builder in customer-facing INTERESTS', () => {
    assert.isFalse(
      INTERESTS.includes('website-builder'),
      'website-builder must not appear in customer-facing Demo Booking interests',
    );
  });

  it('includes exactly the four supported customer modules', () => {
    assert.deepEqual(
      [...INTERESTS].sort(),
      ['ai-reviews', 'qr-loyalty', 'restaurant-menu', 'vcard'].sort(),
      'INTERESTS must contain only the four customer SaaS modules',
    );
  });

  it('has no duplicate entries', () => {
    const unique = new Set(INTERESTS);
    assert.strictEqual(unique.size, INTERESTS.length, 'INTERESTS must not contain duplicates');
  });

  it('has no empty entries', () => {
    for (const interest of INTERESTS) {
      assert.isTrue(interest.trim().length > 0, `Interest '${interest}' must not be empty`);
    }
  });
});
