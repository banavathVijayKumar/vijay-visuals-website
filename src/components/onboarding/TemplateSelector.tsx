// ============================================================================
// src/components/onboarding/TemplateSelector.tsx
// 36-template gallery for the self-service onboarding wizard.
// ============================================================================

import React, { useCallback, useState } from 'react';
import { Check, ChevronRight, Palette, Sparkles } from 'lucide-react';
import { TEMPLATES_DATA, type BusinessTemplate } from '../../lib/templatesData';
import type { Lang } from '../../data/content';

interface TemplateSelectorProps {
  selectedTemplateId: string | null;
  onSelect: (templateId: string) => void;
  lang?: Lang;
}

const CATEGORY_LABELS: Record<string, string> = {
  'Grocery Store': 'Grocery',
  Supermarket: 'Supermarket',
  'Clothing Store': 'Clothing',
  'Fashion Boutique': 'Boutique',
  'Mobile Store': 'Mobile',
  'Electronics Store': 'Electronics',
  'Medical Store': 'Medical',
  Pharmacy: 'Pharmacy',
  'Hospital and Clinic': 'Clinic',
  Restaurant: 'Restaurant',
  'Cloud Kitchen': 'Cloud Kitchen',
  Hotel: 'Hotel',
  Bakery: 'Bakery',
  'Jewellery Store': 'Jewellery',
  'Portrait & Event Photography': 'Photography',
  'Creator Video Portfolio': 'Creator',
  'Wedding Photography Business': 'Wedding',
};

export function TemplateSelector({
  selectedTemplateId,
  onSelect,
  lang = 'en',
}: TemplateSelectorProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const handleSelect = useCallback(
    (id: string) => {
      onSelect(id);
    },
    [onSelect]
  );

  const isSelected = (id: string) => selectedTemplateId === id;

  return (
    <section className="w-full space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#E8E8ED]">
          Select Your Website Template
        </h2>
        <span className="text-xs text-[#8E8EA2]">
          {TEMPLATES_DATA.length} editable layouts
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {TEMPLATES_DATA.map((template) => {
          const selected = isSelected(template.id);
          return (
            <div
              key={template.id}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={template.name}
              onClick={() => handleSelect(template.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSelect(template.id);
                }
              }}
              onMouseEnter={() => setHoveredId(template.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={`
                group relative rounded-xl border p-4 transition-all duration-200 cursor-pointer
                ${selected
                  ? 'border-[#D4AF37] bg-[#14141D]/50 shadow-[0_0_0_1px_rgba(212,175,55,0.35)]'
                  : 'border-[#252534] bg-[#0E0E15] hover:border-[#3A3A4E] hover:bg-[#12121D]'
              }
              `}
            >
              <div className="flex items-start gap-3 mb-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${template.accent_color}20`}>
                  <Sparkles className="w-5 h-5 text-[#E8E8ED]" />
                </div>
                <span className={`text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded border ${template.accent_color}20 text-[${template.accent_color}]`}>
                  {template.badge}
                </span>
              </div>

              <h3 className="text-sm font-semibold text-[#E8E8ED] leading-tight">
                {lang === 'te' ? template.name_te : lang === 'hi' ? template.name_hi : template.name}
              </h3>
              <p className="text-[11px] text-[#8E8EA2] mt-1 line-clamp-2">
                {template.description}
              </p>

              <div className="mt-3 flex items-center gap-2 text-[10px] text-[#6B6B80]">
                <Palette className="w-3 h-3" />
                <span>{template.category}</span>
              </div>

              <div className="absolute inset-0 bg-gradient-to-t from-[#08080A]/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

              <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                <span className="text-[10px] text-[#8E8EA2]">
                  {CATEGORY_LABELS[template.category] || template.category}
                </span>
                {selected ? (
                  <Check className="w-4 h-4 text-[#D4AF37]" />
                ) : (
                  <ChevronRight className="w-3 h-3 text-[#4B4B60]" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[#6B6B80] italic">
        Templates are editable design layouts. Content, photos, and business
        details are customized after selection.
      </p>
    </section>
  );
}
