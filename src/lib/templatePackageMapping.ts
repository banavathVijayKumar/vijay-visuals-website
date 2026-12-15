// ============================================================================
// Template-to-Package Mapping — VIJAY VISUALS
// Approved packages: Starter ₹2,999 / Gold ₹7,999 / Premium ₹14,999
// CineBharat ₹8,999 standalone exception preserved.
// Mapping is based on ACTUAL implemented functionality, not appearance.
// ============================================================================

import type { BusinessTemplate } from './templatesData';

export type ApprovedPackageCode = 'starter-website' | 'business-website' | 'ecommerce-website';

export const APPROVED_PACKAGE_CODES: Record<ApprovedPackageCode, { name: string; price: number }> = {
  'starter-website': { name: 'Starter', price: 2999 },
  'business-website': { name: 'Gold', price: 7999 },
  'ecommerce-website': { name: 'Premium', price: 14999 },
};

export const CINEBHARAT_STANDALONE_PRICE = 8999;

export interface TemplatePackageAssignment {
  templateId: string;
  packageCode: ApprovedPackageCode;
  rationaleEn: string;
  rationaleTe: string;
  ecommerceCapable: boolean;
  cartCheckoutImplemented: boolean;
  contactFormImplemented: boolean;
  whatsappImplemented: boolean;
  inventoryImplemented: boolean;
}

// Template package assignments based on actual implemented features.
// Premium is assigned only to templates with genuine e-commerce infrastructure
// (cart/checkout as core capability). Gold is for advanced business sites with
// catalogues and enquiry. Starter is for service/informational sites.
export const TEMPLATE_PACKAGE_ASSIGNMENTS: TemplatePackageAssignment[] = [
  // ---------- STARTER (₹2,999) — Service & informational websites ----------
  {
    templateId: 'photography-studio',
    packageCode: 'starter-website',
    rationaleEn: 'Portfolio and service enquiry site. No product catalogue or online sales.',
    rationaleTe: 'పోర్ట్ఫోలియో మరియు సేవ ఎన్కవిరయీ సైట్. ఉత్పత్తి కేటలాగ్ లేదా ఆన్లైన్ విక్రయం లేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'video-editing-studio',
    packageCode: 'starter-website',
    rationaleEn: 'Creator portfolio with quote request forms. Service-based, not product sales.',
    rationaleTe: 'క్రీయేటర్ పోర్ట్ఫోలియో alongside కోట్ మాన yuqースト్ ఫారమ్‌లు. సేవ ఆధారితది, ఉత్పత్తి విక్రయాలు కాదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'wedding-photography',
    packageCode: 'starter-website',
    rationaleEn: 'Wedding portfolio with package enquiries. Service bookings, not e-commerce.',
    rationaleTe: 'వెడ్డింగ్ పోర్ట్ఫోలియో alongside ప్యాకేజీ ఎన్కవిరయీలతో. సేవ బుకింగ్‌లు, ఈ-కామర్స్ కాదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'event-management',
    packageCode: 'starter-website',
    rationaleEn: 'Event portfolio with service packages and enquiry forms. No product inventory.',
    rationaleTe: 'ఈవెంట్ పోర్ట్ఫోలియో alongside సేవ ప్యాకేజీల మరియు ఎన్కవిరయీ ఫారమ్‌లతో. ఉత్పత్తి ఇన్వెంటరీ లేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'real-estate',
    packageCode: 'starter-website',
    rationaleEn: 'Property listing layout with enquiry forms. No online transactions.',
    rationaleTe: 'అస్తి లിസ్టింగ్ లेऔట్ alongside ఎన్కవిరయీ ఫారమ్‌లతో. ఆన్లైన్ లেনaderos లేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'automobile-showroom',
    packageCode: 'starter-website',
    rationaleEn: 'Vehicle listing with enquiry forms. Test drives and loans are not platform features.',
    rationaleTe: 'వాహన లిస్టింగ్ alongside ఎన్కవిరయీ ఫారమ్‌లతో. టెస్ట్ డ్రైవ్ మరియు Loan ప్లాట్‌ఫామ్ లక్షణాలు కాదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'bike-garage',
    packageCode: 'starter-website',
    rationaleEn: 'Service catalogue with appointment enquiry. No online parts sales.',
    rationaleTe: 'సೇವ కేటలాగ్ alongside అప్‌యింట్మెంట్ ఎన్కవిరయీ. ఆన్లైన్ పార్ట్స్ வిక్రయం లేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'beauty-salon',
    packageCode: 'starter-website',
    rationaleEn: 'Salon service catalogue with appointment enquiry. No product checkout.',
    rationaleTe: 'సెలూన్ సేవ కేటలాగ్ alongside అప్‌యింట్మెంట్ ఎన్కవిరయీ. ఉత్పత్తి చెకౌట్ లేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'spa-wellness',
    packageCode: 'starter-website',
    rationaleEn: 'Therapy service catalogue with appointment enquiry. No e-commerce.',
    rationaleTe: 'థెరపీ సేవ కేటలాగ్ alongside అప్‌యింట్మెంట్ ఎన్కవిరయీ. ఈ-కామర్స్ లేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'gym-fitness',
    packageCode: 'starter-website',
    rationaleEn: 'Gym service and class listing with enquiry forms. Membership sales are business-side.',
    rationaleTe: 'ఎంక్వైరీ ఫారమ్‌లతో కూడిన జిమ్ సేవలు మరియు తరగతుల లిస్టింగ్. సభ్యత్వ విక్రయాలు వ్యాపార సంస్థ వైపు నుండే నిర్వహించబడతాయి.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'education-coaching',
    packageCode: 'starter-website',
    rationaleEn: 'Course listing with manual batch details. Video lectures and test engines not included.',
    rationaleTe: 'కోర్సు లిస్టింగ్ alongside మాన్యువల్ బ్యాబhaite విశదాంశాలు. వీడियो Lecture మరియు టెస్ట్ ఇంజన్ చేర్చబడలేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'travel-agency',
    packageCode: 'starter-website',
    rationaleEn: 'Travel package listing with enquiry forms. Itinerary builders and visa services not included.',
    rationaleTe: 'ట్రావెల్ ప్యాకేజీ లిస్టింగ్ alongside ఎన్కవిరయీ ఫారమ్‌లతో. ఇటినరరీ బిల్డర్లు మరియు వీసా సేవలు చేర్చబడలేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'interior-design',
    packageCode: 'starter-website',
    rationaleEn: 'Project portfolio with service pages. 3D walkthroughs not included.',
    rationaleTe: 'ప్రాజెక్ట్ పోర్ట్ఫోలియో alongside సేవ పేజీలతో. 3D వాక్‌థ్రూఘ్‌లు చేర్చబడలేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'legal-financial',
    packageCode: 'starter-website',
    rationaleEn: 'Service pages and enquiry form for advisory. Legal advice and tax filing not provided.',
    rationaleTe: 'సేవ పేజీలు మరియు ఎన్కవిరయీ ఫారమ్ సలహా వ్యాపారాల కోసం. చట్ట సలహా మరియు పన్ను దాఖలాలు ప్లాట్‌ఫామ్ ద్వారా అందించబడలేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'digital-marketing',
    packageCode: 'starter-website',
    rationaleEn: 'Portfolio and service-page layout. Ranking guarantees and campaign dashboards not included.',
    rationaleTe: 'పోర్ట్ఫోలియో మరియు సేవ-పేజీ లेऔట్. ర్యాంకింగ్ గ్యారంటీలు మరియు క్యాంపెయిన్ డ్యాష్‌బోర్డ్‌లు చేర్చబడలేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'custom-business',
    packageCode: 'starter-website',
    rationaleEn: 'General-purpose layout for mixed content. API/webhook integrations require custom proposal.',
    rationaleTe: 'మిశ్రమ కంటెంట్ కోసం సాధారణ ఉద్దేశ్య లेऔట్. API/వెబ్‌హుక్ ఇంటిగ్రేషన్లు కస్టమ్ ప్రోపోజల్ అవసరం.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },

  // ---------- GOLD (₹7,999) — Advanced business websites with catalogue ----------
  {
    templateId: 'clothing-store',
    packageCode: 'business-website',
    rationaleEn: 'Apparel catalogue with size/colour variants and galleries. WhatsApp enquiry available.',
    rationaleTe: 'దుస్తుల కేటలాగ్ alongside సైజ్/రంగు వేరియంట్లు మరియు గ్యాలరీలతో. WhatsApp ఎన్కవిరయీ లಭ్యం.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'fashion-boutique',
    packageCode: 'business-website',
    rationaleEn: 'Boutique showcase with galleries and quote enquiry forms. No product checkout.',
    rationaleTe: 'బొటిక్ প্রদর্শনী alongside గ్యాలరీలు మరియు కోట్ ఎన్కవిరయీ ఫారమ్‌లతో. ఉత్పత్తి చెకౌట్ లేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'medical-store',
    packageCode: 'business-website',
    rationaleEn: 'Pharmacy catalogue with categories and prices. Prescription verification not automatic.',
    rationaleTe: 'ఫార్మసీ కేటలాగ్ alongside వర్గాలు మరియు ధరలతో. ప్రెస్క్రిప్షన్ ధృవీకరణ స్వయంచాలకం కాదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'pharmacy',
    packageCode: 'business-website',
    rationaleEn: 'Pharmacy and wellness catalogue with categories and prices. Refill automation not included.',
    rationaleTe: 'ఫార్మసీ మరియు వెల్నెస్ కేటలాగ్ alongside వర్గాలు మరియు ధరలతో. రిఫిల్ ఆటోమేషన్ చేర్చబడలేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'hospital-clinic',
    packageCode: 'business-website',
    rationaleEn: 'Clinic information, service pages and appointment enquiry. Ambulance dispatch not provided.',
    rationaleTe: 'క్లినిక్ సమాచారం, సేవ పేజీలు మరియు అప్‌యింట్మెంట్ ఎన్కవిరయీ. అంబులెన్స్ ప ĉi AU notified కాదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'hotel',
    packageCode: 'business-website',
    rationaleEn: 'Hotel showcase with room/service listings and enquiry forms. No online booking engine.',
    rationaleTe: 'హోటల్ প্রদর্শনী alongside రూమ్/సేవ లిస్టింగ్ మరియు ఎన్కవిరయీ ఫారమ్‌లతో. ఆన్లైన్ బುಕింగ్ ఇంజన్ లేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'jewellery-store',
    packageCode: 'business-website',
    rationaleEn: 'Jewellery catalogue with product galleries and enquiry forms. Live rate feeds not included.',
    rationaleTe: 'భాగ్యశాలి కేటలాగ్ alongside ఉత్పత్తి గ్యాలరీలు మరియు ఎన్కవిరయీ ఫారమ్‌లతో. లైవ రేట్ ఫీడ్లు చేర్చబడలేదు.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: false,
  },
  {
    templateId: 'dairy-business',
    packageCode: 'business-website',
    rationaleEn: 'Dairy product catalogue with categories and prices. Subscription billing not included.',
    rationaleTe: 'డెయిరీ ఉత్పత్తి కేటలాగ్ alongside వర్గాలు మరియు ధరల със. సబ్‌స్క్రిప్షన్ బిల్లింగ్ చేర్చబడలేదు.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },

  // ---------- PREMIUM (₹14,999) — Genuine e-commerce with cart/checkout ----------
  {
    templateId: 'grocery-store',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Grocery catalogue with categories, product photos and prices. Cart/checkout where configured.',
    rationaleTe: 'గ్రోసరీ కేటలాగ్ alongside వర్గాలు, ఉత్పత్తి ఫోటోలు మరియు ధరలతో. కాన్ఫిగర్ చేసినప్పుడు కార్ట్/చెకౌట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
  {
    templateId: 'supermarket',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Supermarket layout with department categories, inventory fields and cart/checkout.',
    rationaleTe: 'సూపర్ మార్కెట్ లेऔట్ alongside విభాగం వర్గాలు, ఇన్వెంటరీ ఫీల్డ్స్ మరియు కార్ట్/చెకౌట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: true,
  },
  {
    templateId: 'mobile-store',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Mobile and accessory catalogue with model categories and cart/checkout.',
    rationaleTe: 'మోబైల్ మరియు యాక్సెసరీ కేటలాగ్ alongside మోడల్ వర్గాలు మరియు కార్ట్/చెకౌట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
  {
    templateId: 'electronics-store',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Electronics catalogue with specification fields and cart/checkout.',
    rationaleTe: 'ఇలక్ట్రానిక్స్ కేటలాగ్ alongside స్పెసిఫికేషన్ ఫీల్డ్స్ మరియు కార్ట్/చెకౌట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: false,
    inventoryImplemented: true,
  },
  {
    templateId: 'restaurant',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Menu catalogue with categories, prices and configured enquiry or checkout flows.',
    rationaleTe: 'మెనూ కేటలాగ్ alongside వర్గాలు, ధరలు మరియు కాన్ఫిగర్ చేసిన ఎన్కవిరయీ లేదా చెకౌట్ ప్రవాహాలు.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'cloud-kitchen',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Delivery-focused menu layout with combo pages and cart/checkout flows.',
    rationaleTe: 'డెలివరీ-ఫోకస్ మెనూ లेऔట్ alongside కಂಬో పేజీలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలు.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
  {
    templateId: 'bakery',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Bakery catalogue with product categories and cart/checkout flows.',
    rationaleTe: 'బేకరీ కేటలాగ్ alongside ఉత్పత్తి వర్గాలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలు.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
  {
    templateId: 'furniture-store',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Furniture catalogue with categories, photos and cart/checkout flows.',
    rationaleTe: 'ఫర్నిచర్ కేటలాగ్ alongside వర్గాలు, ఫోటోలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలు.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
  {
    templateId: 'hardware-store',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Hardware catalogue with categories, prices and inventory fields. Cart/checkout where configured.',
    rationaleTe: 'హార్డ్‌వేర్ కేటలాగ్ alongside వర్గాలు, ధరలు మరియు ఇన్వెంటరీ ఫీల్డ్స్. కాన్ఫిగర్ చేసినప్పుడు కార్ట్/చెకౌట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
  {
    templateId: 'pet-store',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Pet product catalogue with categories, photos and cart/checkout flows.',
    rationaleTe: 'పెట్ ఉత్పత్తి కేటలాగ్ alongside వర్గాలు, ఫోటోలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలు.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
  {
    templateId: 'organic-farming',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Farm-produce catalogue with categories, photos and cart/checkout flows.',
    rationaleTe: 'ఫ wiederholprove కేటలాగ్ alongside వర్గాలు, ఫోటోలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలు.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
  {
    templateId: 'florist-gift-store',
    packageCode: 'ecommerce-website',
    rationaleEn: 'Flower and gift catalogue with categories, photos and cart/checkout flows.',
    rationaleTe: 'పూలు మరియు బహుమతి కేటలాగ్ alongside వర్గాలు, ఫోటోలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలు.',
    ecommerceCapable: true,
    cartCheckoutImplemented: true,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: true,
  },
];

export function getTemplatePackage(templateId: string): TemplatePackageAssignment | undefined {
  return TEMPLATE_PACKAGE_ASSIGNMENTS.find((a) => a.templateId === templateId);
}

export function getAllTemplateAssignments(): TemplatePackageAssignment[] {
  return [...TEMPLATE_PACKAGE_ASSIGNMENTS];
}

export function getTemplatesByPackage(packageCode: ApprovedPackageCode): TemplatePackageAssignment[] {
  return TEMPLATE_PACKAGE_ASSIGNMENTS.filter((a) => a.packageCode === packageCode);
}

export function getTemplateCountByPackage(): Record<string, number> {
  const counts: Record<string, number> = { 'starter-website': 0, 'business-website': 0, 'ecommerce-website': 0 };
  for (const a of TEMPLATE_PACKAGE_ASSIGNMENTS) {
    counts[a.packageCode] = (counts[a.packageCode] || 0) + 1;
  }
  return counts;
}

export const TEMPLATE_PACKAGE_ASSIGNMENT_COUNT = TEMPLATE_PACKAGE_ASSIGNMENTS.length;
