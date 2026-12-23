import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Eye, Sparkles } from 'lucide-react';
import { Lang, getI18n } from '../data/content';
import { TEMPLATES_DATA } from '../lib/templatesData';
import { getTemplateVisual } from '../lib/templateVisuals';
import heroStudioImg from '../assets/images/hero_vijay_studio_1795055804014.jpg';
import { apiFetch } from '../lib/api';
import { useAuth } from '../hooks/useAuth';

interface TemplateDetailPageProps {
  templateId: string;
  plans: any[];
  lang: Lang;
  onUseTemplate: (templateId: string) => void;
  onNotify: (msg: string) => void;
}

export function TemplateDetailPage({ templateId, plans, lang, onUseTemplate, onNotify }: TemplateDetailPageProps) {
  const t = getI18n(lang);
  const { isPlatformOwner } = useAuth();

  const template = useMemo(() => TEMPLATES_DATA.find((t) => t.id === templateId), [templateId]);
  const visual = template ? getTemplateVisual(template.id) : null;

  if (!template) {
    return (
      <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col items-center justify-center py-20">
        <h1 className="text-white font-bold text-xl">Template Not Found</h1>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060609] text-[#E8E8ED] flex flex-col">
      <header className="border-b border-[#14141e] bg-[#060609]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="flex items-center gap-2 text-[#B8B8C8] hover:text-white transition-colors"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="text-sm font-medium">Back to Templates</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">{template.name}</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-6xl mx-auto px-6 sm:px-8 py-12">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="relative h-80 rounded-xl overflow-hidden border border-[#242433] bg-[#151522]">
              <img
                src={visual?.hero || heroStudioImg}
                alt={`${template.name} preview`}
                width={1200}
                height={800}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-[#060609]/40" />
              <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40 bg-[#060609]/80 backdrop-blur text-[10px] font-semibold text-[#ECC86A]">
                <Sparkles className="w-3 h-3" />
                Standard Template
              </div>
            </div>
            <p className="mt-4 text-sm text-[#B8B8C8] leading-relaxed">{template.description}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {template.features.map((f, i) => (
                <span key={i} className="px-2.5 py-1 rounded border border-[#242433] bg-[#0A0A0F] text-xs text-[#B8B8C8]">
                  {f}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sticky top-24">
              {isPlatformOwner ? (
                <>
                  <div className="mb-4 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    <strong>Platform Owner Full Unlock:</strong> Every website template is included free
                    (₹0) for the official Platform Owner account with unlimited builder & publishing access.
                  </div>
                  <button
                    type="button"
                    onClick={() => onUseTemplate(template.id)}
                    className="w-full py-3.5 rounded-lg bg-[#D4AF37] text-xs font-bold text-[#08080A] hover:brightness-110"
                  >
                    Use Template Free (Platform Owner)
                  </button>
                </>
              ) : (
                <>
                  <div className="mb-6">
                    <p className="text-xs text-[#8E8EA2] leading-relaxed">
                      Template activation is requested through the Owner review flow. No template price
                      is displayed or charged from this page. Packages (Starter / Gold / Premium) include
                      template selection at no extra template price.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onNotify('Activation request prepared. No purchase, price or charge was created.');
                    }}
                    className="w-full py-3.5 rounded-lg border border-[#2B2B3C] bg-[#101018] text-xs font-bold text-[#C5C5D6] hover:text-white"
                  >
                    Request Activation / Owner Review
                  </button>
                </>
              )}

              <div className="mt-8 border-t border-[#242433] pt-6">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">What's Included</h4>
                <ul className="space-y-2 text-xs text-[#B8B8C8]">
                  {[
                    'Editable responsive design: colours, fonts, images, logo, header, footer.',
                    'Product or service catalogue editor.',
                    'Live responsive preview before purchase.',
                    'Platform subdomain included; custom domain guided separately.',
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 rounded-md border border-[#242433] bg-[#0A0A0F]/50 p-4">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Owner Review</h4>
                <p className="text-xs text-[#8E8EA2] leading-relaxed">
                  Template entitlement is activated only after Owner review and package approval.
                  No payment or charge is created from this page.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
