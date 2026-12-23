import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { HostingSection } from '../src/components/HostingSection';

function render(lang: 'en' | 'te' | 'hi'): string {
  return renderToStaticMarkup(
    React.createElement(HostingSection, { lang, onNavigate: () => undefined })
  );
}

describe('HostingSection', () => {
  it('renders the required hero, trial, plan and fair-use copy in English', () => {
    const html = render('en');
    expect(html).toContain('Launch Your Website. Grow Your Business.');
    expect(html).toContain('7-day free trial');
    expect(html).toContain('Unlimited Websites Hosting');
    expect(html).toContain('Unlimited (fair-use)');
    expect(html).toContain('On request');
  });

  it('does not publish invented prices', () => {
    const html = render('en');
    expect(html).not.toMatch(/₹\s?\d/);
  });

  it('renders Telugu and Hindi copies', () => {
    expect(render('te')).toContain('లాంచ్');
    expect(render('hi')).toContain('लॉन्च');
  });
});