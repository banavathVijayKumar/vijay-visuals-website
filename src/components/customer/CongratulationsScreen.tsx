import React, { useMemo } from 'react';
import { CheckCircle2, ArrowRight, Mail, Smartphone, CreditCard, ShieldCheck, FileText, Clock } from 'lucide-react';
import { formatInr } from '../../lib/customerPricing';

interface CongratulationsScreenProps {
  lang?: string;
  packageName: string;
  packagePrice: string;
  packageCode: string;
  email: string;
  phone: string;
  templateCount?: number;
  onGoToDashboard: () => void;
  onCreateWebsite: () => void;
}

const GST_PERCENT = 18;

function parsePrice(price: string): number {
  return parseInt(price.replace(/[^0-9]/g, ''), 10) || 0;
}

export function CongratulationsScreen({
  lang = 'en',
  packageName,
  packagePrice,
  packageCode,
  email,
  phone,
  templateCount,
  onGoToDashboard,
  onCreateWebsite,
}: CongratulationsScreenProps) {
  const t = (en: string, te: string) => (lang === 'te' ? te : en);

  const amount = useMemo(() => parsePrice(packagePrice), [packagePrice]);
  const gstAmount = useMemo(() => Math.round((amount * GST_PERCENT) / 100), [amount]);
  const baseAmount = useMemo(() => amount - gstAmount, [amount, gstAmount]);
  const invoiceNumber = useMemo(
    () => `INV-VV-${packageCode.toUpperCase()}-${Date.now().toString(36).slice(-6)}`,
    [packageCode]
  );
  const invoiceDate = useMemo(() => {
    const d = new Date();
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }, []);

  return (
    <div className="min-h-screen bg-[#08080A] text-[#E8E8ED] flex flex-col p-6">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center h-20 w-20 rounded-full bg-emerald-900/20 border border-emerald-500/30 mb-6">
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
          </div>
          <h1 className="text-3xl font-luxury font-bold text-white mb-3">
            {t('Congratulations!', 'అభినందనలు!')}
          </h1>
          <p className="text-[#A3A3B5] text-lg">
            {t(
              'Your Vijay Visuals account is now active. Your website package has been successfully purchased and activated.',
              'మీ Vijay Visuals ఖాతా ఇప్పుడు యాక్టివ్ చేయబడింది. మీ వెబ్‌సైట్ ప్యాకేజీ విజయవంతంగా కొనుగోలు చేయబడి, యాక్టివేట్ చేయబడింది.'
            )}
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 mb-10">
          <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6">
            <div className="flex items-center gap-3 mb-4">
              <CreditCard className="w-5 h-5 text-[#D4AF37]" />
              <h3 className="font-semibold text-white">{t('Package', 'ప్యాకేజీ')}</h3>
            </div>
            <p className="text-lg font-bold text-white mb-1">{packageName}</p>
            <p className="text-sm text-[#A3A3B5]">{packageCode}</p>
            <p className="mt-2 text-xl font-bold text-[#D4AF37]">{packagePrice}</p>
            <p className="text-xs text-[#8E8EA2] mt-1">One-time payment · GST included</p>
          </div>

          <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6">
            <div className="flex items-center gap-3 mb-4">
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
              <h3 className="font-semibold text-white">{t('Account Verified', 'ఖాతా ధృవీకరించబడింది')}</h3>
            </div>
            <p className="text-sm text-[#C5C5D6] mb-2">{email}</p>
            <p className="text-sm text-[#C5C5D6]">{phone}</p>
            <p className="text-xs text-[#8E8EA2] mt-3">Email + Mobile OTP verified</p>
          </div>
        </div>

        {/* Invoice */}
        <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 mb-10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <FileText className="w-5 h-5 text-[#D4AF37]" />
              <h3 className="font-semibold text-white">{t('Invoice / Tax Receipt', 'ఇన్వాయిస్ / పన్ను ਰசీదు')}</h3>
            </div>
            <span className="text-xs text-[#8E8EA2] uppercase tracking-wide">{t('Razorpay Test Mode', 'రజర్పేయ్ టెస్ట్ మోడ్')}</span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-[#8E8EA2] mb-1">{t('Invoice No', 'ఇన్వాయిస్ నంబర్')}</p>
              <p className="font-mono text-[#C5C5D6]">{invoiceNumber}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-[#8E8EA2] mb-1">{t('Date', ' తేదీ')}</p>
              <p className="font-mono text-[#C5C5D6]">{invoiceDate}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-[#8E8EA2] mb-1">{t('Package', 'ప్యాకేజీ')}</p>
              <p className="font-mono text-[#C5C5D6]">{packageCode}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-[#8E8EA2] mb-1">{t('Customer', 'oretical')}</p>
              <p className="font-mono text-[#C5C5D6]">{email}</p>
            </div>
          </div>
          <div className="mt-6 rounded-xl border border-[#242433] bg-[#101018] p-4">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-[#A3A3B5]">{t('Base Amount', 'అధార ధర')}</span>
              <span className="text-[#C5C5D6] font-mono">{formatInr(baseAmount)}</span>
            </div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-[#A3A3B5]">GST {GST_PERCENT}%</span>
              <span className="text-[#C5C5D6] font-mono">{formatInr(gstAmount)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-[#242433]">
              <span>{t('Total', 'మొత్తం')}</span>
              <span className="text-[#D4AF37] font-mono">{formatInr(amount)}</span>
            </div>
          </div>
        </div>

        {templateCount && templateCount > 0 && (
          <div className="rounded-2xl border border-[#242433] bg-[#0D0D14] p-6 mb-10">
            <div className="flex items-center gap-3 mb-4">
              <Smartphone className="w-5 h-5 text-[#D4AF37]" />
              <h3 className="font-semibold text-white">{t('Templates Included', 'చేర్చబడిన టెంప్లేట్లు')}</h3>
            </div>
            <p className="text-xl font-bold text-white mb-2">{templateCount}</p>
            <p className="text-sm text-[#A3A3B5]">
              {t('Choose from your tier of templates to start building your website.', 'మీ ఖాతాకు తగిన టెంప్లేట్ల నుంచి మీ వెబ్‌సైట్ ని టెంప్లేట్ నిర్మించడం ప్రారంభించండి.')}
            </p>
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={onCreateWebsite}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#DFBA5A] to-[#B38D2C] px-4 py-3.5 text-[#0A0A0E] font-bold text-sm uppercase tracking-wide hover:brightness-110 transition-all shadow-lg shadow-[#DFBA5A]/30"
          >
            <ArrowRight className="w-4 h-4" />
            {t('Create Your Website', 'మీ వెబ్‌సైట్ను సృష్టించండి')}
          </button>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#2B2B3C] bg-[#101018] px-4 py-3 text-[12px] font-semibold text-[#C5C5D6] hover:text-white transition-all"
          >
            <Mail className="w-4 h-4" />
            {t('Go to Dashboard', 'డాష్‌బోర్డ్‌కు செல்லండి')}
          </button>
        </div>
      </div>
    </div>
  );
}
