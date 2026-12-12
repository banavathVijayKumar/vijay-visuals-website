export interface PackageSection {
  a: string;
  te: string;
}

export interface PackageDetail {
  code: string;
  nameEn: string;
  nameTe: string;
  priceEn: string;
  priceTe: string;
  shortDescEn: string;
  shortDescTe: string;
  idealForEn: string;
  idealForTe: string;
  sections: Record<string, PackageSection>;
  featuresEn: string[];
  featuresTe: string[];
  exclusionsEn: string[];
  exclusionsTe: string[];
  templatesEn: string[];
  templatesTe: string[];
  faqEn: Array<{ q: string; a: string }>;
  faqTe: Array<{ q: string; a: string }>;
  upgradeTo?: string;
  upgradeNoteEn?: string;
  upgradeNoteTe?: string;
}

const SEC = (a: string, te: string): PackageSection => ({ a, te });

export const PACKAGE_DETAILS: Record<string, PackageDetail> = {
  'starter-website': {
    code: 'starter-website',
    nameEn: 'Starter',
    nameTe: 'స్టార్టర్',
    priceEn: '₹2,999',
    priceTe: '₹2,999',
    shortDescEn: 'One eligible demo template, up to 7 agreed website pages, business branding and contact forms.',
    shortDescTe: 'ఒక అర్హమైన డెమో టెంప్లేట్, ఒక截至 7 Absolute వెబ్‌సైట్ పేజీలు, వ్యాపార బ్రాండింగ్ మరియు ఎంత్సాక్షి ఫారమ్‌లు.',
    idealForEn: 'Small businesses, freelancers, local shops and service providers needing a simple professional website.',
    idealForTe: 'ఒక సాధారణ ప్రొఫెషనల్ వెబ్‌సైట్ కావలసిన చిన్న వ్యాపారాలు, ఫ్రీలాన్సర్లు, స్థానిక దుకాణాలు మరియు సేవ అందించే వారు.',
    sections: {
      A: SEC('Overview', 'వివరాలు'),
      B: SEC('Key Features Included', 'ముఖ్య లక్షణాలు చేర్చబడింది'),
      C: SEC('Pricing & GST', 'దరాలు మరియు GST'),
      D: SEC('Available Templates', 'లభ్యమైన టెంప్లేట్లు'),
      E: SEC('Not Included', 'చేర్చబడలేదు'),
      F: SEC('Ideal For', 'ఉత్తమంగా దేనికి'),
      G: SEC('Comparison & Upgrade', 'సమ�్య మరియు అప్‌గ్రేడ్'),
      H: SEC('FAQ & Next Steps', 'సాధారణ ప్రశ్నలు మరియు తదుపరి దశలు'),
    },
    featuresEn: [
      'One selected eligible demo template',
      'Up to 7 agreed website pages',
      'Business name, logo, colours and business details setup',
      'Product/service enquiry catalogue',
      'Enquiry and contact forms',
      'Responsive mobile design',
      'Basic website editing and publishing',
    ],
    featuresTe: [
      'ఒక ఎంపిక చేయబడిన అర్హమైన డెమో టెంప్లేట్',
      'ఒక Absolute 7 Absolute వెబ్‌సైట్ పేజీలు',
      'వ్యాపార పేరు, లోగో, రంగులు మరియు వ్యాపార వివరణాలు సెటప్',
      'ఉత్పత్తి/సేవ ఎన్కవిరయీ కేటలాగ్',
      'ఏకట్మక మరియు ఆ stala ఫారమ్‌లు',
      'రెస్పాన్సಿವ్ మొబైల్ డిజైన్',
      'ప్రాథమిక వెబ్‌సైట్ సవారణ మరియు ప్రచురణ',
    ],
    exclusionsEn: [
      'Custom domain registration and renewal (paid separately to registrar)',
      'Hosting charges beyond included platform allowance',
      'Payment gateway merchant approval, MDR and settlement charges',
      'Premium plugins or third-party licences',
      'Custom integrations, API/webhook, ERP, POS, data migration',
      'Content creation, professional photography, paid marketing',
      'Unlimited revisions, unlimited support, lifetime hosting, guaranteed rankings',
      'Shopping cart, checkout and online payment processing',
      'Product variants and inventory management',
      'Order management dashboard',
    ],
    exclusionsTe: [
      'కస్టమ్ డొమైన్ రిజిస్ట్రేషన్ మరియు పునరుద్ధరణ (విడిగా రిజిస్ట్రార్‌కు చెల్లించాలి)',
      'ఇన్‌క్లూడెడ్ ప్లాట్‌ఫామ్ అలోవన్స్ మExceptions హోస్టింగ్ రుసుములు',
      'పేమెంట్ గేట్‌వే మెర్చెంట్ ఆమోదం, MDR మరియు సెటిల్‌మెంట్ రుసుములు',
      'ప్రోటోటైప్ ప్లగ్‌ఐన్‌లు లేదా మూడో పక్ష లైసెన్స్‌లు',
      'కస్టమ్ ఇంటిగ్రేషన్స్, API/వెబ్‌హుక్, ERP, POS, డేటా మైగ్రేషన్',
      'కంటెంట్ సృష్టి, వృత్తిపరమైన ఫోటోగ్రాఫీ, పెయిడ్ మార్కెటింగ్',
      'అన్లimits రివిజన్స్, అన్లimits సపోర్ట్, లైఫ్‌టైమ్ హోస్టింగ్, గ్యారెంటీ ర్యांकింగ్‌లు',
      'షాపింగ్ కార్ట్, చెకౌట్ మరియు ఆన్లైన్ పేమెంట్ ప్రాసెస్సింగ్',
      'ఉత్పత్తి వేరియంట్లు మరియు ఇన్వెంటరీ నిర్వహణ',
      'ఆర్డర్ నిర్వహణ డాష్‌బోర్డ్',
    ],
    templatesEn: [
      'One eligible demo template included with your package.',
      'Choose from 49 customizable website templates (13 Free + 36 Premium) across 16 business categories.',
    ],
    templatesTe: [
      'మీ ప్యాకేజీతో ఒక అర్హమైన డెమో టెంప్లేట్ చేర్చబడింది.',
      '16 వ్యాపార విభాగాలктов 49 కస్టమైజ్ చేయగల వెబ్‌సైట్ టెంప్లేట్లలో നിന്ന് ఎంచుకోండి.',
    ],
    faqEn: [
      { q: 'What is the one-time price?', a: '₹2,999 one-time setup price.' },
      { q: 'Can I choose any template?', a: 'Yes, any eligible demo template from the catalogue.' },
      { q: 'Do I get a custom domain?', a: 'Platform subdomain included; custom domain connection is guided but paid separately.' },
    ],
    faqTe: [
      { q: 'ఒకసారి ధర ఎంత?', a: 'ఒకసారి సెటప్ ధర ₹2,999.' },
      { q: 'నేను ఏ టెంప్లేట్‌నే ఎంచుకోవచ్చా?', a: 'అవును, కేటలాగ్ నుండి ఏ అర్హమైన డెమో టెంప్లేట్‌నైనా ఎంచుకోవచ్చు.' },
      { q: 'నాకు కస్టమ్ డొమైన్ వస్తుందా?', a: 'ప్లాట్‌ఫామ్ సబ్‌డొమైన్ చేర్చబడింది; కస్టమ్ డొమైన్ కనెక్ట్ చేయడం మార్గదర్శకమైనది కానీ విడిగా చెల్లించాలి.' },
    ],
    upgradeTo: 'business-website',
    upgradeNoteEn: 'Upgrade to Gold for ₹7,999 to add advanced branding, enhanced catalogue and WhatsApp enquiry.',
    upgradeNoteTe: 'గోల్డ్‌కు ₹7,999కి అప్‌గ్రేడ్ చేసుకోండి, అడ్వాన్స్ బ్రాండింగ్, మెరుగైన కేటలాగ్ మరియు WhatsApp ఎన్కవిరయీ పొందడానికి.',
  },
  'business-website': {
    code: 'business-website',
    nameEn: 'Gold',
    nameTe: 'గోల్డ్',
    priceEn: '₹7,999',
    priceTe: '₹7,999',
    shortDescEn: 'One eligible demo template, up to 7 agreed website pages, advanced branding and enhanced catalogue.',
    shortDescTe: 'ఒక అర్హమైన డెమో టెంప్లేట్, ఒక Absolute 7 Absolute వెబ్‌సైట్ పేజీలు, అడ్వాన్స్ బ్రాండింగ్ మరియు మెరుగైన కేటలాగ్.',
    idealForEn: 'Growing businesses, retail stores, clinics, salons and professional service providers needing advanced branding.',
    idealForTe: 'అడ్వాన్స్ బ్రాండింగ్ కావలసిన పెరుగుతున్న వ్యాపారాలు, రిటైల్ దుకాణాలు, క్లినిక్‌లు, సెలూన్‌లు మరియు వృత్తిపరమైన సేవ అందించే వారు.',
    sections: {
      A: SEC('Overview', 'వివరాలు'),
      B: SEC('Key Features Included', 'ముఖ్య లక్షణాలు చేర్చబడింది'),
      C: SEC('Pricing & GST', 'దరాలు మరియు GST'),
      D: SEC('Available Templates', 'లభ్యమైన టెంప్లేట్లు'),
      E: SEC('Not Included', 'చేర్చబడలేదు'),
      F: SEC('Ideal For', 'ఉత్తమంగా దేనికి'),
      G: SEC('Comparison & Upgrade', 'సమ�్య మరియు అప్‌గ్రేడ్'),
      H: SEC('FAQ & Next Steps', 'సాధారణ ప్రశ్నలు మరియు తదుపరి దశలు'),
    },
    featuresEn: [
      'One selected eligible demo template',
      'Up to 7 agreed website pages',
      'Business logo, brand colours and details setup',
      'Product/service catalogue with categories and prices',
      'WhatsApp enquiry integration (verified business number)',
      'Contact form and Google Maps integration',
      'Responsive desktop, tablet and mobile design',
      'Basic SEO setup',
      'Customer Dashboard access',
      '30 days of technical support after handover',
      'Two agreed revision rounds',
    ],
    featuresTe: [
      'ఒక ఎంపిక చేయబడిన అర్హమైన డెమో టెంప్లేట్',
      'ఒక Absolute 7 Absolute వెబ్‌సైట్ పేజీలు',
      'వ్యాపార లోగో, బ్రాండ్ రంగులు మరియు వ్యాపార వివరణాలు సెటప్',
      'వర్గాలు మరియు ధరలతో ఉత్పత్తి/సేవ కేటలాగ్',
      'WhatsApp ఎన్కవిరయీ ఇంటిగ్రేషన్ (ధృవీకరించబడిన వ్యాపార నంబర్)',
      'కొంటాక్ట్ ఫారమ్ మరియు గూగుల్ మేప్స్ ఇంటిగ్రేషన్',
      'రెస్పాన్సివ్ డెస్క్‌టాప్, టాబ్లెట్ మరియు మొబైల్ డిజైన్',
      'ప్రభావితమైన SEO సెటప్',
      'కస్టమర్ డాష్‌బోర్డ్ యాక్సెస్',
      'హ్యాండ్‌ఓవర్ తర్వాత 30 రోజుల సాంకేతిక సపోర్ట్',
      'ఏక Australie 2rene రివిజన్ రౌండ్స్',
    ],
    exclusionsEn: [
      'Custom domain registration and renewal (paid separately to registrar)',
      'Hosting charges beyond included platform allowance',
      'Payment gateway merchant approval, MDR and settlement charges',
      'Premium plugins or third-party licences',
      'Custom integrations, API/webhook, ERP, POS, data migration',
      'Content creation, professional photography, paid marketing',
      'Unlimited revisions, unlimited support, lifetime hosting, guaranteed rankings',
      'Shopping cart, checkout and online payment processing',
      'Product variants and inventory management',
      'Order management dashboard',
    ],
    exclusionsTe: [
      'కస్టమ్ డొమైన్ రిజిస్ట్రేషన్ మరియు పునరుద్ధరణ (విడిగా రిజిస్ట్రార్‌కు చెల్లించాలి)',
      'ఇన్‌క్లూడెడ్ ప్లాట్‌ఫామ్ అలోవన్స్ మExceptions హోస్టింగ్ రుసుములు',
      'పేమెంట్ గేట్‌వే మెర్చెంట్ ఆమోదం, MDR మరియు సెటిల్‌మెంట్ రుసుములు',
      'ప్రోటోటైప్ ప్లగ్‌ఐన్‌లు లేదా మూడో పక్ష లైసెన్స్‌లు',
      'కస్టమ్ ఇంటిగ్రేషన్స్, API/వెబ్‌హుక్, ERP, POS, డేటా మైగ్రేషన్',
      'కంటెంట్ సృష్టి, వృత్తిపరమైన ఫోటోగ్రాఫీ, పెయిడ్ మార్కెటింగ్',
      'అన్లimits రివిజన్స్, అన్లimits సపోర్ట్, లైఫ్‌టైమ్ హోస్టింగ్, గ్యారెంటీ ర్యांकింగ్‌లు',
      'షాపింగ్ కార్ట్, చెకౌట్ మరియు ఆన్లైన్ పేమెంట్ ప్రాసెస్సింగ్',
      'ఉత్పత్తి వేరియంట్లు మరియు ఇన్వెంటరీ నిర్వహణ',
      'ఆర్డర్ నిర్వహణ డాష్‌బోర్డ్',
    ],
    templatesEn: [
      'One eligible demo template included with your package.',
      'Choose from 49 customizable website templates (13 Free + 36 Premium) across 16 business categories.',
    ],
    templatesTe: [
      'మీ ప్యాకేజీతో ఒక అర్హమైన డెమో టెంప్లేట్ చేర్చబడింది.',
      '16 వ్యాపార విభాగాలктов 49 కస్టమైజ్ చేయగల వెబ్‌సైట్ టెంప్లేట్లలో നിന്ന് ఎంచుకోండి.',
    ],
    faqEn: [
      { q: 'What is the one-time price?', a: '₹7,999 one-time setup price.' },
      { q: 'Can I choose any template?', a: 'Yes, any eligible demo template from the catalogue.' },
      { q: 'Do I get a custom domain?', a: 'Platform subdomain included; custom domain connection is guided but paid separately.' },
    ],
    faqTe: [
      { q: 'ఒకసారి ధర ఎంత?', a: 'ఒకసారి సెటప్ ధర ₹7,999.' },
      { q: 'నేను ఏ టెంప్లేట్‌నే ఎంచుకోవచ్చా?', a: 'అవును, కేటలాగ్ నుండి ఏ అర్హమైన డెమో టెంప్లేట్‌నైనా ఎంచుకోవచ్చు.' },
      { q: 'నాకు కస్టమ్ డొమైన్ వస్తుందా?', a: 'ప్లాట్‌ఫామ్ సబ్‌డొమైన్ చేర్చబడింది; కస్టమ్ డొమైన్ కనెక్ట్ చేయడం మార్గదర్శకమైనది కానీ విడిగా చెల్లించాలి.' },
    ],
    upgradeTo: 'ecommerce-website',
    upgradeNoteEn: 'Upgrade to Premium for ₹14,999 to add e-commerce: catalogue, variants, cart, checkout and order management.',
    upgradeNoteTe: 'ప్రిమియమ్‌కు ₹14,999కి అప్‌గ్రేడ్ చేసుకోండి, కేటలాగ్, వేరియంట్లు, కార్ట్, చెకౌట్ మరియు ఆర్డర్ నిర్వహణ తో ఈ-కామర్స్ జోడించడానికి.',
  },
  'ecommerce-website': {
    code: 'ecommerce-website',
    nameEn: 'Premium',
    nameTe: 'ప్రిమియమ్',
    priceEn: '₹14,999',
    priceTe: '₹14,999',
    shortDescEn: 'One eligible e-commerce demo template, up to 10 agreed website pages, full catalogue, cart, checkout and order management.',
    shortDescTe: 'ఒక అర్హమైన ఈ-కామర్స్ డెమో టెంప్లేట్, ఒక Absolute 10 Absolute వెబ్‌సైట్ పేజీలు, పూర్తి కేటలాగ్, కార్ట్, చెకౌట్ మరియు ఆర్డర్ నిర్వహణ.',
    idealForEn: 'Online stores and brands selling physical or digital products needing catalogue, cart, checkout and order management.',
    idealForTe: 'కేటలాగ్, కార్ట్, చెకౌట్ మరియు ఆర్డర్ నిర్వహణ కావలసిన భౌతిక లేదా డిజిటల్ ఉత్పత్తులను విక్రయించే ఆన్‌లైన్ స్టోర్‌లు మరియు బ్రాండ్‌లు.',
    sections: {
      A: SEC('Overview', 'వివరాలు'),
      B: SEC('Key Features Included', 'ముఖ్య లక్షణాలు చేర్చబడింది'),
      C: SEC('Pricing & GST', 'దరాలు మరియు GST'),
      D: SEC('Available Templates', 'లభ్యమైన టెంప్లేట్లు'),
      E: SEC('Not Included', 'చేర్చబడలేదు'),
      F: SEC('Ideal For', 'ఉత్తమంగా దేనికి'),
      G: SEC('Comparison & Upgrade', 'సమ�్య మరియు అప్‌గ్రేడ్'),
      H: SEC('FAQ & Next Steps', 'సాధారణ ప్రశ్నలు మరియు తదుపరి దశలు'),
    },
    featuresEn: [
      'One selected eligible e-commerce demo template',
      'Up to 10 agreed website pages',
      'Business logo, brand colours and details setup',
      'Product catalogue with categories, variants, prices and inventory',
      'Shopping cart and checkout flow',
      'Order management and customer accounts',
      'WhatsApp enquiry integration (verified business number)',
      'Contact form and Google Maps integration',
      'Responsive desktop, tablet and mobile design',
      'Basic SEO setup',
      'Customer Dashboard access',
      '30 days of technical support after handover',
      'Payment gateway integration subject to merchant approval and configuration',
    ],
    featuresTe: [
      'ఒక ఎంపిక చేయబడిన అర్హమైన ఈ-కామర్స్ డెమో టెంప్లేట్',
      'ఒక Absolute 10 Absolute వెబ్‌సైట్ పేజీలు',
      'వ్యాపార లోగో, బ్రాండ్ రంగులు మరియు వ్యాపార వివరణాలు సెటప్',
      'వర్గాలు, వేరియంట్లు, ధరలు మరియు ఇన్వెంటరీతో ఉత్పత్తి కేటలాగ్',
      'షాపింగ్ కార్ట్ మరియు చెకाउట్ ప్రవాహం',
      'ఆర్డర్ నిర్వహణ మరియు కస్టమర్ ఖాతాలు',
      'WhatsApp ఎన్కవిరయీ ఇంటిగ్రేషన్ (ధృవీకరించబడిన వ్యాపార నంబర్)',
      'కొంటాక్ట్ ఫారమ్ మరియు గూగుల్ మేప్స్ ఇంటిగ్రేషన్',
      'రెస్పాన్సివ్ డెస్క్‌టాప్, టాబ్లెట్ మరియు మొబైల్ డిజైన్',
      'ప్రాథమిక SEO సెటప్',
      'కస్టమర్ డాష్‌బోర్డ్ యాక్సెస్',
      'హ్యాండ్‌ఓవర్ తర్వాత 30 రోజుల సాంకేతిక సపోర్ట్',
      'మెర్చెంట్ ఆమోదం మరియు సెటప్ಿಗೆ పరిమితంగా పేమెంట్ గేట్‌వే ఇంటిగ్రేషన్',
    ],
    exclusionsEn: [
      'Custom domain registration and renewal (paid separately to registrar)',
      'Hosting charges beyond included platform allowance',
      'Payment gateway merchant approval, MDR and settlement charges',
      'Premium plugins or third-party licences',
      'Custom integrations, API/webhook, ERP, POS, data migration',
      'Content creation, professional photography, paid marketing',
      'Unlimited revisions, unlimited support, lifetime hosting, guaranteed rankings',
      'Custom domain registration and renewal',
      'Unlimited products, variants and inventory',
    ],
    exclusionsTe: [
      'కస్టమ్ డొమైన్ రిజిస్ట్రేషన్ మరియు పునరుద్ధరణ (విడిగా రిజిస్ట్రార్‌కు చెల్లించాలి)',
      'ఇన్‌క్లూడెడ్ ప్లాట్‌ఫామ్ అలోవన్స్ మExceptions హోస్టింగ్ రుసుములు',
      'పేమెంట్ గేట్‌వే మెర్చెంట్ ఆమోదం, MDR మరియు సెటిల్‌మెంట్ రుసుములు',
      'ప్రోటోటైప్ ప్లగ్‌ఐన్‌లు లేదా మూడో పక్ష లైసెన్స్‌లు',
      'కస్టమ్ ఇంటిగ్రేషన్స్, API/వెబ్‌హుక్, ERP, POS, డేటా మైగ్రేషన్',
      'కంటెంట్ సృష్టి, వృత్తిపరమైన ఫోటోగ్రాఫీ, పెయిడ్ మార్కెటింగ్',
      'అన్లimits రివిజన్స్, అన్లimits సపోర్ట్, లైఫ్‌టైమ్ హోస్టింగ్, గ్యారెంటీ ర్యांकింగ్‌లు',
      'కస్టమ్ డొమైన్ రిజిస్ట్రేషన్ మరియు పునరుద్ధరణ',
      'అన్లimits ఉత్పత్తులు, వేరియంట్లు మరియు ఇన్వెంటరీ',
    ],
    templatesEn: [
      'One eligible e-commerce demo template included with your package.',
      'Choose from e-commerce-enabled templates across retail, grocery, electronics and food categories.',
    ],
    templatesTe: [
      'మీ ప్యాకేజీతో ఒక అర్హమైన ఈ-కామర్స్ డెమో టెంప్లేట్ చేర్చబడింది.',
      'రిటైల్, గ్రోసరీ, ఎలక్ట్రానిక్స్ మరియు భోజనం విభాగాలктов ఈ-కామర్స్-ఈ entsteht టెంప్లేట్లలోसे ఎంచుకోండి.',
    ],
    faqEn: [
      { q: 'What is the one-time price?', a: '₹14,999 one-time setup price.' },
      { q: 'Can I choose any template?', a: 'Yes, any eligible e-commerce demo template from the catalogue.' },
      { q: 'Do I get a custom domain?', a: 'Platform subdomain included; custom domain connection is guided but paid separately.' },
    ],
    faqTe: [
      { q: 'ఒకసారి ధర ఎంత?', a: 'ఒకసారి సెటప్ ధర ₹14,999.' },
      { q: 'నేను ఏ టెంప్లేట్‌నే ఎంచుకోవచ్చా?', a: 'అవును, కేటలాగ్ నుండి ఏ అర్హమైన ఈ-కామర్స్ డెమో టెంప్లేట్‌నైనా ఎంచుకోవచ్చు.' },
      { q: 'నాకు కస్టమ్ డొమైన్ వస్తుందా?', a: 'ప్లాట్‌ఫామ్ సబ్‌డొమైన్ చేర్చబడింది; కస్టమ్ డొమైన్ కనెక్ట్ చేయడం మార్గదర్శకమైనది కానీ విడిగా చెల్లించాలి.' },
    ],
  },
};

export function getPackageDetail(code: string): PackageDetail | null {
  return PACKAGE_DETAILS[code] || null;
}

export function getAllPackageCodes(): string[] {
  return Object.keys(PACKAGE_DETAILS);
}
