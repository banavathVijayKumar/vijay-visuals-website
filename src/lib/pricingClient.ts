// ============================================================================
// VIJAY VISUALS — CLIENT PRICING API CLIENT
// Calls server-side pricing endpoints. Never calculates prices client-side.
// ============================================================================

import { apiFetch } from './api';

export interface PricingCalculateRequest {
  packageCode?: string;
  templateId?: string;
  domainOwned?: boolean;
  domainExtension?: string;
  domainYears?: number;
  hostingIncluded?: boolean;
  hostingPlanCode?: string;
  hostingMonths?: number;
  addOnCodes?: string[];
  couponCode?: string;
  currency?: 'INR' | 'USD' | 'GBP' | 'EUR' | 'AED';
  websiteId?: string;
}

export interface PricingCalculateResponse {
  ok: boolean;
  breakdown: {
    basePackageInr: number;
    templateAddOnInr: number;
    domainRegistrationInr: number;
    domainRenewalInr: number;
    hostingInr: number;
    addOnsInr: number;
    discountInr: number;
    taxableSubtotalInr: number;
    gstPercent: number;
    gstAmountInr: number;
    finalPayableInr: number;
    currency: string;
    components: Array<{
      label: string;
      code: string;
      amountInr: number;
      included: boolean;
      optional: boolean;
    }>;
    notes: string[];
    exclusions: string[];
  };
  warnings: string[];
  gst: {
    registrationStatus: string;
    taxRatePercent: number;
    charged: boolean;
    note: string;
  };
  noAutoChargeNotice: string;
  calculatedAt: string;
}

export interface PackageOption {
  code: string;
  name: string;
  priceInr: number;
  setupFeeInr: number;
  gstPercent: number;
  gstAmountInr: number;
  totalInr: number;
  currency: string;
  limits: {
    maxWebsites: number;
    maxCustomDomains: number;
    maxProducts: number;
    maxStaff: number;
    storageQuotaMb: number;
    monthlyAiCredits: number;
  };
  features: string[];
  active: boolean;
}

export interface PackagesResponse {
  packages: PackageOption[];
  gst: {
    registrationStatus: string;
    taxRatePercent: number;
  };
  notice: string;
}

export interface TemplateOption {
  id: string;
  name: string;
  category: string;
  description: string;
  previewImageUrl: string;
  sections: string[];
  included: boolean;
  active: boolean;
  priceInr: number;
}

export interface TemplatesResponse {
  templates: TemplateOption[];
  notice: string;
}

export interface HostingPlan {
  planCode: string;
  name: string;
  hostingType: string;
  billingCycle: string;
  storageGb: number;
  bandwidthGb: number;
  emailAccountsLimit: number;
  databasesLimit: number;
  sslIncluded: boolean;
  backupFrequency: string;
  priceInitialInr: number;
  priceRenewalInr: number;
  active: boolean;
  exclusions: string[];
}

export interface HostingResponse {
  plans: HostingPlan[];
  notice: string;
}

export interface AddOn {
  code: string;
  name: string;
  category: string;
  priceInr: number;
  active: boolean;
  description: string;
}

export interface AddOnsResponse {
  addOns: AddOn[];
  notice: string;
}

export async function calculatePrice(request: PricingCalculateRequest): Promise<PricingCalculateResponse> {
  return apiFetch<PricingCalculateResponse>('/api/platform/pricing/calculate', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export async function getPackages(): Promise<PackagesResponse> {
  return apiFetch<PackagesResponse>('/api/platform/pricing/packages');
}

export async function getTemplates(): Promise<TemplatesResponse> {
  return apiFetch<TemplatesResponse>('/api/platform/pricing/templates');
}

export async function getHostingPlans(): Promise<HostingResponse> {
  return apiFetch<HostingResponse>('/api/platform/pricing/hosting');
}

export async function getAddOns(): Promise<AddOnsResponse> {
  return apiFetch<AddOnsResponse>('/api/platform/pricing/addons');
}