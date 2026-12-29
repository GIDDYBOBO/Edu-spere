import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  EDUCATION_INTELLIGENCE_CATEGORIES,
  type EducationIntelligenceCategory,
  type IntelligenceArticle,
  type IntelligenceEducationLevel,
  type NewsArticle,
} from '../types';
import {
  fetchPublicIntelligenceArticles,
  fetchPublishedIntelligenceFromFirestoreFallback,
  type PublicIntelligenceSourceSummary,
} from '../services/intelligenceService';
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  Globe,
  GraduationCap,
  Landmark,
  Newspaper,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { MEDIA_ASSETS, resolveImageUrl } from '../lib/media';

const ADMISSIONS_EXAM_CATEGORIES = new Set<EducationIntelligenceCategory>([
  'JAMB and UTME',
  'WAEC, NECO and NABTEB',
  'Admissions and Matriculation',
  'Examination Timetables and Results',
]);

const SCHOLARSHIP_OPPORTUNITY_CATEGORIES = new Set<EducationIntelligenceCategory>([
  'Scholarships and Grants',
  'Student Opportunities',
  'International Scholarships and Study Opportunities',
]);

const INSTITUTION_UPDATE_CATEGORIES = new Set<EducationIntelligenceCategory>([
  'University Updates',
  'Polytechnic Updates',
  'College of Education Updates',
  'Primary and Secondary School Updates',
  'Accreditation and Approved Programmes',
  'School Fees and Academic Calendars',
  'School Closures and Resumption',
]);

const LEVEL_OPTIONS: { value: 'all' | IntelligenceEducationLevel; label: string }[] = [
  { value: 'all', label: 'All Levels' },
  { value: 'University', label: 'University' },
  { value: 'Polytechnic', label: 'Polytechnic' },
  { value: 'College of Education', label: 'College of Education' },
  { value: 'Secondary & Primary', label: 'Secondary & Primary' },
  { value: 'Examination Body', label: 'Examination Body' },
  { value: 'International', label: 'International' },
];

function formatShortDate(iso: string): string {
  if (!iso) return 'Recent';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Pending first cycle';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getSourceAuthenticityLabel(article: IntelligenceArticle): {
  label: string;
  toneClass: string;
} {
  if (article.is_official) {
    return {
      label: 'Official Body / Verified Registry',
      toneClass: 'text-emerald-700',
    };
  }
  if (article.source_type === 'international' || article.country !== 'Nigeria') {
    return {
      label: 'International Education Source',
      toneClass: 'text-sky-700',
    };
  }
  return {
    label: 'Verified Education Media',
    toneClass: 'text-teal-700',
  };
}

export const NewsView: React.FC = () => {
  const { news, publicInstitutions, openInstitutionProfile } = useApp();

  const [articles, setArticles] = useState<IntelligenceArticle[]>([]);
  const [sources, setSources] = useState<PublicIntelligenceSourceSummary[]>([]);
  const [meta, setMeta] = useState<{
    total_published: number;
    last_sync_at: string | null;
    last_sync_status?: 'completed' | 'partial' | 'failed' | null;
    next_sync_at: string | null;
    sync_interval_minutes: number;
    healthy_sources?: number;
    degraded_sources?: number;
    failed_sources?: number;
    disabled_sources?: number;
    unconfigured_sources?: number;
    storage_healthy?: boolean;
    storage_mode?: 'local_json' | 'temp_fallback' | 'memory_only';
    storage_error?: string | null;
  }>({
    total_published: 0,
    last_sync_at: null,
    next_sync_at: null,
    sync_interval_minutes: 15,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usedFallback, setUsedFallback] = useState<boolean>(false);

  // Filters (Section G)
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedInstitutionId, setSelectedInstitutionId] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedSourceId, setSelectedSourceId] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [officialOnly, setOfficialOnly] = useState<boolean>(false);

  // Active reading modal
  const [activeIntelligenceArticle, setActiveIntelligenceArticle] =
    useState<IntelligenceArticle | null>(null);
  const [activeEditorialArticle, setActiveEditorialArticle] = useState<NewsArticle | null>(null);

  const loadIntelligenceFeed = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setUsedFallback(false);
    try {
      const resp = await fetchPublicIntelligenceArticles({ limit: 150 });
      setArticles(resp.articles);
      setSources(resp.sources);
      setMeta(resp.meta);
    } catch (err) {
      try {
        const fallbackArticles = await fetchPublishedIntelligenceFromFirestoreFallback();
        if (fallbackArticles.length > 0) {
          setArticles(fallbackArticles);
          setUsedFallback(true);
        } else {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Unable to reach the automated Education Intelligence feed.'
          );
        }
      } catch {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to reach the automated Education Intelligence feed.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIntelligenceFeed();
  }, [loadIntelligenceFeed]);

  const hasActiveFilters = useMemo(() => {
    return (
      searchQuery.trim() !== '' ||
      selectedCategory !== 'all' ||
      selectedCountry !== 'all' ||
      selectedInstitutionId !== 'all' ||
      selectedLevel !== 'all' ||
      selectedSourceId !== 'all' ||
      dateFrom !== '' ||
      dateTo !== '' ||
      officialOnly
    );
  }, [
    searchQuery,
    selectedCategory,
    selectedCountry,
    selectedInstitutionId,
    selectedLevel,
    selectedSourceId,
    dateFrom,
    dateTo,
    officialOnly,
  ]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedCountry('all');
    setSelectedInstitutionId('all');
    setSelectedLevel('all');
    setSelectedSourceId('all');
    setDateFrom('');
    setDateTo('');
    setOfficialOnly(false);
  };

  const matchedInstitutionsOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const art of articles) {
      if (art.institution_id) {
        const inst = publicInstitutions.find((p) => p.id === art.institution_id);
        map.set(art.institution_id, art.institution_name || inst?.name || art.institution_id);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [articles, publicInstitutions]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((art) => {
      if (selectedCategory !== 'all' && art.category !== selectedCategory) return false;
      if (selectedCountry === 'Nigeria' && art.country !== 'Nigeria') return false;
      if (selectedCountry === 'International' && art.country === 'Nigeria') return false;
      if (selectedInstitutionId !== 'all' && art.institution_id !== selectedInstitutionId) {
        return false;
      }
      if (selectedLevel !== 'all' && art.education_level !== selectedLevel) return false;
      if (selectedSourceId !== 'all' && art.source_id !== selectedSourceId) return false;
      if (officialOnly && !art.is_official) return false;
      if (dateFrom) {
        const pub = art.published_at.slice(0, 10);
        if (pub < dateFrom) return false;
      }
      if (dateTo) {
        const pub = art.published_at.slice(0, 10);
        if (pub > dateTo) return false;
      }
      if (q) {
        const hay = `${art.title} ${art.description} ${art.source_name} ${art.category} ${
          art.institution_name || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    articles,
    searchQuery,
    selectedCategory,
    selectedCountry,
    selectedInstitutionId,
    selectedLevel,
    selectedSourceId,
    officialOnly,
    dateFrom,
    dateTo,
  ]);

  // Section A: Featured Education Stories
  const featuredArticles = useMemo(() => {
    const featured = articles.filter((a) => a.is_featured || a.is_official);
    return (featured.length >= 3 ? featured : articles).slice(0, 3);
  }, [articles]);

  // Section B: Latest Education News
  const latestArticles = useMemo(() => articles.slice(0, 9), [articles]);

  // Section C: Admissions & Examinations
  const admissionsExamArticles = useMemo(
    () => articles.filter((a) => ADMISSIONS_EXAM_CATEGORIES.has(a.category)).slice(0, 6),
    [articles]
  );

  // Section D: Scholarships & Opportunities
  const scholarshipArticles = useMemo(
    () => articles.filter((a) => SCHOLARSHIP_OPPORTUNITY_CATEGORIES.has(a.category)).slice(0, 6),
    [articles]
  );

  // Section E: University & Institution Updates
  const institutionArticles = useMemo(
    () =>
      articles
        .filter((a) => Boolean(a.institution_id) || INSTITUTION_UPDATE_CATEGORIES.has(a.category))
        .slice(0, 6),
    [articles]
  );

  // Section F: International Education
  const internationalArticles = useMemo(
    () =>
      articles
        .filter(
          (a) =>
            a.country !== 'Nigeria' ||
            a.category === 'International Education News' ||
            a.category === 'International Scholarships and Study Opportunities'
        )
        .slice(0, 6),
    [articles]
  );

  const renderArticleCard = (article: IntelligenceArticle, compact = false) => {
    const authMeta = getSourceAuthenticityLabel(article);
    const hasCustomImage = Boolean(article.image_url);

    return (
      <article
        key={article.id}
        onClick={() => setActiveIntelligenceArticle(article)}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-slate-300 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
      >
        <div>
          {!compact && (
            <div className="h-44 bg-slate-900 overflow-hidden relative">
              <img
                src={resolveImageUrl(
                  hasCustomImage ? article.image_url : MEDIA_ASSETS.campusBuilding,
                  MEDIA_ASSETS.campusBuilding
                )}
                alt={article.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== MEDIA_ASSETS.campusBuilding) {
                    e.currentTarget.src = MEDIA_ASSETS.campusBuilding;
                  }
                }}
              />
              {article.is_official && (
                <div className="absolute top-3 left-3 bg-emerald-950/90 text-emerald-300 border border-emerald-500/40 px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 shadow-sm">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Official Source</span>
                </div>
              )}
            </div>
          )}

          <div className="p-5 space-y-2.5">
            {/* Unboxed Clean Metadata Separators */}
            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-slate-500">
              <span className={`font-semibold ${authMeta.toneClass}`}>{article.source_name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatShortDate(article.published_at)}</span>
              <span aria-hidden="true">·</span>
              <span>{article.country}</span>
            </div>

            <div className="text-[11px] font-semibold text-teal-800">{article.category}</div>

            <h3 className="text-base font-bold text-slate-900 leading-snug group-hover:text-teal-700 transition-colors line-clamp-2">
              {article.title}
            </h3>

            <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
              {article.description}
            </p>

            {article.institution_name && (
              <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-600 font-medium">
                <Building2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span className="truncate">{article.institution_name}</span>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs gap-3">
          <span className="text-teal-700 font-semibold flex items-center gap-1">
            <span>Inspect Summary</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>

          <a
            href={article.article_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-slate-600 hover:text-slate-900 font-medium inline-flex items-center gap-1 shrink-0"
            title={`Open original article at ${article.source_name}`}
          >
            <span>Source</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </article>
    );
  };

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Header Hero */}
        <div className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <span>Automated Education Intelligence Centre</span>
            <span>·</span>
            <span>Verified Official &amp; Global Feeds</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Nigerian &amp; International Education News Desk
          </h1>
          <p className="text-sm text-slate-300 max-w-3xl mx-auto leading-relaxed">
            Continuously updated intelligence from the Federal Ministry of Education, NUC, NBTE,
            verified Nigerian education journalism, and international scholarship bodies—filtered
            strictly for education relevance and deduplicated automatically.
          </p>

          {/* Sync Status Strip */}
          <div className="pt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-300 border-t border-slate-800/80 max-w-3xl mx-auto">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <strong className="text-white font-mono tabular-nums">
                {meta.total_published || articles.length}
              </strong>{' '}
              published stories
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-teal-400" />
              <span>Last synced:</span>
              <span className="text-white font-mono tabular-nums">
                {formatDateTime(meta.last_sync_at)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Every {meta.sync_interval_minutes} min</span>
            </span>
            <button
              type="button"
              onClick={() => void loadIntelligenceFeed()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-white font-medium transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Feed</span>
            </button>
          </div>
        </div>

        {/* Section G: Filters & Search */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Filter &amp; Search Education Intelligence
              </h2>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                Clear All Filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {/* Keyword Search */}
            <div className="sm:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search JAMB, NUC, scholarships, ASUU, polytechnics, university..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            {/* Category */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              aria-label="Filter by category"
            >
              <option value="all">All 20 Education Categories</option>
              {EDUCATION_INTELLIGENCE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {/* Country / Geography */}
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              aria-label="Filter by geography"
            >
              <option value="all">Nigeria &amp; International</option>
              <option value="Nigeria">Nigeria Only</option>
              <option value="International">International Only</option>
            </select>

            {/* Education Level */}
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              aria-label="Filter by education level"
            >
              {LEVEL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Institution */}
            <select
              value={selectedInstitutionId}
              onChange={(e) => setSelectedInstitutionId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              aria-label="Filter by Nigerian institution"
            >
              <option value="all">All Institutions</option>
              {matchedInstitutionsOptions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>

            {/* Source Publisher */}
            <select
              value={selectedSourceId}
              onChange={(e) => setSelectedSourceId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              aria-label="Filter by news source"
            >
              <option value="all">All Active Publishers</option>
              {sources
                .filter((s) => s.enabled || s.articles_imported_count > 0)
                .map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.name} {src.is_official_source ? '(Official)' : ''}
                  </option>
                ))}
            </select>

            {/* Date Range + Official Only Toggle */}
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                title="From publication date"
                className="w-1/2 px-2 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                title="To publication date"
                className="w-1/2 px-2 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={officialOnly}
                onChange={(e) => setOfficialOnly(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>Show verified official government &amp; regulatory sources only</span>
            </label>

            <span className="text-slate-500 font-mono tabular-nums">
              Showing {filteredArticles.length} of {articles.length} articles
              {usedFallback ? ' · Cached Firestore snapshot' : ''}
            </span>
          </div>
        </section>

        {/* Loading / Error State */}
        {loading && articles.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            Synchronizing verified Nigerian and international education feeds...
          </div>
        )}

        {errorMsg && articles.length === 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => void loadIntelligenceFeed()}
              className="px-3.5 py-1.5 bg-amber-900 text-white rounded-lg font-semibold shrink-0"
            >
              Retry Feed
            </button>
          </div>
        )}

        {/* FILTERED RESULTS VIEW OR MULTI-SECTION STRUCTURED VIEW */}
        {hasActiveFilters ? (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-lg font-bold text-slate-900">
                Filtered Intelligence Results ({filteredArticles.length})
              </h2>
            </div>

            {filteredArticles.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  No published education stories match these exact filters.
                </p>
                <p className="text-xs text-slate-500">
                  Try clearing date bounds, switching category, or broadening your keyword search.
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-2 px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="responsive-grid-3">
                {filteredArticles.map((art) => renderArticleCard(art))}
              </div>
            )}
          </section>
        ) : (
          <div className="space-y-10">
            {/* A. Featured Education Stories */}
            {featuredArticles.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-teal-700" />
                    <h2 className="text-lg font-bold text-slate-900">
                      Featured Education Stories
                    </h2>
                  </div>
                  <span className="text-xs text-slate-500">
                    Highlighted official &amp; priority updates
                  </span>
                </div>
                <div className="responsive-grid-3">
                  {featuredArticles.map((art) => renderArticleCard(art))}
                </div>
              </section>
            )}

            {/* B. Latest Education News */}
            {latestArticles.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <Newspaper className="w-4 h-4 text-teal-700" />
                    <h2 className="text-lg font-bold text-slate-900">
                      Latest Education News
                    </h2>
                  </div>
                  <span className="text-xs text-slate-500">
                    Newest education publications across all sources
                  </span>
                </div>
                <div className="responsive-grid-3">
                  {latestArticles.map((art) => renderArticleCard(art))}
                </div>
              </section>
            )}

            {/* C. Admissions & Examinations */}
            {admissionsExamArticles.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-teal-700" />
                    <h2 className="text-lg font-bold text-slate-900">
                      Admissions &amp; Examinations
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('Admissions and Matriculation')}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Filter Admissions
                  </button>
                </div>
                <div className="responsive-grid-3">
                  {admissionsExamArticles.map((art) => renderArticleCard(art, true))}
                </div>
              </section>
            )}

            {/* D. Scholarships & Opportunities */}
            {scholarshipArticles.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-teal-700" />
                    <h2 className="text-lg font-bold text-slate-900">
                      Scholarships &amp; Student Opportunities
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('Scholarships and Grants')}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Filter Scholarships
                  </button>
                </div>
                <div className="responsive-grid-3">
                  {scholarshipArticles.map((art) => renderArticleCard(art))}
                </div>
              </section>
            )}

            {/* E. University & Institution Updates */}
            {institutionArticles.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <Landmark className="w-4 h-4 text-teal-700" />
                    <h2 className="text-lg font-bold text-slate-900">
                      University &amp; Institution Updates
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('University Updates')}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    View University Updates
                  </button>
                </div>
                <div className="responsive-grid-3">
                  {institutionArticles.map((art) => renderArticleCard(art, true))}
                </div>
              </section>
            )}

            {/* F. International Education */}
            {internationalArticles.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-teal-700" />
                    <h2 className="text-lg font-bold text-slate-900">
                      International Education &amp; Global Study
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCountry('International')}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Filter International
                  </button>
                </div>
                <div className="responsive-grid-3">
                  {internationalArticles.map((art) => renderArticleCard(art))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Active Sources Transparency Directory */}
        {sources.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Official Agencies &amp; Monitored Education Publishers
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">
                Only verified government/regulatory domains carry the Official label
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              {sources.map((src) => {
                const statusBadge =
                  src.integration_type === 'pending_official'
                    ? { label: 'Awaiting Official Config', cls: 'text-amber-700' }
                    : src.health_status === 'failed'
                    ? { label: 'Failed', cls: 'text-red-700 font-semibold' }
                    : src.health_status === 'degraded'
                    ? { label: 'Degraded', cls: 'text-amber-700 font-semibold' }
                    : src.health_status === 'disabled'
                    ? { label: 'Disabled', cls: 'text-slate-500' }
                    : src.health_status === 'unconfigured'
                    ? { label: 'Unconfigured', cls: 'text-amber-700' }
                    : { label: 'Healthy', cls: 'text-emerald-700 font-semibold' };

                const lastTs = src.last_success_at || src.last_checked_at;
                return (
                  <a
                    key={src.id}
                    href={src.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`p-3 border rounded-lg hover:border-teal-500 transition-colors flex flex-col justify-between gap-1.5 ${
                      src.health_status === 'failed'
                        ? 'bg-red-50/40 border-red-200'
                        : src.health_status === 'degraded'
                        ? 'bg-amber-50/40 border-amber-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-slate-900 leading-snug">{src.name}</span>
                      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span
                        className={
                          src.is_official_source
                            ? 'text-emerald-700 font-semibold'
                            : 'text-slate-600'
                        }
                      >
                        {src.is_official_source ? 'Official Agency' : src.country}
                      </span>
                      <span className={statusBadge.cls}>{statusBadge.label}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                      <span>{src.articles_imported_count} imported</span>
                      <span>
                        {lastTs ? `Checked ${formatShortDate(lastTs)}` : 'Not yet checked'}
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
            {meta?.storage_healthy === false && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2 text-xs">
                <strong>Storage Notice:</strong>{' '}
                {meta.storage_error ||
                  `Intelligence persistence is running in ${meta.storage_mode || 'fallback'} mode.`}
              </div>
            )}
          </section>
        )}

        {/* Preserved Existing EduSphere Editorial Circulars */}
        {news.length > 0 && (
          <section className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-slate-700" />
                <h2 className="text-base font-bold text-slate-900">
                  EduSphere Editorial &amp; Institutional Circulars
                </h2>
              </div>
              <span className="text-xs text-slate-500">Curated internal platform bulletins</span>
            </div>

            <div className="responsive-grid-3">
              {news.map((article) => (
                <div
                  key={article.id}
                  onClick={() => setActiveEditorialArticle(article)}
                  className="bg-white border border-slate-200 rounded-xl p-5 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center flex-wrap gap-x-2 text-xs text-slate-500">
                      <span className="font-semibold text-teal-800">{article.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {article.publishedAt.split('T')[0]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{article.readTime}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {article.title}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{article.summary}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-teal-700 font-semibold">
                    <span>Read Circular</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Section H: Automated Intelligence Article Details Modal */}
      {activeIntelligenceArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setActiveIntelligenceArticle(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 sm:p-8 space-y-5 my-8 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start border-b border-slate-200 pb-4 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center flex-wrap gap-2 text-xs">
                  <span
                    className={`font-semibold ${
                      getSourceAuthenticityLabel(activeIntelligenceArticle).toneClass
                    }`}
                  >
                    {getSourceAuthenticityLabel(activeIntelligenceArticle).label}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-semibold text-teal-800">
                    {activeIntelligenceArticle.category}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                  {activeIntelligenceArticle.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveIntelligenceArticle(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md shrink-0"
                aria-label="Close article details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeIntelligenceArticle.image_url && (
              <img
                src={resolveImageUrl(
                  activeIntelligenceArticle.image_url,
                  MEDIA_ASSETS.campusBuilding
                )}
                alt={activeIntelligenceArticle.title}
                className="w-full h-56 object-cover rounded-lg border border-slate-200"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== MEDIA_ASSETS.campusBuilding) {
                    e.currentTarget.src = MEDIA_ASSETS.campusBuilding;
                  }
                }}
              />
            )}

            {/* Summary Excerpt (Copyright-safe summary only, never full scraped article body) */}
            <div className="bg-slate-50 border-l-4 border-teal-600 rounded-r-lg p-4 text-sm text-slate-800 leading-relaxed">
              {activeIntelligenceArticle.description}
            </div>

            {/* Full Attribution & Classification Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div>
                <span className="text-slate-500 block">Original Publisher</span>
                <a
                  href={activeIntelligenceArticle.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-slate-900 hover:text-teal-700 inline-flex items-center gap-1"
                >
                  <span>{activeIntelligenceArticle.source_name}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div>
                <span className="text-slate-500 block">Geography &amp; Level</span>
                <span className="font-semibold text-slate-900">
                  {activeIntelligenceArticle.country} · {activeIntelligenceArticle.education_level}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Published Date</span>
                <span className="font-mono text-slate-900">
                  {formatDateTime(activeIntelligenceArticle.published_at)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Retrieved by EduSphere</span>
                <span className="font-mono text-slate-900">
                  {formatDateTime(activeIntelligenceArticle.retrieved_at)}
                </span>
              </div>
            </div>

            {activeIntelligenceArticle.institution_id && (
              <div className="flex items-center justify-between bg-teal-50 border border-teal-200 rounded-lg px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-teal-950 font-medium">
                  <Building2 className="w-4 h-4 text-teal-700" />
                  <span>
                    Related Institution:{' '}
                    <strong>{activeIntelligenceArticle.institution_name}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const instId = activeIntelligenceArticle.institution_id;
                    setActiveIntelligenceArticle(null);
                    if (instId) openInstitutionProfile(instId);
                  }}
                  className="font-semibold text-teal-800 hover:underline"
                >
                  View School Profile →
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Attribution preserved. Full story remains on publisher domain.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveIntelligenceArticle(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold"
                >
                  Close
                </button>
                <a
                  href={activeIntelligenceArticle.article_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <span>Read Original Article on {activeIntelligenceArticle.source_name}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Existing Editorial Bulletin Detail Reading Modal */}
      {activeEditorialArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setActiveEditorialArticle(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 sm:p-8 space-y-5 my-8 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start border-b border-slate-200 pb-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-teal-800 font-medium">
                  <span>{activeEditorialArticle.category}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {activeEditorialArticle.publishedAt.split('T')[0]}
                  </span>
                  <span>·</span>
                  <span>{activeEditorialArticle.readTime}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {activeEditorialArticle.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveEditorialArticle(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeEditorialArticle.imageUrl && (
              <img
                src={resolveImageUrl(activeEditorialArticle.imageUrl, MEDIA_ASSETS.campusBuilding)}
                alt={activeEditorialArticle.title}
                className="w-full h-60 object-cover rounded-lg"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== MEDIA_ASSETS.campusBuilding) {
                    e.currentTarget.src = MEDIA_ASSETS.campusBuilding;
                  }
                }}
              />
            )}

            <div className="prose prose-sm text-xs sm:text-sm text-slate-700 leading-relaxed space-y-3">
              <p className="font-medium text-slate-900 bg-slate-50 p-3 rounded-lg border-l-2 border-teal-600">
                {activeEditorialArticle.summary}
              </p>
              <p>{activeEditorialArticle.content}</p>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveEditorialArticle(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
