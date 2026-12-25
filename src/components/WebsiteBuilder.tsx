import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { BUSINESS_CATEGORIES, GLOBAL_CURRENCIES } from '../data/content';
import { TEMPLATES_DATA, BusinessTemplate } from '../lib/templatesData';
import { getTemplateVisual, TEMPLATE_VISUAL_DISCLOSURE } from '../lib/templateVisuals';
import {
  formatInr,
  describePlanCheckoutPrice,
  type PackagePriceBreakdown,
} from '../lib/customerPricing';
import { fetchPaymentReadiness, isCheckoutEnabledForHost, DEFAULT_READINESS } from '../lib/paymentReadiness';
import { RazorpayTestCheckout } from './RazorpayTestCheckout';
import {
  PACKAGE_CHECKOUT_BLOCKED_LABEL,
  PACKAGE_CHECKOUT_BLOCKED_NOTICE,
} from '../lib/packageCheckoutDisclosure';
import { apiFetch } from '../lib/api';
import { getTenantFontStack } from '../lib/fontStacks';
import { PLAN_TIERS, type PlanTier } from '@/functions/api/_planTiers';
import { CustomerLogoCustomizer } from './CustomerLogoCustomizer';
import { generateSlugFromName, validateSlug } from '../lib/slug';
import { optimizeImageFileToDataUrl } from '../lib/imageUpload';
import { useAuth } from '../hooks/useAuth';
import {
  AiSetupDraft,
  CouponRecord,
  CustomPage,
  CustomPageBlock,
  PlatformPlanRecord,
  GalleryItem,
  ProductRecord,
  ReviewRecord,
  ServiceRecord,
  TenantLogoConfig,
  TenantModules,
  TenantRecord,
} from '../types/platform';
import type { TemplateBuilderSeed } from '../lib/templateTransfer';
import {
  canAutoRestoreGuestDraft,
  clearGuestBuilderDraft,
  loadGuestBuilderDraft,
  saveGuestBuilderDraft,
  shouldOfferGuestDraftImport,
  type GuestBuilderDraft,
} from '../lib/guestBuilderDraft';
import { StorefrontView } from './StorefrontView';

import fashionBanner from '../assets/images/store_fashion_royal_1795055802960.jpg';
import electronicsBanner from '../assets/images/store_electronics_audio_1795055804216.jpg';
import diningBanner from '../assets/images/store_gourmet_dining_1795055802368.jpg';
import groceryBanner from '../assets/images/store_grocery_organic_1795055803860.jpg';
import studioBanner from '../assets/images/hero_vijay_studio_1795055804014.jpg';

interface WebsiteBuilderProps {
  initialTenantId?: number | null;
  plans?: PlatformPlanRecord[];
  templateSeed?: TemplateBuilderSeed | null;
  onTemplateSeedApplied?: () => void;
  onPublished: (tenant: TenantRecord) => void;
  onOpenStorefront: (slug: string) => void;
  onContinueToPackages?: () => void;
  onNotify: (msg: string) => void;
}

export type BuilderPlanTier = PlanTier;

const normalizeBuilderPage = (value: unknown): CustomPage | null => {
  if (!value || typeof value !== 'object') return null;
  const page = value as Partial<CustomPage>;
  const slug = String(page.slug || '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const title = String(page.title || '').trim().slice(0, 80);
  if (!slug || !title) return null;
  return {
    slug,
    title,
    content: String(page.content || '').slice(0, 2000),
    inNav: page.inNav !== false,
    blocks: Array.isArray(page.blocks) ? (page.blocks as CustomPageBlock[]).slice(0, 12) : [],
  };
};

export const PLAN_TIER_CONFIG = {
  starter_website: {
    code: 'starter-website',
    name: 'Starter Website Package',
    base: 2999,
    gst: 540,
    total: 3539,
    baseStr: '₹2,999',
    gstStr: 'Confirmed before payment',
    totalStr: 'Base ₹2,999 + applicable taxes',
    highlight: 'Essential',
    desc: 'Mobile-responsive business website across 49 templates (13 Free + 36 Premium), SEO & lead forms.',
  },
  website_only: {
    code: 'business-website',
    name: 'Business Website Package',
    base: 7999,
    gst: 1440,
    total: 9439,
    baseStr: '₹7,999',
    gstStr: 'Confirmed before payment',
    totalStr: 'Base ₹7,999 + applicable taxes',
    highlight: 'Most Popular',
    desc: 'Full website design, products, orders, gallery, publishing & custom domain connection. Domain registration/renewal and hosting are separate.',
  },
  ecommerce_website: {
    code: 'ecommerce-website',
    name: 'E-Commerce Website Package',
    base: 14999,
    gst: 2700,
    total: 17699,
    baseStr: '₹14,999',
    gstStr: 'Confirmed before payment',
    totalStr: 'Base ₹14,999 + applicable taxes',
    highlight: 'Storefront',
    desc: 'Storefront with categories, product variants, cart/checkout, configured coupons and low-stock counts in owner dashboards. Automated alerts, GST invoices and custom fulfilment workflows are not included by default.',
  },
} as Record<BuilderPlanTier, {
    code: string;
    name: string;
    base: number;
    gst: number;
    total: number;
    baseStr: string;
    gstStr: string;
    totalStr: string;
    highlight: string;
    desc: string;
  }>;

const BANNER_PRESETS = [
  { label: 'Luxury Fashion', url: fashionBanner },
  { label: 'Electronics & Tech', url: electronicsBanner },
  { label: 'Fine Dining & Food', url: diningBanner },
  { label: 'Grocery & Fresh Mart', url: groceryBanner },
  { label: 'Creative & Studio', url: studioBanner },
];

const GALLERY_CATEGORIES = ['Showcase', 'Products', 'Banners', 'Interior', 'Portfolio', 'Menu', 'Rooms', 'Events'];

function defaultBannerForCategory(cat: string): string {
  const c = (cat || '').toLowerCase();
  if (c.includes('restaurant') || c.includes('kitchen') || c.includes('bakery') || c.includes('cafe') || c.includes('hotel')) {
    return diningBanner;
  }
  if (c.includes('grocery') || c.includes('supermarket') || c.includes('medical') || c.includes('pharmacy')) {
    return groceryBanner;
  }
  if (c.includes('electronic') || c.includes('mobile') || c.includes('education') || c.includes('fitness') || c.includes('gym')) {
    return electronicsBanner;
  }
  if (c.includes('cloth') || c.includes('fashion') || c.includes('jewel') || c.includes('salon') || c.includes('beauty')) {
    return fashionBanner;
  }
  return studioBanner;
}

function defaultModulesForCategory(cat: string): TenantModules {
  const c = (cat || '').toLowerCase();
  const isServiceOrPortfolio = [
    'photography',
    'video',
    'salon',
    'spa',
    'hotel',
    'hospital',
    'clinic',
    'dental',
    'real-estate',
    'real estate',
    'travel',
    'education',
    'coaching',
    'gym',
    'fitness',
    'legal',
    'wedding',
    'event',
    'interior',
    'construction',
    'repair',
    'cleaning',
  ].some((k) => c.includes(k));

  if (isServiceOrPortfolio) {
    return {
      ecommerce: false,
      cartCheckout: false,
      gallery: true,
      bookings: true,
      whatsappOrder: true,
      reviews: true,
      wishlist: false,
      coupons: false,
      wholesale: false,
    };
  }
  return {
    ecommerce: true,
    cartCheckout: true,
    gallery: true,
    bookings: false,
    whatsappOrder: true,
    reviews: true,
    wishlist: true,
    coupons: true,
    wholesale: false,
  };
}

export const WebsiteBuilder: React.FC<WebsiteBuilderProps> = ({
  initialTenantId,
  plans,
  templateSeed,
  onTemplateSeedApplied,
  onPublished,
  onOpenStorefront,
  onContinueToPackages,
  onNotify,
}) => {
  const { profile, ownedTenants, isPlatformOwner, openAuthModal, signInWithGoogle, refreshProfile } = useAuth();
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [editingTenantId, setEditingTenantId] = useState<number | null>(null);
  const [templateSeedSource, setTemplateSeedSource] = useState<string | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [guestDraftRestored, setGuestDraftRestored] = useState(false);
  const [pendingGuestImport, setPendingGuestImport] = useState<GuestBuilderDraft | null>(null);
  const [guestDraftDismissedOnAuth, setGuestDraftDismissedOnAuth] = useState(false);
  const guestRestoreAttemptedRef = useRef(false);

  useEffect(() => {
    if (initialTenantId && ownedTenants.length > 0) {
      const found = ownedTenants.find((t) => t.id === initialTenantId);
      if (found) {
        loadExistingTenant(found);
      }
    }
  }, [initialTenantId, ownedTenants]);

  useEffect(() => {
    fetchPaymentReadiness().then(setPaymentReadiness);
  }, []);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [purchaseModalTenantId, setPurchaseModalTenantId] = useState<number | null>(null);
  const [purchaseModalWebsiteId, setPurchaseModalWebsiteId] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [paymentReadiness, setPaymentReadiness] = useState(DEFAULT_READINESS);
  const checkoutEnabled = isCheckoutEnabledForHost(paymentReadiness);

  // Core business identity
  const [name, setName] = useState('Sri Lakshmi Silks & Boutique');
  const [slug, setSlug] = useState('sri-lakshmi-silks');
  const [category, setCategory] = useState<string>('Clothing Store');
  const [templateId, setTemplateId] = useState<string>('clothing-store');
  const [templateName, setTemplateName] = useState<string>('Vastra Heritage Men & Women Apparel');
  const [templateFeatures, setTemplateFeatures] = useState<string[]>([
    'Size/colour variants',
    'Product gallery',
    'Editable fabric details',
    'WhatsApp enquiry (business number)',
  ]);
  const [templateSearch, setTemplateSearch] = useState('');
  const [tagline, setTagline] = useState('Sample handloom & festive bridal wear catalogue');
  const [heroHeadline, setHeroHeadline] = useState('');
  const [heroSubheadline, setHeroSubheadline] = useState('');
  const [ctaText, setCtaText] = useState('Explore Collection');
  const [description, setDescription] = useState(
    'Illustrative sample boutique catalogue with editable product photos, prices, variants and enquiry details. Not a real business.'
  );
  const [logoText, setLogoText] = useState('SLS');
  const [logoImage, setLogoImage] = useState('');
  const [logoConfig, setLogoConfig] = useState<TenantLogoConfig | undefined>();
  const [logoStudioOpen, setLogoStudioOpen] = useState(false);
  const [bannerImage, setBannerImage] = useState(fashionBanner);
  const [primaryColor, setPrimaryColor] = useState('#D4AF37');
  const [accentColor, setAccentColor] = useState('#0D0D12');
  const [fontFamily, setFontFamily] = useState('Cinzel');
  const [customDomain, setCustomDomain] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [language, setLanguage] = useState<'en' | 'te' | 'hi'>('en');
  // Fictional sample identity. Preview links and writes are blocked; replace these
  // fields with real, verified business details before any published use.
  const [phone, setPhone] = useState('+91 00000 00000 (sample)');
  const [whatsapp, setWhatsapp] = useState('0000000000');
  const [address, setAddress] = useState('Sample Address, Sample City — fictional');
  const [mapLocation, setMapLocation] = useState('');
  const [businessHours, setBusinessHours] = useState('Sample hours — not a real business');
  const [deliveryInfo, setDeliveryInfo] = useState('Sample delivery information — fictional; edit before publishing.');
  const [returnPolicy, setReturnPolicy] = useState('Sample return policy — fictional; edit before publishing.');
  const [socialLinks, setSocialLinks] = useState({
    instagram: '',
    facebook: '',
    youtube: '',
    website: '',
  });
  const [enabledModules, setEnabledModules] = useState<TenantModules>(() => defaultModulesForCategory('Clothing Store'));

  // Categorized Business Gallery Manager
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [galleryUploadCategory, setGalleryUploadCategory] = useState('Showcase');
  const [galleryUploading, setGalleryUploading] = useState(false);

  // Local product/service catalogue editor. Preview-only: no API writes are
  // issued from these controls in this Preview implementation.
  const [builderProducts, setBuilderProducts] = useState<ProductRecord[]>([]);
  const [builderServices, setBuilderServices] = useState<ServiceRecord[]>([]);
  const [builderCoupons, setBuilderCoupons] = useState<CouponRecord[]>([]);
  const [builderReviews, setBuilderReviews] = useState<ReviewRecord[]>([]);
  const [catalogTab, setCatalogTab] = useState<'products' | 'services'>('products');
  const [catalogDirty, setCatalogDirty] = useState(false);

  // Protect unsaved authenticated Website Builder edits from accidental tab close or reload.
  // Guest drafts auto-persist locally under vv_guest_builder_draft_v1, so guests reload cleanly.
  useEffect(() => {
    if (!(profile && (formDirty || catalogDirty)) && !catalogDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [profile, formDirty, catalogDirty]);

  // Auto-preserve builder drafts locally:
  // - Guests use versioned localStorage key vv_guest_builder_draft_v1 across reloads.
  // - Authenticated users editing an existing tenant use tenant-scoped vv_builder_draft_<id>.
  useEffect(() => {
    if (!formDirty) return;
    if (!profile && !editingTenantId) {
      saveGuestBuilderDraft({
        templateId,
        templateName,
        templateFeatures,
        category,
        name,
        slug,
        tagline,
        heroHeadline,
        heroSubheadline,
        ctaText,
        description,
        logoText,
        primaryColor,
        accentColor,
        fontFamily,
        phone,
        whatsapp,
        address,
        mapLocation,
        businessHours,
        seoTitle,
        seoDescription,
        currency,
        language,
      });
      return;
    }
    if (profile && editingTenantId) {
      try {
        const storageKey = `vv_builder_draft_${editingTenantId}`;
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            name,
            tagline,
            phone,
            whatsapp,
            address,
            mapLocation,
            businessHours,
            savedAt: new Date().toISOString(),
          })
        );
      } catch {}
    }
  }, [
    profile,
    formDirty,
    editingTenantId,
    templateId,
    templateName,
    templateFeatures,
    category,
    name,
    slug,
    tagline,
    heroHeadline,
    heroSubheadline,
    ctaText,
    description,
    logoText,
    primaryColor,
    accentColor,
    fontFamily,
    phone,
    whatsapp,
    address,
    mapLocation,
    businessHours,
    seoTitle,
    seoDescription,
    currency,
    language,
  ]);

  // Plan, PWA & Checkout config
  const [planTier, setPlanTier] = useState<BuilderPlanTier>('website_only');
  const checkoutPrice: PackagePriceBreakdown | null = useMemo(() => {
    const tier = PLAN_TIER_CONFIG[planTier] || PLAN_TIER_CONFIG.website_only;
    const selectedPlan = plans?.find((plan) => plan.code === tier.code && plan.active);
    return describePlanCheckoutPrice(selectedPlan);
  }, [plans, planTier]);
  const [pwaEnabled, setPwaEnabled] = useState(true);
  const [pwaAppName, setPwaAppName] = useState('Sri Lakshmi Silks');
  const [pwaShortName, setPwaShortName] = useState('LakshmiSilk');
  const [pwaThemeColor, setPwaThemeColor] = useState('#08080A');
  const [deliveryFee, setDeliveryFee] = useState(49);
  const [codEnabled, setCodEnabled] = useState(true);
  const [upiId, setUpiId] = useState('');

  // Form & Slug state
  const [saving, setSaving] = useState(false);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    message: string | null;
    suggestedSlug: string | null;
  }>({ checking: false, available: null, message: null, suggestedSlug: null });
  const [formError, setFormError] = useState<string | null>(null);

  // AI Business Setup Assistant
  const [aiBrief, setAiBrief] = useState('');
  const [aiLang, setAiLang] = useState<'en' | 'te' | 'hi'>('en');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiDraft, setAiDraft] = useState<AiSetupDraft | null>(null);

  // Section Order, Custom Pages, Draft Snapshots & Publish Control
  const [sectionOrder, setSectionOrder] = useState<string[]>(['hero', 'catalog', 'gallery', 'booking', 'contact']);
  const [customPages, setCustomPages] = useState<CustomPage[]>([
    {
      slug: 'about',
      title: 'About Us',
      content: 'Illustrative sample page — replace with verified business information before publishing.',
      inNav: true,
      blocks: [],
    },
    {
      slug: 'shipping-returns',
      title: 'Shipping & Returns',
      content: 'Sample delivery and return text — fictional; replace with a verified policy before publishing.',
      inNav: true,
      blocks: [],
    },
  ]);
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPageContent, setNewPageContent] = useState('');
  const [sitePublished, setSitePublished] = useState(true);
  const [versions, setVersions] = useState<Array<{ id: number; versionNumber: number; label: string; createdAt: string }>>([]);
  const [draftLabel, setDraftLabel] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    if (!q) return TEMPLATES_DATA;
    return TEMPLATES_DATA.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.badge.toLowerCase().includes(q)
    );
  }, [templateSearch]);

  const loadTenantEditorMeta = useCallback(async (tenantId: number) => {
    try {
      const [verRes, seoRes] = await Promise.all([
        apiFetch<{ versions: Array<{ id: number; versionNumber: number; label: string; createdAt: string }>; published: boolean }>(
          `/api/owner/tenants/${tenantId}/versions`
        ),
        apiFetch<{ seo: { sectionOrderJson?: string; customPagesJson?: string } }>(`/api/owner/tenants/${tenantId}/seo`),
      ]);
      setVersions(verRes.versions || []);
      setSitePublished(Boolean(verRes.published));
      if (seoRes.seo?.sectionOrderJson) {
        try {
          const parsedOrder = JSON.parse(seoRes.seo.sectionOrderJson);
          if (Array.isArray(parsedOrder) && parsedOrder.length > 0) setSectionOrder(parsedOrder);
        } catch {}
      }
      if (seoRes.seo?.customPagesJson) {
        try {
          const parsedPages = JSON.parse(seoRes.seo.customPagesJson);
          if (Array.isArray(parsedPages)) {
            const normalized = parsedPages.map(normalizeBuilderPage).filter((page): page is CustomPage => Boolean(page));
            if (normalized.length > 0 || parsedPages.length === 0) setCustomPages(normalized);
          }
        } catch {}
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    if (editingTenantId && profile) {
      loadTenantEditorMeta(editingTenantId);
    }
  }, [editingTenantId, profile, loadTenantEditorMeta]);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= sectionOrder.length) return;
    const copy = [...sectionOrder];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setSectionOrder(copy);
  };

  const handleSaveLayoutAndPages = async () => {
    if (!editingTenantId) {
      onNotify('Publish your website first, then save custom section order & navigation pages.');
      return;
    }
    try {
      await apiFetch(`/api/owner/tenants/${editingTenantId}/seo`, {
        method: 'PUT',
        body: JSON.stringify({
          sectionOrderJson: JSON.stringify(sectionOrder),
          customPagesJson: JSON.stringify(customPages),
        }),
      });
      await loadTenantEditorMeta(editingTenantId);
      setFormDirty(false);
      onNotify('Saved section order & custom navigation pages to Cloudflare D1.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save layout settings.');
    }
  };

  const handleSaveDraftSnapshot = async () => {
    if (!editingTenantId) {
      onNotify('Load an existing business site first to save a version snapshot.');
      return;
    }
    setSavingVersion(true);
    try {
      await apiFetch(`/api/owner/tenants/${editingTenantId}/versions`, {
        method: 'POST',
        body: JSON.stringify({ label: draftLabel.trim() || 'Saved Draft Snapshot' }),
      });
      setDraftLabel('');
      onNotify('Draft version snapshot saved! You can restore it anytime.');
      loadTenantEditorMeta(editingTenantId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save draft snapshot.');
    } finally {
      setSavingVersion(false);
    }
  };

  const handleRestoreVersion = async (versionId: number) => {
    if (!editingTenantId) return;
    try {
      const res = await apiFetch<{ tenant: TenantRecord; restoredVersion: number }>(
        `/api/owner/tenants/${editingTenantId}/versions/${versionId}/restore`,
        { method: 'POST' }
      );
      loadExistingTenant(res.tenant);
      await refreshProfile();
      onPublished(res.tenant);
      onNotify(`Restored website snapshot v${res.restoredVersion}!`);
      loadTenantEditorMeta(editingTenantId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to restore version.');
    }
  };

  const handleTogglePublish = async () => {
    if (!editingTenantId) return;
    try {
      const res = await apiFetch<{ tenant: TenantRecord }>(`/api/owner/tenants/${editingTenantId}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ published: !sitePublished }),
      });
      setSitePublished(res.tenant.published);
      await refreshProfile();
      onPublished(res.tenant);
      onNotify(res.tenant.published ? 'Website is now PUBLISHED live!' : 'Website switched to DRAFT / Unpublished mode.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update publish state.';
      if (
        !isPlatformOwner &&
        (msg.toLowerCase().includes('payment') ||
          msg.toLowerCase().includes('subscription') ||
          msg.toLowerCase().includes('package'))
      ) {
        setPurchaseModalTenantId(editingTenantId);
        setPurchaseModalWebsiteId(
          ownedTenants.find((t) => t.id === editingTenantId)?.websiteId || ''
        );
        setPublishModalOpen(true);
      }
      onNotify(msg);
    }
  };

  const handleGenerateAiBlueprint = async () => {
    if (!profile) {
      await signInWithGoogle();
      return;
    }
    if (aiBrief.trim().length < 12) {
      onNotify('Describe your business in at least 12 characters for the AI Setup Assistant.');
      return;
    }
    setAiGenerating(true);
    try {
      const res = await apiFetch<{ draft: AiSetupDraft }>('/api/ai/setup-assistant', {
        method: 'POST',
        body: JSON.stringify({
          businessBrief: aiBrief.trim(),
          language: aiLang,
          tenantId: editingTenantId || undefined,
        }),
      });
      setAiDraft(res.draft);
      onNotify('AI blueprint generated! Review the draft below and click Approve to apply.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI Business Setup Assistant failed.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleApproveAiDraft = () => {
    if (!aiDraft) return;
    const nextName = aiDraft.name || name;
    setName(nextName);
    if (!editingTenantId) {
      const cleanAiSlug = generateSlugFromName(aiDraft.slug || nextName);
      if (cleanAiSlug) {
        setSlug(cleanAiSlug);
        setSlugManuallyEdited(false);
      }
    }
    const validCat = BUSINESS_CATEGORIES.find((c) => c.id === aiDraft.category);
    if (validCat) {
      setCategory(validCat.label);
      setBannerImage(defaultBannerForCategory(validCat.label));
      setEnabledModules(defaultModulesForCategory(validCat.label));
    }
    if (aiDraft.tagline) setTagline(aiDraft.tagline);
    if (aiDraft.description) setDescription(aiDraft.description);
    if (aiDraft.logoText) setLogoText(aiDraft.logoText.slice(0, 5).toUpperCase());
    if (aiDraft.primaryColor?.startsWith('#')) setPrimaryColor(aiDraft.primaryColor);
    if (aiDraft.accentColor?.startsWith('#')) setAccentColor(aiDraft.accentColor);
    if (aiDraft.seoTitle) setSeoTitle(aiDraft.seoTitle);
    if (aiDraft.seoDescription) setSeoDescription(aiDraft.seoDescription);
    setLanguage(aiLang);
    setPwaAppName(aiDraft.name || pwaAppName);
    setPwaShortName((aiDraft.name || pwaShortName).slice(0, 12));
    setFormError(null);
    onNotify('Owner approved! AI blueprint applied to your website editor.');
  };

  const loadExistingTenant = (t: TenantRecord, silent = false) => {
    setEditingTenantId(t.id);
    setName(t.name);
    setSlug(t.slug);
    setSlugManuallyEdited(true);
    setFormError(null);
    setCategory(t.category || 'General Business');
    setTemplateId(t.templateId || 'general-business');
    setTemplateName(t.templateName || '');
    setTemplateFeatures(Array.isArray(t.templateFeatures) ? t.templateFeatures : []);
    setTagline(t.tagline || '');
    setHeroHeadline(t.heroHeadline || '');
    setHeroSubheadline(t.heroSubheadline || '');
    setCtaText(t.ctaText || 'Explore Collection');
    setDescription(t.description || '');
    setLogoText(t.logoText || 'VV');
    setLogoImage(t.logoImage || getTemplateVisual(t.templateId).logo);
    setLogoConfig(t.logoConfig);
    setBannerImage(t.bannerImage || getTemplateVisual(t.templateId).hero);
    setPrimaryColor(t.primaryColor || '#D4AF37');
    setAccentColor(t.accentColor || '#0D0D12');
    setFontFamily(t.fontFamily || 'Cinzel');
    setCustomDomain(t.customDomain || '');
    setSeoTitle(t.seoTitle || '');
    setSeoDescription(t.seoDescription || '');
    setCurrency(t.currency || 'INR');
    setLanguage((['en', 'te', 'hi'].includes(t.language || '') ? t.language : 'en') as 'en' | 'te' | 'hi');
    setPhone(t.phone || '');
    setWhatsapp(t.whatsapp || '');
    setAddress(t.address || '');
    setMapLocation(t.mapLocation || '');
    setBusinessHours(t.businessHours || '');
    setDeliveryInfo(t.deliveryInfo || '');
    setReturnPolicy(t.returnPolicy || '');
    setSocialLinks({
      instagram: t.socialLinks?.instagram || '',
      facebook: t.socialLinks?.facebook || '',
      youtube: t.socialLinks?.youtube || '',
      website: t.socialLinks?.website || '',
    });
    setEnabledModules(t.enabledModules || defaultModulesForCategory(t.category));
    if (Array.isArray(t.galleryItems) && t.galleryItems.length > 0) {
      setGalleryItems(t.galleryItems);
    } else if (Array.isArray(t.galleryImages) && t.galleryImages.length > 0) {
      setGalleryItems(
        t.galleryImages.map((url, idx) => ({
          id: `gal_${idx + 1}`,
          url,
          title: '',
          description: '',
          category: 'Showcase',
          order: idx,
        }))
      );
    } else {
      setGalleryItems([]);
    }
    const VALID_TIERS = new Set<string>(PLAN_TIERS);
    setPlanTier((VALID_TIERS.has(t.planTier) ? t.planTier : 'website_only') as BuilderPlanTier);
    setPwaEnabled(Boolean(t.pwaEnabled));
    setPwaAppName(t.pwaAppName || t.name);
    setPwaShortName(t.pwaShortName || t.name.slice(0, 12));
    setPwaThemeColor(t.pwaThemeColor || '#08080A');
    setDeliveryFee(t.deliveryFee || 0);
    setCodEnabled(t.codEnabled !== false);
    setUpiId(t.upiId || '');
    setSitePublished(t.published !== false);
    if (Array.isArray(t.sectionOrder) && t.sectionOrder.length > 0) setSectionOrder(t.sectionOrder);
    if (Array.isArray(t.customPages) && t.customPages.length > 0) setCustomPages(t.customPages);
    setFormDirty(false);
    if (!silent) onNotify(`Loaded "${t.name}" into Website Builder.`);
  };

  const applyTemplateSeed = (seed: TemplateBuilderSeed) => {
    loadExistingTenant(seed.tenant, true);
    setTemplateSeedSource(seed.sourceLabel);
    setEditingTenantId(null);
    setSitePublished(false);
    setSlugManuallyEdited(true);
    setBuilderProducts(seed.products.map((product) => ({ ...product })));
    setBuilderServices(seed.services.map((service) => ({ ...service })));
    setBuilderCoupons(seed.coupons.map((coupon) => ({ ...coupon })));
    setBuilderReviews(seed.reviews.map((review) => ({ ...review })));
    setCatalogDirty(false);
    setFormDirty(true);
    setFormError(null);
    onNotify(
      `Loaded exact ${seed.templateName} design into an independent local copy. ${seed.transferNotes[0] || ''}`
    );
    onTemplateSeedApplied?.();
  };

  const applyGuestDraftToEditor = useCallback(
    (draft: GuestBuilderDraft) => {
      const visual = getTemplateVisual(draft.templateId);
      setEditingTenantId(null);
      setTemplateId(draft.templateId);
      setTemplateName(draft.templateName || visual.businessName);
      setTemplateFeatures(draft.templateFeatures);
      setCategory(draft.category || 'General Business');
      setName(draft.name);
      setSlug(draft.slug || generateSlugFromName(draft.name));
      setSlugManuallyEdited(true);
      setTagline(draft.tagline);
      setHeroHeadline(draft.heroHeadline);
      setHeroSubheadline(draft.heroSubheadline);
      setCtaText(draft.ctaText || 'Explore Collection');
      setDescription(draft.description);
      setLogoText(draft.logoText || 'VV');
      setLogoImage(visual.logo);
      setBannerImage(visual.hero);
      setPrimaryColor(draft.primaryColor || '#D4AF37');
      setAccentColor(draft.accentColor || '#0D0D12');
      setFontFamily(draft.fontFamily || 'Cinzel');
      setPhone(draft.phone);
      setWhatsapp(draft.whatsapp);
      setAddress(draft.address);
      setMapLocation(draft.mapLocation);
      setBusinessHours(draft.businessHours);
      setSeoTitle(draft.seoTitle);
      setSeoDescription(draft.seoDescription);
      setCurrency(draft.currency || 'INR');
      setLanguage(draft.language || 'en');
      setEnabledModules(defaultModulesForCategory(draft.category || 'General Business'));
      setSitePublished(false);
      setFormError(null);
      setFormDirty(true);
    },
    []
  );

  useEffect(() => {
    const draft = loadGuestBuilderDraft();
    if (!profile) {
      setPendingGuestImport(null);
      if (
        !guestRestoreAttemptedRef.current &&
        draft &&
        canAutoRestoreGuestDraft({
          profilePresent: false,
          editingTenantId,
          hasTemplateSeed: Boolean(templateSeed),
        })
      ) {
        guestRestoreAttemptedRef.current = true;
        applyGuestDraftToEditor(draft);
        setGuestDraftRestored(true);
        onNotify(`Restored local guest draft for "${draft.name}". Sign in when ready to save to your account.`);
      }
      return;
    }

    if (
      shouldOfferGuestDraftImport({
        profilePresent: true,
        guestDraft: draft,
        alreadyImportedOrDismissed: guestDraftDismissedOnAuth,
      })
    ) {
      setPendingGuestImport(draft);
    } else {
      setPendingGuestImport(null);
    }
  }, [
    profile,
    editingTenantId,
    templateSeed,
    guestDraftDismissedOnAuth,
    applyGuestDraftToEditor,
    onNotify,
  ]);

  const handleDiscardGuestDraft = () => {
    clearGuestBuilderDraft();
    setGuestDraftRestored(false);
    setPendingGuestImport(null);
    setGuestDraftDismissedOnAuth(true);
    setFormDirty(false);
    if (!editingTenantId) {
      const defaultVisual = getTemplateVisual('clothing-store');
      setTemplateId('clothing-store');
      setTemplateName('Vastra Heritage Men & Women Apparel');
      setCategory('Clothing Store');
      setName('Sri Lakshmi Silks & Boutique');
      setSlug('sri-lakshmi-silks');
      setSlugManuallyEdited(false);
      setTagline('Sample handloom & festive bridal wear catalogue');
      setHeroHeadline('');
      setHeroSubheadline('');
      setBannerImage(fashionBanner);
      setLogoImage(defaultVisual.logo);
    }
    onNotify('Cleared saved guest builder draft.');
  };

  useEffect(() => {
    if (templateSeed) applyTemplateSeed(templateSeed);
    // Handoff is consumed once by App; applying again requires a new request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateSeed]);

  const applyIndustryTemplate = (tpl: BusinessTemplate) => {
    const visual = getTemplateVisual(tpl.id);
    setTemplateId(tpl.id);
    setTemplateName(tpl.name);
    setTemplateFeatures(tpl.features);
    setCategory(tpl.category);
    setPrimaryColor(tpl.accent_color || visual.palette.accent);
    setAccentColor(visual.palette.from);
    setFontFamily(visual.fontFamily);
    setBannerImage(visual.hero);
    setLogoImage(visual.logo);
    setEnabledModules(defaultModulesForCategory(tpl.category));
    if (!editingTenantId) {
      setTagline(visual.headline);
      setHeroHeadline(visual.headline);
      setHeroSubheadline(`${visual.subheadline} ${TEMPLATE_VISUAL_DISCLOSURE}`);
      setDescription(`${visual.subheadline} ${TEMPLATE_VISUAL_DISCLOSURE} ${visual.sampleItems.map((sample) => sample.name).join(' · ')}`);
    }
    setFormDirty(true);
    onNotify(`Applied "${tpl.category}" template (${tpl.name}) with licensed category photography.`);
  };

  const updateProduct = (id: number, patch: Partial<ProductRecord>) => {
    setBuilderProducts((prev) => prev.map((product) => (product.id === id ? { ...product, ...patch } : product)));
    setCatalogDirty(true);
  };

  const addProduct = () => {
    const localId = -(Date.now() % 100000000);
    setBuilderProducts((prev) => [
      ...prev,
      {
        id: localId,
        tenantId: editingTenantId ?? -1,
        category: category || 'General',
        subcategory: 'New',
        name: 'New product',
        description: 'Describe this product clearly.',
        price: 0,
        compareAtPrice: 0,
        wholesalePrice: 0,
        minWholesaleQty: 1,
        stock: 10,
        lowStockThreshold: 2,
        imageUrl: '',
        images: [],
        videoUrl: '',
        variantsJson: '[]',
        specs: '',
        sku: '',
        barcode: '',
        featured: false,
        bestseller: false,
        rating: '5.0',
        reviewCount: 0,
        active: true,
      },
    ]);
    setCatalogDirty(true);
  };

  const removeProduct = (id: number) => {
    setBuilderProducts((prev) => prev.filter((product) => product.id !== id));
    setCatalogDirty(true);
  };

  const updateService = (id: number, patch: Partial<ServiceRecord>) => {
    setBuilderServices((prev) => prev.map((service) => (service.id === id ? { ...service, ...patch } : service)));
    setCatalogDirty(true);
  };

  const addService = () => {
    const localId = -(Date.now() % 100000000);
    setBuilderServices((prev) => [
      ...prev,
      {
        id: localId,
        tenantId: editingTenantId ?? -1,
        name: 'New service',
        description: 'Describe this service clearly.',
        category: 'General',
        price: 0,
        compareAtPrice: 0,
        durationMinutes: 0,
        sortOrder: prev.length,
        imageUrl: '',
        active: true,
      },
    ]);
    setCatalogDirty(true);
  };

  const removeService = (id: number) => {
    setBuilderServices((prev) => prev.filter((service) => service.id !== id));
    setCatalogDirty(true);
  };

  const uploadCatalogImage = async (
    file: File | undefined,
    apply: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await optimizeImageFileToDataUrl(file, 800);
      apply(dataUrl);
      setCatalogDirty(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid catalog image.');
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await optimizeImageFileToDataUrl(file, 400);
      setLogoImage(dataUrl);
      onNotify('Business logo uploaded & optimized.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid logo image.');
    }
  };

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await optimizeImageFileToDataUrl(file, 1280);
      setBannerImage(dataUrl);
      onNotify('Hero banner image uploaded & optimized.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid banner image.');
    }
  };

  const handleUploadGalleryFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setGalleryUploading(true);
    try {
      const nextItems: GalleryItem[] = [];
      for (const file of files.slice(0, Math.max(0, 18 - galleryItems.length))) {
        const url = await optimizeImageFileToDataUrl(file, 1080);
        nextItems.push({
          id: `gal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          url,
          title: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 80),
          description: '',
          category: galleryUploadCategory,
          order: galleryItems.length + nextItems.length,
        });
      }
      setGalleryItems((prev) => [...prev, ...nextItems].slice(0, 18));
      onNotify(`Added ${nextItems.length} optimized photo(s) to "${galleryUploadCategory}" album.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to upload gallery photo.');
    } finally {
      setGalleryUploading(false);
    }
  };

  const moveGalleryItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= galleryItems.length) return;
    setGalleryItems((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((g, i) => ({ ...g, order: i }));
    });
  };

  const suggestedSlugFromName = useMemo(() => generateSlugFromName(name), [name]);
  const slugValidation = useMemo(() => validateSlug(slug), [slug]);
  const sanitizedSlug = slugValidation.valid ? slugValidation.normalized : slugValidation.normalized || suggestedSlugFromName;

  const previewTenant = useMemo<TenantRecord>(
    () => ({
      id: editingTenantId ?? -1,
      websiteId: `builder-preview-${editingTenantId || 'local'}`,
      ownerUserId: typeof profile?.id === 'number' ? profile.id : null,
      name,
      slug: sanitizedSlug || 'your-store',
      category,
      templateId,
      templateName,
      templateFeatures,
      tagline,
      heroHeadline,
      heroSubheadline,
      ctaText,
      description,
      logoText,
      logoImage,
      logoConfig,
      bannerImage,
      galleryItems,
      galleryImages: galleryItems.map((item) => item.url),
      primaryColor,
      accentColor,
      fontFamily,
      customDomain,
      seoTitle,
      seoDescription,
      currency,
      language,
      phone,
      whatsapp,
      address,
      businessHours,
      deliveryInfo,
      returnPolicy,
      socialLinks,
      enabledModules,
      sectionOrder,
      customPages,
      published: false,
      status: sitePublished && editingTenantId ? 'active' : 'unpublished',
      planTier,
      pwaEnabled,
      pwaAppName,
      pwaShortName,
      pwaThemeColor,
      pwaLicenseKey: '',
      aiCreditsLimit: 0,
      aiCreditsUsed: 0,
      deliveryFee: Number(deliveryFee) || 0,
      deliveryCommissionPct: 0,
      codEnabled,
      upiId,
    }),
    [
      editingTenantId,
      profile?.id,
      name,
      sanitizedSlug,
      category,
      templateId,
      templateName,
      templateFeatures,
      tagline,
      heroHeadline,
      heroSubheadline,
      ctaText,
      description,
      logoText,
      logoImage,
      logoConfig,
      bannerImage,
      galleryItems,
      primaryColor,
      accentColor,
      fontFamily,
      customDomain,
      seoTitle,
      seoDescription,
      currency,
      language,
      phone,
      whatsapp,
      address,
      businessHours,
      deliveryInfo,
      returnPolicy,
      socialLinks,
      enabledModules,
      sectionOrder,
      customPages,
      sitePublished,
      planTier,
      pwaEnabled,
      pwaAppName,
      pwaShortName,
      pwaThemeColor,
      deliveryFee,
      codEnabled,
      upiId,
    ]
  );

  const previewData = useMemo(
    () => ({
      tenant: previewTenant,
      products: builderProducts,
      services: builderServices,
      coupons: builderCoupons,
      reviews: builderReviews,
    }),
    [previewTenant, builderProducts, builderServices, builderCoupons, builderReviews]
  );

  useEffect(() => {
    if (!slugValidation.valid) {
      setSlugStatus({
        checking: false,
        available: false,
        message: slugValidation.error,
        suggestedSlug: slugValidation.normalized || suggestedSlugFromName || null,
      });
      return;
    }

    let cancelled = false;
    setSlugStatus((prev) => ({ ...prev, checking: true }));
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ slug: slugValidation.normalized, name });
        if (editingTenantId) params.set('excludeTenantId', String(editingTenantId));
        const res = await apiFetch<{
          valid: boolean;
          available: boolean;
          error?: string;
          message?: string;
          suggestedSlug?: string;
        }>(`/api/tenants/check-slug?${params.toString()}`);
        if (cancelled) return;
        setSlugStatus({
          checking: false,
          available: res.valid && res.available,
          message: res.available ? res.message || `Available: /site/${slugValidation.normalized}` : res.error || 'Slug is not available.',
          suggestedSlug: res.suggestedSlug || null,
        });
      } catch {
        if (!cancelled) {
          setSlugStatus({ checking: false, available: null, message: null, suggestedSlug: null });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug, slugValidation.valid, slugValidation.error, slugValidation.normalized, name, suggestedSlugFromName, editingTenantId]);

  const handlePublish = async (e: React.FormEvent, publishIntent: boolean = true): Promise<boolean> => {
    e.preventDefault();
    setFormError(null);

    if (!profile) {
      openAuthModal('signin');
      onNotify('Please sign in to save or publish your website.');
      return false;
    }

    const currentCheck = validateSlug(slug);
    if (!currentCheck.valid) {
      const msg = currentCheck.error || 'Enter a valid URL slug (lowercase letters, numbers, and single hyphens).';
      setFormError(msg);
      onNotify(msg);
      return false;
    }

    setSaving(true);
    try {
      const checkParams = new URLSearchParams({ slug: currentCheck.normalized, name });
      if (editingTenantId) checkParams.set('excludeTenantId', String(editingTenantId));
      const availability = await apiFetch<{
        valid: boolean;
        available: boolean;
        error?: string;
        suggestedSlug?: string;
      }>(`/api/tenants/check-slug?${checkParams.toString()}`);

      if (!availability.valid || !availability.available) {
        const msg = availability.error || 'This website URL slug is unavailable. Choose another unique slug.';
        setSlugStatus({
          checking: false,
          available: false,
          message: msg,
          suggestedSlug: availability.suggestedSlug || null,
        });
        setFormError(msg);
        onNotify(msg);
        return false;
      }

      const orderedGallery = galleryItems.map((g, idx) => ({ ...g, order: idx }));

      const payload = {
        name: name.trim(),
        slug: currentCheck.normalized,
        category,
        templateId,
        templateName,
        templateFeatures,
        tagline: tagline.trim(),
        heroHeadline: heroHeadline.trim(),
        heroSubheadline: heroSubheadline.trim(),
        ctaText: ctaText.trim() || 'Explore Collection',
        description: description.trim(),
        logoText: logoText.trim().slice(0, 6) || 'VV',
        logoImage,
        ...(logoConfig ? { logoConfig } : {}),
        bannerImage,
        galleryItems: orderedGallery,
        galleryImages: orderedGallery.map((g) => g.url),
        primaryColor,
        accentColor,
        fontFamily,
        customDomain: customDomain.trim(),
        seoTitle: seoTitle.trim(),
        seoDescription: seoDescription.trim(),
        currency,
        language,
        phone: phone.trim(),
        whatsapp: whatsapp.replace(/\D/g, ''),
        address: address.trim(),
        mapLocation: mapLocation.trim(),
        businessHours: businessHours.trim(),
        deliveryInfo: deliveryInfo.trim(),
        returnPolicy: returnPolicy.trim(),
        socialLinks,
        enabledModules,
        sectionOrder,
        customPages,
        planTier,
        pwaEnabled: planTier !== 'website_only' && pwaEnabled,
        pwaAppName: pwaAppName.trim() || name.trim(),
        pwaShortName: (pwaShortName.trim() || name.trim()).slice(0, 12),
        pwaThemeColor,
        deliveryFee: Number(deliveryFee) || 0,
        codEnabled,
        upiId: upiId.trim(),
        published: publishIntent,
        status: publishIntent ? 'active' : 'unpublished',
      };

      if (!publishIntent) {
        const res = editingTenantId
          ? await apiFetch<{ tenant: TenantRecord }>(`/api/tenants/${editingTenantId}`, {
              method: 'PATCH',
              body: JSON.stringify(payload),
            })
          : await apiFetch<{ tenant: TenantRecord }>('/api/tenants', {
              method: 'POST',
              body: JSON.stringify(payload),
            });

        await refreshProfile();
        setEditingTenantId(res.tenant.id);
        setSitePublished(false);
        setSlug(res.tenant.slug);
        setFormError(null);
        setFormDirty(false);
        try { localStorage.removeItem(`vv_builder_draft_${res.tenant.id}`); } catch {}
        clearGuestBuilderDraft();
        setGuestDraftRestored(false);
        setPendingGuestImport(null);
        setGuestDraftDismissedOnAuth(true);
        onPublished(res.tenant);
        onNotify(`Draft saved for "${res.tenant.name}"! You can customize design, products, and gallery anytime.`);
        return true;
      }

      try {
        const res = editingTenantId
          ? await apiFetch<{ tenant: TenantRecord }>(`/api/tenants/${editingTenantId}`, {
              method: 'PATCH',
              body: JSON.stringify(payload),
            })
          : await apiFetch<{ tenant: TenantRecord }>('/api/tenants', {
              method: 'POST',
              body: JSON.stringify(payload),
            });

        await refreshProfile();
        setEditingTenantId(res.tenant.id);
        setPublishedSlug(res.tenant.slug);
        // The server can keep a site in draft/unpaid state. Only report a live
        // site when the returned record is actually published.
        const publishedStatus = String(res.tenant.status || '').toLowerCase();
        const isPublic =
          Boolean(res.tenant.published) &&
          !['unpublished', 'draft', 'private', 'suspended'].includes(publishedStatus);
        setSitePublished(isPublic);
        setSlug(res.tenant.slug);
        setFormError(null);
        setFormDirty(false);
        try { localStorage.removeItem(`vv_builder_draft_${res.tenant.id}`); } catch {}
        clearGuestBuilderDraft();
        setGuestDraftRestored(false);
        setPendingGuestImport(null);
        setGuestDraftDismissedOnAuth(true);
        onPublished(res.tenant);
        onNotify(
          isPublic
            ? editingTenantId
              ? `Saved updates to "${res.tenant.name}" — live at /site/${res.tenant.slug}.`
              : `Published "${res.tenant.name}" live at /site/${res.tenant.slug}!`
            : `Saved "${res.tenant.name}" as a draft. Complete package activation before it can go live.`
        );
        return true;
      } catch (publishErr) {
        const pMsg = publishErr instanceof Error ? publishErr.message : 'Unable to publish website.';
        const isPaymentRequired =
          pMsg.toLowerCase().includes('payment') ||
          pMsg.toLowerCase().includes('subscription') ||
          pMsg.toLowerCase().includes('package');

        if (isPaymentRequired && !isPlatformOwner) {
          let savedId = editingTenantId;
          let savedWebsiteId =
            ownedTenants.find((t) => t.id === savedId)?.websiteId || '';
          if (!savedId) {
            try {
              const draftSave = await apiFetch<{ tenant: TenantRecord }>('/api/tenants', {
                method: 'POST',
                body: JSON.stringify({ ...payload, published: false, status: 'unpublished' }),
              });
              savedId = draftSave.tenant.id;
              savedWebsiteId = draftSave.tenant.websiteId || '';
              setEditingTenantId(draftSave.tenant.id);
              setSitePublished(false);
              await refreshProfile();
            } catch {
              // ignore
            }
          }
          setPurchaseModalTenantId(savedId);
          setPurchaseModalWebsiteId(savedWebsiteId);
          setPublishModalOpen(true);
          setFormError(
            checkoutEnabled
              ? 'Business Website Package (₹7,999) required to publish live. Complete payment below to activate.'
              : PACKAGE_CHECKOUT_BLOCKED_NOTICE
          );
          return false;
        }
        throw publishErr;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save website.';
      setFormError(msg);
      onNotify(msg);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraftAndContinue = async (e: React.FormEvent) => {
    const saved = await handlePublish(e, false);
    if (saved) onContinueToPackages?.();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-medium text-[#D4AF37] mb-1">
            Multi-Tenant Website & E-Commerce Builder · {TEMPLATES_DATA.length} Industry Templates
          </p>
          <h1 className="font-luxury text-2xl md:text-3xl font-bold text-white">
            Create & Customize Your Business Website
          </h1>
        </div>
        {ownedTenants.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#8E8EA2]">Your websites:</span>
            {ownedTenants.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => loadExistingTenant(t)}
                className={`px-3 py-1.5 rounded-md text-xs border transition-colors ${
                  editingTenantId === t.id
                    ? 'border-[#D4AF37] bg-[#1C1A12] text-[#ECC86A]'
                    : 'border-[#262634] bg-[#0F0F16] text-[#B8B8C8] hover:text-white'
                }`}
              >
                {t.name}
              </button>
            ))}
            {editingTenantId && (
              <button
                type="button"
                onClick={() => {
                  setEditingTenantId(null);
                  setSlug(`brand-${Date.now().toString().slice(-4)}`);
                  setSlugManuallyEdited(false);
                  setGalleryItems([]);
                  setLogoImage('');
                }}
                className="px-3 py-1.5 rounded-md text-xs text-[#ECC86A] hover:underline"
              >
                + New Business
              </button>
            )}
          </div>
        )}
      </div>

      {/* AI Business Setup Assistant */}
      <div className="mb-8 rounded-xl border border-[#D4AF37]/30 bg-[#101017] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-[#D4AF37]" />
            <h2 className="text-sm font-semibold text-white">
              AI Business Setup Assistant (Describe Your Business in Plain Language)
            </h2>
          </div>
          <div className="flex items-center gap-1 text-[11px]">
            {(['en', 'te', 'hi'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setAiLang(l)}
                className={`px-2 py-1 rounded ${
                  aiLang === l ? 'bg-[#D4AF37] text-[#08080A] font-semibold' : 'text-[#A3A3B5]'
                }`}
              >
                {l === 'en' ? 'EN' : l === 'te' ? 'తెలుగు' : 'हिन्दी'}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={aiBrief}
            onChange={(e) => setAiBrief(e.target.value)}
            placeholder="e.g. Authentic Hyderabadi cloud kitchen & catering in Jubilee Hills offering biryani boxes and WhatsApp ordering"
            className="flex-1 rounded-md border border-[#2A2A38] bg-[#08080C] px-3.5 py-2.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          />
          <button
            type="button"
            disabled={aiGenerating}
            onClick={handleGenerateAiBlueprint}
            className="px-5 py-2.5 rounded-md bg-gold-gradient text-[#08080A] text-xs font-semibold shrink-0 disabled:opacity-60"
          >
            {aiGenerating ? 'Generating Blueprint...' : 'Generate AI Website Draft'}
          </button>
        </div>

        {aiDraft && (
          <div className="rounded-lg border border-amber-500/30 bg-[#09090D] p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[#ECC86A] font-semibold">
                  Draft Ready for Approval: {aiDraft.name} ({aiDraft.category})
                </p>
                <p className="text-[11px] text-[#A3A3B5]">{aiDraft.tagline}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleApproveAiDraft}
                  className="px-3.5 py-1.5 rounded bg-emerald-600 text-white font-semibold"
                >
                  Approve & Apply
                </button>
                <button
                  type="button"
                  onClick={() => setAiDraft(null)}
                  className="px-3 py-1.5 rounded border border-[#2A2A38] text-[#A3A3B5]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {!profile && (guestDraftRestored || formDirty) && (
        <div
          role="status"
          data-testid="guest-builder-draft-banner"
          className="mb-6 rounded-xl border border-[#D4AF37]/35 bg-[#15120A]/70 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div>
            <p className="font-semibold text-[#ECC86A]">
              {guestDraftRestored
                ? `Restored Local Guest Draft: "${name}"`
                : 'Guest Draft Saved Locally in Browser'}
            </p>
            <p className="text-[11px] text-[#C5C5D6] mt-0.5">
              Your selected template ({templateName || templateId}) and edits persist across reloads on this device. Sign in to save securely to your account.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="rounded-md bg-[#D4AF37] px-3 py-1.5 text-[11px] font-bold text-[#08080A] hover:opacity-95"
            >
              Sign In to Save to Account
            </button>
            <button
              type="button"
              onClick={handleDiscardGuestDraft}
              data-testid="discard-guest-draft-button"
              className="rounded-md border border-[#2B2B3C] px-3 py-1.5 text-[11px] font-semibold text-[#C5C5D6] hover:text-white"
            >
              Discard Guest Draft
            </button>
          </div>
        </div>
      )}

      {profile && pendingGuestImport && (
        <div
          role="region"
          aria-label="Import saved guest draft"
          data-testid="import-guest-draft-banner"
          className="mb-6 rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div>
            <p className="font-semibold text-emerald-200">
              Saved Guest Draft Available: &ldquo;{pendingGuestImport.name}&rdquo;
            </p>
            <p className="text-[11px] text-[#C5C5D6] mt-0.5">
              Template: {pendingGuestImport.templateName || pendingGuestImport.templateId}. Importing loads it into the editor as a new draft without overwriting your existing saved websites.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="import-guest-draft-button"
              onClick={() => {
                applyGuestDraftToEditor(pendingGuestImport);
                setPendingGuestImport(null);
                setGuestDraftDismissedOnAuth(true);
                onNotify(`Imported guest draft "${pendingGuestImport.name}". Click Save Draft to save it to your account.`);
              }}
              className="rounded-md bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-[#08080A] hover:brightness-110"
            >
              Import Guest Draft
            </button>
            <button
              type="button"
              data-testid="discard-guest-draft-button"
              onClick={handleDiscardGuestDraft}
              className="rounded-md border border-[#2B2B3C] px-3 py-1.5 text-[11px] font-semibold text-[#C5C5D6] hover:text-white"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Configuration Form */}
        <form
          onSubmit={handlePublish}
          onChangeCapture={() => setFormDirty(true)}
          className="lg:col-span-5 rounded-xl border border-[#222230] bg-[#0D0D13] p-6 space-y-6"
        >
          {/* 01. Business Identity */}
          <div>
            <h2 className="text-sm font-semibold text-white mb-3">01. Business Identity & URL</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Business Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setName(nextName);
                    if (!editingTenantId && !slugManuallyEdited) {
                      setSlug(generateSlugFromName(nextName));
                    }
                  }}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9D9DB0] mb-1">Website Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'en' | 'te' | 'hi')}
                    className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                  >
                    <option value="en">English</option>
                    <option value="te">తెలుగు (Telugu)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs text-[#9D9DB0]">Logo Customization</label>
                    <button
                      type="button"
                      onClick={() => setLogoStudioOpen(true)}
                      className="text-[11px] text-[#ECC86A] hover:underline flex items-center gap-1 font-medium"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Open Logo Studio</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={5}
                      value={logoText}
                      onChange={(e) => setLogoText(e.target.value.toUpperCase())}
                      className="w-20 rounded-md border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-xs text-white font-luxury"
                    />
                    <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D4AF37]/40 bg-[#14120A] px-2 py-2 text-[11px] text-[#ECC86A] cursor-pointer hover:bg-[#1E1A0E]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{logoImage ? 'Change Logo' : 'Upload Logo'}</span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadLogo} className="hidden" />
                    </label>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs text-[#9D9DB0]">Unique Store URL Slug</label>
                      {suggestedSlugFromName && slug !== suggestedSlugFromName && (
                        <button
                          type="button"
                          onClick={() => {
                            setSlug(suggestedSlugFromName);
                            setSlugManuallyEdited(false);
                            setFormError(null);
                          }}
                          className="text-[10px] text-[#ECC86A] hover:underline"
                        >
                          Use suggested
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      value={slug}
                      onChange={(e) => {
                        setSlug(e.target.value);
                        setSlugManuallyEdited(true);
                        setFormError(null);
                      }}
                      placeholder="your-business-slug"
                      className={`w-full rounded-md border bg-[#08080C] px-3 py-2 text-xs font-mono-tabular focus:outline-none ${
                        !slugValidation.valid || slugStatus.available === false
                          ? 'border-rose-500/70 text-rose-200'
                          : slugStatus.available === true
                            ? 'border-emerald-500/60 text-emerald-200'
                            : 'border-[#2A2A38] text-[#ECC86A]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#9D9DB0] mb-1">Custom Domain (Optional)</label>
                    <input
                      type="text"
                      value={customDomain}
                      onChange={(e) => setCustomDomain(e.target.value)}
                      placeholder="shop.yourdomain.in"
                      className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="rounded-md border border-[#1E1E2B] bg-[#09090D] px-3 py-2 text-[11px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8E8EA2] font-mono-tabular truncate">
                      Live URL: /site/{slug || suggestedSlugFromName || 'your-business'}
                    </span>
                    {slugStatus.checking ? (
                      <span className="inline-flex items-center gap-1 text-[#ECC86A] shrink-0">
                        <Loader2 className="w-3 h-3 animate-spin" /> Checking...
                      </span>
                    ) : !slugValidation.valid || slugStatus.available === false ? (
                      <span className="inline-flex items-center gap-1 text-rose-400 font-medium shrink-0">
                        <AlertCircle className="w-3 h-3" /> {!slugValidation.valid ? 'Invalid' : 'Taken'}
                      </span>
                    ) : slugStatus.available === true ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-medium shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Available
                      </span>
                    ) : null}
                  </div>
                  {(!slugValidation.valid || slugStatus.available === false) && slugStatus.message && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-rose-300">
                      <span>{slugStatus.message}</span>
                      {slugStatus.suggestedSlug && slugStatus.suggestedSlug !== slug && (
                        <button
                          type="button"
                          onClick={() => {
                            setSlug(slugStatus.suggestedSlug!);
                            setSlugManuallyEdited(true);
                            setFormError(null);
                          }}
                          className="px-2 py-0.5 rounded border border-[#D4AF37]/50 text-[#ECC86A] font-mono-tabular font-semibold"
                        >
                          Use "{slugStatus.suggestedSlug}"
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Headline Tagline</label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9D9DB0] mb-1">Hero Headline</label>
                  <input
                    type="text"
                    value={heroHeadline}
                    onChange={(e) => setHeroHeadline(e.target.value)}
                    className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9D9DB0] mb-1">Primary Button Text</label>
                  <input
                    type="text"
                    value={ctaText}
                    onChange={(e) => setCtaText(e.target.value)}
                    className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Hero Supporting Text</label>
                <textarea
                  rows={2}
                  value={heroSubheadline}
                  onChange={(e) => setHeroSubheadline(e.target.value)}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">About Your Business</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          </div>

          {/* 02. Industry Template Picker (All 49 Templates) */}
          <div className="border-t border-[#1E1E2B] pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                02. Industry Template ({TEMPLATES_DATA.length} Ready Designs)
              </h2>
              <span className="text-[11px] text-[#ECC86A]">{category}</span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#78788E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={templateSearch}
                onChange={(e) => setTemplateSearch(e.target.value)}
                placeholder="Search templates (Grocery, Cloud Kitchen, Jewellery, Salon, Hotel...)"
                className="w-full pl-8 pr-3 py-2 rounded-md border border-[#2A2A38] bg-[#08080C] text-xs text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
              {filteredTemplates.map((tpl) => {
                const selected = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyIndustryTemplate(tpl)}
                    className={`text-left p-2.5 rounded-lg border text-xs transition-colors ${
                      selected
                        ? 'border-[#D4AF37] bg-[#19170F] text-white'
                        : 'border-[#242432] bg-[#09090D] text-[#A3A3B5] hover:border-[#3A3A4E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-semibold text-white truncate">{tpl.category}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: tpl.accent_color }}
                      />
                    </div>
                    <p className="text-[11px] text-[#9E9EB2] mt-0.5 line-clamp-1">{tpl.name}</p>
                    <p className="text-[10px] text-[#7D7D92] mt-1 line-clamp-1">
                      {tpl.features.slice(0, 2).join(' · ')}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[11px] text-[#9D9DB0] mb-1">Brand Color</label>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-full h-9 rounded border border-[#2A2A38] bg-[#08080C] p-1 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#9D9DB0] mb-1">Surface Tone</label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-full h-9 rounded border border-[#2A2A38] bg-[#08080C] p-1 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#9D9DB0] mb-1">Display Font</label>
                <select
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  className="w-full h-9 rounded-md border border-[#2A2A38] bg-[#08080C] px-2 text-xs text-white"
                >
                  <option value="Cinzel">Cinzel (Luxury Serif)</option>
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#9D9DB0]">Hero Banner Image</span>
                <label className="inline-flex items-center gap-1 text-[11px] text-[#ECC86A] cursor-pointer hover:underline">
                  <Upload className="w-3 h-3" />
                  <span>Upload Custom Banner</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadBanner} className="hidden" />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BANNER_PRESETS.map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => setBannerImage(b.url)}
                    className={`px-2.5 py-1 rounded text-[11px] border ${
                      bannerImage === b.url
                        ? 'border-[#D4AF37] text-[#ECC86A] bg-[#18160E]'
                        : 'border-[#252534] text-[#9B9BAE]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 03. Configurable Business Modules (Template-Specific Modularity) */}
          <div className="border-t border-[#1E1E2B] pt-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#D4AF37]" />
              <h2 className="text-sm font-semibold text-white">03. Business Feature Modules</h2>
            </div>
            <p className="text-[11px] text-[#8E8EA2]">
              Enable only the modules appropriate for your business category (e.g. disable Cart for Photography/Services).
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  ['ecommerce', 'Product Catalogue'],
                  ['cartCheckout', 'Shopping Cart & Checkout'],
                  ['gallery', 'Business Photo Gallery'],
                  ['bookings', 'Appointments / Bookings'],
                  ['whatsappOrder', 'WhatsApp Ordering'],
                  ['reviews', 'Customer Reviews'],
                  ['wishlist', 'Customer Wishlist'],
                  ['coupons', 'Promo Coupons'],
                  ['wholesale', 'Wholesale / Bulk Tier'],
                ] as Array<[keyof TenantModules, string]>
              ).map(([key, label]) => (
                <label
                  key={key}
                  className={`flex items-center gap-2 rounded-md border px-2.5 py-2 cursor-pointer ${
                    enabledModules[key]
                      ? 'border-[#D4AF37]/40 bg-[#17140B] text-white'
                      : 'border-[#222230] bg-[#09090D] text-[#8E8EA2]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(enabledModules[key])}
                    onChange={(e) =>
                      setEnabledModules((prev) => ({
                        ...prev,
                        [key]: e.target.checked,
                      }))
                    }
                    className="accent-[#D4AF37]"
                  />
                  <span className="text-[11px]">{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 04. Business Gallery & Media Manager */}
          <div className="border-t border-[#1E1E2B] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#D4AF37]" />
                <span>04. Business Gallery ({galleryItems.length}/18)</span>
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={galleryUploadCategory}
                onChange={(e) => setGalleryUploadCategory(e.target.value)}
                className="rounded-md border border-[#2A2A38] bg-[#08080C] px-2.5 py-2 text-xs text-white"
              >
                {GALLERY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    Album: {c}
                  </option>
                ))}
              </select>
              <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D4AF37]/50 bg-[#17140B] px-3 py-2 text-xs text-[#ECC86A] font-medium cursor-pointer hover:bg-[#221D10]">
                <Upload className="w-3.5 h-3.5" />
                <span>{galleryUploading ? 'Optimizing...' : 'Upload Photos / Banners'}</span>
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  disabled={galleryUploading || galleryItems.length >= 18}
                  onChange={handleUploadGalleryFiles}
                  className="hidden"
                />
              </label>
            </div>

            {galleryItems.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {galleryItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[#222230] bg-[#09090D] p-2.5 flex items-start gap-2.5"
                  >
                    <img
                      src={item.url}
                      alt={item.title || 'Gallery photo'}
                      width={56}
                      height={56}
                      loading="lazy"
                      decoding="async"
                      className="w-14 h-14 rounded object-cover shrink-0 border border-[#282838]"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) =>
                            setGalleryItems((prev) =>
                              prev.map((g, i) => (i === idx ? { ...g, title: e.target.value } : g))
                            )
                          }
                          placeholder="Image title"
                          className="flex-1 rounded border border-[#262634] bg-[#0E0E15] px-2 py-1 text-[11px] text-white"
                        />
                        <select
                          value={item.category}
                          onChange={(e) =>
                            setGalleryItems((prev) =>
                              prev.map((g, i) => (i === idx ? { ...g, category: e.target.value } : g))
                            )
                          }
                          className="rounded border border-[#262634] bg-[#0E0E15] px-1.5 py-1 text-[11px] text-[#ECC86A]"
                        >
                          {GALLERY_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) =>
                          setGalleryItems((prev) =>
                            prev.map((g, i) => (i === idx ? { ...g, description: e.target.value } : g))
                          )
                        }
                        placeholder="Short caption / description (optional)"
                        className="w-full rounded border border-[#262634] bg-[#0E0E15] px-2 py-1 text-[11px] text-[#B8B8C8]"
                      />
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveGalleryItem(idx, -1)}
                        className="p-1 text-[#8E8EA2] hover:text-white"
                        aria-label="Move image up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveGalleryItem(idx, 1)}
                        className="p-1 text-[#8E8EA2] hover:text-white"
                        aria-label="Move image down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setGalleryItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-rose-400 hover:text-rose-300"
                        aria-label="Remove image"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 05. Package & Optional Branded PWA */}
          <div className="border-t border-[#1E1E2B] pt-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-white">05. Select Website Package</h2>
              <span className="text-[11px] text-[#8E8EA2]">Draft is free · Package activates upon live publishing</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-3">
              {(Object.keys(PLAN_TIER_CONFIG) as BuilderPlanTier[]).map((tierKey) => {
                const tier = PLAN_TIER_CONFIG[tierKey];
                return (
                  <button
                    key={tierKey}
                    type="button"
                    onClick={() => {
                      setPlanTier(tierKey);
                      setPwaEnabled(tierKey === 'website_pwa' || tierKey === 'enterprise_ai');
                    }}
                    className={`p-3 rounded-lg text-left border transition-all ${
                      planTier === tierKey
                        ? 'border-[#D4AF37] bg-[#16130C] text-white shadow-sm ring-1 ring-[#D4AF37]/50'
                        : 'border-[#222232] bg-[#0A0A0F] text-[#9E9EB2] hover:border-[#333348]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-white">{tier.name}</span>
                      <span className="text-[10px] font-semibold text-[#D4AF37] px-1.5 py-0.5 rounded bg-[#D4AF37]/15">
                        {tier.highlight}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5 mb-1.5 font-mono-tabular">
                      <span className="text-sm font-bold text-[#ECC86A]">{tier.baseStr}</span>
                      <span className="text-[10px] text-[#7A7A8E]">
                        Applicable taxes will be confirmed before payment.
                      </span>
                    </div>
                    <p className="text-[10px] text-[#8E8EA2] line-clamp-2 leading-relaxed">{tier.desc}</p>
                  </button>
                );
              })}
            </div>

            {planTier !== 'website_only' && (
              <div className="rounded-lg border border-[#252534] bg-[#09090D] p-3.5 space-y-3">
                <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pwaEnabled}
                    onChange={(e) => setPwaEnabled(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  <span>Enable Installable Branded Progressive Web App</span>
                </label>
                {pwaEnabled && (
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#9A9AAE] mb-1">App Name</label>
                      <input
                        type="text"
                        value={pwaAppName}
                        onChange={(e) => setPwaAppName(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0D0D13] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#9A9AAE] mb-1">Short (≤12)</label>
                      <input
                        type="text"
                        maxLength={12}
                        value={pwaShortName}
                        onChange={(e) => setPwaShortName(e.target.value)}
                        className="w-full rounded border border-[#2A2A38] bg-[#0D0D13] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#9A9AAE] mb-1">Theme</label>
                      <input
                        type="color"
                        value={pwaThemeColor}
                        onChange={(e) => setPwaThemeColor(e.target.value)}
                        className="w-full h-8 rounded border border-[#2A2A38] bg-[#0D0D13] p-0.5 cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 06. Contact, Hours, Payments, Policies & Socials */}
          <div className="border-t border-[#1E1E2B] pt-4 space-y-3">
            <h2 className="text-sm font-semibold text-white">06. Contact, Payments, Hours & Policies</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Store Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">WhatsApp Number</label>
                <input
                  type="text"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="0000000000 (sample)"
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs font-mono-tabular text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Merchant UPI ID (Optional)</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourstore@upi"
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Delivery Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(Number(e.target.value))}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs font-mono-tabular text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="flex items-center gap-2 text-xs text-[#D4D4E2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={codEnabled}
                    onChange={(e) => setCodEnabled(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  <span>Enable Cash on Delivery (COD) at Checkout</span>
                </label>
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#9D9DB0] mb-1">Business Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#9D9DB0] mb-1">Google Maps Location URL (Optional)</label>
                <input
                  type="url"
                  value={mapLocation}
                  onChange={(e) => setMapLocation(e.target.value)}
                  placeholder="https://maps.google.com/?q=..."
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#9D9DB0] mb-1">Business Hours</label>
                <input
                  type="text"
                  value={businessHours}
                  onChange={(e) => setBusinessHours(e.target.value)}
                  placeholder="Mon–Sat: 10 AM – 9 PM | Sun: 11 AM – 7 PM"
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#9D9DB0] mb-1">Delivery Information</label>
                <input
                  type="text"
                  value={deliveryInfo}
                  onChange={(e) => setDeliveryInfo(e.target.value)}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#9D9DB0] mb-1">Return & Cancellation Policy</label>
                <textarea
                  rows={2}
                  value={returnPolicy}
                  onChange={(e) => setReturnPolicy(e.target.value)}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Instagram URL</label>
                <input
                  type="url"
                  value={socialLinks.instagram}
                  onChange={(e) => setSocialLinks((s) => ({ ...s, instagram: e.target.value }))}
                  placeholder="https://instagram.com/..."
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Facebook URL</label>
                <input
                  type="url"
                  value={socialLinks.facebook}
                  onChange={(e) => setSocialLinks((s) => ({ ...s, facebook: e.target.value }))}
                  placeholder="https://facebook.com/..."
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">YouTube URL</label>
                <input
                  type="url"
                  value={socialLinks.youtube}
                  onChange={(e) => setSocialLinks((s) => ({ ...s, youtube: e.target.value }))}
                  placeholder="https://youtube.com/@..."
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">External Website URL (Optional)</label>
                <input
                  type="url"
                  value={socialLinks.website}
                  onChange={(e) => setSocialLinks((s) => ({ ...s, website: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">Store Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                >
                  {GLOBAL_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9D9DB0] mb-1">SEO Meta Title</label>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="Luxury Handloom Sarees | Hyderabad"
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#9D9DB0] mb-1">SEO Meta Description</label>
                <input
                  type="text"
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  placeholder="Official online storefront with verified products, gallery & instant enquiry."
                  className="w-full rounded-md border border-[#2A2A38] bg-[#08080C] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="col-span-2 rounded-lg border border-[#D4AF37]/25 bg-[#12100A] p-3 text-[11px] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#ECC86A]">
                    Vertical Guide: {category || templateName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const lower = (category || '').toLowerCase();
                      if (lower.includes('restaurant') || lower.includes('kitchen') || lower.includes('bakery') || lower.includes('sweet') || lower.includes('tea') || lower.includes('juice') || lower.includes('coffee') || lower.includes('ice cream') || lower.includes('food') || lower.includes('catering')) {
                        setBusinessHours((prev) => (!prev || prev.includes('Sample') ? 'Mon–Sun: 9:00 AM – 10:30 PM' : prev));
                        setDeliveryInfo((prev) => (!prev || prev.includes('Sample') ? 'Fresh delivery within 5 km · Dine-in & Takeaway' : prev));
                        setCtaText('View Menu & Order');
                      } else if (lower.includes('clothing') || lower.includes('fashion') || lower.includes('jewel')) {
                        setBusinessHours((prev) => (!prev || prev.includes('Sample') ? 'Mon–Sun: 10:30 AM – 9:30 PM' : prev));
                        setDeliveryInfo((prev) => (!prev || prev.includes('Sample') ? 'Pan-India shipping · Express WhatsApp styling' : prev));
                        setCtaText('Explore Collection');
                      } else if (lower.includes('electronic') || lower.includes('mobile') || lower.includes('hardware')) {
                        setBusinessHours((prev) => (!prev || prev.includes('Sample') ? 'Mon–Sat: 10:00 AM – 9:00 PM' : prev));
                        setDeliveryInfo((prev) => (!prev || prev.includes('Sample') ? 'Genuine brand warranty · Same-day local delivery' : prev));
                        setCtaText('Browse Models & Specs');
                      } else if (lower.includes('grocery') || lower.includes('supermarket') || lower.includes('dairy') || lower.includes('organic') || lower.includes('florist')) {
                        setBusinessHours((prev) => (!prev || prev.includes('Sample') ? 'Daily: 7:00 AM – 10:00 PM' : prev));
                        setDeliveryInfo((prev) => (!prev || prev.includes('Sample') ? 'Morning & evening local delivery slots' : prev));
                        setCtaText('Shop Daily Catalogue');
                      } else {
                        setBusinessHours((prev) => (!prev || prev.includes('Sample') ? 'Mon–Sat: 9:30 AM – 7:30 PM' : prev));
                        setDeliveryInfo((prev) => (!prev || prev.includes('Sample') ? 'Verified consultations & quick WhatsApp support' : prev));
                        setCtaText('Explore Services & Enquire');
                      }
                      onNotify('Applied category defaults for hours, delivery info, and CTA.');
                    }}
                    className="rounded border border-[#D4AF37]/40 px-2 py-0.5 text-[10px] font-semibold text-[#ECC86A] hover:bg-[#D4AF37]/15"
                  >
                    Apply Vertical Preset
                  </button>
                </div>
                <p className="text-[#A3A3B5]">
                  Customize shop name, logo, hero banner, 18-photo categorized gallery, hours, WhatsApp, SEO tags, and product/service items with prices &amp; specs.
                </p>
              </div>
            </div>
          </div>

          {/* Real local product/service catalogue editor; writes stay blocked in Preview. */}
          <div className="border-t border-[#1E1E2B] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Products &amp; Services</h2>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                  catalogDirty
                    ? 'border border-amber-500/40 bg-amber-500/10 text-amber-200'
                    : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                }`}
              >
                {catalogDirty ? 'Unsaved local catalog changes' : 'Catalog in sync with preview'}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#8E8EA2]">
              Add, edit, price and hide items here; the same storefront preview updates immediately. Preview
              does not persist catalogue rows to D1; explicit write approval is required before saving.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCatalogTab('products')}
                className={`rounded-md border px-3 py-1.5 text-[11px] ${
                  catalogTab === 'products'
                    ? 'border-[#D4AF37] bg-[#1C1A12] text-[#ECC86A]'
                    : 'border-[#2A2A38] text-[#A3A3B5]'
                }`}
              >
                Products ({builderProducts.length})
              </button>
              <button
                type="button"
                onClick={() => setCatalogTab('services')}
                className={`rounded-md border px-3 py-1.5 text-[11px] ${
                  catalogTab === 'services'
                    ? 'border-[#D4AF37] bg-[#1C1A12] text-[#ECC86A]'
                    : 'border-[#2A2A38] text-[#A3A3B5]'
                }`}
              >
                Services ({builderServices.length})
              </button>
            </div>

            {catalogTab === 'products' ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={addProduct}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/50 px-3 py-1.5 text-[11px] font-semibold text-[#ECC86A]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Product
                </button>
                {builderProducts.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#2A2A38] p-3 text-[11px] text-[#8E8EA2]">
                    No products in this local copy yet.
                  </p>
                ) : (
                  builderProducts.map((product) => (
                    <div key={product.id} className="space-y-2 rounded-lg border border-[#242433] bg-[#101018] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={product.name}
                          onChange={(event) => updateProduct(product.id, { name: event.target.value })}
                          aria-label="Product name"
                          className="min-w-0 flex-1 rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => removeProduct(product.id)}
                          aria-label={`Remove ${product.name}`}
                          className="rounded border border-rose-500/40 p-1.5 text-rose-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <input
                          type="number"
                          min={0}
                          value={product.price}
                          onChange={(event) => updateProduct(product.id, { price: Math.max(0, Number(event.target.value) || 0) })}
                          aria-label="Product price in rupees"
                          className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={product.stock}
                          onChange={(event) => updateProduct(product.id, { stock: Math.max(0, Number(event.target.value) || 0) })}
                          aria-label="Product stock"
                          className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                        />
                        <input
                          type="text"
                          value={product.category}
                          onChange={(event) => updateProduct(product.id, { category: event.target.value })}
                          aria-label="Product category"
                          className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                        />
                        <label className="flex items-center gap-1.5 rounded border border-[#2A2A38] px-2 py-1.5 text-[10px] text-[#B8B8C8]">
                          <input
                            type="checkbox"
                            checked={product.active}
                            onChange={(event) => updateProduct(product.id, { active: event.target.checked })}
                          />
                          Available
                        </label>
                      </div>
                      <input
                        type="text"
                        value={product.specs || ''}
                        onChange={(event) => updateProduct(product.id, { specs: event.target.value })}
                        placeholder="Brand, warranty, size/weight, or menu highlights (optional)"
                        aria-label="Product specs or highlights"
                        className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                      />
                      <textarea
                        rows={2}
                        value={product.description}
                        onChange={(event) => updateProduct(product.id, { description: event.target.value })}
                        aria-label="Product description"
                        className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2A38] px-2 py-1.5 text-[10px] text-[#B8B8C8]">
                        <Upload className="w-3 h-3" />
                        {product.imageUrl ? 'Replace image' : 'Upload image'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(event) =>
                            void uploadCatalogImage(event.target.files?.[0], (imageUrl) =>
                              updateProduct(product.id, { imageUrl, images: [imageUrl] })
                            )
                          }
                        />
                      </label>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={addService}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/50 px-3 py-1.5 text-[11px] font-semibold text-[#ECC86A]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Service
                </button>
                {builderServices.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#2A2A38] p-3 text-[11px] text-[#8E8EA2]">
                    No services in this local copy yet.
                  </p>
                ) : (
                  builderServices.map((service) => (
                    <div key={service.id} className="space-y-2 rounded-lg border border-[#242433] bg-[#101018] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={service.name}
                          onChange={(event) => updateService(service.id, { name: event.target.value })}
                          aria-label="Service name"
                          className="min-w-0 flex-1 rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => removeService(service.id)}
                          aria-label={`Remove ${service.name}`}
                          className="rounded border border-rose-500/40 p-1.5 text-rose-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <input
                          type="number"
                          min={0}
                          value={service.price}
                          onChange={(event) => updateService(service.id, { price: Math.max(0, Number(event.target.value) || 0) })}
                          aria-label="Service price in rupees"
                          className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                        />
                        <input
                          type="text"
                          value={service.category}
                          onChange={(event) => updateService(service.id, { category: event.target.value })}
                          aria-label="Service category"
                          className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={service.durationMinutes}
                          onChange={(event) => updateService(service.id, { durationMinutes: Math.max(0, Number(event.target.value) || 0) })}
                          aria-label="Service duration in minutes"
                          className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                        />
                        <input
                          type="number"
                          value={service.sortOrder}
                          onChange={(event) => updateService(service.id, { sortOrder: Number(event.target.value) || 0 })}
                          aria-label="Service sort order"
                          className="rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                        />
                        <label className="flex items-center gap-1.5 rounded border border-[#2A2A38] px-2 py-1.5 text-[10px] text-[#B8B8C8]">
                          <input
                            type="checkbox"
                            checked={service.active}
                            onChange={(event) => updateService(service.id, { active: event.target.checked })}
                          />
                          Available
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={service.description}
                        onChange={(event) => updateService(service.id, { description: event.target.value })}
                        aria-label="Service description"
                        className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1.5 text-[11px] text-white"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2A38] px-2 py-1.5 text-[10px] text-[#B8B8C8]">
                        <Upload className="w-3 h-3" />
                        {service.imageUrl ? 'Replace service image' : 'Upload service image'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(event) =>
                            void uploadCatalogImage(event.target.files?.[0], (imageUrl) =>
                              updateService(service.id, { imageUrl })
                            )
                          }
                        />
                      </label>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5 flex-1">
                <p className="font-medium text-rose-100">{formError}</p>
                {slugStatus.suggestedSlug && slugStatus.suggestedSlug !== slug && (
                  <button
                    type="button"
                    onClick={() => {
                      setSlug(slugStatus.suggestedSlug!);
                      setSlugManuallyEdited(true);
                      setFormError(null);
                    }}
                    className="inline-flex items-center px-2.5 py-1 rounded border border-[#D4AF37]/60 text-[#ECC86A] font-mono-tabular font-semibold"
                  >
                    Apply suggested slug: {slugStatus.suggestedSlug}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-2">
            <button
              type="button"
              onClick={(e) => handlePublish(e, true)}
              disabled={saving}
              className="w-full py-3 rounded-md bg-gold-gradient text-[#08080A] text-xs font-semibold hover:opacity-95 transition-opacity disabled:opacity-60 flex items-center justify-center gap-2 shadow-md"
            >
              <Globe className="w-4 h-4" />
              <span>
                {!profile
                  ? 'Sign In to Publish Your Website'
                  : saving
                    ? 'Processing Website...'
                    : editingTenantId
                      ? 'Save & Publish Live Changes'
                      : 'Publish Live Business Website'}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => handlePublish(e, false)}
              disabled={saving}
              className="w-full py-2.5 rounded-md border border-[#2B2B3C] bg-[#0E0E15] text-[#C5C5D6] text-xs font-medium hover:text-white hover:border-[#D4AF37]/50 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Save as Unpublished Draft (Free)</span>
            </button>

            <button
              type="button"
              onClick={(e) => void handleSaveDraftAndContinue(e)}
              disabled={saving || !onContinueToPackages}
              data-testid="builder-save-draft-and-continue"
              className="w-full py-2.5 rounded-md border border-[#D4AF37]/40 bg-[#12100A] text-[#ECC86A] text-xs font-medium hover:border-[#D4AF37]/70 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft and Continue to Package Selection</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {publishedSlug && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-emerald-200">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Live at /site/{publishedSlug}</span>
              </div>
              <button
                type="button"
                onClick={() => onOpenStorefront(publishedSlug)}
                className="inline-flex items-center gap-1 text-[#ECC86A] font-semibold hover:underline"
              >
                <span>Open Live Site</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </form>

        {/* Right: Live Responsive Preview & Layout Controls */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#222230] bg-[#0D0D13] px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs text-[#A3A3B5]">
              <Globe className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="font-mono-tabular">
                {customDomain || `Platform preview · /site/${sanitizedSlug || 'your-store'}`}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  templateSeedSource || formDirty || catalogDirty
                    ? 'border border-amber-500/40 bg-amber-500/10 text-amber-200'
                    : editingTenantId
                      ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border border-[#333344] bg-[#15151F] text-[#A3A3B5]'
                }`}
              >
                {templateSeedSource
                  ? 'Unsaved template copy'
                  : formDirty || catalogDirty
                    ? 'Unsaved local changes'
                    : editingTenantId
                      ? `Saved draft #${editingTenantId}`
                      : 'New local draft'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {(['desktop', 'tablet', 'mobile'] as const).map((device) => (
                <button
                  key={device}
                  type="button"
                  onClick={() => setPreviewDevice(device)}
                  className={`p-1.5 rounded ${previewDevice === device ? 'bg-[#D4AF37] text-[#08080A]' : 'text-[#8E8EA0]'}`}
                  aria-label={`${device} preview`}
                >
                  {device === 'desktop' ? (
                    <Monitor className="w-4 h-4" />
                  ) : device === 'tablet' ? (
                    <Tablet className="w-4 h-4" />
                  ) : (
                    <Smartphone className="w-4 h-4" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {templateSeedSource && (
            <div className="rounded-lg border border-[#D4AF37]/25 bg-[#16130B] px-4 py-3 text-[11px] leading-relaxed text-[#D8C99A]">
              <strong className="text-[#ECC86A]">Loaded from {templateSeedSource}.</strong> This is an
              independent local copy. The original demo remains unchanged; save and payment approval
              are required before any site can be published.
            </div>
          )}

          <div className="flex justify-center">
            <div
              className={`overflow-hidden rounded-xl border border-[#282838] bg-[#08080C] transition-all duration-200 ${
                previewDevice === 'mobile'
                  ? 'w-full max-w-[390px]'
                  : previewDevice === 'tablet'
                    ? 'w-full max-w-[820px]'
                    : 'w-full'
              }`}
              style={{ backgroundColor: accentColor }}
            >
              <StorefrontView
                slug={sanitizedSlug || 'your-store'}
                lang={language}
                previewData={previewData}
                previewOnly
                wishlistIds={[]}
                onToggleWishlist={() => undefined}
                onBack={() => undefined}
                onOpenInvoice={() => undefined}
                onNotify={onNotify}
              />
            </div>
          </div>

          {/* Section Order, Custom Navigation Pages, Draft Versions & Publish Control */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">Visual Section Order & Pages</h3>
                {editingTenantId && (
                  <button
                    type="button"
                    onClick={handleSaveLayoutAndPages}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#D4AF37] text-[#08080A] font-semibold text-[11px]"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save Layout</span>
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {sectionOrder.map((sec, idx) => (
                  <div key={sec} className="flex items-center justify-between rounded border border-[#1E1E2B] bg-[#09090D] px-3 py-1.5">
                    <span className="capitalize text-[#D5D5E2]">{idx + 1}. {sec} Section</span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => moveSection(idx, -1)} className="p-1 text-[#8E8EA2] hover:text-white" aria-label="Move up">
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => moveSection(idx, 1)} className="p-1 text-[#8E8EA2] hover:text-white" aria-label="Move down">
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[#1D1D28] space-y-2">
                <p className="text-[11px] font-semibold text-[#ECC86A]">Custom Navigation Pages ({customPages.length})</p>
                {customPages.map((pg, idx) => (
                  <div key={pg.slug} className="space-y-2 rounded border border-[#1E1E2B] bg-[#09090D] px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={pg.title}
                        maxLength={80}
                        onChange={(e) =>
                          setCustomPages((prev) =>
                            prev.map((page, i) => (i === idx ? { ...page, title: e.target.value } : page))
                          )
                        }
                        aria-label={`Title for page ${pg.slug}`}
                        className="min-w-0 flex-1 rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1 text-xs text-white"
                      />
                      <span className="shrink-0 text-[10px] text-[#7E7E92]">/{pg.slug}</span>
                      <label className="flex shrink-0 items-center gap-1 text-[10px] text-[#9A9AAE]">
                        <input
                          type="checkbox"
                          checked={pg.inNav !== false}
                          onChange={(e) =>
                            setCustomPages((prev) =>
                              prev.map((page, i) => (i === idx ? { ...page, inNav: e.target.checked } : page))
                            )
                          }
                          className="accent-[#D4AF37]"
                        />
                        Nav
                      </label>
                      <button
                        type="button"
                        onClick={() => setCustomPages((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-400 hover:text-rose-300"
                        aria-label="Remove page"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      value={pg.content}
                      maxLength={2000}
                      rows={2}
                      onChange={(e) =>
                        setCustomPages((prev) =>
                          prev.map((page, i) => (i === idx ? { ...page, content: e.target.value } : page))
                        )
                      }
                      aria-label={`Content for page ${pg.slug}`}
                      placeholder="Page body text"
                      className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-2 py-1 text-xs text-white"
                    />
                  </div>
                ))}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newPageTitle}
                    onChange={(e) => setNewPageTitle(e.target.value)}
                    placeholder="Page title (e.g. Our Story)"
                    className="flex-1 rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPageTitle.trim()) return;
                      const baseSlug = newPageTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';
                      const reserved = new Set(['home', 'catalog', 'gallery', 'booking', 'reviews', 'contact']);
                      const pgSlug = reserved.has(baseSlug) ? `page-${baseSlug}` : baseSlug;
                      setCustomPages((prev) => [
                        ...prev,
                        {
                          slug: pgSlug,
                          title: newPageTitle.trim(),
                          content: newPageContent.trim() || `Official ${newPageTitle.trim()} information for ${name}.`,
                          inNav: true,
                          blocks: [],
                        },
                      ]);
                      setNewPageTitle('');
                      setNewPageContent('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#D4AF37]/40 text-[#ECC86A]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                <input
                  type="text"
                  value={newPageContent}
                  onChange={(e) => setNewPageContent(e.target.value)}
                  placeholder="Page body text (optional)"
                  className="w-full rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-white"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#222230] bg-[#0D0D13] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-white flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#D4AF37]" />
                  <span>Draft Snapshots & Publish</span>
                </h3>
                {editingTenantId && (
                  <button
                    type="button"
                    onClick={handleTogglePublish}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                      sitePublished
                        ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-500/40'
                        : 'bg-amber-900/50 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {sitePublished ? 'Published' : 'Draft'}
                  </button>
                )}
              </div>

              {!editingTenantId ? (
                <p className="text-[11px] text-[#8E8EA2]">
                  Publish your website first (or select an existing business above) to save draft snapshots, restore previous versions, or switch between Published and Draft.
                </p>
              ) : (
                <>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={draftLabel}
                      onChange={(e) => setDraftLabel(e.target.value)}
                      placeholder="Snapshot note (e.g. Festive Theme)"
                      className="flex-1 rounded border border-[#2A2A38] bg-[#08080C] px-2.5 py-1.5 text-white"
                    />
                    <button
                      type="button"
                      disabled={savingVersion}
                      onClick={handleSaveDraftSnapshot}
                      className="px-3 py-1.5 rounded bg-gold-gradient text-[#08080A] font-semibold whitespace-nowrap"
                    >
                      {savingVersion ? 'Saving...' : 'Save Draft'}
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {versions.length === 0 ? (
                      <p className="text-[11px] text-[#8E8EA2]">No saved version snapshots yet.</p>
                    ) : (
                      versions.map((v) => (
                        <div key={v.id} className="flex items-center justify-between rounded border border-[#1E1E2B] bg-[#09090D] px-2.5 py-2">
                          <div>
                            <p className="text-white font-medium">v{v.versionNumber} · {v.label}</p>
                            <p className="text-[10px] text-[#8E8EA2]">{new Date(v.createdAt).toLocaleString('en-IN')}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRestoreVersion(v.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D4AF37]/40 text-[#ECC86A] hover:bg-[#D4AF37] hover:text-[#08080A]"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Package Purchase & Publish Modal */}
      {publishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-xl border border-[#2B2B3E] bg-[#0E0E15] p-6 text-xs text-[#E4E4EE] shadow-2xl max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => !checkoutBusy && setPublishModalOpen(false)}
              disabled={checkoutBusy}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-1.5 rounded-md text-[#8E8EA2] hover:text-white hover:bg-[#1A1A26] transition-colors disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
              <h2 className="font-luxury text-lg font-bold text-white">Activate Package &amp; Publish Website</h2>
            </div>
            <p className="text-[#9E9EB2] text-[11px] mb-4">
              Your website is saved as a secure draft. To publish live to the public at your custom URL, activate your Business Website package.
            </p>

            {/* Selected Package Details */}
            {(() => {
              const cur = PLAN_TIER_CONFIG[planTier] || PLAN_TIER_CONFIG.website_only;
              const isFree = false;
              return (
                <div className="rounded-lg border border-[#232332] bg-[#12121B] p-4 mb-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-[#D4AF37]/20 text-[#ECC86A] mb-1">
                        ACTIVE SELECTION
                      </span>
                      <h3 className="font-luxury text-base font-bold text-white">{cur.name}</h3>
                      <p className="text-[11px] text-[#A2A2B6]">Publishing target: /site/{slug}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono-tabular text-xl font-bold text-[#ECC86A]">
                        {isFree ? '₹0' : formatInr(checkoutPrice?.finalPayableInr ?? 0)}
                      </p>
                      <p className="text-[10px] text-[#7A7A8E]">
                        {isFree ? 'Total ₹0 · no tax' : 'Final payable · server-configured catalogue'}
                      </p>
                    </div>
                  </div>

                  {/* Price Calculation Breakdown */}
                  <div className="border-t border-[#1E1E2C] pt-2.5 space-y-1.5 font-mono-tabular text-[11px]">
                    <div className="flex justify-between text-[#A0A0B4]">
                      <span>Package Base Price:</span>
                      <span>{isFree ? 'Included' : formatInr(checkoutPrice?.basePriceInr ?? 0)}</span>
                    </div>
                    {!isFree && (
                      <div className="flex justify-between text-[#A0A0B4]">
                        <span>Setup fee (server catalogue):</span>
                        <span>{formatInr(checkoutPrice?.setupFeeInr ?? 0)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#A0A0B4]">
                      <span>Selected template add-on:</span>
                      <span>₹0 · included</span>
                    </div>
                    <div className="flex justify-between text-[#A0A0B4]">
                      <span>
                        {isFree
                          ? 'Applicable taxes:'
                          : `GST (${checkoutPrice?.gstPercent ?? 0}% server-configured):`}
                      </span>
                      <span className="text-right">
                        {isFree
                          ? cur.gstStr
                          : checkoutPrice && checkoutPrice.gstPercent > 0
                            ? formatInr(checkoutPrice.gstAmountInr)
                            : 'None configured'}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-[#1E1E2C]">
                      <span>{isFree ? 'Total' : 'Final payable amount'}</span>
                      <span className="text-[#ECC86A]">
                        {isFree ? '₹0' : formatInr(checkoutPrice?.finalPayableInr ?? 0)}
                      </span>
                    </div>
                  </div>
                  {!isFree && (
                    <>
                      <p className="text-[10px] leading-relaxed text-[#8E8EA2]">
                        {checkoutPrice?.taxNote ||
                          'Server price unavailable. Do not pay until the catalogue is restored.'}
                      </p>
                      <p className="text-[10px] leading-relaxed text-[#C4B79A]">
                        Domain connection/setup does not include a free domain. Registration, renewal, third-party hosting, storage overages, business email and gateway MDR/settlement charges are separate.
                      </p>
                    </>
                  )}
                </div>
              );
            })()}
            {!checkoutEnabled && (
              <div
                role="status"
                className="rounded-md border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[10px] leading-relaxed text-[#D8C7A5] mb-4"
              >
                <p className="font-semibold text-amber-300">{PACKAGE_CHECKOUT_BLOCKED_LABEL}</p>
                <p className="mt-1">{PACKAGE_CHECKOUT_BLOCKED_NOTICE}</p>
              </div>
            )}

            {/* Package Boundaries & Ownership Disclosures */}
            <div className="rounded-lg border border-amber-500/20 bg-amber-950/10 p-3 mb-4 text-[10px] text-[#C4B79A] leading-relaxed space-y-1">
              <p className="font-semibold text-amber-300">Package Scope &amp; Responsibilities:</p>
              <p>• <strong>Custom Domain:</strong> Customer owns their domain (e.g. from Cloudflare, GoDaddy). Registration &amp; renewal fees are paid directly to your registrar.</p>
              <p>• <strong>Hosting:</strong> Cloudflare edge hosting is provided under platform arrangements.</p>
              <p>• <strong>Payment Gateway:</strong> Seller website payments flow directly to your own separately linked merchant account.</p>
              <p>• <strong>Tenant Isolation:</strong> You receive exclusive management access to your website. No access to other tenants or platform admin controls.</p>
            </div>

            {/* Checkout — server-verified Razorpay, entitlement activated on verified webhook */}
            {/* Free-start publishing remains separate from paid checkout: {planTier === 'free_start' ? (...) : Razorpay Test checkout} */}
            <div className="space-y-2">
              <div
                role="status"
                className="w-full py-3 rounded-md border border-[#2B2B3C] text-[#B8B8C8] text-xs font-semibold flex items-center justify-center gap-2"
              >
                {!checkoutEnabled ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>{PACKAGE_CHECKOUT_BLOCKED_LABEL}</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4" />
                    <span>Use Razorpay Test Mode above — the only Preview platform checkout option.</span>
                  </>
                )}
              </div>
              {!purchaseModalWebsiteId && checkoutEnabled && (
                <div
                  role="status"
                  className="rounded-md border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[10px] leading-relaxed text-[#D8C7A5]"
                >
                  Save your website draft first so this package purchase binds to an active website ID.
                </div>
              )}
              {checkoutEnabled && checkoutPrice && checkoutPrice.finalPayableInr > 0 && (
                <RazorpayTestCheckout
                  planCode={(PLAN_TIER_CONFIG[planTier] || PLAN_TIER_CONFIG.website_only).code}
                  itemName={(PLAN_TIER_CONFIG[planTier] || PLAN_TIER_CONFIG.website_only).name}
                  purpose="website_purchase"
                  websiteId={purchaseModalWebsiteId || undefined}
                  disabled={checkoutBusy || !checkoutEnabled || !checkoutPrice || !purchaseModalWebsiteId}
                  disabledReason={
                    !checkoutEnabled
                      ? PACKAGE_CHECKOUT_BLOCKED_NOTICE
                      : !checkoutPrice
                        ? 'Server-authoritative price is unavailable. Razorpay Test checkout is blocked.'
                        : !purchaseModalWebsiteId
                          ? 'Save a website draft before continuing to package checkout.'
                          : 'Razorpay Test checkout is unavailable in this state.'
                  }
                  prefill={{
                    name: profile?.name || '',
                    email: profile?.email || '',
                    contact: profile?.phone || '',
                  }}
                  onVerified={() =>
                    onNotify(
                      'Razorpay Test signature verified. Entitlement remains pending until the verified server webhook; do not pay again.'
                    )
                  }
                  onAuthRequired={openAuthModal}
                />
              )}
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                disabled={checkoutBusy}
                className="w-full py-2 rounded-md border border-[#2B2B3C] text-[11px] font-medium text-[#A0A0B2] hover:text-white transition-colors"
              >
                Keep Saved as Unpublished Draft
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Customer Logo Studio Modal */}
      {logoStudioOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl">
            <button
              type="button"
              onClick={() => setLogoStudioOpen(false)}
              className="absolute top-4 right-4 z-10 p-1.5 rounded-md text-[#8E8EA2] hover:text-white bg-[#1A1A26] border border-[#2B2B3C]"
              aria-label="Close Logo Studio"
            >
              <X className="w-4 h-4" />
            </button>
            <CustomerLogoCustomizer
              tenantId={slug}
              tenantName={name}
              currentLogo={{
                ...(logoConfig || {}),
                type: logoImage ? 'image' : 'text',
                imageUrl: logoImage,
                initials: logoText,
                businessName: name,
              }}
              onSaveLogo={(cfg) => {
                setLogoConfig(cfg);
                if (cfg.type === 'image' && cfg.imageUrl) {
                  setLogoImage(cfg.imageUrl);
                } else {
                  setLogoImage('');
                  setLogoText(cfg.initials || 'VV');
                }
                setLogoStudioOpen(false);
                onNotify('Logo customized and updated in website draft!');
              }}
              onNotify={onNotify}
            />
          </div>
        </div>
      )}
    </div>
  );
};
