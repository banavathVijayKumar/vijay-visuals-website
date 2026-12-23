import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
vi.mock('../src/lib/api', () => ({ apiFetch: vi.fn() }));
import { __demoBookingValidation } from '../functions/api/saas/demo-bookings';
import {
  PublicDemoBooking,
  getLocalTodayDate,
  isValidCalendarDate,
  isValidTime,
  validateDemoBookingForm,
  type DemoBookingForm,
} from '../src/components/public/PublicDemoBooking';

const {
  getTodayInDemoTimezone,
  isValidCalendarDate,
  validatePreferredDate,
  isValidTime,
  validatePreferredTime,
} = __demoBookingValidation;

describe('Demo booking date/time validation (server-side, Asia/Kolkata policy)', () => {
  it('accepts a valid future date', () => {
    expect(validatePreferredDate('2026-12-20', new Date('2026-12-19T10:00:00Z'))).toBeNull();
  });

  it('accepts today in IST', () => {
    expect(getTodayInDemoTimezone(new Date('2026-12-19T10:00:00Z'))).toBe('2026-12-19');
    expect(validatePreferredDate('2026-12-19', new Date('2026-12-19T10:00:00Z'))).toBeNull();
  });

  it('rejects a past date', () => {
    expect(validatePreferredDate('2026-12-18', new Date('2026-12-19T10:00:00Z'))).toMatch(/past/i);
  });

  it('rejects impossible calendar dates', () => {
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(validatePreferredDate('2026-02-30', new Date('2026-12-19T10:00:00Z'))).toMatch(/valid/i);
    expect(validatePreferredDate('2026-13-01', new Date('2026-12-19T10:00:00Z'))).toMatch(/valid/i);
    expect(validatePreferredDate('2026-00-10', new Date('2026-12-19T10:00:00Z'))).toMatch(/valid/i);
    expect(validatePreferredDate('2026-04-31', new Date('2026-12-19T10:00:00Z'))).toMatch(/valid/i);
  });

  it('rejects empty/malformed dates', () => {
    expect(validatePreferredDate('', new Date('2026-12-19T10:00:00Z'))).toMatch(/select/i);
    expect(validatePreferredDate('2026-2-1', new Date('2026-12-19T10:00:00Z'))).toMatch(/valid/i);
    expect(validatePreferredDate('01-02-2026', new Date('2026-12-19T10:00:00Z'))).toMatch(/valid/i);
  });

  it('accepts valid 24-hour times and rejects invalid times', () => {
    for (const t of ['00:00', '09:30', '23:59', '10:00']) expect(isValidTime(t)).toBe(true);
    for (const t of ['24:00', '25:90', '9:30', '9pm', '10:00 AM', '10:00:00', 'ab:cd', '']) expect(isValidTime(t)).toBe(false);
    expect(validatePreferredTime('10:30')).toBeNull();
    expect(validatePreferredTime('25:90')).toMatch(/valid/i);
    expect(validatePreferredTime('')).toMatch(/select/i);
  });

it('uses Asia/Kolkata for the past-date boundary (not server UTC day)', () => {
    // 2026-12-19 00:30:00Z is 2026-12-19 06:00:00 IST => 2026-12-18 is past in IST.
    const now = new Date('2026-12-19T00:30:00Z');
    expect(getTodayInDemoTimezone(now)).toBe('2026-12-19');
    expect(validatePreferredDate('2026-12-18', now)).toMatch(/past/i);

    // 2026-12-18 20:30:00Z is 2026-12-19 02:00:00 IST => 2026-12-19 is today in IST
    // even though it is still "tomorrow" relative to UTC day.
    const nowUtcPrevDay = new Date('2026-12-18T20:30:00Z');
    expect(getTodayInDemoTimezone(nowUtcPrevDay)).toBe('2026-12-19');
    expect(validatePreferredDate('2026-12-19', nowUtcPrevDay)).toBeNull();
  });
});

describe('Demo booking date/time validation (client-side, visitor-local policy)', () => {
  const todayIso = '2026-12-19';

  const validForm = (overrides: Partial<DemoBookingForm> = {}) => ({
    fullName: 'Test User',
    phoneNumber: '+919876543210',
    emailAddress: 'test@example.com',
    currentProfession: 'Engineer',
    startingBudget: '$50k',
    productInterests: ['vcard'],
    preferredDate: '2026-12-20',
    preferredTime: '14:00',
    consentGiven: true,
    ...overrides,
  });

  it('accepts a valid future date and 24-hour time', () => {
    expect(validateDemoBookingForm(validForm(), todayIso)).toEqual({});
  });

  it('accepts today', () => {
    expect(validateDemoBookingForm(validForm({ preferredDate: todayIso }), todayIso)).toEqual({});
  });

  it('rejects a past date', () => {
    expect(validateDemoBookingForm(validForm({ preferredDate: '2026-12-18' }), todayIso)).toMatchObject({
      preferredDate: 'Preferred date cannot be in the past.',
    });
  });

  it('rejects impossible calendar dates and malformed dates', () => {
    for (const preferredDate of ['2026-02-30', '2026-13-01', '2026-04-31', '2026-2-1', '01-02-2026']) {
      expect(validateDemoBookingForm(validForm({ preferredDate }), todayIso)).toMatchObject({
        preferredDate: 'Please enter a valid preferred date.',
      });
    }
  });

  it('rejects empty date and time with field-specific errors', () => {
    expect(validateDemoBookingForm(validForm({ preferredDate: '' }), todayIso)).toMatchObject({
      preferredDate: 'Please select a preferred date.',
    });
    expect(validateDemoBookingForm(validForm({ preferredTime: '' }), todayIso)).toMatchObject({
      preferredTime: 'Please select a preferred time.',
    });
  });

  it('rejects invalid and non-24-hour time formats', () => {
    for (const preferredTime of ['24:00', '25:90', '9:30', '9pm', '10:00 AM', '10:00:00', 'ab:cd']) {
      expect(validateDemoBookingForm(validForm({ preferredTime }), todayIso)).toMatchObject({
        preferredTime: 'Please enter a valid time (HH:mm, 24-hour).',
      });
    }
  });

  it('exports working calendar/time predicates', () => {
    expect(isValidCalendarDate('2026-12-20')).toBe(true);
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidTime('14:00')).toBe(true);
    expect(isValidTime('9:00')).toBe(false);
    expect(getLocalTodayDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('renders the date input minimum equal to the visitor-local today', () => {
    const html = renderToStaticMarkup(createElement(PublicDemoBooking));
    const minMatch = /type="date" min="([^"]+)"/.exec(html);
    expect(minMatch).not.toBeNull();
    expect(minMatch?.[1]).toBe(getLocalTodayDate());
  });
});
