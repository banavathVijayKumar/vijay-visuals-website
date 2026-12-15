import React from 'react';
import { ArrowRight, Building2, Mail, Phone, Play, ShieldCheck, Sparkles, User, Zap } from 'lucide-react';
import { Lang, getI18n, CONTACT_INFO } from '../data/content';
import founderPortrait from '../assets/images/founder_hero_portrait.png';

interface AboutUsPageProps {
  lang: Lang;
  onNavigate: (view: string) => void;
}

export function AboutUsPage({ lang, onNavigate }: AboutUsPageProps) {
  const t = getI18n(lang);

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Home</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">About Us</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-5xl mx-auto px-6 sm:px-8 py-12">
        {/* Company Story */}
        <section className="mb-16">
          <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-6">Our Story</h2>
          <p className="text-lg sm:text-xl text-[#B8B8C8] leading-relaxed mb-6">
            Vijay Visuals is built on the principle that every business deserves a professional,
            transparent online presence. We combine premium design with honest pricing — from free
            starter options to full e-commerce websites — with no hidden fees and no surprises.
          </p>
          <p className="text-lg sm:text-xl text-[#B8B8C8] leading-relaxed">
            Our marketplace approach lets you browse, compare, preview, and purchase website
            templates and packages with confidence. Every price is shown upfront, every payment
            is verified server-side, and every website remains a draft until you choose to publish.
          </p>
        </section>

        {/* Founder Section */}
        <section className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-12 overflow-hidden">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-12 sm:gap-16">
            <div className="flex-shrink-0 sm:w-1/2">
              <img
                src={founderPortrait}
                alt="Vijay Kumar — Founder & Creative Director"
                width={600}
                height={600}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover rounded-full border border-[#D4AF37]/30 shadow-[0_0_30px_rgba(212,175,55,0.25)]"
              />
            </div>
            <div className="flex-1 sm:w-1/2">
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-4">Founder</h2>
              <p className="text-lg sm:text-xl font-semibold text-white leading-tight mb-2">Vijay Kumar</p>
              <p className="text-sm sm:text-base text-[#ECC86A] font-medium mb-6">Founder &amp; Creative Director</p>
              <p className="text-sm text-[#B8B8C8] leading-relaxed mb-6">
                Vijay Kumar leads Vijay Visuals with a focus on transparency, quality, and
                customer empowerment. Under his direction, the platform has grown to offer 49
                templates — 13 Free and 36 Premium — across 16 business categories.
              </p>
            </div>
          </div>
        </section>

        {/* What We Believe */}
        <section className="mt-16">
          <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-6">What We Believe</h2>
          <div className="grid gap-6 sm:grid-cols-3">
            {[
              {
                title: 'Transparent Pricing',
                desc: 'Every template and package price is shown upfront. No hidden fees, no surprise charges.',
                icon: <Zap className="w-5 h-5 text-[#D4AF37]" />,
              },
              {
                title: 'Server-Verified Payments',
                desc: 'Razorpay Test Mode with server-side signature verification. Browser messages alone never activate purchases.',
                icon: <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />,
              },
              {
                title: 'You Control Publishing',
                desc: 'Your website stays a draft until you approve it. No auto-publishing, ever.',
                icon: <Play className="w-5 h-5 text-[#D4AF37]" />,
              },
            ].map((item, i) => (
              <div key={i} className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6">
                <div className="w-10 h-10 rounded-lg bg-[#1A1A26] flex items-center justify-center mb-4">{item.icon}</div>
                <h4 className="text-sm font-bold text-white mb-2">{item.title}</h4>
                <p className="text-xs text-[#8E8EA2] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Contact */}
        <section className="mt-16 rounded-xl border border-[#242433] bg-[#0A0A0F] p-8 sm:p-12">
          <h2 className="text-base font-bold text-white mb-6">Get in Touch</h2>
          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="text-[#B8B8C8] text-[10px] uppercase tracking-wider">Email</p>
                <p className="text-white">{CONTACT_INFO.email}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="text-[#B8B8C8] text-[10px] uppercase tracking-wider">Phone</p>
                <p className="text-white">{CONTACT_INFO.phone}</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
