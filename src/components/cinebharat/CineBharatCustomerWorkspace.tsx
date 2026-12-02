// ============================================================================
// CineBharat — Customer Admin CMS, 10-Step Guided Wizard, 7-Role RBAC,
// Health Diagnostics, SHA-256 Backups & Restore, and Customer Help Centre.
// Strictly tenant-isolated via /api/cinebharat/* server endpoints.
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  Award,
  CheckCircle2,
  ExternalLink,
  Film,
  Globe,
  HelpCircle,
  KeyRound,
  Megaphone,
  Newspaper,
  Palette,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { CINEBHARAT_INDUSTRIES, CINEBHARAT_RBAC_ROLES } from '../../data/cinebharatData';
import { supabase } from '../../lib/supabase';

interface CineBharatLicense {
  licenseKey: string;
  websiteId: string;
  publicSlug: string;
  businessName: string;
  publicationStatus: string;
  wizardStep: number;
  wizardCompleted: boolean;
  purchasedAt: string;
}

interface WorkspaceTabProps {
  initialWebsiteId?: string;
  onOpenMarketplaceProduct?: () => void;
}

type AdminTab =
  | 'wizard'
  | 'movies'
  | 'box_office'
  | 'reviews'
  | 'news'
  | 'ads'
  | 'roles'
  | 'health'
  | 'backups'
  | 'help';

const WIZARD_STEPS = [
  '1. Portal Name & Tagline',
  '2. Logo & Identity Colors',
  '3. Typography & Dark/Light Base',
  '4. Primary & Regional Languages',
  '5. Navigation Menu Links',
  '6. Homepage Section Order',
  '7. Custom Hero Spotlight',
  '8. Editorial Contact & Socials',
  '9. SEO Metadata & Sitemap',
  '10. Review & Publish Portal',
];

const NEWS_CAT_OPTIONS = [
  { key: 'announcements', label: 'Breaking News' },
  { key: 'trailers', label: 'Trailer Releases' },
  { key: 'casting', label: 'Casting Updates' },
  { key: 'production', label: 'Production & Shooting' },
  { key: 'music', label: 'Music & Teaser Launches' },
  { key: 'awards', label: 'Award Shows' },
  { key: 'events', label: 'Events & Press Meets' },
  { key: 'industry', label: 'Box Office & OTT Insights' },
];

export const CineBharatCustomerWorkspace: React.FC<WorkspaceTabProps> = ({
  initialWebsiteId,
  onOpenMarketplaceProduct,
}) => {
  const [licenses, setLicenses] = useState<CineBharatLicense[]>([]);
  const [selectedWebsiteId, setSelectedWebsiteId] = useState<string>(initialWebsiteId || '');
  const [activeTab, setActiveTab] = useState<AdminTab>('wizard');
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [portalState, setPortalState] = useState<any>(null);
  const [healthData, setHealthData] = useState<any>(null);
  const [backupsList, setBackupsList] = useState<any[]>([]);

  // Config & 10-step Wizard state
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [siteName, setSiteName] = useState('');
  const [tagline, setTagline] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#D4AF37');
  const [accentColor, setAccentColor] = useState('#C62828');
  const [bgColor, setBgColor] = useState('#101010');
  const [fontFamily, setFontFamily] = useState('Cinzel');
  const [contactEmail, setContactEmail] = useState('');

  // Movie form
  const [movieTitle, setMovieTitle] = useState('');
  const [movieIndustry, setMovieIndustry] = useState('Telugu');
  const [movieLanguage, setMovieLanguage] = useState('Telugu');
  const [movieGenre, setMovieGenre] = useState('Drama');
  const [movieReleaseDate, setMovieReleaseDate] = useState('');
  const [movieDirector, setMovieDirector] = useState('');
  const [movieSynopsis, setMovieSynopsis] = useState('');
  const [movieStatus, setMovieStatus] = useState<'released' | 'upcoming'>('released');
  const [movieOttPlatform, setMovieOttPlatform] = useState('');
  const [movieOttDate, setMovieOttDate] = useState('');
  const [movieOttUrl, setMovieOttUrl] = useState('');

  // Box office form
  const [boMovieId, setBoMovieId] = useState<number>(0);
  const [boDataStatus, setBoDataStatus] = useState<'verified' | 'not_available'>('verified');
  const [boDomestic, setBoDomestic] = useState('');
  const [boWorldwide, setBoWorldwide] = useState('');
  const [boSourceUrl, setBoSourceUrl] = useState('');
  const [boVerifiedDate, setBoVerifiedDate] = useState('');
  const [boVerdict, setBoVerdict] = useState('');

  // Critic review form
  const [criticMovieId, setCriticMovieId] = useState<number>(0);
  const [criticRating, setCriticRating] = useState<number>(8);
  const [criticTitle, setCriticTitle] = useState('');
  const [criticBody, setCriticBody] = useState('');

  // News form
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState('announcements');
  const [newsContent, setNewsContent] = useState('');
  const [newsStatus, setNewsStatus] = useState<'draft' | 'published'>('published');

  // Ads & AdSense form
  const [adsenseId, setAdsenseId] = useState('');
  const [adTitle, setAdTitle] = useState('');
  const [adSponsor, setAdSponsor] = useState('');
  const [adTargetUrl, setAdTargetUrl] = useState('');

  // RBAC form
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState('editor');

  const getToken = async () => {
    if (!supabase) return '';
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || '';
  };

  const loadLicenses = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch('/api/cinebharat/install', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      const rows: CineBharatLicense[] = json.licenses || [];
      setLicenses(rows);
      if (!selectedWebsiteId && rows[0]?.websiteId) {
        setSelectedWebsiteId(rows[0].websiteId);
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Failed to load CineBharat portal licences.' });
    } finally {
      setLoading(false);
    }
  }, [selectedWebsiteId]);

  const loadPortalDetails = useCallback(async (wId: string) => {
    if (!wId) return;
    try {
      const token = await getToken();
      const [manageRes, healthRes, backupsRes] = await Promise.all([
        fetch(`/api/cinebharat/manage?websiteId=${encodeURIComponent(wId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/cinebharat/health?websiteId=${encodeURIComponent(wId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/cinebharat/backups?websiteId=${encodeURIComponent(wId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (manageRes.ok) {
        const data = await manageRes.json();
        setPortalState(data);
        const cfg = data.config || {};
        setSiteName(String(cfg.site_name || ''));
        setTagline(String(cfg.tagline || ''));
        setLogoUrl(String(cfg.logo_url || ''));
        setPrimaryColor(String(cfg.primary_color || '#D4AF37'));
        setAccentColor(String(cfg.accent_color || '#C62828'));
        setBgColor(String(cfg.bg_color || '#101010'));
        setFontFamily(String(cfg.font_family || 'Cinzel'));
        setAdsenseId(String(cfg.adsense_client_id || ''));
        setWizardStep(Number(data.license?.wizard_step || 1));
        if ((data.movies || []).length > 0 && boMovieId === 0) {
          setBoMovieId(Number(data.movies[0].id));
          setCriticMovieId(Number(data.movies[0].id));
        }
      }
      if (healthRes.ok) setHealthData(await healthRes.json());
      if (backupsRes.ok) {
        const bJson = await backupsRes.json();
        setBackupsList(bJson.backups || []);
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Unable to load portal management data.' });
    }
  }, [boMovieId]);

  useEffect(() => {
    loadLicenses();
  }, [loadLicenses]);

  useEffect(() => {
    if (selectedWebsiteId) {
      loadPortalDetails(selectedWebsiteId);
    }
  }, [selectedWebsiteId, loadPortalDetails]);

  async function manageAction(payload: Record<string, unknown>, endpoint = '/api/cinebharat/manage') {
    if (!selectedWebsiteId) return false;
    const token = await getToken();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ websiteId: selectedWebsiteId, ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      setStatusMsg({ type: 'err', text: json.error || 'Operation blocked or invalid input.' });
      return false;
    }
    setStatusMsg({ type: 'ok', text: json.message || 'Saved successfully.' });
    await loadPortalDetails(selectedWebsiteId);
    await loadLicenses();
    return true;
  }

  if (loading) {
    return <div className="p-6 text-sm text-zinc-400">Loading CineBharat Customer Workspace...</div>;
  }

  if (licenses.length === 0) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-8 text-center space-y-4">
        <Film className="w-10 h-10 text-[#D4AF37] mx-auto" />
        <h3 className="text-xl font-serif font-bold text-white">No CineBharat Portals Purchased Yet</h3>
        <p className="text-sm text-zinc-400 max-w-lg mx-auto">
          Purchase the standalone CineBharat Movie & Entertainment Portal (₹8,999 one-time) to unlock your isolated CMS,
          0–10 Review Engine, Box Office Tracker, OTT Calendar, and 7-Role Editorial Workspace.
        </p>
        {onOpenMarketplaceProduct && (
          <button
            type="button"
            onClick={onOpenMarketplaceProduct}
            className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black font-bold text-sm hover:brightness-110"
          >
            View CineBharat Product & Demo
          </button>
        )}
      </div>
    );
  }

  const activePub = portalState?.publication || {};
  const moviesList: any[] = portalState?.movies || [];
  const reviewsList: any[] = portalState?.reviews || [];
  const newsList: any[] = portalState?.news || [];
  const adsList: any[] = portalState?.ads || [];
  const rolesList: any[] = portalState?.roles || [];

  let revisionHistory: any[] = [];
  try {
    revisionHistory = JSON.parse(String(portalState?.config?.revision_history_json || '[]'));
  } catch {
    revisionHistory = [];
  }

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Top Portal Bar */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-[#D4AF37] font-semibold uppercase tracking-wider">
            CineBharat Independent Portal CMS
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select CineBharat portal"
              value={selectedWebsiteId}
              onChange={(e) => setSelectedWebsiteId(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-sm font-semibold text-white"
            >
              {licenses.map((lic) => (
                <option key={lic.websiteId} value={lic.websiteId}>
                  {lic.businessName || lic.publicSlug} ({lic.publicationStatus})
                </option>
              ))}
            </select>
            <span className="text-xs px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
              Role: <strong className="text-[#D4AF37]">{portalState?.portalRole || 'super_admin'}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activePub.public_slug && (
            <a
              href={`/site/${activePub.public_slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-zinc-700 text-zinc-200 hover:bg-zinc-900"
            >
              Preview Portal <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <a
            href={`/api/cinebharat/sitemap?websiteId=${encodeURIComponent(selectedWebsiteId)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-zinc-700 text-zinc-300 hover:bg-zinc-900"
          >
            <Globe className="w-3.5 h-3.5" /> XML Sitemap
          </a>
          <button
            type="button"
            onClick={() => manageAction({ action: 'set_publish_status', publish: activePub.status !== 'published' })}
            className={`px-4 py-2 rounded-lg text-xs font-bold ${
              activePub.status === 'published'
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-[#D4AF37] text-black hover:brightness-110'
            }`}
          >
            {activePub.status === 'published' ? 'Published Live (Click to Unpublish)' : 'Publish Portal Live'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
              : 'bg-red-950/60 border-red-700/60 text-red-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Workspace Section Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 pb-3">
        {[
          { id: 'wizard', label: 'Setup Wizard & Theme', icon: Palette },
          { id: 'movies', label: `Movies & OTT (${moviesList.length})`, icon: Film },
          { id: 'box_office', label: 'Box Office', icon: Award },
          { id: 'reviews', label: `Reviews (${reviewsList.length})`, icon: Star },
          { id: 'news', label: `Cinema News (${newsList.length})`, icon: Newspaper },
          { id: 'ads', label: 'Ads & AdSense', icon: Megaphone },
          { id: 'roles', label: '7-Role Team', icon: Users },
          { id: 'health', label: 'Health Checks', icon: Activity },
          { id: 'backups', label: 'Backups & Restore', icon: Archive },
          { id: 'help', label: 'Help Centre', icon: HelpCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as AdminTab)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-[#D4AF37] text-black'
                  : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. 10-Step Guided Wizard + Zero-Code Visual Editor + Revision Undo */}
      {activeTab === 'wizard' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
            <h3 className="text-sm font-bold text-[#D4AF37] flex items-center gap-2">
              <Sliders className="w-4 h-4" /> 10-Step Guided Launch Checklist
            </h3>
            {WIZARD_STEPS.map((label, idx) => {
              const stepNum = idx + 1;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setWizardStep(stepNum)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between ${
                    wizardStep === stepNum
                      ? 'bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-white font-semibold'
                      : 'text-zinc-400 hover:bg-zinc-900'
                  }`}
                >
                  <span>{label}</span>
                  {stepNum < wizardStep && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
            <h3 className="text-lg font-serif font-bold">Visual Identity & Portal Customizer</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="space-y-1">
                <span>Portal Brand Name</span>
                <input
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
              </label>
              <label className="space-y-1">
                <span>Tagline</span>
                <input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
              </label>
              <label className="space-y-1">
                <span>Logo URL (HTTPS or data URL)</span>
                <input
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
              </label>
              <label className="space-y-1">
                <span>Press / Editorial Email</span>
                <input
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="editorial@yourdomain.com"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
              </label>
              <label className="space-y-1">
                <span>Primary Accent Color</span>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-full h-10 rounded bg-zinc-900 border border-zinc-800"
                />
              </label>
              <label className="space-y-1">
                <span>Secondary Crimson / Badge Color</span>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-full h-10 rounded bg-zinc-900 border border-zinc-800"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  manageAction({
                    action: 'save_wizard_step',
                    wizardStep: Math.min(10, wizardStep + 1),
                    wizardCompleted: wizardStep >= 10,
                    siteName,
                    tagline,
                    logoUrl,
                    primaryColor,
                    accentColor,
                    bgColor,
                    fontFamily,
                    contactInfo: { email: contactEmail },
                  })
                }
                className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs"
              >
                Save Step {wizardStep} & Advance
              </button>

              {revisionHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => manageAction({ action: 'restore_revision', revisionIndex: 0 })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-900"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Undo Last Saved Revision ({revisionHistory.length})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Movies Database & OTT/Upcoming */}
      {activeTab === 'movies' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-base font-serif font-bold">Add / Publish Movie Entry</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input placeholder="Movie Title *" value={movieTitle} onChange={(e) => setMovieTitle(e.target.value)} className="sm:col-span-2 px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
              <select value={movieIndustry} onChange={(e) => setMovieIndustry(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white">
                {CINEBHARAT_INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
              </select>
              <input placeholder="Languages (e.g. Telugu, Hindi)" value={movieLanguage} onChange={(e) => setMovieLanguage(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
              <input placeholder="Genre" value={movieGenre} onChange={(e) => setMovieGenre(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
              <input type="date" value={movieReleaseDate} onChange={(e) => setMovieReleaseDate(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
              <input placeholder="Director" value={movieDirector} onChange={(e) => setMovieDirector(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
              <select value={movieStatus} onChange={(e) => setMovieStatus(e.target.value as 'released' | 'upcoming')} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white">
                <option value="released">Released</option>
                <option value="upcoming">Upcoming</option>
              </select>
              <input placeholder="OTT Platform (optional)" value={movieOttPlatform} onChange={(e) => setMovieOttPlatform(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
              <input type="date" placeholder="OTT Release Date" value={movieOttDate} onChange={(e) => setMovieOttDate(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
              <input placeholder="Verified OTT Watch URL (https://...)" value={movieOttUrl} onChange={(e) => setMovieOttUrl(e.target.value)} className="sm:col-span-2 px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
              <textarea rows={3} placeholder="Movie synopsis..." value={movieSynopsis} onChange={(e) => setMovieSynopsis(e.target.value)} className="sm:col-span-2 px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
            </div>
            <button
              type="button"
              onClick={async () => {
                const ok = await manageAction({
                  action: 'upsert_movie',
                  title: movieTitle,
                  industry: movieIndustry,
                  language: movieLanguage,
                  genre: movieGenre,
                  releaseDate: movieReleaseDate,
                  releaseYear: movieReleaseDate ? Number(movieReleaseDate.slice(0, 4)) : 2026,
                  director: movieDirector,
                  synopsis: movieSynopsis,
                  status: movieStatus,
                  ottPlatform: movieOttPlatform,
                  ottReleaseDate: movieOttDate,
                  ottWatchUrl: movieOttUrl,
                  ottVerified: Boolean(movieOttPlatform && movieOttUrl),
                });
                if (ok) {
                  setMovieTitle('');
                  setMovieSynopsis('');
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs"
            >
              Save Movie Entry
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-base font-serif font-bold">Portal Movies ({moviesList.length})</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {moviesList.map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-black/40 border border-zinc-800 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-white">{m.title}</div>
                    <div className="text-zinc-400">{m.industry} · {m.status} {m.ott_platform ? `· OTT: ${m.ott_platform}` : ''}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => manageAction({ action: 'delete_movie', id: m.id })}
                    className="p-1.5 text-red-400 hover:bg-zinc-900 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Source-Cited Box Office */}
      {activeTab === 'box_office' && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4 max-w-2xl">
          <h3 className="text-base font-serif font-bold">Publish Verified Box Office Record</h3>
          <p className="text-xs text-zinc-400">
            Strict integrity rule: publishing verified box office numbers requires a valid https:// trade source URL and YYYY-MM-DD reported date. Otherwise mark as Data Not Available.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <select value={boMovieId} onChange={(e) => setBoMovieId(Number(e.target.value))} className="sm:col-span-2 px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white">
              <option value={0}>Select Movie...</option>
              {moviesList.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
            <select value={boDataStatus} onChange={(e) => setBoDataStatus(e.target.value as 'verified' | 'not_available')} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white">
              <option value="verified">Verified Source Numbers</option>
              <option value="not_available">Data Not Available</option>
            </select>
            <input placeholder="Verdict (e.g. Hit)" value={boVerdict} onChange={(e) => setBoVerdict(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
            <input type="number" placeholder="India Net (INR)" value={boDomestic} onChange={(e) => setBoDomestic(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
            <input type="number" placeholder="Worldwide (INR)" value={boWorldwide} onChange={(e) => setBoWorldwide(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
            <input placeholder="Source URL (https://...)" value={boSourceUrl} onChange={(e) => setBoSourceUrl(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
            <input type="date" value={boVerifiedDate} onChange={(e) => setBoVerifiedDate(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white" />
          </div>
          <button
            type="button"
            onClick={() =>
              manageAction({
                action: 'upsert_box_office',
                movieId: boMovieId,
                dataStatus: boDataStatus,
                domesticCollectionInr: boDomestic,
                worldwideCollectionInr: boWorldwide,
                sourceUrl: boSourceUrl,
                verifiedDate: boVerifiedDate,
                verdict: boVerdict,
              })
            }
            className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs"
          >
            Save Box Office Record
          </button>
        </div>
      )}

      {/* 4. Reviews & Moderation */}
      {activeTab === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-base font-serif font-bold">Publish Official Critic Review (0–10)</h3>
            <select value={criticMovieId} onChange={(e) => setCriticMovieId(Number(e.target.value))} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white">
              <option value={0}>Select Movie...</option>
              {moviesList.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
            <input type="number" min={0} max={10} step={0.5} value={criticRating} onChange={(e) => setCriticRating(Number(e.target.value))} className="w-32 px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <input placeholder="Critic Review Headline" value={criticTitle} onChange={(e) => setCriticTitle(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <textarea rows={3} placeholder="Detailed critic review..." value={criticBody} onChange={(e) => setCriticBody(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <button
              type="button"
              onClick={async () => {
                const ok = await manageAction({
                  action: 'write_critic_review',
                  movieId: criticMovieId,
                  rating: criticRating,
                  title: criticTitle,
                  body: criticBody,
                });
                if (ok) {
                  setCriticTitle('');
                  setCriticBody('');
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs"
            >
              Publish Critic Review
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-base font-serif font-bold">Audience Moderation Queue</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {reviewsList.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-black/40 border border-zinc-800 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="font-semibold">{r.reviewer_name} ({r.rating}/10)</span>
                    <span className="uppercase text-[#D4AF37]">{r.moderation_status}</span>
                  </div>
                  <p className="text-zinc-300">{r.body}</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => manageAction({ action: 'moderate_review', reviewId: r.id, decision: 'approved' })} className="px-2 py-1 rounded bg-emerald-700 text-white">Approve</button>
                    <button type="button" onClick={() => manageAction({ action: 'moderate_review', reviewId: r.id, decision: 'rejected' })} className="px-2 py-1 rounded bg-red-800 text-white">Reject</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Cinema News CMS */}
      {activeTab === 'news' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-base font-serif font-bold">Write Cinema News Story</h3>
            <input placeholder="Headline" value={newsTitle} onChange={(e) => setNewsTitle(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <div className="grid grid-cols-2 gap-3">
              <select value={newsCategory} onChange={(e) => setNewsCategory(e.target.value)} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white">
                {NEWS_CAT_OPTIONS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <select value={newsStatus} onChange={(e) => setNewsStatus(e.target.value as 'draft' | 'published')} className="px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white">
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
            <textarea rows={4} placeholder="Full news article..." value={newsContent} onChange={(e) => setNewsContent(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <button
              type="button"
              onClick={async () => {
                const ok = await manageAction({
                  action: 'upsert_news',
                  title: newsTitle,
                  category: newsCategory,
                  status: newsStatus,
                  content: newsContent,
                });
                if (ok) {
                  setNewsTitle('');
                  setNewsContent('');
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs"
            >
              Save Article
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
            <h3 className="text-base font-serif font-bold">Published & Draft Stories</h3>
            {newsList.map((n) => (
              <div key={n.id} className="p-3 rounded-xl bg-black/40 border border-zinc-800 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-white">{n.title}</div>
                  <div className="text-zinc-400">{n.category} · {n.status}</div>
                </div>
                <button type="button" onClick={() => manageAction({ action: 'delete_news', id: n.id })} className="text-red-400 p-1">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Ads & Google AdSense */}
      {activeTab === 'ads' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-base font-serif font-bold">Google AdSense Integration</h3>
            <p className="text-xs text-zinc-400">Requires real Publisher ID (ca-pub-XXXXXXXXXXXXXXXX). No fake revenue stats are ever fabricated.</p>
            <input placeholder="ca-pub-XXXXXXXXXXXXXXXX" value={adsenseId} onChange={(e) => setAdsenseId(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <button type="button" onClick={() => manageAction({ action: 'update_adsense', adsenseClientId: adsenseId, adsenseEnabled: Boolean(adsenseId) })} className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs">
              Save AdSense Configuration
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-base font-serif font-bold">Create Labelled Sponsored Ad Slot</h3>
            <input placeholder="Campaign Title" value={adTitle} onChange={(e) => setAdTitle(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <input placeholder="Sponsor Brand Name" value={adSponsor} onChange={(e) => setAdSponsor(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <input placeholder="Target URL (https://...)" value={adTargetUrl} onChange={(e) => setAdTargetUrl(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <button
              type="button"
              onClick={async () => {
                const ok = await manageAction({
                  action: 'upsert_ad',
                  title: adTitle,
                  sponsorName: adSponsor,
                  sponsorLabel: 'Sponsored',
                  targetUrl: adTargetUrl,
                  isActive: true,
                });
                if (ok) {
                  setAdTitle('');
                  setAdSponsor('');
                  setAdTargetUrl('');
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs"
            >
              Add Sponsored Placement ({adsList.length})
            </button>
          </div>
        </div>
      )}

      {/* 7. 7-Role RBAC Team */}
      {activeTab === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
            <h3 className="text-base font-serif font-bold flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#D4AF37]" /> Assign Portal Staff Role
            </h3>
            <input type="email" placeholder="Staff User Email" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white" />
            <select value={staffRole} onChange={(e) => setStaffRole(e.target.value)} className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-white">
              {CINEBHARAT_RBAC_ROLES.map((r) => (
                <option key={r.key} value={r.key}>{r.label} ({r.key})</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => manageAction({ action: 'assign_role', userEmail: staffEmail, portalRole: staffRole })}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs"
            >
              Assign Role
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
            <h3 className="text-base font-serif font-bold">Assigned Portal Team ({rolesList.length})</h3>
            {rolesList.map((r) => (
              <div key={r.user_email} className="p-3 rounded-xl bg-black/40 border border-zinc-800 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold">{r.user_email}</div>
                  <div className="text-[#D4AF37]">{r.portal_role}</div>
                </div>
                <button type="button" onClick={() => manageAction({ action: 'remove_role', userEmail: r.user_email })} className="text-red-400">
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. Honest Health Checks */}
      {activeTab === 'health' && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-serif font-bold">Portal Live Health Diagnostics</h3>
            <button type="button" onClick={() => loadPortalDetails(selectedWebsiteId)} className="inline-flex items-center gap-1 text-xs text-[#D4AF37]">
              <RefreshCw className="w-3.5 h-3.5" /> Re-check
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {Object.entries(healthData?.checks || {}).map(([key, check]: [string, any]) => {
              const label =
                check?.status ??
                (key === 'integrations'
                  ? `AdSense: ${check?.adsense || 'setup_required'}`
                  : key === 'contentCounts'
                  ? `${check?.movies ?? 0} movies · ${check?.publishedNews ?? 0} news`
                  : 'checked');
              const detail =
                check?.detail ??
                (key === 'integrations'
                  ? `Ad Payments: ${check?.onlineAdvertiserPayments || 'manual_enquiry_only'}`
                  : check?.url || '');
              return (
                <div key={key} className="p-3.5 rounded-xl border border-zinc-800 bg-black/40 space-y-1">
                  <div className="uppercase text-zinc-400 font-semibold">{key}</div>
                  <div className="text-sm font-bold text-[#D4AF37]">{String(label)}</div>
                  {detail && <div className="text-zinc-400">{String(detail)}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 9. SHA-256 Backups & Restore */}
      {activeTab === 'backups' && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-serif font-bold">SHA-256 Verified Portal Backups</h3>
              <p className="text-xs text-zinc-400">Snapshots store portal configuration & content with cryptographic SHA-256 verification prior to restore.</p>
            </div>
            <button
              type="button"
              onClick={() => manageAction({ action: 'create', label: `Manual Snapshot ${new Date().toISOString().slice(0, 10)}` }, '/api/cinebharat/backups')}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-black font-bold text-xs"
            >
              Create Backup Snapshot
            </button>
          </div>

          <div className="space-y-2">
            {backupsList.map((b) => (
              <div key={b.id} className="p-3 rounded-xl border border-zinc-800 bg-black/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-white">{b.snapshot_label}</div>
                  <div className="text-zinc-500 font-mono text-[11px]">SHA-256: {String(b.checksum_sha256).slice(0, 24)}...</div>
                </div>
                <button
                  type="button"
                  onClick={() => manageAction({ action: 'restore', backupId: b.id }, '/api/cinebharat/backups')}
                  className="px-3 py-1.5 rounded border border-amber-600/60 text-amber-300 hover:bg-amber-950/40"
                >
                  Verify & Restore
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 10. Customer Help Centre */}
      {activeTab === 'help' && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <h3 className="text-lg font-serif font-bold flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#D4AF37]" /> CineBharat Customer Help Centre & Operations Guide
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-zinc-300">
            <div className="p-4 rounded-xl bg-black/40 border border-zinc-800 space-y-1.5">
              <div className="font-bold text-[#D4AF37]">Publishing Movies, OTT & Box Office</div>
              <p>Always fill accurate release dates and verified HTTPS OTT watch URLs. Box Office rows require a trade Source URL and Reported Date or show Data Not Available.</p>
            </div>
            <div className="p-4 rounded-xl bg-black/40 border border-zinc-800 space-y-1.5">
              <div className="font-bold text-[#D4AF37]">Domain, SSL & AdSense</div>
              <p>Connect your custom domain in the main Domain & Hosting tab, inspect Health Checks here, and supply a verified Google AdSense publisher ID (ca-pub-...) when approved.</p>
            </div>
            <div className="p-4 rounded-xl bg-black/40 border border-zinc-800 space-y-1.5">
              <div className="font-bold text-[#D4AF37]">Revision Undo & SHA-256 Backups</div>
              <p>Every theme edit records a snapshot in revision history so you can undo immediately, and Backups verify SHA-256 checksums before restoring.</p>
            </div>
            <div className="p-4 rounded-xl bg-black/40 border border-zinc-800 space-y-1.5">
              <div className="font-bold text-[#D4AF37]">Official VIJAY VISUALS Platform Support</div>
              <p>For billing, licence transfer, or custom domain troubleshooting, raise a ticket via the Customer Support desk inside your dashboard.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
