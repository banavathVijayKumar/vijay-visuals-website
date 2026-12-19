import { describe, it, expect } from 'vitest';
import { daysRemaining, isExpired } from '../functions/api/_saasEntitlements';

describe('SaaS entitlement helpers', () => {
  it('calculates 7-day trial remaining days', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const expiry = '2026-01-08T00:00:00Z';
    expect(daysRemaining(expiry, start)).toBe(7);
    expect(daysRemaining(expiry, new Date('2026-01-07T00:00:00Z'))).toBe(1);
  });

  it('marks exact expiry as expired (fail closed)', () => {
    const expiry = '2026-01-08T00:00:00Z';
    expect(isExpired(expiry, new Date('2026-01-08T00:00:00Z'))).toBe(true);
    expect(isExpired(expiry, new Date('2026-01-08T00:00:01Z'))).toBe(true);
    expect(isExpired(expiry, new Date('2026-01-07T23:59:59Z'))).toBe(false);
  });

  it('treats missing expiry as expired', () => {
    expect(isExpired(null)).toBe(true);
    expect(daysRemaining(null)).toBeNull();
  });
});
