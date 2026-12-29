import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  LiveScholarshipPost,
  LiveScholarshipTier,
  ScholarshipProviderHealth,
  ScholarshipProviderHealthStatus,
} from '../types';
import { evaluateScholarshipStatus } from '../utils/scholarshipStatus';
import {
  Search,
  Clock,
  ExternalLink,
  CheckCircle2,
  RefreshCw,
  Loader2,
  Globe,
  AlertCircle,
  AlertTriangle,
  Archive,
} from 'lucide-react';

const TIER_TABS: ('All' | LiveScholarshipTier)[] = [
  'All',
  'Secondary School',
  'Undergraduate & Tertiary',
  'Internships',
  'Masters',
  'PhD',
  'Research & Other',
];

const TIER_BADGE_STYLES: Record<LiveScholarshipTier, string> = {
  'Secondary School': 'bg-teal-50 text-teal-800 border-teal-200',
  'Undergraduate & Tertiary': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Internships': 'bg-sky-50 text-sky-800 border-sky-200',
  'Masters': 'bg-slate-100 text-slate-700 border-slate-200',
  'PhD': 'bg-slate-100 text-slate-700 border-slate-200',
  'Research & Other': 'bg-slate-100 text-slate-700 border-slate-200',
};

const PROVIDER_STATUS_LABELS: Record<ScholarshipProviderHealthStatus, { label: string; style: string }> = {
  healthy: { label: 'Healthy', style: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  degraded: { label: 'Degraded', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  failed: { label: 'Failed', style: 'bg-red-50 text-red-800 border-red-200' },
  disabled: { label: 'Disabled', style: 'bg-slate-100 text-slate-600 border-slate-200' },
  awaiting_configuration: { label: 'Awaiting config', style: 'bg-sky-50 text-sky-800 border-sky-200' },
};

type BaselineStatusFilter = 'active_upcoming' | 'all' | 'expired';

interface LiveFeedMeta {
  fetchedAt?: string;
  cached?: boolean;
  stale?: boolean;
  errorCode?: string;
  warnings?: string[];
  source?: string;
  providers?: ScholarshipProviderHealth[];
  duplicatesRemoved?: number;
  expiredRemoved?: number;
}

export const ScholarshipsView: React.FC = () => {
  const { scholarships } = useApp();
  const [liveItems, setLiveItems] = useState<LiveScholarshipPost[]>([]);
  const [feedMeta, setFeedMeta] = useState<LiveFeedMeta | null>(null);
  const [loadingLive, setLoadingLive] = useState<boolean>(true);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [selectedTier, setSelectedTier] = useState<'All' | LiveScholarshipTier>('All');
  const [filterType, setFilterType] = useState('all');
  const [filterApplicantCountry, setFilterApplicantCountry] = useState('all');
  const [filterDestination, setFilterDestination] = useState('all');
  const [filterFunding, setFilterFunding] = useState('all');
  const [filterProvider, setFilterProvider] = useState('all');
  const [fullyFundedOnly, setFullyFundedOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<BaselineStatusFilter>('active_upcoming');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchLiveFeed = async (forceRefresh = false) => {
    setLoadingLive(true);
    setLiveError(null);
    try {
      const resp = await fetch(`/api/scholarships/live${forceRefresh ? '?refresh=true' : ''}`);
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        setLiveItems([]);
        setFeedMeta({
          fetchedAt: json.checkedAt,
          cached: false,
          stale: false,
          errorCode: json.errorCode,
          warnings: Array.isArray(json.warnings) ? json.warnings : [],
          source: json.source,
          providers: Array.isArray(json.providers) ? json.providers : [],
        });
        throw new Error(json.error || 'Live scholarship feed is currently unavailable.');
      }
      setLiveItems(Array.isArray(json.items) ? json.items : []);
      setFeedMeta({
        fetchedAt: json.fetchedAt,
        cached: Boolean(json.cached),
        stale: Boolean(json.stale),
        errorCode: json.errorCode,
        warnings: Array.isArray(json.warnings) ? json.warnings : [],
        source: json.source,
        providers: Array.isArray(json.providers) ? json.providers : [],
        duplicatesRemoved: typeof json.duplicatesRemoved === 'number' ? json.duplicatesRemoved : 0,
        expiredRemoved: typeof json.expiredRemoved === 'number' ? json.expiredRemoved : 0,
      });
    } catch (err: unknown) {
      setLiveError(err instanceof Error ? err.message : 'Unable to reach live scholarship feed.');
    } finally {
      setLoadingLive(false);
    }
  };

  useEffect(() => {
    fetchLiveFeed(false);
  }, []);

  const facetOptions = useMemo(() => {
    const countries = new Set<string>();
    const destinations = new Set<string>();
    const providers = new Set<string>();
    for (const item of liveItems) {
      (item.eligibleCountries || []).forEach((c) => countries.add(c));
      (item.studyDestination || []).forEach((d) => destinations.add(d));
      if (item.sourceName) providers.add(item.sourceName);
    }
    for (const sch of scholarships) {
      (sch.eligibleCountries || []).forEach((c) => countries.add(c));
      (sch.studyDestination || []).forEach((d) => destinations.add(d));
      if (sch.providerName) providers.add(sch.providerName);
    }
    return {
      countries: Array.from(countries).sort(),
      destinations: Array.from(destinations).sort(),
      providers: Array.from(providers).sort(),
    };
  }, [liveItems, scholarships]);

  const filteredLive = useMemo(() => {
    return liveItems.filter((item) => {
      if (selectedTier !== 'All' && item.tierCategory !== selectedTier) {
        return false;
      }
      if (filterApplicantCountry !== 'all' && !(item.eligibleCountries || []).includes(filterApplicantCountry)) {
        return false;
      }
      if (filterDestination !== 'all' && !(item.studyDestination || []).includes(filterDestination)) {
        return false;
      }
      if (filterFunding !== 'all' && (item.fundingType || 'unknown') !== filterFunding) {
        return false;
      }
      if (filterProvider !== 'all' && item.sourceName !== filterProvider) {
        return false;
      }
      if (fullyFundedOnly && !item.isFullyFunded) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.sourceName.toLowerCase().includes(q) ||
          item.categories.some((c) => c.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [
    liveItems,
    selectedTier,
    filterApplicantCountry,
    filterDestination,
    filterFunding,
    filterProvider,
    fullyFundedOnly,
    searchQuery,
  ]);

  const evaluatedBaseline = useMemo(() => {
    const now = new Date();
    return scholarships.map((scholarship) => ({
      scholarship,
      evaluation: evaluateScholarshipStatus(scholarship, now),
    }));
  }, [scholarships]);

  const baselineCounts = useMemo(() => {
    const activeUpcoming = evaluatedBaseline.filter((e) => e.evaluation.isActiveOrUpcoming).length;
    const expired = evaluatedBaseline.filter((e) => e.evaluation.isExpired).length;
    return { activeUpcoming, expired, total: evaluatedBaseline.length };
  }, [evaluatedBaseline]);

  const filteredBaseline = useMemo(() => {
    return evaluatedBaseline.filter(({ scholarship: s, evaluation }) => {
      if (statusFilter === 'active_upcoming' && !evaluation.isActiveOrUpcoming) {
        return false;
      }
      if (statusFilter === 'expired' && !evaluation.isExpired) {
        return false;
      }
      if (filterType !== 'all' && s.providerType !== filterType) {
        return false;
      }
      if (filterApplicantCountry !== 'all' && !(s.eligibleCountries || []).includes(filterApplicantCountry)) {
        return false;
      }
      if (filterDestination !== 'all' && !(s.studyDestination || []).includes(filterDestination)) {
        return false;
      }
      if (filterFunding !== 'all' && (s.fundingType || 'unknown') !== filterFunding) {
        return false;
      }
      if (filterProvider !== 'all' && s.providerName !== filterProvider) {
        return false;
      }
      if (fullyFundedOnly && !s.isFullyFunded) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.title.toLowerCase().includes(q) ||
          s.providerName.toLowerCase().includes(q) ||
          (s.sourceName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    evaluatedBaseline,
    statusFilter,
    filterType,
    filterApplicantCountry,
    filterDestination,
    filterFunding,
    filterProvider,
    fullyFundedOnly,
    searchQuery,
  ]);

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Header Hero */}
        <div className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <span>Global &amp; Nigerian Scholarships · Multi-Provider Registry</span>
            <span>·</span>
            <span>Source &amp; Deadline Transparency</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Scholarships, Internships &amp; Academic Grants
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Aggregates permitted official APIs and RSS feeds alongside institutional reference records. Unavailable or blocked providers are reported transparently and never replaced with fabricated listings.
          </p>
        </div>

        {/* Filter & Live Sync Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search scholarships, internships, MTN, PTDF, undergraduate..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {feedMeta?.fetchedAt && !liveError && (
                <span className={`text-[11px] font-medium ${feedMeta.stale ? 'text-amber-700' : 'text-slate-500'}`}>
                  {feedMeta.stale
                    ? `Stale cache from ${new Date(feedMeta.fetchedAt).toLocaleString()}`
                    : feedMeta.cached
                    ? `Cached ${new Date(feedMeta.fetchedAt).toLocaleTimeString()}`
                    : `Fetched ${new Date(feedMeta.fetchedAt).toLocaleTimeString()}`}
                </span>
              )}
              {liveError && (
                <span className="text-[11px] font-semibold text-red-700">
                  Live feed unavailable
                </span>
              )}
              <button
                onClick={() => fetchLiveFeed(true)}
                disabled={loadingLive}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
                <span>Refresh Live Feed</span>
              </button>
            </div>
          </div>

          {feedMeta?.stale && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 flex items-start gap-2 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">Showing cached data — live refresh failed.</p>
                <p className="text-amber-800">
                  {feedMeta.warnings?.[0] ||
                    'Listings below may be outdated. Confirm deadlines directly on each official portal before applying.'}
                </p>
              </div>
            </div>
          )}

          {/* Global Discovery Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-slate-100">
            <select
              value={filterApplicantCountry}
              onChange={(e) => setFilterApplicantCountry(e.target.value)}
              aria-label="Filter by applicant country"
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800"
            >
              <option value="all">All Applicant Countries</option>
              {facetOptions.countries.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={filterDestination}
              onChange={(e) => setFilterDestination(e.target.value)}
              aria-label="Filter by study destination"
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800"
            >
              <option value="all">All Study Destinations</option>
              {facetOptions.destinations.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <select
              value={filterFunding}
              onChange={(e) => setFilterFunding(e.target.value)}
              aria-label="Filter by funding type"
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800"
            >
              <option value="all">All Funding Types</option>
              <option value="full">Full Funding</option>
              <option value="partial">Partial Funding</option>
              <option value="grant">Grant</option>
              <option value="fellowship">Fellowship</option>
              <option value="tuition_only">Tuition Only</option>
              <option value="stipend">Stipend</option>
            </select>

            <select
              value={filterProvider}
              onChange={(e) => setFilterProvider(e.target.value)}
              aria-label="Filter by provider"
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800"
            >
              <option value="all">All Providers</option>
              {facetOptions.providers.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fullyFundedOnly}
                onChange={(e) => setFullyFundedOnly(e.target.checked)}
                className="accent-teal-700"
              />
              <span className="font-medium">Fully funded only</span>
            </label>
          </div>

          {/* Priority Order Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            {TIER_TABS.map((tier) => (
              <button
                key={tier}
                onClick={() => setSelectedTier(tier)}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                  selectedTier === tier
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        {/* LIVE PROVIDER HEALTH STATUS */}
        {feedMeta?.providers && feedMeta.providers.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900">Provider Health Status</h2>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                {feedMeta.duplicatesRemoved ?? 0} dupes removed · {feedMeta.expiredRemoved ?? 0} expired filtered
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {feedMeta.providers.map((p) => {
                const badge = PROVIDER_STATUS_LABELS[p.status] || PROVIDER_STATUS_LABELS.failed;
                return (
                  <div key={p.id} className="border border-slate-200 rounded-lg p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">{p.name}</span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${badge.style}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {p.accessMethod.replace(/_/g, ' ')} · {p.itemCount} item{p.itemCount === 1 ? '' : 's'}
                    </div>
                    {p.error && (
                      <p className="text-[11px] text-slate-600 line-clamp-2">{p.error}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* LIVE FEED FROM CONFIGURED VERIFIED PROVIDERS */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-teal-700" />
                <span>Live Verified Sources ({filteredLive.length})</span>
              </h2>
              <p className="text-xs text-slate-500">
                Opportunities appear first, followed by official announcements. Always verify eligibility on the linked official portal.
              </p>
            </div>
          </div>

          {loadingLive && liveItems.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-teal-700 mx-auto" />
              <p className="text-xs text-slate-500">Checking configured global scholarship providers...</p>
            </div>
          ) : liveError && liveItems.length === 0 ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="block">Live Feed Temporarily Unavailable</strong>
                  <span>{liveError}</span>
                </div>
              </div>
              <button
                onClick={() => fetchLiveFeed(true)}
                className="px-3.5 py-1.5 bg-amber-800 text-white rounded-md font-semibold shrink-0"
              >
                Retry Sync
              </button>
            </div>
          ) : (
            <div className="responsive-grid-2">
              {filteredLive.map((post) => (
                <article
                  key={post.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded border font-semibold text-[11px] ${
                            TIER_BADGE_STYLES[post.tierCategory]
                          }`}
                        >
                          {post.tierCategory}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {post.recordType === 'announcement' ? 'Official Announcement' : 'Opportunity'}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {post.deadline ? `Closes ${post.deadline}` : post.publishedAt.split('T')[0]}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      {post.title}
                    </h3>

                    {(post.eligibleCountries?.length || post.studyDestination?.length) && (
                      <div className="text-[11px] text-slate-500">
                        {post.eligibleCountries?.length ? `Applicants: ${post.eligibleCountries.join(', ')}` : ''}
                        {post.eligibleCountries?.length && post.studyDestination?.length ? ' · ' : ''}
                        {post.studyDestination?.length ? `Destination: ${post.studyDestination.join(', ')}` : ''}
                      </div>
                    )}

                    {post.summary && (
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {post.summary}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
                    <span className="text-slate-500 font-medium truncate">{post.sourceName}</span>
                    <a
                      href={post.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Read &amp; Apply</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              ))}
              {filteredLive.length === 0 && (
                <div className="col-span-full bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  No live posts match this category or search query. Try switching back to &ldquo;All&rdquo;.
                </div>
              )}
            </div>
          )}
        </section>

        {/* STANDING REFERENCE SCHOLARSHIPS WITH LIFECYCLE SEPARATION */}
        <section className="space-y-4 pt-2 border-t border-slate-200">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Institutional &amp; Government Reference Scholarships
              </h2>
              <p className="text-xs text-slate-500">
                Recurring scholarships preserved with explicit cycle status. Expired cycles are never listed as active opportunities.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="inline-flex items-center rounded-md border border-slate-300 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setStatusFilter('active_upcoming')}
                  className={`px-2.5 py-1.5 font-semibold transition-colors ${
                    statusFilter === 'active_upcoming'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Active &amp; Upcoming ({baselineCounts.activeUpcoming})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('expired')}
                  className={`px-2.5 py-1.5 font-semibold border-l border-slate-300 transition-colors ${
                    statusFilter === 'expired'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Expired / Historical ({baselineCounts.expired})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-2.5 py-1.5 font-semibold border-l border-slate-300 transition-colors ${
                    statusFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  All ({baselineCounts.total})
                </button>
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                aria-label="Filter by funding provider type"
                className="p-1.5 bg-white border border-slate-300 rounded-md text-slate-800"
              >
                <option value="all">All Funding Sources</option>
                <option value="Federal Government">Federal Government (FSB &amp; PTDF)</option>
                <option value="Corporate Foundation">Corporate Foundations (MTN, NLNG)</option>
                <option value="State Government">State Bursary Boards</option>
              </select>
            </div>
          </div>

          {filteredBaseline.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-2 text-xs">
              <div className="inline-flex items-center justify-center gap-1.5 font-semibold text-slate-800">
                <Archive className="w-4 h-4 text-slate-500" />
                <span>
                  {statusFilter === 'active_upcoming'
                    ? 'No confirmed active or upcoming reference scholarships match this filter.'
                    : 'No scholarships match the selected filters.'}
                </span>
              </div>
              <p className="text-slate-600 max-w-xl mx-auto">
                {statusFilter === 'active_upcoming' && baselineCounts.expired > 0
                  ? `${baselineCounts.expired} past-deadline scholarship record${baselineCounts.expired === 1 ? ' is' : 's are'} preserved for historical reference and excluded from active listings.`
                  : 'Try resetting your search or provider filter.'}
              </p>
              {statusFilter === 'active_upcoming' && baselineCounts.expired > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('expired')}
                  className="mt-1 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold"
                >
                  View Expired / Historical Records ({baselineCounts.expired})
                </button>
              )}
            </div>
          ) : (
            <div className="responsive-grid-2">
              {filteredBaseline.map(({ scholarship: sch, evaluation }) => (
                <div
                  key={sch.id}
                  className={`border rounded-xl p-6 space-y-4 transition-shadow flex flex-col justify-between ${
                    evaluation.isExpired
                      ? 'bg-slate-50/70 border-slate-200'
                      : 'bg-white border-slate-200 hover:shadow-md'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-teal-800">{sch.providerType}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold text-[11px] border ${
                          evaluation.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : evaluation.status === 'upcoming'
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : 'bg-slate-200 text-slate-700 border-slate-300'
                        }`}
                      >
                        {evaluation.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          evaluation.isExpired ? 'text-slate-600' : 'text-amber-700'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          Deadline: {evaluation.deadlineDate}
                          {evaluation.isExpired ? ' (Closed)' : ''}
                        </span>
                      </span>
                      {sch.lastUpdated && (
                        <span className="text-slate-500">Updated: {sch.lastUpdated}</span>
                      )}
                      {sch.lastVerifiedAt && (
                        <span className="text-slate-500">Verified: {sch.lastVerifiedAt}</span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900 leading-snug">{sch.title}</h3>

                    <div className="bg-white border border-slate-200/80 rounded-lg p-3 text-xs space-y-1">
                      <div className="flex justify-between items-center gap-2 text-slate-600">
                        <span>Funding Body:</span>
                        <strong className="text-slate-900 text-right">{sch.providerName}</strong>
                      </div>
                      <div className="flex justify-between items-center gap-2 text-slate-600">
                        <span>Award Coverage:</span>
                        <span className="text-teal-700 font-semibold text-right">{sch.coverage}</span>
                      </div>
                      <div className="flex justify-between items-center gap-2 text-slate-600">
                        <span>Eligible Level:</span>
                        <span className="text-slate-800 text-right">{sch.educationLevels.join(', ')}</span>
                      </div>
                      <div className="flex justify-between items-center gap-2 text-slate-600">
                        <span>Source:</span>
                        <span className="text-slate-800 text-right">
                          {sch.sourceName || sch.providerName}
                        </span>
                      </div>
                    </div>

                    <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
                      {sch.eligibilityCriteria.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>

                    {sch.verificationNote && (
                      <p className="text-[11px] text-slate-600 italic border-l-2 border-slate-300 pl-2.5">
                        {sch.verificationNote}
                      </p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs font-medium flex items-center gap-1 ${
                        evaluation.canShowVerifiedBadge
                          ? 'text-emerald-700'
                          : evaluation.isExpired
                          ? 'text-slate-600'
                          : 'text-amber-700'
                      }`}
                    >
                      {evaluation.canShowVerifiedBadge ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : evaluation.isExpired ? (
                        <Archive className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{evaluation.verificationLabel}</span>
                    </span>

                    <a
                      href={sch.applicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        evaluation.isExpired
                          ? 'bg-slate-700 hover:bg-slate-800 text-white'
                          : 'bg-teal-700 hover:bg-teal-800 text-white'
                      }`}
                    >
                      <span>{evaluation.isExpired ? 'Check Next Cycle' : 'Official Portal'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
