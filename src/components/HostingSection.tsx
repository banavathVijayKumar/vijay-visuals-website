import React from 'react';
import {
  ArrowRight,
  Check,
  Cloud,
  CreditCard,
  Database,
  Globe,
  Headphones,
  Lock,
  Server,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { CONTACT_INFO, Lang } from '../data/content';
import { AppView } from '../types/platform';

type HostingLang = 'en' | 'te' | 'hi';

interface HostingCopy {
  badge: string;
  title: string;
  subtitle: string;
  trialCta: string;
  compareCta: string;
  trialNote: string;
  ownerNote: string;
  plansTitle: string;
  plansSubtitle: string;
  choose: string;
  startTrial: string;
  requestQuote: string;
  monthly: string;
  yearly: string;
  onRequest: string;
  priceNote: string;
  websites: string;
  storage: string;
  bandwidth: string;
  cpuMemory: string;
  databases: string;
  domains: string;
  ssl: string;
  backups: string;
  ecommerce: string;
  support: string;
  billing: string;
  unlimitedNote: string;
  domainTitle: string;
  domainCopy: string;
  dns: string;
  sslProvisioned: string;
  registrar: string;
  securityTitle: string;
  securityItems: Array<{ title: string; text: string }>;
  testimonialsTitle: string;
  testimonialsCopy: string;
  faqTitle: string;
  faq: Array<{ q: string; a: string }>;
  termsTitle: string;
  terms: Array<{ label: string; value: string }>;
  supportTitle: string;
  supportCopy: string;
  contactCta: string;
  finalTitle: string;
  finalCopy: string;
  finalCta: string;
  previewNote: string;
}

const COPY: Record<HostingLang, HostingCopy> = {
  en: {
    badge: '7-day free trial · all eligible hosting plans',
    title: 'Launch Your Website. Grow Your Business.',
    subtitle:
      'Choose a hosting plan, start your 7-day free trial, create and publish your website, and manage domains, SSL, backups and billing from one hosting panel.',
    trialCta: 'Start 7-Day Free Trial',
    compareCta: 'Compare Plans',
    trialNote:
      'One trial per verified customer, enforced server-side. Pricing, quotas and renewal terms are Owner-configurable; no price is published until approved. After the trial, paid-only features follow your renewal authorization or the published suspension policy.',
    ownerNote:
      'Owner-configurable draft: prices, quotas, backup retention and support levels are not published until approved.',
    plansTitle: 'Hosting Plans',
    plansSubtitle:
      'Monthly and yearly recurring plans. Final prices, website counts and resource limits are shown before checkout.',
    choose: 'Choose Plan',
    startTrial: 'Start 7-Day Trial',
    requestQuote: 'Request a Quote',
    monthly: 'Monthly',
    yearly: 'Yearly',
    onRequest: 'On request',
    priceNote: 'Owner-approved pricing will be shown before checkout.',
    websites: 'Websites',
    storage: 'Storage',
    bandwidth: 'Bandwidth / traffic',
    cpuMemory: 'CPU / memory',
    databases: 'Databases',
    domains: 'Domains / subdomains',
    ssl: 'SSL',
    backups: 'Backups / retention',
    ecommerce: 'E-commerce',
    support: 'Support',
    billing: 'Billing',
    unlimitedNote:
      'Unlimited website count within documented fair-use resource limits. CPU, memory, storage, bandwidth and databases are finite and subject to fair-use and abuse controls.',
    domainTitle: 'Domains & SSL',
    domainCopy:
      'Connect a subdomain or verify a custom domain. SSL is provisioned only after successful domain verification. Domain purchase and renewal use an approved registrar integration; availability and price are never guessed.',
    dns: 'DNS records & verification status',
    sslProvisioned: 'SSL only after verification',
    registrar: 'Approved registrar integration',
    securityTitle: 'Security, Backups & Performance',
    securityItems: [
      { title: 'TLS / HTTPS at the edge', text: 'Encrypted delivery for published builder websites.' },
      { title: 'CDN and abuse protection', text: 'Edge caching and platform abuse controls, subject to fair-use limits.' },
      { title: 'Plan-configured backups', text: 'Backup frequency and retention are configured per plan.' },
      { title: 'Usage metering and quotas', text: 'Storage, traffic and resource usage are measured and enforced.' },
      { title: 'Data export and restore', text: 'Export is available subject to the retention policy; restore depends on plan and backups.' },
      { title: 'Transparent status', text: 'SSL, backup and health status are shown in the hosting panel.' },
    ],
    testimonialsTitle: 'Customer Stories',
    testimonialsCopy:
      'Verified customer testimonials will be published here once collected with written consent. No sample, invented or unverified reviews are shown.',
    faqTitle: 'Frequently Asked Questions',
    faq: [
      {
        q: 'Is the 7-day trial really free?',
        a: 'Yes, for eligible hosting plans. It is one trial per verified customer, enforced server-side. The exact start date, expiry date and countdown appear in your hosting panel.',
      },
      {
        q: 'What happens when the trial ends?',
        a: 'Paid-only hosting features follow your valid renewal authorization. If you do not renew, the published suspension policy applies. You will not be charged silently.',
      },
      {
        q: 'What does unlimited websites mean?',
        a: 'It means unlimited website count within documented fair-use limits. CPU, memory, storage, bandwidth and databases remain finite and are subject to fair-use and abuse controls.',
      },
      {
        q: 'Can I use my own domain?',
        a: 'Yes. Add a subdomain or connect a custom domain and complete DNS verification. SSL is provisioned only after verification. Domain purchase and renewal require an approved registrar integration.',
      },
      {
        q: 'Are backups included?',
        a: 'Backup frequency and retention are configured per plan. Check the plan and your hosting panel for the exact schedule and retention window.',
      },
      {
        q: 'Can I export my website and data?',
        a: 'Export is available subject to the retention policy. Restore depends on the plan and available backups.',
      },
      {
        q: 'How do cancellation and refunds work?',
        a: 'Cancellation controls are available in your panel. Refunds follow the Owner-published refund policy and applicable provider terms. No automatic charges occur without authorization.',
      },
      {
        q: 'Which payment methods are supported?',
        a: 'Payments go through the configured, verified platform gateway. Recurring mandates and first-debit disclosures appear before consent where supported. If recurring mandates are unavailable, manual renewal is offered.',
      },
    ],
    termsTitle: 'Trial, Renewal & Billing Terms',
    terms: [
      { label: 'Trial', value: '7 days from activation for eligible plans. One trial per verified customer, server-enforced.' },
      { label: 'Renewal', value: 'Monthly or yearly as selected. First debit date, amount and frequency are disclosed before authorization where supported.' },
      { label: 'Cancellation', value: 'Self-serve cancellation in the hosting panel. No silent charges; refund terms follow the published policy.' },
      { label: 'After trial', value: 'Paid-only features follow your renewal authorization; otherwise the published suspension policy applies.' },
      { label: 'Data export', value: 'Available subject to the retention policy; restore depends on plan and backups.' },
      { label: 'Support', value: `Contact support or WhatsApp ${CONTACT_INFO.whatsappDisplay}.` },
    ],
    supportTitle: 'Need Help?',
    supportCopy: 'Contact our support team or reach us on WhatsApp for plan, domain, SSL and billing questions.',
    contactCta: 'Contact Support',
    finalTitle: 'Ready to Launch?',
    finalCopy: 'Start your 7-day free trial on an eligible hosting plan. One trial per verified customer, enforced server-side.',
    finalCta: 'Start Free Trial',
    previewNote:
      'Preview status: builder sites use Cloudflare Pages edge hosting and D1. Object storage, automated backups, SSL automation and usage metering are staged; this page does not claim capacity that is not provisioned.',
  },
  te: {
    badge: '7 రోజుల ఫ్రీ ట్రయల్ · అన్ని అర్థమైన హోస్టింగ్ ప్లాన్లు',
    title: 'మీ వెబ్‌సైట్‌ను లాంచ్ చేయండి. మీ వ్యాపారాన్ని అభివృద్ధి చెందించండి.',
    subtitle:
      'హోస్టింగ్ ప్లాన్‌ను ఎంచుకోని, 7 రోజుల ఫ్రీ ట్రయల్‌ను ప్రారంభించి, మీ వెబ్‌సైట్‌ను సృష్టించి ప్రచారం చేసుకోవచ్చు. డొమైన్లు, SSL, బ్యాకప్లు మరియు బిలింగ్‌ను ఒక హోస్టింగ్ పనికిష్టపులో నిర్వహించు.',
    trialCta: '7 రోజుల ఫ్రీ ట్రయల్‌ను ప్రారంభించు',
    compareCta: 'ప్లాన్లను పోల్చు',
    trialNote:
      'ఖర్చు చేయడానికి ముందు వెరిఫై చేసిన ప్రతి కస్టమర్కు ఒక ట్రయల్, సర్వర్ వద్ద క్రమబద్ధంగా చెల్లుతుంది. ధరలు, కొరతలు మరియు రీన్వెన్ల భావనలు ఓవనర్ ద్వారా కాన్ఫిగర్ చేయబడతాయి; ఆమోదించబడకపోతే ధర ప్రచారం చేయబడదు. ట్రయల్ అనంతరం, కస్టమర్-మాత్రమే ఫీచర్లు మీ రీన్వెన్ల అనుమతి లేదా ప్రచారిత సస్పెన్స్ పాలసీ ప్రకారం పనిచేస్తాయి.',
    ownerNote:
      'ఓవనర్-కాన్ఫిగరబుల్ డ్రాఫ్ట్: ధరలు, కొరతలు, బ్యాకప్ రెటెన్షన్ మరియు సపోర్ట్ స్థాయిలు ఆమోదించబడకపోతే ప్రచారం చేయబడవు.',
    plansTitle: 'హోస్టింగ్ ప్లాన్లు',
    plansSubtitle:
      'మాసిక మరియు సంవత్సర పునరావృత ప్లాన్లు. చెల్లుతున్న ముందు చివరి ధరలు, వెబ్‌సైట్ సంఖ్యలు మరియు వస్తువు కొరతలు చూపిస్తాము.',
    choose: 'ప్లాన్‌ను ఎంచుకో',
    startTrial: '7 రోజుల ట్రయల్‌ను ప్రారంభించు',
    requestQuote: 'కోట్ అడుగు',
    monthly: 'మాసిక',
    yearly: 'సంవత్సర',
    onRequest: 'అడగడం ద్వారా',
    priceNote: 'ఓవనర్ ఆమోదిత ధరలు చెల్లుతున్న ముందు కనిపిస్తాయి.',
    websites: 'వెబ్‌సైట్లు',
    storage: 'నిల్వ',
    bandwidth: 'బ్యాండ్‌విడ్త్ / ట్రాఫిక్',
    cpuMemory: 'CPU / మెమరీ',
    databases: 'డేటాబేసులు',
    domains: 'డొమైన్లు / సబ్‌డొమైన్లు',
    ssl: 'SSL',
    backups: 'బ్యాకప్లు / రెటెన్షన్',
    ecommerce: 'ఈ-కామర్స్',
    support: 'సపోర్ట్',
    billing: 'బిలింగ్',
    unlimitedNote:
      'డాక్యుమెంటెడ్ ఫ్యార్-యూస్ వస్తువు పరిమితిల లోపు అనంత వెబ్‌సైట్ సంఖ్య. CPU, మెమరీ, నిల్వ, బ్యాండ్‌విడ్త్ మరియు డేటాబేసులు పరిమితమై ఉంటాయి.',
    domainTitle: 'డొమైన్లు & SSL',
    domainCopy:
      'సబ్‌డొమైన్‌ను కనెక్ట్ చేయండి లేదా కస్టమ్ డొమైన్‌ను వెరిఫై చేయండి. విజయవంతమైన డొమైన్ వెరిఫికేషన్ తర్వాత మాత్రమే SSL అందిస్తారు. డొమైన్ కొనుగోలు మరియు రీన్వెన్లు అనుమతిత రిజిస్ట్రార్ ఇన్టెగ్రేషన్ ద్వారా జరుగుతాయి; అవేరైబిలిటీ మరియు ధరను ఊహిస్తుండలేదు.',
    dns: 'DNS నమూనాలు & వెరిఫికేషన్ స్థితి',
    sslProvisioned: 'వెరిఫికేషన్ తర్వాత మాత్రమే SSL',
    registrar: 'అనుమతిత రిజిస్ట్రార్ ఇన్టెగ్రేషన్',
    securityTitle: 'సెక్యూరిటీ, బ్యాకప్లు & పరిస్థితి',
    securityItems: [
      { title: 'వ్యాఖ్యాన తల్లిదండ్రుల్లో TLS / HTTPS', text: 'ప్రచారం చేసిన బిల్డర్ వెబ్‌సైట్‌లకు ఎన్క్రిప్టెడ్ డెలివరీ.' },
      { title: 'CDN మరియు ఆబ్యూస్ రక్షణ', text: 'ఎజ్ క్యాచింగ్ మరియు ప్లాట్‌ఫారమ్ ఆబ్యూస్ నియంత్రణలు, ఫ్యార్-యూస్ పరిమితిల క్రింద.' },
      { title: 'ప్లాన్-కాన్ఫిగర్డ బ్యాకప్లు', text: 'బ్యాకప్ ఫ్రీక్వెన్సీ మరియు రెటెన్షన్ ప్లాన్ వారీగా కాన్ఫిగర్ చేయబడతాయి.' },
      { title: 'వస్తువు మీటరింగ్ మరియు కొరతలు', text: 'నిల్వ, ట్రాఫిక్ మరియు వస్తువు వర్తనం కొలవబడి క్రమబద్ధంగా చేయబడతాయి.' },
      { title: 'డేటా ఎक్స్పోర్ట్ మరియు రిస్టోర్', text: 'రిటెన్షన్ పాలసీకి అనుగుణంగా ఎక్స్పోర్ట్ అందుబాటులో ఉంటుంది; రిస్టోర్ ప్లాన్ మరియు బ్యాకప్లపై ఆధారపడి ఉంటుంది.' },
      { title: 'పారదర్శక స్థితి', text: 'SSL, బ్యాకప్ మరియు హెల్థ స్థితి హోస్టింగ్ పనికిష్టపులో చూపిస్తారు.' },
    ],
    testimonialsTitle: 'కస్టమర్ కథనాలు',
    testimonialsCopy:
      'వెరిఫై చేసిన కస్టమర్ టెస్టిమోనియల్స్ లిఖిత సమ్మతితో సేకరించిన తర్వాత ఇక్కడ ప్రచారం చేయబడతాయి. నమూనా, కల్పనా లేదా అనివేరిత్ రివ్యూలు చూపిస్తాము.',
    faqTitle: 'సత్యార్థ ప్రశ్నలు',
    faq: [
      {
        q: '7 రోజుల ట్రయల్ నిజంగా ఉచితంగా ఉందా?',
        a: 'అవును, అర్థమైన హోస్టింగ్ ప్లాన్లకు. ఇది వెరిఫై చేసిన ప్రతి కస్టమర్‌కు ఒక ట్రయల్, సర్వర్ వద్ద క్రమబద్ధంగా చెల్లుతుంది. ప్రారంభ తేదీ, అంతటా తేదీ మరియు కౌంటడౌన్ మీ హోస్టింగ్ పనికిష్టపులో కనిపిస్తాయి.',
      },
      {
        q: 'ట్రయల్ అనంతరం ఏమి జరుగుతుంది?',
        a: 'కస్టమర్-మాత్రమే హోస్టింగ్ ఫీచర్లు మీ వాడుక రీన్వెన్ల అనుమతి ప్రకారం పనిచేస్తాయి. మీరు రీన్వ్ చేయకపోతే, ప్రచారిత సస్పెన్స్ పాలసీ వర్తితం అవుతుంది. మీరు అనుమతి ఇవ్వకపోతే అదనపు ఖర్చు జరగదు.',
      },
      {
        q: 'అనంత వెబ్‌సైట్లు అంటే ఏమిటి?',
        a: 'డాక్యుమెంటెడ్ ఫ్యార్-యూస్ పరిమితుల లోపు అనంత వెబ్‌సైట్ సంఖ్య. CPU, మెమరీ, నిల్వ, బ్యాండ్‌విడ్త్ మరియు డేటాబేసులు పరిమితమై ఉంటాయి.',
      },
      {
        q: 'నేను తానే డొమైన్‌ను వాడగలనా?',
        a: 'అవును. సబ్‌డొమైన్‌ను జోడించండి లేదా కస్టమ్ డొమైన్‌ను కనెక్ట్ చేసి DNS వెరిఫికేషన్‌ను పూర్తి చేయండి. SSL వెరిఫికేషన్ తర్వాత మాత్రమే అందిస్తారు. డొమైన్ కొనుగోలు మరియు రీన్వెన్లకు అనుమతిత రిజిస్ట్రార్ ఇన్టెగ్రేషన్ కావాలి.',
      },
      {
        q: 'బ్యాకప్లు చెల్లుతాయా?',
        a: 'బ్యాకప్ ఫ్రీక్వెన్సీ మరియు రెటెన్షన్ ప్లాన్ వారీగా కాన్ఫిగర్ చేయబడతాయి. ఖర్చు చేసిన షెడ్యూల్ మరియు రెటెన్షన్ విండోను ప్లాన్ మరియు మీ హోస్టింగ్ పనికిష్టపులో చూడండి.',
      },
      {
        q: 'నేను నా వెబ్‌సైట్ మరియు డేటాను ఎక్స్పోర్ట్ చేయగలనా?',
        a: 'రిటెన్షన్ పాలసీకి అనుగుణంగా ఎక్స్పోర్ట్ అందుబాటులో ఉంటుంది. రిస్టోర్ ప్లాన్ మరియు అందుబాటులో ఉన్న బ్యాకప్లపై ఆధారపడి ఉంటుంది.',
      },
      {
        q: 'క్యాన్సిలేషన్ మరియు రిఫండ్లు ఎలా పనిచేస్తాయి?',
        a: 'క్యాన్సిలేషన్ నియంత్రణలు మీ పనికిష్టపులో లభిస్తాయి. రిఫండ్లు ఓవనర్-ప్రచారిత రిఫండ్ పాలసీ మరియు వర్తమాన ప్రత్యేక పరిస్థితులకు అనుగుణంగా ఉంటాయి. అనుమతి లేకుండా స్వయంచాలక ఖర్చులు జరగవు.',
      },
      {
        q: 'ఏ చెల్లుబడింపు పద్ధతులు సపోర్ట్ అయ్యాయి?',
        a: 'చెల్లుబడింపు కాన్ఫిగర్ చేసిన, వెరిఫై చేసిన ప్లాట్‌ఫారమ్ గేట్వే ద్వారా జరుగుతుంది. రీకరింగ్ మాండేట్లు మరియు ఫస్ట్-డెబిట్ వివరణలు మద్దతు అయితే సమ్మతి ముందు కనిపిస్తాయి. రీకరింగ్ మాండేట్లు అందుబాటులో లేకపోతే మానువల్ రీన్వెన్లు అందిస్తారు.',
      },
    ],
    termsTitle: 'ట్రయల్, రీన్వెన్ & బిలింగ్ భావనలు',
    terms: [
      { label: 'ట్రయల్', value: 'అర్థమైన ప్లాన్లకు ప్రారంభానికి 7 రోజులు. వెరిఫై చేసిన ప్రతి కస్టమర్‌కు ఒక ట్రయల్, సర్వర్ ద్వారా క్రమబద్ధంగా చెల్లుతుంది.' },
      { label: 'రీన్వెన్', value: 'ఎన్వల్ప్ చేసిన వాటికి మాసిక లేదా సంవత్సర. మద్దతు అయితే ఫస్ట్-డెబిట్ తేదీ, మొత్తం మరియు ఆవర్తనం సమ్మతి ముందు వివరిస్తారు.' },
      { label: 'క్యాన్సిలేషన్', value: 'హోస్టింగ్ పనికిష్టపులో స్వయంచాలక క్యాన్సిలేషన్. స్వయంచాలక ఖర్చులు లేవు; రిఫండ్ భావనలు ప్రచారిత పాలసీకి అనుగుణంగా ఉంటాయి.' },
      { label: 'ట్రయల్ తర్వాత', value: 'కస్టమర్-మాత్రమే ఫీచర్లు మీ రీన్వెన్ల అనుమతి ప్రకారం పనిచేస్తాయి; ఇతర సందర్భాలలో ప్రచారిత సస్పెన్స్ పాలసీ వర్తితం అవుతుంది.' },
      { label: 'డేటా ఎక్స్పోర్ట్', value: 'రిటెన్షన్ పాలసీకి అనుగుణంగా అందుబాటులో ఉంటుంది; రిస్టోర్ ప్లాన్ మరియు బ్యాకప్లపై ఆధారపడి ఉంటుంది.' },
      { label: 'సపోర్ట్', value: `సపోర్ట్‌ను సంప్రదించండి లేదా వాట్స్‌అప్‌లో ${CONTACT_INFO.whatsappDisplay} ద్వారా సంప్రదించండి.` },
    ],
    supportTitle: 'సహాయం కావాలా?',
    supportCopy:
      'ప్లాన్, డొమైన్, SSL మరియు బిలింగ్ ప్రశ్నలకు మా సపోర్ట్ తరఫున సంప్రదించండి లేదా వాట్స్‌అప్‌పులో సంప్రదించండి.',
    contactCta: 'సపోర్ట్‌ను సంప్రదించు',
    finalTitle: 'లాంచ్ చేయడానికి సిద్ధమయ్యారా?',
    finalCopy:
      'అర్థమైన హోస్టింగ్ ప్లాన్‌పై మీ 7 రోజుల ఫ్రీ ట్రయల్‌ను ప్రారంభించు. వెరిఫై చేసిన ప్రతి కస్టమర్‌కు ఒక ట్రయల్, సర్వర్ ద్వారా క్రమబద్ధంగా చెల్లుతుంది.',
    finalCta: 'ఫ్రీ ట్రయల్‌ను ప్రారంభించు',
    previewNote:
      'ప్రీవ్యూ స్థితి: బిల్డర్ సైట్లు Cloudflare Pages ఎజ్ హోస్టింగ్ మరియు D1ని ఉపయోగిస్తాయి. ఆబ్జెక్ట్ నిల్వ, ఆటోమేటెడ్ బ్యాకప్లు, SSL ఆటోమేషన్ మరియు వస్తువు మీటరింగ్ దశలవారీగా ఉన్నాయి; ఈ పేజీ ప్రవేశపెట్టబడని కొరతలను ప్రకటిస్తుంది.',
  },
  hi: {
    badge: '7 दिन मुफ़्त ट्रायल · सभी योग्य होस्टिंग प्लान',
    title: 'अपनी वेबसाइट लॉन्च करें। अपने व्यवसाय को बढ़ाएँ।',
    subtitle:
      'होस्टिंग प्लान चुनें, 7 दिन का मुफ़्त ट्रायल शुरू करें, अपनी वेबसाइट बनाएँ और पब्लिश करें, और डोमेन, SSL, बैकअप और बिलिंग को एक होस्टिंग पैनल से प्रबंधित करें।',
    trialCta: '7 दिन का मुफ़्त ट्रायल शुरू करें',
    compareCta: 'प्लानों की तुलना करें',
    trialNote:
      'प्रमाणित हर ग्राहक के लिए एक ट्रायल, सर्वर से लागू। कीमत, सीमाएँ और नवीनतम शर्तें मालिक द्वारा कॉन्फ़िगर की जाती हैं; स्वीकृति के बिना कोई कीमत प्रकाशित नहीं होती। ट्रायल के बाद, पेड़-विशेषताएँ आपकी नवीनतम अनुमति या प्रकाशित निलंबन नीति के अनुसार चलती हैं।',
    ownerNote:
      'मालिक-कॉन्फ़िगरेबल ड्राफ़्ट: कीमत, सीमाएँ, बैकअप रिटेंशन और सपोर्ट स्तर स्वीकृत होने तक प्रकाशित नहीं होते।',
    plansTitle: 'होस्टिंग प्लान',
    plansSubtitle:
      'मासिक और वार्षिक आवर्ती प्लान। चेकआउट से पहले अंतिम कीमत, वेबसाइट संख्या और संसाधन सीमाएँ दिखाई जाएँगी।',
    choose: 'प्लान चुनें',
    startTrial: '7 दिन का ट्रायल शुरू करें',
    requestQuote: 'कोट अनुरोध करें',
    monthly: 'मासिक',
    yearly: 'वार्षिक',
    onRequest: 'अनुरोध पर',
    priceNote: 'मालिक-स्वीकृत कीमत चेकआउट से पहले दिखाई जाएँगी।',
    websites: 'वेबसाइटें',
    storage: 'भंडारण',
    bandwidth: 'बैंडविड्थ / ट्रैफ़िक',
    cpuMemory: 'CPU / मेमोरी',
    databases: 'डेटाबेस',
    domains: 'डोमेन / सबडोमेन',
    ssl: 'SSL',
    backups: 'बैकअप / रिटेंशन',
    ecommerce: 'ई-कॉमर्स',
    support: 'सपोर्ट',
    billing: 'बिलिंग',
    unlimitedNote:
      'दस्तावेज़ीकृत फेयर-यूज़ संसाधन सीमाओं के भीतर असीमित वेबसाइट संख्या। CPU, मेमोरी, भंडारण, बैंडविड्थ और डेटाबेस सीमित हैं और फेयर-यूज़ और दुरुपयोग नियंत्रण के अधीन हैं।',
    domainTitle: 'डोमेन & SSL',
    domainCopy:
      'सबडोमेन जोड़ें या कस्टम डोमेन सत्यापित करें। SSL केवल सफल डोमेन सत्यापन के बाद प्रदान किया जाता है। डोमेन खरीद और नवीनतम अनुमतिकरण एक अनुमत रजिस्टरर एकीकरण का उपयोग करते हैं; उपलब्धता और कीमत का अनुमान नहीं लगाया जाता।',
    dns: 'DNS रिकॉर्ड & सत्यापन स्थिति',
    sslProvisioned: 'केवल सत्यापन के बाद SSL',
    registrar: 'अनुमत रजिस्टरर एकीकरण',
    securityTitle: 'सुरक्षा, बैकअप और प्रदर्शन',
    securityItems: [
      { title: 'एज पर TLS / HTTPS', text: 'प्रकाशित बिल्डर वेबसाइटों के लिए एन्क्रिप्टेड डिलीवरी।' },
      { title: 'CDN और दुरुपयोग सुरक्षा', text: 'एज कैशिंग और प्लेटफ़ॉर्म दुरुपयोग नियंत्रण, फेयर-यूज़ सीमाओं के अंतर्गत।' },
      { title: 'प्लान-कॉन्फ़िगर बैकअप', text: 'बैकअप आवृत्ति और रिटेंशन प्लान के अनुसार कॉन्फ़िगर किए जाते हैं।' },
      { title: 'उपयोग मेट्रिंग और कोटा', text: 'भंडारण, ट्रैफ़िक और संसाधन उपयोग मापा जाता है और लागू किया जाता है।' },
      { title: 'डेटा निर्यात और पुनर्स्थापन', text: 'रिटेंशन नीति के अधीन निर्यात उपलब्ध है; पुनर्स्थापन प्लान और बैकअपर निर्भर है।' },
      { title: 'पारदर्शित स्थिति', text: 'SSL, बैकअप और स्वास्थ्य स्थिति होस्टिंग पैनल में दिखाई जाती है।' },
    ],
    testimonialsTitle: 'ग्राहक कहानियाँ',
    testimonialsCopy:
      'सत्यापित ग्राहक टेस्टिमोनियल लिखित सहमति के साथ एकत्र करके यहाँ प्रकाशित किए जाएँगे। कोई नमूना, काल्पनिक या अनसत्य समीक्षा दिखाई नहीं जाती।',
    faqTitle: 'सामान्य प्रश्न',
    faq: [
      {
        q: 'क्या 7 दिन का ट्रायल सच में मुफ़्त है?',
        a: 'हाँ, योग्य होस्टिंग प्लानों के लिए। यह प्रमाणित हर ग्राहक के लिए एक ट्रायल, सर्वर से लागू। शुरू करने की सटीक तारीख, समाप्ति तारीख और काउंटडाउन आपके होस्टिंग पैनल में दिखती है।',
      },
      {
        q: 'ट्रायल समाप्त होने के बाद क्या होता है?',
        a: 'पेड़-विशेषताएँ आपकी वैध नवीनतम अनुमति के अनुसार चलती हैं। यदि आप नवीनतम नहीं करते, तो प्रकाशित निलंबन नीति लागू होती है। आपको बिना कठोर चार्ज के अतिरिक्त चार्ज नहीं होगा।',
      },
      {
        q: 'असीमित वेबसाइटों का क्या अर्थ है?',
        a: 'दस्तावेज़ीकृत फेयर-यूज़ सीमाओं के भीतर असीमित वेबसाइट संख्या। CPU, मेमोरी, भंडारण, बैंडविड्थ और डेटाबेस सीमित हैं और फेयर-यूज़ तथा दुरुपयोग नियंत्रण के अधीन हैं।',
      },
      {
        q: 'क्या मैं अपना डोमेन उपयोग कर सकता हूँ?',
        a: 'हाँ. सबडोमेन जोड़ें या कस्टम डोमेन कनेक्ट करें और DNS सत्यापन पूरा करें। SSL केवल सत्यापन के बाद प्रदान किया जाता है। डोमेन खरीद और नवीनतम के लिए अनुमत रजिस्टरर एकीकरण आवश्यक है।',
      },
      {
        q: 'क्या बैकअप शामिल हैं?',
        a: 'बैकअप आवृत्ति और रिटेंशन प्लान के अनुसार कॉन्फ़िगर किए जाते हैं। सटीक शेड्यूल और रिटेंशन विंडो प्लान और आपके होस्टिंग पैनल में देखें।',
      },
      {
        q: 'क्या मैं अपनी वेबसाइट और डेटा निर्यात कर सकता हूँ?',
        a: 'रिटेंशन नीति के अधीन निर्यात उपलब्ध है। पुनर्स्थापन प्लान और उपलब्ध बैकअप पर निर्भर है।',
      },
      {
        q: 'कैंसिलेशन और रिफंड कैसे काम करते हैं?',
        a: 'कैंसिलेशन नियंत्रण आपके पैनल में उपलब्ध हैं। रिफंड मालिक-प्रकाशित रिफंड नीति और प्राधिकृत प्रदाता शर्तों के अनुसार हैं। बिना अनुमति के कोई ऑटोमैटिक चार्ज नहीं होता।',
      },
      {
        q: 'कौन-सी भुगतान विधियाँ समर्थित हैं?',
        a: 'भुगतान कॉन्फ़िगर और सत्यापित प्लेटफ़ॉर्म गेटवे के माध्यम से होता है। आवर्ती मैंडेट और पहले डेबिट की घोषणाएँ जहाँ समर्थित हैं अनुमति से पहले दिखाई जाती हैं। यदि आवर्ती मैंडेट उपलब्ध नहीं हैं, तो मैनुअल नवीनतम प्रदान की जाती है।',
      },
    ],
    termsTitle: 'ट्रायल, नवीनतम और बिलिंग शर्तें',
    terms: [
      { label: 'ट्रायल', value: 'योग्य प्लानों के लिए सक्रियण से 7 दिन। प्रमाणित हर ग्राहक के लिए एक ट्रायल, सर्वर द्वारा लागू।' },
      { label: 'नवीनतम', value: 'चुने अनुसार मासिक या वार्षिक। जहाँ समर्थित है, पहले डेबिट तारीख, राशि और आवृत्ति अनुमति से पहले सूचना दी जाती है।' },
      { label: 'कैंसिलेशन', value: 'होस्टिंग पैनल में स्व-सेवा कैंसिलेशन। कोई चुपचाप चार्ज नहीं; रिफंड शर्तें प्रकाशित नीति के अनुसार हैं।' },
      { label: 'ट्रायल के बाद', value: 'पेड़-विशेषताएँ आपकी नवीनतम अनुमति के अनुसार चलती हैं; अन्यथा प्रकाशित निलंबन नीति लागू होती है।' },
      { label: 'डेटा निर्यात', value: 'रिटेंशन नीति के अधीन उपलब्ध; पुनर्स्थापन प्लान और बैकअप पर निर्भर है।' },
      { label: 'सपोर्ट', value: `सपोर्ट से संपर्क करें या WhatsApp ${CONTACT_INFO.whatsappDisplay} पर।` },
    ],
    supportTitle: 'मदद चाहिए?',
    supportCopy:
      'प्लान, डोमेन, SSL और बिलिंग संबंधी प्रश्नों के लिए हमारे सपोर्ट से संपर्क करें या WhatsApp पर संपर्क करें।',
    contactCta: 'सपोर्ट से संपर्क करें',
    finalTitle: 'लॉन्च के लिए तैयार हैं?',
    finalCopy:
      'योग्य होस्टिंग प्लान पर अपना 7 दिन का मुफ़्त ट्रायल शुरू करें। प्रमाणित हर ग्राहक के लिए एक ट्रायल, सर्वर द्वारा लागू।',
    finalCta: 'मुफ़्त ट्रायल शुरू करें',
    previewNote:
      'प्रीव्यू स्थिति: बिल्डर साइटें Cloudflare Pages एज होस्टिंग और D1 का उपयोग करती हैं। ऑब्जेक्ट स्टोरेज, स्वचालित बैकअप, SSL स्वचालन और उपयोग मेट्रिंग चरणबद्ध हैं; यह पृष्ठ ऐसी क्षमता का दावा नहीं करता जो प्रदाय नहीं की गई है।',
  },
};

const PACKAGES: Array<{
  code: string;
  name: Record<HostingLang, string>;
  description: Record<HostingLang, string>;
  featured?: boolean;
}> = [
  {
    code: 'starter',
    name: { en: 'Starter Hosting', te: 'స్టార్టర్ హోస్టింగ్', hi: 'स्टार्टर होस्टिंग' },
    description: {
      en: 'A lean plan for a small business website with a clear setup.',
      te: 'స్పష్టమైన సెటప్‌తో చిన్న వ్యాపార వెబ్‌సైట్‌కు లెక్ష్ ప్లాన్.',
      hi: 'स्पष्ट सेटअप के साथ छोटे व्यवसाय वेबसाइट के लिए लीन प्लान।',
    },
  },
  {
    code: 'business',
    name: { en: 'Business Hosting', te: 'బిజ్నస్ హోస్టింగ్', hi: 'बिज़नेस होस्टिंग' },
    description: {
      en: 'More room and support for a growing business website.',
      te: 'అభివృద్ధి చెందుతున్న వ్యాపార వెబ్‌సైట్‌కు ఎక్కువ జరిగింది మరియు సపోర్ట్.',
      hi: 'बढ़ते व्यवसाय वेबसाइट के लिए अधिक जगह और सपोर्ट।',
    },
  },
  {
    code: 'ecommerce',
    name: { en: 'E-Commerce Hosting', te: 'ఈ-కామర్స్ హోస్టింగ్', hi: 'ई-कॉमर्स होस्टिंग' },
    description: {
      en: 'A plan built for online catalogues, carts and checkout.',
      te: 'ఆన్‌లైన్ క్యాటలోగ్, కర్ట్ మరియు చెక్ఆవర్క్ కోసం తయారు చేసిన ప్లాన్.',
      hi: 'ऑनलाइन कैटलॉग, कार्ट और चेकआउट के लिए बना प्लान।',
    },
  },
  {
    code: 'unlimited',
    name: { en: 'Unlimited Websites Hosting', te: 'అనంత వెబ్‌సైట్ హోస్టింగ్', hi: 'असीमित वेबसाइट होस्टिंग' },
    description: {
      en: 'Multiple websites on one account within documented fair-use limits.',
      te: 'డాక్యుమెంటెడ్ ఫ్యార్-యూస్ పరిమితుల లోపు ఒక ఖాతాలో బహుళ వెబ్‌సైట్లు.',
      hi: 'दस्तावेज़ीकृत फेयर-यूज़ सीमाओं के भीतर एक खाते पर कई वेबसाइटें।',
    },
    featured: true,
  },
];

const FEATURES: Record<HostingLang, string[]> = {
  en: [
    'Custom domain and subdomain support',
    'SSL after domain verification',
    'Plan-configured backups and retention',
    'DNS records and verification status',
    'Resource quotas and usage monitoring',
    'Data export subject to retention',
  ],
  te: [
    'కస్టమ్ డొమైన్ మరియు సబ్‌డొమైన్ సపోర్ట్',
    'డొమైన్ వెరిఫికేషన్ తర్వాత SSL',
    'ప్లాన్-కాన్ఫిగర్డ బ్యాకప్లు మరియు రెటెన్షన్',
    'DNS నమూనాలు మరియు వెరిఫికేషన్ స్థితి',
    'వస్తువు కొరతలు మరియు వస్తువు మీటరింగ్',
    'రెటెన్షన్ కి అనుగుణంగా డేటా ఎక్స్పోర్ట్',
  ],
  hi: [
    'कस्टम डोमेन और सबडोमेन समर्थन',
    'डोमेन सत्यापन के बाद SSL',
    'प्लान-कॉन्फ़िगर बैकअप और रिटेंशन',
    'DNS रिकॉर्ड और सत्यापन स्थिति',
    'संसाधन कोटाएँ और उपयोग मॉनिटरिंग',
    'रिटेंशन के अधीन डेटा निर्यात',
  ],
};

const COMPARISON_ROWS: Array<{
  label: Record<HostingLang, string>;
  values: Record<string, string>;
}> = [
  {
    label: { en: 'Websites', te: 'వెబ్‌సైట్లు', hi: 'वेबसाइटें' },
    values: {
      starter: 'Owner-configured',
      business: 'Owner-configured',
      ecommerce: 'Owner-configured',
      unlimited: 'Unlimited (fair-use)',
    },
  },
  {
    label: { en: 'Storage', te: 'నిల్వ', hi: 'भंडारण' },
    values: {
      starter: 'Owner-configured',
      business: 'Owner-configured',
      ecommerce: 'Owner-configured',
      unlimited: 'Fair-use limits',
    },
  },
  {
    label: { en: 'Bandwidth / traffic', te: 'బ్యాండ్‌విడ్త్ / ట్రాఫిక్', hi: 'बैंडविड्थ / ट्रैफ़िक' },
    values: {
      starter: 'Owner-configured',
      business: 'Owner-configured',
      ecommerce: 'Owner-configured',
      unlimited: 'Fair-use limits',
    },
  },
  {
    label: { en: 'CPU / memory', te: 'CPU / మెమరీ', hi: 'CPU / मेमोरी' },
    values: {
      starter: 'Owner-configured (where supported)',
      business: 'Owner-configured (where supported)',
      ecommerce: 'Owner-configured (where supported)',
      unlimited: 'Fair-use limits',
    },
  },
  {
    label: { en: 'Databases', te: 'డేటాబేసులు', hi: 'डेटाबेस' },
    values: {
      starter: 'Owner-configured',
      business: 'Owner-configured',
      ecommerce: 'Owner-configured',
      unlimited: 'Owner-configured within fair-use',
    },
  },
  {
    label: { en: 'Domains / subdomains', te: 'డొమైన్లు / సబ్‌డొమైన్లు', hi: 'डोमेन / सबडोमेन' },
    values: {
      starter: 'Owner-configured',
      business: 'Owner-configured',
      ecommerce: 'Owner-configured',
      unlimited: 'Configurable within fair-use',
    },
  },
  {
    label: { en: 'SSL', te: 'SSL', hi: 'SSL' },
    values: {
      starter: 'Included after verification',
      business: 'Included after verification',
      ecommerce: 'Included after verification',
      unlimited: 'Included after verification',
    },
  },
  {
    label: { en: 'Backups / retention', te: 'బ్యాకప్లు / రెటెన్షన్', hi: 'बैकअप / रिटेंशन' },
    values: {
      starter: 'Plan-configured',
      business: 'Plan-configured',
      ecommerce: 'Plan-configured',
      unlimited: 'Plan-configured',
    },
  },
  {
    label: { en: 'E-commerce', te: 'ఈ-కామర్స్', hi: 'ई-कॉमर्स' },
    values: {
      starter: 'Not included',
      business: 'Not included',
      ecommerce: 'Available',
      unlimited: 'Available',
    },
  },
  {
    label: { en: 'Support', te: 'సపోర్ట్', hi: 'सपोर्ट' },
    values: {
      starter: 'Plan-configured',
      business: 'Plan-configured',
      ecommerce: 'Plan-configured',
      unlimited: 'Plan-configured',
    },
  },
  {
    label: { en: 'Billing', te: 'బిలింగ్', hi: 'बिलिंग' },
    values: {
      starter: 'Monthly / yearly',
      business: 'Monthly / yearly',
      ecommerce: 'Monthly / yearly',
      unlimited: 'Monthly / yearly',
    },
  },
];

interface HostingSectionProps {
  lang: Lang;
  onNavigate: (view: AppView) => void;
}

export function HostingSection({ lang, onNavigate }: HostingSectionProps) {
  const copy = COPY[lang as HostingLang] ?? COPY.en;
  const features = FEATURES[lang as HostingLang] ?? FEATURES.en;

  return (
    <section id="hosting" className="scroll-mt-20 bg-[#060609] py-16 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-gradient-to-br from-[#12100A] via-[#0B0B10] to-[#0A0A0F] p-6 sm:p-10 lg:p-14">
          <div className="max-w-4xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#D4AF37]/40 bg-[#0A0A0F]/80 text-[10px] font-semibold text-[#ECC86A] mb-5">
              <Sparkles className="w-3 h-3 shrink-0" /> {copy.badge}
            </span>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-serif font-bold text-white leading-tight mb-4">
              {copy.title}
            </h2>
            <p className="text-sm sm:text-base text-[#B8B8C8] leading-relaxed mb-6">{copy.subtitle}</p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-[#D4AF37] text-[#08080A] font-bold text-sm hover:bg-[#ECC86A] transition-colors shadow-[0_0_20px_rgba(212,175,55,0.35)]"
              >
                {copy.trialCta} <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#hosting-plans"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-[#E8E8ED] font-semibold text-sm hover:border-[#D4AF37]/60 transition-colors"
              >
                {copy.compareCta}
              </a>
            </div>
            <p className="mt-4 text-[11px] sm:text-xs text-[#8E8EA2] leading-relaxed">{copy.trialNote}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-[11px] text-[#8E8EA2]">{copy.previewNote}</p>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-xs text-[#E8E8ED] hover:border-[#D4AF37]/60 transition-colors"
          >
            <Headphones className="w-3.5 h-3.5 text-[#D4AF37]" /> {copy.contactCta}
          </button>
        </div>

        <div id="hosting-plans" className="scroll-mt-24 mt-10">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
            <div>
              <h3 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-2">{copy.plansTitle}</h3>
              <p className="text-sm text-[#8E8EA2] max-w-2xl">{copy.plansSubtitle}</p>
            </div>
            <p className="text-[11px] text-[#8E8EA2] max-w-xs">{copy.ownerNote}</p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PACKAGES.map((pkg) => (
              <article
                key={pkg.code}
                className={`flex flex-col rounded-xl border bg-[#0A0A0F] p-5 transition-colors ${
                  pkg.featured
                    ? 'border-[#D4AF37]/70 shadow-[0_0_24px_rgba(212,175,55,0.12)]'
                    : 'border-[#242433] hover:border-[#D4AF37]/40'
                }`}
              >
                {pkg.featured && (
                  <span className="mb-3 inline-flex w-fit items-center gap-1 px-2 py-0.5 rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[9px] font-semibold text-[#ECC86A]">
                    <Check className="w-3 h-3" /> Most flexible
                  </span>
                )}
                <h4 className="text-base font-bold text-white">{pkg.name[lang as HostingLang] ?? pkg.name.en}</h4>
                <p className="mt-1 text-xs text-[#8E8EA2] leading-relaxed">
                  {pkg.description[lang as HostingLang] ?? pkg.description.en}
                </p>

                <div className="mt-4 space-y-1.5 text-[11px] text-[#B8B8C8]">
                  <p><span className="text-[#8E8EA2]">{copy.websites}:</span> Owner-configured</p>
                  <p><span className="text-[#8E8EA2]">{copy.storage}:</span> Owner-configured</p>
                  <p><span className="text-[#8E8EA2]">{copy.bandwidth}:</span> Owner-configured</p>
                  <p><span className="text-[#8E8EA2]">{copy.databases}:</span> Owner-configured</p>
                  <p><span className="text-[#8E8EA2]">{copy.ssl}:</span> Included after verification</p>
                </div>

                <div className="mt-4 rounded-lg border border-[#242433] bg-[#08080C] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wide text-[#8E8EA2]">{copy.monthly}</span>
                    <span className="text-xs font-semibold text-[#E8E8ED]">{copy.onRequest}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wide text-[#8E8EA2]">{copy.yearly}</span>
                    <span className="text-xs font-semibold text-[#E8E8ED]">{copy.onRequest}</span>
                  </div>
                </div>

                <ul className="mt-4 space-y-1.5 text-[11px] text-[#B8B8C8]">
                  {features.slice(0, 4).map((feature) => (
                    <li key={feature} className="flex items-start gap-1.5">
                      <Check className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className={`mt-5 w-full py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    pkg.featured
                      ? 'bg-[#D4AF37] text-[#08080A] hover:bg-[#ECC86A]'
                      : 'border border-[#2A2A38] bg-[#0A0A0F] text-[#E8E8ED] hover:border-[#D4AF37]/60'
                  }`}
                >
                  {pkg.featured ? copy.startTrial : copy.choose}
                </button>
                <p className="mt-2 text-[10px] text-[#8E8EA2] text-center">{copy.priceNote}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-12 rounded-xl border border-[#242433] bg-[#08080C] overflow-hidden">
          <div className="border-b border-[#242433] px-5 py-4">
            <h4 className="text-sm font-bold text-white">
              {copy.websites} · {copy.storage} · {copy.bandwidth} · {copy.cpuMemory} · {copy.databases} · {copy.domains} · {copy.ssl} · {copy.backups} · {copy.ecommerce} · {copy.support} · {copy.billing}
            </h4>
            <p className="mt-1 text-[11px] text-[#8E8EA2]">{copy.unlimitedNote}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#242433] text-[#ECC86A]">
                  <th className="px-4 py-3 font-semibold">Feature</th>
                  {PACKAGES.map((pkg) => (
                    <th key={pkg.code} className="px-4 py-3 font-semibold">{pkg.name.en}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label.en} className="border-b border-[#1B1B26] last:border-0">
                    <td className="px-4 py-3 text-[#B8B8C8]">{row.label[lang as HostingLang] ?? row.label.en}</td>
                    {PACKAGES.map((pkg) => (
                      <td key={pkg.code} className="px-4 py-3 text-[#E8E8ED]">{row.values[pkg.code]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6">
            <div className="flex items-center gap-2 mb-3">
              <Globe className="w-4 h-4 text-[#D4AF37]" />
              <h4 className="text-sm font-bold text-white">{copy.domainTitle}</h4>
            </div>
            <p className="text-xs text-[#B8B8C8] leading-relaxed">{copy.domainCopy}</p>
            <ul className="mt-4 space-y-2 text-[11px] text-[#B8B8C8]">
              <li className="flex items-start gap-2"><Check className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />{copy.dns}</li>
              <li className="flex items-start gap-2"><Check className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />{copy.sslProvisioned}</li>
              <li className="flex items-start gap-2"><Check className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />{copy.registrar}</li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <h4 className="text-sm font-bold text-white">{copy.securityTitle}</h4>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 text-[11px] text-[#B8B8C8]">
              {copy.securityItems.map((item) => (
                <li key={item.title} className="flex items-start gap-2">
                  <Lock className="w-3 h-3 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span><span className="font-semibold text-[#E8E8ED]">{item.title}:</span> {item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 rounded-xl border border-[#242433] bg-[#0A0A0F] p-6">
          <div className="flex items-center gap-2 mb-2">
            <Cloud className="w-4 h-4 text-[#D4AF37]" />
            <h4 className="text-sm font-bold text-white">{copy.testimonialsTitle}</h4>
          </div>
          <p className="text-xs text-[#B8B8C8] leading-relaxed">{copy.testimonialsCopy}</p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6">
            <h4 className="text-sm font-bold text-white mb-4">{copy.faqTitle}</h4>
            <div className="space-y-2">
              {copy.faq.map((item) => (
                <details key={item.q} className="group rounded-lg border border-[#242433] bg-[#08080C] px-3 py-2">
                  <summary className="flex cursor-pointer items-center justify-between gap-3 text-xs font-semibold text-[#E8E8ED] list-none">
                    <span>{item.q}</span>
                    <span className="text-[#D4AF37] group-open:rotate-45 transition-transform">＋</span>
                  </summary>
                  <p className="mt-2 text-[11px] leading-relaxed text-[#B8B8C8]">{item.a}</p>
                </details>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#242433] bg-[#0A0A0F] p-6">
            <h4 className="text-sm font-bold text-white mb-4">{copy.termsTitle}</h4>
            <dl className="space-y-3">
              {copy.terms.map((term) => (
                <div key={term.label}>
                  <dt className="text-[11px] font-semibold text-[#ECC86A]">{term.label}</dt>
                  <dd className="mt-0.5 text-[11px] leading-relaxed text-[#B8B8C8]">{term.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#08080A] text-xs font-bold hover:bg-[#ECC86A] transition-colors"
              >
                {copy.finalCta} <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-[#2A2A38] bg-[#0A0A0F] text-xs text-[#E8E8ED] hover:border-[#D4AF37]/60 transition-colors"
              >
                <Headphones className="w-3.5 h-3.5 text-[#D4AF37]" /> {copy.contactCta}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-10 rounded-xl border border-[#D4AF37]/30 bg-[#12100A] p-6 text-center">
          <h4 className="text-xl sm:text-2xl font-serif font-bold text-white mb-2">{copy.finalTitle}</h4>
          <p className="text-xs sm:text-sm text-[#B8B8C8] mb-4">{copy.finalCopy}</p>
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#D4AF37] text-[#08080A] text-sm font-bold hover:bg-[#ECC86A] transition-colors"
          >
            {copy.finalCta} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

export default HostingSection;