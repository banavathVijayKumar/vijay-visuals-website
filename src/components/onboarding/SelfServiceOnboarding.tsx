// ============================================================================
// src/components/onboarding/SelfServiceOnboarding.tsx
// Customer self-service onboarding wizard:
// OTP verification → Package selection → Template selection → Business details
// → Auto-generate tenant website → Preview → Publish
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, Clock, ExternalLink, Globe, Loader2, Layers, Monitor, RotateCcw, Save, Smartphone, Sparkles, X, Zap } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { TEMPLATES_DATA, type BusinessTemplate } from '../../lib/templatesData';
import type { Lang } from '../../data/content';
import { PackageSelector } from './PackageSelector';
import { TemplateSelector } from './TemplateSelector';
import { WebsitePreview } from './WebsitePreview';
import { TenantRecord } from '../../types/platform';

type OnboardingStep = 'otp' | 'package' | 'template' | 'details' | 'preview' | 'success';

interface OnboardingFormData {
  email: string;
  otp: string;
  password: string;
  packageCode: string | null;
  templateId: string | null;
  businessName: string;
  publicSlug: string;
  category: string;
  description: string;
  phone: string;
  whatsappNumber: string;
  emailField: string;
  gstNumber: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
}

const INITIAL_FORM: OnboardingFormData = {
  email: '',
  otp: '',
  password: '',
  packageCode: null,
  templateId: null,
  businessName: '',
  publicSlug: '',
  category: '',
  description: '',
  phone: '',
  whatsappNumber: '',
  emailField: '',
  gstNumber: '',
  addressLine: '',
  city: '',
  state: '',
  pincode: '',
};

const STEP_LABELS: Record<OnboardingStep, string> = {
  otp: 'Verify Email',
  package: 'Select Package',
  template: 'Choose Template',
  details: 'Business Details',
  preview: 'Preview & Publish',
  success: 'Website Ready',
};

const STEP_ICONS: Record<OnboardingStep, React.ElementType> = {
  otp: Globe,
  package: Layers,
  template: Sparkles,
  details: Monitor,
  preview: Smartphone,
  success: CheckCircle2,
};

interface SelfServiceOnboardingProps {
  onComplete?: (website: { websiteId: string; publicSlug: string; businessName: string }) => void;
  lang?: Lang;
}

export function SelfServiceOnboarding({
  onComplete,
  lang = 'en',
}: SelfServiceOnboardingProps) {
  const [step, setStep] = useState<OnboardingStep>('otp');
  const [form, setForm] = useState<OnboardingFormData>(INITIAL_FORM);
  const [selectedTemplate, setSelectedTemplate] = useState<BusinessTemplate | null>(null);
  const [createdWebsite, setCreatedWebsite] = useState<{ websiteId: string; publicSlug: string; businessName: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState<number | null>(null);
  const [savedProgress, setSavedProgress] = useState<boolean>(false);

  const steps: OnboardingStep[] = ['otp', 'package', 'template', 'details', 'preview', 'success'];
  const currentStepIndex = steps.indexOf(step);

  const updateField = useCallback((key: keyof OnboardingFormData, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const canProceed = useCallback((): boolean => {
    switch (step) {
      case 'otp':
        return !!form.email && !!form.otp && !!form.password;
      case 'package':
        return !!form.packageCode;
      case 'template':
        return !!form.templateId;
      case 'details':
        return form.businessName.length >= 2 && !!form.publicSlug && !!form.phone;
      case 'preview':
        return true;
      default:
        return false;
    }
  }, [step, form]);

  const nextStep = useCallback(() => {
    const next = steps[currentStepIndex + 1];
    if (next) {
      setError(null);
      setStep(next);
      saveProgressLocally();
    }
  }, [currentStepIndex, steps]);

  const prevStep = useCallback(() => {
    const prev = steps[currentStepIndex - 1];
    if (prev) {
      setError(null);
      setStep(prev);
    }
  }, [currentStepIndex, steps]);

  const saveProgressLocally = useCallback(() => {
    try {
      window.localStorage.setItem('vv_onboarding_progress', JSON.stringify({ step, form, selectedTemplateId: form.templateId }));
      setSavedProgress(true);
      setTimeout(() => setSavedProgress(false), 2000);
    } catch {}
  }, [step, form]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('vv_onboarding_progress');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.step && steps.includes(parsed.step as OnboardingStep)) {
          setStep(parsed.step as OnboardingStep);
        }
        if (parsed.form) {
          setForm((prev) => ({ ...prev, ...parsed.form }));
        }
      }
    } catch {}
  }, []);

  const handleOtpSend = async () => {
    if (!form.email) {
      setError('Please enter your email address.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; cooldownSeconds: number }>('/api/auth/otp/send', {
        method: 'POST',
        body: { email: form.email, fullName: form.businessName || form.email.split('@')[0], phone: form.phone },
      });
      if (res.ok) {
        setOtpSent(true);
        setOtpCooldown(res.cooldownSeconds || 60);
        setError(null);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpVerify = async () => {
    if (!form.email || !form.otp || !form.password) {
      setError('Email, verification code, and password are all required.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; verified: boolean; email: string; profile: { id: string; email: string; fullName: string; phone: string; role: string } }>(
        '/api/auth/otp/verify',
        {
          method: 'POST',
          body: { email: form.email, otp: form.otp, password: form.password },
        }
      );
      if (res.ok && res.verified) {
        setError(null);
        nextStep();
      } else {
        setError('Verification failed. Please check your code and try again.');
      }
    } catch (err: any) {
      setError(err.message || 'Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateWebsite = async () => {
    if (!canProceed()) {
      setError('Please complete all required fields.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; websiteId: string; publicSlug: string; businessName: string; templateId: string; templateName: string; packageCode: string; packageName: string; status: string; message: string; createdAt: string }>(
        '/api/platform/websites/create',
        {
          method: 'POST',
          body: {
            templateId: form.templateId!,
            packageCode: form.packageCode!,
            businessName: form.businessName,
            publicSlug: form.publicSlug,
            category: form.category,
            description: form.description,
            phone: form.phone,
            whatsappNumber: form.whatsappNumber,
            email: form.emailField || form.email,
            gstNumber: form.gstNumber,
            addressLine: form.addressLine,
            city: form.city,
            state: form.state,
            pincode: form.pincode,
          },
        }
      );
      if (res.ok) {
        setCreatedWebsite({
          websiteId: res.websiteId,
          publicSlug: res.publicSlug,
          businessName: res.businessName,
        });
        setStep('success');
        try {
          window.localStorage.removeItem('vv_onboarding_progress');
        } catch {}
        onComplete?.({
          websiteId: res.websiteId,
          publicSlug: res.publicSlug,
          businessName: res.businessName,
        });
      } else {
        setError(res.message || 'Website creation failed. Please try again.');
      }
    } catch (err: any) {
      setError(err.message || 'Website creation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const template = selectedTemplate || TEMPLATES_DATA.find((t) => t.id === form.templateId) || null;

  const progressPercent = Math.round(((currentStepIndex + 1) / steps.length) * 100);

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
      <header className="mb-8">
        <h1 className="text-2xl font-bold text-[#E8E8ED] mb-2">Build Your Website</h1>
        <p className="text-[#8E8EA2]">
          Register, choose your package and template, and launch your business online — no developer needed.
        </p>
      </header>

      {/* Progress tracker */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-[#A7A7BA] uppercase tracking-wider">
            {STEP_LABELS[step]}
          </span>
          <span className="text-xs text-[#8E8EA2]">{currentStepIndex + 1} of {steps.length}</span>
        </div>
        <div className="w-full bg-[#1A1A24] rounded-full h-2 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#D4AF37] to-[#ECC86A] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="flex justify-between mt-2 text-[10px] text-[#6B6B80]">
          {steps.map((s, i) => (
            <span key={s} className={`flex items-center gap-1.5 ${i <= currentStepIndex ? 'text-[#E8E8ED]' : 'text-[#4B4B60]'}`}>
              {i <= currentStepIndex ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3 opacity-50" />}
              {STEP_LABELS[s]}
            </span>
          ))}
        </div>
      </div>

      {savedProgress && (
        <div className="mb-4 rounded bg-[#14141D]/50 border border-[#252534] px-4 py-3 text-[11px] text-[#D4AF37]">
          <Save className="w-3 h-3 mr-2 mt-0.5" /> Saved progress — resume anytime
        </div>
      )}

      {/* Step content */}
      <div className="space-y-6">
        {step === 'otp' && (
          <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6 md:p-8 shadow-xl">
            <div className="flex items-center gap-3 mb-6">
              <div className={`w-8 h-8 rounded bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]`}>
                <Globe className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-semibold text-[#E8E8ED]">Verify Your Email</h2>
            </div>
            <p className="text-[#A7A7BA] mb-6">
              Enter your email to receive a 6-digit verification code. Your account will be created after verification.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Email Address</label>
                <input
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="you@business.com"
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>

              {!otpSent ? (
                <button
                  onClick={handleOtpSend}
                  disabled={loading || !form.email}
                  className="w-full px-4 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold uppercase tracking-wider text-sm hover:bg-[#ECC86A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}Send Verification Code
                </button>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#A7A7BA] mb-1">6-Digit Verification Code</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={form.otp}
                      onChange={(e) => updateField('otp', e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors text-center letter-spacing-widest"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Create Password</label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(e) => updateField('password', e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                    />
                  </div>
                  <div className="flex items-center justify-between mt-4">
                    <button
                      onClick={prevStep}
                      className="text-xs text-[#8E8EA2] hover:text-[#E8E8ED] underline"
                    >
                      Back
                    </button>
                    <button
                      onClick={handleOtpVerify}
                      disabled={loading || !form.otp || !form.password}
                      className="px-4 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}Verify & Continue
                    </button>
                  </div>
                  {otpCooldown && otpCooldown > 0 && (
                    <p className="text-[10px] text-[#6B6B80] mt-3">
                      Resend code in {otpCooldown}s
                    </p>
                  )}
                </>
              )}
              {error && (
                <div className="rounded bg-[#2E1A1A] border border-[#4A1A1A] px-4 py-3 text-xs text-[#F8AFAF]">
                  {error}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 'package' && (
          <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6 md:p-8 shadow-xl">
            <div className="flex items-center gap-3 mb-6">
              <div className={`w-8 h-8 rounded bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]`}>
                <Layers className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-semibold text-[#E8E8ED]">Select Your Package</h2>
            </div>
            <p className="text-[#A7A7BA] mb-6">
              Choose a monthly plan. All websites include a custom domain, SSL, and mobile-responsive design.
            </p>

            <PackageSelector
              selectedPackageCode={form.packageCode}
              onSelect={(code) => {
                updateField('packageCode', code);
                setError(null);
              }}
              lang={lang}
            />

            <div className="mt-6 flex items-center justify-between">
              <button
                onClick={prevStep}
                className="text-xs text-[#8E8EA2] hover:text-[#E8E8ED] underline"
              >
                <ArrowLeft className="w-3 h-3 mr-1" /> Back
              </button>
              <button
                onClick={() => {
                  if (!form.packageCode) {
                    setError('Please select a package.');
                    return;
                  }
                  nextStep();
                }}
                disabled={loading || !form.packageCode}
                className="px-4 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}Continue
              </button>
            </div>
            {error && (
              <div className="rounded bg-[#2E1A1A] border border-[#4A1A1A] px-4 py-3 text-xs text-[#F8AFAF] mt-4">
                {error}
              </div>
            )}
          </div>
        )}

        {step === 'template' && (
          <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6 md:p-8 shadow-xl">
            <div className="flex items-center gap-3 mb-6">
              <div className={`w-8 h-8 rounded bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]`}>
                <Sparkles className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-semibold text-[#E8E8ED]">Choose Your Template</h2>
            </div>
            <p className="text-[#A7A7BA] mb-6">
              Pick a design layout for your business. All templates are fully editable after your website is created.
            </p>

            <TemplateSelector
              selectedTemplateId={form.templateId || null}
              onSelect={(id) => {
                const t = TEMPLATES_DATA.find((tmpl) => tmpl.id === id);
                setSelectedTemplate(t || null);
                updateField('templateId', id);
                updateField('category', t?.category || '');
                setError(null);
              }}
              lang={lang}
            />

            <div className="mt-6 flex items-center justify-between">
              <button
                onClick={prevStep}
                className="text-xs text-[#8E8EA2] hover:text-[#E8E8ED] underline"
              >
                <ArrowLeft className="w-3 h-3 mr-1" /> Back
              </button>
              <button
                onClick={() => {
                  if (!form.templateId) {
                    setError('Please select a template.');
                    return;
                  }
                  nextStep();
                }}
                disabled={loading || !form.templateId}
                className="px-4 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}Continue
              </button>
            </div>
            {error && (
              <div className="rounded bg-[#2E1A1A] border border-[#4A1A1A] px-4 py-3 text-xs text-[#F8AFAF] mt-4">
                {error}
              </div>
            )}
          </div>
        )}

        {step === 'details' && (
          <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6 md:p-8 shadow-xl">
            <div className="flex items-center gap-3 mb-6">
              <div className={`w-8 h-8 rounded bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]`}>
                <Monitor className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-semibold text-[#E8E8ED]">Business Details</h2>
            </div>
            <p className="text-[#A7A7BA] mb-6">
              Enter your business information. This will appear on your website and in search results.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Business Name</label>
                <input
                  value={form.businessName}
                  onChange={(e) => {
                    updateField('businessName', e.target.value);
                    if (!form.publicSlug) {
                      const slug = e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
                      updateField('publicSlug', slug);
                    }
                  }}
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Website Slug</label>
                <input
                  value={form.publicSlug}
                  onChange={(e) => updateField('publicSlug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="my-business"
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
                <span className="block text-[10px] text-[#6B6B80] mt-1">your-site.pages.dev/{form.publicSlug}</span>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Category</label>
                <input
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  placeholder="e.g. Grocery Store, Boutique, Restaurant"
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Phone</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">WhatsApp</label>
                <input
                  type="tel"
                  value={form.whatsappNumber}
                  onChange={(e) => updateField('whatsappNumber', e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Business Email</label>
                <input
                  type="email"
                  value={form.emailField}
                  onChange={(e) => updateField('emailField', e.target.value)}
                  placeholder="hello@business.com"
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  rows={3}
                  placeholder="Tell customers about your business..."
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">GST Number</label>
                <input
                  value={form.gstNumber}
                  onChange={(e) => updateField('gstNumber', e.target.value.toUpperCase())}
                  placeholder="22AAAAA0000A1Z5"
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Address Line</label>
                <input
                  value={form.addressLine}
                  onChange={(e) => updateField('addressLine', e.target.value)}
                  placeholder="123 Main Street"
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">City</label>
                <input
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">State</label>
                <input
                  value={form.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7A7BA] mb-1">Pincode</label>
                <input
                  value={form.pincode}
                  onChange={(e) => updateField('pincode', e.target.value)}
                  className="w-full px-4 py-3 rounded border border-[#252534] bg-[#08080A] text-[#E8E8ED] focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between">
              <button
                onClick={prevStep}
                className="text-xs text-[#8E8EA2] hover:text-[#E8E8ED] underline"
              >
                <ArrowLeft className="w-3 h-3 mr-1" /> Back
              </button>
              <button
                onClick={() => {
                  if (!form.businessName || form.businessName.length < 2) {
                    setError('Business name must be at least 2 characters.');
                    return;
                  }
                  if (!form.publicSlug) {
                    setError('Website slug is required.');
                    return;
                  }
                  nextStep();
                }}
                disabled={loading}
                className="px-4 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}Continue
              </button>
            </div>
            {error && (
              <div className="rounded bg-[#2E1A1A] border border-[#4A1A1A] px-4 py-3 text-xs text-[#F8AFAF] mt-4">
                {error}
              </div>
            )}
          </div>
        )}

        {step === 'preview' && (
          <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-6 md:p-8 shadow-xl">
            <div className="flex items-center gap-3 mb-6">
              <div className={`w-8 h-8 rounded bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]`}>
                <Zap className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-semibold text-[#E8E8ED]">Preview & Publish</h2>
            </div>
            <p className="text-[#A7A7BA] mb-6">
              Review your website before it goes live. You can edit content anytime after publishing.
            </p>

            <div className="grid lg:grid-cols-2 gap-8">
              <div>
                <WebsitePreview
                  template={template}
                  businessName={form.businessName}
                  category={form.category}
                  lang={lang}
                />
              </div>
              <div className="space-y-6">
                <div className="rounded-lg border border-[#252534] bg-[#08080A] p-5">
                  <h3 className="text-sm font-semibold text-[#E8E8ED] mb-3">Your Website</h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#8E8EA2]">Business</span>
                      <span className="text-[#E8E8ED] font-medium">{form.businessName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E8EA2]">Template</span>
                      <span className="text-[#E8E8ED] font-medium">{template?.name || form.templateId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E8EA2]">Package</span>
                      <span className="text-[#E8E8ED] font-medium">{form.packageCode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E8EA2]">Slug</span>
                      <span className="text-[#E8E8ED] font-medium truncate max-w-xs">{form.publicSlug}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E8EA2]">Status</span>
                      <span className="text-[#10B981] text-xs font-medium">Unpublished (draft)</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4">
                  <button
                    onClick={prevStep}
                    className="w-full py-3 rounded border border-[#252534] bg-transparent text-[#8E8EA2] font-semibold hover:text-[#E8E8ED] hover:border-[#3A3A4E] transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3 mr-1" /> Edit Details
                  </button>
                  <button
                    onClick={handleCreateWebsite}
                    disabled={loading}
                    className="w-full mt-2 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
                    Create My Website
                  </button>
                  <p className="text-[11px] text-[#6B6B80] mt-3">
                    Your site is created as a draft. Publish it from your dashboard when ready.
                  </p>
                </div>
              </div>
            </div>
            {error && (
              <div className="rounded bg-[#2E1A1A] border border-[#4A1A1A] px-4 py-3 text-xs text-[#F8AFAF] mt-4">
                {error}
              </div>
            )}
          </div>
        )}

        {step === 'success' && (
          <div className="bg-[#0E0E15] rounded-xl border border-[#252534] p-8 md:p-12 shadow-xl text-center">
            <div className="w-16 h-16 rounded-full bg-[#10B981]/20 flex items-center justify-center mx-auto mb-6 text-[#10B981]">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-[#E8E8ED] mb-3">Your Website Is Ready</h2>
            <p className="text-[#A7A7BA] mb-8">
              {createdWebsite?.businessName} is now live at your chosen slug. You can manage it from your dashboard.
            </p>
            <div className="space-y-3">
              <div className="flex justify-center">
                <span className="px-4 py-2 rounded bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] text-sm font-medium">
                  {createdWebsite?.publicSlug}
                </span>
              </div>
              <button
                onClick={() => {
                  setStep('otp');
                  setForm(INITIAL_FORM);
                  setSelectedTemplate(null);
                  setCreatedWebsite(null);
                }}
                className="text-xs text-[#8E8EA2] hover:text-[#E8E8ED] underline mt-6"
              >
                Create another website
              </button>
            </div>
            <div className="mt-8 flex justify-center gap-3">
              <button
                onClick={() => onComplete?.(createdWebsite!)}
                className="px-6 py-3 rounded bg-[#D4AF37] text-[#08080A] font-semibold hover:bg-[#ECC86A] transition-colors"
              >
                Go to Dashboard <ExternalLink className="w-4 h-4 ml-2" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
