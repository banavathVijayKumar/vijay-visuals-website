// ============================================================================
// CineBharat — Premium Movie & Entertainment Portal (Master Catalogue & Demo Data)
// Standalone template SKU: portal-cinebharat-premium (₹8,999 One-Time)
// Strict honesty policy: Demo entries are explicitly marked as Demo Sample
// placeholders; real portals publish only customer-verified data.
// ============================================================================

export const CINEBHARAT_TEMPLATE_ID = 'cinebharat-premium';
export const CINEBHARAT_PLAN_CODE = 'portal-cinebharat-premium';
export const CINEBHARAT_BASE_PRICE_INR = 8999;

export interface CineBharatNavItem {
  id: string;
  label: string;
  section:
    | 'home'
    | 'latest'
    | 'trending'
    | 'top_rated'
    | 'reviews'
    | 'box_office'
    | 'upcoming'
    | 'ott'
    | 'news'
    | 'industry'
    | 'about'
    | 'contact'
    | 'advertise';
  industryFilter?: string;
}

export const CINEBHARAT_NAV_ITEMS: CineBharatNavItem[] = [
  { id: 'home', label: 'Home', section: 'home' },
  { id: 'latest', label: 'Latest Movies', section: 'latest' },
  { id: 'trending', label: 'Trending', section: 'trending' },
  { id: 'top_rated', label: 'Top Rated', section: 'top_rated' },
  { id: 'reviews', label: 'Movie Reviews', section: 'reviews' },
  { id: 'box_office', label: 'Box Office', section: 'box_office' },
  { id: 'upcoming', label: 'Upcoming Movies', section: 'upcoming' },
  { id: 'ott', label: 'OTT Releases', section: 'ott' },
  { id: 'news', label: 'Cinema News', section: 'news' },
  { id: 'tamil', label: 'Tamil', section: 'industry', industryFilter: 'Tamil' },
  { id: 'telugu', label: 'Telugu', section: 'industry', industryFilter: 'Telugu' },
  { id: 'hindi', label: 'Hindi', section: 'industry', industryFilter: 'Hindi' },
  { id: 'malayalam', label: 'Malayalam', section: 'industry', industryFilter: 'Malayalam' },
  { id: 'kannada', label: 'Kannada', section: 'industry', industryFilter: 'Kannada' },
  { id: 'marathi', label: 'Marathi', section: 'industry', industryFilter: 'Marathi' },
  { id: 'bengali', label: 'Bengali', section: 'industry', industryFilter: 'Bengali' },
  { id: 'punjabi', label: 'Punjabi', section: 'industry', industryFilter: 'Punjabi' },
  { id: 'regional', label: 'Regional', section: 'industry', industryFilter: 'Regional' },
  { id: 'about', label: 'About', section: 'about' },
  { id: 'contact', label: 'Contact', section: 'contact' },
  { id: 'advertise', label: 'Advertise', section: 'advertise' },
];

export const CINEBHARAT_INDUSTRIES = [
  'Telugu',
  'Tamil',
  'Hindi',
  'Malayalam',
  'Kannada',
  'Marathi',
  'Bengali',
  'Punjabi',
  'Regional',
] as const;

export const CINEBHARAT_NEWS_CATEGORIES = [
  'Breaking News',
  'Trailer Releases',
  'Teaser Launches',
  'Box Office Reports',
  'OTT Announcements',
  'Casting Updates',
  'Award Shows',
  'Celebrity Interviews',
] as const;

export const CINEBHARAT_RBAC_ROLES = [
  {
    key: 'super_admin',
    label: 'Super Admin',
    summary: 'Full access across portal configuration, RBAC team assignments, billing status, backups, and publishing.',
  },
  {
    key: 'admin',
    label: 'Admin',
    summary: 'Manages website editor settings, movies, box office, OTT, news, moderation, ads, and backups.',
  },
  {
    key: 'editor',
    label: 'Editor',
    summary: 'Curates homepage sections, edits movies/reviews/news, and moderates user comments.',
  },
  {
    key: 'movie_reviewer',
    label: 'Movie Reviewer',
    summary: 'Authors 0–10 critic reviews, pros/cons breakdowns, verdicts, and spoiler-tagged notes.',
  },
  {
    key: 'news_writer',
    label: 'News Writer',
    summary: 'Publishes articles across Breaking News, Trailers, OTT Updates, Casting, and Interviews.',
  },
  {
    key: 'advertiser',
    label: 'Advertiser',
    summary: 'Creates and manages clearly labelled Sponsored campaigns, AdSense slot settings, and ad enquiries.',
  },
  {
    key: 'registered_user',
    label: 'Registered User',
    summary: 'Submits moderated reviews/ratings, maintains Watchlist & Favourites, OTT reminders, and newsletter consent.',
  },
] as const;

export const CINEBHARAT_INCLUDED_FEATURES = [
  'Complete responsive CineBharat Movie & Entertainment Portal storefront & CMS',
  'Zero-code Visual Editor with 10-step guided setup wizard & revision undo history',
  'Custom Logo, Favicon, Colors, Dark/Light modes, Section toggles & Live Draft Preview',
  'Custom Domain setup, Automatic SSL guidance & Published Site Health Checks',
  'Full Movie Database across 9 Indian cinema categories + search & multi-filter',
  '0–10 Critic & Audience Review Engine with spoiler alerts & moderation queue',
  'Source-attributed Box Office Tracker (enforces Source URL + Reported Date)',
  'Upcoming Releases Calendar & Verified OTT Streaming Tracker',
  'Cinema News CMS (8 editorial categories), AdSense/Ad Slots & 7-Role Admin RBAC',
  'SHA-256 Backups & Restore, Dynamic XML Sitemap & Dedicated Customer Help Centre',
];

export const CINEBHARAT_NOT_INCLUDED = [
  'Paid domain registration fees, annual renewals, or external DNS transfer costs',
  'Custom bespoke feature coding outside the built-in CineBharat CMS & Theme Editor',
  'Paid third-party external API subscriptions (TMDB/IMDb/Box Office feeds)',
  'Automated unlicensed scraping of copyrighted movie data, images, or OTT links',
  'Paid Google Ads / Meta Ads marketing spend or SEO backlink campaigns',
  'Guarantee of Google AdSense publisher approval (depends on your domain/content)',
  'Pre-populated paid live cinema data feeds (customers control their own verified data)',
  'Custom native iOS / Android store builds (portal runs as a responsive web platform)',
  'Manual full-time human content editorial staffing by Vijay Visuals',
  'Live real-money gateway charges prior to Owner verification & compliance approval',
];

export const CINEBHARAT_FAQS = [
  {
    q: 'Does CineBharat ₹8,999 cover a one-time payment or recurring subscription?',
    a: 'It is a single ₹8,999 one-time template licence (plus applicable GST if Vijay Visuals is GST-registered). It provisions your dedicated CineBharat portal workspace in VIJAY VISUALS without charging recurring monthly fees for the template licence itself.',
  },
  {
    q: 'Can I customize the brand name, logo, colors, navigation, and homepage without coding?',
    a: 'Yes. Immediately after purchase, our 10-Step Guided Setup Wizard and Visual Customizer let you edit portal branding, hero banners, typography, section visibility, custom CSS overrides, and navigation items with full revision undo.',
  },
  {
    q: 'How are Box Office numbers, OTT dates, and Ratings kept credible?',
    a: 'Your live portal never invents fake numbers. Box Office updates require a valid Source URL and Reported Date (or display "Data Not Available"). OTT releases display verified platform links, and Reviews enforce duplicate & moderation guards.',
  },
  {
    q: 'Are multiple Indian cinema languages supported?',
    a: 'Yes — Telugu, Tamil, Hindi, Malayalam, Kannada, Marathi, Bengali, Punjabi, and Pan-Indian/Regional cinema all have dedicated filterable tabs and taxonomy support.',
  },
  {
    q: 'Can my editorial team log in with restricted permissions?',
    a: 'Yes. CineBharat includes 7 distinct RBAC roles: Super Admin, Admin, Editor, Movie Reviewer, News Writer, Advertiser, and Registered User.',
  },
  {
    q: 'Will my portal ever show Vijay Visuals branding or clothing e-commerce carts?',
    a: 'No. Your published CineBharat portal runs completely white-labelled under your own cinema brand, subdomain/custom domain, SEO metadata, and XML sitemap.',
  },
  {
    q: 'Can I preview changes safely and restore backups if something breaks?',
    a: 'Yes. You can save and preview drafts before publishing live, inspect real Health Diagnostics, and create/restore SHA-256 verified JSON backups of your entire portal.',
  },
  {
    q: 'Are there any domain, API, or refund terms I should know before purchasing?',
    a: 'Custom domain fees and third-party API keys are separate. Purchases follow the VIJAY VISUALS Cancellation & Refund Policy before gateway capture.',
  },
];

function makePosterDataUri(title: string, subtitle: string, accent: string, bg: string): string {
  const safeTitle = title.replace(/[<>&"]/g, '');
  const safeSub = subtitle.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="560" viewBox="0 0 400 560">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="#09090b"/>
    </linearGradient>
  </defs>
  <rect width="400" height="560" fill="url(#g)"/>
  <circle cx="320" cy="110" r="95" fill="${accent}" fill-opacity="0.18"/>
  <rect x="24" y="24" width="352" height="512" rx="18" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="2"/>
  <rect x="36" y="42" width="142" height="24" rx="12" fill="${accent}" fill-opacity="0.22"/>
  <text x="107" y="58" text-anchor="middle" fill="${accent}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" letter-spacing="1.2">DEMO SAMPLE</text>
  <text x="200" y="275" text-anchor="middle" fill="#ffffff" font-family="Georgia, serif" font-size="30" font-weight="700">${safeTitle}</text>
  <text x="200" y="314" text-anchor="middle" fill="${accent}" font-family="system-ui, sans-serif" font-size="14" font-weight="600">${safeSub}</text>
  <text x="200" y="502" text-anchor="middle" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="11">CineBharat Editorial Poster Frame</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface DemoMovieItem {
  id: number;
  slug: string;
  title: string;
  tagline: string;
  synopsis: string;
  industry: string;
  genres: string[];
  releaseDate: string;
  releaseYear: number;
  runtimeMinutes: number;
  certificate: string;
  language: string;
  director: string;
  cast: string[];
  criticRating: number | null;
  verdict: string;
  statusTag: 'now_playing' | 'latest' | 'trending' | 'top_rated' | 'upcoming' | 'ott';
  ottPlatform: string;
  ottReleaseDate: string;
  ottVerifiedUrl: string;
  boxOfficeIndiaNet: string;
  boxOfficeWorldwide: string;
  boxOfficeSourceUrl: string;
  boxOfficeReportedDate: string;
  posterUrl: string;
  pros: string[];
  cons: string[];
}

export interface DemoNewsItem {
  id: number;
  slug: string;
  category: string;
  title: string;
  summary: string;
  authorName: string;
  publishedAt: string;
  tags: string[];
}

export const CINEBHARAT_DEMO_MOVIES: DemoMovieItem[] = [
  {
    id: 1,
    slug: 'kalinga-chronicles-demo',
    title: 'Kalinga Chronicles',
    tagline: 'Sample Historical Epic — Illustrative Preview Entry',
    synopsis: 'Illustrative demo synopsis showcasing a multi-lingual South Indian period action drama with IMAX score breakdown and cast database.',
    industry: 'Telugu',
    genres: ['Action', 'Historical Drama'],
    releaseDate: '2026-11-14',
    releaseYear: 2026,
    runtimeMinutes: 162,
    certificate: 'UA',
    language: 'Telugu, Hindi, Tamil',
    director: 'Arjun Dev (Sample)',
    cast: ['Siddharth Rao (Sample)', 'Meenakshi Varma (Sample)', 'Prakash Menon (Sample)'],
    criticRating: 8.6,
    verdict: 'Sample Blockbuster Layout',
    statusTag: 'trending',
    ottPlatform: 'Prime Video (Demo Schedule)',
    ottReleaseDate: '2027-01-09',
    ottVerifiedUrl: '',
    boxOfficeIndiaNet: 'Data Not Available (Demo Sample)',
    boxOfficeWorldwide: 'Data Not Available (Demo Sample)',
    boxOfficeSourceUrl: '',
    boxOfficeReportedDate: '',
    posterUrl: makePosterDataUri('Kalinga Chronicles', 'TELUGU · HISTORICAL ACTION', '#D4AF37', '#27140d'),
    pros: ['Illustrative immersive sound design slot', 'Sample technical cinematography card', 'Regional dubbed metadata display'],
    cons: ['Sample pacing note (Second half)', 'Replace with verified critic points'],
  },
  {
    id: 2,
    slug: 'madras-midnight-demo',
    title: 'Madras Midnight',
    tagline: 'Sample Neo-Noir Thriller — Illustrative Preview Entry',
    synopsis: 'Illustrative demo entry highlighting Tamil neo-noir mystery storytelling, review pros/cons cards, and verified OTT tracking fields.',
    industry: 'Tamil',
    genres: ['Thriller', 'Mystery'],
    releaseDate: '2026-10-25',
    releaseYear: 2026,
    runtimeMinutes: 139,
    certificate: 'U/A 16+',
    language: 'Tamil, Telugu',
    director: 'Karthik Subramanian (Sample)',
    cast: ['Vikramaditya S (Sample)', 'Nithya K (Sample)'],
    criticRating: 8.9,
    verdict: 'Sample Top Rated Pick',
    statusTag: 'top_rated',
    ottPlatform: 'Netflix (Demo Schedule)',
    ottReleaseDate: '2026-12-18',
    ottVerifiedUrl: '',
    boxOfficeIndiaNet: 'Data Not Available (Demo Sample)',
    boxOfficeWorldwide: 'Data Not Available (Demo Sample)',
    boxOfficeSourceUrl: '',
    boxOfficeReportedDate: '',
    posterUrl: makePosterDataUri('Madras Midnight', 'TAMIL · NEO-NOIR THRILLER', '#C62828', '#14111b'),
    pros: ['Sample screenplay & tension indicator', 'Structured critic scoring preview'],
    cons: ['Demo entry — no real release data'],
  },
  {
    id: 3,
    slug: 'bombay-monsoon-demo',
    title: 'Bombay Monsoon',
    tagline: 'Sample Musical Romance — Illustrative Preview Entry',
    synopsis: 'Demo Bollywood musical drama demonstrating OST album metadata, audience reactions, and weekend tracker templates.',
    industry: 'Hindi',
    genres: ['Drama', 'Musical'],
    releaseDate: '2026-11-28',
    releaseYear: 2026,
    runtimeMinutes: 146,
    certificate: 'U',
    language: 'Hindi',
    director: 'Rohan Malhotra (Sample)',
    cast: ['Kabir Kapoor (Sample)', 'Tara Deshmukh (Sample)'],
    criticRating: 7.8,
    verdict: 'Sample Critics Choice',
    statusTag: 'latest',
    ottPlatform: 'JioHotstar (Demo Schedule)',
    ottReleaseDate: '2027-01-23',
    ottVerifiedUrl: '',
    boxOfficeIndiaNet: 'Data Not Available (Demo Sample)',
    boxOfficeWorldwide: 'Data Not Available (Demo Sample)',
    boxOfficeSourceUrl: '',
    boxOfficeReportedDate: '',
    posterUrl: makePosterDataUri('Bombay Monsoon', 'HINDI · MUSICAL DRAMA', '#D4AF37', '#181426'),
    pros: ['Sample soundtrack & cast layout', 'Clean mobile-first synopsis card'],
    cons: ['Placeholder demo entry'],
  },
  {
    id: 4,
    slug: 'kochi-harbour-demo',
    title: 'Kochi Harbour',
    tagline: 'Sample Crime Investigative Drama — Illustrative Preview Entry',
    synopsis: 'Illustrative Mollywood investigative thriller showing critic rating scale (0–10) and OTT verified link structure.',
    industry: 'Malayalam',
    genres: ['Crime', 'Drama'],
    releaseDate: '2026-11-08',
    releaseYear: 2026,
    runtimeMinutes: 134,
    certificate: 'UA',
    language: 'Malayalam',
    director: 'Anwar Rasheed (Sample)',
    cast: ['Fahadh N (Sample)', 'Parvathy M (Sample)'],
    criticRating: 9.1,
    verdict: 'Sample Acclaimed Feature',
    statusTag: 'ott',
    ottPlatform: 'SonyLIV (Demo Schedule)',
    ottReleaseDate: '2026-12-12',
    ottVerifiedUrl: '',
    boxOfficeIndiaNet: 'Data Not Available (Demo Sample)',
    boxOfficeWorldwide: 'Data Not Available (Demo Sample)',
    boxOfficeSourceUrl: '',
    boxOfficeReportedDate: '',
    posterUrl: makePosterDataUri('Kochi Harbour', 'MALAYALAM · CRIME DRAMA', '#38bdf8', '#0c1c26'),
    pros: ['Sample 0-10 critic benchmark', 'Supports OTT reminder toggle'],
    cons: ['Illustrative demo preview item'],
  },
  {
    id: 5,
    slug: 'sahyadri-rise-demo',
    title: 'Sahyadri Rise',
    tagline: 'Sample Upcoming Pan-India Release — Illustrative Preview',
    synopsis: 'Upcoming slate template featuring Kannada & Marathi bilingual adventure metadata, trailer embed frame, and release calendar.',
    industry: 'Kannada',
    genres: ['Adventure', 'Action'],
    releaseDate: '2027-02-14',
    releaseYear: 2027,
    runtimeMinutes: 155,
    certificate: 'Pending Certification',
    language: 'Kannada, Marathi, Hindi',
    director: 'Pavan Shetty (Sample)',
    cast: ['Rishabh Rao (Sample)', 'Aditi Kulkarni (Sample)'],
    criticRating: null,
    verdict: 'Upcoming Release',
    statusTag: 'upcoming',
    ottPlatform: 'Not Announced',
    ottReleaseDate: '',
    ottVerifiedUrl: '',
    boxOfficeIndiaNet: 'Data Not Available (Demo Sample)',
    boxOfficeWorldwide: 'Data Not Available (Demo Sample)',
    boxOfficeSourceUrl: '',
    boxOfficeReportedDate: '',
    posterUrl: makePosterDataUri('Sahyadri Rise', 'KANNADA · UPCOMING 2027', '#f59e0b', '#1b1710'),
    pros: ['Release countdown calendar badge', 'Pre-release Buzz & Reminder toggle'],
    cons: ['Not yet reviewed (Upcoming)'],
  },
  {
    id: 6,
    slug: 'puneri-notes-demo',
    title: 'Puneri Notes',
    tagline: 'Sample Marathi & Regional Spotlight',
    synopsis: 'Sample regional cinema spotlight highlighting Marathi, Bengali, and Punjabi curated editorial coverage.',
    industry: 'Marathi',
    genres: ['Slice of Life', 'Drama'],
    releaseDate: '2026-10-12',
    releaseYear: 2026,
    runtimeMinutes: 122,
    certificate: 'U',
    language: 'Marathi',
    director: 'Snehal Joshi (Sample)',
    cast: ['Subodh K (Sample)', 'Mukta R (Sample)'],
    criticRating: 8.2,
    verdict: 'Sample Festival Pick',
    statusTag: 'top_rated',
    ottPlatform: 'ZEE5 (Demo Schedule)',
    ottReleaseDate: '2026-12-05',
    ottVerifiedUrl: '',
    boxOfficeIndiaNet: 'Data Not Available (Demo Sample)',
    boxOfficeWorldwide: 'Data Not Available (Demo Sample)',
    boxOfficeSourceUrl: '',
    boxOfficeReportedDate: '',
    posterUrl: makePosterDataUri('Puneri Notes', 'MARATHI · REGIONAL SPOTLIGHT', '#a855f7', '#1d1226'),
    pros: ['Multi-regional language parity', 'Supports Bengali & Punjabi sections too'],
    cons: ['Sample template placeholder'],
  },
];

export const CINEBHARAT_DEMO_NEWS: DemoNewsItem[] = [
  {
    id: 1,
    slug: 'demo-pan-india-theatrical-slate-preview',
    category: 'Breaking News',
    title: 'Sample Story: Multi-Language Cinema Calendar Layout Preview',
    summary:
      'Illustrative cinema news article showing how editors publish verified announcements across Telugu, Tamil, Hindi, Malayalam, Kannada, Marathi, Bengali, and Punjabi desks.',
    authorName: 'CineBharat Demo Desk',
    publishedAt: '2026-12-01',
    tags: ['Demo Sample', 'Multi-Language', 'Editorial'],
  },
  {
    id: 2,
    slug: 'demo-ott-schedule-transparency-guide',
    category: 'OTT Announcements',
    title: 'Sample Story: Verified OTT Streaming Links & Release Dates',
    summary:
      'In live customer portals, each OTT title stores its streaming platform, verified release date, and official watch link without fabricated countdowns.',
    authorName: 'CineBharat Demo Desk',
    publishedAt: '2026-11-29',
    tags: ['OTT', 'Verified Schedule'],
  },
  {
    id: 3,
    slug: 'demo-box-office-source-standard',
    category: 'Box Office Reports',
    title: 'Sample Story: Source-Cited Box Office Reporting Standard',
    summary:
      'Every live box office figure on CineBharat requires a verifiable Trade Source URL and Reported Date; unverified figures automatically render "Data Not Available".',
    authorName: 'CineBharat Demo Desk',
    publishedAt: '2026-11-26',
    tags: ['Box Office', 'Transparency'],
  },
  {
    id: 4,
    slug: 'demo-trailer-teaser-embed-showcase',
    category: 'Trailer Releases',
    title: 'Sample Story: Embedded Safe Trailer Player & Reaction Thread',
    summary:
      'Supports safe YouTube/Vimeo HTTPS embeds, zero auto-popups, and community comment moderation inside the full News CMS.',
    authorName: 'CineBharat Demo Desk',
    publishedAt: '2026-11-24',
    tags: ['Trailers', 'YouTube Safe Embed'],
  },
];
