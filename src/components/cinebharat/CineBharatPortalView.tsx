// ============================================================================
// CineBharat — Public & Demo Cinema Portal View
// Supports both Demo Preview (/demo/cinebharat-premium) and live customer
// tenant portals (/site/<slug> where templateId === 'cinebharat-premium').
// Zero Vijay Visuals branding on tenant sites; zero shopping-cart code.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bookmark,
  BookmarkCheck,
  Calendar,
  ExternalLink,
  Film,
  Flag,
  Heart,
  Mail,
  Megaphone,
  Menu,
  Moon,
  Newspaper,
  Search,
  Send,
  Star,
  Sun,
  TrendingUp,
  Tv,
  X,
} from 'lucide-react';
import {
  CINEBHARAT_DEMO_MOVIES,
  CINEBHARAT_DEMO_NEWS,
  CINEBHARAT_NAV_ITEMS,
  type CineBharatNavItem,
  type DemoMovieItem,
  type DemoNewsItem,
} from '../../data/cinebharatData';
import { supabase } from '../../lib/supabase';

interface CineBharatPortalViewProps {
  mode: 'demo' | 'tenant';
  websiteId?: string;
  publicSlug?: string;
  businessName?: string;
  onExitDemo?: () => void;
  onBuyTemplate?: () => void;
}

interface TenantPortalPayload {
  website?: {
    websiteId: string;
    publicSlug: string;
    businessName: string;
    status: string;
  };
  config?: Record<string, any> | null;
  movies?: Array<Record<string, any>>;
  boxOffice?: Array<Record<string, any>>;
  reviews?: Array<Record<string, any>>;
  news?: Array<Record<string, any>>;
  ads?: Array<Record<string, any>>;
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const CineBharatPortalView: React.FC<CineBharatPortalViewProps> = ({
  mode,
  websiteId,
  publicSlug,
  businessName,
  onExitDemo,
  onBuyTemplate,
}) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [industryFilter, setIndustryFilter] = useState<string>('All');
  const [genreFilter, setGenreFilter] = useState<string>('All');
  const [yearFilter, setYearFilter] = useState<string>('All');
  const [newsCategoryFilter, setNewsCategoryFilter] = useState<string>('All');

  const [selectedMovieId, setSelectedMovieId] = useState<number | null>(null);
  const [selectedNewsSlug, setSelectedNewsSlug] = useState<string | null>(null);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<number, boolean>>({});

  // Interactive member states (persisted via /api/cinebharat/public in tenant mode; ephemeral preview in demo)
  const [watchlist, setWatchlist] = useState<Record<number, boolean>>({});
  const [favorites, setFavorites] = useState<Record<number, boolean>>({});
  const [reminders, setReminders] = useState<Record<number, boolean>>({});
  const [reviewRating, setReviewRating] = useState<number>(8);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewSpoiler, setReviewSpoiler] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterConsent, setNewsletterConsent] = useState(false);
  const [adName, setAdName] = useState('');
  const [adEmail, setAdEmail] = useState('');
  const [adBrand, setAdBrand] = useState('');
  const [adBudget, setAdBudget] = useState('');
  const [adMessage, setAdMessage] = useState('');
  const [feedbackNotice, setFeedbackNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [loadingTenant, setLoadingTenant] = useState(mode === 'tenant');
  const [tenantError, setTenantError] = useState<string | null>(null);
  const [tenantData, setTenantData] = useState<TenantPortalPayload | null>(null);

  const loadTenantPortal = useCallback(async () => {
    if (mode !== 'tenant') return;
    setLoadingTenant(true);
    setTenantError(null);
    try {
      const qs = websiteId
        ? `websiteId=${encodeURIComponent(websiteId)}`
        : `slug=${encodeURIComponent(publicSlug || '')}`;
      const sessionData = supabase ? (await supabase.auth.getSession()).data : { session: null };
      const token = sessionData.session?.access_token;
      const res = await fetch(`/api/cinebharat/public?${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const json = await res.json();
      if (!res.ok) {
        setTenantError(json.error || 'Unable to load portal.');
      } else {
        setTenantData(json);
      }
    } catch {
      setTenantError('Unable to reach CineBharat portal API.');
    } finally {
      setLoadingTenant(false);
    }
  }, [mode, websiteId, publicSlug]);

  useEffect(() => {
    loadTenantPortal();
  }, [loadTenantPortal]);

  const config = tenantData?.config || null;
  const brandTitle =
    mode === 'demo'
      ? 'CineBharat Cinema Portal'
      : String(config?.site_name || tenantData?.website?.businessName || businessName || 'Cinema Portal');
  const brandTagline =
    mode === 'demo'
      ? 'Indian Movie Database, Reviews, Box Office & Verified OTT Updates'
      : String(config?.tagline || 'Movies, Verified Reviews, Box Office & Cinema News');
  const primaryColor = String(config?.primary_color || '#D4AF37');
  const accentColor = String(config?.accent_color || '#C62828');
  const bgColor = darkMode ? String(config?.bg_color || '#101010') : '#F8FAFC';

  const movies: DemoMovieItem[] = useMemo(() => {
    if (mode === 'demo') return CINEBHARAT_DEMO_MOVIES;
    const rawMovies = tenantData?.movies || [];
    const rawBo = tenantData?.boxOffice || [];
    const boMap = new Map<number, Record<string, any>>();
    for (const row of rawBo) boMap.set(Number(row.movie_id), row);

    return rawMovies.map((m) => {
      const bo = boMap.get(Number(m.id));
      const verifiedBo = bo && bo.data_status === 'verified';
      const cast = safeParseJson<Array<{ name?: string } | string>>(m.cast_crew_json, []).map((c) =>
        typeof c === 'string' ? c : String(c.name || '')
      );
      const releaseDate = String(m.release_date || '');
      const statusTag: DemoMovieItem['statusTag'] =
        m.status === 'upcoming'
          ? 'upcoming'
          : m.featured_slot === 'trending'
          ? 'trending'
          : m.featured_slot === 'top_rated'
          ? 'top_rated'
          : m.ott_platform
          ? 'ott'
          : 'latest';

      return {
        id: Number(m.id),
        slug: String(m.slug || `movie-${m.id}`),
        title: String(m.title || 'Untitled'),
        tagline: String(m.genre || '') + (m.language ? ` · ${m.language}` : ''),
        synopsis: String(m.synopsis || 'Synopsis not added yet.'),
        industry: String(m.industry || 'Regional'),
        genres: String(m.genre || 'Drama')
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean),
        releaseDate,
        releaseYear: Number(m.release_year || (releaseDate ? releaseDate.slice(0, 4) : 2026)),
        runtimeMinutes: Number(m.runtime_minutes || 0),
        certificate: String(m.certification || 'Unrated'),
        language: String(m.language || 'Telugu'),
        director: String(m.director || 'TBA'),
        cast: cast.filter(Boolean),
        criticRating: m.critic_rating !== null && m.critic_rating !== undefined ? Number(m.critic_rating) : null,
        verdict: verifiedBo && bo?.verdict ? String(bo.verdict) : m.status === 'upcoming' ? 'Upcoming' : 'Listed',
        statusTag,
        ottPlatform: String(m.ott_platform || 'Not Announced'),
        ottReleaseDate: String(m.ott_release_date || ''),
        ottVerifiedUrl: String(m.ott_watch_url || ''),
        boxOfficeIndiaNet:
          verifiedBo && bo?.domestic_collection_inr
            ? `₹${Number(bo.domestic_collection_inr).toLocaleString('en-IN')}`
            : 'Data Not Available',
        boxOfficeWorldwide:
          verifiedBo && bo?.worldwide_collection_inr
            ? `₹${Number(bo.worldwide_collection_inr).toLocaleString('en-IN')}`
            : 'Data Not Available',
        boxOfficeSourceUrl: verifiedBo ? String(bo?.source_url || '') : '',
        boxOfficeReportedDate: verifiedBo ? String(bo?.verified_date || '') : '',
        posterUrl: String(m.poster_url || '') || CINEBHARAT_DEMO_MOVIES[0].posterUrl,
        pros: [],
        cons: [],
      };
    });
  }, [mode, tenantData]);

  const newsItems: DemoNewsItem[] = useMemo(() => {
    if (mode === 'demo') return CINEBHARAT_DEMO_NEWS;
    return (tenantData?.news || []).map((n) => ({
      id: Number(n.id),
      slug: String(n.slug || `news-${n.id}`),
      category: String(n.category || 'announcements'),
      title: String(n.title || 'Untitled Story'),
      summary: String(n.content || ''),
      authorName: String(n.author_name || 'Editorial Desk'),
      publishedAt: String(n.published_at || ''),
      tags: n.is_sponsored ? [String(n.sponsor_label || 'Sponsored')] : [],
    }));
  }, [mode, tenantData]);

  const approvedReviews = useMemo(() => {
    if (mode === 'demo') {
      return [
        {
          id: 101,
          movie_id: 1,
          reviewer_name: 'Sample Film Critic',
          review_type: 'critic',
          rating: 8.6,
          title: 'Strong Visual Staging (Demo Review)',
          body: 'Illustrative demo critic review showing 0-10 rating display, verified badge, and spoiler alert handling.',
          spoiler_warning: 0,
          created_at: '2026-11-15',
        },
        {
          id: 102,
          movie_id: 2,
          reviewer_name: 'Audience Member (Demo)',
          review_type: 'audience',
          rating: 9.0,
          title: 'Climax Twist Spoiler Discussion',
          body: 'Sample spoiler-protected review note demonstrating click-to-reveal protection and comment reporting.',
          spoiler_warning: 1,
          created_at: '2026-10-27',
        },
      ];
    }
    return tenantData?.reviews || [];
  }, [mode, tenantData]);

  const adsList = useMemo(() => (mode === 'tenant' ? tenantData?.ads || [] : []), [mode, tenantData]);

  const genres = useMemo(() => {
    const s = new Set<string>(['All']);
    movies.forEach((m) => m.genres.forEach((g) => s.add(g)));
    return Array.from(s);
  }, [movies]);

  const years = useMemo(() => {
    const s = new Set<string>(['All']);
    movies.forEach((m) => {
      if (m.releaseYear) s.add(String(m.releaseYear));
    });
    return Array.from(s);
  }, [movies]);

  const filteredMovies = useMemo(() => {
    return movies.filter((m) => {
      if (industryFilter !== 'All' && m.industry.toLowerCase() !== industryFilter.toLowerCase() && !m.language.toLowerCase().includes(industryFilter.toLowerCase())) {
        return false;
      }
      if (genreFilter !== 'All' && !m.genres.includes(genreFilter)) return false;
      if (yearFilter !== 'All' && String(m.releaseYear) !== yearFilter) return false;
      if (activeNav === 'upcoming' && m.statusTag !== 'upcoming') return false;
      if (activeNav === 'trending' && m.statusTag !== 'trending' && (m.criticRating || 0) < 8) return false;
      if (activeNav === 'top_rated' && (m.criticRating === null || m.criticRating < 8)) return false;
      if (activeNav === 'ott' && (!m.ottPlatform || m.ottPlatform === 'Not Announced')) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${m.title} ${m.director} ${m.language} ${m.industry} ${m.cast.join(' ')} ${m.genres.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movies, industryFilter, genreFilter, yearFilter, activeNav, searchQuery]);

  const selectedMovie = useMemo(
    () => movies.find((m) => m.id === selectedMovieId) || null,
    [movies, selectedMovieId]
  );

  const selectedNews = useMemo(
    () => newsItems.find((n) => n.slug === selectedNewsSlug) || null,
    [newsItems, selectedNewsSlug]
  );

  const handleNavClick = (item: CineBharatNavItem) => {
    setActiveNav(item.id);
    setSelectedMovieId(null);
    setSelectedNewsSlug(null);
    setMobileMenuOpen(false);
    if (item.section === 'industry' && item.industryFilter) {
      setIndustryFilter(item.industryFilter);
    } else if (item.id === 'home' || item.id === 'latest') {
      setIndustryFilter('All');
    }
  };

  async function postPublicAction(payload: Record<string, unknown>, requireAuth = false): Promise<boolean> {
    if (mode === 'demo') {
      setFeedbackNotice({
        type: 'ok',
        text: 'Demo Preview Action Recorded locally. Live customer portals persist directly to D1 with moderation & anti-spam checks.',
      });
      return true;
    }
    const targetWebsiteId = tenantData?.website?.websiteId || websiteId;
    if (!targetWebsiteId) return false;
    const sessionData = supabase ? (await supabase.auth.getSession()).data : { session: null };
    const token = sessionData.session?.access_token;
    if (requireAuth && !token) {
      setFeedbackNotice({ type: 'err', text: 'Please sign in with your verified email account first.' });
      return false;
    }
    const res = await fetch('/api/cinebharat/public', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ websiteId: targetWebsiteId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedbackNotice({ type: 'err', text: json.error || 'Action could not be completed.' });
      return false;
    }
    setFeedbackNotice({ type: 'ok', text: json.message || 'Saved successfully.' });
    return true;
  }

  const handleToggleList = async (movieId: number, kind: 'watchlist' | 'favourite' | 'ott_reminder') => {
    const ok = await postPublicAction({ action: 'toggle_watchlist', movieId, kind }, mode === 'tenant');
    if (!ok) return;
    if (kind === 'watchlist') setWatchlist((prev) => ({ ...prev, [movieId]: !prev[movieId] }));
    if (kind === 'favourite') setFavorites((prev) => ({ ...prev, [movieId]: !prev[movieId] }));
    if (kind === 'ott_reminder') setReminders((prev) => ({ ...prev, [movieId]: !prev[movieId] }));
  };

  const handleSubmitReview = async (e: React.FormEvent, movieId: number) => {
    e.preventDefault();
    const ok = await postPublicAction(
      {
        action: 'submit_review',
        movieId,
        rating: reviewRating,
        title: reviewTitle,
        body: reviewBody,
        spoilerWarning: reviewSpoiler,
      },
      true
    );
    if (ok) {
      setReviewTitle('');
      setReviewBody('');
      setReviewSpoiler(false);
    }
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterConsent) {
      setFeedbackNotice({ type: 'err', text: 'Please confirm opt-in consent before subscribing.' });
      return;
    }
    const ok = await postPublicAction({
      action: 'subscribe_newsletter',
      email: newsletterEmail,
      consentConfirmed: true,
    });
    if (ok) setNewsletterEmail('');
  };

  const handleAdvertiseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await postPublicAction({
      action: 'submit_advertiser_enquiry',
      contactName: adName,
      contactEmail: adEmail,
      companyName: adBrand,
      budgetNotes: adBudget,
      message: adMessage,
    });
    if (ok) {
      setAdName('');
      setAdEmail('');
      setAdBrand('');
      setAdBudget('');
      setAdMessage('');
    }
  };

  if (loadingTenant) {
    return (
      <div className="min-h-screen bg-[#101010] text-zinc-200 flex items-center justify-center p-8">
        <p className="text-sm tracking-wide">Loading Cinema Portal...</p>
      </div>
    );
  }

  if (tenantError) {
    return (
      <div className="min-h-screen bg-[#101010] text-zinc-200 flex items-center justify-center p-8">
        <div className="max-w-md w-full border border-zinc-800 bg-zinc-950 rounded-xl p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
          <h1 className="text-lg font-semibold text-white">Portal Unavailable</h1>
          <p className="text-sm text-zinc-400">{tenantError}</p>
        </div>
      </div>
    );
  }

  const cardBg = darkMode ? 'bg-zinc-900/90 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-900';
  const mutedText = darkMode ? 'text-zinc-400' : 'text-zinc-600';

  return (
    <div style={{ backgroundColor: bgColor }} className={`min-h-screen ${darkMode ? 'text-zinc-100' : 'text-zinc-900'} font-sans`}>
      {/* Demo Mode Top Disclosure Bar */}
      {mode === 'demo' && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-amber-200">
            <Film className="w-4 h-4 shrink-0 text-[#D4AF37]" />
            <span>
              <strong>Interactive Demo Sample:</strong> Illustrative template preview data shown below. Customer portals use customer-verified movies, OTT links & source-cited box office records.
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onExitDemo && (
              <button
                type="button"
                onClick={onExitDemo}
                className="px-3 py-1 rounded bg-zinc-900 text-zinc-200 border border-zinc-700 hover:bg-zinc-800"
              >
                Back to Details
              </button>
            )}
            {onBuyTemplate && (
              <button
                type="button"
                onClick={onBuyTemplate}
                className="px-3 py-1 rounded font-semibold bg-[#D4AF37] text-black hover:brightness-110"
              >
                Buy CineBharat — ₹8,999
              </button>
            )}
          </div>
        </div>
      )}

      {/* Portal Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 backdrop-blur bg-[#101010]/95 text-white">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveNav('home');
              setSelectedMovieId(null);
              setSelectedNewsSlug(null);
            }}
            className="flex items-center gap-3 text-left"
          >
            <span
              style={{ borderColor: primaryColor, color: primaryColor }}
              className="w-9 h-9 rounded-lg border flex items-center justify-center font-serif font-bold text-lg bg-zinc-950"
            >
              CB
            </span>
            <div>
              <div className="font-serif font-bold text-base sm:text-lg tracking-wide text-white leading-tight">
                {brandTitle}
              </div>
              <div className="text-[11px] text-zinc-400 hidden sm:block">{brandTagline}</div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-zinc-800 hover:bg-zinc-900 text-zinc-300"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#D4AF37]" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-lg border border-zinc-800 hover:bg-zinc-900 text-zinc-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Desktop Nav Strip — Scrollable clean strip for all 21 Indian Cinema sections */}
        <nav className={`${mobileMenuOpen ? 'block' : 'hidden'} lg:block border-t border-zinc-800/70 bg-zinc-950/90`}>
          <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap lg:flex-nowrap items-center gap-1.5 overflow-x-auto text-xs">
            {CINEBHARAT_NAV_ITEMS.map((item) => {
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  style={active ? { backgroundColor: primaryColor, color: '#09090b' } : undefined}
                  className={`px-2.5 py-1.5 rounded whitespace-nowrap font-medium transition ${
                    active ? 'font-bold' : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {feedbackNotice && (
        <div className="max-w-7xl mx-auto px-4 pt-4">
          <div
            className={`px-4 py-3 rounded-lg border text-sm flex items-center justify-between ${
              feedbackNotice.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
                : 'bg-red-950/60 border-red-700/60 text-red-200'
            }`}
          >
            <span>{feedbackNotice.text}</span>
            <button type="button" onClick={() => setFeedbackNotice(null)} className="ml-3 opacity-80 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-8">
        {/* Movie Detail View */}
        {selectedMovie && (
          <section className={`border rounded-2xl p-6 space-y-6 ${cardBg}`}>
            <button
              type="button"
              onClick={() => setSelectedMovieId(null)}
              className="text-xs font-semibold px-3 py-1.5 rounded border border-zinc-700 hover:bg-zinc-800 text-zinc-200"
            >
              ← Back to {brandTitle}
            </button>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <img
                  src={selectedMovie.posterUrl}
                  alt={selectedMovie.title}
                  width={400}
                  height={560}
                  loading="eager"
                  decoding="async"
                  className="w-full h-auto rounded-xl border border-zinc-800 object-cover"
                />
              </div>

              <div className="md:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span style={{ backgroundColor: accentColor }} className="px-2.5 py-0.5 rounded font-semibold text-white">
                    {selectedMovie.industry}
                  </span>
                  <span className="px-2.5 py-0.5 rounded bg-zinc-800 text-zinc-200">{selectedMovie.certificate}</span>
                  <span className="px-2.5 py-0.5 rounded bg-zinc-800 text-zinc-200">
                    {selectedMovie.runtimeMinutes ? `${selectedMovie.runtimeMinutes} mins` : 'Runtime TBA'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded bg-zinc-800 text-zinc-200">{selectedMovie.releaseDate || 'Release TBA'}</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-serif font-bold">{selectedMovie.title}</h1>
                <p className={`text-sm ${mutedText}`}>{selectedMovie.tagline}</p>
                <p className="text-sm leading-relaxed">{selectedMovie.synopsis}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
                  <div className="p-3 rounded-lg bg-black/30 border border-zinc-800">
                    <div className="text-zinc-400">Director & Languages</div>
                    <div className="font-semibold mt-0.5">{selectedMovie.director}</div>
                    <div className="text-zinc-400 mt-0.5">{selectedMovie.language}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-black/30 border border-zinc-800">
                    <div className="text-zinc-400">Critic Rating (0–10 Scale)</div>
                    <div style={{ color: primaryColor }} className="font-bold text-lg mt-0.5">
                      {selectedMovie.criticRating !== null ? `${selectedMovie.criticRating} / 10` : 'Not Rated Yet'}
                    </div>
                    <div className="text-zinc-400">{selectedMovie.verdict}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-black/30 border border-zinc-800">
                    <div className="text-zinc-400">OTT Release Status</div>
                    <div className="font-semibold mt-0.5">{selectedMovie.ottPlatform}</div>
                    {selectedMovie.ottReleaseDate && <div className="text-zinc-400">{selectedMovie.ottReleaseDate}</div>}
                    {selectedMovie.ottVerifiedUrl && (
                      <a
                        href={selectedMovie.ottVerifiedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#D4AF37] underline mt-1"
                      >
                        Verified Watch Link <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="p-3 rounded-lg bg-black/30 border border-zinc-800">
                    <div className="text-zinc-400">Box Office Record</div>
                    <div className="font-semibold mt-0.5">Worldwide: {selectedMovie.boxOfficeWorldwide}</div>
                    {selectedMovie.boxOfficeSourceUrl ? (
                      <a
                        href={selectedMovie.boxOfficeSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#D4AF37] underline mt-1"
                      >
                        Verified Source ({selectedMovie.boxOfficeReportedDate}) <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <div className="text-zinc-500 mt-0.5">Verified source required for live figures</div>
                    )}
                  </div>
                </div>

                {/* Member Action Buttons */}
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleToggleList(selectedMovie.id, 'watchlist')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-zinc-700 hover:bg-zinc-800"
                  >
                    {watchlist[selectedMovie.id] ? <BookmarkCheck className="w-4 h-4 text-[#D4AF37]" /> : <Bookmark className="w-4 h-4" />}
                    {watchlist[selectedMovie.id] ? 'In Watchlist' : 'Add to Watchlist'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleList(selectedMovie.id, 'favourite')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-zinc-700 hover:bg-zinc-800"
                  >
                    <Heart className={`w-4 h-4 ${favorites[selectedMovie.id] ? 'fill-red-500 text-red-500' : ''}`} />
                    {favorites[selectedMovie.id] ? 'Favourited' : 'Favourite'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleList(selectedMovie.id, 'ott_reminder')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-zinc-700 hover:bg-zinc-800"
                  >
                    <Tv className="w-4 h-4" />
                    {reminders[selectedMovie.id] ? 'OTT Reminder Active' : 'Remind on OTT'}
                  </button>
                </div>
              </div>
            </div>

            {/* Approved Reviews & Moderation Submission */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-zinc-800">
              <div className="space-y-3">
                <h2 className="text-lg font-serif font-bold">Reviews & Ratings (0–10)</h2>
                {approvedReviews
                  .filter((r) => mode === 'demo' || Number(r.movie_id) === selectedMovie.id)
                  .map((r) => {
                    const isSpoiler = Number(r.spoiler_warning) === 1 && !revealedSpoilers[Number(r.id)];
                    return (
                      <div key={r.id} className="p-4 rounded-xl bg-black/30 border border-zinc-800 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">
                            {r.reviewer_name} · <span className="uppercase text-[#D4AF37]">{r.review_type}</span>
                          </span>
                          <span className="px-2 py-0.5 rounded bg-zinc-800 text-[#D4AF37] font-bold">
                            {r.rating}/10
                          </span>
                        </div>
                        {r.title && <div className="font-semibold text-sm">{r.title}</div>}
                        {isSpoiler ? (
                          <button
                            type="button"
                            onClick={() => setRevealedSpoilers((p) => ({ ...p, [Number(r.id)]: true }))}
                            className="text-xs px-3 py-1.5 rounded bg-amber-950/70 border border-amber-700 text-amber-200"
                          >
                            Spoiler Alert — Click to Reveal Review Text
                          </button>
                        ) : (
                          <p className="text-xs text-zinc-300 leading-relaxed">{r.body}</p>
                        )}
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => postPublicAction({ action: 'report_review', reviewId: r.id, reason: 'Inappropriate or unverified spoiler' }, true)}
                            className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-red-400"
                          >
                            <Flag className="w-3 h-3" /> Report Review
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>

              <form onSubmit={(e) => handleSubmitReview(e, selectedMovie.id)} className="p-4 rounded-xl bg-black/30 border border-zinc-800 space-y-3">
                <h3 className="text-base font-serif font-bold">Submit Verified Audience Review</h3>
                <p className="text-xs text-zinc-400">
                  Submissions enter editorial moderation before updating average scores. One audience review per verified user.
                </p>
                <div className="flex items-center gap-3 text-xs">
                  <label className="font-medium">Score (0–10):</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="w-20 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-white"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Headline (optional)"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-sm text-white"
                />
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  placeholder="Write your honest review (min 10 chars)..."
                  value={reviewBody}
                  onChange={(e) => setReviewBody(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-sm text-white"
                />
                <label className="flex items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={reviewSpoiler}
                    onChange={(e) => setReviewSpoiler(e.target.checked)}
                  />
                  Contains plot spoilers (show warning toggle)
                </label>
                <button
                  type="submit"
                  style={{ backgroundColor: primaryColor }}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-black hover:brightness-110"
                >
                  Submit Review for Moderation
                </button>
              </form>
            </div>
          </section>
        )}

        {/* Selected News Article */}
        {selectedNews && !selectedMovie && (
          <article className={`border rounded-2xl p-6 space-y-4 ${cardBg}`}>
            <button
              type="button"
              onClick={() => setSelectedNewsSlug(null)}
              className="text-xs font-semibold px-3 py-1.5 rounded border border-zinc-700 hover:bg-zinc-800 text-zinc-200"
            >
              ← Back to Newsroom
            </button>
            <div className="text-xs text-[#D4AF37] font-semibold uppercase">{selectedNews.category}</div>
            <h1 className="text-2xl font-serif font-bold">{selectedNews.title}</h1>
            <div className="text-xs text-zinc-400">
              By {selectedNews.authorName} · {selectedNews.publishedAt || 'Draft'}
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-line">{selectedNews.summary}</p>
          </article>
        )}

        {/* Static About / Contact / Advertise Views */}
        {!selectedMovie && !selectedNews && activeNav === 'about' && (
          <section className={`border rounded-2xl p-6 space-y-3 ${cardBg}`}>
            <h1 className="text-2xl font-serif font-bold">About {brandTitle}</h1>
            <p className="text-sm leading-relaxed">
              {brandTitle} is an Indian Cinema & Entertainment Portal publishing multi-language movie databases, 0–10 verified reviews,
              source-cited box office reports, OTT schedules, and regional cinema coverage across Telugu, Tamil, Hindi, Malayalam,
              Kannada, Marathi, Bengali, and Punjabi cinema.
            </p>
          </section>
        )}

        {!selectedMovie && !selectedNews && activeNav === 'contact' && (
          <section className={`border rounded-2xl p-6 space-y-3 ${cardBg}`}>
            <h1 className="text-2xl font-serif font-bold">Editorial & Press Contact</h1>
            <p className="text-sm">
              Editorial Contact: {String(safeParseJson<Record<string, string>>(config?.contact_info_json, {}).email || 'editorial@portal-domain.invalid')}
            </p>
            <p className="text-xs text-zinc-400">
              Customers configure their official press room email, social handles, and grievance officer details directly in the CineBharat Visual Editor.
            </p>
          </section>
        )}

        {!selectedMovie && !selectedNews && activeNav === 'advertise' && (
          <section className={`border rounded-2xl p-6 space-y-4 ${cardBg}`}>
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <Megaphone className="w-5 h-5" />
              <h1 className="text-2xl font-serif font-bold">Advertise & Sponsored Campaigns</h1>
            </div>
            <p className="text-xs text-zinc-400">
              All sponsored articles, banner placements, and theatrical promotions carry mandatory Sponsored disclosures. Submit a manual campaign enquiry below.
            </p>
            <form onSubmit={handleAdvertiseSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
              <input required placeholder="Your Name" value={adName} onChange={(e) => setAdName(e.target.value)} className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white" />
              <input required type="email" placeholder="Work Email" value={adEmail} onChange={(e) => setAdEmail(e.target.value)} className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white" />
              <input placeholder="Studio / Brand Name" value={adBrand} onChange={(e) => setAdBrand(e.target.value)} className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white" />
              <input placeholder="Indicative Budget / Dates" value={adBudget} onChange={(e) => setAdBudget(e.target.value)} className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white" />
              <textarea required rows={3} placeholder="Campaign details..." value={adMessage} onChange={(e) => setAdMessage(e.target.value)} className="sm:col-span-2 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white" />
              <button type="submit" style={{ backgroundColor: primaryColor }} className="sm:col-span-2 py-2.5 rounded-lg font-bold text-sm text-black">
                Submit Advertising Enquiry
              </button>
            </form>
          </section>
        )}

        {/* Main Home / Browse Experience */}
        {!selectedMovie && !selectedNews && !['about', 'contact', 'advertise'].includes(activeNav) && (
          <>
            {/* Hero Spotlight */}
            {activeNav === 'home' && movies[0] && (
              <section className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-[#1b1214] to-zinc-950 p-6 sm:p-10">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
                  <div className="lg:col-span-2 space-y-4">
                    <span style={{ backgroundColor: accentColor }} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-white">
                      <TrendingUp className="w-3.5 h-3.5" /> Featured Indian Cinema Spotlight
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-serif font-bold text-white leading-tight">
                      {movies[0].title}
                    </h1>
                    <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">{movies[0].synopsis}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                      <span>{movies[0].industry}</span>
                      <span>·</span>
                      <span>{movies[0].genres.join(', ')}</span>
                      {movies[0].criticRating !== null && (
                        <>
                          <span>·</span>
                          <span className="font-bold text-[#D4AF37]">Critic Score {movies[0].criticRating}/10</span>
                        </>
                      )}
                    </div>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedMovieId(movies[0].id)}
                        style={{ backgroundColor: primaryColor }}
                        className="px-5 py-2.5 rounded-xl font-bold text-sm text-black hover:brightness-110"
                      >
                        Read Full Review & Box Office
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveNav('ott')}
                        className="px-4 py-2.5 rounded-xl font-semibold text-sm border border-zinc-700 text-zinc-200 hover:bg-zinc-900"
                      >
                        Explore OTT Calendar
                      </button>
                    </div>
                  </div>

                  <div className="hidden lg:block justify-self-end">
                    <img
                      src={movies[0].posterUrl}
                      alt={movies[0].title}
                      width={240}
                      height={336}
                      loading="eager"
                      decoding="async"
                      className="rounded-xl border border-zinc-800 shadow-2xl object-cover"
                    />
                  </div>
                </div>
              </section>
            )}

            {/* Search & Multi-Filter Toolbar */}
            <section className={`border rounded-2xl p-4 space-y-3 ${cardBg}`}>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2 relative">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Search title, actor, director, language, or genre..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                  />
                </div>
                <select
                  aria-label="Filter by genre"
                  value={genreFilter}
                  onChange={(e) => setGenreFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                >
                  {genres.map((g) => (
                    <option key={g} value={g}>{g === 'All' ? 'All Genres' : g}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter by release year"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>
                  ))}
                </select>
              </div>
            </section>

            {/* Box Office Dedicated Section */}
            {(activeNav === 'box_office' || activeNav === 'home') && (
              <section className={`border rounded-2xl p-5 space-y-4 ${cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="w-5 h-5 text-[#D4AF37]" />
                    <h2 className="text-xl font-serif font-bold">Source-Verified Box Office Tracker</h2>
                  </div>
                  <span className="text-xs text-zinc-400">
                    Unverified figures always display Data Not Available
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 text-zinc-400">
                        <th className="py-2 pr-4">Movie</th>
                        <th className="py-2 pr-4">Industry</th>
                        <th className="py-2 pr-4">India Net</th>
                        <th className="py-2 pr-4">Worldwide</th>
                        <th className="py-2 pr-4">Source Verification</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMovies.map((m) => (
                        <tr key={m.id} className="border-b border-zinc-800/60">
                          <td className="py-2.5 pr-4 font-semibold">
                            <button type="button" onClick={() => setSelectedMovieId(m.id)} className="hover:underline text-left">
                              {m.title}
                            </button>
                          </td>
                          <td className="py-2.5 pr-4">{m.industry}</td>
                          <td className="py-2.5 pr-4">{m.boxOfficeIndiaNet}</td>
                          <td className="py-2.5 pr-4">{m.boxOfficeWorldwide}</td>
                          <td className="py-2.5 pr-4">
                            {m.boxOfficeSourceUrl ? (
                              <a href={m.boxOfficeSourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#D4AF37] underline">
                                Source ({m.boxOfficeReportedDate})
                              </a>
                            ) : (
                              <span className="text-zinc-500">Data Not Available</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Movies Grid (Hidden only when exclusively reading Cinema News) */}
            {activeNav !== 'news' && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-serif font-bold flex items-center gap-2">
                    <Film className="w-5 h-5 text-[#D4AF37]" />
                    {activeNav === 'upcoming'
                      ? 'Upcoming Release Calendar'
                      : activeNav === 'ott'
                      ? 'Verified OTT Releases'
                      : industryFilter !== 'All'
                      ? `${industryFilter} Cinema`
                      : 'Movie Database & Reviews'}
                  </h2>
                  <span className="text-xs text-zinc-400">{filteredMovies.length} titles</span>
                </div>

                {filteredMovies.length === 0 ? (
                  <div className={`border rounded-xl p-8 text-center text-sm ${cardBg}`}>
                    No movies match your current search or filter selection.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredMovies.map((movie) => (
                      <article
                        key={movie.id}
                        className={`border rounded-2xl overflow-hidden flex flex-col justify-between transition hover:border-[#D4AF37]/60 ${cardBg}`}
                      >
                        <div>
                          <div className="relative">
                            <img
                              src={movie.posterUrl}
                              alt={movie.title}
                              width={400}
                              height={560}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-64 object-cover"
                            />
                            <span
                              style={{ backgroundColor: accentColor }}
                              className="absolute top-3 left-3 px-2.5 py-0.5 rounded text-[11px] font-bold text-white"
                            >
                              {movie.industry}
                            </span>
                            {movie.criticRating !== null && (
                              <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-black/80 text-[#D4AF37] text-xs font-bold flex items-center gap-1">
                                <Star className="w-3.5 h-3.5 fill-[#D4AF37]" /> {movie.criticRating}/10
                              </span>
                            )}
                          </div>
                          <div className="p-4 space-y-2">
                            <h3 className="text-lg font-serif font-bold leading-snug">{movie.title}</h3>
                            <p className="text-xs text-zinc-400">
                              {movie.genres.join(' · ')} · {movie.releaseDate || 'Release TBA'}
                            </p>
                            <p className="text-xs line-clamp-2 opacity-90">{movie.synopsis}</p>
                            {movie.ottPlatform && movie.ottPlatform !== 'Not Announced' && (
                              <div className="pt-1 flex items-center gap-1.5 text-[11px] text-sky-400">
                                <Tv className="w-3.5 h-3.5" /> {movie.ottPlatform}
                                {movie.ottReleaseDate ? ` (${movie.ottReleaseDate})` : ''}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="p-4 pt-0 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedMovieId(movie.id)}
                            style={{ backgroundColor: primaryColor }}
                            className="flex-1 py-2 rounded-lg text-xs font-bold text-black hover:brightness-110"
                          >
                            View Movie & Reviews
                          </button>
                          <button
                            type="button"
                            aria-label="Toggle watchlist"
                            onClick={() => handleToggleList(movie.id, 'watchlist')}
                            className="p-2 rounded-lg border border-zinc-700 hover:bg-zinc-800"
                          >
                            {watchlist[movie.id] ? <BookmarkCheck className="w-4 h-4 text-[#D4AF37]" /> : <Bookmark className="w-4 h-4" />}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Sponsored Ad Placement (Clearly Labelled) */}
            {adsList.length > 0 && (
              <section className="space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">Sponsored Placement</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {adsList.map((ad: Record<string, any>) => (
                    <div key={ad.id} className={`border rounded-xl p-4 flex items-center justify-between gap-4 ${cardBg}`}>
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded bg-amber-500/20 text-[#D4AF37] text-[10px] font-bold uppercase mb-1">
                          {ad.sponsor_label || 'Sponsored'}
                        </span>
                        <div className="font-semibold text-sm">{ad.title}</div>
                        {ad.sponsor_name && <div className="text-xs text-zinc-400">By {ad.sponsor_name}</div>}
                      </div>
                      {ad.target_url && (
                        <a
                          href={ad.target_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded bg-[#D4AF37] text-black text-xs font-bold"
                        >
                          Visit
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Cinema News CMS Feed */}
            {(activeNav === 'news' || activeNav === 'home') && (
              <section className={`border rounded-2xl p-5 space-y-4 ${cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-serif font-bold flex items-center gap-2">
                    <Newspaper className="w-5 h-5 text-[#D4AF37]" /> Cinema News & Editorial Desk
                  </h2>
                  <select
                    aria-label="Filter news category"
                    value={newsCategoryFilter}
                    onChange={(e) => setNewsCategoryFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white"
                  >
                    <option value="All">All Categories</option>
                    {Array.from(new Set(newsItems.map((n) => n.category))).map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {newsItems
                    .filter((n) => newsCategoryFilter === 'All' || n.category === newsCategoryFilter)
                    .map((item) => (
                      <article key={item.id} className="p-4 rounded-xl bg-black/30 border border-zinc-800 space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-[#D4AF37] uppercase font-semibold">
                          <span>{item.category}</span>
                          <span className="text-zinc-500 flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {item.publishedAt || 'Draft'}
                          </span>
                        </div>
                        <h3 className="text-base font-serif font-bold">{item.title}</h3>
                        <p className="text-xs text-zinc-400 line-clamp-2">{item.summary}</p>
                        <button
                          type="button"
                          onClick={() => setSelectedNewsSlug(item.slug)}
                          className="text-xs font-semibold text-[#D4AF37] hover:underline"
                        >
                          Read Full Article →
                        </button>
                      </article>
                    ))}
                </div>
              </section>
            )}

            {/* Newsletter Consent Block */}
            <section className={`border rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${cardBg}`}>
              <div className="space-y-1">
                <h2 className="text-lg font-serif font-bold flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#D4AF37]" /> Weekly Indian Cinema Digest
                </h2>
                <p className="text-xs text-zinc-400">
                  Receive verified OTT schedules and critic picks. Double opt-in consent required; no unsolicited spam.
                </p>
              </div>
              <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                <input
                  type="email"
                  required
                  placeholder="Enter your email..."
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                />
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <input type="checkbox" checked={newsletterConsent} onChange={(e) => setNewsletterConsent(e.target.checked)} />
                  I consent
                </label>
                <button
                  type="submit"
                  style={{ backgroundColor: primaryColor }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-black"
                >
                  <Send className="w-3.5 h-3.5" /> Subscribe
                </button>
              </form>
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-zinc-800/80 py-6 px-4 text-center text-xs text-zinc-500">
        {brandTitle} · Independent Cinema Portal · All editorial data and box office records controlled by the portal owner.
      </footer>
    </div>
  );
};
