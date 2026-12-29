import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  EDUCATION_INTELLIGENCE_CATEGORIES,
  type EducationIntelligenceCategory,
  type IntelligenceArticle,
  type IntelligenceEducationLevel,
  type IntelligenceOverviewStats,
  type IntelligencePublicationStatus,
  type IntelligenceSource,
  type IntelligenceSourceKind,
  type IntelligenceSyncLog,
} from '../types';
import {
  addCustomIntelligenceSourceApi,
  fetchAdminIntelligenceOverview,
  mirrorIntelligenceSnapshotToFirestore,
  moderateIntelligenceArticleApi,
  toggleIntelligenceSourceApi,
  triggerManualIntelligenceSync,
} from '../services/intelligenceService';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Flag,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Rss,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';

interface AdminIntelligenceTabProps {
  showToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

type SubView = 'moderation' | 'sources' | 'logs';

export const AdminIntelligenceTab: React.FC<AdminIntelligenceTabProps> = ({ showToast }) => {
  const [subView, setSubView] = useState<SubView>('moderation');
  const [stats, setStats] = useState<IntelligenceOverviewStats | null>(null);
  const [sources, setSources] = useState<IntelligenceSource[]>([]);
  const [articles, setArticles] = useState<IntelligenceArticle[]>([]);
  const [syncLogs, setSyncLogs] = useState<IntelligenceSyncLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [mirroring, setMirroring] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Moderation filters
  const [statusFilter, setStatusFilter] = useState<'all' | IntelligencePublicationStatus>(
    'pending_review'
  );
  const [articleSearch, setArticleSearch] = useState<string>('');
  const [busyArticleId, setBusyArticleId] = useState<string | null>(null);
  const [flagReasons, setFlagReasons] = useState<Record<string, string>>({});
  const [busySourceId, setBusySourceId] = useState<string | null>(null);

  // Add Custom RSS Feed Form
  const [showAddSource, setShowAddSource] = useState<boolean>(false);
  const [addingSource, setAddingSource] = useState<boolean>(false);
  const [newSourceForm, setNewSourceForm] = useState<{
    name: string;
    feed_url: string;
    website_url: string;
    country: string;
    default_category: EducationIntelligenceCategory;
    education_level: IntelligenceEducationLevel;
    source_kind: IntelligenceSourceKind;
  }>({
    name: '',
    feed_url: '',
    website_url: '',
    country: 'Nigeria',
    default_category: 'Nigerian Education News',
    education_level: 'All',
    source_kind: 'media',
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminIntelligenceOverview();
      setStats(data.stats);
      setSources(data.sources);
      setArticles(data.articles);
      setSyncLogs(data.sync_logs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Intelligence Centre.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const data = await triggerManualIntelligenceSync();
      setStats(data.stats);
      setSources(data.sources);
      setArticles(data.articles);
      setSyncLogs(data.sync_logs);
      showToast(
        `Sync finished (${data.log?.status || 'completed'}): ${
          data.log?.accepted_count ?? 0
        } published, ${data.log?.review_queued_count ?? 0} queued for review.`,
        'success'
      );

      try {
        const mirroredCount = await mirrorIntelligenceSnapshotToFirestore({
          articles: data.articles,
          sources: data.sources,
          latestLog: data.log,
        });
        if (mirroredCount > 0) {
          showToast(`Mirrored ${mirroredCount} records to Cloud Firestore.`, 'info');
        }
      } catch (mirrorErr) {
        showToast(
          mirrorErr instanceof Error
            ? `Backend synced; Firestore mirror warning: ${mirrorErr.message}`
            : 'Backend synced; Firestore mirror could not complete.',
          'warning'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Manual sync failed.', 'warning');
    } finally {
      setSyncing(false);
    }
  };

  const handleMirrorFirestoreOnly = async () => {
    setMirroring(true);
    try {
      const count = await mirrorIntelligenceSnapshotToFirestore({
        articles,
        sources,
        latestLog: syncLogs[0],
      });
      showToast(`Synchronized ${count} records to Cloud Firestore.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to mirror records to Firestore.',
        'warning'
      );
    } finally {
      setMirroring(false);
    }
  };

  const handleModerate = async (
    articleId: string,
    patch: {
      publication_status?: IntelligencePublicationStatus;
      category?: EducationIntelligenceCategory;
      is_featured?: boolean;
      flag_reason?: string | null;
    },
    successLabel: string
  ) => {
    setBusyArticleId(articleId);
    try {
      const updated = await moderateIntelligenceArticleApi(articleId, patch);
      setArticles((prev) => prev.map((a) => (a.id === articleId ? updated : a)));
      showToast(successLabel, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Moderation failed.', 'warning');
    } finally {
      setBusyArticleId(null);
    }
  };

  const handleToggleSource = async (src: IntelligenceSource) => {
    setBusySourceId(src.id);
    try {
      const updated = await toggleIntelligenceSourceApi(src.id, !src.enabled);
      setSources((prev) => prev.map((s) => (s.id === src.id ? updated : s)));
      showToast(`${updated.name} ${updated.enabled ? 'enabled' : 'disabled'}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update source.', 'warning');
    } finally {
      setBusySourceId(null);
    }
  };

  const handleAddCustomSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingSource(true);
    try {
      const created = await addCustomIntelligenceSourceApi(newSourceForm);
      setSources((prev) => [...prev, created]);
      setNewSourceForm({
        name: '',
        feed_url: '',
        website_url: '',
        country: 'Nigeria',
        default_category: 'Nigerian Education News',
        education_level: 'All',
        source_kind: 'media',
      });
      setShowAddSource(false);
      showToast(`Registered verified RSS source: ${created.name}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add RSS feed.', 'warning');
    } finally {
      setAddingSource(false);
    }
  };

  const filteredArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    return articles.filter((art) => {
      if (statusFilter !== 'all' && art.publication_status !== statusFilter) return false;
      if (q) {
        const hay = `${art.title} ${art.source_name} ${art.category} ${
          art.relevance_reason
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, statusFilter, articleSearch]);

  const officialSources = useMemo(
    () => sources.filter((s) => s.is_official_source),
    [sources]
  );
  const nonOfficialSources = useMemo(
    () => sources.filter((s) => !s.is_official_source),
    [sources]
  );

  if (loading && !stats) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
        <span>Loading Automated Education Intelligence Centre...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="px-3 py-1 bg-red-700 text-white rounded-md font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {/* Control Header & Manual Sync */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-700" />
            <h3 className="text-base font-bold text-slate-900">
              Education Intelligence Centre Operations
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            15-minute background scheduler · Last sync:{' '}
            <span className="font-mono text-slate-900">
              {stats?.last_sync_at ? new Date(stats.last_sync_at).toLocaleString('en-NG') : 'None'}
            </span>{' '}
            · Next sync:{' '}
            <span className="font-mono text-slate-900">
              {stats?.next_sync_at ? new Date(stats.next_sync_at).toLocaleString('en-NG') : 'Scheduled'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleMirrorFirestoreOnly()}
            disabled={mirroring || articles.length === 0}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>{mirroring ? 'Mirroring...' : 'Sync Snapshot to Firestore'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleManualSync()}
            disabled={syncing || stats?.is_syncing}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Synchronizing Sources...' : 'Trigger Manual Sync Now'}</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Grid */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1">
            <span className="text-slate-500 block">Collected</span>
            <strong className="text-lg font-mono text-slate-900">{stats.total_collected}</strong>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1">
            <span className="text-slate-500 block">Published</span>
            <strong className="text-lg font-mono text-emerald-700">{stats.published_count}</strong>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1">
            <span className="text-slate-500 block">Review Queue</span>
            <strong className="text-lg font-mono text-amber-700">{stats.pending_review_count}</strong>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1">
            <span className="text-slate-500 block">Rejected</span>
            <strong className="text-lg font-mono text-slate-700">{stats.rejected_count}</strong>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1">
            <span className="text-slate-500 block">Flagged</span>
            <strong className="text-lg font-mono text-red-700">{stats.flagged_count}</strong>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1">
            <span className="text-slate-500 block">Enabled Src</span>
            <strong className="text-lg font-mono text-teal-700">{stats.enabled_sources}</strong>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1">
            <span className="text-slate-500 block">Unconfigured</span>
            <strong className="text-lg font-mono text-slate-600">{stats.unconfigured_sources}</strong>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1">
            <span className="text-slate-500 block">Failed Syncs</span>
            <strong className="text-lg font-mono text-red-700">{stats.failed_syncs_count}</strong>
          </div>
        </div>
      )}

      {/* Server Provider Configuration Readiness (Read-only status; secrets never exposed) */}
      {stats && (
        <div className="bg-slate-900 text-slate-200 border border-slate-800 rounded-xl p-4 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  stats.gnews_configured ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span>
                GNews API v4:{' '}
                <strong>{stats.gnews_configured ? 'Configured' : 'Awaiting GNEWS_API_KEY'}</strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  stats.mediastack_configured ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              <span>
                Mediastack:{' '}
                <strong>{stats.mediastack_configured ? 'Configured' : 'Optional / Unset'}</strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  stats.gemini_classifier_configured ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              <span>
                Secondary Classifier:{' '}
                <strong>
                  {stats.gemini_classifier_configured
                    ? 'Active for Uncertain Cases'
                    : 'Deterministic Rules Only'}
                </strong>
              </span>
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            API secrets reside strictly in server environment variables.
          </span>
          {stats.storage_mode && (
            <div
              className={`w-full pt-2 mt-1 border-t border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                stats.storage_healthy === false ? 'text-amber-300' : 'text-slate-400'
              }`}
            >
              <span>
                Persistence:{' '}
                <strong className={stats.storage_healthy === false ? 'text-amber-200' : 'text-slate-200'}>
                  {stats.storage_mode === 'local_json'
                    ? 'Local JSON File'
                    : stats.storage_mode === 'temp_fallback'
                    ? 'Temporary Fallback (/tmp)'
                    : 'In-Memory Only (Ephemeral)'}
                </strong>
                {typeof stats.failed_sources === 'number' && stats.failed_sources > 0 && (
                  <span className="ml-3 text-red-300 font-semibold">
                    {stats.failed_sources} failed source{stats.failed_sources === 1 ? '' : 's'}
                  </span>
                )}
                {typeof stats.degraded_sources === 'number' && stats.degraded_sources > 0 && (
                  <span className="ml-3 text-amber-300 font-semibold">
                    {stats.degraded_sources} degraded
                  </span>
                )}
              </span>
              {stats.storage_error ? (
                <span className="text-amber-200">{stats.storage_error}</span>
              ) : (
                stats.last_sync_status && (
                  <span>
                    Last Sync Status:{' '}
                    <strong
                      className={
                        stats.last_sync_status === 'completed'
                          ? 'text-emerald-300'
                          : stats.last_sync_status === 'partial'
                          ? 'text-amber-300'
                          : 'text-red-300'
                      }
                    >
                      {stats.last_sync_status.toUpperCase()}
                    </strong>
                  </span>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2 text-xs">
        <button
          type="button"
          onClick={() => setSubView('moderation')}
          className={`px-3.5 py-2 rounded-lg font-semibold transition-colors ${
            subView === 'moderation'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Review &amp; Moderation Queue ({articles.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView('sources')}
          className={`px-3.5 py-2 rounded-lg font-semibold transition-colors ${
            subView === 'sources'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Sources &amp; 8 Official Agencies ({sources.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView('logs')}
          className={`px-3.5 py-2 rounded-lg font-semibold transition-colors ${
            subView === 'logs'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Sync Cycle Logs ({syncLogs.length})
        </button>
      </div>

      {/* SUBVIEW 1: MODERATION QUEUE */}
      {subView === 'moderation' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'pending_review', label: 'Awaiting Review' },
                  { id: 'published', label: 'Published' },
                  { id: 'flagged', label: 'Flagged' },
                  { id: 'rejected', label: 'Rejected (Non-Education)' },
                  { id: 'unpublished', label: 'Unpublished' },
                  { id: 'all', label: 'All Collected' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={articleSearch}
              onChange={(e) => setArticleSearch(e.target.value)}
              placeholder="Search collected headlines..."
              className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 w-full sm:w-64"
            />
          </div>

          {filteredArticles.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg">
              No collected articles in the "{statusFilter.replace('_', ' ')}" state.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {filteredArticles.slice(0, 80).map((art) => {
                const isBusy = busyArticleId === art.id;
                return (
                  <div key={art.id} className="p-4 space-y-3 text-xs">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={`font-semibold px-2 py-0.5 rounded ${
                              art.publication_status === 'published'
                                ? 'bg-emerald-50 text-emerald-800'
                                : art.publication_status === 'pending_review'
                                ? 'bg-amber-50 text-amber-800'
                                : art.publication_status === 'flagged'
                                ? 'bg-red-50 text-red-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {art.publication_status.toUpperCase()}
                          </span>
                          {art.is_official && (
                            <span className="bg-emerald-900 text-white px-2 py-0.5 rounded font-semibold">
                              Official Verified
                            </span>
                          )}
                          <span className="font-semibold text-slate-800">{art.source_name}</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-slate-500">
                            {art.published_at.slice(0, 16).replace('T', ' ')}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-teal-800">
                            Score: {art.relevance_score} ({art.relevance_status})
                          </span>
                        </div>

                        <h4 className="text-sm font-bold text-slate-900 leading-snug">
                          {art.title}
                        </h4>
                        <p className="text-slate-600 line-clamp-2">{art.description}</p>
                        <div className="text-[11px] text-slate-500">
                          <strong>Filter Log:</strong> {art.relevance_reason}
                          {art.institution_name ? ` · Institution: ${art.institution_name}` : ''}
                          {art.flag_reason ? ` · Flag Note: ${art.flag_reason}` : ''}
                        </div>
                      </div>

                      <div className="shrink-0 flex flex-col items-start lg:items-end gap-2">
                        <select
                          value={art.category}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleModerate(
                              art.id,
                              { category: e.target.value as EducationIntelligenceCategory },
                              'Updated article category.'
                            )
                          }
                          className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-xs text-slate-900 max-w-[230px]"
                          aria-label="Reassign category"
                        >
                          {EDUCATION_INTELLIGENCE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>

                        <a
                          href={art.article_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-teal-700 hover:underline inline-flex items-center gap-1 font-medium"
                        >
                          <span>Inspect Source URL</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        {art.publication_status !== 'published' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleModerate(
                                art.id,
                                { publication_status: 'published', flag_reason: null },
                                'Article approved and published.'
                              )
                            }
                            className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve &amp; Publish</span>
                          </button>
                        )}
                        {art.publication_status === 'published' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleModerate(
                                art.id,
                                { publication_status: 'unpublished' },
                                'Article unpublished.'
                              )
                            }
                            className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-md font-semibold disabled:opacity-50"
                          >
                            Unpublish
                          </button>
                        )}
                        {art.publication_status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleModerate(
                                art.id,
                                { publication_status: 'rejected' },
                                'Article rejected.'
                              )
                            }
                            className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-md font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleModerate(
                              art.id,
                              { is_featured: !art.is_featured },
                              art.is_featured ? 'Removed from featured.' : 'Marked featured.'
                            )
                          }
                          className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1 border disabled:opacity-50 ${
                            art.is_featured
                              ? 'bg-amber-50 border-amber-300 text-amber-800'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>{art.is_featured ? 'Featured' : 'Feature'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={flagReasons[art.id] || ''}
                          onChange={(e) =>
                            setFlagReasons((prev) => ({ ...prev, [art.id]: e.target.value }))
                          }
                          placeholder="Flag reason..."
                          className="px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-md text-xs text-slate-900 w-40"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleModerate(
                              art.id,
                              {
                                publication_status: 'flagged',
                                flag_reason:
                                  flagReasons[art.id]?.trim() ||
                                  'Flagged by moderator for verification',
                              },
                              'Article flagged for verification.'
                            )
                          }
                          className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-md font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Flag className="w-3 h-3" />
                          <span>Flag</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 2: SOURCES & OFFICIAL AGENCIES */}
      {subView === 'sources' && (
        <div className="space-y-5">
          {/* Add Custom RSS Feed Button & Form */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Source Registry &amp; Custom RSS / Atom Feeds
                </h4>
                <p className="text-xs text-slate-500">
                  Manage verified RSS/Atom feeds and News API adapters without hardcoding scraper hacks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSource(!showAddSource)}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddSource ? 'Hide Form' : 'Register Verified RSS Feed'}</span>
              </button>
            </div>

            {showAddSource && (
              <form
                onSubmit={handleAddCustomSource}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-slate-200 text-xs"
              >
                <input
                  type="text"
                  required
                  value={newSourceForm.name}
                  onChange={(e) => setNewSourceForm({ ...newSourceForm, name: e.target.value })}
                  placeholder="Source Name (e.g. Premium Times Education)"
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                <input
                  type="url"
                  required
                  value={newSourceForm.feed_url}
                  onChange={(e) => setNewSourceForm({ ...newSourceForm, feed_url: e.target.value })}
                  placeholder="Official RSS/Atom Feed URL (https://...)"
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                <input
                  type="url"
                  value={newSourceForm.website_url}
                  onChange={(e) =>
                    setNewSourceForm({ ...newSourceForm, website_url: e.target.value })
                  }
                  placeholder="Publisher Homepage URL (optional)"
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                <select
                  value={newSourceForm.country}
                  onChange={(e) => setNewSourceForm({ ...newSourceForm, country: e.target.value })}
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="Nigeria">Nigeria</option>
                  <option value="International">International</option>
                </select>
                <select
                  value={newSourceForm.source_kind}
                  onChange={(e) =>
                    setNewSourceForm({
                      ...newSourceForm,
                      source_kind: e.target.value as IntelligenceSourceKind,
                    })
                  }
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="media">Verified Media Source</option>
                  <option value="international">International Education Source</option>
                  <option value="official_institution">Official School Portal</option>
                  <option value="official_gov">Official Government Agency</option>
                </select>
                <select
                  value={newSourceForm.default_category}
                  onChange={(e) =>
                    setNewSourceForm({
                      ...newSourceForm,
                      default_category: e.target.value as EducationIntelligenceCategory,
                    })
                  }
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  {EDUCATION_INTELLIGENCE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={addingSource}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold disabled:opacity-50"
                  >
                    {addingSource ? 'Validating & Saving...' : 'Save RSS Source'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* 8 Official Nigerian Education Agencies */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <h4 className="text-sm font-bold text-slate-900">
                Official Nigerian Education Agencies ({officialSources.length})
              </h4>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {officialSources.map((src) => (
                <div
                  key={src.id}
                  className="p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-slate-900 text-sm">{src.name}</strong>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                          src.health_status === 'healthy'
                            ? 'bg-emerald-50 text-emerald-800'
                            : src.health_status === 'failed'
                            ? 'bg-red-100 text-red-900'
                            : src.health_status === 'degraded'
                            ? 'bg-amber-50 text-amber-800'
                            : src.health_status === 'unconfigured'
                            ? 'bg-slate-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {src.integration_type === 'pending_official'
                          ? 'AWAITING OFFICIAL CONFIG'
                          : src.health_status.toUpperCase()}
                      </span>
                      <span className="font-mono text-slate-500">
                        {src.articles_imported_count} imported
                      </span>
                    </div>
                    <p className="text-slate-600">{src.status_note}</p>
                    {src.last_error && (
                      <p className="text-red-700 font-medium">Last Error: {src.last_error}</p>
                    )}
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                      <a
                        href={src.website_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-teal-700 hover:underline inline-flex items-center gap-1"
                      >
                        <span>{src.website_url}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      {src.last_checked_at && (
                        <span>Checked: {new Date(src.last_checked_at).toLocaleString()}</span>
                      )}
                      {src.last_success_at && (
                        <span>Last Success: {new Date(src.last_success_at).toLocaleString()}</span>
                      )}
                      {src.feed_url && <span className="font-mono">Feed: {src.feed_url}</span>}
                    </div>
                  </div>

                  {src.integration_type !== 'pending_official' && (
                    <button
                      type="button"
                      disabled={busySourceId === src.id}
                      onClick={() => void handleToggleSource(src)}
                      className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 border ${
                        src.enabled
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          : 'bg-teal-700 border-teal-700 text-white hover:bg-teal-800'
                      }`}
                    >
                      {src.enabled ? 'Disable' : 'Enable'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Media, International & News API Providers */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <Rss className="w-4 h-4 text-teal-700" />
              <h4 className="text-sm font-bold text-slate-900">
                Media RSS Feeds, International Sources &amp; News API Providers ({nonOfficialSources.length})
              </h4>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {nonOfficialSources.map((src) => (
                <div
                  key={src.id}
                  className="p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-slate-900 text-sm">{src.name}</strong>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold uppercase">
                        {src.integration_type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                          src.health_status === 'healthy'
                            ? 'bg-emerald-50 text-emerald-800'
                            : src.health_status === 'failed'
                            ? 'bg-red-100 text-red-900'
                            : src.health_status === 'degraded'
                            ? 'bg-amber-50 text-amber-800'
                            : src.health_status === 'disabled'
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {src.health_status.toUpperCase()}
                      </span>
                      <span className="font-mono text-slate-500">
                        {src.articles_imported_count} imported
                      </span>
                    </div>
                    <p className="text-slate-600">{src.status_note}</p>
                    {src.last_error && (
                      <p className="text-red-700 font-medium">Last Error: {src.last_error}</p>
                    )}
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Globe className="w-3 h-3" /> {src.country}
                      </span>
                      {src.last_checked_at && (
                        <span>Checked: {new Date(src.last_checked_at).toLocaleString()}</span>
                      )}
                      {src.last_success_at && (
                        <span>Last Success: {new Date(src.last_success_at).toLocaleString()}</span>
                      )}
                      {src.feed_url && <span className="font-mono">{src.feed_url}</span>}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busySourceId === src.id}
                    onClick={() => void handleToggleSource(src)}
                    className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 border ${
                      src.enabled
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        : 'bg-teal-700 border-teal-700 text-white hover:bg-teal-800'
                    }`}
                  >
                    {src.enabled ? 'Disable' : 'Enable'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW 3: SYNC LOGS */}
      {subView === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h4 className="text-sm font-bold text-slate-900">
              Automated Synchronization History ({syncLogs.length})
            </h4>
          </div>

          {syncLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No sync cycles recorded yet. Click "Trigger Manual Sync Now" above to run one.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {syncLogs.map((log) => (
                <div key={log.id} className="p-3.5 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded font-semibold uppercase text-[11px] ${
                          log.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-800'
                            : log.status === 'partial'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-red-50 text-red-800'
                        }`}
                      >
                        {log.status}
                      </span>
                      <span className="font-semibold text-slate-800">
                        Trigger: {log.trigger}
                      </span>
                    </div>
                    <span className="font-mono text-slate-500">
                      {new Date(log.started_at).toLocaleString('en-NG')}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-4 font-mono text-[11px] text-slate-600">
                    <span>
                      Sources: {log.sources_succeeded}/{log.sources_checked} OK
                    </span>
                    <span>Fetched: {log.fetched_count}</span>
                    <span className="text-emerald-700">Published: {log.accepted_count}</span>
                    <span className="text-amber-700">Review: {log.review_queued_count}</span>
                    <span>Rejected: {log.rejected_count}</span>
                    <span>Deduped: {log.deduplicated_count}</span>
                  </div>

                  {log.errors.length > 0 && (
                    <div className="bg-red-50 border border-red-200 rounded p-2 text-[11px] text-red-800 space-y-0.5">
                      {log.errors.map((err, idx) => (
                        <div key={`${log.id}-err-${idx}`} className="flex items-start gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            <strong>{err.sourceName}:</strong> {err.message}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
