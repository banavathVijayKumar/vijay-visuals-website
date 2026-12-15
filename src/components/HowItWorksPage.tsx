import React from 'react';
import { ArrowRight, CheckCircle2, CreditCard, Globe, Lock, Play, Rocket, ShieldCheck, Sparkles, User, Zap } from 'lucide-react';
import { Lang, getI18n } from '../data/content';

interface HowItWorksPageProps {
  lang: Lang;
  onNavigate: (view: string) => void;
}

const STEPS = [
  {
    step: 1,
    title: 'Browse Templates & Packages',
    te: 'టెంప్లేట్లు మరియు ప్యాకేజీలను బ్రౌజ్ చేయండి',
    desc: 'Explore 49 industry-approved templates — 13 Free + 36 Premium — across 16 business categories and choose from transparent packages starting at ₹50.',
    teDesc: '16 వ్యాపార విభాగాల్లో 49 టెంప్లేట్లను (13 ఉచిత + 36 ప్రీమియం) అన్వేషించండి మరియు ₹50 నుండి ప్రారంభమయ్యే పారదర్శక ప్యాకేజీలలో ஒன்றನ್ನು ఎంచుకోండి.',
    icon: <Globe className="w-6 h-6 text-[#D4AF37]" />,
  },
  {
    step: 2,
    title: 'Preview Your Website',
    te: 'మీ వెబ్‌సైట్‌ను ప్రివ్యూ చేయండి',
    desc: 'Open any template to see its design, features, exact price, and what is included before you buy.',
    teDesc: 'కొనడానికి ముందు దాని డిజైన్, లక్షణాలు, ఖచ్చితమైన దర మరియు ఏమి చేర్చబడిందో చూడటానికి ఏ టెంప్లేట్‌నైనా తెరవండి.',
    icon: <Sparkles className="w-6 h-6 text-[#D4AF37]" />,
  },
  {
    step: 3,
    title: 'Register & Verify',
    te: 'రిజిస్టర్ అవ్వండి మరియు ధృవీకరించండి',
    desc: 'Sign up with your name, email, and contact mobile number. Verify your email with a 6-digit OTP before checkout.',
    teDesc: 'మీ పేరు, ఇమెయిల్ మరియు మొబైల్ నంబర్‌తో సైన్ అప్ అవ్వండి. చెకౌట్‌కు ముందు 6-అంకెల ఇమెయిల్ OTP ధృవీకరణను పూర్తి చేయండి.',
    icon: <ShieldCheck className="w-6 h-6 text-[#D4AF37]" />,
  },
  {
    step: 4,
    title: 'Pay Securely',
    te: ' సురక్షితంగా చెల్లించండి',
    desc: 'Pay through Razorpay Test Mode. Every payment is verified server-side — browser messages alone never activate your purchase.',
    teDesc: 'రజర్పేయ్ టెస్ట్ మోడ్ ద్వారా చెల్లించండి. ప్రతి పేమెంట్ సర్వర్ తో 웹్‌సైట్ వెరిఫై చేయబడుతుంది — బ్రౌజర్ సందేశాలు మాత్రమే మీ కొనుగోలును ಆಕ್ರಮించవు.',
    icon: <CreditCard className="w-6 h-6 text-[#D4AF37]" />,
  },
  {
    step: 5,
    title: 'Edit, Preview & Publish',
    te: 'సవరించండి, ప్రివ్యూ చేయండి మరియు ప్రచురించండి',
    desc: 'Your purchase activates your entitlement. Edit your website features, preview changes, and publish only when you are ready.',
    teDesc: 'మీ కొనుగోలు మీ అర్హతను ಆಕ್ರಮిస్తుంది. మీ వెబ్‌సైట్ లక్షణాలను సవరించండి, మార్పులను ప్రివ్యూ చేయండి మరియు మీరు సిద్ధంగా ఉన్నప్పుడు మాత్రమే ప్రచురించండి.',
    icon: <Rocket className="w-6 h-6 text-[#D4AF37]" />,
  },
];

export function HowItWorksPage({ lang, onNavigate }: HowItWorksPageProps) {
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
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-white">How It Works</h1>
          <div className="w-10" />
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto px-6 sm:px-8 py-12">
        <p className="text-sm text-[#8E8EA2] mb-12 text-center max-w-2xl mx-auto">
          From choosing a template to publishing your website — every step is transparent, secure, and under your control.
        </p>

        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step) => (
            <div key={step.step} className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6 sm:p-8 hover:border-[#D4AF37]/50 transition-colors">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-full border border-[#D4AF37]/40 bg-[#0A0A0F] flex items-center justify-center text-[#D4AF37] font-bold text-sm">
                  {step.step}
                </div>
                {step.icon}
              </div>
              <h3 className="text-base font-bold text-white mb-3">{step.title}</h3>
              <p className="text-sm text-[#B8B8C8] leading-relaxed">{step.desc}</p>
              <div className="mt-6 pt-6 border-t border-[#1A1A26]">
                <span className="text-[10px] uppercase tracking-wider text-[#8E8EA2] font-semibold">{step.te}</span>
                <p className="text-xs text-[#6B6B84] mt-1 leading-relaxed">{step.teDesc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-16 rounded-xl border border-[#242433] bg-[#0A0A0F] p-8 sm:p-12">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div>
              <h3 className="text-base font-bold text-white mb-2">Ready to start?</h3>
              <p className="text-sm text-[#B8B8C8]">Browse our templates, pick a package, and build your business online today.</p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => onNavigate('templates')}
                className="px-6 py-3 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-sm hover:bg-[#ECC86A] transition-colors"
              >
                Browse Templates
              </button>
              <button
                type="button"
                onClick={() => onNavigate('packages')}
                className="px-6 py-3 rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-[#E8E8ED] font-semibold text-sm hover:border-[#D4AF37]/60 transition-colors"
              >
                View Packages
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
