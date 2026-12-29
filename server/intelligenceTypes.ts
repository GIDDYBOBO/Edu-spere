export const EDUCATION_INTELLIGENCE_CATEGORIES = [
  'Nigerian Education News',
  'International Education News',
  'University Updates',
  'Polytechnic Updates',
  'College of Education Updates',
  'Primary and Secondary School Updates',
  'JAMB and UTME',
  'WAEC, NECO and NABTEB',
  'Admissions and Matriculation',
  'Scholarships and Grants',
  'Student Opportunities',
  'Education Policies and Reforms',
  'School Fees and Academic Calendars',
  'Accreditation and Approved Programmes',
  'Examination Timetables and Results',
  'School Closures and Resumption',
  'Research and Academic Achievements',
  'Educational Technology',
  'Online Learning and Professional Development',
  'International Scholarships and Study Opportunities',
] as const;

export type EducationIntelligenceCategory =
  (typeof EDUCATION_INTELLIGENCE_CATEGORIES)[number];

export type IntelligenceEducationLevel =
  | 'All'
  | 'University'
  | 'Polytechnic'
  | 'College of Education'
  | 'Secondary & Primary'
  | 'Examination Body'
  | 'International';

export type IntelligenceSourceKind =
  | 'official_gov'
  | 'official_institution'
  | 'media'
  | 'international';

export type IntelligencePublicationStatus =
  | 'published'
  | 'pending_review'
  | 'rejected'
  | 'unpublished'
  | 'flagged';

export type IntelligenceRelevanceStatus = 'relevant' | 'uncertain' | 'rejected';

export interface IntelligenceArticle {
  id: string;
  title: string;
  description: string;
  source_name: string;
  source_url: string;
  article_url: string;
  image_url: string | null;
  category: EducationIntelligenceCategory;
  country: string;
  institution_id: string | null;
  institution_name?: string | null;
  education_level: IntelligenceEducationLevel;
  source_type: IntelligenceSourceKind;
  source_id: string;
  published_at: string;
  retrieved_at: string;
  created_at: string;
  updated_at: string;
  is_official: boolean;
  relevance_status: IntelligenceRelevanceStatus;
  relevance_score: number;
  relevance_reason: string;
  publication_status: IntelligencePublicationStatus;
  external_article_id: string;
  deduplication_hash: string;
  is_featured?: boolean;
  flag_reason?: string | null;
  moderated_by?: string | null;
}

export interface IntelligenceSource {
  id: string;
  name: string;
  source_kind: IntelligenceSourceKind;
  integration_type: 'rss' | 'atom' | 'news_api' | 'pending_official';
  provider_key?: 'gnews' | 'mediastack' | null;
  website_url: string;
  feed_url: string | null;
  country: string;
  default_category: EducationIntelligenceCategory;
  education_level: IntelligenceEducationLevel;
  is_official_source: boolean;
  verified_origin: boolean;
  enabled: boolean;
  status_note: string;
  health_status: 'healthy' | 'degraded' | 'failed' | 'disabled' | 'unconfigured';
  last_checked_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  articles_imported_count: number;
  consecutive_failures: number;
}

export interface IntelligenceSyncError {
  sourceId: string;
  sourceName: string;
  message: string;
}

export interface IntelligenceSyncLog {
  id: string;
  started_at: string;
  finished_at: string;
  trigger: 'scheduler' | 'manual' | 'cron' | 'startup';
  status: 'completed' | 'partial' | 'failed';
  sources_checked: number;
  sources_succeeded: number;
  sources_failed: number;
  fetched_count: number;
  accepted_count: number;
  review_queued_count: number;
  rejected_count: number;
  deduplicated_count: number;
  errors: IntelligenceSyncError[];
}

export interface RawFetchedArticle {
  title: string;
  description: string;
  article_url: string;
  image_url: string | null;
  published_at: string;
  source_name: string;
  source_url: string;
  external_article_id: string;
  country_hint?: string;
}

export interface IntelligenceOverviewStats {
  total_collected: number;
  published_count: number;
  pending_review_count: number;
  rejected_count: number;
  flagged_count: number;
  unpublished_count: number;
  enabled_sources: number;
  disabled_sources: number;
  unconfigured_sources: number;
  healthy_sources: number;
  degraded_sources: number;
  failed_sources: number;
  failed_syncs_count: number;
  last_sync_at: string | null;
  last_sync_status: 'completed' | 'partial' | 'failed' | null;
  next_sync_at: string | null;
  sync_interval_minutes: number;
  is_syncing: boolean;
  gnews_configured: boolean;
  mediastack_configured: boolean;
  gemini_classifier_configured: boolean;
  storage_mode: 'local_json' | 'temp_fallback' | 'memory_only';
  storage_healthy: boolean;
  storage_path: string;
  storage_error: string | null;
  storage_last_saved_at: string | null;
  firestore_server_iam_note: string;
}
