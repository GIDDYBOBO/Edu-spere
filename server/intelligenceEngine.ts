import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  EDUCATION_INTELLIGENCE_CATEGORIES,
  type EducationIntelligenceCategory,
  type IntelligenceArticle,
  type IntelligenceOverviewStats,
  type IntelligencePublicationStatus,
  type IntelligenceSource,
  type IntelligenceSyncError,
  type IntelligenceSyncLog,
  type RawFetchedArticle,
} from './intelligenceTypes.ts';
import {
  canonicalizeArticleUrl,
  classifyArticleDeterministic,
  computeArticleDocId,
  computeDeduplicationHash,
  computeTitleFingerprint,
} from './intelligenceClassifier.ts';
import {
  fetchRssOrAtomSource,
  NEWS_API_PROVIDERS,
  validateSafeExternalUrl,
} from './intelligenceProviders.ts';
import { resolveProjectRoot } from './appPaths.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_SYNC_INTERVAL_MINUTES = 15;
const MAX_STORED_ARTICLES = 600;
const MAX_SYNC_LOGS = 60;

interface IntelligenceStoreData {
  version: number;
  sources: IntelligenceSource[];
  articles: IntelligenceArticle[];
  sync_logs: IntelligenceSyncLog[];
  last_sync_at: string | null;
  next_sync_at: string | null;
}

const DEFAULT_SOURCES: IntelligenceSource[] = [
  // ------------------------------------------------------------------
  // 8 OFFICIAL NIGERIAN EDUCATION BODIES (Verified Publishing Options)
  // ------------------------------------------------------------------
  {
    id: 'src-fme-ng',
    name: 'Federal Ministry of Education (Nigeria)',
    source_kind: 'official_gov',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://education.gov.ng/',
    feed_url: 'https://education.gov.ng/feed/',
    country: 'Nigeria',
    default_category: 'Education Policies and Reforms',
    education_level: 'All',
    is_official_source: true,
    verified_origin: true,
    enabled: true,
    status_note: 'Verified official RSS 2.0 feed discovered at https://education.gov.ng/feed/ (WordPress official portal).',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-nuc-ng',
    name: 'National Universities Commission (NUC)',
    source_kind: 'official_gov',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://www.nuc.edu.ng/',
    feed_url: 'https://www.nuc.edu.ng/feed/',
    country: 'Nigeria',
    default_category: 'Accreditation and Approved Programmes',
    education_level: 'University',
    is_official_source: true,
    verified_origin: true,
    enabled: true,
    status_note: 'Verified official RSS 2.0 feed discovered at https://www.nuc.edu.ng/feed/.',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-nbte-ng',
    name: 'National Board for Technical Education (NBTE)',
    source_kind: 'official_gov',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://www.nbte.gov.ng/',
    feed_url: 'https://web.nbte.gov.ng/rss.xml',
    country: 'Nigeria',
    default_category: 'Polytechnic Updates',
    education_level: 'Polytechnic',
    is_official_source: true,
    verified_origin: true,
    enabled: true,
    status_note: 'Verified official RSS feed declared via link rel="alternate" at https://web.nbte.gov.ng/rss.xml.',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-jamb-ng',
    name: 'Joint Admissions and Matriculation Board (JAMB)',
    source_kind: 'official_gov',
    integration_type: 'pending_official',
    provider_key: null,
    website_url: 'https://www.jamb.gov.ng/',
    feed_url: null,
    country: 'Nigeria',
    default_category: 'JAMB and UTME',
    education_level: 'Examination Body',
    is_official_source: true,
    verified_origin: false,
    enabled: false,
    status_note:
      'No official public RSS/Atom or JSON API detected on jamb.gov.ng (/feed/, /rss, /wp-json return 404). Configurable entry kept paused pending permitted official feed/API; never scraped.',
    health_status: 'unconfigured',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-ncce-ng',
    name: 'National Commission for Colleges of Education (NCCE)',
    source_kind: 'official_gov',
    integration_type: 'pending_official',
    provider_key: null,
    website_url: 'https://ncce.gov.ng/',
    feed_url: null,
    country: 'Nigeria',
    default_category: 'College of Education Updates',
    education_level: 'College of Education',
    is_official_source: true,
    verified_origin: false,
    enabled: false,
    status_note:
      'No public RSS/Atom or JSON API detected on ncce.gov.ng (returns 404). Awaiting official feed or permitted API.',
    health_status: 'unconfigured',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-neco-ng',
    name: 'National Examinations Council (NECO)',
    source_kind: 'official_gov',
    integration_type: 'pending_official',
    provider_key: null,
    website_url: 'https://neco.gov.ng/',
    feed_url: null,
    country: 'Nigeria',
    default_category: 'WAEC, NECO and NABTEB',
    education_level: 'Examination Body',
    is_official_source: true,
    verified_origin: false,
    enabled: false,
    status_note:
      'neco.gov.ng operates as an SPA without public RSS/Atom feeds. Configurable entry ready for permitted official API integration.',
    health_status: 'unconfigured',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-waec-ng',
    name: 'West African Examinations Council (WAEC Nigeria)',
    source_kind: 'official_gov',
    integration_type: 'pending_official',
    provider_key: null,
    website_url: 'https://www.waecnigeria.org/',
    feed_url: null,
    country: 'Nigeria',
    default_category: 'WAEC, NECO and NABTEB',
    education_level: 'Examination Body',
    is_official_source: true,
    verified_origin: false,
    enabled: false,
    status_note:
      'No public RSS/Atom or open JSON API detected on waecnigeria.org (returns 404). Configurable entry ready for official feed.',
    health_status: 'unconfigured',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-nabteb-ng',
    name: 'National Business and Technical Examinations Board (NABTEB)',
    source_kind: 'official_gov',
    integration_type: 'pending_official',
    provider_key: null,
    website_url: 'https://nabteb.gov.ng/',
    feed_url: null,
    country: 'Nigeria',
    default_category: 'WAEC, NECO and NABTEB',
    education_level: 'Examination Body',
    is_official_source: true,
    verified_origin: false,
    enabled: false,
    status_note:
      'nabteb.gov.ng returns HTTP 503 protection/availability response on public feed probes. Kept disabled in compliance with access protection rules.',
    health_status: 'unconfigured',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },

  // ------------------------------------------------------------------
  // TRUSTED NIGERIAN & INTERNATIONAL EDUCATION RSS PUBLISHERS
  // ------------------------------------------------------------------
  {
    id: 'src-punch-edu',
    name: 'Punch Nigeria — Education Desk',
    source_kind: 'media',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://punchng.com/topics/education/',
    feed_url: 'https://punchng.com/topics/education/feed/',
    country: 'Nigeria',
    default_category: 'Nigerian Education News',
    education_level: 'All',
    is_official_source: false,
    verified_origin: true,
    enabled: true,
    status_note:
      'Independent Nigerian journalism RSS feed. Upstream topic feed currently mixes general breaking news with education stories; strict education-only filtering rejects unrelated items.',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-scholarshipregion',
    name: 'ScholarshipRegion Education & Grants',
    source_kind: 'media',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://www.scholarshipregion.com/',
    feed_url: 'https://www.scholarshipregion.com/feed/',
    country: 'Nigeria',
    default_category: 'Scholarships and Grants',
    education_level: 'University',
    is_official_source: false,
    verified_origin: true,
    enabled: true,
    status_note:
      'Scholarship, fellowship, and opportunity RSS feed. Monitor source health closely: upstream may return anti-bot challenge HTML instead of RSS XML.',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-bbc-edu',
    name: 'BBC News — Education',
    source_kind: 'international',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://www.bbc.co.uk/news/education',
    feed_url: 'https://feeds.bbci.co.uk/news/education/rss.xml',
    country: 'International',
    default_category: 'International Education News',
    education_level: 'International',
    is_official_source: false,
    verified_origin: true,
    enabled: true,
    status_note: 'International education reporting feed via BBC News Education RSS.',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-icef-monitor',
    name: 'ICEF Monitor — International Higher Education',
    source_kind: 'international',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://monitor.icef.com/',
    feed_url: 'https://monitor.icef.com/feed/',
    country: 'International',
    default_category: 'International Scholarships and Study Opportunities',
    education_level: 'International',
    is_official_source: false,
    verified_origin: true,
    enabled: true,
    status_note: 'Global university policy, study-abroad mobility, and international admissions feed.',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },

  // ------------------------------------------------------------------
  // CONFIGURABLE NEWS API PROVIDERS (GNews v4 + Mediastack Adapter)
  // ------------------------------------------------------------------
  {
    id: 'src-gnews-ng',
    name: 'GNews API v4 — Nigerian Education Monitor',
    source_kind: 'media',
    integration_type: 'news_api',
    provider_key: 'gnews',
    website_url: 'https://gnews.io/',
    feed_url: null,
    country: 'Nigeria',
    default_category: 'Nigerian Education News',
    education_level: 'All',
    is_official_source: false,
    verified_origin: true,
    enabled: Boolean((process.env.GNEWS_API_KEY || '').trim()),
    status_note:
      'GNews v4 API (server-side GNEWS_API_KEY). Note: GNews Free plan is restricted to non-commercial testing (100 req/day, max 10 articles/req); paid subscription is required for commercial production.',
    health_status: (process.env.GNEWS_API_KEY || '').trim() ? 'healthy' : 'unconfigured',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-gnews-intl',
    name: 'GNews API v4 — Global Higher Education & EdTech',
    source_kind: 'international',
    integration_type: 'news_api',
    provider_key: 'gnews',
    website_url: 'https://gnews.io/',
    feed_url: null,
    country: 'International',
    default_category: 'International Education News',
    education_level: 'International',
    is_official_source: false,
    verified_origin: true,
    enabled: Boolean((process.env.GNEWS_API_KEY || '').trim()),
    status_note:
      'GNews v4 international education search (server-side GNEWS_API_KEY). Respects free-tier rate limits and attribution terms.',
    health_status: (process.env.GNEWS_API_KEY || '').trim() ? 'healthy' : 'unconfigured',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
  {
    id: 'src-mediastack-adapter',
    name: 'Mediastack API — Pluggable Provider Adapter',
    source_kind: 'media',
    integration_type: 'news_api',
    provider_key: 'mediastack',
    website_url: 'https://mediastack.com/',
    feed_url: null,
    country: 'Nigeria',
    default_category: 'Nigerian Education News',
    education_level: 'All',
    is_official_source: false,
    verified_origin: true,
    enabled: Boolean((process.env.MEDIASTACK_API_KEY || '').trim()),
    status_note:
      'Pluggable secondary News API adapter (activates automatically when MEDIASTACK_API_KEY is configured in server environment variables).',
    health_status: (process.env.MEDIASTACK_API_KEY || '').trim() ? 'healthy' : 'unconfigured',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  },
];

async function classifyUncertainWithGemini(
  raw: RawFetchedArticle,
  currentCategory: EducationIntelligenceCategory
): Promise<{ isEducation: boolean; category: EducationIntelligenceCategory; reason: string } | null> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const resp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Evaluate strictly whether this article headline and summary are genuinely about education, schools, universities, polytechnics, examinations, admissions, scholarships, academic research, or educational technology:\nTitle: ${raw.title}\nSummary: ${raw.description}`,
      config: {
        systemInstruction:
          'You are a strict education news editor for EduSphere Nigeria. Reject general politics, crime, sports, celebrity news, and general business even if a school name is mentioned in passing.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isEducation: { type: Type.BOOLEAN },
            category: { type: Type.STRING, enum: [...EDUCATION_INTELLIGENCE_CATEGORIES] },
            reason: { type: Type.STRING },
          },
          required: ['isEducation', 'category', 'reason'],
        },
      },
    });
    const text = (resp.text || '').trim();
    if (!text) return null;
    const parsed = JSON.parse(text) as {
      isEducation?: boolean;
      category?: EducationIntelligenceCategory;
      reason?: string;
    };
    const validCat = EDUCATION_INTELLIGENCE_CATEGORIES.includes(
      parsed.category as EducationIntelligenceCategory
    )
      ? (parsed.category as EducationIntelligenceCategory)
      : currentCategory;
    return {
      isEducation: Boolean(parsed.isEducation),
      category: validCat,
      reason: String(parsed.reason || 'Gemini secondary classification').slice(0, 320),
    };
  } catch {
    return null;
  }
}

export class EducationIntelligenceEngine {
  private storePath: string;
  private store: IntelligenceStoreData;
  private activeSyncPromise: Promise<IntelligenceSyncLog> | null = null;
  private schedulerHandle: ReturnType<typeof setInterval> | null = null;
  private startupTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private storageMode: 'local_json' | 'temp_fallback' | 'memory_only' = 'local_json';
  private storageHealthy = true;
  private storageError: string | null = null;
  private storageLastSavedAt: string | null = null;

  constructor(customStorePath?: string) {
    this.storePath =
      customStorePath ||
      path.resolve(resolveProjectRoot(__dirname), 'data', 'education-intelligence.json');
    this.store = this.loadOrInitializeStore();
  }

  private loadOrInitializeStore(): IntelligenceStoreData {
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf-8')) as IntelligenceStoreData;
        if (parsed && Array.isArray(parsed.sources) && Array.isArray(parsed.articles)) {
          // Merge any newly introduced default sources while preserving admin toggles/metrics
          const byId = new Map(parsed.sources.map((s) => [s.id, s]));
          for (const def of DEFAULT_SOURCES) {
            if (!byId.has(def.id)) {
              byId.set(def.id, { ...def });
            } else {
              const existing = byId.get(def.id)!;
              // Sync dynamic env key readiness for news_api sources
              if (existing.integration_type === 'news_api' && existing.provider_key) {
                const configured = NEWS_API_PROVIDERS[existing.provider_key]?.isConfigured() ?? false;
                if (!configured) {
                  existing.health_status = 'unconfigured';
                  existing.enabled = false;
                } else if (existing.health_status === 'unconfigured') {
                  existing.health_status = 'healthy';
                  existing.enabled = true;
                }
              }
            }
          }
          return {
            version: parsed.version || 1,
            sources: Array.from(byId.values()),
            articles: parsed.articles,
            sync_logs: Array.isArray(parsed.sync_logs) ? parsed.sync_logs : [],
            last_sync_at: parsed.last_sync_at || null,
            next_sync_at: parsed.next_sync_at || null,
          };
        }
      }
    } catch (err) {
      console.warn('Could not read intelligence store, initializing fresh registry:', err);
    }

    const fresh: IntelligenceStoreData = {
      version: 1,
      sources: DEFAULT_SOURCES.map((s) => ({ ...s })),
      articles: [],
      sync_logs: [],
      last_sync_at: null,
      next_sync_at: null,
    };
    this.saveStore(fresh);
    return fresh;
  }

  private saveStore(data: IntelligenceStoreData = this.store): void {
    try {
      const dir = path.dirname(this.storePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${this.storePath}.tmp-${process.pid}`;
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.storePath);
      this.storageHealthy = this.storageMode === 'local_json';
      this.storageError = this.storageMode === 'temp_fallback' ? this.storageError : null;
      this.storageLastSavedAt = new Date().toISOString();
    } catch (primaryErr) {
      const primaryMessage =
        primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      const fallbackPath = path.join(os.tmpdir(), 'edusphere-education-intelligence.json');
      try {
        this.storePath = fallbackPath;
        fs.writeFileSync(fallbackPath, JSON.stringify(data, null, 2), 'utf-8');
        this.storageMode = 'temp_fallback';
        this.storageHealthy = false;
        this.storageError = `Primary store write failed (${primaryMessage}); using temporary fallback (${fallbackPath}).`;
        this.storageLastSavedAt = new Date().toISOString();
        console.warn('[IntelligenceEngine]', this.storageError);
      } catch (fallbackErr) {
        const fallbackMessage =
          fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        this.storageMode = 'memory_only';
        this.storageHealthy = false;
        this.storageError = `Store persistence failed (${primaryMessage}; fallback failed: ${fallbackMessage}). Operating in memory only.`;
        console.error('[IntelligenceEngine]', this.storageError);
      }
    }
  }

  public startScheduler(runInitialStartupSync = true): void {
    if (this.schedulerHandle) return;
    const intervalMs = DEFAULT_SYNC_INTERVAL_MINUTES * 60 * 1000;
    this.store.next_sync_at = new Date(Date.now() + intervalMs).toISOString();
    this.saveStore();

    this.schedulerHandle = setInterval(() => {
      void this.runSyncCycle('scheduler').catch((err) => {
        console.error('Background Education Intelligence sync error:', err);
      });
    }, intervalMs);

    if (typeof this.schedulerHandle.unref === 'function') {
      this.schedulerHandle.unref();
    }

    if (runInitialStartupSync) {
      this.startupTimeoutHandle = setTimeout(() => {
        void this.runSyncCycle('startup').catch((err) => {
          console.error('Startup Education Intelligence sync error:', err);
        });
      }, 2000);
      if (typeof this.startupTimeoutHandle.unref === 'function') {
        this.startupTimeoutHandle.unref();
      }
    }
  }

  public stopScheduler(): void {
    if (this.schedulerHandle) {
      clearInterval(this.schedulerHandle);
      this.schedulerHandle = null;
    }
    if (this.startupTimeoutHandle) {
      clearTimeout(this.startupTimeoutHandle);
      this.startupTimeoutHandle = null;
    }
  }

  public async ingestSingleRawArticle(
    raw: RawFetchedArticle,
    source: IntelligenceSource,
    allowGeminiReview = false
  ): Promise<{ outcome: 'accepted' | 'review_queued' | 'rejected' | 'duplicate'; article?: IntelligenceArticle }> {
    const canonicalUrl = canonicalizeArticleUrl(raw.article_url);
    const dedupHash = computeDeduplicationHash(canonicalUrl, raw.title);
    const titleFp = computeTitleFingerprint(raw.title);

    // Prevent duplicates by canonical URL, deduplication hash, or identical normalized headline
    const isDup = this.store.articles.some((existing) => {
      const existingUrl = canonicalizeArticleUrl(existing.article_url);
      if (existingUrl === canonicalUrl) return true;
      if (existing.deduplication_hash === dedupHash) return true;
      if (computeTitleFingerprint(existing.title) === titleFp) return true;
      return false;
    });

    if (isDup) {
      return { outcome: 'duplicate' };
    }

    const classification = classifyArticleDeterministic(raw, source);

    // Optional secondary LLM classification for uncertain borderline articles
    if (classification.relevance_status === 'uncertain' && allowGeminiReview) {
      const gemini = await classifyUncertainWithGemini(raw, classification.category);
      if (gemini) {
        classification.category = gemini.category;
        if (!gemini.isEducation) {
          classification.relevance_status = 'rejected';
          classification.publication_status = 'rejected';
          classification.relevance_reason = `Secondary classifier excluded: ${gemini.reason}`;
        } else {
          classification.relevance_reason = `Uncertain headline confirmed by secondary review (${gemini.reason}) — awaiting editorial check.`;
        }
      }
    }

    const nowIso = new Date().toISOString();
    const articleId = computeArticleDocId(dedupHash);

    const record: IntelligenceArticle = {
      id: articleId,
      title: raw.title.slice(0, 380),
      description: raw.description.slice(0, 1900),
      source_name: raw.source_name.slice(0, 180),
      source_url: raw.source_url.slice(0, 480),
      article_url: canonicalUrl.slice(0, 780),
      image_url: raw.image_url ? raw.image_url.slice(0, 780) : null,
      category: classification.category,
      country: classification.country,
      institution_id: classification.institution_id,
      institution_name: classification.institution_name,
      education_level: classification.education_level,
      source_type: source.source_kind,
      source_id: source.id,
      published_at: raw.published_at || nowIso,
      retrieved_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
      is_official: Boolean(source.is_official_source && source.verified_origin),
      relevance_status: classification.relevance_status,
      relevance_score: classification.relevance_score,
      relevance_reason: classification.relevance_reason.slice(0, 380),
      publication_status: classification.publication_status,
      external_article_id: raw.external_article_id.slice(0, 380),
      deduplication_hash: dedupHash,
      is_featured: classification.is_featured,
      flag_reason: null,
      moderated_by: null,
    };

    this.store.articles.unshift(record);
    if (this.store.articles.length > MAX_STORED_ARTICLES) {
      this.store.articles = this.store.articles.slice(0, MAX_STORED_ARTICLES);
    }

    if (record.publication_status === 'published') {
      return { outcome: 'accepted', article: record };
    }
    if (record.publication_status === 'pending_review') {
      return { outcome: 'review_queued', article: record };
    }
    return { outcome: 'rejected', article: record };
  }

  public async runSyncCycle(
    trigger: IntelligenceSyncLog['trigger'] = 'manual'
  ): Promise<IntelligenceSyncLog> {
    if (this.activeSyncPromise) {
      return this.activeSyncPromise;
    }

    this.activeSyncPromise = this.executeSyncCycle(trigger).finally(() => {
      this.activeSyncPromise = null;
    });
    return this.activeSyncPromise;
  }

  private async executeSyncCycle(
    trigger: IntelligenceSyncLog['trigger']
  ): Promise<IntelligenceSyncLog> {
    const startedAt = new Date().toISOString();
    let sourcesChecked = 0;
    let sourcesSucceeded = 0;
    let sourcesFailed = 0;
    let fetchedCount = 0;
    let acceptedCount = 0;
    let reviewQueuedCount = 0;
    let rejectedCount = 0;
    let deduplicatedCount = 0;
    const errors: IntelligenceSyncError[] = [];

    let geminiReviewsLeft = 3;

    for (const source of this.store.sources) {
      if (!source.enabled) {
        if (source.integration_type === 'news_api' && source.provider_key) {
          const isCfg = NEWS_API_PROVIDERS[source.provider_key]?.isConfigured() ?? false;
          source.health_status = isCfg ? 'disabled' : 'unconfigured';
        } else if (source.integration_type === 'pending_official') {
          source.health_status = 'unconfigured';
        } else {
          source.health_status = 'disabled';
        }
        continue;
      }

      if (source.integration_type === 'pending_official') {
        source.health_status = 'unconfigured';
        continue;
      }

      if (source.integration_type === 'news_api' && source.provider_key) {
        const provider = NEWS_API_PROVIDERS[source.provider_key];
        if (!provider || !provider.isConfigured()) {
          source.health_status = 'unconfigured';
          source.last_error = `${source.provider_key.toUpperCase()}_API_KEY not configured`;
          continue;
        }
      }

      sourcesChecked += 1;
      source.last_checked_at = new Date().toISOString();

      try {
        let rawBatch: RawFetchedArticle[] = [];
        if (source.integration_type === 'rss' || source.integration_type === 'atom') {
          rawBatch = await fetchRssOrAtomSource(source);
        } else if (source.integration_type === 'news_api' && source.provider_key) {
          rawBatch = await NEWS_API_PROVIDERS[source.provider_key].fetchEducationArticles(source);
        }

        fetchedCount += rawBatch.length;
        let sourceNewCount = 0;

        for (const raw of rawBatch) {
          const useGemini = geminiReviewsLeft > 0;
          const res = await this.ingestSingleRawArticle(raw, source, useGemini);
          if (res.outcome === 'review_queued' && useGemini) {
            geminiReviewsLeft -= 1;
          }
          if (res.outcome === 'accepted') {
            acceptedCount += 1;
            sourceNewCount += 1;
          } else if (res.outcome === 'review_queued') {
            reviewQueuedCount += 1;
            sourceNewCount += 1;
          } else if (res.outcome === 'rejected') {
            rejectedCount += 1;
          } else {
            deduplicatedCount += 1;
          }
        }

        source.articles_imported_count += sourceNewCount;
        source.last_success_at = new Date().toISOString();
        source.last_error = null;
        source.consecutive_failures = 0;
        source.health_status = 'healthy';
        sourcesSucceeded += 1;
      } catch (err) {
        sourcesFailed += 1;
        source.consecutive_failures += 1;
        const rawMessage = err instanceof Error ? err.message : String(err);
        const message = rawMessage.replace(
          /([?&](?:apikey|access_key|api_key|token)=)[^&\s]+/gi,
          '$1[REDACTED]'
        );
        const isHardFailure =
          source.consecutive_failures >= 2 ||
          /anti-bot|authentication failed|HTTP 401|HTTP 404/i.test(message);
        source.health_status = isHardFailure ? 'failed' : 'degraded';
        source.last_error = message.slice(0, 480);
        errors.push({
          sourceId: source.id,
          sourceName: source.name,
          message: message.slice(0, 400),
        });
      }
    }

    // Sort newest published first
    this.store.articles.sort((a, b) => b.published_at.localeCompare(a.published_at));

    const finishedAt = new Date().toISOString();
    const status: IntelligenceSyncLog['status'] =
      sourcesChecked === 0
        ? 'completed'
        : sourcesFailed === 0
          ? 'completed'
          : sourcesSucceeded > 0
            ? 'partial'
            : 'failed';

    const syncLog: IntelligenceSyncLog = {
      id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      started_at: startedAt,
      finished_at: finishedAt,
      trigger,
      status,
      sources_checked: sourcesChecked,
      sources_succeeded: sourcesSucceeded,
      sources_failed: sourcesFailed,
      fetched_count: fetchedCount,
      accepted_count: acceptedCount,
      review_queued_count: reviewQueuedCount,
      rejected_count: rejectedCount,
      deduplicated_count: deduplicatedCount,
      errors: errors.slice(0, 25),
    };

    this.store.sync_logs.unshift(syncLog);
    if (this.store.sync_logs.length > MAX_SYNC_LOGS) {
      this.store.sync_logs = this.store.sync_logs.slice(0, MAX_SYNC_LOGS);
    }

    this.store.last_sync_at = finishedAt;
    this.store.next_sync_at = new Date(
      Date.now() + DEFAULT_SYNC_INTERVAL_MINUTES * 60 * 1000
    ).toISOString();
    this.saveStore();

    return syncLog;
  }

  public listPublicArticles(filters?: {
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
  }): IntelligenceArticle[] {
    let items = this.store.articles.filter((a) => a.publication_status === 'published');

    if (filters?.category && filters.category !== 'all') {
      items = items.filter((a) => a.category === filters.category);
    }
    if (filters?.country && filters.country !== 'all') {
      const c = filters.country.toLowerCase();
      items = items.filter((a) => a.country.toLowerCase() === c);
    }
    if (filters?.institution_id && filters.institution_id !== 'all') {
      items = items.filter((a) => a.institution_id === filters.institution_id);
    }
    if (filters?.education_level && filters.education_level !== 'all') {
      items = items.filter((a) => a.education_level === filters.education_level);
    }
    if (filters?.source_id && filters.source_id !== 'all') {
      items = items.filter((a) => a.source_id === filters.source_id);
    }
    if (filters?.official_only) {
      items = items.filter((a) => a.is_official);
    }
    if (filters?.date_from) {
      items = items.filter((a) => a.published_at.slice(0, 10) >= filters.date_from!);
    }
    if (filters?.date_to) {
      items = items.filter((a) => a.published_at.slice(0, 10) <= filters.date_to!);
    }
    if (filters?.q?.trim()) {
      const q = filters.q.trim().toLowerCase();
      items = items.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.source_name.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          (a.institution_name || '').toLowerCase().includes(q)
      );
    }

    items.sort((a, b) => b.published_at.localeCompare(a.published_at));
    const max = Math.min(Math.max(Number(filters?.limit || 120), 1), 300);
    return items.slice(0, max);
  }

  public getPublicSourcesSummary(): Array<{
    id: string;
    name: string;
    source_kind: IntelligenceSource['source_kind'];
    integration_type: IntelligenceSource['integration_type'];
    website_url: string;
    country: string;
    is_official_source: boolean;
    verified_origin: boolean;
    enabled: boolean;
    health_status: IntelligenceSource['health_status'];
    status_note: string;
    articles_imported_count: number;
    last_checked_at: string | null;
    last_success_at: string | null;
    last_error: string | null;
    consecutive_failures: number;
  }> {
    return this.store.sources.map((s) => ({
      id: s.id,
      name: s.name,
      source_kind: s.source_kind,
      integration_type: s.integration_type,
      website_url: s.website_url,
      country: s.country,
      is_official_source: s.is_official_source,
      verified_origin: s.verified_origin,
      enabled: s.enabled,
      health_status: s.health_status,
      status_note: s.status_note,
      articles_imported_count: s.articles_imported_count,
      last_checked_at: s.last_checked_at,
      last_success_at: s.last_success_at,
      last_error: s.last_error,
      consecutive_failures: s.consecutive_failures,
    }));
  }

  public getAdminOverview(): {
    stats: IntelligenceOverviewStats;
    sources: IntelligenceSource[];
    articles: IntelligenceArticle[];
    sync_logs: IntelligenceSyncLog[];
  } {
    const articles = this.store.articles;
    const sources = this.store.sources;
    const gnewsConfigured = NEWS_API_PROVIDERS.gnews.isConfigured();
    const mediastackConfigured = NEWS_API_PROVIDERS.mediastack.isConfigured();
    const geminiConfigured = Boolean(
      (process.env.GEMINI_API_KEY || '').trim() &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );

    const stats: IntelligenceOverviewStats = {
      total_collected: articles.length,
      published_count: articles.filter((a) => a.publication_status === 'published').length,
      pending_review_count: articles.filter((a) => a.publication_status === 'pending_review').length,
      rejected_count: articles.filter((a) => a.publication_status === 'rejected').length,
      flagged_count: articles.filter((a) => a.publication_status === 'flagged').length,
      unpublished_count: articles.filter((a) => a.publication_status === 'unpublished').length,
      enabled_sources: sources.filter((s) => s.enabled).length,
      disabled_sources: sources.filter((s) => !s.enabled && s.health_status === 'disabled').length,
      unconfigured_sources: sources.filter((s) => s.health_status === 'unconfigured').length,
      healthy_sources: sources.filter((s) => s.enabled && s.health_status === 'healthy').length,
      degraded_sources: sources.filter((s) => s.enabled && s.health_status === 'degraded').length,
      failed_sources: sources.filter((s) => s.enabled && s.health_status === 'failed').length,
      failed_syncs_count: this.store.sync_logs.filter((l) => l.status !== 'completed').length,
      last_sync_at: this.store.last_sync_at,
      last_sync_status: this.store.sync_logs[0]?.status ?? null,
      next_sync_at: this.store.next_sync_at,
      sync_interval_minutes: DEFAULT_SYNC_INTERVAL_MINUTES,
      is_syncing: Boolean(this.activeSyncPromise),
      gnews_configured: gnewsConfigured,
      mediastack_configured: mediastackConfigured,
      gemini_classifier_configured: geminiConfigured,
      storage_mode: this.storageMode,
      storage_healthy: this.storageHealthy,
      storage_path: this.storePath,
      storage_error: this.storageError,
      storage_last_saved_at: this.storageLastSavedAt,
      firestore_server_iam_note:
        'Unattended 15-minute backend sync persists to local JSON storage on the Node/Express server (ephemeral across container restarts unless persistent storage or server Firestore IAM is configured).',
    };

    return {
      stats,
      sources,
      articles: articles.slice(0, 250),
      sync_logs: this.store.sync_logs.slice(0, 30),
    };
  }

  public toggleSource(sourceId: string, enabled: boolean): IntelligenceSource {
    const target = this.store.sources.find((s) => s.id === sourceId);
    if (!target) {
      throw new Error('News source not found.');
    }
    if (enabled && target.integration_type === 'pending_official' && !target.feed_url) {
      throw new Error(
        `${target.name} currently has no public RSS/Atom or permitted API endpoint. Attach a verified feed URL first.`
      );
    }
    if (enabled && target.integration_type === 'news_api' && target.provider_key) {
      const configured = NEWS_API_PROVIDERS[target.provider_key]?.isConfigured() ?? false;
      if (!configured) {
        throw new Error(
          `Cannot enable ${target.name} until its server environment API key is configured.`
        );
      }
    }

    target.enabled = enabled;
    if (!enabled) {
      target.health_status = 'disabled';
    } else if (target.consecutive_failures >= 2) {
      target.health_status = 'failed';
    } else if (target.consecutive_failures === 1) {
      target.health_status = 'degraded';
    } else {
      target.health_status = 'healthy';
    }
    this.saveStore();
    return target;
  }

  public async addCustomRssSource(input: {
    name: string;
    feed_url: string;
    website_url?: string;
    country: string;
    default_category: EducationIntelligenceCategory;
    education_level: IntelligenceArticle['education_level'];
    source_kind: IntelligenceSource['source_kind'];
  }): Promise<IntelligenceSource> {
    const cleanName = input.name.trim().slice(0, 180);
    if (cleanName.length < 3) {
      throw new Error('Source name must be at least 3 characters.');
    }

    const parsedFeed = await validateSafeExternalUrl(input.feed_url);
    const feedStr = parsedFeed.toString();

    const duplicate = this.store.sources.find(
      (s) => s.feed_url && canonicalizeArticleUrl(s.feed_url) === canonicalizeArticleUrl(feedStr)
    );
    if (duplicate) {
      throw new Error(`Feed URL is already registered under "${duplicate.name}".`);
    }

    let siteStr = `${parsedFeed.protocol}//${parsedFeed.hostname}/`;
    if (input.website_url?.trim()) {
      const parsedSite = await validateSafeExternalUrl(input.website_url);
      siteStr = parsedSite.toString();
    }

    const newSource: IntelligenceSource = {
      id: `src-rss-${Date.now().toString(36)}`,
      name: cleanName,
      source_kind: input.source_kind === 'official_gov' ? 'media' : input.source_kind,
      integration_type: 'rss',
      provider_key: null,
      website_url: siteStr,
      feed_url: feedStr,
      country: input.country.trim().slice(0, 60) || 'Nigeria',
      default_category: EDUCATION_INTELLIGENCE_CATEGORIES.includes(input.default_category)
        ? input.default_category
        : 'Nigerian Education News',
      education_level: input.education_level || 'All',
      is_official_source: false,
      verified_origin: false,
      enabled: true,
      status_note: 'Custom RSS/Atom publisher added via Admin Dashboard.',
      health_status: 'healthy',
      last_checked_at: null,
      last_success_at: null,
      last_error: null,
      articles_imported_count: 0,
      consecutive_failures: 0,
    };

    this.store.sources.push(newSource);
    this.saveStore();
    return newSource;
  }

  public moderateArticle(
    articleId: string,
    actorEmail: string,
    patch: {
      publication_status?: IntelligencePublicationStatus;
      category?: EducationIntelligenceCategory;
      is_featured?: boolean;
      flag_reason?: string | null;
    }
  ): IntelligenceArticle {
    const article = this.store.articles.find((a) => a.id === articleId);
    if (!article) {
      throw new Error('Article not found.');
    }

    if (patch.publication_status) {
      article.publication_status = patch.publication_status;
      if (patch.publication_status === 'published') {
        article.relevance_status = 'relevant';
      } else if (patch.publication_status === 'rejected') {
        article.relevance_status = 'rejected';
      }
    }
    if (patch.category && EDUCATION_INTELLIGENCE_CATEGORIES.includes(patch.category)) {
      article.category = patch.category;
    }
    if (typeof patch.is_featured === 'boolean') {
      article.is_featured = patch.is_featured;
    }
    if (patch.flag_reason !== undefined) {
      article.flag_reason = patch.flag_reason ? patch.flag_reason.slice(0, 380) : null;
    }

    article.moderated_by = actorEmail.slice(0, 120);
    article.updated_at = new Date().toISOString();
    this.saveStore();
    return article;
  }
}

export const intelligenceEngine = new EducationIntelligenceEngine();
