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
    rationaleTe: 'కోట్ అభ్యర్థన ఫారమ్‌లతో క్రియేటర్ పోర్ట్‌ఫోలియో. ఉత్పత్తి అమ్మకాలు కాదు, సేవా ఆధారిత సైట్.',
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
    rationaleTe: 'ప్యాకేజీ విచారణలతో వెడ్డింగ్ పోర్ట్‌ఫోలియో. సేవా బుకింగ్‌లు మాత్రమే, ఈ-కామర్స్ కాదు.',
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
    rationaleTe: 'సేవా ప్యాకేజీలు మరియు విచారణ ఫారమ్‌లతో ఈవెంట్ పోర్ట్‌ఫోలియో. ఉత్పత్తి ఇన్వెంటరీ లేదు.',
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
    rationaleTe: 'విచారణ ఫారమ్‌లతో ప్రాపర్టీ లిస్టింగ్ లేఅవుట్. ఆన్‌లైన్ లావాదేవీలు లేవు.',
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
    rationaleTe: 'విచారణ ఫారమ్‌లతో వాహనాల లిస్టింగ్. టెస్ట్ డ్రైవ్ మరియు లోన్లు ప్లాట్‌ఫామ్ ఫీచర్లు కావు.',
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
    rationaleTe: 'అపాయింట్‌మెంట్ విచారణతో సేవా కేటలాగ్. ఆన్‌లైన్ పార్ట్స్ అమ్మకం లేదు.',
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
    rationaleTe: 'అపాయింట్‌మెంట్ విచారణతో సెలూన్ సేవా కేటలాగ్. ఉత్పత్తి చెకౌట్ లేదు.',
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
    rationaleTe: 'అపాయింట్‌మెంట్ విచారణతో థెరపీ సేవా కేటలాగ్. ఈ-కామర్స్ లేదు.',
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
    rationaleTe: 'మాన్యువల్ బ్యాచ్ వివరాలతో కోర్సు లిస్టింగ్. వీడియో లెక్చర్లు మరియు టెస్ట్ ఇంజన్ చేర్చబడలేదు.',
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
    rationaleTe: 'విచారణ ఫారమ్‌లతో ట్రావెల్ ప్యాకేజీ లిస్టింగ్. ఇటినరరీ బిల్డర్లు మరియు వీసా సేవలు చేర్చబడలేదు.',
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
    rationaleTe: 'సేవా పేజీలతో ప్రాజెక్ట్ పోర్ట్‌ఫోలియో. 3D వాక్‌థ్రూలు చేర్చబడలేదు.',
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
    rationaleTe: 'పోర్ట్‌ఫోలియో మరియు సేవా పేజీ లేఅవుట్. ర్యాంకింగ్ గ్యారంటీలు మరియు క్యాంపెయిన్ డ్యాష్‌బోర్డ్‌లు చేర్చబడలేదు.',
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
    rationaleTe: 'మిశ్రమ కంటెంట్ కోసం సాధారణ వ్యాపార లేఅవుట్. API/వెబ్‌హుక్ ఇంటిగ్రేషన్లకు కస్టమ్ ప్రపోజల్ అవసరం.',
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
    rationaleTe: 'సైజ్/రంగు వేరియంట్లు మరియు గ్యాలరీలతో దుస్తుల కేటలాగ్. వాట్సాప్ విచారణ అందుబాటులో ఉంది.',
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
    rationaleTe: 'గ్యాలరీలు మరియు కోట్ విచారణ ఫారమ్‌లతో బొటిక్ ప్రదర్శన. ఉత్పత్తి చెకౌట్ లేదు.',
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
    rationaleTe: 'వర్గాలు మరియు ధరలతో ఫార్మసీ కేటలాగ్. ప్రెస్క్రిప్షన్ ధృవీకరణ స్వయంచాలకం కాదు.',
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
    rationaleTe: 'వర్గాలు మరియు ధరలతో ఫార్మసీ, వెల్‌నెస్ కేటలాగ్. రీఫిల్ ఆటోమేషన్ చేర్చబడలేదు.',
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
    rationaleTe: 'క్లినిక్ సమాచారం, సేవా పేజీలు మరియు అపాయింట్‌మెంట్ విచారణ. అంబులెన్స్ డిస్పాచ్ అందించబడదు.',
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
    rationaleTe: 'రూమ్/సేవా జాబితాలు మరియు విచారణ ఫారమ్‌లతో హోటల్ ప్రదర్శన. ఆన్‌లైన్ బుకింగ్ ఇంజన్ లేదు.',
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
    rationaleTe: 'ఉత్పత్తి గ్యాలరీలు మరియు విచారణ ఫారమ్‌లతో ఆభరణాల కేటలాగ్. లైవ్ గోల్డ్ రేట్ ఫీడ్లు చేర్చబడలేదు.',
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
    rationaleTe: 'వర్గాలు మరియు ధరలతో డెయిరీ ఉత్పత్తి కేటలాగ్. సబ్‌స్క్రిప్షన్ బిల్లింగ్ చేర్చబడలేదు.',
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
    rationaleTe: 'వర్గాలు, ఉత్పత్తి ఫోటోలు మరియు ధరలతో కిరాణా కేటలాగ్. కాన్ఫిగర్ చేసినప్పుడు కార్ట్/చెకౌట్ అందుబాటులో ఉంటుంది.',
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
    rationaleTe: 'విభాగపు వర్గాలు, ఇన్వెంటరీ ఫీల్డ్‌లు మరియు కార్ట్/చెకౌట్‌తో సూపర్ మార్కెట్ లేఅవుట్.',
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
    rationaleTe: 'మోడల్ వర్గాలు మరియు కార్ట్/చెకౌట్‌తో మొబైల్ మరియు యాక్సెసరీ కేటలాగ్.',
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
    rationaleTe: 'స్పెసిఫికేషన్ ఫీల్డ్‌లు మరియు కార్ట్/చెకౌట్‌తో ఎలక్ట్రానిక్స్ కేటలాగ్.',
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
    rationaleTe: 'వర్గాలు, ధరలు మరియు విచారణ లేదా చెకౌట్ ప్రవాహాలతో రెస్టారెంట్ మెనూ కేటలాగ్.',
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
    rationaleTe: 'కాంబో పేజీలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలతో డెలివరీ-ఫోకస్డ్ మెనూ లేఅవుట్.',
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
    rationaleTe: 'ఉత్పత్తి వర్గాలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలతో బేకరీ కేటలాగ్.',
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
    rationaleTe: 'వర్గాలు, ఫోటోలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలతో ఫర్నిచర్ కేటలాగ్.',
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
    rationaleTe: 'వర్గాలు, ధరలు, ఇన్వెంటరీ ఫీల్డ్‌లు మరియు కార్ట్/చెకౌట్‌తో హార్డ్‌వేర్ కేటలాగ్.',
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
    rationaleTe: 'వర్గాలు, ఫోటోలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలతో పెట్ ఉత్పత్తుల కేటలాగ్.',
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
    rationaleTe: 'వర్గాలు, ఫోటోలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలతో ఆర్గానిక్ ఫామ్ ఉత్పత్తుల కేటలాగ్.',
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
    rationaleTe: 'వర్గాలు, ఫోటోలు మరియు కార్ట్/చెకౌట్ ప్రవాహాలతో పూలు మరియు బహుమతుల కేటలాగ్.',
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

export interface FreeTemplateAssignment {
  templateId: string;
  packageCode: 'free-start';
  recommendedUpgradeCode: ApprovedPackageCode;
  rationaleEn: string;
  rationaleTe: string;
  ecommerceCapable: boolean;
  cartCheckoutImplemented: boolean;
  contactFormImplemented: boolean;
  whatsappImplemented: boolean;
  inventoryImplemented: boolean;
}

/**
 * Capability and starter-tier assignments for the 13 Free templates (#37–#49)
 * in TEMPLATES_DATA. Kept separate from TEMPLATE_PACKAGE_ASSIGNMENTS so paid
 * subscription SKUs remain strictly isolated from Free Start templates.
 */
export const FREE_TEMPLATE_ASSIGNMENTS: FreeTemplateAssignment[] = [
  {
    templateId: 'laundry-dry-cleaning',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'starter-website',
    rationaleEn: 'Free Start service template for laundry pickup, dry-cleaning rates, and WhatsApp enquiries.',
    rationaleTe: 'లాండ్రీ పికప్, డ్రై క్లీనింగ్ ధరలు మరియు వాట్సాప్ విచారణల కోసం ఉచిత ప్రారంభ సేవా టెంప్లేట్.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'pet-grooming',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'starter-website',
    rationaleEn: 'Free Start service template for pet grooming packages and appointment enquiries.',
    rationaleTe: 'పెట్ గ్రూమింగ్ ప్యాకేజీలు మరియు అపాయింట్‌మెంట్ విచారణల కోసం ఉచిత ప్రారంభ సేవా టెంప్లేట్.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'car-wash-detailing',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'starter-website',
    rationaleEn: 'Free Start automotive detailing showcase with service tiers and slot enquiries.',
    rationaleTe: 'కార్ వాష్ మరియు డిటైలింగ్ సేవా శ్రేణులు, స్లాట్ విచారణల కోసం ఉచిత ప్రారంభ టెంప్లేట్.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'interior-design-studio',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'starter-website',
    rationaleEn: 'Free Start interior design portfolio with project gallery and consultation request form.',
    rationaleTe: 'ప్రాజెక్ట్ గ్యాలరీ మరియు కన్సల్టేషన్ అభ్యర్థన ఫారమ్‌తో ఉచిత ప్రారంభ ఇంటీరియర్ డిజైన్ టెంప్లేట్.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'architecture-firm',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'starter-website',
    rationaleEn: 'Free Start architectural portfolio with project highlights and client enquiry form.',
    rationaleTe: 'ప్రాజెక్ట్ హైలైట్‌లు మరియు క్లయింట్ విచారణ ఫారమ్‌తో ఉచిత ప్రారంభ ఆర్కిటెక్చర్ టెంప్లేట్.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'event-planning',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'starter-website',
    rationaleEn: 'Free Start event planning showcase with package listings and WhatsApp/lead enquiries.',
    rationaleTe: 'ప్యాకేజీ జాబితాలు మరియు వాట్సాప్/లీడ్ విచారణలతో ఉచిత ప్రారంభ ఈవెంట్ ప్లానింగ్ టెంప్లేట్.',
    ecommerceCapable: false,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'catering-service',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'business-website',
    rationaleEn: 'Free Start catering showcase with event menus, per-plate pricing, and quote requests.',
    rationaleTe: 'ఈవెంట్ మెనూలు, ప్లేట్ ధరలు మరియు కోట్ అభ్యర్థనలతో ఉచిత ప్రారంభ క్యాటరింగ్ టెంప్లేట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'food-truck',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'business-website',
    rationaleEn: 'Free Start street food showcase with daily menu, hours, location, and WhatsApp orders.',
    rationaleTe: 'రోజువారీ మెనూ, సమయాలు, లొకేషన్ మరియు వాట్సాప్ ఆర్డర్లతో ఉచిత ప్రారంభ ఫుడ్ ట్రక్ టెంప్లేట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'ice-cream-parlour',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'business-website',
    rationaleEn: 'Free Start dessert & ice cream catalogue with flavours, prices, and WhatsApp ordering.',
    rationaleTe: 'ఫ్లేవర్లు, ధరలు మరియు వాట్సాప్ ఆర్డరింగ్‌తో ఉచిత ప్రారంభ ఐస్ క్రీమ్ పార్లర్ టెంప్లేట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'sweet-shop',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'ecommerce-website',
    rationaleEn: 'Free Start mithai & sweet-box showcase; supports festival packs via Gold/Premium upgrade.',
    rationaleTe: 'మిఠాయిలు మరియు స్వీట్ బాక్స్‌ల ప్రదర్శన కోసం ఉచిత ప్రారంభ స్వీట్ షాప్ టెంప్లేట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'tea-stall',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'business-website',
    rationaleEn: 'Free Start chai & snack menu showcase with prices, hours, and WhatsApp enquiry.',
    rationaleTe: 'టీ, స్నాక్స్ మెనూ, ధరలు మరియు వాట్సాప్ విచారణతో ఉచిత ప్రారంభ టీ స్టాల్ టెంప్లేట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'juice-bar',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'business-website',
    rationaleEn: 'Free Start cold-pressed juice & smoothie menu with prices and WhatsApp orders.',
    rationaleTe: 'జ్యూస్ మరియు స్మూతీ మెనూ, ధరలు, వాట్సాప్ ఆర్డర్లతో ఉచిత ప్రారంభ జ్యూస్ బార్ టెంప్లేట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
  {
    templateId: 'coffee-shop',
    packageCode: 'free-start',
    recommendedUpgradeCode: 'business-website',
    rationaleEn: 'Free Start cafe showcase with beverage menu, opening hours, location, and WhatsApp contact.',
    rationaleTe: 'కాఫీ మెనూ, ఓపెనింగ్ అవర్స్, లొకేషన్ మరియు వాట్సాప్ విచారణతో ఉచిత ప్రారంభ కాఫీ షాప్ టెంప్లేట్.',
    ecommerceCapable: true,
    cartCheckoutImplemented: false,
    contactFormImplemented: true,
    whatsappImplemented: true,
    inventoryImplemented: false,
  },
];

export function getFreeTemplatePackage(templateId: string): FreeTemplateAssignment | undefined {
  return FREE_TEMPLATE_ASSIGNMENTS.find((a) => a.templateId === templateId);
}

export function getTemplateEffectivePackage(templateId: string): {
  packageCode: ApprovedPackageCode | 'free-start';
  packageName: string;
  price: number;
  recommendedUpgradeCode?: ApprovedPackageCode;
} | null {
  const paid = getTemplatePackage(templateId);
  if (paid) {
    return {
      packageCode: paid.packageCode,
      packageName: APPROVED_PACKAGE_CODES[paid.packageCode].name,
      price: APPROVED_PACKAGE_CODES[paid.packageCode].price,
    };
  }
  const free = getFreeTemplatePackage(templateId);
  if (free) {
    return {
      packageCode: 'free-start',
      packageName: 'Free Start',
      price: 0,
      recommendedUpgradeCode: free.recommendedUpgradeCode,
    };
  }
  return null;
}
