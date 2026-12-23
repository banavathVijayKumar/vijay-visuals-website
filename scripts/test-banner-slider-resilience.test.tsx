// ============================================================================
// VIJAY VISUALS — BANNER SLIDER REGRESSION TESTS (SSR)
// Verifies BannerSlider does not crash during RENDER when the `banners` prop
// supplies a non-array value — the production root cause of
// "TypeError: t.map is not a function" on the Platform Overview page.
//
// Uses react-dom/server renderToStaticMarkup (dependency-free, no jsdom/happy-
// dom required). The production crash is a render-time error, so SSR reproduces
// the exact render phase without a DOM container or async scheduler, which
// avoids the unhandled exceptions a manual DOM shim produced with React 19.
// ============================================================================

import { describe, it, expect, vi } from 'vitest';

// Mock apiFetch BEFORE importing BannerSlider (../lib/api pulls in supabase
// that accesses localStorage at module load).
const mockApiFetch = vi.hoisted(() => vi.fn());

vi.mock('../src/lib/api', () => ({
  apiFetch: mockApiFetch,
}));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BannerSlider } from '../src/components/BannerSlider';

const VALID_BANNER = {
  id: 1,
  title: 'Summer Sale',
  subtitle: 'Up to 50% off',
  imageUrl: '/banners/summer.jpg',
  ctaLabel: 'Shop Now',
  ctaHref: '/marketplace',
  isDraft: false,
};

const renderBannerSlider = (banners: unknown): string =>
  renderToStaticMarkup(<BannerSlider lang="en" banners={banners as never} fetchFromApi={false} />);

const VALID_BANNERS = [VALID_BANNER];

describe('BannerSlider resilience to non-array banners prop (SSR)', () => {
  it('renders valid banner array without crashing and includes content', () => {
    const html = renderBannerSlider(VALID_BANNERS);
    expect(html).toContain('Summer Sale');
  });

  it('renders empty array without crashing', () => {
    expect(() => renderBannerSlider([])).not.toThrow();
  });

  it('renders null without crashing', () => {
    expect(() => renderBannerSlider(null)).not.toThrow();
  });

  it('renders undefined without crashing', () => {
    expect(() => renderBannerSlider(undefined)).not.toThrow();
  });

  it('renders object without crashing', () => {
    expect(() => renderBannerSlider({})).not.toThrow();
  });

  it('renders string without crashing', () => {
    expect(() => renderBannerSlider('not-an-array')).not.toThrow();
  });

  it('renders number without crashing', () => {
    expect(() => renderBannerSlider(42)).not.toThrow();
  });

  it('renders boolean without crashing', () => {
    expect(() => renderBannerSlider(true)).not.toThrow();
  });
});