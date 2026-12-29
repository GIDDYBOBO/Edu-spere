import {
  collection,
  doc,
  getDocs,
  query,
  where,
  limit,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, OperationType, handleFirestoreError } from '../lib/firebase';
import type {
  EducationIntelligenceCategory,
  IntelligenceArticle,
  IntelligenceOverviewStats,
  IntelligencePublicationStatus,
  IntelligenceSource,
  IntelligenceSourceKind,
  IntelligenceSyncLog,
} from '../types';

export interface PublicIntelligenceSourceSummary {
  id: string;
  name: string;
  source_kind: IntelligenceSourceKind;
  integration_type: IntelligenceSource['integration_type'];
  website_url: string;
  country: string;
  is_official_source: boolean;
  verified_origin: boolean;
  enabled: boolean;
  health_status: IntelligenceSource['health_status'];
  status_note: string;
  articles_imported_count: number;
  last_checked_at?: string | null;
  last_success_at?: string | null;
  last_error?: string | null;
  consecutive_failures?: number;
}

export interface PublicIntelligenceResponse {
  ok: boolean;
  articles: IntelligenceArticle[];
  sources: PublicIntelligenceSourceSummary[];
  meta: {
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
  };
}

export interface AdminIntelligenceOverviewResponse {
  ok: boolean;
  stats: IntelligenceOverviewStats;
  sources: IntelligenceSource[];
  articles: IntelligenceArticle[];
  sync_logs: IntelligenceSyncLog[];
  log?: IntelligenceSyncLog;
}

let activeAdminSessionToken: string | null = null;

export function setIntelligenceAdminSessionToken(token: string | null): void {
  activeAdminSessionToken = token;
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Sign in through the Central Admin Gate first.');
  }
  if (!activeAdminSessionToken) {
    throw new Error('Admin security gate verification is required.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'X-Admin-Session': activeAdminSessionToken,
    'Content-Type': 'application/json',
  };
}

export async function fetchPublicIntelligenceArticles(params?: {
  category?: string;
  country?: string;
  institution_id?: string;
  education_level?: string;
  source_id?: string;
  official_only?: boolean;
  date_from?: string;
  date_to?: string;
  q?: string;
  limit?: number;
}): Promise<PublicIntelligenceResponse> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.country && params.country !== 'all') qs.set('country', params.country);
  if (params?.institution_id && params.institution_id !== 'all') {
    qs.set('institution_id', params.institution_id);
  }
  if (params?.education_level && params.education_level !== 'all') {
    qs.set('education_level', params.education_level);
  }
  if (params?.source_id && params.source_id !== 'all') qs.set('source_id', params.source_id);
  if (params?.official_only) qs.set('official_only', 'true');
  if (params?.date_from) qs.set('date_from', params.date_from);
  if (params?.date_to) qs.set('date_to', params.date_to);
  if (params?.q?.trim()) qs.set('q', params.q.trim());
  if (params?.limit) qs.set('limit', String(params.limit));

  const resp = await fetch(`/api/intelligence/articles?${qs.toString()}`);
  const data = (await resp.json()) as PublicIntelligenceResponse & { error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Failed to load Education Intelligence feed.');
  }
  return data;
}

export async function fetchPublishedIntelligenceFromFirestoreFallback(): Promise<IntelligenceArticle[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const q = query(
      collection(db, 'intelligence_articles'),
      where('publication_status', '==', 'published'),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as IntelligenceArticle)
      .sort((a, b) => (b.published_at || '').localeCompare(a.published_at || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'intelligence_articles');
  }
}

export async function fetchAdminIntelligenceOverview(): Promise<AdminIntelligenceOverviewResponse> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/intelligence/admin/overview', { headers });
  const data = (await resp.json()) as AdminIntelligenceOverviewResponse & { error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to load Education Intelligence admin overview.');
  }
  return data;
}

export async function triggerManualIntelligenceSync(): Promise<AdminIntelligenceOverviewResponse> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/intelligence/admin/sync', {
    method: 'POST',
    headers,
  });
  const data = (await resp.json()) as AdminIntelligenceOverviewResponse & { error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Manual synchronisation failed.');
  }
  return data;
}

export async function toggleIntelligenceSourceApi(
  sourceId: string,
  enabled: boolean
): Promise<IntelligenceSource> {
  const headers = await getBearerHeaders();
  const resp = await fetch(`/api/intelligence/admin/sources/${encodeURIComponent(sourceId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ enabled }),
  });
  const data = (await resp.json()) as { ok: boolean; source?: IntelligenceSource; error?: string };
  if (!resp.ok || !data.ok || !data.source) {
    throw new Error(data.error || 'Unable to update source state.');
  }
  return data.source;
}

export async function addCustomIntelligenceSourceApi(payload: {
  name: string;
  feed_url: string;
  website_url?: string;
  country: string;
  default_category: EducationIntelligenceCategory;
  education_level: IntelligenceArticle['education_level'];
  source_kind: IntelligenceSourceKind;
}): Promise<IntelligenceSource> {
  const headers = await getBearerHeaders();
  const resp = await fetch('/api/intelligence/admin/sources', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json()) as { ok: boolean; source?: IntelligenceSource; error?: string };
  if (!resp.ok || !data.ok || !data.source) {
    throw new Error(data.error || 'Unable to register RSS source.');
  }
  return data.source;
}

export async function moderateIntelligenceArticleApi(
  articleId: string,
  patch: {
    publication_status?: IntelligencePublicationStatus;
    category?: EducationIntelligenceCategory;
    is_featured?: boolean;
    flag_reason?: string | null;
  }
): Promise<IntelligenceArticle> {
  const headers = await getBearerHeaders();
  const resp = await fetch(`/api/intelligence/admin/articles/${encodeURIComponent(articleId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  const data = (await resp.json()) as { ok: boolean; article?: IntelligenceArticle; error?: string };
  if (!resp.ok || !data.ok || !data.article) {
    throw new Error(data.error || 'Unable to moderate article.');
  }
  return data.article;
}

/**
 * Mirrors verified articles, sources, and latest sync log into Cloud Firestore
 * when an authenticated Super Admin or Editor session is active.
 */
export async function mirrorIntelligenceSnapshotToFirestore(payload: {
  articles: IntelligenceArticle[];
  sources: IntelligenceSource[];
  latestLog?: IntelligenceSyncLog;
}): Promise<number> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return 0;

  const batch = writeBatch(db);
  let opCount = 0;

  for (const art of payload.articles.slice(0, 30)) {
    const cleanId = art.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 150);
    const ref = doc(db, 'intelligence_articles', cleanId);
    batch.set(ref, {
      id: cleanId,
      title: art.title.slice(0, 390),
      description: art.description.slice(0, 1950),
      source_name: art.source_name.slice(0, 190),
      source_url: art.source_url.slice(0, 490),
      article_url: art.article_url.slice(0, 790),
      image_url: art.image_url ? art.image_url.slice(0, 790) : null,
      category: art.category,
      country: art.country.slice(0, 75),
      institution_id: art.institution_id ? art.institution_id.slice(0, 120) : null,
      institution_name: art.institution_name ? art.institution_name.slice(0, 190) : null,
      education_level: art.education_level,
      source_type: art.source_type,
      source_id: art.source_id.slice(0, 120),
      published_at: art.published_at.slice(0, 60),
      retrieved_at: art.retrieved_at.slice(0, 60),
      created_at: art.created_at.slice(0, 60),
      updated_at: art.updated_at.slice(0, 60),
      is_official: Boolean(art.is_official),
      relevance_status: art.relevance_status,
      relevance_score: Number(art.relevance_score || 0),
      relevance_reason: art.relevance_reason.slice(0, 390),
      publication_status: art.publication_status,
      external_article_id: art.external_article_id.slice(0, 390),
      deduplication_hash: art.deduplication_hash.slice(0, 120),
      is_featured: Boolean(art.is_featured),
      flag_reason: art.flag_reason ? art.flag_reason.slice(0, 390) : null,
      moderated_by: art.moderated_by ? art.moderated_by.slice(0, 120) : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    opCount += 1;
  }

  for (const src of payload.sources.slice(0, 20)) {
    const cleanId = src.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
    const ref = doc(db, 'intelligence_sources', cleanId);
    batch.set(ref, {
      id: cleanId,
      name: src.name.slice(0, 190),
      source_kind: src.source_kind,
      integration_type: src.integration_type,
      provider_key: src.provider_key || null,
      website_url: src.website_url.slice(0, 490),
      feed_url: src.feed_url ? src.feed_url.slice(0, 490) : null,
      country: src.country.slice(0, 75),
      default_category: src.default_category.slice(0, 115),
      education_level: src.education_level.slice(0, 75),
      is_official_source: Boolean(src.is_official_source),
      verified_origin: Boolean(src.verified_origin),
      enabled: Boolean(src.enabled),
      status_note: src.status_note.slice(0, 590),
      health_status: src.health_status,
      last_checked_at: src.last_checked_at ? src.last_checked_at.slice(0, 60) : null,
      last_success_at: src.last_success_at ? src.last_success_at.slice(0, 60) : null,
      last_error: src.last_error ? src.last_error.slice(0, 490) : null,
      articles_imported_count: Number(src.articles_imported_count || 0),
      consecutive_failures: Number(src.consecutive_failures || 0),
      updatedAt: serverTimestamp(),
    });
    opCount += 1;
  }

  if (payload.latestLog) {
    const logId = payload.latestLog.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
    const ref = doc(db, 'intelligence_sync_logs', logId);
    batch.set(ref, {
      id: logId,
      started_at: payload.latestLog.started_at.slice(0, 60),
      finished_at: payload.latestLog.finished_at.slice(0, 60),
      trigger: payload.latestLog.trigger,
      status: payload.latestLog.status,
      sources_checked: Number(payload.latestLog.sources_checked || 0),
      sources_succeeded: Number(payload.latestLog.sources_succeeded || 0),
      sources_failed: Number(payload.latestLog.sources_failed || 0),
      fetched_count: Number(payload.latestLog.fetched_count || 0),
      accepted_count: Number(payload.latestLog.accepted_count || 0),
      review_queued_count: Number(payload.latestLog.review_queued_count || 0),
      rejected_count: Number(payload.latestLog.rejected_count || 0),
      deduplicated_count: Number(payload.latestLog.deduplicated_count || 0),
      errors: (payload.latestLog.errors || []).slice(0, 20),
      createdAt: serverTimestamp(),
    });
    opCount += 1;
  }

  try {
    if (opCount > 0) {
      await batch.commit();
    }
    return opCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'intelligence_articles');
  }
}
