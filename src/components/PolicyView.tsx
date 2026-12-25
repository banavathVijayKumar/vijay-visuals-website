import React from 'react';
import {
  CONTACT_INFO,
  getI18n,
  isFullPublicSurfaceLanguage,
  type Lang,
} from '../data/content';

export type PolicyPageKey = 'privacy' | 'terms' | 'refund' | 'shipping' | 'cancellation';

/**
 * Explicit owner-pending placeholders. No GSTIN, legal entity, address, grievance
 * officer or jurisdiction is invented; these fields stay empty and marked
 * OWNER DETAILS PENDING until supplied by Vijay.
 */
export const OWNER_INPUT_PLACEHOLDERS = [
  'Legal entity name: OWNER DETAILS PENDING',
  'Registered business address: OWNER DETAILS PENDING',
  'GSTIN / tax registration: OWNER DETAILS PENDING',
  'Grievance / privacy contact: OWNER DETAILS PENDING',
  'Governing law and jurisdiction: OWNER DETAILS PENDING',
  'Refund and cancellation windows/timelines: OWNER DETAILS PENDING',
  'Merchant-specific shipping charges, couriers and tracking instructions: OWNER DETAILS PENDING',
] as const;

interface PolicyPage {
  title: string;
  summary: string;
  sections: Array<{ heading: string; points: string[] }>;
  pending: string[];
}

export const DRAFT_POLICY_STATUS =
  'Policy status: DRAFT — Pending Owner legal details & final approval';
export const PRODUCTION_POLICY_STATUS =
  'Policy status: Draft pending Owner legal review & Production approval';

/** Draft refund and cancellation policy (non-binding until Owner details & approval). */
export const DRAFT_REFUND_CANCELLATION_POLICY: PolicyPage = {
  title: 'Refund, Cancellation & Payment Policy',
  summary: 'Draft refund and cancellation terms — OWNER DETAILS PENDING.',
  sections: [
    {
      heading: '1. Before Work Begins',
      points: [
        'Customers may request cancellation within 24 hours of successful payment, provided that website setup, template customization, or other requested services have not started.',
        'Eligible cancellations will receive a full refund.',
      ],
    },
    {
      heading: '2. After Work Begins',
      points: [
        'Once website setup, customization, content entry, or other agreed services have started, cancellation requests will be reviewed based on work already completed.',
        'Any eligible refund will account for services already delivered and non-recoverable costs.',
      ],
    },
    {
      heading: '3. Digital Template Purchases',
      points: [
        'Customers should review the template preview, features, inclusions, exclusions, and price before purchase.',
        'If a template has not yet been provisioned or customized, cancellation requests may be reviewed for a refund.',
        'If the purchased service has been delivered, any refund request will be assessed based on the actual issue and applicable consumer rights.',
      ],
    },
    {
      heading: '4. Failed or Duplicate Payments',
      points: [
        'If payment is deducted but the order is not confirmed, or if the same order is charged more than once, customers can contact support.',
        'Verified duplicate or failed-payment charges will be refunded.',
      ],
    },
    {
      heading: '5. Defective or Undelivered Services',
      points: [
        'Customers should report missing access, technical defects, or services not delivered as agreed.',
        'VIJAY VISUALS will investigate and aim to resolve verified issues within 7 business days.',
        'If the issue cannot be resolved, an appropriate refund will be considered.',
      ],
    },
    {
      heading: '6. Refund Processing Timeline',
      points: [
        'Approved refunds will be initiated within 5–7 business days after approval.',
        'The actual time for the amount to appear in the customer account depends on the bank, card issuer, UPI provider, or payment provider.',
      ],
    },
    {
      heading: '7. How to Request a Cancellation or Refund',
      points: [
        'Customers must contact VIJAY VISUALS support with their registered email address, order ID, payment reference, and reason for the request.',
        'Email: vk66278@gmail.com',
        'Phone: +91 93813 62201',
      ],
    },
    {
      heading: '8. Consumer Rights',
      points: [
        "Nothing in this policy limits any customer's rights under applicable Indian consumer protection laws or other applicable laws.",
        'All refund requests will be reviewed fairly and communicated to the customer.',
      ],
    },
  ],
  pending: [],
};

const POLICY_PAGES: Record<PolicyPageKey, PolicyPage> = {
  privacy: {
    title: 'Privacy Policy',
    summary:
      'How the VIJAY VISUALS platform separates tenant workspaces and handles customer information.',
    sections: [
      {
        heading: 'Tenant data isolation',
        points: [
          'Each business tenant workspace is isolated in the database by verified owner and website ID.',
          'Customer marketing reminders (newsletter, WhatsApp, abandoned cart) require explicit recorded opt-in consent and support one-click unsubscribe.',
        ],
      },
      {
        heading: 'Information we never request',
        points: [
          'Vijay Visuals never sells merchant customer lists or asks for domain registrar passwords, banking OTPs, or UPI PINs.',
          'All API secrets remain server-side in Cloudflare Pages Secrets and are never embedded in client JavaScript bundles.',
        ],
      },
    ],
    pending: ['Privacy contact / grievance officer details are pending owner confirmation.'],
  },
  terms: {
    title: 'Terms of Service',
    summary: 'Ownership, third-party charges and the honest scope of optional app delivery.',
    sections: [
      {
        heading: 'Merchant ownership',
        points: [
          'Merchants retain 100% ownership of their custom domains, brand assets, product catalogs, and customer data.',
        ],
      },
      {
        heading: 'Separately billed third-party services',
        points: [
          'Third-party infrastructure fees (domain registration/renewal, Razorpay MDR, WhatsApp Business Cloud API, external courier fees) are billed separately by their respective providers.',
          'Optional Progressive Web Apps (PWAs) are browser-installable web apps, not Google Play Store or Apple App Store native binaries.',
        ],
      },
    ],
    pending: ['Governing law, jurisdiction and any jurisdiction-specific terms are pending owner confirmation.'],
  },
  refund: DRAFT_REFUND_CANCELLATION_POLICY,
  shipping: {
    title: 'Shipping Policy',
    summary: 'The current platform scope for digital delivery and merchant-managed physical shipping.',
    sections: [
      {
        heading: 'Digital delivery',
        points: [
          'Digital services are delivered to the authenticated workspace after payment verification and entitlement provisioning.',
        ],
      },
      {
        heading: 'Merchant storefront shipping',
        points: [
          'Physical product shipping, if offered by a tenant storefront, is handled by that merchant. No platform-wide delivery timeline is claimed.',
        ],
      },
    ],
    pending: [
      'Shipping timelines, courier partners, charges and tracking instructions are pending owner confirmation per merchant.',
    ],
  },
  cancellation: DRAFT_REFUND_CANCELLATION_POLICY,
};

interface PolicyViewProps {
  page: PolicyPageKey;
  lang?: Lang;
}

export const PolicyView: React.FC<PolicyViewProps> = ({ page, lang = 'en' }) => {
  const t = getI18n(lang);
  const sourceDoc = POLICY_PAGES[page] || POLICY_PAGES.privacy;
  // English is the source text; scoped Telugu translations are keyed by the
  // exact source sentence. Missing keys honestly fall back to English.
  const translate = (text: string) => t[text] || text;
  const doc = {
    title: translate(sourceDoc.title),
    summary: translate(sourceDoc.summary),
    sections: sourceDoc.sections.map((section) => ({
      heading: translate(section.heading),
      points: section.points.map(translate),
    })),
    pending: sourceDoc.pending.map(translate),
  };
  const isDraftPolicy = page === 'refund' || page === 'cancellation';
  const isProductionHost =
    typeof window !== 'undefined' && window.location.hostname === 'vijay-visuals-site.pages.dev';
  const effectivePolicyStatus = isProductionHost ? PRODUCTION_POLICY_STATUS : DRAFT_POLICY_STATUS;
  const effectiveSummary =
    isDraftPolicy && isProductionHost
      ? 'Draft refund and cancellation terms pending Owner legal details and Production approval.'
      : doc.summary;
  return (
    <main className="min-h-screen bg-[#060609] px-4 sm:px-6 py-10 sm:py-14 text-[#E4E4EE]">
      <article className="mx-auto max-w-3xl space-y-8">
        {!isFullPublicSurfaceLanguage(lang) && (
          <p role="status" className="rounded-md border border-amber-500/30 bg-amber-950/10 px-3 py-2 text-[11px] text-[#D8C7A5]">
            {t.partialTranslationNotice}
          </p>
        )}
        <header className="space-y-3 border-b border-[#262635] pb-6">
          <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37]">VIJAY VISUALS</p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white break-words">{doc.title}</h1>
          <p className="text-sm text-[#9A9AAE]">{effectiveSummary}</p>
          {isDraftPolicy ? (
            <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-3 text-xs text-[#D8C7A5]">
              <p className="font-semibold text-amber-200">{effectivePolicyStatus}</p>
              <p className="mt-1">{t.policyDraftReviewNotice}</p>
            </div>
          ) : (
            <p className="text-xs text-[#7D7D90]">{t.policyConfirmedOnlyNotice}</p>
          )}
        </header>

        {doc.sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="text-lg font-semibold text-white">{section.heading}</h2>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#B6B6C8]">
              {section.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        ))}

        <section className="rounded-lg border border-[#3A2F1A] bg-[#12100A] p-4">
          <h2 className="text-sm font-semibold text-[#ECC86A]">{t.policyPendingHeading}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#C2B58F]">
            {doc.pending.map((item) => (
              <li key={item}>{item}</li>
            ))}
            {OWNER_INPUT_PLACEHOLDERS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-[#262635] bg-[#0D0D13] p-4">
          <h2 className="text-sm font-semibold text-white">{t.policyContactHeading}</h2>
          <p className="mt-1 text-xs text-[#8E8EA2]">{t.policyContactIntro}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#B6B6C8]">
            <a className="hover:text-[#ECC86A]" href={`mailto:${CONTACT_INFO.email}`}>{CONTACT_INFO.email}</a>
            <a className="hover:text-[#ECC86A]" href={CONTACT_INFO.whatsappUrl}>WhatsApp</a>
            <a className="hover:text-[#ECC86A]" href={CONTACT_INFO.instagramDmUrl}>Instagram DM</a>
            <a className="hover:text-[#ECC86A]" href={`tel:${CONTACT_INFO.phone.replace(/\s/g, '')}`}>{CONTACT_INFO.phone}</a>
          </p>
        </section>

        <nav className="flex flex-wrap gap-4 border-t border-[#262635] pt-6 text-xs text-[#9A9AAE]">
          <a className="hover:text-[#ECC86A]" href="/privacy">{t.policyNavPrivacy}</a>
          <a className="hover:text-[#ECC86A]" href="/terms">{t.policyNavTerms}</a>
          <a className="hover:text-[#ECC86A]" href="/refund">{t.policyNavRefund}</a>
          <a className="hover:text-[#ECC86A]" href="/shipping">{t.policyNavShipping}</a>
          <a className="hover:text-[#ECC86A]" href="/cancellation">{t.policyNavCancellation}</a>
          <a className="hover:text-[#ECC86A]" href="/">{t.policyNavBackToStudio}</a>
        </nav>
      </article>
    </main>
  );
};
