// ============================================================================
// Per-template visual identity for the 36-template marketplace.
// Photography is no-cost Pexels License stock, downloaded locally and credited
// in public/templates/photo-provenance.json. Logos are original local typographic
// sample marks. No third-party business logo is used.
// Template IDs, SKUs, prices, payment, roles and customer data are untouched.
// ============================================================================

import { TEMPLATES_DATA } from './templatesData';

export type VisualMotif =
  | 'groceryBasket'
  | 'supermarketShelves'
  | 'apparel'
  | 'couture'
  | 'mobile'
  | 'electronics'
  | 'pharmacy'
  | 'clinic'
  | 'food'
  | 'kitchen'
  | 'hotel'
  | 'bakery'
  | 'jewellery'
  | 'camera'
  | 'video'
  | 'wedding'
  | 'event'
  | 'property'
  | 'auto'
  | 'bike'
  | 'salon'
  | 'spa'
  | 'gym'
  | 'education'
  | 'travel'
  | 'furniture'
  | 'interior'
  | 'hardware'
  | 'pet'
  | 'farm'
  | 'dairy'
  | 'florist'
  | 'gift'
  | 'legal'
  | 'marketing'
  | 'office';

export type VisualStyleKey = 'luxury' | 'editorial' | 'clean' | 'technical' | 'energetic';

export interface VisualSampleItem {
  name: string;
  description: string;
  price: string;
  category: string;
}

export interface TemplateVisualPalette {
  from: string;
  to: string;
  accent: string;
  highlight: string;
}

export interface TemplateVisual {
  hero: string;
  gallery: string[];
  logo: string;
  businessName: string;
  headline: string;
  subheadline: string;
  sampleItems: VisualSampleItem[];
  motifs: [VisualMotif, VisualMotif, VisualMotif, VisualMotif];
  logoIcon: VisualMotif;
  palette: TemplateVisualPalette;
  fontFamily: string;
  buttonStyle: 'rounded' | 'pill' | 'square';
  headerStyle: 'standard' | 'minimal' | 'bold';
  footerStyle: 'simple' | 'detailed' | 'minimal';
  sectionLayout: 'grid' | 'list' | 'cards';
  spacing: 'compact' | 'comfortable' | 'spacious';
  background: string;
}

export const TEMPLATE_VISUAL_DISCLOSURE =
  'Sample business name, original typographic sample logo, licensed Pexels photography, copy and listing prices are design examples only. Replace all of them before publishing a real business site.';

const STYLE_PRESETS: Record<VisualStyleKey, Pick<TemplateVisual, 'fontFamily' | 'buttonStyle' | 'headerStyle' | 'footerStyle' | 'sectionLayout' | 'spacing' | 'background'>> = {
  luxury: {
    fontFamily: 'Cinzel, Georgia, serif',
    buttonStyle: 'pill',
    headerStyle: 'bold',
    footerStyle: 'detailed',
    sectionLayout: 'cards',
    spacing: 'spacious',
    background: '#0B0B10',
  },
  editorial: {
    fontFamily: 'Georgia, "Times New Roman", serif',
    buttonStyle: 'rounded',
    headerStyle: 'standard',
    footerStyle: 'simple',
    sectionLayout: 'cards',
    spacing: 'comfortable',
    background: '#100C0B',
  },
  clean: {
    fontFamily: 'Inter, system-ui, sans-serif',
    buttonStyle: 'rounded',
    headerStyle: 'minimal',
    footerStyle: 'simple',
    sectionLayout: 'grid',
    spacing: 'comfortable',
    background: '#0B1010',
  },
  technical: {
    fontFamily: 'Manrope, Inter, system-ui, sans-serif',
    buttonStyle: 'square',
    headerStyle: 'minimal',
    footerStyle: 'minimal',
    sectionLayout: 'grid',
    spacing: 'compact',
    background: '#080E16',
  },
  energetic: {
    fontFamily: '"Trebuchet MS", Inter, system-ui, sans-serif',
    buttonStyle: 'pill',
    headerStyle: 'bold',
    footerStyle: 'simple',
    sectionLayout: 'cards',
    spacing: 'comfortable',
    background: '#120A0A',
  },
};

interface VisualSpec {
  motifs: TemplateVisual['motifs'];
  logoIcon: VisualMotif;
  style: VisualStyleKey;
  from: string;
  to: string;
  highlight: string;
  headline: string;
  subheadline: string;
  items: [string, string, string, string][];
}

const SAMPLE_BUSINESS_NAMES: Record<string, string> = {
  'grocery-store': 'SAMPLE FRESH MART',
  supermarket: 'SAMPLE SUPERMART',
  'clothing-store': 'SAMPLE ETHNIC WEAR',
  'fashion-boutique': 'SAMPLE ATELIER',
  'mobile-store': 'SAMPLE MOBILE POINT',
  'electronics-store': 'SAMPLE TECH HOUSE',
  'medical-store': 'SAMPLE CARE PHARMACY',
  pharmacy: 'SAMPLE WELLNESS PHARMACY',
  'hospital-clinic': 'SAMPLE CITY CLINIC',
  restaurant: 'SAMPLE SPICE HOUSE',
  'cloud-kitchen': 'SAMPLE KITCHEN CO.',
  hotel: 'SAMPLE STAY HOTEL',
  bakery: 'SAMPLE BAKE HOUSE',
  'jewellery-store': 'SAMPLE GOLD ATELIER',
  'photography-studio': 'SAMPLE LIGHT STUDIO',
  'video-editing-studio': 'SAMPLE FRAME LAB',
  'wedding-photography': 'SAMPLE WEDDING STORIES',
  'event-management': 'SAMPLE EVENT STUDIO',
  'real-estate': 'SAMPLE HOMES',
  'automobile-showroom': 'SAMPLE MOTORS',
  'bike-garage': 'SAMPLE RIDE GARAGE',
  'beauty-salon': 'SAMPLE STYLE SALON',
  'spa-wellness': 'SAMPLE CALM SPA',
  'gym-fitness': 'SAMPLE STRENGTH CLUB',
  'education-coaching': 'SAMPLE LEARNING CENTRE',
  'travel-agency': 'SAMPLE HOLIDAY DESK',
  'furniture-store': 'SAMPLE WOOD WORKS',
  'interior-design': 'SAMPLE SPACE STUDIO',
  'hardware-store': 'SAMPLE TOOL DEPOT',
  'pet-store': 'SAMPLE PET CARE',
  'organic-farming': 'SAMPLE ORGANIC FIELDS',
  'dairy-business': 'SAMPLE DAIRY FARM',
  'florist-gift-store': 'SAMPLE BLOOM SHOP',
  'legal-financial': 'SAMPLE ADVISORY',
  'digital-marketing': 'SAMPLE GROWTH LAB',
  'custom-business': 'SAMPLE BUSINESS HUB',
  'laundry-dry-cleaning': 'SAMPLE LAUNDRY EXPRESS',
  'pet-grooming': 'SAMPLE PET GROOMING',
  'car-wash-detailing': 'SAMPLE AUTO DETAIL',
  'interior-design-studio': 'SAMPLE INTERIOR STUDIO',
  'architecture-firm': 'SAMPLE ARCHITECTS',
  'event-planning': 'SAMPLE EVENTS',
  'catering-service': 'SAMPLE CATERERS',
  'food-truck': 'SAMPLE FOOD TRUCK',
  'ice-cream-parlour': 'SAMPLE CREAMERY',
  'sweet-shop': 'SAMPLE MITHAI HOUSE',
  'tea-stall': 'SAMPLE CHAI BAR',
  'juice-bar': 'SAMPLE JUICE BAR',
  'coffee-shop': 'SAMPLE COFFEE ROASTERS',
};

function item(name: string, description: string, price: string, category: string): VisualSampleItem {
  return { name, description, price, category };
}

function makeVisual(templateId: string, spec: VisualSpec): TemplateVisual {
  const template = TEMPLATES_DATA.find((entry) => entry.id === templateId);
  const base = `/templates/${templateId}`;
  return {
    hero: `${base}/hero.jpg`,
    gallery: [`${base}/gallery-1.jpg`, `${base}/gallery-2.jpg`, `${base}/gallery-3.jpg`],
    logo: `${base}/logo.svg`,
    businessName: SAMPLE_BUSINESS_NAMES[templateId] || `SAMPLE ${template?.category || 'BUSINESS'}`.toUpperCase(),
    headline: spec.headline,
    subheadline: spec.subheadline,
    sampleItems: spec.items.map(([name, description, price, category]) => item(name, description, price, category)),
    motifs: spec.motifs,
    logoIcon: spec.logoIcon,
    palette: {
      from: spec.from,
      to: spec.to,
      accent: template?.accent_color || '#D4AF37',
      highlight: spec.highlight,
    },
    ...STYLE_PRESETS[spec.style],
  };
}

const SPECS: Record<string, VisualSpec> = {
  'grocery-store': {
    motifs: ['groceryBasket', 'farm', 'supermarketShelves', 'dairy'],
    logoIcon: 'groceryBasket', style: 'clean', from: '#0B2E1D', to: '#123F2A', highlight: '#8FD49A',
    headline: 'Everyday essentials, beautifully arranged',
    subheadline: 'A sample neighbourhood kirana storefront with fresh produce, staples and enquiry-ready catalogue pages.',
    items: [
      ['Organic Staples Basket', 'Sample rice, pulses and millet bundle.', '₹1,249', 'Staples'],
      ['Fresh Produce Box', 'Sample seasonal fruit and vegetable box.', '₹699', 'Fresh'],
      ['Daily Dairy Pack', 'Sample milk, curd and paneer set.', '₹420', 'Dairy'],
    ],
  },
  supermarket: {
    motifs: ['supermarketShelves', 'groceryBasket', 'farm', 'dairy'],
    logoIcon: 'supermarketShelves', style: 'clean', from: '#082A1C', to: '#0F3B27', highlight: '#7FD39A',
    headline: 'A complete hypermarket, clearly organised',
    subheadline: 'A sample high-volume supermarket layout with departments, products and enquiry-ready pages.',
    items: [
      ['Bulk Grain Combo', 'Sample family-size staples selection.', '₹1,899', 'Staples'],
      ['Household Essentials Kit', 'Sample cleaning and personal-care bundle.', '₹1,149', 'Household'],
      ['Fresh Fruit Box', 'Sample seasonal fruit assortment.', '₹799', 'Fresh'],
    ],
  },
  'clothing-store': {
    motifs: ['apparel', 'couture', 'apparel', 'apparel'],
    logoIcon: 'apparel', style: 'editorial', from: '#3A1024', to: '#5A1B35', highlight: '#F0A6C1',
    headline: 'Festive and everyday collections',
    subheadline: 'A sample apparel catalogue with size and colour choices, galleries and enquiry prompts.',
    items: [
      ['Festive Kurta Set', 'Sample ethnic wear listing with fabric notes.', '₹1,899', 'Ethnic Wear'],
      ['Everywhere Denim Jacket', 'Sample casual layer with size options.', '₹2,499', 'Casuals'],
      ['Occasion Saree', 'Sample festive collection entry.', '₹3,299', 'Occasion'],
    ],
  },
  'fashion-boutique': {
    motifs: ['couture', 'apparel', 'jewellery', 'couture'],
    logoIcon: 'couture', style: 'luxury', from: '#3D102D', to: '#651A44', highlight: '#F0B6D0',
    headline: 'Silk, couture and quiet confidence',
    subheadline: 'A sample boutique showcase with lookbooks, product pages and quote enquiry forms.',
    items: [
      ['Designer Silk Saree', 'Sample couture drape with blouse option.', '₹6,499', 'Silk'],
      ['Couture Blouse Set', 'Sample made-to-order blouse pairing.', '₹1,799', 'Couture'],
      ['Boutique Accessory Edit', 'Sample styling accessories selection.', '₹1,299', 'Accessories'],
    ],
  },
  'mobile-store': {
    motifs: ['mobile', 'electronics', 'mobile', 'electronics'],
    logoIcon: 'mobile', style: 'technical', from: '#071C3A', to: '#0C2E5C', highlight: '#7FC4FF',
    headline: 'The latest gadgets, made easy to browse',
    subheadline: 'A sample mobile and accessory catalogue with model categories and enquiry prompts.',
    items: [
      ['Everyday 5G Phone', 'Sample handset listing with specification fields.', '₹18,999', 'Phones'],
      ['Compact Power Bank', 'Sample portable charger with capacity options.', '₹1,799', 'Accessories'],
      ['Case & Cable Kit', 'Sample everyday protection bundle.', '₹899', 'Accessories'],
    ],
  },
  'electronics-store': {
    motifs: ['electronics', 'mobile', 'electronics', 'electronics'],
    logoIcon: 'electronics', style: 'technical', from: '#062636', to: '#0B3D54', highlight: '#75D7EA',
    headline: 'Home technology, simply presented',
    subheadline: 'A sample electronics catalogue with specification fields, categories and enquiry forms.',
    items: [
      ['Wireless Headphones', 'Sample audio product with colour options.', '₹4,999', 'Audio'],
      ['Smart Home Speaker', 'Sample home device with room suggestions.', '₹3,499', 'Smart Home'],
      ['Kitchen Appliance Pick', 'Sample appliance listing with feature notes.', '₹8,999', 'Appliances'],
    ],
  },
  'medical-store': {
    motifs: ['pharmacy', 'pharmacy', 'clinic', 'pharmacy'],
    logoIcon: 'pharmacy', style: 'clean', from: '#062D2A', to: '#0A403B', highlight: '#75D8C8',
    headline: 'Essential care, organised with clarity',
    subheadline: 'A sample pharmacy catalogue with product categories and enquiry forms.',
    items: [
      ['Daily Wellness Kit', 'Sample vitamins and personal-care bundle.', '₹1,499', 'Wellness'],
      ['Surgical Essentials Pack', 'Sample first-aid and dressing supplies.', '₹899', 'Essentials'],
      ['Care Enquiry List', 'Sample enquiry-ready product checklist.', 'From ₹299', 'Enquiry'],
    ],
  },
  pharmacy: {
    motifs: ['pharmacy', 'spa', 'pharmacy', 'clinic'],
    logoIcon: 'pharmacy', style: 'clean', from: '#07312F', to: '#0B4741', highlight: '#7FE0CE',
    headline: 'Carefully curated wellness and pharmacy',
    subheadline: 'A sample pharmacy and wellness storefront with clean categories and enquiry pages.',
    items: [
      ['Multivitamin Pack', 'Sample daily supplement selection.', '₹1,199', 'Supplements'],
      ['Skin-Care Essentials', 'Sample personal-care bundle.', '₹1,649', 'Personal Care'],
      ['Health Check Bundle', 'Sample enquiry package for wellness products.', '₹2,199', 'Wellness'],
    ],
  },
  'hospital-clinic': {
    motifs: ['clinic', 'clinic', 'office', 'pharmacy'],
    logoIcon: 'clinic', style: 'clean', from: '#062A46', to: '#0B3F64', highlight: '#79C6F2',
    headline: 'Modern care, clearly explained',
    subheadline: 'A sample clinic website with services, consultation notes and enquiry pages.',
    items: [
      ['General Consultation', 'Sample consultation service listing.', '₹599', 'Consultation'],
      ['Health Check Package', 'Sample preventive check-up bundle.', '₹2,499', 'Packages'],
      ['Diagnostic Screening', 'Sample diagnostics enquiry listing.', '₹1,299', 'Diagnostics'],
    ],
  },
  restaurant: {
    motifs: ['food', 'food', 'hotel', 'food'],
    logoIcon: 'food', style: 'editorial', from: '#3B1708', to: '#65270E', highlight: '#F3A85D',
    headline: 'A menu worth gathering around',
    subheadline: 'A sample restaurant website with biryani, dishes, interiors and a menu-first layout.',
    items: [
      ['Chicken Biryani', 'Sample signature rice and curry plate.', '₹549', 'Signature'],
      ['Chef Special Thali', 'Sample regional platter with accompaniments.', '₹499', 'Thali'],
      ['House Dessert', 'Sample dessert entry for the menu grid.', '₹249', 'Desserts'],
    ],
  },
  'cloud-kitchen': {
    motifs: ['kitchen', 'food', 'kitchen', 'kitchen'],
    logoIcon: 'kitchen', style: 'energetic', from: '#3A1308', to: '#68210E', highlight: '#F59A5B',
    headline: 'Freshly packed, ready to deliver',
    subheadline: 'A sample delivery-kitchen layout with meal boxes, packing counts and menu enquiries.',
    items: [
      ['Signature Meal Box', 'Sample chef-prepared takeaway meal.', '₹399', 'Meals'],
      ['Family Combo Pack', 'Sample multi-serving family bundle.', '₹1,199', 'Combos'],
      ['Dessert Add-On', 'Sample sweet finish for the order.', '₹199', 'Add-ons'],
    ],
  },
  hotel: {
    motifs: ['hotel', 'interior', 'hotel', 'food'],
    logoIcon: 'hotel', style: 'luxury', from: '#3B1D0A', to: '#663315', highlight: '#EFC083',
    headline: 'A stay that feels considered',
    subheadline: 'A sample hospitality site with rooms, suites, facilities and enquiry pages.',
    items: [
      ['Deluxe Room', 'Sample room listing with occupancy notes.', '₹4,200 / night', 'Rooms'],
      ['Family Suite', 'Sample suite for longer stays.', '₹7,800 / night', 'Suites'],
      ['Meeting Hall', 'Sample event space with capacity information.', '₹12,000 / day', 'Facilities'],
    ],
  },
  bakery: {
    motifs: ['bakery', 'food', 'bakery', 'bakery'],
    logoIcon: 'bakery', style: 'editorial', from: '#40182C', to: '#6A2840', highlight: '#F2B0C6',
    headline: 'Baked fresh, displayed beautifully',
    subheadline: 'A sample bakery website with breads, pastries and a warm product gallery.',
    items: [
      ['Artisan Bread Loaf', 'Sample hand-shaped bread with crust notes.', '₹349', 'Bread'],
      ['Butter Croissant', 'Sample laminated pastry listing.', '₹189', 'Pastry'],
      ['Celebration Cake', 'Sample custom cake enquiry listing.', '₹1,899', 'Cakes'],
    ],
  },
  'jewellery-store': {
    motifs: ['jewellery', 'couture', 'jewellery', 'jewellery'],
    logoIcon: 'jewellery', style: 'luxury', from: '#3B2F0B', to: '#675316', highlight: '#F2D786',
    headline: 'Heirloom pieces, presented with care',
    subheadline: 'A sample jewellery atelier with gold, diamonds and a premium product gallery.',
    items: [
      ['Gold Necklace Set', 'Sample traditional necklace and earring pairing.', '₹42,999', 'Gold'],
      ['Diamond Ring Edit', 'Sample solitaire ring selection.', '₹28,999', 'Diamonds'],
      ['Temple Jewellery Piece', 'Sample heritage-inspired statement piece.', '₹36,499', 'Heritage'],
    ],
  },
  'photography-studio': {
    motifs: ['camera', 'wedding', 'camera', 'event'],
    logoIcon: 'camera', style: 'editorial', from: '#2C1E3F', to: '#493064', highlight: '#C9A8F0',
    headline: 'Portraits and stories, framed with light',
    subheadline: 'A sample photography portfolio with portraits, events, albums and package enquiries.',
    items: [
      ['Portrait Session', 'Sample studio portrait package.', '₹4,999', 'Portraits'],
      ['Event Coverage', 'Sample event photography package.', '₹12,999', 'Events'],
      ['Studio Portfolio Review', 'Sample gallery-first portfolio listing.', 'Free Enquiry', 'Portfolio'],
    ],
  },
  'video-editing-studio': {
    motifs: ['video', 'camera', 'video', 'office'],
    logoIcon: 'video', style: 'technical', from: '#241A3C', to: '#3B2A60', highlight: '#BCA8F0',
    headline: 'Creator portfolios that move',
    subheadline: 'A sample creator portfolio with editing, camera gear and content-day examples.',
    items: [
      ['Short-Form Edit', 'Sample reel and shorts editing package.', '₹2,499', 'Editing'],
      ['Brand Film Package', 'Sample long-form brand story listing.', '₹18,999', 'Films'],
      ['Content Day Coverage', 'Sample shoot-day planning entry.', '₹9,999', 'Production'],
    ],
  },
  'wedding-photography': {
    motifs: ['wedding', 'camera', 'wedding', 'jewellery'],
    logoIcon: 'wedding', style: 'luxury', from: '#3B2A0C', to: '#665018', highlight: '#F0D18A',
    headline: 'Wedding moments, kept close',
    subheadline: 'A sample wedding photography site with candid moments, decor and album examples.',
    items: [
      ['Wedding Day Coverage', 'Sample full-day wedding photography package.', '₹24,999', 'Wedding'],
      ['Pre-Wedding Portrait', 'Sample portrait session listing.', '₹7,999', 'Portrait'],
      ['Album & Print Set', 'Sample heirloom album enquiry.', '₹5,499', 'Prints'],
    ],
  },
  'event-management': {
    motifs: ['event', 'wedding', 'event', 'florist'],
    logoIcon: 'event', style: 'luxury', from: '#3E2406', to: '#6B420F', highlight: '#F2B95E',
    headline: 'Celebrations and conferences, handled end to end',
    subheadline: 'A sample event-management site with stage decor, banquets and corporate setups.',
    items: [
      ['Wedding Decor Plan', 'Sample floral and stage styling package.', '₹49,999', 'Weddings'],
      ['Corporate Event Setup', 'Sample conference staging listing.', '₹35,999', 'Corporate'],
      ['Banquet Styling', 'Sample table and lighting package.', '₹18,999', 'Banquets'],
    ],
  },
  'real-estate': {
    motifs: ['property', 'interior', 'property', 'office'],
    logoIcon: 'property', style: 'luxury', from: '#071F3A', to: '#0D3459', highlight: '#75BDF0',
    headline: 'Homes and spaces, shown at their best',
    subheadline: 'A sample property site with villas, apartment interiors and consultation pages.',
    items: [
      ['Luxury Villa Tour', 'Sample premium property listing.', 'Price on request', 'Villas'],
      ['Apartment Interior', 'Sample urban apartment walkthrough.', 'Price on request', 'Apartments'],
      ['Property Consultation', 'Sample buyer-enquiry listing.', 'Free Enquiry', 'Consultation'],
    ],
  },
  'automobile-showroom': {
    motifs: ['auto', 'auto', 'office', 'auto'],
    logoIcon: 'auto', style: 'technical', from: '#36090B', to: '#5E1318', highlight: '#EF8A8A',
    headline: 'Premium motors, presented properly',
    subheadline: 'A sample automobile showroom with luxury cars, pre-owned stock and service enquiries.',
    items: [
      ['Luxury Sedan Display', 'Sample premium sedan listing.', 'Price on request', 'Sedans'],
      ['Pre-Owned SUV', 'Sample inspected pre-owned vehicle.', 'Price on request', 'Pre-Owned'],
      ['Car Care Package', 'Sample service and detailing enquiry.', '₹3,499', 'Services'],
    ],
  },
  'bike-garage': {
    motifs: ['bike', 'hardware', 'bike', 'apparel'],
    logoIcon: 'bike', style: 'energetic', from: '#3A1208', to: '#67230F', highlight: '#F28A5D',
    headline: 'Superbikes, serviced with precision',
    subheadline: 'A sample superbike garage with service, custom-build and riding-gear pages.',
    items: [
      ['Performance Service', 'Sample bike servicing package.', '₹2,999', 'Service'],
      ['Custom Build Consultation', 'Sample modification enquiry listing.', '₹1,499', 'Custom'],
      ['Riding Gear Set', 'Sample helmet and gloves bundle.', '₹6,499', 'Gear'],
    ],
  },
  'beauty-salon': {
    motifs: ['salon', 'spa', 'salon', 'salon'],
    logoIcon: 'salon', style: 'luxury', from: '#37103F', to: '#5D1B68', highlight: '#E6A7F0',
    headline: 'Your style, expertly finished',
    subheadline: 'A sample unisex salon with interiors, hairstyles, makeup and service enquiries.',
    items: [
      ['Hair Cut & Style', 'Sample hair service listing.', '₹1,199', 'Hair'],
      ['Makeover Session', 'Sample event-ready makeover package.', '₹2,999', 'Makeup'],
      ['Beauty Care Package', 'Sample bundled salon services.', '₹3,499', 'Packages'],
    ],
  },
  'spa-wellness': {
    motifs: ['spa', 'salon', 'spa', 'farm'],
    logoIcon: 'spa', style: 'luxury', from: '#2E1042', to: '#48196A', highlight: '#C6A5EC',
    headline: 'A quieter kind of care',
    subheadline: 'A sample ayurvedic spa with treatment rooms, herbal oils and retreat packages.',
    items: [
      ['Signature Massage', 'Sample relaxation therapy listing.', '₹2,499', 'Therapy'],
      ['Herbal Oil Therapy', 'Sample warm-oil treatment package.', '₹3,199', 'Ayurveda'],
      ['Wellness Retreat Day', 'Sample full-day retreat enquiry.', '₹8,999', 'Retreat'],
    ],
  },
  'gym-fitness': {
    motifs: ['gym', 'gym', 'gym', 'apparel'],
    logoIcon: 'gym', style: 'energetic', from: '#3B0B0C', to: '#681316', highlight: '#F18484',
    headline: 'Stronger starts here',
    subheadline: 'A sample gym website with equipment, workout areas and membership enquiries.',
    items: [
      ['Strength Training Plan', 'Sample weights-based membership.', '₹2,499 / mo', 'Membership'],
      ['Cardio Membership', 'Sample cardio-access plan.', '₹1,999 / mo', 'Membership'],
      ['Personal Coaching Session', 'Sample one-to-one coaching listing.', '₹999', 'Coaching'],
    ],
  },
  'education-coaching': {
    motifs: ['education', 'office', 'education', 'education'],
    logoIcon: 'education', style: 'clean', from: '#062E2A', to: '#0A4740', highlight: '#76DCC9',
    headline: 'Focused learning, clearly structured',
    subheadline: 'A sample coaching institute with batches, study material and enquiry pages.',
    items: [
      ['IAS Foundation Course', 'Sample long-form course listing.', '₹24,999', 'Courses'],
      ['Weekend Batch', 'Sample weekend study option.', '₹8,999', 'Batches'],
      ['Study Material Set', 'Sample book and notes bundle.', '₹1,499', 'Material'],
    ],
  },
  'travel-agency': {
    motifs: ['travel', 'property', 'travel', 'farm'],
    logoIcon: 'travel', style: 'editorial', from: '#062C36', to: '#0B4657', highlight: '#7CD5DF',
    headline: 'Trips planned with care',
    subheadline: 'A sample travel agency with holidays, pilgrimages and destination galleries.',
    items: [
      ['Hill Retreat Package', 'Sample mountain holiday listing.', '₹12,999', 'Holidays'],
      ['Beach Holiday Plan', 'Sample coastal getaway package.', '₹16,999', 'Holidays'],
      ['Pilgrimage Tour', 'Sample curated pilgrimage enquiry.', '₹9,999', 'Pilgrimage'],
    ],
  },
  'furniture-store': {
    motifs: ['furniture', 'interior', 'furniture', 'hardware'],
    logoIcon: 'furniture', style: 'editorial', from: '#2B1B10', to: '#48301C', highlight: '#D3AC78',
    headline: 'Handcrafted wood for everyday living',
    subheadline: 'A sample furniture store with teak pieces, seating and bedroom collections.',
    items: [
      ['Teak Dining Table', 'Sample handcrafted dining piece.', '₹32,999', 'Dining'],
      ['Lounge Chair', 'Sample accent seating listing.', '₹14,999', 'Seating'],
      ['Bedroom Storage Set', 'Sample wardrobe and bedside pairing.', '₹26,999', 'Bedroom'],
    ],
  },
  'interior-design': {
    motifs: ['interior', 'furniture', 'interior', 'office'],
    logoIcon: 'interior', style: 'editorial', from: '#2B211A', to: '#49392D', highlight: '#D8B898',
    headline: 'Spaces designed around real life',
    subheadline: 'A sample interior-design site with modular rooms, kitchens and layout enquiries.',
    items: [
      ['Modular Living Room', 'Sample living-room design package.', '₹84,999', 'Living'],
      ['Kitchen Makeover', 'Sample modular kitchen listing.', '₹1,24,999', 'Kitchen'],
      ['3D Layout Consultation', 'Sample design consultation entry.', '₹4,999', 'Consultation'],
    ],
  },
  'hardware-store': {
    motifs: ['hardware', 'furniture', 'hardware', 'office'],
    logoIcon: 'hardware', style: 'technical', from: '#17232B', to: '#263A46', highlight: '#9FC1D2',
    headline: 'Tools and materials for every fix',
    subheadline: 'A sample hardware store with tools, paints, sanitary fittings and browse-ready categories.',
    items: [
      ['Power Tool Kit', 'Sample drill and driver bundle.', '₹8,499', 'Tools'],
      ['Paint & Primer Set', 'Sample interior paint selection.', '₹3,299', 'Paints'],
      ['Sanitary Fittings Pack', 'Sample bathroom fittings bundle.', '₹5,999', 'Sanitary'],
    ],
  },
  'pet-store': {
    motifs: ['pet', 'farm', 'pet', 'pet'],
    logoIcon: 'pet', style: 'energetic', from: '#3A2206', to: '#653B0D', highlight: '#F0B96A',
    headline: 'Everything for happier pets',
    subheadline: 'A sample pet store with supplies, grooming and care enquiries.',
    items: [
      ['Puppy Starter Kit', 'Sample food, bowl and toy bundle.', '₹2,199', 'Starter'],
      ['Grooming Session', 'Sample pet grooming service listing.', '₹999', 'Grooming'],
      ['Pet Care Bundle', 'Sample everyday care essentials.', '₹1,499', 'Care'],
    ],
  },
  'organic-farming': {
    motifs: ['farm', 'groceryBasket', 'dairy', 'farm'],
    logoIcon: 'farm', style: 'clean', from: '#12300A', to: '#204A13', highlight: '#9BDD7E',
    headline: 'Fresh from the field',
    subheadline: 'A sample organic farm site with harvest boxes, staples and produce galleries.',
    items: [
      ['Organic Staples Box', 'Sample grain and pulse selection.', '₹1,099', 'Staples'],
      ['Seasonal Harvest Basket', 'Sample farm-fresh produce box.', '₹799', 'Harvest'],
      ['Cold-Pressed Oil Pack', 'Sample small-batch oil listing.', '₹649', 'Oils'],
    ],
  },
  'dairy-business': {
    motifs: ['dairy', 'farm', 'dairy', 'kitchen'],
    logoIcon: 'dairy', style: 'clean', from: '#1E320B', to: '#324D13', highlight: '#B6DE7A',
    headline: 'Pure dairy, from farm to home',
    subheadline: 'A sample dairy business site with milk, curd, paneer and farm process pages.',
    items: [
      ['A2 Milk Pack', 'Sample daily milk listing.', '₹89 / L', 'Milk'],
      ['Fresh Curd Tub', 'Sample set-curd product.', '₹149', 'Curd'],
      ['Paneer & Ghee Set', 'Sample dairy bundle.', '₹649', 'Bundle'],
    ],
  },
  'florist-gift-store': {
    motifs: ['florist', 'gift', 'florist', 'wedding'],
    logoIcon: 'florist', style: 'editorial', from: '#3D0F2C', to: '#68184A', highlight: '#F2A3CF',
    headline: 'Flowers and gifts, thoughtfully arranged',
    subheadline: 'A sample florist and gift store with bouquets, wraps and celebration flowers.',
    items: [
      ['Signature Bouquet', 'Sample hand-tied flower arrangement.', '₹1,499', 'Bouquets'],
      ['Wedding Flower Set', 'Sample bridal and decor flowers.', '₹12,999', 'Weddings'],
      ['Gift Wrapping Add-On', 'Sample finishing service listing.', '₹199', 'Gifts'],
    ],
  },
  'legal-financial': {
    motifs: ['legal', 'office', 'legal', 'property'],
    logoIcon: 'legal', style: 'luxury', from: '#17232B', to: '#293B47', highlight: '#AEC3D1',
    headline: 'Clear advice, steady guidance',
    subheadline: 'A sample legal and financial advisory site with consultation and filing pages.',
    items: [
      ['Legal Consultation', 'Sample advisory session listing.', '₹1,999', 'Legal'],
      ['Tax Advisory Session', 'Sample tax planning enquiry.', '₹2,499', 'Tax'],
      ['Corporate Filing Package', 'Sample compliance package.', '₹7,999', 'Corporate'],
    ],
  },
  'digital-marketing': {
    motifs: ['marketing', 'video', 'marketing', 'office'],
    logoIcon: 'marketing', style: 'technical', from: '#211446', to: '#372168', highlight: '#B9A6F2',
    headline: 'Creative growth, measured honestly',
    subheadline: 'A sample creative studio with content, SEO readiness and campaign planning pages.',
    items: [
      ['Social Content Pack', 'Sample monthly content package.', '₹14,999', 'Content'],
      ['SEO Readiness Review', 'Sample technical SEO checklist.', '₹6,999', 'SEO'],
      ['Brand Campaign Plan', 'Sample campaign planning entry.', '₹24,999', 'Campaigns'],
    ],
  },
  'custom-business': {
    motifs: ['office', 'property', 'marketing', 'hardware'],
    logoIcon: 'office', style: 'clean', from: '#2A2113', to: '#463619', highlight: '#E0C58A',
    headline: 'A flexible site for complex businesses',
    subheadline: 'A sample multi-purpose business portal with service, branch and enquiry layouts.',
    items: [
      ['Multi-Branch Showcase', 'Sample branch and service directory.', 'Custom Enquiry', 'Showcase'],
      ['Service Catalogue Setup', 'Sample configurable service listing.', 'Custom Enquiry', 'Services'],
      ['Custom Enquiry Workflow', 'Sample enquiry-first page layout.', 'Free Enquiry', 'Enquiry'],
    ],
  },
  'laundry-dry-cleaning': {
    motifs: ['apparel', 'office', 'apparel', 'gift'],
    logoIcon: 'apparel', style: 'clean', from: '#0D2B52', to: '#184785', highlight: '#89C4FF',
    headline: 'Crisp garment care, clear service pricing',
    subheadline: 'A sample laundry and dry-cleaning site with rate cards, service zones and enquiry forms.',
    items: [
      ['Wash & Fold Load', 'Sample everyday garment wash service.', '₹149', 'Laundry'],
      ['Dry Clean Suit / Silk', 'Sample delicate garment care listing.', '₹299', 'Dry Clean'],
      ['Steam Press Bundle', 'Sample pressed-garment pack listing.', '₹199', 'Press'],
    ],
  },
  'pet-grooming': {
    motifs: ['pet', 'spa', 'pet', 'salon'],
    logoIcon: 'pet', style: 'clean', from: '#163621', to: '#255635', highlight: '#93DEAA',
    headline: 'Gentle grooming for happy pets',
    subheadline: 'A sample pet grooming studio layout with care packages, gallery and booking enquiry.',
    items: [
      ['Full Bath & Brush', 'Sample coat wash and coat tidy session.', '₹899', 'Grooming'],
      ['Coat Trim & Styling', 'Sample breed-friendly clip listing.', '₹1,299', 'Styling'],
      ['Nail & Ear Care', 'Sample gentle hygiene care add-on.', '₹399', 'Care'],
    ],
  },
  'car-wash-detailing': {
    motifs: ['auto', 'bike', 'auto', 'hardware'],
    logoIcon: 'auto', style: 'technical', from: '#0B2347', to: '#143C75', highlight: '#7FC2FF',
    headline: 'Showroom shine, transparent bays',
    subheadline: 'A sample car wash and detailing site with service bays, packages and booking enquiry.',
    items: [
      ['Exterior Foam Wash', 'Sample rinse and protective wax wash.', '₹499', 'Wash'],
      ['Interior Deep Detail', 'Sample upholstery clean and vacuum service.', '₹1,499', 'Interior'],
      ['Ceramic Coat Session', 'Sample surface shine package listing.', '₹4,999', 'Protection'],
    ],
  },
  'interior-design-studio': {
    motifs: ['interior', 'furniture', 'interior', 'property'],
    logoIcon: 'interior', style: 'editorial', from: '#2D211B', to: '#4B362C', highlight: '#E0C0AC',
    headline: 'Spaces tailored to how you live',
    subheadline: 'A sample interior design studio showcasing room transformations, mood boards and consultations.',
    items: [
      ['Living Space Concept', 'Sample room layout and lighting concept.', 'Custom Quote', 'Residential'],
      ['Kitchen Cabinetry Plan', 'Sample modular storage and finish board.', 'Custom Quote', 'Kitchen'],
      ['Site Styling Review', 'Sample finish and decor walkthrough.', '₹2,499', 'Consultation'],
    ],
  },
  'architecture-firm': {
    motifs: ['property', 'interior', 'office', 'property'],
    logoIcon: 'property', style: 'luxury', from: '#161E24', to: '#27343D', highlight: '#AFC4D1',
    headline: 'Form, climate and structure in balance',
    subheadline: 'A sample architectural firm layout highlighting built projects, plans and studio enquiries.',
    items: [
      ['Residential Residence', 'Sample home architecture concept study.', 'Custom Quote', 'Architecture'],
      ['Commercial Facade Plan', 'Sample workspace envelope and plan.', 'Custom Quote', 'Commercial'],
      ['Concept Site Study', 'Sample initial feasibility and zoning review.', 'Custom Quote', 'Planning'],
    ],
  },
  'event-planning': {
    motifs: ['event', 'wedding', 'florist', 'gift'],
    logoIcon: 'event', style: 'editorial', from: '#3B0F26', to: '#631940', highlight: '#F2A3CD',
    headline: 'Celebrations planned with clarity',
    subheadline: 'A sample event planner showcase with packages, venue gallery and enquiry forms.',
    items: [
      ['Milestone Decor Setup', 'Sample stage, lighting and floral plan.', '₹24,999', 'Decor'],
      ['Corporate Townhall Plan', 'Sample AV and seating coordination.', '₹39,999', 'Corporate'],
      ['Birthday Theme Pack', 'Sample celebration setup listing.', '₹14,999', 'Celebration'],
    ],
  },
  'catering-service': {
    motifs: ['food', 'kitchen', 'bakery', 'event'],
    logoIcon: 'food', style: 'energetic', from: '#40180B', to: '#692811', highlight: '#F5AF8E',
    headline: 'Generous menus for every gathering',
    subheadline: 'A sample catering business layout with sample menus, per-plate packages and enquiry forms.',
    items: [
      ['Festive Feast Menu', 'Sample multi-course regional menu.', '₹699 / plate', 'Full Menu'],
      ['Executive Lunch Box', 'Sample office meal pack listing.', '₹299 / box', 'Corporate'],
      ['Live Chaat Counter', 'Sample event counter service listing.', 'Custom Quote', 'Counters'],
    ],
  },
  'food-truck': {
    motifs: ['food', 'kitchen', 'food', 'bakery'],
    logoIcon: 'food', style: 'energetic', from: '#3E2006', to: '#663409', highlight: '#F5C484',
    headline: 'Fresh street plates, daily stops',
    subheadline: 'A sample food truck layout featuring quick-bite menus, stop schedules and event booking.',
    items: [
      ['Loaded Grill Wrap', 'Sample signature hot wrap.', '₹179', 'Wraps'],
      ['Crispy Fries Box', 'Sample seasoned snack bowl.', '₹129', 'Sides'],
      ['Event Truck Hire', 'Sample private popup enquiry listing.', 'Custom Quote', 'Bookings'],
    ],
  },
  'ice-cream-parlour': {
    motifs: ['bakery', 'dairy', 'food', 'gift'],
    logoIcon: 'bakery', style: 'editorial', from: '#3D0F24', to: '#66183D', highlight: '#F4A6CC',
    headline: 'Small-batch scoops and seasonal cones',
    subheadline: 'A sample ice cream parlour site with flavour boards, waffle cones and party tubs.',
    items: [
      ['Double Scoop Sundae', 'Sample seasonal ice cream pairing.', '₹229', 'Sundaes'],
      ['Belgian Chocolate Tub', 'Sample take-home 500ml tub.', '₹449', 'Takeaway'],
      ['Belgian Waffle Cone', 'Sample crisp cone with topping.', '₹189', 'Cones'],
    ],
  },
  'sweet-shop': {
    motifs: ['bakery', 'gift', 'dairy', 'food'],
    logoIcon: 'bakery', style: 'luxury', from: '#3D2405', to: '#663D09', highlight: '#F7CE7E',
    headline: 'Festive mithai crafted with pure ghee',
    subheadline: 'A sample sweet shop catalogue showcasing traditional sweets, gift boxes and festive hampers.',
    items: [
      ['Kaju Katli Gift Box', 'Sample assorted festive 500g box.', '₹649', 'Festival Boxes'],
      ['Motichoor Laddu Pack', 'Sample classic saffron laddu box.', '₹399', 'Classic Mithai'],
      ['Dry Fruit Hamper', 'Sample corporate gifting hamper.', '₹1,199', 'Gifting'],
    ],
  },
  'tea-stall': {
    motifs: ['bakery', 'food', 'dairy', 'kitchen'],
    logoIcon: 'kitchen', style: 'clean', from: '#2E1F19', to: '#4C3329', highlight: '#DEB8A8',
    headline: 'Warm kulhad chai and crisp snacks',
    subheadline: 'A sample tea stall and snack shop layout with daily brews, combos and bulk flasks.',
    items: [
      ['Masala Kulhad Chai', 'Sample spiced tea serving.', '₹35', 'Hot Chai'],
      ['Bun Maska & Chai Combo', 'Sample morning snack combo.', '₹85', 'Combos'],
      ['Office Chai Flask', 'Sample 1-litre hot flask listing.', '₹249', 'Group Orders'],
    ],
  },
  'juice-bar': {
    motifs: ['farm', 'groceryBasket', 'food', 'dairy'],
    logoIcon: 'farm', style: 'clean', from: '#0F361C', to: '#19572D', highlight: '#8CE0A7',
    headline: 'Cold-pressed fruit blends, served fresh',
    subheadline: 'A sample juice bar and smoothie cafe with seasonal drinks, bowls and combo packs.',
    items: [
      ['Citrus Ginger Cooler', 'Sample seasonal fresh-pressed blend.', '₹149', 'Fresh Juices'],
      ['Mango Berry Smoothie', 'Sample thick yogurt-fruit blend.', '₹199', 'Smoothies'],
      ['Seasonal Melon Pitcher', 'Sample group bottle listing.', '₹399', 'Bottles'],
    ],
  },
  'coffee-shop': {
    motifs: ['bakery', 'kitchen', 'food', 'office'],
    logoIcon: 'kitchen', style: 'editorial', from: '#241815', to: '#3D2823', highlight: '#DBB7AA',
    headline: 'Single-estate roasts and quiet tables',
    subheadline: 'A sample neighbourhood coffee shop showcasing espresso drinks, bakes and whole-bean bags.',
    items: [
      ['Cappuccino & Butter Croissant', 'Sample morning cafe pairing.', '₹279', 'Espresso Bar'],
      ['Iced Pour-Over Brew', 'Sample chilled black coffee.', '₹219', 'Cold Brew'],
      ['Whole Bean 250g Bag', 'Sample medium-roast Arabica pack.', '₹499', 'Coffee Beans'],
    ],
  },
};

export const TEMPLATE_VISUALS: Record<string, TemplateVisual> = Object.freeze(
  Object.fromEntries(Object.entries(SPECS).map(([id, spec]) => [id, makeVisual(id, spec)]))
);

export function getTemplateVisual(templateId: string): TemplateVisual {
  return TEMPLATE_VISUALS[templateId] || TEMPLATE_VISUALS['custom-business'];
}
