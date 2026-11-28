import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { LiveScholarshipPost, LiveScholarshipTier } from '../types';
import {
  Search,
  Clock,
  ExternalLink,
  CheckCircle2,
  RefreshCw,
  Loader2,
  Globe,
  AlertCircle,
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

export const ScholarshipsView: React.FC = () => {
  const { scholarships } = useApp();
  const [liveItems, setLiveItems] = useState<LiveScholarshipPost[]>([]);
  const [feedMeta, setFeedMeta] = useState<{ fetchedAt?: string; stale?: boolean } | null>(null);
  const [loadingLive, setLoadingLive] = useState<boolean>(true);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [selectedTier, setSelectedTier] = useState<'All' | LiveScholarshipTier>('All');
  const [filterType, setFilterType] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchLiveFeed = async (forceRefresh = false) => {
    setLoadingLive(true);
    setLiveError(null);
    try {
      const resp = await fetch(`/api/scholarships/live${forceRefresh ? '?refresh=true' : ''}`);
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json.error || 'Could not load live feed from scholarshipregion.com');
      }
      setLiveItems(Array.isArray(json.items) ? json.items : []);
      setFeedMeta({ fetchedAt: json.fetchedAt, stale: json.stale });
    } catch (err: unknown) {
      setLiveError(err instanceof Error ? err.message : 'Unable to reach ScholarshipRegion live feed.');
    } finally {
      setLoadingLive(false);
    }
  };

  useEffect(() => {
    fetchLiveFeed(false);
  }, []);

  const filteredLive = useMemo(() => {
    return liveItems.filter((item) => {
      if (selectedTier !== 'All' && item.tierCategory !== selectedTier) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.categories.some((c) => c.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [liveItems, selectedTier, searchQuery]);

  const filteredBaseline = useMemo(() => {
    return scholarships.filter((s) => {
      if (filterType !== 'all' && s.providerType !== filterType) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return s.title.toLowerCase().includes(q) || s.providerName.toLowerCase().includes(q);
      }
      return true;
    });
  }, [scholarships, filterType, searchQuery]);

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Header Hero */}
        <div className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <span>Live Scholarship Feed · ScholarshipRegion.com</span>
            <span>·</span>
            <span>Secondary, Undergraduate &amp; Internships Prioritized</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Scholarships, Internships &amp; Academic Grants
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Real-time opportunities aggregated from ScholarshipRegion.com alongside verified Nigerian Federal, State, and Corporate scholarships—organized with Secondary School, Undergraduate/Tertiary, and Internship awards first, followed by Masters, PhD, and Research fellowships.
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
              {feedMeta?.fetchedAt && (
                <span className="text-[11px] text-slate-500">
                  Synced {new Date(feedMeta.fetchedAt).toLocaleTimeString()}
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

        {/* LIVE FEED FROM SCHOLARSHIPREGION.COM */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-teal-700" />
                <span>Live Feed from ScholarshipRegion.com ({filteredLive.length})</span>
              </h2>
              <p className="text-xs text-slate-500">
                Sorted automatically: Secondary School, Undergraduate/Tertiary &amp; Internships first, followed by Masters, PhD &amp; Research.
              </p>
            </div>
          </div>

          {loadingLive && liveItems.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-teal-700 mx-auto" />
              <p className="text-xs text-slate-500">Fetching latest scholarships and internships from scholarshipregion.com...</p>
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
                      <span
                        className={`px-2 py-0.5 rounded border font-semibold text-[11px] ${
                          TIER_BADGE_STYLES[post.tierCategory]
                        }`}
                      >
                        {post.tierCategory}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {post.publishedAt.split('T')[0]}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      {post.title}
                    </h3>

                    {post.summary && (
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {post.summary}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">{post.sourceName}</span>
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

        {/* VERIFIED NIGERIAN BASELINE SCHOLARSHIPS */}
        <section className="space-y-4 pt-2 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Standing Nigerian Institutional &amp; Federal Bursaries
              </h2>
              <p className="text-xs text-slate-500">
                Core recurring national scholarships funded by Federal, State, and Corporate partners.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Provider:</span>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="p-1.5 bg-white border border-slate-300 rounded-md text-slate-800"
              >
                <option value="all">All Funding Sources</option>
                <option value="Federal Government">Federal Government (FSB &amp; PTDF)</option>
                <option value="Corporate Foundation">Corporate Foundations (MTN, NLNG)</option>
                <option value="State Government">State Bursary Boards</option>
              </select>
            </div>
          </div>

          <div className="responsive-grid-2">
            {filteredBaseline.map((sch) => (
              <div
                key={sch.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-teal-800">{sch.providerType}</span>
                    <span className="font-mono tabular-nums text-amber-700 flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Deadline: {sch.deadline}</span>
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">{sch.title}</h3>

                  <div className="bg-slate-50 border border-slate-100 rounded-lg p-3 text-xs space-y-1">
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Funding Body:</span>
                      <strong className="text-slate-900">{sch.providerName}</strong>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Award Coverage:</span>
                      <span className="text-teal-700 font-semibold">{sch.coverage}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Eligible Level:</span>
                      <span className="text-slate-800">{sch.educationLevels.join(', ')}</span>
                    </div>
                  </div>

                  <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
                    {sch.eligibilityCriteria.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verified Opportunity</span>
                  </span>

                  <a
                    href={sch.applicationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <span>Official Portal</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
