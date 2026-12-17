import { TEMPLATES_DATA } from '../lib/templatesData';

export type Lang =
  | 'en'
  | 'te'
  | 'hi'
  | 'ta'
  | 'kn'
  | 'ml'
  | 'mr'
  | 'bn'
  | 'gu'
  | 'pa'
  | 'or'
  | 'ur';

export type CurrencyCode = 'INR' | 'USD' | 'GBP' | 'EUR' | 'AED';

export interface SupportedLanguageMeta {
  code: Lang;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: readonly SupportedLanguageMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', dir: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', dir: 'ltr' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', dir: 'ltr' },
  { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', dir: 'ltr' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', dir: 'ltr' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', dir: 'ltr' },
  { code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', dir: 'ltr' },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', dir: 'ltr' },
  { code: 'or', nativeName: 'ଓଡ଼ିଆ', englishName: 'Odia', dir: 'ltr' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', dir: 'rtl' },
] as const;

/**
 * Scope note: en and te cover the public homepage, its footer chrome and the
 * standalone policy pages. App/dashboard/marketplace/storefront routes may
 * still fall back to English. Only English has a complete crawlable page, so
 * hreflang/SEO advertising stays limited to English.
 */
export const FULL_PUBLIC_SURFACE_LANGUAGES: readonly Lang[] = ['en', 'te'];

/** Honest notice for locales outside the scoped public surface translation. */
export const PARTIAL_TRANSLATION_NOTICE = 'Partial translation — English shown where unavailable.';

/** Display-currency disclosure. INR remains the only settlement currency. */
export const INDICATIVE_FX_DISCLOSURE =
  'Indicative only — converted from INR; final payable/settlement in INR.';

export function isFullPublicSurfaceLanguage(lang: Lang): boolean {
  return (FULL_PUBLIC_SURFACE_LANGUAGES as readonly string[]).includes(lang);
}

/**
 * Only languages with a complete, crawlable page are advertised to search
 * engines. English is the source language; Telugu covers the scoped public
 * homepage/footer/policy surface only, and the other locales are partial.
 */
export const SEO_READY_LANGUAGES: readonly Lang[] = ['en'];

export interface LocalizationAuditEntry {
  code: Lang;
  englishName: string;
  seoReady: boolean;
  evidence: string;
}

export const LOCALIZATION_AUDIT: readonly LocalizationAuditEntry[] = [
  { code: 'en', englishName: 'English', seoReady: true, evidence: 'Source-language page; public homepage, footer and policy pages are complete in English. Other app routes are English-first.' },
  { code: 'te', englishName: 'Telugu', seoReady: false, evidence: 'Scoped complete for the public homepage including marketplace/services, cart, checkout, contact, newsletter and footer, plus policy page chrome/content with draft warnings and owner-input placeholders. Other app, dashboard and standalone marketplace routes may fall back to English. SEO-ready only en; no crawlable Telugu page is advertised.' },
  { code: 'hi', englishName: 'Hindi', seoReady: false, evidence: 'Hero/navigation translated; services, portfolio, testimonials, FAQs and package copy remain English.' },
  { code: 'ta', englishName: 'Tamil', seoReady: false, evidence: 'Partial UI strings; liveStoresSubtitle and pricingSubtitle fall back to English, as do all lower sections.' },
  { code: 'kn', englishName: 'Kannada', seoReady: false, evidence: 'Partial UI strings; multiple keys and all lower sections fall back to English.' },
  { code: 'ml', englishName: 'Malayalam', seoReady: false, evidence: 'Partial UI strings; multiple keys and all lower sections fall back to English.' },
  { code: 'mr', englishName: 'Marathi', seoReady: false, evidence: 'Partial UI strings; multiple keys and all lower sections fall back to English.' },
  { code: 'bn', englishName: 'Bengali', seoReady: false, evidence: 'Partial UI strings; multiple keys and all lower sections fall back to English.' },
  { code: 'gu', englishName: 'Gujarati', seoReady: false, evidence: 'Partial UI strings; multiple keys and all lower sections fall back to English.' },
  { code: 'pa', englishName: 'Punjabi', seoReady: false, evidence: 'Partial UI strings; multiple keys and all lower sections fall back to English.' },
  { code: 'or', englishName: 'Odia', seoReady: false, evidence: 'Partial UI strings; multiple keys and all lower sections fall back to English.' },
  { code: 'ur', englishName: 'Urdu', seoReady: false, evidence: 'Partial UI strings with RTL layout; multiple keys and all lower sections fall back to English.' },
] as const;

export const GLOBAL_CURRENCIES = [
  { code: 'INR' as const, symbol: '₹', label: 'INR (₹) — India' },
  { code: 'USD' as const, symbol: '$', label: 'USD ($) — Global' },
  { code: 'GBP' as const, symbol: '£', label: 'GBP (£) — UK' },
  { code: 'EUR' as const, symbol: '€', label: 'EUR (€) — Europe' },
  { code: 'AED' as const, symbol: 'AED', label: 'AED — UAE / Gulf' },
] as const;

export function formatMoneyFromInr(
  amountInr: number,
  currency: CurrencyCode,
  rates: Record<string, number> | null
): string {
  const safeAmount = Number.isFinite(amountInr) ? amountInr : 0;
  if (currency === 'INR' || !rates || !rates[currency] || rates[currency] <= 0) {
    return `₹${Math.round(safeAmount).toLocaleString('en-IN')}`;
  }
  const converted = safeAmount * rates[currency];
  const meta = GLOBAL_CURRENCIES.find((c) => c.code === currency);
  const symbol = meta?.symbol || currency;
  const formatted = converted >= 100 ? Math.round(converted).toLocaleString('en-US') : converted.toFixed(2);
  return currency === 'AED' ? `AED ${formatted}` : `${symbol}${formatted}`;
}

export const PLUGIN_CATALOG = [
  {
    code: 'google_analytics',
    name: 'Google Analytics 4 & Search Console',
    category: 'Analytics & SEO',
    permissionScope: 'read:traffic_metrics',
    pricing: 'Free Connector',
    description: 'Attach GA4 Measurement ID and Google Search Console verification tags to your storefront.',
  },
  {
    code: 'shiprocket_courier',
    name: 'Shiprocket / Delhivery Courier Sync',
    category: 'Shipping & Logistics',
    permissionScope: 'write:shipments,read:orders',
    pricing: 'Provider API Rates',
    description: 'Webhook bridge for real courier rate lookup, shipping labels, and AWB tracking updates.',
  },
  {
    code: 'whatsapp_cloud',
    name: 'WhatsApp Business Cloud API',
    category: 'Customer Messaging',
    permissionScope: 'send:consented_messages',
    pricing: 'Meta Per-Conversation Fee',
    description: 'Connect official Meta WhatsApp Business API credentials for consented order & delivery alerts.',
  },
  {
    code: 'tally_gst_export',
    name: 'Indian GST & Tally CSV Exporter',
    category: 'Finance & Accounting',
    permissionScope: 'read:invoices,read:finance',
    pricing: 'Included',
    description: 'Export sales, credit notes and expense ledgers for CA reconciliation. Filing and tax-return submission are not performed by the platform.',
  },
  {
    code: 'custom_webhook',
    name: 'Signed Outbound Webhook Endpoint',
    category: 'Developer API',
    permissionScope: 'events:orders,events:inventory',
    pricing: 'Included',
    description: 'Deliver signed JSON webhooks to your ERP or CRM without running untrusted third-party code.',
  },
] as const;

export const CONTACT_INFO = {
  name: 'VIJAY VISUALS',
  tagline: 'Made in India. Built for the World. Empowering Every Business to Go Digital.',
  phone: '+91 9381362201',
  mobile: '+91 9381362201',
  whatsappNumber: '919381362201',
  whatsappDisplay: '+91 93813 62201',
  email: 'vk66278@gmail.com',
  instagram: 'vijay_visuals_1',
  instagramUrl: 'https://instagram.com/vijay_visuals_1',
  // Safe click-to-DM handoff; no Instagram API, token or automated messaging is implied.
  instagramDmUrl: 'https://ig.me/m/vijay_visuals_1',
  whatsappUrl: 'https://wa.me/919381362201',
  location: 'Hyderabad, India · Serving Businesses Worldwide',
};

export const BUSINESS_CATEGORIES = [
  { id: 'clothing', label: 'Clothing & Fashion', te: 'వస్త్రాలు & ఫ్యాషన్', hi: 'कपड़े और फैशन', defaultBanner: '/assets/images/store_fashion_royal_1795055802960.jpg' },
  { id: 'grocery', label: 'Grocery & Organics', te: 'కిరాణా & ఆర్గానిక్స్', hi: 'किराना और ऑर्गेनिक', defaultBanner: '/assets/images/store_grocery_organic_1795055803860.jpg' },
  { id: 'electronics', label: 'Electronics & Tech', te: 'ఎలక్ట్రానిక్స్ & టెక్', hi: 'इलेक्ट्रॉनिक्स और टेक', defaultBanner: '/assets/images/store_electronics_audio_1795055804216.jpg' },
  { id: 'restaurant', label: 'Restaurant & Cafes', te: 'రెస్టారెంట్ & కేఫ్స్', hi: 'रेस्टोरेंट और कैफे', defaultBanner: '/assets/images/store_gourmet_dining_1795055802368.jpg' },
  { id: 'hotel', label: 'Hotel & Hospitality', te: 'హోటల్ & ఆతిథ్యం', hi: 'होटल और हॉस्पिटैलिटी', defaultBanner: '/assets/images/hero_vijay_studio_1795055804014.jpg' },
  { id: 'photography', label: 'Photography Studios', te: 'ఫోటోగ్రఫీ & సినిమా', hi: 'फोटोग्राफी स्टूडियो', defaultBanner: '/assets/images/hero_vijay_studio_1795055804014.jpg' },
  { id: 'real_estate', label: 'Real Estate', te: 'రియల్ ఎస్టేట్', hi: 'रियल एस्टेट', defaultBanner: '/assets/images/hero_vijay_studio_1795055804014.jpg' },
  { id: 'education', label: 'Education & Coaching', te: 'విద్య & కోచింగ్', hi: 'शिक्षा और कोचिंग', defaultBanner: '/assets/images/store_electronics_audio_1795055804216.jpg' },
  { id: 'beauty_salon', label: 'Beauty Salon & Spa', te: 'బ్యూటీ సెలూన్ & స్పా', hi: 'ब्यूटी सैलून और स्पा', defaultBanner: '/assets/images/store_fashion_royal_1795055802960.jpg' },
  { id: 'gym', label: 'Gym & Fitness', te: 'జిమ్ & ఫిట్‌నెస్', hi: 'जिम और फिटनेस', defaultBanner: '/assets/images/store_electronics_audio_1795055804216.jpg' },
  { id: 'travel', label: 'Travel Agencies', te: 'ట్రావెల్ ఏజెన్సీలు', hi: 'ट्रैवल एजेंसी', defaultBanner: '/assets/images/hero_vijay_studio_1795055804014.jpg' },
  { id: 'automobile', label: 'Automobile & Motors', te: 'ఆటోమొబైల్ & మోటార్స్', hi: 'ऑटोमोबाइल और मोटर्स', defaultBanner: '/assets/images/store_electronics_audio_1795055804216.jpg' },
  { id: 'freelancer', label: 'Freelancers & Creators', te: 'ఫ్రీలాన్సర్లు & క్రియేటర్లు', hi: 'फ्रीलांसर और क्रिएटर्स', defaultBanner: '/assets/images/hero_vijay_studio_1795055804014.jpg' },
  { id: 'professional_services', label: 'Professional Services', te: 'ప్రొఫెషనల్ సేవలు', hi: 'प्रोफेशनल सेवाएं', defaultBanner: '/assets/images/hero_vijay_studio_1795055804014.jpg' },
  { id: 'wholesale', label: 'Wholesale & B2B Trade', te: 'హోల్‌సేల్ & B2B', hi: 'होलसेल और B2B व्यापार', defaultBanner: '/assets/images/store_grocery_organic_1795055803860.jpg' },
  { id: 'other', label: 'Other Business Categories', te: 'ఇతర వ్యాపారాలు', hi: 'अन्य व्यवसाय', defaultBanner: '/assets/images/hero_vijay_studio_1795055804014.jpg' },
] as const;

// Verified from source data: 16 broad categories and 49 selectable templates
// (13 free + 36 premium). Earlier marketing copy alternated between 35 and 36
// templates; these derived constants keep all count claims tied to the arrays.
export const CORE_BUSINESS_CATEGORY_COUNT = BUSINESS_CATEGORIES.length;
export const TEMPLATE_COUNT = TEMPLATES_DATA.length;
export const TEMPLATE_CATEGORY_COUNT = new Set(TEMPLATES_DATA.map((t) => t.category)).size;

export const WEBSITE_TEMPLATES = [
  {
    id: 'obsidian-luxury',
    name: 'Obsidian Gold Luxury',
    desc: 'Deep charcoal canvas with metallic gold typography for boutiques, jewelry, and studios.',
    primaryColor: '#D4AF37',
    accentColor: '#0D0D12',
    fontFamily: 'Cinzel',
  },
  {
    id: 'slate-precision',
    name: 'Slate Precision Commerce',
    desc: 'Structured dark navy surfaces engineered for electronics, audio, and SaaS storefronts.',
    primaryColor: '#E5B94C',
    accentColor: '#0E131A',
    fontFamily: 'Plus Jakarta Sans',
  },
  {
    id: 'culinary-warm',
    name: 'Heritage Culinary Warmth',
    desc: 'Rich espresso backdrop with saffron gold accents tailored for restaurants & hotels.',
    primaryColor: '#D99B26',
    accentColor: '#16110D',
    fontFamily: 'Cinzel',
  },
  {
    id: 'botanical-modern',
    name: 'Botanical Organic Market',
    desc: 'Deep forest slate aesthetic designed for organic groceries, salons, and wellness brands.',
    primaryColor: '#C5A045',
    accentColor: '#101511',
    fontFamily: 'Plus Jakarta Sans',
  },
] as const;

/** Official platform positioning — not a video, photography, or design agency. */
export const PLATFORM_SECTION = {
  title: 'OUR PLATFORM',
  subtitle: 'Connecting Customers, Local Businesses & Delivery Partners in One Smart Platform.',
  description:
    'Discover local businesses, manage online orders, and make local commerce simpler with connected digital experiences.',
};

export const PLATFORM_SERVICES_DATA = [
  {
    id: 'online-shopping',
    title: 'ONLINE SHOPPING & STOREFRONTS',
    description:
      'Discover local stores, explore available products, compare prices, and conveniently place online orders.',
    highlights: [
      'Local shop discovery',
      'Product browsing',
      'Shopping cart',
      'Online ordering',
      'Customer accounts',
    ],
  },
  {
    id: 'business-management',
    title: 'SMART BUSINESS MANAGEMENT',
    description:
      'Help local shop owners manage products, inventory, customer orders, payments, and daily business operations from one dashboard.',
    highlights: [
      'Shop owner dashboard',
      'Product and inventory management',
      'Order management',
      'Sales overview',
      'Business operations',
    ],
  },
  {
    id: 'delivery-tracking',
    title: 'SMART DELIVERY & LIVE TRACKING',
    description:
      'Connect shops, customers, and delivery partners through organised pickup, parcel verification, delivery updates, and order tracking.',
    highlights: [
      'Rider assignment',
      'QR-based parcel scanning',
      'Pickup verification',
      'Delivery status updates',
      'Customer tracking',
      'Secure delivery proof',
    ],
  },
  {
    id: 'multi-store-commerce',
    title: 'MULTI-STORE LOCAL COMMERCE',
    description:
      'Bring different local businesses and product categories together so customers can discover convenient shopping options nearby.',
    highlights: [
      'Multiple business categories',
      'Independent shop storefronts',
      'Local product discovery',
      'Customer-friendly shopping',
      'White-label customer websites',
    ],
  },
  {
    id: 'growth-insights',
    title: 'DIGITAL GROWTH & BUSINESS INSIGHTS',
    description:
      'Support business growth through multilingual experiences, clear business reports, search visibility, and useful automation.',
    highlights: [
      'Multilingual customer experience',
      'Business analytics',
      'Sales and order reports',
      'SEO foundations',
      'Business automation',
    ],
  },
] as const;

export const PORTFOLIO_DATA = [
  {
    id: 'deccan-couture',
    title: 'Deccan Royal Couture Flagship',
    category: 'E-Commerce & Branded PWA',
    metric: 'Multi-Variant Catalog & Direct Checkout',
    client: 'Deccan Royal Couture, Hyderabad',
    summary:
      'Multi-variant bridal couture storefront with wholesale B2B pricing, live delivery tracking, and optional installable customer PWA.',
    image: '/src/assets/images/store_fashion_royal_1795055802960.jpg',
    slug: 'deccan-royal-couture',
  },
  {
    id: 'nocturne-audio',
    title: 'Nocturne Audio & Creator Hardware',
    category: 'Electronics Storefront & AI Center',
    metric: 'Editable Catalog & Low-Stock Counts',
    client: 'Nocturne Audio Systems, HITEC City',
    summary:
      'Illustrative electronics catalog with editable specifications, configured Gemini AI content tools where enabled, and low-stock counts in dashboards. GST invoicing and AI concierge are not included.',
    image: '/src/assets/images/store_electronics_audio_1795055804216.jpg',
    slug: 'nocturne-audio-tech',
  },
  {
    id: 'nizam-kitchen',
    title: 'Nizam Heritage Kitchen Direct',
    category: 'Restaurant Ordering & Delivery Fleet',
    metric: 'Direct Ordering & Live Delivery Tracking',
    client: 'Nizam Heritage Kitchen, Jubilee Hills',
    summary:
      'Zero-commission direct restaurant ordering with owner-controlled delivery partner assignment, thermal courier tracking, and coupon campaigns.',
    image: '/src/assets/images/store_gourmet_dining_1795055802368.jpg',
    slug: 'nizam-heritage-kitchen',
  },
];

export const TESTIMONIALS_DATA = [
  {
    id: 't-1',
    name: 'Rajesh Singhania',
    role: 'Founder & CEO',
    company: 'Singhania Real Estate & Landholdings',
    location: 'Hyderabad',
    quote:
      'Vijay transformed our digital presence completely. The black and gold aesthetic radiates authority and significantly strengthened our digital presence and client engagement.',
  },
  {
    id: 't-3',
    name: 'Anand Kumar',
    role: 'Managing Director',
    company: 'Kavya Botanicals & Luxury Skincare',
    location: 'Bengaluru',
    quote:
      'From our gold-foil brand identity to our fast e-commerce store and delivery tracking workflow, Vijay Visuals executed every detail with precision.',
  },
];

export const FAQS = [
  {
    q: 'Can I buy a website without the PWA add-on?',
    a: 'Yes. Website-only packages remain permanently available. The branded Progressive Web App (PWA) is strictly an optional paid add-on verified on the server.',
  },
  {
    q: 'How are Vijay Visuals platform payments separated from seller store sales?',
    a: 'Platform packages (websites, PWA, AI credits, storage) settle to the official Vijay Visuals Razorpay merchant account only after server-side HMAC signature verification in Production. This Preview build offers Razorpay Test Mode only; no real money is charged. Business owner store sales are tracked in a segregated ledger, with automated vendor payouts subject to approved seller settlement activation and approval.',
  },
  {
    q: 'Is the optional PWA a Google Play Store native app?',
    a: 'No. We never advertise a PWA as a Play Store native application. It is a modern, browser-installable Progressive Web App for supported Android Chrome and iOS Safari browsers with offline page caching and your custom icon.',
  },
  {
    q: 'Are third-party services like domain, WhatsApp API, or payment gateway free forever?',
    a: 'No. We transparently disclose all third-party charges: custom domain renewals, payment gateway transaction fees (Razorpay Payments), WhatsApp Business Cloud API messaging charges, and external cloud/email hosting are billed separately by their providers.',
  },
];

/** Public homepage content (platform copy + FAQs) keyed by exact source text. */
export const PUBLIC_CONTENT_EN: Record<string, string> = {
  'OUR PLATFORM': 'OUR PLATFORM',
  'Connecting Customers, Local Businesses & Delivery Partners in One Smart Platform.':
    'Connecting Customers, Local Businesses & Delivery Partners in One Smart Platform.',
  'Discover local businesses, manage online orders, and make local commerce simpler with connected digital experiences.':
    'Discover local businesses, manage online orders, and make local commerce simpler with connected digital experiences.',
  'ONLINE SHOPPING & STOREFRONTS': 'ONLINE SHOPPING & STOREFRONTS',
  'Discover local stores, explore available products, compare prices, and conveniently place online orders.':
    'Discover local stores, explore available products, compare prices, and conveniently place online orders.',
  'Local shop discovery': 'Local shop discovery',
  'Product browsing': 'Product browsing',
  'Shopping cart': 'Shopping cart',
  'Online ordering': 'Online ordering',
  'Customer accounts': 'Customer accounts',
  'SMART BUSINESS MANAGEMENT': 'SMART BUSINESS MANAGEMENT',
  'Help local shop owners manage products, inventory, customer orders, payments, and daily business operations from one dashboard.':
    'Help local shop owners manage products, inventory, customer orders, payments, and daily business operations from one dashboard.',
  'Shop owner dashboard': 'Shop owner dashboard',
  'Product and inventory management': 'Product and inventory management',
  'Order management': 'Order management',
  'Sales overview': 'Sales overview',
  'Business operations': 'Business operations',
  'SMART DELIVERY & LIVE TRACKING': 'SMART DELIVERY & LIVE TRACKING',
  'Connect shops, customers, and delivery partners through organised pickup, parcel verification, delivery updates, and order tracking.':
    'Connect shops, customers, and delivery partners through organised pickup, parcel verification, delivery updates, and order tracking.',
  'Rider assignment': 'Rider assignment',
  'QR-based parcel scanning': 'QR-based parcel scanning',
  'Pickup verification': 'Pickup verification',
  'Delivery status updates': 'Delivery status updates',
  'Customer tracking': 'Customer tracking',
  'Secure delivery proof': 'Secure delivery proof',
  'MULTI-STORE LOCAL COMMERCE': 'MULTI-STORE LOCAL COMMERCE',
  'Bring different local businesses and product categories together so customers can discover convenient shopping options nearby.':
    'Bring different local businesses and product categories together so customers can discover convenient shopping options nearby.',
  'Multiple business categories': 'Multiple business categories',
  'Independent shop storefronts': 'Independent shop storefronts',
  'Local product discovery': 'Local product discovery',
  'Customer-friendly shopping': 'Customer-friendly shopping',
  'White-label customer websites': 'White-label customer websites',
  'DIGITAL GROWTH & BUSINESS INSIGHTS': 'DIGITAL GROWTH & BUSINESS INSIGHTS',
  'Support business growth through multilingual experiences, clear business reports, search visibility, and useful automation.':
    'Support business growth through multilingual experiences, clear business reports, search visibility, and useful automation.',
  'Multilingual customer experience': 'Multilingual customer experience',
  'Business analytics': 'Business analytics',
  'Sales and order reports': 'Sales and order reports',
  'SEO foundations': 'SEO foundations',
  'Business automation': 'Business automation',
  'Can I buy a website without the PWA add-on?': 'Can I buy a website without the PWA add-on?',
  'Yes. Website-only packages remain permanently available. The branded Progressive Web App (PWA) is strictly an optional paid add-on verified on the server.':
    'Yes. Website-only packages remain permanently available. The branded Progressive Web App (PWA) is strictly an optional paid add-on verified on the server.',
  'How are Vijay Visuals platform payments separated from seller store sales?':
    'How are Vijay Visuals platform payments separated from seller store sales?',
  'Platform packages (websites, PWA, AI credits, storage) settle to the official Vijay Visuals Razorpay merchant account only after server-side HMAC signature verification in Production. This Preview build offers Razorpay Test Mode only; no real money is charged. Business owner store sales are tracked in a segregated ledger, with automated vendor payouts subject to approved seller settlement activation and approval.':
    'Platform packages (websites, PWA, AI credits, storage) settle to the official Vijay Visuals Razorpay merchant account only after server-side HMAC signature verification in Production. This Preview build offers Razorpay Test Mode only; no real money is charged. Business owner store sales are tracked in a segregated ledger, with automated vendor payouts subject to approved seller settlement activation and approval.',
  'Is the optional PWA a Google Play Store native app?': 'Is the optional PWA a Google Play Store native app?',
  'No. We never advertise a PWA as a Play Store native application. It is a modern, browser-installable Progressive Web App for supported Android Chrome and iOS Safari browsers with offline page caching and your custom icon.':
    'No. We never advertise a PWA as a Play Store native application. It is a modern, browser-installable Progressive Web App for supported Android Chrome and iOS Safari browsers with offline page caching and your custom icon.',
  'Are third-party services like domain, WhatsApp API, or payment gateway free forever?':
    'Are third-party services like domain, WhatsApp API, or payment gateway free forever?',
  'No. We transparently disclose all third-party charges: custom domain renewals, payment gateway transaction fees (Razorpay Payments), WhatsApp Business Cloud API messaging charges, and external cloud/email hosting are billed separately by their providers.':
    'No. We transparently disclose all third-party charges: custom domain renewals, payment gateway transaction fees (Razorpay Payments), WhatsApp Business Cloud API messaging charges, and external cloud/email hosting are billed separately by their providers.',
};

export const PUBLIC_CONTENT_TE: Record<string, string> = {
  'OUR PLATFORM': 'మా ప్లాట్\u200cఫామ్',
  'Connecting Customers, Local Businesses & Delivery Partners in One Smart Platform.':
    'కస్టమర్లు, స్థానిక వ్యాపారాలు మరియు డెలివరీ భాగస్వాములను ఒకే స్మార్ట్ ప్లాట్\u200cఫామ్\u200cలో కలుపుతోంది.',
  'Discover local businesses, manage online orders, and make local commerce simpler with connected digital experiences.':
    'స్థానిక వ్యాపారాలను కనుక్కోండి, ఆన్\u200cలైన్ ఆర్డర్లను నిర్వహించండి మరియు అనుసంధానిత డిజిటల్ అనుభవాలతో స్థానిక వాణిజ్యాన్ని సులభతరం చేయండి.',
  'ONLINE SHOPPING & STOREFRONTS': 'ఆన్\u200cలైన్ షాపింగ్ & స్టోర్\u200cఫ్రంట్\u200cలు',
  'Discover local stores, explore available products, compare prices, and conveniently place online orders.':
    'స్థానిక దుకాణాలు చూడండి, ఉత్పత్తులు పరిశీలించండి, ధరలు పోల్చండి మరియు సులభంగా ఆన్\u200cలైన్ ఆర్డర్ చేయండి.',
  'Local shop discovery': 'స్థానిక దుకాణాల శోధన',
  'Product browsing': 'ఉత్పత్తుల వీక్షణ',
  'Shopping cart': 'షాపింగ్ కార్ట్',
  'Online ordering': 'ఆన్\u200cలైన్ ఆర్డరింగ్',
  'Customer accounts': 'కస్టమర్ ఖాతాలు',
  'SMART BUSINESS MANAGEMENT': 'స్మార్ట్ బిజినెస్ మేనేజ్\u200cమెంట్',
  'Help local shop owners manage products, inventory, customer orders, payments, and daily business operations from one dashboard.':
    'స్థానిక దుకాణ యజమానులు ఉత్పత్తులు, ఇన్వెంటరీ, కస్టమర్ ఆర్డర్లు, చెల్లింపులు మరియు రోజువారీ కార్యకలాపాలను ఒకే డాష్\u200cబోర్డ్\u200c నుంచి నిర్వహించడానికి సహాయపడుతుంది.',
  'Shop owner dashboard': 'దుకాణ యజమాని డాష్\u200cబోర్డ్',
  'Product and inventory management': 'ఉత్పత్తి మరియు ఇన్వెంటరీ నిర్వహణ',
  'Order management': 'ఆర్డర్ నిర్వహణ',
  'Sales overview': 'అమ్మకాల సారాంశం',
  'Business operations': 'వ్యాపార కార్యకలాపాలు',
  'SMART DELIVERY & LIVE TRACKING': 'స్మార్ట్ డెలివరీ & లైవ్ ట్రాకింగ్',
  'Connect shops, customers, and delivery partners through organised pickup, parcel verification, delivery updates, and order tracking.':
    'క్రమబద్ధమైన పికప్, పార్సిల్ ధృవీకరణ, డెలివరీ అప్\u200cడేట్లు మరియు ఆర్డర్ ట్రాకింగ్ ద్వారా దుకాణాలు, కస్టమర్లు మరియు డెలివరీ భాగస్వాములను అనుసంధానిస్తుంది.',
  'Rider assignment': 'రైడర్ కేటాయింపు',
  'QR-based parcel scanning': 'QR ఆధారిత పార్సిల్ స్క్యాన్',
  'Pickup verification': 'పికప్ ధృవీకరణ',
  'Delivery status updates': 'డెలివరీ స్థితి అప్\u200cడేట్లు',
  'Customer tracking': 'కస్టమర్ ట్రాకింగ్',
  'Secure delivery proof': 'సురక్షిత డెలివరీ రుజువు',
  'MULTI-STORE LOCAL COMMERCE': 'బహుళ-స్టోర్ స్థానిక వాణిజ్యం',
  'Bring different local businesses and product categories together so customers can discover convenient shopping options nearby.':
    'వివిధ స్థానిక వ్యాపారాలు మరియు ఉత్పత్తి విభాగాలను ఒకచోట చేర్చి, కస్టమర్లు దగ్గర్లోని సౌకర్యవంతమైన షాపింగ్ ఎంపికలను కనుక్కోగలరు.',
  'Multiple business categories': 'బహుళ వ్యాపార విభాగాలు',
  'Independent shop storefronts': 'స్వతంత్ర దుకాణ స్టోర్\u200cఫ్రంట్\u200cలు',
  'Local product discovery': 'స్థానిక ఉత్పత్తుల శోధన',
  'Customer-friendly shopping': 'కస్టమర్\u200cకు అనుకూలమైన షాపింగ్',
  'White-label customer websites': 'వైట్-లేబుల్ కస్టమర్ వెబ్\u200cసైట్లు',
  'DIGITAL GROWTH & BUSINESS INSIGHTS': 'డిజిటల్ వృద్ధి & వ్యాపార అంతర్దృష్టులు',
  'Support business growth through multilingual experiences, clear business reports, search visibility, and useful automation.':
    'బహుభాషా అనుభవాలు, స్పష్టమైన వ్యాపార నివేదికలు, శోధన దృశ్యమానత మరియు ఉపయోగకరమైన ఆటోమేషన్\u200cతో వ్యాపార వృద్ధికి మద్దతు ఇస్తుంది.',
  'Multilingual customer experience': 'బహుభాషా కస్టమర్ అనుభవం',
  'Business analytics': 'వ్యాపార విశ్లేషణలు',
  'Sales and order reports': 'అమ్మకాలు మరియు ఆర్డర్ నివేదికలు',
  'SEO foundations': 'SEO పునాదులు',
  'Business automation': 'వ్యాపార ఆటోమేషన్',
  'Can I buy a website without the PWA add-on?': 'PWA యాడ్-ఆన్ లేకుండా వెబ్\u200cసైట్ కొనగలనా?',
  'Yes. Website-only packages remain permanently available. The branded Progressive Web App (PWA) is strictly an optional paid add-on verified on the server.':
    'అవును. వెబ్\u200cసైట్-మాత్రమే ప్యాకేజీలు శాశ్వతంగా అందుబాటులో ఉంటాయి. బ్రాండెడ్ Progressive Web App (PWA) అనేది సర్వర్\u200cలో ధృవీకరించబడిన ఖచ్చితంగా ఐచ్ఛిక చెల్లింపు యాడ్-ఆన్.',
  'How are Vijay Visuals platform payments separated from seller store sales?':
    'విజయ్ విజువల్స్ ప్లాట్\u200cఫామ్ చెల్లింపులు విక్రేత దుకాణ అమ్మకాల నుంచి ఎలా వేరు చేయబడతాయి?',
  'Platform packages (websites, PWA, AI credits, storage) settle to the official Vijay Visuals Razorpay merchant account only after server-side HMAC signature verification in Production. This Preview build offers Razorpay Test Mode only; no real money is charged. Business owner store sales are tracked in a segregated ledger, with automated vendor payouts subject to approved seller settlement activation and approval.':
    'ప్లాట్\u200cఫామ్ ప్యాకేజీలు (వెబ్\u200cసైట్లు, PWA, AI క్రెడిట్లు, స్టోరేజ్) Production లో సర్వర్-సైడ్ HMAC సిగ్నేచర్ ధృవీకరణ తర్వాతే అధికారిక విజయ్ విజువల్స్ Razorpay మర్చంట్ ఖాతాకు సెటిల్ అవుతాయి. ఈ Preview బిల్డ్\u200cలో Razorpay Test Mode మాత్రమే అందుబాటులో ఉంది; నిజమైన డబ్బు చార్జ్ చేయబడదు. వ్యాపార యజమాని దుకాణ అమ్మకాలు వేర్వేరు లెడ్జర్\u200cలో నమోదవుతాయి; స్వయంచాలక విక్రేత చెల్లింపులు approved seller settlement యాక్టివేషన్ మరియు ఆమోదానికి లోబడి ఉంటాయి.',
  'Is the optional PWA a Google Play Store native app?': 'ఐచ్ఛిక PWA అనేది Google Play Store నేటివ్ యాప్\u200cనా?',
  'No. We never advertise a PWA as a Play Store native application. It is a modern, browser-installable Progressive Web App for supported Android Chrome and iOS Safari browsers with offline page caching and your custom icon.':
    'కాదు. PWA\u200cను మేము ఎప్పుడూ Play Store నేటివ్ యాప్\u200cగా చెప్పం. ఇది Android Chrome మరియు iOS Safari బ్రౌజర్లలో ఇన్\u200cస్టాల్ చేయగల ఆధునిక Progressive Web App; ఆఫ్\u200cలైన్ పేజీ క్యాచింగ్ మరియు మీ కస్టమ్ ఐకాన్ ఉంటాయి.',
  'Are third-party services like domain, WhatsApp API, or payment gateway free forever?':
    'డొమైన్, WhatsApp API లేదా పేమెంట్ గేట్\u200cవే వంటి మూడో పక్ష సేవలు శాశ్వతంగా ఉచితమా?',
  'No. We transparently disclose all third-party charges: custom domain renewals, payment gateway transaction fees (Razorpay Payments), WhatsApp Business Cloud API messaging charges, and external cloud/email hosting are billed separately by their providers.':
    'కాదు. మూడో పక్ష రుసుములను మేము పారదర్శకంగా వెల్లడిస్తాము: కస్టమ్ డొమైన్ పునరుద్ధరణలు, గేట్\u200cవే లావాదేవీ రుసుములు (Razorpay Payments), WhatsApp Business Cloud API మెసేజింగ్ ఛార్జీలు, బయటి క్లౌడ్/ఇమెయిల్ హోస్టింగ్ వాటి ప్రొవైడర్లు విడిగా బిల్ చేస్తారు.',
};

/**
 * Policy copy is keyed by its exact English source sentence so the source
 * remains the fallback for every locale. Telugu supplies one translation per
 * key; owner-input placeholders and draft warnings are never removed.
 */
export const POLICY_CONTENT_EN: Record<string, string> = {
  'Refund, Cancellation & Payment Policy': 'Refund, Cancellation & Payment Policy',
  'Owner-supplied draft published for review. Not effective until Owner approval and legal review where required.':
    'Owner-supplied draft published for review. Not effective until Owner approval and legal review where required.',
  '1. Before Work Begins': '1. Before Work Begins',
  'Customer must confirm the selected package, template, requirements and agreed scope before work starts.':
    'Customer must confirm the selected package, template, requirements and agreed scope before work starts.',
  'If the customer cancels before any work has started, the refund request will be reviewed, subject to applicable law and payment-provider rules.':
    'If the customer cancels before any work has started, the refund request will be reviewed, subject to applicable law and payment-provider rules.',
  '2. After Work Begins': '2. After Work Begins',
  'Once design, customization or development work has started, the refund will be assessed based on the work completed, costs incurred and applicable law.':
    'Once design, customization or development work has started, the refund will be assessed based on the work completed, costs incurred and applicable law.',
  'VIJAY VISUALS will not automatically reject every refund request. Each case will be reviewed fairly.':
    'VIJAY VISUALS will not automatically reject every refund request. Each case will be reviewed fairly.',
  '3. If VIJAY VISUALS Cannot Deliver': '3. If VIJAY VISUALS Cannot Deliver',
  'If VIJAY VISUALS cannot provide the agreed service, the customer may receive an appropriate refund or another mutually agreed solution, subject to applicable law.':
    'If VIJAY VISUALS cannot provide the agreed service, the customer may receive an appropriate refund or another mutually agreed solution, subject to applicable law.',
  '4. Duplicate or Incorrect Payments': '4. Duplicate or Incorrect Payments',
  'Verified duplicate payments will be refunded.': 'Verified duplicate payments will be refunded.',
  'Incorrect charges will be investigated and corrected.': 'Incorrect charges will be investigated and corrected.',
  'The original payment reference will be used to verify the transaction.':
    'The original payment reference will be used to verify the transaction.',
  '5. Domain, Hosting and Third-Party Costs': '5. Domain, Hosting and Third-Party Costs',
  'Domain registration, renewals, hosting, premium plugins and third-party services may be non-refundable under their respective provider terms.':
    'Domain registration, renewals, hosting, premium plugins and third-party services may be non-refundable under their respective provider terms.',
  'Any such costs must be disclosed before the customer pays.': 'Any such costs must be disclosed before the customer pays.',
  'VIJAY VISUALS will not promise refunds for charges controlled by another provider.':
    'VIJAY VISUALS will not promise refunds for charges controlled by another provider.',
  '6. Refund Request Process': '6. Refund Request Process',
  'Customers can request cancellation or a refund by contacting:': 'Customers can request cancellation or a refund by contacting:',
  'Email: vk66278@gmail.com': 'Email: vk66278@gmail.com',
  'Phone: +91 93813 62201': 'Phone: +91 93813 62201',
  'Please provide the order ID, registered email and reason for the request.':
    'Please provide the order ID, registered email and reason for the request.',
  '7. Review and Processing': '7. Review and Processing',
  'Every request will be reviewed individually.': 'Every request will be reviewed individually.',
  'The customer will be informed of the decision and applicable next steps.':
    'The customer will be informed of the decision and applicable next steps.',
  'Approved refunds will be initiated through the original payment method, subject to Razorpay and banking timelines.':
    'Approved refunds will be initiated through the original payment method, subject to Razorpay and banking timelines.',
  'No refund will be marked successful until it is confirmed by the payment provider.':
    'No refund will be marked successful until it is confirmed by the payment provider.',
  '8. Legal Rights': '8. Legal Rights',
  "Nothing in this policy limits any customer's rights under applicable Indian consumer protection laws or other applicable laws.":
    "Nothing in this policy limits any customer's rights under applicable Indian consumer protection laws or other applicable laws.",
  Important: 'Important',
  'Owner-approved refund and cancellation terms for Preview.':
    'Owner-approved refund and cancellation terms for Preview.',
  'Policy status: Approved — Preview':
    'Policy status: Approved — Preview',
  'Privacy Policy': 'Privacy Policy',
  'How the VIJAY VISUALS platform separates tenant workspaces and handles customer information.':
    'How the VIJAY VISUALS platform separates tenant workspaces and handles customer information.',
  'Tenant data isolation': 'Tenant data isolation',
  'Each business tenant workspace is isolated in the database by verified owner and website ID.':
    'Each business tenant workspace is isolated in the database by verified owner and website ID.',
  'Customer marketing reminders (newsletter, WhatsApp, abandoned cart) require explicit recorded opt-in consent and support one-click unsubscribe.':
    'Customer marketing reminders (newsletter, WhatsApp, abandoned cart) require explicit recorded opt-in consent and support one-click unsubscribe.',
  'Information we never request': 'Information we never request',
  'Vijay Visuals never sells merchant customer lists or asks for domain registrar passwords, banking OTPs, or UPI PINs.':
    'Vijay Visuals never sells merchant customer lists or asks for domain registrar passwords, banking OTPs, or UPI PINs.',
  'All API secrets remain server-side in Cloudflare Pages Secrets and are never embedded in client JavaScript bundles.':
    'All API secrets remain server-side in Cloudflare Pages Secrets and are never embedded in client JavaScript bundles.',
  'Privacy contact / grievance officer details are pending owner confirmation.':
    'Privacy contact / grievance officer details are pending owner confirmation.',
  'Terms of Service': 'Terms of Service',
  'Ownership, third-party charges and the honest scope of optional app delivery.':
    'Ownership, third-party charges and the honest scope of optional app delivery.',
  'Merchant ownership': 'Merchant ownership',
  'Merchants retain 100% ownership of their custom domains, brand assets, product catalogs, and customer data.':
    'Merchants retain 100% ownership of their custom domains, brand assets, product catalogs, and customer data.',
  'Separately billed third-party services': 'Separately billed third-party services',
  'Third-party infrastructure fees (domain registration/renewal, Razorpay MDR, WhatsApp Business Cloud API, external courier fees) are billed separately by their respective providers.':
    'Third-party infrastructure fees (domain registration/renewal, Razorpay MDR, WhatsApp Business Cloud API, external courier fees) are billed separately by their respective providers.',
  'Optional Progressive Web Apps (PWAs) are browser-installable web apps, not Google Play Store or Apple App Store native binaries.':
    'Optional Progressive Web Apps (PWAs) are browser-installable web apps, not Google Play Store or Apple App Store native binaries.',
  'Governing law, jurisdiction and any jurisdiction-specific terms are pending owner confirmation.':
    'Governing law, jurisdiction and any jurisdiction-specific terms are pending owner confirmation.',
  'Shipping Policy': 'Shipping Policy',
  'The current platform scope for digital delivery and merchant-managed physical shipping.':
    'The current platform scope for digital delivery and merchant-managed physical shipping.',
  'Digital delivery': 'Digital delivery',
  'Digital services are delivered to the authenticated workspace after payment verification and entitlement provisioning.':
    'Digital services are delivered to the authenticated workspace after payment verification and entitlement provisioning.',
  'Merchant storefront shipping': 'Merchant storefront shipping',
  'Physical product shipping, if offered by a tenant storefront, is handled by that merchant. No platform-wide delivery timeline is claimed.':
    'Physical product shipping, if offered by a tenant storefront, is handled by that merchant. No platform-wide delivery timeline is claimed.',
  'Shipping timelines, courier partners, charges and tracking instructions are pending owner confirmation per merchant.':
    'Shipping timelines, courier partners, charges and tracking instructions are pending owner confirmation per merchant.',
};

/** Telugu translations for the scoped public policy content. Facts/numbers are unchanged. */
export const POLICY_CONTENT_TE: Record<string, string> = {
  'Refund, Cancellation & Payment Policy': 'వాపసు, రద్దు మరియు చెల్లింపు విధానం',
  'Owner-supplied draft published for review. Not effective until Owner approval and legal review where required.':
    'యజమాని అందించిన ముసాయిదా సమీక్ష కోసం ప్రచురించబడింది. యజమాని ఆమోదం మరియు అవసరమైన చట్టపరమైన సమీక్ష తర్వాతే ఇది అమల్లోకి వస్తుంది.',
  '1. Before Work Begins': '1. పని మొదలవ్వక ముందు',
  'Customer must confirm the selected package, template, requirements and agreed scope before work starts.':
    'పని మొదలయ్యే ముందు కస్టమర్ ఎంచుకున్న ప్యాకేజీ, టెంప్లేట్, అవసరాలు మరియు అంగీకరించిన పరిధిని ధృవీకరించాలి.',
  'If the customer cancels before any work has started, the refund request will be reviewed, subject to applicable law and payment-provider rules.':
    'పని మొదలవ్వకుండానే కస్టమర్ రద్దు చేస్తే, వర్తించే చట్టం మరియు చెల్లింపు ప్రొవైడర్ నియమాలకు లోబడి వాపసు అభ్యర్థన సమీక్షించబడుతుంది.',
  '2. After Work Begins': '2. పని మొదలైన తర్వాత',
  'Once design, customization or development work has started, the refund will be assessed based on the work completed, costs incurred and applicable law.':
    'డిజైన్, అనుకూలీకరణ లేదా అభివృద్ధి పని మొదలైన తర్వాత, పూర్తయిన పని, అయ్యే ఖర్చులు మరియు వర్తించే చట్టం ఆధారంగా వాపసు అంచనా వేయబడుతుంది.',
  'VIJAY VISUALS will not automatically reject every refund request. Each case will be reviewed fairly.':
    'VIJAY VISUALS ప్రతి వాపసు అభ్యర్థనను స్వయంచాలకంగా తిరస్కరించదు. ప్రతి కేస్ న్యాయంగా సమీక్షించబడుతుంది.',
  '3. If VIJAY VISUALS Cannot Deliver': '3. VIJAY VISUALS డెలివరీ చేయలేకపోతే',
  'If VIJAY VISUALS cannot provide the agreed service, the customer may receive an appropriate refund or another mutually agreed solution, subject to applicable law.':
    'VIJAY VISUALS అంగీకరించిన సేవ అందించలేకపోతే, వర్తించే చట్టానికి లోబడి కస్టమర్ తగిన వాపసు లేదా పరస్పర అంగీకారంతో మరో పరిష్కారం పొందవచ్చు.',
  '4. Duplicate or Incorrect Payments': '4. నకిలీ లేదా తప్పుడు చెల్లింపులు',
  'Verified duplicate payments will be refunded.': 'ధృవీకరించబడిన నకిలీ చెల్లింపులు వాపసు చేయబడతాయి.',
  'Incorrect charges will be investigated and corrected.': 'తప్పుడు వసూళ్లు పరిశోధించి సరిచేయబడతాయి.',
  'The original payment reference will be used to verify the transaction.':
    'లావాదేవీని ధృవీకరించడానికి అసలు చెల్లింపు రెఫరెన్స్ ఉపయోగించబడుతుంది.',
  '5. Domain, Hosting and Third-Party Costs': '5. డొమైన్, హోస్టింగ్ మరియు మూడో పక్ష ఖర్చులు',
  'Domain registration, renewals, hosting, premium plugins and third-party services may be non-refundable under their respective provider terms.':
    'డొమైన్ రిజిస్ట్రేషన్, పునరుద్ధరణలు, హోస్టింగ్, ప్రీమియం ప్లగిన్\u200cలు మరియు మూడో పక్ష సేవలు వాటి ప్రొవైడర్ నిబంధనల ప్రకారం వాపసు కాకపోవచ్చు.',
  'Any such costs must be disclosed before the customer pays.': 'అటువంటి ఖర్చులను కస్టమర్ చెల్లించే ముందు వెల్లడించాలి.',
  'VIJAY VISUALS will not promise refunds for charges controlled by another provider.':
    'మరో ప్రొవైడర్ నియంత్రణలో ఉన్న వసూళ్లకు VIJAY VISUALS వాపసు హామీ ఇవ్వదు.',
  '6. Refund Request Process': '6. వాపసు అభ్యర్థన ప్రక్రియ',
  'Customers can request cancellation or a refund by contacting:': 'కస్టమర్లు ఈ చిరునామాల ద్వారా రద్దు లేదా వాపసు అభ్యర్థించవచ్చు:',
  'Email: vk66278@gmail.com': 'ఇమెయిల్: vk66278@gmail.com',
  'Phone: +91 93813 62201': 'ఫోన్: +91 93813 62201',
  'Please provide the order ID, registered email and reason for the request.':
    'దయచేసి ఆర్డర్ ID, నమోదిత ఇమెయిల్ మరియు అభ్యర్థన కారణం అందించండి.',
  '7. Review and Processing': '7. సమీక్ష మరియు ప్రాసెసింగ్',
  'Every request will be reviewed individually.': 'ప్రతి అభ్యర్థన విడిగా సమీక్షించబడుతుంది.',
  'The customer will be informed of the decision and applicable next steps.':
    'నిర్ణయం మరియు తదుపరి చర్యలు కస్టమర్\u200cకు తెలియజేయబడతాయి.',
  'Approved refunds will be initiated through the original payment method, subject to Razorpay and banking timelines.':
    'ఆమోదించబడిన వాపసులు అసలు చెల్లింపు పద్ధతి ద్వారా ప్రారంభించబడతాయి; సమయం Razorpay మరియు బ్యాంకింగ్ ప్రక్రియలపై ఆధారపడి ఉంటుంది.',
  'No refund will be marked successful until it is confirmed by the payment provider.':
    'చెల్లింపు ప్రొవైడర్ ధృవీకరించే వరకు ఏ వాపసూ విజయవంతమైనట్టు గుర్తించబడదు.',
  '8. Legal Rights': '8. చట్టపరమైన హక్కులు',
  "Nothing in this policy limits any customer's rights under applicable Indian consumer protection laws or other applicable laws.":
    'వర్తించే భారతీయ వినియోగదారుల రక్షణ చట్టాలు లేదా ఇతర వర్తించే చట్టాల కింద కస్టమర్ హక్కులను ఈ విధానం పరిమితం చేయదు.',
  Important: 'ముఖ్యమైనది',
  'This is a proposed policy. It becomes effective only after Owner approval and legal review where required.':
    'ఇది ప్రతిపాదిత విధానం. యజమాని ఆమోదం మరియు అవసరమైన చట్టపరమైన సమీక్ష తర్వాతే ఇది అమల్లోకి వస్తుంది.',
  'Exact refund/cancellation windows and processing timelines are not specified in this draft.':
    'ఈ ముసాయిదాలో వాపసు/రద్దు కాలపరిమితులు మరియు ప్రాసెసింగ్ సమయాలు పేర్కొనబడలేదు.',
  'Privacy Policy': 'గోప్యతా విధానం',
  'How the VIJAY VISUALS platform separates tenant workspaces and handles customer information.':
    'VIJAY VISUALS ప్లాట్\u200cఫామ్ టెనెంట్ వర్క్\u200cస్పేస్\u200cలను ఎలా వేరుచేస్తుందో, కస్టమర్ సమాచారాన్ని ఎలా నిర్వహిస్తుందో ఇక్కడ వివరించబడింది.',
  'Tenant data isolation': 'టెనెంట్ డేటా వేర్పాటు',
  'Each business tenant workspace is isolated in the database by verified owner and website ID.':
    'ప్రతి వ్యాపార టెనెంట్ వర్క్\u200cస్పేస్ ధృవీకరించబడిన యజమాని మరియు వెబ్\u200cసైట్ ID ద్వారా డేటాబేస్\u200cలో వేరుచేయబడింది.',
  'Customer marketing reminders (newsletter, WhatsApp, abandoned cart) require explicit recorded opt-in consent and support one-click unsubscribe.':
    'కస్టమర్ మార్కెటింగ్ రిమైండర్లు (వార్తాలెటర్, వాట్సాప్, వదిలేసిన కార్ట్) కోసం స్పష్టమైన రికార్డెడ్ ఆమోదం అవసరం; ఒక క్లిక్\u200cతో అన్\u200cసబ్\u200cస్క్రైబ్ వీలునుంది.',
  'Information we never request': 'మేము ఎప్పుడూ అడగని సమాచారం',
  'Vijay Visuals never sells merchant customer lists or asks for domain registrar passwords, banking OTPs, or UPI PINs.':
    'Vijay Visuals వ్యాపారుల కస్టమర్ జాబితాలను అమ్మదు; డొమైన్ రిజిస్ట్రార్ పాస్\u200cవర్డ్\u200cలు, బ్యాంకింగ్ OTPలు లేదా UPI PINలు అడగదు.',
  'All API secrets remain server-side in Cloudflare Pages Secrets and are never embedded in client JavaScript bundles.':
    'అన్ని API రహస్యాలు Cloudflare Pages Secrets లో సర్వర్ వైపే ఉంటాయి; క్లయింట్ JavaScript బండిల్\u200cలో ఎప్పుడూ చేర్చబడవు.',
  'Privacy contact / grievance officer details are pending owner confirmation.':
    'గోప్యతా సంప్రదింపు / ఫిర్యాదు అధికారి వివరాలు యజమాని ధృవీకరణ కోసం పెండింగ్\u200cలో ఉన్నాయి.',
  'Terms of Service': 'సేవా నిబంధనలు',
  'Ownership, third-party charges and the honest scope of optional app delivery.':
    'యాజమాన్యం, మూడో పక్ష వసూళ్లు మరియు ఐచ్ఛిక యాప్ డెలివరీ పరిధి గురించి స్పష్టమైన వివరాలు.',
  'Merchant ownership': 'వ్యాపారి యాజమాన్యం',
  'Merchants retain 100% ownership of their custom domains, brand assets, product catalogs, and customer data.':
    'వ్యాపారులు తమ కస్టమ్ డొమైన్లు, బ్రాండ్ ఆస్తులు, ఉత్పత్తి కేటలాగ్\u200cలు మరియు కస్టమర్ డేటాపై 100% యాజమాన్యం కలిగి ఉంటారు.',
  'Separately billed third-party services': 'విడిగా బిల్ చేయబడే మూడో పక్ష సేవలు',
  'Third-party infrastructure fees (domain registration/renewal, Razorpay MDR, WhatsApp Business Cloud API, external courier fees) are billed separately by their respective providers.':
    'మూడో పక్ష మౌలిక సదుపాయ రుసుములు (డొమైన్ రిజిస్ట్రేషన్/పునరుద్ధరణ, Razorpay MDR, WhatsApp Business Cloud API, బయటి కొరియర్ రుసుములు) వాటి ప్రొవైడర్లు విడిగా బిల్ చేస్తారు.',
  'Optional Progressive Web Apps (PWAs) are browser-installable web apps, not Google Play Store or Apple App Store native binaries.':
    'ఐచ్ఛిక Progressive Web Appలు (PWAలు) బ్రౌజర్\u200cలో ఇన్\u200cస్టాల్ చేసుకోగల వెబ్ యాప్\u200cలు; Google Play Store లేదా Apple App Store నేటివ్ బైనరీలు కావు.',
  'Governing law, jurisdiction and any jurisdiction-specific terms are pending owner confirmation.':
    'వర్తించే చట్టం, న్యాయస్థానం మరియు సంబంధిత నిబంధనలు యజమాని ధృవీకరణ కోసం పెండింగ్\u200cలో ఉన్నాయి.',
  'Shipping Policy': 'షిప్పింగ్ విధానం',
  'The current platform scope for digital delivery and merchant-managed physical shipping.':
    'డిజిటల్ డెలివరీ మరియు వ్యాపారి నిర్వహణలోని భౌతిక షిప్పింగ్\u200cకు ప్రస్తుత ప్లాట్\u200cఫామ్ పరిధి.',
  'Digital delivery': 'డిజిటల్ డెలివరీ',
  'Digital services are delivered to the authenticated workspace after payment verification and entitlement provisioning.':
    'చెల్లింపు ధృవీకరణ మరియు ఎంటైటిల్\u200cమెంట్ ప్రొవిజనింగ్ తర్వాత డిజిటల్ సేవలు ధృవీకరించబడిన వర్క్\u200cస్పేస్\u200cకు అందించబడతాయి.',
  'Merchant storefront shipping': 'వ్యాపారి స్టోర్\u200cఫ్రంట్ షిప్పింగ్',
  'Physical product shipping, if offered by a tenant storefront, is handled by that merchant. No platform-wide delivery timeline is claimed.':
    'టెనెంట్ స్టోర్\u200cఫ్రంట్ భౌతిక ఉత్పత్తులను అందిస్తే, షిప్పింగ్ ఆ వ్యాపారి నిర్వహిస్తాడు. ప్లాట్\u200cఫామ్\u200cవ్యాప్తంగా డెలివరీ సమయ హామీ ఇవ్వబడదు.',
  'Shipping timelines, courier partners, charges and tracking instructions are pending owner confirmation per merchant.':
    'షిప్పింగ్ సమయాలు, కొరియర్ భాగస్వాములు, రుసుములు మరియు ట్రాకింగ్ సూచనలు వ్యాపారి వారీగా యజమాని ధృవీకరణ కోసం పెండింగ్\u200cలో ఉన్నాయి.',
};

const EN_STRINGS: Record<string, string> = {
  ...PUBLIC_CONTENT_EN,
  ...POLICY_CONTENT_EN,
  navStudio: 'Studio',
  navBuilder: 'Builder',
  navMarketplace: 'Marketplace',
  navDashboards: 'Dashboards',
  navAi: 'AI Center',
  signIn: 'Sign In',
  signOut: 'Sign Out',
  quickLanguageSwitcher: 'Quick language switcher',
  partialTranslationNotice: PARTIAL_TRANSLATION_NOTICE,
  indicativeFxDisclosure: INDICATIVE_FX_DISCLOSURE,
  heroKicker: 'VIJAY VISUALS · Made in India. Built for the World.',
  heroTitle: 'Build Your Own Business Website & E-Commerce Store',
  heroSubtitle:
    `Proudly built in India for entrepreneurs worldwide. Launch websites across ${CORE_BUSINESS_CATEGORY_COUNT} broad industry groups and ${TEMPLATE_CATEGORY_COUNT} ready-to-customize templates, e-commerce tools where configured, 12 interface languages, multi-currency display, custom domain connection, SEO fields, and optional Gemini AI content tools.`,
  heroSupportingText: 'Choose a design, select your package, add your domain and hosting, and launch your business online. Need an Android app? Add that too.',
  ctaLaunchBuilder: 'Launch Website Builder',
  ctaExploreStores: 'Explore Live Stores',
  ctaWhatsApp: 'Start Project on WhatsApp',
  liveStoresTitle: 'Live Business Storefronts',
  liveStoresSubtitle:
    'Open any published multi-tenant storefront to test shopping, service bookings, configured coupons and checkout where enabled. GST invoicing and an AI concierge are not included.',
  marketplaceKicker: `Multi-Tenant Storefronts · ${CORE_BUSINESS_CATEGORY_COUNT} Business Categories`,
  marketplaceDemoBadge: 'Preview directory · demo stores are labeled below',
  searchStorefrontsPlaceholder: 'Search storefronts...',
  createYourBusinessSite: 'Create Your Business Site',
  allCategories: 'All Categories',
  templatesStatSuffix: 'Templates',
  coreStatIndustryGroups: 'broad industry groups',
  coreStatReadyTemplates: 'ready-to-customize templates',
  customWebDesignTitle: 'Custom Web Design',
  customWebDesignDesc: 'Responsive storefronts, custom domains & PWAs',
  rolePortalsTitle: '4 Role Portals',
  rolePortalsDesc: 'Owner, Customer, Delivery & Super Admin',
  aboutKicker: 'About Vijay Visuals',
  aboutTitle: 'Built for Real Indian & Global Business Owners',
  aboutBody:
    'Vijay Visuals empowers independent boutiques, restaurants, clinics, jewellery houses, wholesalers, and service studios to launch an independent multi-tenant storefront with their own URL, catalogue, photo gallery, order checkout, and installable mobile app experience—without agency lock-in.',
  launchYourWebsite: 'Launch Your Website',
  exploreLiveWebsites: 'Explore Live Websites',
  aboutFeature1Title: 'Full Multi-Image E-Commerce',
  aboutFeature1Desc:
    'Manage products with multiple photos, variants, MRP vs sale prices, wholesale tiers, stock tracking, featured/bestsellers, and customer reviews.',
  aboutFeature2Title: 'Persistent Cart & Verified Checkout',
  aboutFeature2Desc:
    'Add to Cart or Buy Now with server-verified stock, coupon discounts, delivery fees, city/pincode address capture, COD, UPI, Razorpay Payments, and WhatsApp.',
  aboutFeature3Title: 'Business Gallery & Media Albums',
  aboutFeature3Desc:
    'Upload logos, hero banners, and categorized project/product galleries with full-screen lightbox viewing and drag-free ordering.',
  aboutFeature4Title: 'Modular Templates & Installable PWA',
  aboutFeature4Desc:
    'Enable only the modules each business needs (Catalogue, Appointments, Quotes, Gallery, WhatsApp) plus a per-business installable PWA manifest.',
  portfolioKicker: 'Illustrative Studio Examples',
  portfolioTitle: 'Sample Storefronts & Studio Commissions',
  portfolioDisclosure:
    'Demonstration content only: names, quotes and workflow descriptions below are sample copy, not verified client testimonials or measured performance results.',
  inspectSampleStorefront: 'Inspect Sample Storefront',
  sampleTestimonialsTitle: 'Sample Testimonials',
  testimonialDisclosure: 'Illustrative only · not verified customer reviews',
  pricingTitle: 'Transparent Packages & Global Licensing',
  pricingSubtitle:
    'Website-only stays affordable; add branded PWA, storage, or AI credits only when needed. Third-party infrastructure charges are clearly disclosed.',
  pricingKicker: 'Super Admin Configurable Pricing · Honest Third-Party Cost Disclosure',
  priceIncludesPwa: 'Includes Optional PWA',
  priceEditableStarting: 'Editable Starting Price',
  buyNowPrefix: 'Buy Now',
  draftFirst: 'Draft First (Free)',
  addToQuote: '+ Add to Quote',
  inQuote: 'In Quote ✓',
  cartTitle: 'Platform Package Cart & Add-On Builder',
  cartSubtitle: 'Base prices are validated server-side from Cloudflare D1. Applicable taxes will be confirmed before payment.',
  billingMonthly: 'Monthly',
  billingYearly: 'Yearly (-15% Recurring)',
  cartSummaryTitle: 'Server-Validated Quotation Summary',
  cartOneTimeSubtotal: 'One-Time Setup Subtotal',
  cartRecurringSubtotal: 'Recurring Subtotal',
  cartApplicableTaxes: 'Applicable taxes',
  cartBaseSubtotal: 'Base subtotal',
  cartTaxesConfirmed: 'Applicable taxes will be confirmed before payment.',
  saveLockQuote: 'Save & Lock Official Quotation',
  lockedQuoteSaved: 'Locked Quotation Saved:',
  lockedQuoteReady: 'Line-item base prices are locked and ready in your Dashboards tab. Applicable taxes will be confirmed before payment.',
  printPdf: 'Print / PDF',
  launchBuilder: 'Launch Website Builder',
  guidedWorkflowKicker: 'Guided 14-Step Launch Workflow',
  guidedWorkflowTitle: 'From Registration to Live Business Storefront & Google Search Visibility',
  trackOrder: 'Track Order',
  openStore: 'Open Live Store',
  websiteOnly: 'Website Only',
  websitePlusPwa: 'Website + PWA',
  faqKicker: 'Clarity & Transparency',
  faqTitle: 'Frequently Asked Questions',
  contactTitle: 'Start a Project or Request Custom Package',
  contactIntroPrefix: 'Saved directly to the Vijay Visuals Admin Support Desk or connect instantly on WhatsApp (',
  contactNameLabel: 'Your Name',
  contactEmailLabel: 'Email Address',
  contactPhoneLabel: 'Phone / WhatsApp (+91)',
  contactPhonePlaceholder: '+91 98765 43210',
  contactSubjectLabel: 'Subject',
  contactRequirementsLabel: 'Business Requirements',
  contactRequirementsPlaceholder: 'Tell us your business category, website-only or optional PWA preference, and timeline...',
  contactWhatsappConsent: 'I explicitly agree to receive a WhatsApp reply about this project inquiry.',
  submitInquiry: 'Submit Inquiry',
  submittingInquiry: 'Submitting...',
  inquiryDefaultSubject: 'New Business Website & Platform Inquiry',
  inquiryNameEmailRequired: 'Please complete your name, email, and project message.',
  inquiryPhoneInvalid: 'Enter a valid Indian WhatsApp number.',
  inquiryWhatsappOptInRequired: 'Add a valid Indian WhatsApp number before opting in for a WhatsApp reply.',
  inquirySavedWhatsapp: 'Inquiry saved. WhatsApp:',
  inquirySavedNotice: 'Inquiry saved to Vijay Visuals desk. Our team will respond shortly.',
  newsletterTitle: 'Vijay Visuals Product Updates & Growth Tips',
  newsletterSubtitle: 'Explicit opt-in only. Zero spam — unsubscribe anytime.',
  newsletterEmailLabel: 'Email address for platform updates',
  newsletterOptInLabel: 'I opt in',
  newsletterOptInAria: 'I opt in to platform updates',
  newsletterSubscribe: 'Subscribe',
  newsletterConsentRequired: 'Please confirm your explicit opt-in consent checkbox first.',
  newsletterSubscribed: 'Subscribed to Vijay Visuals updates!',
  newsletterFailed: 'Subscription failed.',
  footerTagline: 'Multi-Tenant Business Platform & Creative Studio',
  footerThirdPartyNotice:
    'Third-party domain, cloud hosting, payment gateway, and messaging API fees apply separately. Optional PWA is a browser-installable web app, not a Play Store app.',
  footerPrivacy: 'Privacy Policy',
  footerTerms: 'Terms',
  footerRefund: 'Refund',
  footerShipping: 'Shipping',
  footerCancellation: 'Cancellation',
  footerSitemap: 'Sitemap',
  footerWhatsApp: 'WhatsApp',
  checkoutReviewTitle: 'Review Order Summary & Checkout',
  checkoutSecureNote: 'Secure Vijay Visuals Platform Purchase · Preview Razorpay Test Mode · server-authoritative order',
  checkoutPackageSuffix: 'PACKAGE',
  checkoutFullAccess: 'Full website management access',
  checkoutFinalPayableLabel: 'Final payable · server-configured catalogue',
  checkoutBasePriceLabel: 'Package Base Price:',
  checkoutSetupFeeLabel: 'Setup fee (server catalogue):',
  checkoutTemplateAddOnLabel: 'Selected template add-on:',
    checkoutTemplateIncluded: '₹0 · included',
  checkoutGstLabel: 'GST (',
  checkoutServerConfigured: '% server-configured):',
  checkoutNoneConfigured: 'None configured',
  checkoutFinalPayableTotal: 'Final payable amount',
  checkoutTaxUnavailable: 'Server price unavailable. Do not pay until the catalogue is restored.',
  checkoutIncludedTitle: 'Package Entitlements Included:',
  checkoutIncluded1: 'Full website builder & design',
  checkoutIncluded2: 'Product, catalog & pricing',
  checkoutIncluded3: 'Order records & customers',
  checkoutIncluded4: 'Photos, banners & gallery',
  checkoutIncluded5: 'Publish & unpublish controls',
  checkoutIncluded6: 'Custom domain connection',
  checkoutBoundariesTitle: 'Important Package Boundaries:',
  checkoutBilledTo: 'Billed to:',
  checkoutCustomer: 'Customer',
  checkoutSignedInAccount: 'Signed-in account',
  checkoutVerifiedAccount: '✓ Verified Account',
  checkoutOfficialGateway: 'Preview Test Gateway',
  checkoutPaymentMethods: 'No real money · server-verified Razorpay Test order',
  checkoutBlocked: 'Checkout Blocked — Owner Review Pending',
  checkoutOpening: 'Opening Razorpay Test checkout...',
  checkoutCta: 'Continue to Razorpay Test checkout',
  checkoutCustomizeDraft: 'Customize Draft in Builder First',
  checkoutCancel: 'Cancel',
  checkoutCloseModal: 'Close modal',
  checkoutFinalPayableInline: 'Final payable',
  contactConsentAria: 'I agree to receive a WhatsApp reply about this inquiry',
  policyDraftReviewNotice:
    'This draft is published for review only and is not binding. Razorpay checkout remains blocked until Owner approval and legal review where required.',
  policyConfirmedOnlyNotice:
    'This page states only confirmed platform behaviour. Items marked pending require owner-provided information before they are published as binding terms.',
  policyPendingHeading: 'Pending owner confirmation',
  policyContactHeading: 'Verified contact channels',
  policyContactIntro:
    'Use these confirmed channels for questions. Never send passwords, OTPs, API keys, bank details or documents.',
  policyNavPrivacy: 'Privacy',
  policyNavTerms: 'Terms',
  policyNavRefund: 'Refund',
  policyNavShipping: 'Shipping',
  policyNavCancellation: 'Cancellation',
  policyNavBackToStudio: 'Back to studio',
  customerTemplateChoiceTitle: 'Choose Your Website Design',
  customerTemplateChoiceSubtitle:
    'Select a ready-made design for your business and customize it with your own brand.',
  customerPackageChoiceTitle: 'Get Your Complete Business Website',
  customerPackageChoiceSubtitle:
    'We customize and prepare your business website based on your requirements.',
  platformEyebrow: 'VIJAY VISUALS Platform',
  marketplaceExploreNote:
    'Explore published multi-tenant storefronts on Vijay Visuals · Seeded demo stores are labeled “Demo · sample data”',
  marketplaceEmpty:
    'No published storefronts match this category yet. Launch the first one in seconds with the Website Builder.',
  buildCategoryWebsite: 'Build a Website in This Category',
  demoSampleData: 'Demo · sample data',
  codUpi: 'COD & UPI',
  onlyUpi: 'UPI',
  openDemoStorefront: 'Open Demo Storefront',
  checkoutSignInRequired: 'Please sign in first to review and purchase your website package.',
  checkoutPriceUnavailable: 'Server-authoritative price is unavailable. Checkout is blocked until it is restored.',
  checkoutVerifyFailed: 'Payment verification failed.',
  checkoutDismissed: 'Razorpay Test checkout was closed.',
  checkoutInitFailed: 'Unable to initialize Razorpay Test checkout.',
  proposalDetailsRequired: 'Complete your name, email, phone, and business name to lock this quotation.',
  proposalLockedPrefix: 'Locked Quotation',
  proposalLockedSuffix: 'saved! View & accept it in Dashboards.',
  proposalLockFailed: 'Unable to lock quotation.',
  proposalNameLabel: 'Your Name',
  proposalBusinessLabel: 'Business Name',
  proposalEmailLabel: 'Email',
  proposalPhoneLabel: 'Phone / WhatsApp',
  proposalLocking: 'Locking Quotation...',
  proposalGenerate: 'Generate Locked Quotation',
  thirdPartyNoteFallback:
    'Excludes third-party domain registration/renewal, Razorpay MDR, WhatsApp Business API, and external hosting renewals.',
  workflowSteps:
    '1. Sign In|2. Select Package|3. Choose Industry|4. Pick Template|5. Brand & Colors|6. Add Catalog|7. Preview Subdomain|8. Connect Domain|9. Verify DNS & SSL|10. Configure SEO|11. Enable Payments|12. Setup Delivery|13. Publish Live|14. Track Orders & AI',
  inquiryFailed: 'Unable to send inquiry.',
  projectInquirySubject: 'Project Inquiry',
  checkoutBoundaryDomain:
    '• Custom Domain: Customer provides and owns their own domain (e.g. from Cloudflare or GoDaddy). Domain registration and renewal fees are paid directly to your registrar and are not included.',
  checkoutBoundaryHosting:
    '• Hosting & Email: Platform edge hosting is supplied under the platform arrangement; third-party hosting, renewals, storage overages and business email accounts are not included and are billed separately where applicable.',
  checkoutBoundaryGateway:
    '• Payment Gateway: Platform package purchases settle via official Razorpay Payments. Merchant approval, gateway MDR, settlement charges and store-customer split arrangements are separate and subject to the provider’s approval.',
  // ============================================================================
  // Customer Journey & Transparent Pricing (New Customer-Friendly Sections)
  // ============================================================================
  journeyKicker: 'Your Business, Online in 4 Simple Steps',
  journeyTitle: 'Build Your Own Business Website & E-Commerce Store',
  journeySubtitle: 'Choose a design, select your package, add your domain and hosting, and launch your business online. Need an Android app? Add that too.',
  ctaCreateWebsite: 'Create My Website',
  ctaBuildStore: 'Build My Online Store',
  ctaGetAndroidApp: 'Get an Android App',
  ctaViewPricing: 'View Pricing',
  step1Title: 'Choose Your Business Category',
  step1Desc: 'Pick your industry — clothing, grocery, restaurant, electronics, beauty, and more.',
  step2Title: 'Select a Template',
  step2Desc: 'Choose from 49 ready-to-customize designs (13 free + 36 premium). Template changes the look, not package features.',
  step3Title: 'Choose Package & Services',
  step3Desc: 'Select Starter, Business, E-Commerce, Website+PWA, or Enterprise. Add domain, hosting, or Android app.',
  step4Title: 'Preview, Purchase & Manage',
  step4Desc: 'Review the full cost breakdown, pay via Razorpay, and manage everything from your dashboard.',
  packageSectionKicker: 'Transparent Package Pricing',
  packageSectionTitle: 'Choose Your Package',
  packageSectionSubtitle: 'All prices are proposed and subject to Owner approval. GST included where applicable. Templates are included at no extra charge.',
  packageStarter: 'Starter Website',
  packageStarterPrice: '₹2,999',
  packageStarterDesc: 'Perfect for small businesses and freelancers who need a professional online presence.',
  packageBusiness: 'Business Website',
  packageBusinessPrice: '₹7,999',
  packageBusinessDesc: 'For growing businesses that need more pages, catalogue and enquiry features.',
  packageEcommerce: 'E-Commerce Website',
  packageEcommercePrice: '₹14,999',
  packageEcommerceDesc: 'Sell products online with catalogue, cart, checkout and order management.',
  packagePwa: 'Website + PWA',
  packagePwaPrice: '₹22,999',
  packagePwaDesc: 'Website plus an installable Progressive Web App for mobile customers.',
  packageEnterprise: 'Enterprise',
  packageEnterprisePrice: '₹49,999 onwards',
  packageEnterpriseDesc: 'Custom solution for large businesses with dedicated support.',
  packageIncludedTitle: 'Included:',
  packageExcludedTitle: 'Not Included:',
  packageFeatureTemplate: 'One selected premium template (36 premium designs available; 13 free templates included)',
  packageFeaturePages: 'Up to 7 agreed website pages',
  packageFeatureBranding: 'Business logo, brand colours and details',
  packageFeatureCatalogue: 'Product/service catalogue setup',
  packageFeatureWhatsApp: 'WhatsApp enquiry integration',
  packageFeatureContact: 'Contact form and Google Maps integration',
  packageFeatureResponsive: 'Responsive desktop, tablet and mobile design',
  packageFeatureSeo: 'Basic SEO setup',
  packageFeatureDashboard: 'Customer Dashboard access',
  packageFeatureSupport: '30 days of technical support after handover',
  packageExclusionDomain: 'Custom domain registration and renewal (paid separately to registrar)',
  packageExclusionHosting: 'Hosting charges and renewals (paid separately)',
  packageExclusionGateway: 'Payment gateway merchant approval, MDR and settlement charges',
  packageExclusionCustom: 'Custom development, integrations and data migration',
  packageExclusionContent: 'Content creation, photography and paid marketing',
  packageExclusionMaintenance: 'Ongoing paid maintenance after support period',
  packageDraftNotice: 'DRAFT — Prices and features subject to Owner approval. Not activated for purchase until approved.',
  packageRenewalTitle: 'Renewal Charges (Year 2 onwards)',
  packageRenewalNote: 'Package renewal charges apply from the second year. Domain and hosting renewals are billed separately by their providers.',
  domainSectionKicker: 'Choose Your Domain (Optional)',
  domainSectionTitle: 'Domain Registration & Renewal',
  domainSectionSubtitle: 'Domain ownership belongs to you. Connect your existing domain or register a new one.',
  domainInLabel: '.in Domain',
  domainInPrice: '₹999/year',
  domainComLabel: '.com Domain',
  domainComPrice: '₹1,499/year',
  domainNote1: 'Domain registration is for one year unless explicitly stated otherwise.',
  domainNote2: 'Renewal price may differ and will be displayed before purchase.',
  domainNote3: 'Domain availability is subject to registrar confirmation.',
  domainNote4: 'Customers who already own a domain can connect it at no registration charge.',
  domainDraftNotice: 'DRAFT — Domain prices subject to Owner approval and provider wholesale rate verification.',
  hostingSectionKicker: 'Hosting (Optional)',
  hostingSectionTitle: 'Yearly Hosting Options',
  hostingSectionSubtitle: 'Hosting is separate from website development unless a bundle explicitly includes it.',
  hostingStarter: 'Starter Hosting',
  hostingStarterPrice: '₹1,999/year',
  hostingStarterDesc: 'For starter websites with basic storage and bandwidth.',
  hostingBusiness: 'Business Hosting',
  hostingBusinessPrice: '₹2,999/year',
  hostingBusinessDesc: 'For business websites with more storage, bandwidth and backups.',
  hostingEcommerce: 'E-Commerce Hosting',
  hostingEcommercePrice: '₹4,999/year',
  hostingEcommerceDesc: 'For online stores with higher storage, bandwidth and SSL.',
  hostingPwa: 'Website + PWA Hosting',
  hostingPwaPrice: '₹5,999/year',
  hostingPwaDesc: 'For Website + PWA packages with enhanced storage and bandwidth.',
  hostingNote1: 'Actual storage, bandwidth, backup, SSL, uptime and support limits apply.',
  hostingNote2: 'Annual renewal price is shown before checkout.',
  hostingNote3: 'Existing hosting customers can select "I already have hosting".',
  hostingDraftNotice: 'DRAFT — Hosting prices subject to Owner approval and provider compatibility verification.',
  bundleSectionKicker: 'Bundle Calculator',
  bundleSectionTitle: 'Website + Domain + Hosting Bundle',
  bundleSectionSubtitle: 'Calculate your first-year total. All figures are illustrative until Owner-approved prices are activated.',
  bundlePackage: 'Package',
  bundleDomain: 'Domain',
  bundleHosting: 'Hosting',
  bundleAndroidApp: 'Android App',
  bundleFirstYear: 'First-Year Total',
  bundleSecondYear: 'Second-Year Renewal',
  bundleGst: 'GST',
  bundleRemove: 'Remove',
  bundleAlreadyHave: 'I already have this',
  bundleCalculate: 'Calculate Total',
  bundleDraftNotice: 'DRAFT — Calculator uses proposed prices. Actual totals confirmed before checkout.',
  bundleStarterTotal: 'Starter + .in domain + Starter hosting = ₹5,997 before GST',
  bundleBusinessTotal: 'Business + .in domain + Business hosting = ₹11,997 before GST',
  bundleEcommerceTotal: 'E-Commerce + .in domain + E-Commerce hosting = ₹21,997 before GST',
  bundlePwaTotal: 'Website + PWA + .in domain + corresponding hosting = ₹29,997 before GST',
  androidSectionKicker: 'Android App (Optional)',
  androidSectionTitle: 'Android App Development & Play Store Publishing',
  androidSectionSubtitle: 'A native Android app is a separate service from your website and PWA.',
  androidPrice: 'Starting ₹34,999',
  androidNote1: 'A PWA is not the same as a native Android app.',
  androidNote2: 'Native Android app development is a separate service.',
  androidNote3: 'You own your Google Play Developer account.',
  androidNote4: 'Google Play Developer registration fee ($25 USD) is paid directly to Google.',
  androidNote5: 'Play Store review and approval are controlled by Google — we never guarantee approval or a fixed publishing date.',
  androidNote6: 'New personal developer accounts may have additional testing requirements.',
  androidNote7: 'App maintenance, updates and additional features have separate transparent pricing.',
  androidDraftNotice: 'DRAFT — Android app price subject to Owner approval and technical verification.',
  razorpaySectionKicker: 'Secure Online Payments',
  razorpaySectionTitle: 'Payments with Razorpay',
  razorpaySectionSubtitle: 'Razorpay is the only platform payment gateway. Preview/Test Mode only — no real payments.',
  razorpayCustomerTitle: 'For Package Purchases',
  razorpayCustomerDesc: 'Platform package purchases use the approved Razorpay checkout integration. Payments are verified server-side. Order confirmation is displayed only after verified payment success. GST and total amount are shown before payment.',
  razorpaySellerTitle: 'For Sellers Using E-Commerce Websites',
  razorpaySellerDesc: 'Sellers must have their own approved Razorpay merchant account and complete merchant KYC. Buyers on seller websites are never asked to complete merchant KYC. Seller sales are not routed into the Vijay Visuals bank account. No automatic commission splitting unless Razorpay Route is approved.',
  razorpayNote1: 'Razorpay gateway charges are separate from VIJAY VISUALS package charges.',
  razorpayNote2: 'Subject to the seller’s actual Razorpay agreement and current pricing.',
  razorpayNote3: 'Razorpay Production Live remains disabled until provider approval and Owner authorization.',
  razorpayGatewayNotice: 'Razorpay Test Mode is the only active payment gateway.',

  // SaaS product modules
  saasModuleTitle: 'SaaS Product Modules',
  saasModuleSubtitle: 'Add-on business modules for restaurants, loyalty programs, digital business cards, demo bookings, Google reviews, and tenant module management.',
  saasVcardsTitle: 'Digital Business Cards',
  saasVcardsSubtitle: 'Create and share NFC-enabled digital business cards with QR codes, contact capture, and analytics.',
  saasVcardCreate: 'Create Digital Business Card',
  saasVcardUpdate: 'Update Digital Business Card',
  saasVcardList: 'My Digital Business Cards',
  saasVcardAnalytics: 'Card Analytics',
  saasLoyaltyTitle: 'Loyalty Programs',
  saasLoyaltySubtitle: 'Run points-based loyalty programs with customer enrollment, transactions, and rewards.',
  saasLoyaltyCreate: 'Create Loyalty Program',
  saasLoyaltyList: 'My Loyalty Programs',
  saasLoyaltyCustomers: 'Loyalty Customers',
  saasLoyaltyTransactions: 'Loyalty Transactions',
  saasLoyaltyRewards: 'Loyalty Rewards',
  saasRestaurantTitle: 'Restaurant Management',
  saasRestaurantSubtitle: 'Manage restaurant menu, categories, orders, and online presence.',
  saasRestaurantCreate: 'Create Restaurant',
  saasRestaurantList: 'My Restaurants',
  saasRestaurantMenu: 'Menu Items',
  saasRestaurantOrders: 'Restaurant Orders',
  saasRestaurantCategories: 'Menu Categories',
  saasDemoBookingsTitle: 'Demo Bookings',
  saasDemoBookingsSubtitle: 'Book product demos, consultations, and service appointments.',
  saasDemoBookingCreate: 'Book a Demo',
  saasDemoBookingList: 'My Demo Bookings',
  saasReviewsTitle: 'Google Reviews',
  saasReviewsSubtitle: 'Connect Google My Business and manage customer reviews.',
  saasReviewsConnect: 'Connect Google My Business',
  saasReviewsList: 'Google Reviews',
  saasTenantModulesTitle: 'Tenant Modules',
  saasTenantModulesSubtitle: 'Enable or disable SaaS modules per tenant website.',
  saasTenantModulesList: 'Tenant Modules',
  saasFeatureUnavailable: 'This SaaS module is not available for your current package.',
  saasFeatureComingSoon: 'Coming soon — enabled by the platform owner.',
};

export const I18N: Record<Lang, Record<string, string>> = {
  en: EN_STRINGS,
  te: {
    ...EN_STRINGS,
    ...PUBLIC_CONTENT_TE,
    ...POLICY_CONTENT_TE,
    navStudio: 'స్టూడియో',
    navBuilder: 'వెబ్ బిల్డర్',
    navMarketplace: 'మార్కెట్',
    navDashboards: 'డాష్‌బోర్డ్',
    navAi: 'AI సెంటర్',
    signIn: 'సైన్ ఇన్',
    signOut: 'సైన్ అవుట్',
    heroKicker: 'విజయ్ విజువల్స్ · భారతదేశంలో తయారైంది. ప్రపంచం కోసం నిర్మించబడింది.',
    heroTitle: 'మీ సొంత వ్యాపార వెబ్‌సైట్ & ఈ-కామర్స్ స్టోర్‌ను నిర్మించండి',
    heroSubtitle:
      '16 వ్యాపార విభాగాల కోసం వెబ్‌సైట్ బిల్డర్, ఈ-కామర్స్, 12 భాషలు, మల్టీ-కరెన్సీ, కస్టమ్ డొమైన్, SEO టూల్స్, డెలివరీ మరియు కాన్ఫిగర్ చేసినప్పుడు ఐచ్ఛిక Gemini AI కంటెంట్ టూల్స్.',
    heroSupportingText: 'ఒక డిజైన్‌ను ఎంచుకోండి, మీ ప్యాకేజీని ఎంచుకోండి, మీ డొమైన్ మరియు హోస్టింగ్‌ని జోడించండి, మరియు మీ వ్యాపారాన్ని ఆన్‌లైన్‌లో ప్రారంభించండి. మీకు ఆండ్రాయిడ్ యాప్ కావాలా? దాన్ని కూడా జోడించండి.',
    ctaLaunchBuilder: 'వెబ్‌సైట్ బిల్డర్ తెరవండి',
    ctaExploreStores: 'లైవ్ స్టోర్స్ చూడండి',
    ctaWhatsApp: 'వాట్సాప్‌లో సంప్రదించండి',
    liveStoresTitle: 'లైవ్ బిజినెస్ స్టోర్‌ఫ్రంట్‌లు',
    liveStoresSubtitle: 'ఏదైనా స్టోర్ తెరిచి షాపింగ్, బుకింగ్స్, కాన్ఫిగర్ చేసిన కూపన్లు, చెకౌట్ పరీక్షించండి. GST ఇన్\u200cవాయిస్, AI కాంసియర్\u200cజ్ చేర్చబడవు.',
    pricingTitle: 'పారదర్శక ప్యాకేజీలు & లైసెన్సింగ్',
    pricingSubtitle: 'వెబ్‌సైట్ మాత్రమే తీసుకోవచ్చు లేదా అవసరమైనప్పుడు PWA, స్టోరేజ్, AI క్రెడిట్స్ జోడించవచ్చు.',
    trackOrder: 'ఆర్డర్ ట్రాక్ చేయండి',
    openStore: 'స్టోర్ తెరవండి',
    websiteOnly: 'వెబ్‌సైట్ మాత్రమే',
    websitePlusPwa: 'వెబ్‌సైట్ + PWA',
    customerTemplateChoiceTitle: 'మీ వెబ్\u200cసైట్ డిజైన్\u200cను ఎంచుకోండి',
    customerTemplateChoiceSubtitle:
      'మీ వ్యాపారం కోసం సిద్ధంగా ఉన్న డిజైన్\u200cను ఎంచుకుని మీ బ్రాండ్\u200cతో అనుకూలీకరించండి.',
    customerPackageChoiceTitle: 'మీ పూర్తి వ్యాపార వెబ్\u200cసైట్\u200cను పొందండి',
    customerPackageChoiceSubtitle:
      'మీ అవసరాల ఆధారంగా మేము మీ వ్యాపార వెబ్\u200cసైట్\u200cను అనుకూలీకరించి సిద్ధం చేస్తాము.',
    quickLanguageSwitcher: 'త్వరిత భాషా మార్పిడి',
    partialTranslationNotice: 'అనువాదం పాక్షికం — అందుబాటులో లేనిచోట ఇంగ్లీష్ చూపబడుతుంది.',
    indicativeFxDisclosure: 'కేవలం సూచన — INR నుంచి మార్చబడింది; చెల్లింపు/సెటిల్\u200cమెంట్ INR లోనే జరుగుతుంది.',
    marketplaceKicker: `మల్టీ-టెనెంట్ స్టోర్\u200cఫ్రంట్\u200cలు · ${CORE_BUSINESS_CATEGORY_COUNT} వ్యాపార విభాగాలు`,
    marketplaceDemoBadge: 'ప్రివ్యూ డైరెక్టరీ · డెమో స్టోర్లు కింద గుర్తించబడ్డాయి',
    searchStorefrontsPlaceholder: 'స్టోర్\u200cఫ్రంట్\u200cలు వెతకండి...',
    createYourBusinessSite: 'మీ వ్యాపార సైట్\u200cను సృష్టించండి',
    allCategories: 'అన్ని విభాగాలు',
    templatesStatSuffix: 'టెంప్లేట్లు',
    coreStatIndustryGroups: 'విస్తృత పరిశ్రమ గుంపులు',
    coreStatReadyTemplates: 'సిద్ధంగా ఉన్న టెంప్లేట్లు',
    customWebDesignTitle: 'కస్టమ్ వెబ్ డిజైన్',
    customWebDesignDesc: 'రెస్పాన్సివ్ స్టోర్\u200cఫ్రంట్\u200cలు, కస్టమ్ డొమైన్లు మరియు PWAలు',
    rolePortalsTitle: '4 పాత్రల పోర్టల్\u200cలు',
    rolePortalsDesc: 'యజమాని, కస్టమర్, డెలివరీ మరియు సూపర్ అడ్మిన్',
    aboutKicker: 'విజయ్ విజువల్స్ గురించి',
    aboutTitle: 'నిజమైన భారతీయ మరియు గ్లోబల్ వ్యాపార యజమానుల కోసం',
    aboutBody:
      'స్వతంత్ర బౌటిక్\u200cలు, రెస్టారెంట్లు, క్లినిక్\u200cలు, ఆభరణ దుకాణాలు, హోల్\u200cసేలర్లు మరియు సర్వీస్ స్టూడియోలు ఏజెన్సీ లాక్\u200cఇన్ లేకుండా తమ సొంత URL, కేటలాగ్, ఫోటో గ్యాలరీ, ఆర్డర్ చెకౌట్ మరియు ఇన్\u200cస్టాల్ చేయగల మొబైల్ యాప్ అనుభవంతో స్వతంత్ర మల్టీ-టెనెంట్ స్టోర్\u200cఫ్రంట్\u200cను ప్రారంభించడానికి విజయ్ విజువల్స్ సహాయపడుతుంది.',
    launchYourWebsite: 'మీ వెబ్\u200cసైట్\u200cను ప్రారంభించండి',
    exploreLiveWebsites: 'లైవ్ వెబ్\u200cసైట్\u200cలు చూడండి',
    aboutFeature1Title: 'పూర్తి మల్టీ-ఇమేజ్ ఈ-కామర్స్',
    aboutFeature1Desc:
      'బహుళ ఫోటోలు, వేరియంట్లు, MRP vs సేల్ ధరలు, హోల్\u200cసేల్ టియర్లు, స్టాక్ ట్రాకింగ్, ఫీచర్డ్/బెస్ట్\u200cసెల్లర్లు మరియు కస్టమర్ రివ్యూలతో ఉత్పత్తులను నిర్వహించండి.',
    aboutFeature2Title: 'నిరంతర కార్ట్ & ధృవీకరించబడిన చెకౌట్',
    aboutFeature2Desc:
      'సర్వర్-ధృవీకరించిన స్టాక్, కూపన్ తగ్గింపులు, డెలివరీ ఫీజులు, నగరం/పిన్\u200cకోడ్ చిరునామా, COD, UPI, Razorpay Payments మరియు వాట్సాప్\u200cతో కార్ట్\u200cలో జోడించండి లేదా ఇప్పుడే కొనండి.',
    aboutFeature3Title: 'బిజినెస్ గ్యాలరీ & మీడియా ఆల్బమ్\u200cలు',
    aboutFeature3Desc:
      'లోగోలు, హీరో బ్యానర్లు మరియు విభాగాల వారీగా ప్రాజెక్ట్/ఉత్పత్తి గ్యాలరీలను ఫుల్\u200cస్క్రీన్ లైట్\u200cబాక్స్\u200cతో అప్\u200cలోడ్ చేయండి.',
    aboutFeature4Title: 'మాడ్యులర్ టెంప్లేట్లు & ఇన్\u200cస్టాల్ PWA',
    aboutFeature4Desc:
      'ప్రతి వ్యాపారానికి కావాల్సిన మాడ్యూల్\u200cలు (కేటలాగ్, అపాయింట్\u200cమెంట్లు, కోట్స్, గ్యాలరీ, వాట్సాప్) మాత్రమే ఎనేబుల్ చేసి, ఆ వ్యాపారానికి ఇన్\u200cస్టాల్ చేయగల PWA మానిఫెస్ట్ జోడించండి.',
    portfolioKicker: 'ఉదాహరణ స్టూడియో వర్క్\u200cలు',
    portfolioTitle: 'నమూనా స్టోర్\u200cఫ్రంట్\u200cలు & స్టూడియో కమిషన్లు',
    portfolioDisclosure:
      'కేవలం ప్రదర్శన కోసం: కింది పేర్లు, కోట్స్ మరియు వర్క్\u200cఫ్లో వివరాలు నమూనా కాపీ; ధృవీకరించిన కస్టమర్ టెస్టిమోనియల్లు లేదా కొలిచిన ఫలితాలు కావు.',
    inspectSampleStorefront: 'నమూనా స్టోర్\u200cఫ్రంట్\u200cను పరిశీలించండి',
    sampleTestimonialsTitle: 'నమూనా టెస్టిమోనియల్లు',
    testimonialDisclosure: 'కేవలం ఉదాహరణ · ధృవీకరించిన కస్టమర్ సమీక్షలు కావు',
    pricingKicker: 'సూపర్ అడ్మిన్ కాన్ఫిగర్ చేసే ధరలు · మూడో పక్ష ఖర్చుల స్పష్టమైన వెల్లడి',
    priceIncludesPwa: 'ఐచ్ఛిక PWA చేర్చబడింది',
    priceEditableStarting: 'సవరించగల ప్రారంభ ధర',
    buyNowPrefix: 'ఇప్పుడే కొనండి',
    draftFirst: 'ముందుగా డ్రాఫ్ట్ (ఉచితం)',
    addToQuote: '+ కోట్\u200cలో జోడించండి',
    inQuote: 'కోట్\u200cలో ఉంది ✓',
    cartTitle: 'ప్లాట్\u200cఫామ్ ప్యాకేజీ కార్ట్ & రద్దీ బిల్డర్',
    cartSubtitle: 'ప్రాథమిక ధరలు Cloudflare D1 నుంచి సర్వర్ వైపు ధృవీకరించబడతాయి. వర్తించే పన్నులు చెల్లింపు ముందు ధృవీకరించబడతాయి.',
    billingMonthly: 'నెలవారీ',
    billingYearly: 'వార్షిక (-15% పునరావృతం)',
    cartSummaryTitle: 'సర్వర్-ధృవీకరించిన కోట్ సారాంశం',
    cartOneTimeSubtotal: 'ఒకసారి సెటప్ ఉపమొత్తం',
    cartRecurringSubtotal: 'పునరావృత ఉపమొత్తం',
    cartApplicableTaxes: 'వర్తించే పన్నులు',
    cartBaseSubtotal: 'ప్రాథమిక ఉపమొత్తం',
    cartTaxesConfirmed: 'వర్తించే పన్నులు చెల్లింపు ముందు ధృవీకరించబడతాయి.',
    saveLockQuote: 'అధికారిక కోట్\u200cను భద్రపరచి లాక్ చేయండి',
    lockedQuoteSaved: 'లాక్ చేసిన కోట్ భద్రపరచబడింది:',
    lockedQuoteReady: 'లైన్-ఐటెం ప్రాథమిక ధరలు లాక్ చేయబడి డాష్\u200cబోర్డ్\u200cలో సిద్ధంగా ఉన్నాయి. వర్తించే పన్నులు చెల్లింపు ముందు ధృవీకరించబడతాయి.',
    printPdf: 'ప్రింట్ / PDF',
    launchBuilder: 'వెబ్\u200cసైట్ బిల్డర్ తెరవండి',
    guidedWorkflowKicker: 'మార్గనిర్దేశిత 14-స్టెప్ లాంచ్ వర్క్\u200cఫ్లో',
    guidedWorkflowTitle: 'నమోదు నుంచి లైవ్ బిజినెస్ స్టోర్\u200cఫ్రంట్ & Google Search కనిపించడం వరకు',
    faqKicker: 'స్పష్టత & పారదర్శకత',
    faqTitle: 'తరచుగా అడిగే ప్రశ్నలు',
    contactTitle: 'ప్రాజెక్ట్ ప్రారంభించండి లేదా కస్టమ్ ప్యాకేజీ అడగండి',
    contactIntroPrefix: 'నేరుగా విజయ్ విజువల్స్ అడ్మిన్ సపోర్ట్ డెస్క్\u200cలో భద్రపరచబడుతుంది లేదా వాట్సాప్\u200cలో తక్షణమే సంప్రదించండి (',
    contactNameLabel: 'మీ పేరు',
    contactEmailLabel: 'ఇమెయిల్ చిరునామా',
    contactPhoneLabel: 'ఫోన్ / వాట్సాప్ (+91)',
    contactPhonePlaceholder: '+91 98765 43210',
    contactSubjectLabel: 'విషయం',
    contactRequirementsLabel: ' వ్యాపార అవసరాలు',
    contactRequirementsPlaceholder: 'మీ వ్యాపార విభాగం, వెబ్\u200cసైట్ మాత్రమే లేదా ఐచ్ఛిక PWA ఎంపిక మరియు సమయపరిమితి చెప్పండి...',
    contactWhatsappConsent: 'ఈ ప్రాజెక్ట్ విచారణకు వాట్సాప్\u200cలో సమాధానం పొందడానికి నేను స్పష్టంగా అంగీకరిస్తున్నాను.',
    submitInquiry: 'విచారణ పంపండి',
    submittingInquiry: 'పంపుతోంది...',
    inquiryDefaultSubject: 'కొత్త బిజినెస్ వెబ్\u200cసైట్ & ప్లాట్\u200cఫామ్ విచారణ',
    inquiryNameEmailRequired: 'దయచేసి మీ పేరు, ఇమెయిల్ మరియు ప్రాజెక్ట్ సందేశం పూర్తి చేయండి.',
    inquiryPhoneInvalid: 'చెల్లుబాటు అయ్యే భారతీయ వాట్సాప్ నంబర్ నమోదు చేయండి.',
    inquiryWhatsappOptInRequired: 'వాట్సాప్ సమాధానం కోరుతున్నందున చెల్లుబాటు అయ్యే భారతీయ నంబర్ జోడించండి.',
    inquirySavedWhatsapp: 'విచారణ భద్రపరచబడింది. వాట్సాప్:',
    inquirySavedNotice: 'విచారణ విజయ్ విజువల్స్ డెస్క్\u200cలో భద్రపరచబడింది. మా బృందం త్వరలో స్పందిస్తుంది.',
    newsletterTitle: 'విజయ్ విజువల్స్ ఉత్పత్తి అప్\u200cడేట్లు & వృద్ధి చిట్కాలు',
    newsletterSubtitle: 'స్పష్టమైన ఆమోదంతోనే. స్పామ్ లేదు — ఎప్పుడైనా అన్\u200cసబ్\u200cస్క్రైబ్ చేయండి.',
    newsletterEmailLabel: 'ప్లాట్\u200cఫామ్ అప్\u200cడేట్ల కోసం ఇమెయిల్ చిరునామా',
    newsletterOptInLabel: 'నేను అంగీకరిస్తున్నాను',
    newsletterOptInAria: 'ప్లాట్\u200cఫామ్ అప్\u200cడేట్లకు నేను అంగీకరిస్తున్నాను',
    newsletterSubscribe: 'సబ్\u200cస్క్రైబ్',
    newsletterConsentRequired: 'దయచేసి ముందుగా స్పష్టమైన ఆమోద చెక్\u200cబాక్స్\u200cను ధృవీకరించండి.',
    newsletterSubscribed: 'విజయ్ విజువల్స్ అప్\u200cడేట్లకు సబ్\u200cస్క్రైబ్ అయ్యారు!',
    newsletterFailed: 'సబ్\u200cస్క్రిప్షన్ విఫలమైంది.',
    footerTagline: 'మల్టీ-టెనెంట్ బిజినెస్ ప్లాట్\u200cఫామ్ & క్రియేటివ్ స్టూడియో',
    footerThirdPartyNotice:
      'మూడో పక్ష డొమైన్, క్లౌడ్ హోస్టింగ్, చెల్లింపు గేట్\u200cవే మరియు మెసేజింగ్ API రుసుములు విడిగా వర్తిస్తాయి. ఐచ్ఛిక PWA అనేది బ్రౌజర్\u200cలో ఇన్\u200cస్టాల్ అయ్యే వెబ్ యాప్; Play Store యాప్ కాదు.',
    footerPrivacy: 'గోప్యతా విధానం',
    footerTerms: 'నిబంధనలు',
    footerRefund: 'వాపసు',
    footerShipping: 'షిప్పింగ్',
    footerCancellation: 'రద్దు',
    footerSitemap: 'సైట్\u200cమ్యాప్',
    footerWhatsApp: 'వాట్సాప్',
    checkoutReviewTitle: 'ఆర్డర్ సారాంశం & చెకౌట్\u200cను సమీక్షించండి',
    checkoutSecureNote: 'సురక్షిత విజయ్ విజువల్స్ ప్లాట్\u200cఫామ్ కొనుగోలు · Preview Razorpay Test Mode · సర్వర్-అధికార ఆర్డర్',
    checkoutPackageSuffix: 'ప్యాకేజీ',
    checkoutFullAccess: 'పూర్తి వెబ్\u200cసైట్ నిర్వహణ యాక్సెస్',
    checkoutFinalPayableLabel: 'తుది చెల్లింపు · సర్వర్-కాన్ఫిగర్ కేటలాగ్',
    checkoutBasePriceLabel: 'ప్యాకేజీ ప్రాథమిక ధర:',
    checkoutSetupFeeLabel: 'సెటప్ ఫీజు (సర్వర్ కేటలాగ్):',
    checkoutTemplateAddOnLabel: 'ఎంచుకున్న టెంప్లేట్ యాడ్-ఆన్:',
    checkoutTemplateIncluded: '₹0 · చేర్చబడింది',
    checkoutGstLabel: 'GST (',
    checkoutServerConfigured: '% సర్వర్-కాన్ఫిగర్):',
    checkoutNoneConfigured: 'ఏమీ కాన్ఫిగర్ చేయబడలేదు',
    checkoutFinalPayableTotal: 'తుది చెల్లింపు మొత్తం',
    checkoutTaxUnavailable: 'సర్వర్ ధర అందుబాటులో లేదు. కేటలాగ్ తిరిగి వచ్చే వరకు చెల్లించవద్దు.',
    checkoutIncludedTitle: 'ప్యాకేజీలో చేర్చబడిన హక్కులు:',
    checkoutIncluded1: 'పూర్తి వెబ్\u200cసైట్ బిల్డర్ & డిజైన్',
    checkoutIncluded2: 'ఉత్పత్తి, కేటలాగ్ & ధరలు',
    checkoutIncluded3: 'ఆర్డర్ రికార్డులు & కస్టమర్లు',
    checkoutIncluded4: 'ఫోటోలు, బ్యానర్లు & గ్యాలరీ',
    checkoutIncluded5: 'ప్రచురించు & ప్రచురణ రద్దు నియంత్రణలు',
    checkoutIncluded6: 'కస్టమ్ డొమైన్ కనెక్షన్',
    checkoutBoundariesTitle: 'ముఖ్యమైన ప్యాకేజీ పరిమితులు:',
    checkoutBilledTo: 'బిల్ చేయబడిన వ్యక్తి:',
    checkoutCustomer: 'కస్టమర్',
    checkoutSignedInAccount: 'సైన్ ఇన్ అయిన ఖాతా',
    checkoutVerifiedAccount: '✓ ధృవీకరించిన ఖాతా',
    checkoutOfficialGateway: 'Preview టెస్ట్ గేట్\u200cవే',
    checkoutPaymentMethods: 'నిజమైన డబ్బు లేదు · సర్వర్-ధృవీకరించిన Razorpay Test ఆర్డర్',
    checkoutBlocked: 'చెకౌట్ నిలిపివేయబడింది — యజమాని సమీక్ష పెండింగ్\u200cలో ఉంది',
    checkoutOpening: 'Razorpay Test చెకౌట్ తెరుస్తోంది...',
    checkoutCta: 'Razorpay Test చెకౌట్\u200cకు కొనసాగండి',
    checkoutCustomizeDraft: 'ముందుగా బిల్డర్\u200cలో డ్రాఫ్ట్\u200cను అనుకూలీకరించండి',
    checkoutCancel: 'రద్దు చేయండి',
    checkoutCloseModal: 'మోడల్\u200cను మూసివేయండి',
    checkoutFinalPayableInline: 'తుది చెల్లింపు',
    contactConsentAria: 'ఈ విచారణకు వాట్సాప్\u200cలో సమాధానం పొందడానికి నేను అంగీకరిస్తున్నాను',
    policyDraftReviewNotice:
      'ఈ ముసాయిదా కేవలం సమీక్ష కోసం ప్రచురించబడింది మరియు బంధనకరమైనది కాదు. యజమాని ఆమోదం మరియు అవసరమైన చట్టపరమైన సమీక్ష వరకు Razorpay చెకౌట్ నిలిపివేయబడింది.',
    policyConfirmedOnlyNotice:
      'ఈ పేజీ ధృవీకరించిన ప్లాట్\u200cఫామ్ ప్రవర్తనను మాత్రమే పేర్కొంటుంది. పెండింగ్\u200cగా గుర్తించిన అంశాలు బంధనకర నిబంధనలుగా ప్రచురించడానికి ముందు యజమాని సమాచారం అవసరం.',
    policyPendingHeading: 'యజమాని ధృవీకరణ పెండింగ్\u200cలో ఉంది',
    policyContactHeading: 'ధృవీకరించిన సంప్రదింపు మార్గాలు',
    policyContactIntro:
      'ప్రశ్నల కోసం ఈ ధృవీకరించిన మార్గాలను ఉపయోగించండి. పాస్\u200cవర్డ్\u200cలు, OTPలు, API కీలు, బ్యాంకు వివరాలు లేదా పత్రాలు ఎప్పుడూ పంపవద్దు.',
    policyNavPrivacy: 'గోప్యత',
    policyNavTerms: 'నిబంధనలు',
    policyNavRefund: 'వాపసు',
    policyNavShipping: 'షిప్పింగ్',
    policyNavCancellation: 'రద్దు',
    policyNavBackToStudio: 'స్టూడియోకు తిరిగి వెళ్లండి',
    platformEyebrow: 'విజయ్ విజువల్స్ ప్లాట్\u200cఫామ్',
    marketplaceExploreNote:
      'విజయ్ విజువల్స్\u200cలో ప్రచురితమైన మల్టీ-టెనెంట్ స్టోర్\u200cఫ్రంట్\u200cలను చూడండి · విత్తనం వేసిన డెమో స్టోర్లు “డెమో · నమూనా డేటా”గా గుర్తించబడ్డాయి',
    marketplaceEmpty:
      'ఈ విభాగంలో ప్రచురితమైన స్టోర్\u200cఫ్రంట్\u200cలు లేవు. వెబ్\u200cసైట్ బిల్డర్\u200cతో తొలి స్టోర్\u200cను క్షణాల్లో ప్రారంభించండి.',
    buildCategoryWebsite: 'ఈ విభాగంలో వెబ్\u200cసైట్\u200cను సృష్టించండి',
    demoSampleData: 'డెమో · నమూనా డేటా',
    codUpi: 'COD & UPI',
    onlyUpi: 'UPI',
    openDemoStorefront: 'డెమో స్టోర్\u200cఫ్రంట్\u200cను తెరవండి',
    checkoutSignInRequired: 'ప్యాకేజీని సమీక్షించి కొనాలంటే ముందుగా సైన్ ఇన్ చేయండి.',
    checkoutPriceUnavailable: 'సర్వర్ అధికార ధర అందుబాటులో లేదు. పునరుద్ధరించే వరకు చెకౌట్ నిలిపివేయబడింది.',
    checkoutVerifyFailed: 'చెల్లింపు ధృవీకరణ విఫలమైంది.',
    checkoutDismissed: 'Razorpay Test చెకౌట్ విండో మూసివేయబడింది.',
    checkoutInitFailed: 'Razorpay Test చెకౌట్\u200cను ప్రారంభించలేకపోయాము.',
    proposalDetailsRequired: 'కోట్\u200cను లాక్ చేయడానికి మీ పేరు, ఇమెయిల్, ఫోన్ మరియు వ్యాపార పేరు పూర్తి చేయండి.',
    proposalLockedPrefix: 'లాక్ చేసిన కోట్',
    proposalLockedSuffix: 'భద్రపరచబడింది! డాష్\u200cబోర్డ్\u200cలో చూసి ఆమోదించండి.',
    proposalLockFailed: 'కోట్\u200cను లాక్ చేయలేకపోయాము.',
    proposalNameLabel: 'మీ పేరు',
    proposalBusinessLabel: 'వ్యాపార పేరు',
    proposalEmailLabel: 'ఇమెయిల్',
    proposalPhoneLabel: 'ఫోన్ / వాట్సాప్',
    proposalLocking: 'కోట్\u200cను లాక్ చేస్తోంది...',
    proposalGenerate: 'లాక్ చేసిన కోట్\u200cను రూపొందించండి',
    thirdPartyNoteFallback:
      'మూడో పక్ష డొమైన్ రిజిస్ట్రేషన్/పునరుద్ధరణ, Razorpay MDR, WhatsApp Business API మరియు బయటి హోస్టింగ్ పునరుద్ధరణలు చేర్చబడవు.',
    workflowSteps:
      '1. సైన్ ఇన్|2. ప్యాకేజీ ఎంచుకోండి|3. పరిశ్రమ ఎంచుకోండి|4. టెంప్లేట్ ఎంచుకోండి|5. బ్రాండ్ & రంగులు|6. కేటలాగ్ జోడించండి|7. సబ్\u200cడొమైన్ ప్రివ్యూ|8. డొమైన్ కనెక్ట్ చేయండి|9. DNS & SSL ధృవీకరించండి|10. SEO కాన్ఫిగర్ చేయండి|11. చెల్లింపులు ఎనేబుల్ చేయండి|12. డెలివరీ సెటప్|13. లైవ్\u200cలో ప్రచురించండి|14. ఆర్డర్లు & AI ట్రాక్ చేయండి',
    inquiryFailed: 'విచారణ పంపలేకపోయాము.',
    projectInquirySubject: 'ప్రాజెక్ట్ విచారణ',
    checkoutBoundaryDomain:
      '• కస్టమ్ డొమైన్: కస్టమర్ తమ సొంత డొమైన్\u200cను అందించి యాజమాన్యం కలిగి ఉంటారు (ఉదా. Cloudflare లేదా GoDaddy). రిజిస్ట్రేషన్ మరియు పునరుద్ధరణ రుసుములు రిజిస్ట్రార్\u200cకు నేరుగా చెల్లించబడతాయి; ఇవి చేర్చబడవు.',
    checkoutBoundaryHosting:
      '• హోస్టింగ్ & ఇమెయిల్: ప్లాట్\u200cఫామ్ ఏర్పాటు కింద ఎడ్జ్ హోస్టింగ్ అందించబడుతుంది; మూడో పక్ష హోస్టింగ్, పునరుద్ధరణలు, అదనపు స్టోరేజ్ మరియు వ్యాపార ఇమెయిల్ ఖాతాలు చేర్చబడవు; వర్తించే చోట విడిగా బిల్ చేయబడతాయి.',
    checkoutBoundaryGateway:
      '• చెల్లింపు గేట్\u200cవే: ప్లాట్\u200cఫామ్ ప్యాకేజీలు అధికారిక Razorpay Payments ద్వారా సెటిల్ అవుతాయి. మర్చంట్ ఆమోదం, MDR, సెటిల్\u200cమెంట్ రుసుములు మరియు స్టోర్-కస్టమర్ స్ప్లిట్ ఏర్పాట్లు విడివిడిగా ఉంటాయి; ప్రొవైడర్ ఆమోదానికి లోబడి ఉంటాయి.',
    journeyKicker: 'మీ వ్యాపారం 4 సులభమైన దశల్లో ఆన్\u200cలైన్‌లో',
    journeyTitle: 'మీ సొంత వ్యాపార వెబ్\u200cసైట్ & ఈ-కామర్స్ స్టోర్\u200cను నిర్మించండి',
    journeySubtitle: 'ఒక డిజైన్\u200cను ఎంచుకోండి, మీ ప్యాకేజీని ఎంచుకోండి, మీ డొమైన్ మరియు హోస్టింగ్\u200cను జోడించండి, మరియు మీ వ్యాపారాన్ని ఆన్\u200cలైన్‌లో ప్రారంభించండి. మీకు ఆండ్రాయిడ్ యాప్ కావాలా? దాన్ని కూడా జోడించండి.',
    ctaCreateWebsite: 'నా వెబ్\u200cసైట్‌ను సృష్టించండి',
    ctaBuildStore: 'నా ఆన్\u200cలైన్ స్టోర్‌ను నిర్మించండి',
    ctaGetAndroidApp: 'ఒక ఆండ్రాయిడ్ యాప్ పొందండి',
    ctaViewPricing: 'ధరలు చూడండి',
    step1Title: 'మీ వ్యాపార విభాగాన్ని ఎంచుకోండి',
    step1Desc: 'మీ వ్యాపార రకాన్ని ఎంచుకోండి — దుస్తులు, కిరాణా, రెస్టారెంట్, ఎలక్ట్రానిక్స్, బ్యూటీ మరియు మరిన్ని.',
    step2Title: 'ఒక టెంప్లేట్‌ను ఎంచుకోండి',
    step2Desc: '49 సిద్ధంగా ఉన్న అనుకూలీకరించగల డిజైన్ల (13 ఉచిత + 36 ప్రీమియం) నుండి ఎంచుకోండి. టెంప్లేట్ రూపాన్ని మారుస్తుంది, ప్యాకేజీ సౌకర్యాలు మారవు.',
    step3Title: 'ప్యాకేజీ & సేవలను ఎంచుకోండి',
    step3Desc: 'స్టార్టర్, బిజినెస్, ఈ-కామర్స్, వెబ్‌సైట్+PWA, లేదా ఎంటర్ప్రైజ్ ప్యాకేజీలను ఎంచుకోండి. డొమైన్, హోస్టింగ్ లేదా ఆండ్రాయిడ్ యాప్‌ను జోడించండి.',
    step4Title: 'ప్రివ్యూ, కొనుగోలు మరియు నిర్వహించండి',
    step4Desc: 'సంపూర్ణ ఖర్చు విభజనను సమీక్షించండి, Razorpay ద్వారా చెల్లించండి, మరియు మీ డాష్‌బోర్డ్ నుండి అన్నింటినీ నిర్వహించండి.',
    saasModuleTitle: 'సా pursue.modules',
    saasModuleSubtitle: 'రెస్టారెంట్లు, లాయల్టీ ప్రోగ్రామ్‌లు, డిజిటల్ వ్యాపార కార్డులు, డెమో బుకింగ్‌లు, గూగుల్ రివ్యూలు మరియు టెనెంట్ మేనేజ్‌మెంట్‌ల కోసం అడ్-ఓన్ మాడ్యూల్స్.',
    saasVcardsTitle: 'డిజిటల్ వ్యాపార కార్డులు',
    saasVcardsSubtitle: 'NFC-సమ్మతం డిజిటల్ వ్యాపార కార్డులను సృష్టించండి, పంచుకోండి. క్యూఆర్ కోడ్‌లు, సصدقاء సంబంధి, విశ్లేషణతో.',
    saasVcardCreate: 'డిజిటల్ వ్యాపార కార్డు సృష్టించండి',
    saasVcardUpdate: 'డిజిటల్ వ్యాపార కార్డు అప్‌డేట్ చేయండి',
    saasVcardList: 'నా డిజిటల్ వ్యాపార కార్డులు',
    saasVcardAnalytics: 'కార్డు విశ్లేషణ',
    saasLoyaltyTitle: 'లాయల్టీ ప్రోగ్రామ్‌లు',
    saasLoyaltySubtitle: 'కస్టమర్ నమోదు, లాయల్టీ లావాదేవీలు మరియు రివార్డులతో పాయింట్ ఆధారిత లాయల్టీ ప్రోగ్రామ్‌లు.',
    saasLoyaltyCreate: 'లాయల్టీ ప్రోగ్రామ్ సృష్టించండి',
    saasLoyaltyList: 'నా లాయల్టీ ప్రోగ్రామ్‌లు',
    saasLoyaltyCustomers: 'లాయల్టీ కస్టమర్లు',
    saasLoyaltyTransactions: 'లాయల్టీ లావాదేవీలు',
    saasLoyaltyRewards: 'లాయల్టీ రివార్డులు',
    saasRestaurantTitle: 'రెస్టారెంట్ నిర్వహణ',
    saasRestaurantSubtitle: 'రెస్టారెంట్ మెనూ, కేటగిరీలు, ఆర్డర్లు మరియు ఆన్‌లైన్ ఉనకిని నిర్వహించండి.',
    saasRestaurantCreate: 'రెస్టారెంట్ సృష్టించండి',
    saasRestaurantList: 'నా రెస్టారెంట్లు',
    saasRestaurantMenu: 'మెనూ వస్తువులు',
    saasRestaurantOrders: 'రెస్టారెంట్ ఆర్డర్లు',
    saasRestaurantCategories: 'మెనూ కేటగిరీలు',
    saasDemoBookingsTitle: 'డెమో బుకింగ్‌లు',
    saasDemoBookingsSubtitle: 'ఉತ్పాదా డెమోలు, సాంచిక సలహాలు మరియు సేవ బుకింగ్‌లను బుక్ చేయండి.',
    saasDemoBookingCreate: 'డెమో బుక్ చేయండి',
    saasDemoBookingList: 'నా డెమో బుకింగ్‌లు',
    saasReviewsTitle: 'గూగుల్ రివ్యూలు',
    saasReviewsSubtitle: 'గూగుల్ మై బిజినెస్ కనెక్ట్ చేయండి మరియు కస్టమర్ రివ్యూలను నిర్వహించండి.',
    saasReviewsConnect: 'గూగుల్ మై బిజినెస్ కనెక్ట్ చేయండి',
    saasReviewsList: 'గూగుల్ రివ్యూలు',
    saasTenantModulesTitle: 'టెనెంట్ మాడ్యూల్స్',
    saasTenantModulesSubtitle: 'ప్రతి టెనెంట్ వెబ్‌సైట్‌కు సా pursue.modules స_ENTRY చేయండి లేదా తొలగించండి.',
    saasTenantModulesList: 'టెనెంట్ మాడ్యూల్స్',
    saasFeatureUnavailable: 'ఈ సా pursue.modules మీ ప్రస్తుత ప్యాకేజీ కోసం అందుబాటులో లేదు.',
    saasFeatureComingSoon: 'త్వరలో వస్తుంది — ప్లాట్‌ఫామ్ యజమాని ద్వారా స_ENTRY చేయబడింది.',
  },
  hi: {
    ...EN_STRINGS,
    navStudio: 'स्टूडियो',
    navBuilder: 'वेब बिल्डर',
    navMarketplace: 'मार्केटप्लेस',
    navDashboards: 'डैशबोर्ड',
    navAi: 'AI सेंटर',
    signIn: 'साइन इन',
    signOut: 'साइन आउट',
    heroKicker: 'विजय विजुअल्स · मेड इन इंडिया। विश्व के लिए निर्मित।',
    heroTitle: 'हर व्यवसाय को डिजिटल बनाने का सशक्त मंच।',
    heroSubtitle:
      '16 बिजनेस श्रेणियों के लिए वेबसाइट बिल्डर, ई-कॉमर्स, 12 भाषाएं, मल्टी-करेंसी, कस्टम डोमेन कनेक्शन, SEO फील्ड और कॉन्फ़िगर होने पर वैकल्पिक Gemini AI सामग्री टूल।',
    ctaLaunchBuilder: 'वेबसाइट बिल्डर खोलें',
    ctaExploreStores: 'लाइव स्टोर्स देखें',
    ctaWhatsApp: 'व्हाट्सएप पर शुरू करें',
    liveStoresTitle: 'लाइव बिजनेस स्टोरफ्रंट',
    liveStoresSubtitle: 'किसी भी स्टोर को खोलें और शॉपिंग, अपॉइंटमेंट बुकिंग, कॉन्फ़िगर किए गए कूपन और चेकआउट देखें। GST इनवॉइस और AI कॉन्सियर्ज शामिल नहीं हैं।',
    pricingTitle: 'पारदर्शी पैकेज और लाइसेंसिंग',
    pricingSubtitle: 'केवल वेबसाइट पैकेज हमेशा उपलब्ध है; जरूरत होने पर ब्रांडेड PWA, स्टोरेज या AI क्रेडिट जोड़ें।',
    trackOrder: 'ऑर्डर ट्रैक करें',
    openStore: 'स्टोर खोलें',
    websiteOnly: 'केवल वेबसाइट',
    websitePlusPwa: 'वेबसाइट + PWA',
    saasModuleTitle: 'SaaS उत्पाद मॉड्यूल',
    saasModuleSubtitle: 'रेस्तरां, लॉयल्टी कार्यक्रम, डिजिटल बिजनेस कार्ड, डेमो बुकिंग, गूगल समीक्षा और टेनेंट मॉड्यूल प्रबंधन के लिए ऐड-ऑन व्यावसायिक मॉड्यूल.',
    saasVcardsTitle: 'डिजिटल बिजनेस कार्ड',
    saasVcardsSubtitle: 'NFC-सक्षम डिजिटल बिजनेस कार्ड बनाएं और साझा करें, QR कोड, संपर्क कैप्चर और विश्लेषण के साथ.',
    saasVcardCreate: 'डिजिटल बिजनेस कार्ड बनाएं',
    saasVcardUpdate: 'डिजिटल बिजनेस कार्ड अपडेट करें',
    saasVcardList: 'मेरे डिजिटल बिजनेस कार्ड',
    saasVcardAnalytics: 'कार्ड विश्लेषण',
    saasLoyaltyTitle: 'लॉयल्टी कार्यक्रम',
    saasLoyaltySubtitle: 'ग्राहक नामांकन, लेनदेन और पुरस्कारों के साथ अंक-आधारित लॉयल्टी कार्यक्रम चलाएं.',
    saasLoyaltyCreate: 'लॉयल्टी कार्यक्रम बनाएं',
    saasLoyaltyList: 'मेरे लॉयल्टी कार्यक्रम',
    saasLoyaltyCustomers: 'लॉयल्टी ग्राहक',
    saasLoyaltyTransactions: 'लॉयल्टी लेनदेन',
    saasLoyaltyRewards: 'लॉयल्टी पुरस्कार',
    saasRestaurantTitle: 'रेस्तरां प्रबंधन',
    saasRestaurantSubtitle: 'रेस्तरां मेनू, श्रेणियां, ऑर्डर और ऑनलाइन उपस्थिति प्रबंधित करें.',
    saasRestaurantCreate: 'रेस्तरां बनाएं',
    saasRestaurantList: 'मेरे रेस्तरां',
    saasRestaurantMenu: 'मेनू आइटम',
    saasRestaurantOrders: 'रेस्तरां ऑर्डर',
    saasRestaurantCategories: 'मेनू श्रेणियां',
    saasDemoBookingsTitle: 'डेमो बुकिंग',
    saasDemoBookingsSubtitle: 'उत्पाद डेमो, परामर्श और सेवा अपॉइंटमेंट बुक करें.',
    saasDemoBookingCreate: 'डेमो बुक करें',
    saasDemoBookingList: 'मेरे डेमो बुकिंग',
    saasReviewsTitle: 'गूगल समीक्षाएं',
    saasReviewsSubtitle: 'गूगल माई बिजनेस कनेक्ट करें और ग्राहक समीक्षाएं प्रबंधित करें.',
    saasReviewsConnect: 'गूगल माई बिजनेस कनेक्ट करें',
    saasReviewsList: 'गूगल समीक्षाएं',
    saasTenantModulesTitle: 'टेनेंट मॉड्यूल',
    saasTenantModulesSubtitle: 'प्रत्येक टेनेंट वेबसाइट के लिए SaaS मॉड्यूल सक्षम या अक्षम करें.',
    saasTenantModulesList: 'टेनेंट मॉड्यूल',
    saasFeatureUnavailable: 'यह SaaS मॉड्यूल आपके वर्तमान पैकेज के लिए उपलब्ध नहीं है.',
    saasFeatureComingSoon: 'जल्द आ रहा है - प्लेटफॉर्म मालिक द्वारा सक्षम.',
  },
  ta: {
    ...EN_STRINGS,
    navStudio: 'ஸ்டுடியோ',
    navBuilder: 'வலை உருவாக்கி',
    navMarketplace: 'சந்தை',
    navDashboards: 'டாஷ்போர்டு',
    navAi: 'AI மையம்',
    signIn: 'உள்நுழைக',
    signOut: 'வெளியேறு',
    heroKicker: 'விஜய் விஷுவல்ஸ் · இந்தியாவில் உருவானது. உலகிற்காக கட்டப்பட்டது.',
    heroTitle: 'ஒவ்வொரு வணிகத்தையும் டிஜிட்டல் மயமாக்குகிறது.',
    heroSubtitle:
      '16 வணிக பிரிவுகளுக்கான வலைத்தள உருவாக்கி, மின்-வணிகம், 12 மொழிகள், பல நாணய ஆதரவு, தனிப்பயன் டொமைன், SEO மற்றும் உள்ளமைக்கப்பட்டபோது விருப்பமான Gemini AI உள்ளடக்க கருவிகள்.',
    ctaLaunchBuilder: 'வலை உருவாக்கியை திறக்கவும்',
    ctaExploreStores: 'நேரடி கடைகளை காண்க',
    ctaWhatsApp: 'வாட்ஸ்அப்பில் தொடங்கவும்',
    liveStoresTitle: 'நேரடி வணிக கடைகள்',
    pricingTitle: 'வெளிப்படையான திட்டங்கள்',
    trackOrder: 'ஆர்டர் நிலை',
    openStore: 'கடையை திறக்கவும்',
    websiteOnly: 'வலைத்தளம் மட்டும்',
    websitePlusPwa: 'வலைத்தளம் + PWA',
  },
  kn: {
    ...EN_STRINGS,
    navStudio: 'ಸ್ಟುಡಿಯೋ',
    navBuilder: 'ವೆಬ್ ಬಿಲ್ಡರ್',
    navMarketplace: 'ಮಾರುಕಟ್ಟೆ',
    navDashboards: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    navAi: 'AI ಕೇಂದ್ರ',
    signIn: 'ಸೈನ್ ಇನ್',
    signOut: 'ಸೈನ್ ಔಟ್',
    heroKicker: 'ವಿಜಯ್ ವಿಶುವಲ್ಸ್ · ಭಾರತದಲ್ಲಿ ತಯಾರಾಗಿದೆ. ಜಗತ್ತಿಗಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ.',
    heroTitle: 'ಪ್ರತಿ ವ್ಯವಹಾರವನ್ನು ಡಿಜಿಟಲ್ ಮಾಡಲು ಶಕ್ತಿ ನೀಡುತ್ತಿದೆ.',
    heroSubtitle:
      '16 ವ್ಯವಹಾರ ವಿಭಾಗಗಳಿಗೆ ವೆಬ್‌ಸೈಟ್ ಬಿಲ್ಡರ್, ಇ-ಕಾಮರ್ಸ್, 12 ಭಾಷೆಗಳು, ಮಲ್ಟಿ-ಕರೆನ್ಸಿ, ಕಸ್ಟಮ್ ಡೊಮೇನ್, SEO ಮತ್ತು ಕಾನ್ಫಿಗರ್ ಮಾಡಿದಾಗ ಐಚ್ಛಿಕ Gemini AI ವಿಷಯ ಪರಿಕರಗಳು.',
    ctaLaunchBuilder: 'ವೆಬ್‌ಸೈಟ್ ಬಿಲ್ಡರ್ ತೆರೆಯಿರಿ',
    ctaExploreStores: 'ಲೈವ್ ಸ್ಟೋರ್‌ಗಳನ್ನು ನೋಡಿ',
    ctaWhatsApp: 'ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಪ್ರಾರಂಭಿಸಿ',
    liveStoresTitle: 'ಲೈವ್ ಬ್ಯುಸಿನೆಸ್ ಸ್ಟೋರ್‌ಗಳು',
    pricingTitle: 'ಪಾರದರ್ಶಕ ಪ್ಯಾಕೇಜ್‌ಗಳು',
    trackOrder: 'ಆರ್ಡರ್ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ',
    openStore: 'ಸ್ಟೋರ್ ತೆರೆಯಿರಿ',
    websiteOnly: 'ವೆಬ್‌ಸೈಟ್ ಮಾತ್ರ',
    websitePlusPwa: 'ವೆಬ್‌ಸೈಟ್ + PWA',
  },
  ml: {
    ...EN_STRINGS,
    navStudio: 'സ്റ്റുഡിയോ',
    navBuilder: 'വെബ് ബിൽഡർ',
    navMarketplace: 'മാർക്കറ്റ്',
    navDashboards: 'ഡാഷ്ബോർഡ്',
    navAi: 'AI സെന്റർ',
    signIn: 'സൈൻ ഇൻ',
    signOut: 'സൈൻ ഔട്ട്',
    heroKicker: 'വിജയ് വിഷ്വൽസ് · ഇന്ത്യയിൽ നിർമ്മിച്ചത്. ലോകത്തിനായി ഒരുക്കിയത്.',
    heroTitle: 'എല്ലാ ബിസിനസ്സുകളെയും ഡിജിറ്റലാക്കാൻ ശക്തി നൽകുന്നു.',
    heroSubtitle:
      '16 ബിസിനസ്സ് വിഭാഗങ്ങൾക്കായി വെബ്സൈറ്റ് ബിൽഡർ, ഇ-കൊമേഴ്സ്, 12 ഭാഷകൾ, മൾട്ടി-കറൻസി, കസ്റ്റം ഡൊമെയ്ൻ, SEO, ആവശ്യാനുസരണം Gemini AI ഉള്ളടക്ക ഉപകരണങ്ങൾ.',
    ctaLaunchBuilder: 'വെബ്സൈറ്റ് ബിൽഡർ തുറക്കുക',
    ctaExploreStores: 'ലൈവ് സ്റ്റോറുകൾ കാണുക',
    ctaWhatsApp: 'വാട്സ്ആപ്പിൽ ആരംഭിക്കുക',
    liveStoresTitle: 'ലൈവ് ബിസിനസ്സ് സ്റ്റോറുകൾ',
    pricingTitle: 'സുതാര്യമായ പാക്കേജുകൾ',
    trackOrder: 'ഓർഡർ ട്രാക്ക് ചെയ്യുക',
    openStore: 'സ്റ്റോർ തുറക്കുക',
    websiteOnly: 'വെബ്സൈറ്റ് മാത്രം',
    websitePlusPwa: 'വെബ്സൈറ്റ് + PWA',
  },
  mr: {
    ...EN_STRINGS,
    navStudio: 'स्टुडिओ',
    navBuilder: 'वेब बिल्डर',
    navMarketplace: 'मार्केटप्लेस',
    navDashboards: 'डॅशबोर्ड',
    navAi: 'AI केंद्र',
    signIn: 'साइन इन',
    signOut: 'साइन आउट',
    heroKicker: 'विजय व्हिज्युअल्स · मेड इन इंडिया. जगासाठी निर्मित.',
    heroTitle: 'प्रत्येक व्यवसायाला डिजिटल बनवण्याची ताकद.',
    heroSubtitle:
      '16 व्यवसाय श्रेणींसाठी वेबसाइट बिल्डर, ई-कॉमर्स, 12 भाषा, मल्टी-करन्सी, कस्टम डोमेन, SEO टूल्स आणि कॉन्फ़िगर केल्यावर पर्यायी Gemini AI सामग्री साधने.',
    ctaLaunchBuilder: 'वेबसाइट बिल्डर उघडा',
    ctaExploreStores: 'लाइव्ह स्टोअर्स पहा',
    ctaWhatsApp: 'व्हॉट्सॲपवर सुरू करा',
    liveStoresTitle: 'लाइव्ह बिझनेस स्टोअर्स',
    pricingTitle: 'पारदर्शक पॅकेजेस',
    trackOrder: 'ऑर्डर ट्रॅक करा',
    openStore: 'स्टोअर उघडा',
    websiteOnly: 'फक्त वेबसाइट',
    websitePlusPwa: 'वेबसाइट + PWA',
  },
  bn: {
    ...EN_STRINGS,
    navStudio: 'স্টুডিও',
    navBuilder: 'ওয়েব বিল্ডার',
    navMarketplace: 'মার্কেটপ্লেস',
    navDashboards: 'ড্যাশবোর্ড',
    navAi: 'AI সেন্টার',
    signIn: 'সাইন ইন',
    signOut: 'সাইন আউট',
    heroKicker: 'বিজয় ভিজ্যুয়ালস · ভারতে তৈরি। বিশ্বের জন্য নির্মিত।',
    heroTitle: 'প্রতিটি ব্যবসাকে ডিজিটাল হতে সক্ষম করছে।',
    heroSubtitle:
      '১৬টি ব্যবসার বিভাগের জন্য ওয়েবসাইট বিল্ডার, ই-কমার্স, ১২টি ভাষা, মাল্টি-কারেন্সি, কাস্টম ডোমেইন, SEO এবং কনফিগার হলে ঐচ্ছিক Gemini AI কন্টেন্ট টুল।',
    ctaLaunchBuilder: 'ওয়েবসাইট বিল্ডার খুলুন',
    ctaExploreStores: 'লাইভ স্টোর দেখুন',
    ctaWhatsApp: 'হোয়াটসঅ্যাপে শুরু করুন',
    liveStoresTitle: 'লাইভ বিজনেস স্টোরফ্রন্ট',
    pricingTitle: 'স্বচ্ছ প্যাকেজ ও লাইসেন্সিং',
    trackOrder: 'অর্ডার ট্র্যাক করুন',
    openStore: 'স্টোর খুলুন',
    websiteOnly: 'শুধু ওয়েবসাইট',
    websitePlusPwa: 'ওয়েবসাইট + PWA',
  },
  gu: {
    ...EN_STRINGS,
    navStudio: 'સ્ટુડિયો',
    navBuilder: 'વેબ બિલ્ડર',
    navMarketplace: 'માર્કેટપ્લેસ',
    navDashboards: 'ડેશબોર્ડ',
    navAi: 'AI સેન્ટર',
    signIn: 'સાઇન ઇન',
    signOut: 'સાઇન આઉટ',
    heroKicker: 'વિજય વિઝ્યુઅલ્સ · ભારતમાં નિર્મિત. વિશ્વ માટે બનાવેલ.',
    heroTitle: 'દરેક વ્યવસાયને ડિજિટલ બનાવવાની શક્તિ.',
    heroSubtitle:
      '16 વ્યવસાય શ્રેણીઓ માટે વેબસાઇટ બિલ્ડર, ઈ-કોમર્સ, 12 ભાષાઓ, મલ્ટી-કરન્સી, કસ્ટમ ડોમેન, SEO અને ગોઠવેલ હોય ત્યારે વૈકલ્પિક Gemini AI સામગ્રી સાધનો.',
    ctaLaunchBuilder: 'વેબસાઇટ બિલ્ડર ખોલો',
    ctaExploreStores: 'લાઇવ સ્ટોર્સ જુઓ',
    ctaWhatsApp: 'વોટ્સએપ પર શરૂ કરો',
    liveStoresTitle: 'લાઇવ બિઝનેસ સ્ટોર્સ',
    pricingTitle: 'પારદર્શક પેકેજો',
    trackOrder: 'ઓર્ડર ટ્રેક કરો',
    openStore: 'સ્ટોર ખોલો',
    websiteOnly: 'માત્ર વેબસાઇટ',
    websitePlusPwa: 'વેબસાઇટ + PWA',
  },
  pa: {
    ...EN_STRINGS,
    navStudio: 'ਸਟੂਡੀਓ',
    navBuilder: 'ਵੈੱਬ ਬਿਲਡਰ',
    navMarketplace: 'ਮਾਰਕੀਟਪਲੇਸ',
    navDashboards: 'ਡੈਸ਼ਬੋਰਡ',
    navAi: 'AI ਸੈਂਟਰ',
    signIn: 'ਸਾਈਨ ਇਨ',
    signOut: 'ਸਾਈਨ ਆਉਟ',
    heroKicker: 'ਵਿਜੇ ਵਿਜ਼ੁਅਲਸ · ਭਾਰਤ ਵਿੱਚ ਬਣਿਆ। ਦੁਨੀਆ ਲਈ ਤਿਆਰ।',
    heroTitle: 'ਹਰ ਕਾਰੋਬਾਰ ਨੂੰ ਡਿਜੀਟਲ ਬਣਾਉਣ ਦਾ ਪਲੇਟਫਾਰਮ।',
    heroSubtitle:
      '16 ਕਾਰੋਬਾਰੀ ਸ਼੍ਰੇਣੀਆਂ ਲਈ ਵੈੱਬਸਾਈਟ ਬਿਲਡਰ, ਈ-ਕਾਮਰਸ, 12 ਭਾਸ਼ਾਵਾਂ, ਮਲਟੀ-ਕਰੰਸੀ, ਕਸਟਮ ਡੋਮੇਨ, SEO ਅਤੇ ਸੰਰਚਿਤ ਹੋਣ ਤੇ ਵਿਕਲਪਿਕ Gemini AI ਸਮੱਗਰੀ ਟੂਲ।',
    ctaLaunchBuilder: 'ਵੈੱਬਸਾਈਟ ਬਿਲਡਰ ਖੋਲ੍ਹੋ',
    ctaExploreStores: 'ਲਾਈਵ ਸਟੋਰ ਦੇਖੋ',
    ctaWhatsApp: 'ਵਟਸਐਪ ’ਤੇ ਸ਼ੁਰੂ ਕਰੋ',
    liveStoresTitle: 'ਲਾਈਵ ਬਿਜ਼ਨਸ ਸਟੋਰ',
    pricingTitle: 'ਪਾਰਦਰਸ਼ੀ ਪੈਕੇਜ',
    trackOrder: 'ਆਰਡਰ ਟ੍ਰੈਕ ਕਰੋ',
    openStore: 'ਸਟੋਰ ਖੋਲ੍ਹੋ',
    websiteOnly: 'ਸਿਰਫ਼ ਵੈੱਬਸਾਈਟ',
    websitePlusPwa: 'ਵੈੱਬਸਾਈਟ + PWA',
  },
  or: {
    ...EN_STRINGS,
    navStudio: 'ଷ୍ଟୁଡିଓ',
    navBuilder: 'ୱେବ୍ ବିଲ୍ଡର୍',
    navMarketplace: 'ମାର୍କେଟପ୍ଲେସ୍',
    navDashboards: 'ଡ୍ୟାସବୋର୍ଡ',
    navAi: 'AI ସେଣ୍ଟର',
    signIn: 'ସାଇନ୍ ଇନ୍',
    signOut: 'ସାଇନ୍ ଆଉଟ୍',
    heroKicker: 'ବିଜୟ ଭିଜୁଆଲ୍ସ · ଭାରତରେ ନିର୍ମିତ। ବିଶ୍ୱ ପାଇଁ ଗଠିତ।',
    heroTitle: 'ପ୍ରତ୍ୟେକ ବ୍ୟବସାୟକୁ ଡିଜିଟାଲ୍ କରିବା ପାଇଁ ସଶକ୍ତ ପ୍ଲାଟଫର୍ମ।',
    heroSubtitle:
      '16 ବ୍ୟବସାୟ ଶ୍ରେଣୀ ପାଇଁ ୱେବସାଇଟ୍ ବିଲ୍ଡର୍, ଇ-କମର୍ସ, 12 ଭାଷା, ମଲ୍ଟି-କରେନ୍ସି, କଷ୍ଟମ୍ ଡୋମେନ୍, SEO ଏବଂ ବିନ୍ୟାସ ହେଲେ ବିକଳ୍ପ Gemini AI ବିଷୟବସ୍ତୁ ଉପକରଣ।',
    ctaLaunchBuilder: 'ୱେବସାଇଟ୍ ବିଲ୍ଡର୍ ଖୋଲନ୍ତୁ',
    ctaExploreStores: 'ଲାଇଭ୍ ଷ୍ଟୋର୍ ଦେଖନ୍ତୁ',
    ctaWhatsApp: 'ହ୍ୱାଟସଆପରେ ଆରମ୍ଭ କରନ୍ତୁ',
    liveStoresTitle: 'ଲାଇଭ୍ ବ୍ୟବସାୟ ଷ୍ଟୋରଫ୍ରଣ୍ଟ',
    pricingTitle: 'ସ୍ୱଚ୍ଛ ପ୍ୟାକେଜ୍',
    trackOrder: 'ଅର୍ଡର ଟ୍ରାକ୍ କରନ୍ତୁ',
    openStore: 'ଷ୍ଟୋର୍ ଖୋଲନ୍ତୁ',
    websiteOnly: 'କେବଳ ୱେବସାଇଟ୍',
    websitePlusPwa: 'ୱେବସାଇଟ୍ + PWA',
  },
  ur: {
    ...EN_STRINGS,
    navStudio: 'اسٹوڈیو',
    navBuilder: 'ویب بلڈر',
    navMarketplace: 'مارکیٹ پلیس',
    navDashboards: 'ڈیش بورڈ',
    navAi: 'AI سینٹر',
    signIn: 'سائن ان',
    signOut: 'سائن آؤٹ',
    heroKicker: 'وجے ویژولز · بھارت میں تیار کردہ۔ دنیا کے لیے بنایا گیا۔',
    heroTitle: 'ہر کاروبار کو ڈیجیٹل بنانے کا مضبوط پلیٹ فارم۔',
    heroSubtitle:
      '16 کاروباری شعبوں کے لیے ویب سائٹ بلڈر، ای کامرس، 12 زبانیں، ملٹی کرنسی، کسٹم ڈومین، SEO ٹولز اور ترتیب شدہ ہونے پر اختیاری Gemini AI مواد کے اوزار۔',
    ctaLaunchBuilder: 'ویب سائٹ بلڈر کھولیں',
    ctaExploreStores: 'لائیو اسٹورز دیکھیں',
    ctaWhatsApp: 'واٹس ایپ پر شروع کریں',
    liveStoresTitle: 'لائیو بزنس اسٹور فرنٹس',
    pricingTitle: 'شفاف پیکجز اور لائسنسنگ',
    trackOrder: 'آرڈر ٹریک کریں',
    openStore: 'اسٹور کھولیں',
    websiteOnly: 'صرف ویب سائٹ',
    websitePlusPwa: 'ویب سائٹ + PWA',
  },
};

export function getI18n(lang: Lang): Record<string, string> {
  return I18N[lang] || I18N.en;
}
