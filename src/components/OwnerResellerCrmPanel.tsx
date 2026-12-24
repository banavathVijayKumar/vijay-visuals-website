// ============================================================================
// src/components/OwnerResellerCrmPanel.tsx
// VIJAY VISUALS — Platform Owner Reseller CRM, Offline Sales & Delivery UI
// Strict Owner-only workflow: Lead Management -> Contact -> Business Intake ->
// Website Sale (49 Templates + Custom Pricing) -> Offline/Online Payments ->
// Customer Approval & Live Delivery + 9 Live Owner Reports + Audit Trail.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  ExternalLink,
  FileText,
  Globe2,
  History,
  Lock,
  MessageCircle,
  Phone,
  Printer,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  Store,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface OwnerResellerCrmPanelProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onOpenBuilder: (tenantRowId?: number) => void;
  onOpenStorefront: (slug: string) => void;
}

interface CrmLead {
  leadKey: string;
  customerUserId: string;
  email: string;
  fullName: string;
  accountStatus: string;
  createdAt: string;
  registrationType: 'registered' | 'abandoned';
  phone: string;
  whatsapp: string;
  hasValidPhone: boolean;
  hasValidWhatsapp: boolean;
  whatsappConsent: boolean;
  whatsappConsentNote: string;
  contactStatus: string;
  followUpDate: string | null;
  isFollowUpDue: boolean;
  lastContactedAt: string | null;
  paymentStage: 'paid' | 'partially_paid' | 'unpaid' | 'complimentary' | 'abandoned';
  expectedAmountInr: number;
  verifiedOfflineInr: number;
  pendingOfflineInr: number;
  verifiedOnlineInr: number;
  verifiedPaidTotalInr: number;
  remainingBalanceInr: number;
  hasActiveEntitlement: boolean;
  websiteCount: number;
  website: {
    tenantRowId: number;
    websiteId: string;
    publicSlug: string;
    businessName: string;
    status: string;
    published: boolean;
    publishedAt: string | null;
    templateId: string;
    templateName: string;
    category: string;
    address: string;
    phone: string;
    whatsapp: string;
    logoText: string;
    logoImage: string;
    bannerImage: string;
    galleryImages: string[];
    businessHours: string;
    mapLocation: string;
    seoTitle: string;
    seoDescription: string;
    productCount: number;
    serviceCount: number;
  } | null;
  businessIntake: Record<string, any>;
  deal: {
    id: number;
    dealNumber: string;
    websiteId: string;
    templateId: string;
    packageName: string;
    billingCycle?: string;
    sellingPriceInr: number;
    paymentMode: string;
    paymentStatus: string;
    dealStatus: string;
    notes: string;
  } | null;
  offlinePayments: Array<{
    id: number;
    amountInr: number;
    expectedAmountInr: number;
    method: string;
    paymentKind: string;
    status: string;
    paymentDate: string;
    referenceNumber: string;
    receiptNote: string;
    createdAt: string;
  }>;
  invoices: Array<{
    id: number;
    invoiceNumber: string;
    totalInr: number;
    paymentMethod: string;
    externalReceiptRef: string;
    issuedAt: string;
  }>;
  approvalStatus: 'pending_preview' | 'changes_requested' | 'approved';
  approvalNote: string;
  approvedAt: string | null;
  approvedByCustomerName: string;
  deliveryStatus: 'not_started' | 'in_development' | 'preview_ready' | 'approved' | 'delivered';
  deliveredAt: string | null;
  notes: Array<{
    id: number;
    channel: string;
    outcome: string;
    note: string;
    followUpDate: string | null;
    createdByOwnerEmail: string;
    createdAt: string;
  }>;
}

interface CrmResponse {
  ok: boolean;
  reports: {
    totalRegisteredCustomers: number;
    newRegistrations7d: number;
    newRegistrations30d: number;
    unpaidLeads: number;
    abandonedRegistrations: number;
    followUpsDue: number;
    dealsInProgress: number;
    websitesUnderDevelopment: number;
    partiallyPaidCustomers: number;
    fullyPaidCustomers: number;
    websitesDelivered: number;
    verifiedRevenueInr: number;
    verifiedOfflineRevenueInr: number;
    verifiedOnlineRevenueInr: number;
    pendingUnverifiedInr: number;
    outstandingBalanceInr: number;
  };
  leads: CrmLead[];
  templates: Array<{
    id: string;
    name: string;
    category: string;
    badge: string;
    description: string;
    demoSlug: string;
    effectivePackageCode: string;
    effectivePackageName: string;
    effectivePriceInr: number;
  }>;
  razorpayStatus: { mode: string; liveLocked: boolean };
  auditLogs: Array<{
    id: number;
    action: string;
    entityType: string;
    entityId: string;
    details: Record<string, any>;
    createdAt: string;
  }>;
}

const STAGE_BADGES: Record<string, string> = {
  paid: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  partially_paid: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  unpaid: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
  abandoned: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-300',
  complimentary: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
};

const DELIVERY_BADGES: Record<string, string> = {
  delivered: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  approved: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
  preview_ready: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  in_development: 'border-purple-400/40 bg-purple-500/15 text-purple-200',
  not_started: 'border-[#2A2A3B] bg-[#14141F] text-[#9E9EB2]',
};

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export const OwnerResellerCrmPanel: React.FC<OwnerResellerCrmPanelProps> = ({
  onNotify,
  onOpenBuilder,
  onOpenStorefront,
}) => {
  const [data, setData] = useState<CrmResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [mainView, setMainView] = useState<'pipeline' | 'audit'>('pipeline');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [selectedLeadKey, setSelectedLeadKey] = useState('');
  const [detailTab, setDetailTab] = useState<'contact' | 'business' | 'sale' | 'payments' | 'delivery'>('contact');

  // Contact form state
  const [contactPhone, setContactPhone] = useState('');
  const [contactWhatsapp, setContactWhatsapp] = useState('');
  const [contactStatus, setContactStatus] = useState('new_lead');
  const [followUpDate, setFollowUpDate] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [whatsappConsentNote, setWhatsappConsentNote] = useState('');
  const [noteChannel, setNoteChannel] = useState('call');
  const [noteOutcome, setNoteOutcome] = useState('');
  const [noteText, setNoteText] = useState('');

  // Business intake state + overwrite guard
  const [intakeBusinessName, setIntakeBusinessName] = useState('');
  const [intakeCategory, setIntakeCategory] = useState('');
  const [intakeAddress, setIntakeAddress] = useState('');
  const [intakePhone, setIntakePhone] = useState('');
  const [intakeWhatsapp, setIntakeWhatsapp] = useState('');
  const [intakeLogoText, setIntakeLogoText] = useState('');
  const [intakeLogoImage, setIntakeLogoImage] = useState('');
  const [intakeBannerImage, setIntakeBannerImage] = useState('');
  const [intakeGalleryText, setIntakeGalleryText] = useState('');
  const [intakeHours, setIntakeHours] = useState('');
  const [intakeMapUrl, setIntakeMapUrl] = useState('');
  const [intakeSeoTitle, setIntakeSeoTitle] = useState('');
  const [intakeSeoDesc, setIntakeSeoDesc] = useState('');
  const [intakeProductsNote, setIntakeProductsNote] = useState('');
  const [intakeServicesNote, setIntakeServicesNote] = useState('');
  const [intakeMenuNote, setIntakeMenuNote] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcPrice, setNewSvcPrice] = useState('');
  const [overwriteFieldsPending, setOverwriteFieldsPending] = useState<string[] | null>(null);

  // Sale / 49-template state
  const [tplSearch, setTplSearch] = useState('');
  const [saleTemplateId, setSaleTemplateId] = useState('clothing-store');
  const [saleBusinessName, setSaleBusinessName] = useState('');
  const [saleSlug, setSaleSlug] = useState('');
  const [salePackageCode, setSalePackageCode] = useState('business-website');
  const [salePackageName, setSalePackageName] = useState('Gold / Business Website Package');
  const [saleBillingCycle, setSaleBillingCycle] = useState<'one_time' | 'monthly' | 'yearly'>('one_time');
  const [salePriceInr, setSalePriceInr] = useState('7999');
  const [saleNotes, setSaleNotes] = useState('');

  // Offline Payment recording form
  const [payPlanCode, setPayPlanCode] = useState('business-website');
  const [payAmountInr, setPayAmountInr] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payKind, setPayKind] = useState<'partial' | 'full'>('partial');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payNote, setPayNote] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState<Record<string, any> | null>(null);

  // Delivery & Customer approval
  const [approvalStatus, setApprovalStatus] = useState<'pending_preview' | 'changes_requested' | 'approved'>('pending_preview');
  const [approvalCustomerName, setApprovalCustomerName] = useState('');
  const [approvalNote, setApprovalNote] = useState('');

  // Inline shop-floor New Customer creation (secure email invite + explicit consent)
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newShopCustName, setNewShopCustName] = useState('');
  const [newShopCustEmail, setNewShopCustEmail] = useState('');
  const [newShopCustPhone, setNewShopCustPhone] = useState('');
  const [newShopCustConsent, setNewShopCustConsent] = useState(false);
  const [newShopCustWaConsent, setNewShopCustWaConsent] = useState(false);

  const loadCrm = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ filter, search, sort });
      const res = await apiFetch<CrmResponse>(`/api/platform-owner/reseller-crm?${qs.toString()}`);
      setData(res);
      if (res.leads.length > 0 && !res.leads.some((l) => l.leadKey === selectedLeadKey)) {
        setSelectedLeadKey(res.leads[0].leadKey);
      }
    } catch (err: any) {
      onNotify(err?.message || 'Failed to load Owner Reseller CRM.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filter, search, sort, selectedLeadKey, onNotify]);

  useEffect(() => {
    void loadCrm();
  }, [filter, sort]);

  const activeLead = useMemo(
    () => (data?.leads || []).find((l) => l.leadKey === selectedLeadKey) || data?.leads[0] || null,
    [data, selectedLeadKey]
  );

  useEffect(() => {
    if (!activeLead) return;
    setContactPhone(activeLead.phone || '');
    setContactWhatsapp(activeLead.whatsapp || '');
    setContactStatus(activeLead.contactStatus || 'new_lead');
    setFollowUpDate(activeLead.followUpDate || '');
    setWhatsappConsent(Boolean(activeLead.whatsappConsent));
    setWhatsappConsentNote(activeLead.whatsappConsentNote || '');

    const bi = activeLead.businessIntake || {};
    setIntakeBusinessName(bi.businessName || activeLead.website?.businessName || '');
    setIntakeCategory(bi.category || activeLead.website?.category || '');
    setIntakeAddress(bi.address || activeLead.website?.address || '');
    setIntakePhone(bi.phone || activeLead.phone || '');
    setIntakeWhatsapp(bi.whatsapp || activeLead.whatsapp || '');
    setIntakeLogoText(bi.logoText || activeLead.website?.logoText || '');
    setIntakeLogoImage(bi.logoImage || activeLead.website?.logoImage || '');
    setIntakeBannerImage(bi.bannerImage || activeLead.website?.bannerImage || '');
    setIntakeGalleryText(Array.isArray(bi.galleryImages) ? bi.galleryImages.join('\n') : '');
    setIntakeHours(bi.businessHours || activeLead.website?.businessHours || '');
    setIntakeMapUrl(bi.mapLocation || activeLead.website?.mapLocation || '');
    setIntakeSeoTitle(bi.seoTitle || activeLead.website?.seoTitle || '');
    setIntakeSeoDesc(bi.seoDescription || activeLead.website?.seoDescription || '');
    setIntakeProductsNote(bi.productsCatalogNote || '');
    setIntakeServicesNote(bi.servicesNote || '');
    setIntakeMenuNote(bi.menuNote || '');
    setOverwriteFieldsPending(null);

    setSaleBusinessName(bi.businessName || activeLead.website?.businessName || '');
    setSaleTemplateId(activeLead.website?.templateId || 'clothing-store');
    setSalePriceInr(String(activeLead.deal?.sellingPriceInr ?? 7999));
    setSalePackageName(activeLead.deal?.packageName || 'Gold / Business Website Package');
    setApprovalStatus(activeLead.approvalStatus || 'pending_preview');
    setApprovalCustomerName(activeLead.approvedByCustomerName || activeLead.fullName || '');
    setApprovalNote(activeLead.approvalNote || '');
  }, [activeLead?.leadKey]);

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase();
    const list = data?.templates || [];
    if (!q) return list;
    return list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
    );
  }, [data?.templates, tplSearch]);

  const runMutation = async (payload: Record<string, any>, successMsg: string) => {
    setBusy(true);
    try {
      const res = await apiFetch<Record<string, any>>('/api/platform-owner/reseller-crm', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onNotify(successMsg, 'success');
      await loadCrm();
      return res;
    } catch (err: any) {
      if (err?.code === 'CONFIRM_OVERWRITE_REQUIRED' && Array.isArray(err?.existingFields)) {
        setOverwriteFieldsPending(err.existingFields);
        onNotify(err.message || 'Confirm overwrite of existing customer content.', 'info');
      } else {
        onNotify(err?.message || 'CRM action failed.', 'error');
      }
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead) return;
    await runMutation(
      {
        action: 'update_lead_contact',
        leadKey: activeLead.leadKey,
        customerUserId: activeLead.customerUserId,
        email: activeLead.email,
        customerName: activeLead.fullName,
        collectedPhone: contactPhone.trim(),
        collectedWhatsapp: contactWhatsapp.trim(),
        contactStatus,
        followUpDate: followUpDate || null,
        whatsappConsent,
        whatsappConsentNote,
        websiteId: activeLead.website?.websiteId || '',
        channel: noteChannel,
        outcome: noteOutcome.trim(),
        note: noteText.trim(),
      },
      'Lead contact details and CRM status updated.'
    );
    setNoteText('');
    setNoteOutcome('');
  };

  const handleSaveBusinessInfo = async (e: React.FormEvent, confirmOverwrite = false) => {
    e.preventDefault();
    if (!activeLead) return;
    const galleryImages = intakeGalleryText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await runMutation(
      {
        action: 'collect_update_business_info',
        leadKey: activeLead.leadKey,
        customerUserId: activeLead.customerUserId,
        email: activeLead.email,
        websiteId: activeLead.website?.websiteId || '',
        confirmOverwrite,
        businessIntake: {
          businessName: intakeBusinessName.trim(),
          category: intakeCategory.trim(),
          address: intakeAddress.trim(),
          phone: intakePhone.trim(),
          whatsapp: intakeWhatsapp.trim(),
          logoText: intakeLogoText.trim(),
          logoImage: intakeLogoImage.trim(),
          bannerImage: intakeBannerImage.trim(),
          galleryImages,
          businessHours: intakeHours.trim(),
          mapLocation: intakeMapUrl.trim(),
          seoTitle: intakeSeoTitle.trim(),
          seoDescription: intakeSeoDesc.trim(),
          productsCatalogNote: intakeProductsNote.trim(),
          servicesNote: intakeServicesNote.trim(),
          menuNote: intakeMenuNote.trim(),
        },
        ...(newProdName.trim() && Number(newProdPrice) > 0
          ? { newProduct: { name: newProdName.trim(), priceInr: Number(newProdPrice), category: intakeCategory || 'Featured' } }
          : {}),
        ...(newSvcName.trim()
          ? { newService: { name: newSvcName.trim(), priceInr: Number(newSvcPrice || 0) } }
          : {}),
      },
      'Business details saved safely with audit log.'
    );
    if (res) {
      setOverwriteFieldsPending(null);
      setNewProdName('');
      setNewProdPrice('');
      setNewSvcName('');
      setNewSvcPrice('');
    }
  };

  const handleCreateSaleDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead) return;
    await runMutation(
      {
        action: 'create_crm_website_deal',
        customerUserId: activeLead.customerUserId,
        email: activeLead.email,
        businessName: saleBusinessName.trim() || `${activeLead.fullName} Store`,
        slug: saleSlug.trim(),
        templateId: saleTemplateId,
        packageCode: salePackageCode,
        packageName: salePackageName,
        billingCycle: saleBillingCycle,
        sellingPriceInr: Number(salePriceInr || 0),
        notes: saleNotes.trim(),
      },
      'Unpublished website draft and sales deal created.'
    );
  };

  const handleUpdatePricing = async () => {
    if (!activeLead?.website?.websiteId) return;
    await runMutation(
      {
        action: 'update_deal_pricing',
        websiteId: activeLead.website.websiteId,
        packageName: salePackageName,
        sellingPriceInr: Number(salePriceInr || 0),
        notes: saleNotes.trim(),
      },
      'Custom package pricing updated (payment status unchanged).'
    );
  };

  const handleRecordOfflinePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead?.website?.websiteId) return;
    setBusy(true);
    try {
      await apiFetch('/api/platform-owner/offline-payments', {
        method: 'POST',
        body: JSON.stringify({
          websiteId: activeLead.website.websiteId,
          ownerId: activeLead.customerUserId,
          customerEmail: activeLead.email,
          planCode: payPlanCode,
          planName: salePackageName,
          expectedAmountInr: activeLead.expectedAmountInr || Number(salePriceInr || 0),
          amountInr: Number(payAmountInr),
          method: payMethod,
          paymentDate: payDate,
          referenceNumber: payRef.trim(),
          receiptNote: payNote.trim(),
          paymentKind: payKind,
        }),
      });
      onNotify('Offline payment recorded (pending Owner verification).', 'success');
      setPayAmountInr('');
      setPayRef('');
      setPayNote('');
      await loadCrm();
    } catch (err: any) {
      onNotify(err?.message || 'Unable to record offline payment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOfflinePayment = async (id: number, action: 'verify' | 'reject') => {
    setBusy(true);
    try {
      await apiFetch(`/api/platform-owner/offline-payments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      onNotify(action === 'verify' ? 'Payment verified cleanly.' : 'Payment rejected.', 'success');
      await loadCrm();
    } catch (err: any) {
      onNotify(err?.message || 'Unable to update payment verification.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead?.website?.websiteId) return;
    await runMutation(
      {
        action: 'record_customer_approval',
        leadKey: activeLead.leadKey,
        websiteId: activeLead.website.websiteId,
        email: activeLead.email,
        approvalStatus,
        approvedByCustomerName: approvalCustomerName.trim(),
        approvalNote: approvalNote.trim(),
      },
      'Customer approval state saved.'
    );
  };

  const handleDeliverPublish = async () => {
    if (!activeLead?.website?.websiteId) return;
    await runMutation(
      {
        action: 'deliver_publish_website',
        leadKey: activeLead.leadKey,
        websiteId: activeLead.website.websiteId,
      },
      'Website published & delivered live!'
    );
  };

  const handleCreateShopCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopCustName.trim() || !newShopCustEmail.trim() || !newShopCustConsent) {
      onNotify('Customer name, valid email, and explicit consent are required.', 'error');
      return;
    }
    setBusy(true);
    try {
      const custRes = await apiFetch<{
        ok: boolean;
        customer?: { id: string; email: string; fullName: string };
        message?: string;
      }>('/api/platform-owner/reseller-studio', {
        method: 'POST',
        body: JSON.stringify({
          action: 'create_customer_account',
          fullName: newShopCustName.trim(),
          email: newShopCustEmail.trim(),
          phone: newShopCustPhone.trim(),
          customerConsent: newShopCustConsent,
          whatsappConsent: newShopCustWaConsent,
        }),
      });
      if (custRes?.customer?.id) {
        setSelectedLeadKey(`uid:${custRes.customer.id}`);
        setShowNewCustomerForm(false);
        setNewShopCustName('');
        setNewShopCustEmail('');
        setNewShopCustPhone('');
        setNewShopCustConsent(false);
        setNewShopCustWaConsent(false);
        onNotify(custRes.message || 'Customer invite sent & CRM lead linked.', 'success');
        await loadCrm();
      }
    } catch (err: any) {
      onNotify(err?.message || 'Unable to create customer account.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const r = data?.reports;

  return (
    <div className="space-y-6">
      {/* Header & Main Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#242433] bg-[#0D0D14] p-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#D4AF37]" />
            <span>Owner Reseller CRM & Offline Sales Pipeline</span>
          </h2>
          <p className="text-xs text-[#8E8EA2]">
            Track self-registered & unpaid leads, collect business details, sell any of 49 templates offline, verify payments, record customer approval, and deliver live websites.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-200">
            <Lock className="h-3 w-3" />
            Razorpay Live: {data?.razorpayStatus?.mode || 'live_locked'}
          </span>
          <button
            type="button"
            onClick={() => setShowNewCustomerForm((v) => !v)}
            className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#08080A] hover:bg-[#ECC86A]"
          >
            {showNewCustomerForm ? 'Close' : '+ New Shop Customer'}
          </button>
          <button
            type="button"
            onClick={() => setMainView('pipeline')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              mainView === 'pipeline' ? 'bg-[#D4AF37] text-[#08080A]' : 'border border-[#2A2A3B] text-[#C8C8D8]'
            }`}
          >
            CRM Pipeline
          </button>
          <button
            type="button"
            onClick={() => setMainView('audit')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              mainView === 'audit' ? 'bg-[#D4AF37] text-[#08080A]' : 'border border-[#2A2A3B] text-[#C8C8D8]'
            }`}
          >
            <History className="inline h-3.5 w-3.5 mr-1" /> Audit History
          </button>
          <button
            type="button"
            onClick={() => void loadCrm()}
            disabled={loading}
            className="rounded-lg border border-[#2A2A3B] px-3 py-1.5 text-xs text-[#C8C8D8] hover:text-white"
          >
            <RefreshCw className={`inline h-3.5 w-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Inline New Shop Customer Onboarding Form */}
      {showNewCustomerForm && (
        <form onSubmit={handleCreateShopCustomer} className="rounded-xl border border-[#D4AF37]/40 bg-[#0D0D14] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-white">Invite Shop Customer (Verified Email Ownership Required)</h3>
            <span className="text-[11px] text-[#8E8EA2]">Customer receives an inbox link to verify email &amp; set their own password</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input required value={newShopCustName} onChange={(e) => setNewShopCustName(e.target.value)} placeholder="Customer / Owner Name" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
            <input type="email" required value={newShopCustEmail} onChange={(e) => setNewShopCustEmail(e.target.value)} placeholder="Customer Email" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
            <input type="tel" value={newShopCustPhone} onChange={(e) => setNewShopCustPhone(e.target.value)} placeholder="Mobile / WhatsApp (10 digits)" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
          </div>
          <div className="space-y-1.5 text-[#C8C8D8]">
            <label className="flex items-center gap-2">
              <input type="checkbox" required checked={newShopCustConsent} onChange={(e) => setNewShopCustConsent(e.target.checked)} className="accent-[#D4AF37]" />
              <span>Customer explicitly consented to account creation &amp; receiving their email setup link</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={newShopCustWaConsent} onChange={(e) => setNewShopCustWaConsent(e.target.checked)} className="accent-[#D4AF37]" />
              <span>Customer consented to WhatsApp &amp; phone updates for website onboarding</span>
            </label>
          </div>
          <button type="submit" disabled={busy || !newShopCustConsent} className="rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-[#08080A] disabled:opacity-50">
            {busy ? 'Sending Invite...' : 'Send Invite & Open in CRM'}
          </button>
        </form>
      )}

      {/* 9 Live Owner Reports KPI Bar */}
      {r && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: 'New Reg (7d / 30d)', val: `${r.newRegistrations7d} / ${r.newRegistrations30d}`, sub: `${r.totalRegisteredCustomers} total`, color: 'text-white' },
            { label: 'Unpaid Leads', val: r.unpaidLeads, sub: `${r.abandonedRegistrations} abandoned`, color: 'text-rose-300' },
            { label: 'Follow-ups Due', val: r.followUpsDue, sub: 'Today or overdue', color: 'text-amber-300' },
            { label: 'Deals in Progress', val: r.dealsInProgress, sub: `${r.websitesUnderDevelopment} under dev`, color: 'text-sky-300' },
            { label: 'Partially Paid', val: r.partiallyPaidCustomers, sub: `Balance: ${inr.format(r.outstandingBalanceInr)}`, color: 'text-amber-200' },
            { label: 'Fully Paid', val: r.fullyPaidCustomers, sub: 'Verified paid', color: 'text-emerald-300' },
            { label: 'Websites Delivered', val: r.websitesDelivered, sub: 'Approved & Live', color: 'text-emerald-300' },
            { label: 'Verified Revenue', val: inr.format(r.verifiedRevenueInr), sub: `Offline ${inr.format(r.verifiedOfflineRevenueInr)}`, color: 'text-[#ECC86A]' },
            { label: 'Pending Unverified', val: inr.format(r.pendingUnverifiedInr), sub: 'Not in revenue yet', color: 'text-[#9E9EB2]' },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-[#242433] bg-[#0D0D14] p-3">
              <p className="text-[10px] uppercase tracking-wider text-[#8E8EA2]">{k.label}</p>
              <p className={`mt-1 text-lg font-bold ${k.color}`}>{k.val}</p>
              <p className="text-[11px] text-[#7D7D94]">{k.sub}</p>
            </div>
          ))}
        </div>
      )}

      {mainView === 'audit' ? (
        <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">CRM, Pricing, Payment & Delivery Audit Log</h3>
          {(data?.auditLogs || []).length === 0 ? (
            <p className="text-xs text-[#8E8EA2]">No CRM audit events recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs max-h-[520px] overflow-y-auto">
              {(data?.auditLogs || []).map((a) => (
                <div key={a.id} className="rounded-lg border border-[#1E1E2B] bg-[#09090F] p-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#ECC86A]">{a.action}</span>
                    <span className="ml-2 text-[#8E8EA2]">{a.entityType} · {a.entityId}</span>
                  </div>
                  <span className="text-[#7D7D94]">{a.createdAt}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Filter / Search / Sort Controls */}
          <div className="rounded-xl border border-[#242433] bg-[#0D0D14] p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                ['all', 'All Leads'],
                ['unpaid', 'Unpaid'],
                ['partially_paid', 'Partially Paid'],
                ['paid', 'Paid'],
                ['abandoned', 'Abandoned Signups'],
                ['follow_up_due', 'Follow-ups Due'],
                ['in_development', 'Under Dev'],
                ['delivered', 'Delivered'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    filter === id ? 'bg-[#D4AF37] text-[#08080A]' : 'border border-[#262636] bg-[#12121B] text-[#A7A7BA]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#6B6B80]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void loadCrm()}
                  placeholder="Search customer name, email, phone, shop, deal..."
                  className="w-full rounded-lg border border-[#252534] bg-[#08080A] pl-9 pr-3 py-2 text-xs text-white"
                />
              </div>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort leads"
                className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
              >
                <option value="newest">Newest First</option>
                <option value="follow_up">Follow-up Date Due</option>
                <option value="balance_desc">Highest Balance Due</option>
                <option value="name_asc">Customer Name A–Z</option>
                <option value="oldest">Oldest First</option>
              </select>
              <button
                type="button"
                onClick={() => void loadCrm()}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A]"
              >
                Search
              </button>
            </div>
          </div>

          {/* Main 2-Column Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Leads List */}
            <div className="lg:col-span-5 rounded-xl border border-[#242433] bg-[#0D0D14] p-3 space-y-2 max-h-[780px] overflow-y-auto">
              {(data?.leads || []).length === 0 ? (
                <p className="py-10 text-center text-xs text-[#8E8EA2]">No customer leads match this filter.</p>
              ) : (
                (data?.leads || []).map((l) => {
                  const selected = activeLead?.leadKey === l.leadKey;
                  return (
                    <button
                      key={l.leadKey}
                      type="button"
                      onClick={() => setSelectedLeadKey(l.leadKey)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors space-y-1.5 ${
                        selected
                          ? 'border-[#D4AF37] bg-[#161522]'
                          : 'border-[#1E1E2B] bg-[#09090F] hover:border-[#2F2F42]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{l.fullName}</p>
                          <p className="text-[11px] text-[#8E8EA2] truncate">{l.email}</p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${STAGE_BADGES[l.paymentStage] || ''}`}>
                          {l.paymentStage.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#C8C8D8] truncate">
                          {l.website?.businessName || l.businessIntake?.businessName || 'No website yet'}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] ${DELIVERY_BADGES[l.deliveryStatus] || ''}`}>
                          {l.deliveryStatus.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[#8E8EA2]">
                        <span>{l.phone ? `📞 ${l.phone}` : 'No phone'}</span>
                        <span>
                          {l.expectedAmountInr > 0
                            ? `Paid ${inr.format(l.verifiedPaidTotalInr)} / ${inr.format(l.expectedAmountInr)}`
                            : l.registrationType === 'abandoned'
                              ? 'Incomplete OTP signup'
                              : 'No deal yet'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Lead Detail Tabs */}
            <div className="lg:col-span-7 rounded-xl border border-[#242433] bg-[#0D0D14] p-5 space-y-5">
              {!activeLead ? (
                <div className="py-16 text-center text-xs text-[#8E8EA2]">Select a customer lead from the left list.</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E1E2B] pb-4">
                    <div>
                      <h3 className="text-base font-bold text-white">{activeLead.fullName}</h3>
                      <p className="text-xs text-[#8E8EA2]">
                        {activeLead.email} · Registered: {activeLead.createdAt ? new Date(activeLead.createdAt).toLocaleDateString() : 'N/A'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeLead.hasValidPhone && (
                        <a
                          href={`tel:+${activeLead.phone}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                        >
                          <Phone className="h-3.5 w-3.5" /> Call
                        </a>
                      )}
                      {activeLead.hasValidWhatsapp && (
                        <a
                          href={activeLead.whatsappConsent ? `https://wa.me/${activeLead.whatsapp}` : '#'}
                          target={activeLead.whatsappConsent ? '_blank' : undefined}
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (!activeLead.whatsappConsent) {
                              e.preventDefault();
                              onNotify('Confirm and save customer WhatsApp consent below before opening WhatsApp.', 'info');
                            }
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            activeLead.whatsappConsent
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                              : 'border-[#2A2A3B] bg-[#12121B] text-[#8E8EA2]'
                          }`}
                        >
                          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Detail Tabs */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      ['contact', 'Contact & Notes'],
                      ['business', 'Business Info'],
                      ['sale', '49 Templates & Deal'],
                      ['payments', 'Payments & Invoices'],
                      ['delivery', 'Preview & Delivery'],
                    ].map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setDetailTab(id as any)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          detailTab === id
                            ? 'bg-[#D4AF37] text-[#08080A]'
                            : 'border border-[#262636] bg-[#11111A] text-[#C8C8D8]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* TAB 1: Contact & Notes */}
                  {detailTab === 'contact' && (
                    <div className="space-y-4">
                      <form onSubmit={handleSaveContact} className="space-y-3 rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <label className="block text-[#8E8EA2] mb-1">Phone Number</label>
                            <input
                              type="tel"
                              value={contactPhone}
                              onChange={(e) => setContactPhone(e.target.value)}
                              placeholder="10-digit mobile"
                              className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[#8E8EA2] mb-1">WhatsApp Number</label>
                            <input
                              type="tel"
                              value={contactWhatsapp}
                              onChange={(e) => setContactWhatsapp(e.target.value)}
                              placeholder="9198..."
                              className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[#8E8EA2] mb-1">CRM Contact Status</label>
                            <select
                              value={contactStatus}
                              onChange={(e) => setContactStatus(e.target.value)}
                              aria-label="CRM Contact Status"
                              className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white"
                            >
                              <option value="new_lead">New Lead</option>
                              <option value="contacted">Contacted</option>
                              <option value="interested">Interested</option>
                              <option value="proposal_sent">Proposal Sent</option>
                              <option value="negotiating">Negotiating</option>
                              <option value="won">Won</option>
                              <option value="on_hold">On Hold</option>
                              <option value="not_interested">Not Interested</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[#8E8EA2] mb-1">Follow-Up Date</label>
                            <input
                              type="date"
                              value={followUpDate}
                              onChange={(e) => setFollowUpDate(e.target.value)}
                              className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white"
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-xs text-[#C8C8D8]">
                          <input
                            type="checkbox"
                            checked={whatsappConsent}
                            onChange={(e) => setWhatsappConsent(e.target.checked)}
                            className="accent-[#D4AF37]"
                          />
                          <span>Customer explicitly consented to WhatsApp & phone follow-up</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <select
                            value={noteChannel}
                            onChange={(e) => setNoteChannel(e.target.value)}
                            aria-label="Log channel"
                            className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white"
                          >
                            <option value="call">Phone Call</option>
                            <option value="in_person">Shop / In-Person Visit</option>
                            <option value="whatsapp">WhatsApp Discussion</option>
                            <option value="email">Email</option>
                          </select>
                          <input
                            type="text"
                            value={noteOutcome}
                            onChange={(e) => setNoteOutcome(e.target.value)}
                            placeholder="Outcome (e.g. Requested Gold demo)"
                            className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Add call notes, shop requirements, or follow-up reminder..."
                          className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-xs text-white"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#08080A] disabled:opacity-50"
                        >
                          {busy ? 'Saving...' : 'Save Contact & Log Note'}
                        </button>
                      </form>

                      <div className="space-y-2 text-xs">
                        <h4 className="font-bold text-white">Sales & Contact History ({activeLead.notes.length})</h4>
                        {activeLead.notes.length === 0 ? (
                          <p className="text-[#8E8EA2]">No call or sales notes recorded yet.</p>
                        ) : (
                          activeLead.notes.map((n) => (
                            <div key={n.id} className="rounded-lg border border-[#1E1E2B] bg-[#09090F] p-3">
                              <div className="flex justify-between text-[10px] text-[#8E8EA2]">
                                <span className="uppercase font-semibold text-[#ECC86A]">
                                  {n.channel} {n.outcome ? `· ${n.outcome}` : ''}
                                </span>
                                <span>{n.createdAt}</span>
                              </div>
                              <p className="mt-1 text-[#E8E8ED]">{n.note}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: Business Info Collection & Safe Update */}
                  {detailTab === 'business' && (
                    <form onSubmit={(e) => handleSaveBusinessInfo(e, false)} className="space-y-3 text-xs rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4">
                      {overwriteFieldsPending && (
                        <div className="rounded-lg border border-amber-500/50 bg-amber-950/30 p-3 space-y-2 text-amber-200">
                          <div className="flex items-center gap-2 font-bold">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>Existing customer content detected ({overwriteFieldsPending.join(', ')})</span>
                          </div>
                          <p className="text-[11px]">To protect customer data from accidental replacement, confirm before overwriting:</p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => void handleSaveBusinessInfo(e, true)}
                              className="rounded bg-amber-400 px-3 py-1 font-bold text-[#08080A]"
                            >
                              Confirm & Overwrite Customer Content
                            </button>
                            <button
                              type="button"
                              onClick={() => setOverwriteFieldsPending(null)}
                              className="rounded border border-amber-400/40 px-3 py-1"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input value={intakeBusinessName} onChange={(e) => setIntakeBusinessName(e.target.value)} placeholder="Business / Shop Name" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <input value={intakeCategory} onChange={(e) => setIntakeCategory(e.target.value)} placeholder="Category (e.g. Restaurant, Boutique)" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <input value={intakePhone} onChange={(e) => setIntakePhone(e.target.value)} placeholder="Business Phone" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <input value={intakeWhatsapp} onChange={(e) => setIntakeWhatsapp(e.target.value)} placeholder="Business WhatsApp" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                      </div>
                      <input value={intakeAddress} onChange={(e) => setIntakeAddress(e.target.value)} placeholder="Full Shop Address" className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input value={intakeHours} onChange={(e) => setIntakeHours(e.target.value)} placeholder="Business Hours (Mon-Sat 9 AM - 9 PM)" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <input type="url" value={intakeMapUrl} onChange={(e) => setIntakeMapUrl(e.target.value)} placeholder="Google Maps Location URL (https://...)" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <input value={intakeLogoText} onChange={(e) => setIntakeLogoText(e.target.value)} placeholder="Logo Badge Text" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <input value={intakeLogoImage} onChange={(e) => setIntakeLogoImage(e.target.value)} placeholder="Logo Image URL (optional)" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <input value={intakeBannerImage} onChange={(e) => setIntakeBannerImage(e.target.value)} placeholder="Banner Image URL (optional)" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <input value={intakeSeoTitle} onChange={(e) => setIntakeSeoTitle(e.target.value)} placeholder="SEO Page Title" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                      </div>
                      <textarea rows={2} value={intakeSeoDesc} onChange={(e) => setIntakeSeoDesc(e.target.value)} placeholder="SEO Meta Description" className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                      <textarea rows={2} value={intakeGalleryText} onChange={(e) => setIntakeGalleryText(e.target.value)} placeholder="Gallery Image URLs (one per line or comma separated)" className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <textarea rows={2} value={intakeProductsNote} onChange={(e) => setIntakeProductsNote(e.target.value)} placeholder="Collected products & prices" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <textarea rows={2} value={intakeServicesNote} onChange={(e) => setIntakeServicesNote(e.target.value)} placeholder="Collected services list" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        <textarea rows={2} value={intakeMenuNote} onChange={(e) => setIntakeMenuNote(e.target.value)} placeholder="Menu / catalog notes" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                      </div>

                      {activeLead.website && (
                        <div className="rounded-lg border border-[#252534] bg-[#08080A] p-3 space-y-2">
                          <p className="font-semibold text-[#ECC86A]">Optional: Append Product or Service to Storefront ({activeLead.website.productCount} products · {activeLead.website.serviceCount} services)</p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <input value={newProdName} onChange={(e) => setNewProdName(e.target.value)} placeholder="New product name" className="rounded border border-[#252534] bg-[#0D0D14] px-2.5 py-1.5 text-white" />
                            <input type="number" value={newProdPrice} onChange={(e) => setNewProdPrice(e.target.value)} placeholder="Product ₹" className="rounded border border-[#252534] bg-[#0D0D14] px-2.5 py-1.5 text-white" />
                            <input value={newSvcName} onChange={(e) => setNewSvcName(e.target.value)} placeholder="New service name" className="rounded border border-[#252534] bg-[#0D0D14] px-2.5 py-1.5 text-white" />
                            <input type="number" value={newSvcPrice} onChange={(e) => setNewSvcPrice(e.target.value)} placeholder="Service ₹" className="rounded border border-[#252534] bg-[#0D0D14] px-2.5 py-1.5 text-white" />
                          </div>
                        </div>
                      )}

                      <button type="submit" disabled={busy} className="rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-[#08080A] disabled:opacity-50">
                        {busy ? 'Saving...' : 'Save Business Information'}
                      </button>
                    </form>
                  )}

                  {/* TAB 3: 49 Templates & Website Sale Deal */}
                  {detailTab === 'sale' && (
                    <div className="space-y-4 text-xs">
                      {activeLead.website && (
                        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-white">Assigned Website: {activeLead.website.businessName}</p>
                            <p className="text-[#A7A7BA]">
                              Deal {activeLead.deal?.dealNumber || '—'} · /site/{activeLead.website.publicSlug} · Status: {activeLead.website.status}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenBuilder(activeLead.website?.tenantRowId)}
                              className="rounded-lg bg-[#D4AF37] px-3 py-1.5 font-bold text-[#08080A]"
                            >
                              Customize in Builder
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleUpdatePricing()}
                              disabled={busy}
                              className="rounded-lg border border-[#D4AF37]/40 px-3 py-1.5 text-[#ECC86A]"
                            >
                              Update Custom Price
                            </button>
                          </div>
                        </div>
                      )}

                      <form onSubmit={handleCreateSaleDeal} className="space-y-3 rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-bold text-white">All {data?.templates.length || 49} Industry Templates</h4>
                          <input
                            type="search"
                            value={tplSearch}
                            onChange={(e) => setTplSearch(e.target.value)}
                            placeholder="Search 49 templates..."
                            className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-1.5 text-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                          {filteredTemplates.map((tpl) => {
                            const selected = saleTemplateId === tpl.id;
                            return (
                              <div
                                key={tpl.id}
                                onClick={() => setSaleTemplateId(tpl.id)}
                                className={`cursor-pointer rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                                  selected ? 'border-[#D4AF37] bg-[#161522]' : 'border-[#222230] bg-[#0C0C14]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-white truncate">{tpl.name}</p>
                                  <p className="text-[10px] text-[#8E8EA2]">{tpl.category} · {tpl.effectivePackageName}</p>
                                </div>
                                {tpl.demoSlug && (
                                  <button
                                    type="button"
                                    onClick={(ev) => {
                                      ev.stopPropagation();
                                      onOpenStorefront(tpl.demoSlug);
                                    }}
                                    className="shrink-0 rounded border border-[#2E2E40] px-2 py-1 text-[10px] text-[#ECC86A]"
                                  >
                                    Preview
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                          <input required value={saleBusinessName} onChange={(e) => setSaleBusinessName(e.target.value)} placeholder="Customer Website / Business Name" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                          <input value={saleSlug} onChange={(e) => setSaleSlug(e.target.value)} placeholder="Custom URL Slug (optional)" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                          <select
                            value={salePackageCode}
                            onChange={(e) => {
                              const code = e.target.value;
                              setSalePackageCode(code);
                              if (code === 'starter-website') { setSalePackageName('Starter Website Package'); setSalePriceInr('2999'); }
                              else if (code === 'business-website') { setSalePackageName('Gold / Business Website Package'); setSalePriceInr('7999'); }
                              else if (code === 'ecommerce-website') { setSalePackageName('Premium / E-Commerce Package'); setSalePriceInr('14999'); }
                              else if (code === 'free-start') { setSalePackageName('Free Start'); setSalePriceInr('0'); }
                            }}
                            aria-label="Select package"
                            className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white"
                          >
                            <option value="starter-website">Starter Package (₹2,999)</option>
                            <option value="business-website">Gold / Business Package (₹7,999)</option>
                            <option value="ecommerce-website">Premium E-Commerce (₹14,999)</option>
                            <option value="custom">Custom Selling Price</option>
                            <option value="free-start">Free Start (₹0)</option>
                          </select>
                          <select
                            value={saleBillingCycle}
                            onChange={(e) => setSaleBillingCycle(e.target.value as 'one_time' | 'monthly' | 'yearly')}
                            aria-label="Billing cycle"
                            className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white"
                          >
                            <option value="one_time">One-Time Package</option>
                            <option value="monthly">Monthly Plan</option>
                            <option value="yearly">Yearly Plan</option>
                          </select>
                          <input type="number" min={0} value={salePriceInr} onChange={(e) => setSalePriceInr(e.target.value)} placeholder="Custom Selling Price (₹)" className="rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                        </div>
                        <input value={saleNotes} onChange={(e) => setSaleNotes(e.target.value)} placeholder="Sales deal notes / deliverables" className="w-full rounded-lg border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />

                        <button
                          type="submit"
                          disabled={busy || activeLead.registrationType === 'abandoned'}
                          className="rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-[#08080A] disabled:opacity-50"
                        >
                          {activeLead.registrationType === 'abandoned'
                            ? 'Customer Must Complete Account Signup First'
                            : 'Create Unpublished Website & Sales Deal'}
                        </button>
                      </form>
                    </div>
                  )}

                  {/* TAB 4: Offline & Online Payments + Genuine Invoices */}
                  {detailTab === 'payments' && (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-lg border border-[#1E1E2B] bg-[#09090F] p-3">
                          <p className="text-[10px] text-[#8E8EA2]">Deal Price</p>
                          <p className="text-sm font-bold text-white">{inr.format(activeLead.expectedAmountInr)}</p>
                        </div>
                        <div className="rounded-lg border border-[#1E1E2B] bg-[#09090F] p-3">
                          <p className="text-[10px] text-[#8E8EA2]">Verified Paid</p>
                          <p className="text-sm font-bold text-emerald-300">{inr.format(activeLead.verifiedPaidTotalInr)}</p>
                        </div>
                        <div className="rounded-lg border border-[#1E1E2B] bg-[#09090F] p-3">
                          <p className="text-[10px] text-[#8E8EA2]">Remaining Balance</p>
                          <p className="text-sm font-bold text-amber-300">{inr.format(activeLead.remainingBalanceInr)}</p>
                        </div>
                      </div>

                      {activeLead.website ? (
                        <form onSubmit={handleRecordOfflinePayment} className="space-y-3 rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4">
                          <h4 className="font-bold text-white">Record Genuine Offline Payment (Cash / UPI / Bank)</h4>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <select value={payPlanCode} onChange={(e) => setPayPlanCode(e.target.value)} aria-label="Package entitlement code" className="rounded border border-[#252534] bg-[#08080A] px-2.5 py-2 text-white">
                              <option value="starter-website">Starter Package</option>
                              <option value="business-website">Business / Gold</option>
                              <option value="ecommerce-website">E-Commerce</option>
                            </select>
                            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} aria-label="Payment method" className="rounded border border-[#252534] bg-[#08080A] px-2.5 py-2 text-white">
                              <option value="cash">Cash</option>
                              <option value="upi">UPI</option>
                              <option value="google_pay">Google Pay</option>
                              <option value="phonepe">PhonePe</option>
                              <option value="bank_transfer">Bank Transfer</option>
                            </select>
                            <select value={payKind} onChange={(e) => setPayKind(e.target.value as any)} aria-label="Payment kind" className="rounded border border-[#252534] bg-[#08080A] px-2.5 py-2 text-white">
                              <option value="partial">Partial Advance</option>
                              <option value="full">Full / Final Settlement</option>
                            </select>
                            <input type="number" min={1} required value={payAmountInr} onChange={(e) => setPayAmountInr(e.target.value)} placeholder="Amount Received ₹" className="rounded border border-[#252534] bg-[#08080A] px-2.5 py-2 text-white" />
                            <input type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} className="rounded border border-[#252534] bg-[#08080A] px-2.5 py-2 text-white" />
                            <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="UPI Ref / Receipt #" className="rounded border border-[#252534] bg-[#08080A] px-2.5 py-2 text-white" />
                          </div>
                          <input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Receipt note (optional)" className="w-full rounded border border-[#252534] bg-[#08080A] px-2.5 py-2 text-white" />
                          <button type="submit" disabled={busy} className="rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-[#08080A]">
                            Record Offline Payment
                          </button>
                        </form>
                      ) : (
                        <p className="text-amber-300">Create a website & sales deal first before recording payments.</p>
                      )}

                      <div className="space-y-2">
                        <h4 className="font-bold text-white">Recorded Payments ({activeLead.offlinePayments.length})</h4>
                        {activeLead.offlinePayments.map((op) => (
                          <div key={op.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E1E2B] bg-[#09090F] p-3">
                            <div>
                              <p className="font-semibold text-white uppercase">
                                {op.method} · {inr.format(op.amountInr)} ({op.paymentKind})
                              </p>
                              <p className="text-[11px] text-[#8E8EA2]">
                                {op.paymentDate} · Ref: {op.referenceNumber || `OFF-${op.id}`} · Status: {op.status}
                              </p>
                            </div>
                            {op.status === 'recorded' && (
                              <div className="flex gap-1.5">
                                <button type="button" onClick={() => void handleVerifyOfflinePayment(op.id, 'verify')} className="rounded bg-emerald-500 px-2.5 py-1 font-bold text-[#08080A]">
                                  Verify
                                </button>
                                <button type="button" onClick={() => void handleVerifyOfflinePayment(op.id, 'reject')} className="rounded border border-rose-500/40 px-2.5 py-1 text-rose-300">
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {activeLead.invoices.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="font-bold text-white">Verified Invoices & Receipts ({activeLead.invoices.length})</h4>
                          {activeLead.invoices.map((inv) => (
                            <div key={inv.id} className="flex items-center justify-between rounded-lg border border-[#1E1E2B] bg-[#09090F] p-3">
                              <div>
                                <span className="font-mono font-bold text-[#ECC86A]">{inv.invoiceNumber}</span>
                                <span className="ml-2 text-[#8E8EA2]">{inv.paymentMethod} · {inr.format(inv.totalInr)}</span>
                              </div>
                              <button type="button" onClick={() => setSelectedReceipt(inv)} className="inline-flex items-center gap-1 rounded border border-[#D4AF37]/40 px-2.5 py-1 text-[#ECC86A]">
                                <Printer className="h-3 w-3" /> Receipt
                              </button>
                            </div>
                          ))}
                          {selectedReceipt && (
                            <div className="rounded-xl border border-[#D4AF37]/40 bg-[#09090F] p-4 space-y-1">
                              <div className="flex justify-between">
                                <span className="font-mono font-bold text-[#ECC86A]">Receipt #{selectedReceipt.invoiceNumber}</span>
                                <button type="button" onClick={() => window.print()} className="rounded bg-[#D4AF37] px-2.5 py-1 font-bold text-[#08080A]">Print</button>
                              </div>
                              <p className="text-white">Customer: {activeLead.fullName} ({activeLead.email})</p>
                              <p className="text-[#A7A7BA]">Amount: {inr.format(selectedReceipt.totalInr)} · Ref: {selectedReceipt.externalReceiptRef}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 5: Preview, Customer Approval & Live Delivery */}
                  {detailTab === 'delivery' && (
                    <div className="space-y-4 text-xs">
                      {!activeLead.website ? (
                        <p className="text-[#8E8EA2]">Create the customer website first in "49 Templates & Deal".</p>
                      ) : (
                        <>
                          <div className="rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-bold text-white">Delivery Status: {activeLead.deliveryStatus.replace('_', ' ').toUpperCase()}</p>
                                <p className="text-[#8E8EA2]">
                                  Preview/Live Path: <code className="text-[#ECC86A]">/site/{activeLead.website.publicSlug}</code> · Balance Due: {inr.format(activeLead.remainingBalanceInr)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenStorefront(activeLead.website!.publicSlug)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 px-3 py-1.5 text-[#ECC86A]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" /> Open Storefront
                              </button>
                            </div>
                          </div>

                          <form onSubmit={handleRecordApproval} className="space-y-3 rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4">
                            <h4 className="font-bold text-white">Record Customer Preview Approval</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <select value={approvalStatus} onChange={(e) => setApprovalStatus(e.target.value as any)} aria-label="Approval status" className="rounded border border-[#252534] bg-[#08080A] px-3 py-2 text-white">
                                <option value="pending_preview">Pending Preview Review</option>
                                <option value="changes_requested">Customer Requested Changes</option>
                                <option value="approved">Approved for Live Delivery</option>
                              </select>
                              <input value={approvalCustomerName} onChange={(e) => setApprovalCustomerName(e.target.value)} placeholder="Approved by customer name" className="rounded border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                            </div>
                            <textarea rows={2} value={approvalNote} onChange={(e) => setApprovalNote(e.target.value)} placeholder="Approval details or requested revisions..." className="w-full rounded border border-[#252534] bg-[#08080A] px-3 py-2 text-white" />
                            <button type="submit" disabled={busy} className="rounded-lg bg-[#D4AF37] px-4 py-2 font-bold text-[#08080A]">
                              Save Customer Approval Status
                            </button>
                          </form>

                          <div className="rounded-xl border border-[#1E1E2B] bg-[#09090F] p-4 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="font-bold text-white flex items-center gap-1.5">
                                <Rocket className="h-4 w-4 text-[#D4AF37]" /> Publish & Deliver Website Live
                              </p>
                              <p className="text-[#8E8EA2]">
                                Requires recorded customer approval + active entitlement or full verified payment.
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={busy || activeLead.website.published}
                              onClick={() => void handleDeliverPublish()}
                              className="rounded-lg bg-emerald-500 px-4 py-2 font-bold text-[#08080A] disabled:opacity-50"
                            >
                              {activeLead.website.published ? 'Already Live & Delivered' : 'Publish & Deliver Now'}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
