export type UserRole =
  | 'super_admin'
  | 'institution_admin'
  | 'verification_admin'
  | 'editor'
  | 'contributor'
  | 'student'
  | 'parent'
  | 'lecturer';

export type InstitutionCategory =
  | 'university'
  | 'polytechnic'
  | 'college_of_education'
  | 'monotechnic'
  | 'technical_vocational'
  | 'secondary_school'
  | 'primary_school'
  | 'nursery_school'
  | 'specialised_institution';

export type InstitutionLevel =
  | 'nursery'
  | 'primary'
  | 'secondary'
  | 'vocational'
  | 'polytechnic'
  | 'monotechnic'
  | 'college_of_education'
  | 'federal_university'
  | 'state_university'
  | 'private_university'
  | 'specialised_institution';

export type OwnershipType =
  | 'Federal'
  | 'State'
  | 'Private'
  | 'Missionary'
  | 'Community';

export type VerificationStatus =
  | 'draft'
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'unverified'
  | 'flagged';

export type PublicationStatus =
  | 'unpublished'
  | 'published'
  | 'archived';

export interface Course {
  id: string;
  institutionId: string;
  name: string;
  code?: string;
  degreeType: string; // 'B.Sc.', 'B.Eng.', 'MBBS', 'HND', 'ND', 'NCE', 'SSCE'
  durationYears: number;
  accreditationStatus: string;
  cutOffMark?: number;
  utmeSubjects?: string[];
  oLevelRequirements?: string;
  directEntryRequirements?: string;
  careerOpportunities?: string;
}

export interface Department {
  id: string;
  name: string;
  headOfDepartment?: string;
  courses: Course[];
}

export interface Faculty {
  id: string;
  name: string;
  deanName?: string;
  departments: Department[];
}

export interface AdmissionInfo {
  academicSession: string;
  generalCutOffMark: number;
  postUtmeFeeNaira?: number;
  applicationDeadline?: string;
  postUtmeExamDate?: string;
  admissionPortalUrl?: string;
  directEntryInfo?: string;
  guidelines: string;
}

export interface Facility {
  id: string;
  name: string;
  category: 'Library' | 'Laboratory' | 'Sports' | 'Hostel' | 'ICT' | 'Medical' | 'Auditorium';
  description: string;
  verified: boolean;
}

export interface Review {
  id: string;
  authorName: string;
  authorRole: 'Student' | 'Alumnus' | 'Parent' | 'Lecturer';
  rating: number; // 1-5
  comment: string;
  date: string;
  academicYear?: string;
}

export interface SourceReference {
  name: string;
  url?: string;
  verificationDate?: string;
  publisher?: string;
}

export interface VerificationRecord {
  id: string;
  institutionId: string;
  status: VerificationStatus;
  reviewerName: string;
  reviewerEmail?: string;
  sourceUsed: string;
  notes?: string;
  changesSummary?: string;
  timestamp: string;
}

export interface DataReport {
  id: string;
  institutionId: string;
  institutionName: string;
  category: 'Cut-Off Mark' | 'Accreditation' | 'Fees Schedule' | 'Contact / Portal URL' | 'Faculty / Course' | 'Other';
  details: string;
  suggestedCorrection?: string;
  reportedByEmail: string;
  reportedByName: string;
  timestamp: string;
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  adminNotes?: string;
}

export interface Institution {
  id: string;
  slug: string;
  name: string;
  commonName?: string;
  acronym: string;
  category: InstitutionCategory;
  level: InstitutionLevel;
  ownership: OwnershipType;
  state: string;
  lga: string;
  city: string;
  address: string;
  establishmentYear: number;
  motto: string;
  websiteUrl: string;
  email: string;
  phone: string;
  logoUrl?: string;
  coverImageUrl?: string;
  verificationStatus: VerificationStatus;
  publicationStatus: PublicationStatus;
  verifiedAt?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  verificationNotes?: string;
  publishedAt?: string;
  publishedBy?: string;
  publishedByName?: string;
  archivedAt?: string;
  archivedBy?: string;
  isArchived?: boolean;
  createdAt?: string;
  createdBy?: string;
  createdByName?: string;
  updatedBy?: string;
  updatedByName?: string;
  chancellorOrPrincipal?: string;
  studentPopulationRange?: string;
  academicStaffCount?: number;
  accreditationBody: string;
  accreditationStatus?: string;
  accreditationReference?: string;
  nationalRanking?: number;
  description: string;
  isFeatured?: boolean;
  schoolFeesRange?: string;
  sourceReference?: SourceReference;
  verificationHistory?: VerificationRecord[];
  formerNames?: string[];
  successorName?: string;
  isHistorical?: boolean;
  operationalStatusNote?: string;
  faculties?: Faculty[];
  admissionInfo?: AdmissionInfo;
  facilities?: Facility[];
  reviews?: Review[];
  contactVerification?: {
    phone: 'verified' | 'unverified' | 'placeholder';
    email: 'verified' | 'unverified' | 'placeholder';
    website?: 'verified' | 'unverified';
    note?: string;
  };
  lastUpdated: string;
}

export interface NewsArticle {
  id: string;
  institutionId?: string;
  institutionName?: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  category: 'Admissions' | 'Academic Calendar' | 'Research' | 'Convocation' | 'Policy' | 'Scholarships';
  publishedAt: string;
  imageUrl?: string;
  readTime: string;
  isPublished: boolean;
}

export type ScholarshipFundingType =
  | 'full'
  | 'partial'
  | 'tuition_only'
  | 'stipend'
  | 'grant'
  | 'fellowship'
  | 'unknown';

export type ScholarshipVerificationStatus =
  | 'unverified'
  | 'pending_review'
  | 'verified'
  | 'rejected';

export interface Scholarship {
  id: string;
  title: string;
  providerName: string;
  providerType: 'Federal Government' | 'State Government' | 'Corporate Foundation' | 'International Agency' | 'Alumni' | 'University';
  description?: string;
  countryOfOrigin?: string;
  eligibleCountries?: string[];
  studyDestination?: string[];
  educationLevels: string[];
  eligibleFields?: string[];
  fundingType?: ScholarshipFundingType;
  fundingAmount?: number;
  currency?: string;
  isFullyFunded?: boolean;
  coverage: string;
  amountDescription?: string;
  eligibilityCriteria: string[];
  requiredDocuments?: string[];
  targetStates?: string[];
  deadline: string;
  opensAt?: string;
  status?: 'active' | 'upcoming' | 'expired' | 'archived';
  applicationUrl: string;
  sourceName?: string;
  sourceUrl?: string;
  publishedAt?: string;
  lastVerifiedAt?: string;
  lastUpdated?: string;
  verificationNote?: string;
  verificationStatus?: ScholarshipVerificationStatus;
  verifiedByEmail?: string;
  approvedByEmail?: string;
  approvedAt?: string;
  providerId?: string;
  recordType?: 'opportunity' | 'announcement';
  isVerified: boolean;
}

export interface Achievement {
  id: string;
  institutionId: string;
  institutionName: string;
  recipientName: string;
  recipientRole: 'Student' | 'Lecturer' | 'Researcher' | 'Institutional Team';
  title: string;
  awardBody: string;
  year: number;
  description: string;
  verificationStatus: VerificationStatus;
  field: string;
}

export interface AcademicResource {
  id: string;
  title: string;
  category: 'JAMB Syllabus' | 'Past Questions' | 'Post-UTME Guide' | 'Curriculum Benchmark' | 'Research Repository';
  educationLevel: string;
  targetSubject: string;
  fileFormat: string;
  downloadCount: number;
  verifiedBy: string;
}

export interface CommunityTopic {
  id: string;
  title: string;
  authorName: string;
  authorRole: UserRole;
  category: 'JAMB Prep' | 'Admission Advice' | 'Campus Life' | 'Scholarships' | 'Postgraduate Study';
  repliesCount: number;
  viewsCount: number;
  lastActivity: string;
}

export interface AuditLog {
  id: string;
  actorEmail: string;
  actorName?: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  timestamp: string;
}

export interface PublicProfileVisibility {
  showCourse: boolean;
  showLevelOrYear: boolean;
  showStateOfOrigin: boolean;
  showBio: boolean;
  showEmail: boolean;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  stateOfOrigin?: string;
  institutionId?: string;
  academicStatus?: 'Student' | 'Alumnus' | 'Prospective Applicant' | 'Parent' | 'Lecturer';
  schoolName?: string;
  courseOfStudy?: string;
  studyLevelOrGradYear?: string;
  bio?: string;
  phone?: string;
  publicFields?: PublicProfileVisibility;
  appliedInviteId?: string;
  savedInstitutionIds: string[];
}

export interface PublicStudentProfile {
  uid: string;
  fullName: string;
  academicStatus?: string;
  schoolName: string;
  institutionId?: string;
  courseOfStudy?: string;
  studyLevelOrGradYear?: string;
  stateOfOrigin?: string;
  bio?: string;
  email?: string;
  updatedAt: string;
}

export interface RegistrarAccessRequest {
  id: string;
  applicantUid: string;
  applicantGoogleEmail: string;
  applicantName: string;
  officialTitle: string;
  institutionId: string;
  institutionName: string;
  institutionWebsite?: string;
  officialEmail: string;
  officialPhone: string;
  verificationImageData?: string;
  preferredCallDate: string;
  preferredCallTimeWat: string;
  callChannel: string;
  authorizationNotes?: string;
  domainMatched?: boolean;
  status: 'pending_review' | 'call_scheduled' | 'approved' | 'rejected';
  adminNotes?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionChangeProposal {
  id: string;
  institutionId: string;
  institutionName: string;
  proposerUid: string;
  proposerName: string;
  proposerEmail: string;
  officialTitle?: string;
  officialEmail?: string;
  officialPhone?: string;
  domainMatched?: boolean;
  isNewInstitution?: boolean;
  verificationImageData?: string;
  newInstitutionMeta?: {
    state?: string;
    level?: string;
    ownership?: string;
    accreditationBody?: string;
    city?: string;
    lga?: string;
    acronym?: string;
  };
  summary: string;
  proposedUpdates: Partial<Institution>;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type LiveScholarshipTier =
  | 'Secondary School'
  | 'Undergraduate & Tertiary'
  | 'Internships'
  | 'Masters'
  | 'PhD'
  | 'Research & Other';

export type ScholarshipProviderHealthStatus =
  | 'healthy'
  | 'degraded'
  | 'failed'
  | 'disabled'
  | 'awaiting_configuration';

export type ScholarshipProviderErrorCode =
  | 'UPSTREAM_CHALLENGE'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_HTTP_ERROR'
  | 'UPSTREAM_PARSE_ERROR'
  | 'UPSTREAM_EMPTY'
  | 'MISSING_CREDENTIALS'
  | 'PROVIDER_DISABLED';

export interface ScholarshipProviderHealth {
  id: string;
  name: string;
  status: ScholarshipProviderHealthStatus;
  accessMethod: 'rest_api' | 'rss_feed' | 'wp_rest_json' | 'manual_only';
  coverage: string;
  recordType: 'opportunity' | 'announcement';
  requiresAuth: boolean;
  errorCode?: ScholarshipProviderErrorCode;
  error?: string;
  itemCount: number;
  checkedAt: string;
}

export interface LiveScholarshipPost {
  id: string;
  title: string;
  summary: string;
  link: string;
  publishedAt: string;
  categories: string[];
  tierCategory: LiveScholarshipTier;
  priorityOrder: number;
  imageUrl?: string;
  sourceName: string;
  providerId?: string;
  countryOfOrigin?: string;
  eligibleCountries?: string[];
  studyDestination?: string[];
  fundingType?: ScholarshipFundingType;
  isFullyFunded?: boolean;
  opensAt?: string;
  deadline?: string;
  sourceUrl?: string;
  officialApplicationUrl?: string;
  recordType?: 'opportunity' | 'announcement';
  isVerified?: boolean;
}

export interface AdmissionOfficialSource {
  label: string;
  url: string;
  category: 'portal' | 'examination' | 'admissions' | 'caps' | 'guidance' | 'bulletin';
  accessType: 'public_website' | 'rss_feed' | 'protected_portal';
  note: string;
  lastChecked: string;
}

export interface CountryAdmissionSystem {
  countryCode: string;
  countryName: string;
  region: string;
  status: 'active_primary' | 'reference_only';
  verificationStatus: 'official_links_checked' | 'reference_only';
  examBodies: Array<{
    acronym: string;
    name: string;
    purpose: string;
    officialUrl: string;
    feedUrl?: string;
    feedStatus?: string;
  }>;
  admissionPlatforms: Array<{
    name: string;
    url: string;
    accessNote: string;
    isProtectedCandidatePortal?: boolean;
  }>;
  qualificationFramework: string;
  academicCalendarNote: string;
  applicationProcedures: string[];
  subjectGuidance?: string[];
  officialSources: AdmissionOfficialSource[];
  lastUpdated: string;
  dataCaveat: string;
}

export interface SharedResourceItem {
  id: string;
  title: string;
  category: string;
  educationLevel: string;
  targetSubject: string;
  institutionId?: string;
  institutionName?: string;
  courseDepartment?: string;
  description?: string;
  resourceUrl?: string;
  fileFormat?: string;
  authorUid: string;
  authorName: string;
  downloadCount: number;
  createdAt: string;
}

export interface StudyCommunity {
  id: string;
  name: string;
  focusArea: string;
  communityScope?: 'school' | 'discipline' | 'school_course' | 'exam_prep';
  institutionId?: string;
  institutionName?: string;
  discipline?: string;
  courseName?: string;
  description: string;
  createdByUid: string;
  createdByName: string;
  memberUids: string[];
  memberCount: number;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  title: string;
  body: string;
  category: string;
  communityId?: string;
  communityName?: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  authorSchool?: string;
  repliesCount: number;
  upvotesCount: number;
  upvoterUids: string[];
  bountyAmount?: number;
  bountyStatus?: 'none' | 'open' | 'awarded';
  acceptedReplyId?: string;
  bountyRecipientUid?: string;
  bountyRecipientName?: string;
  createdAt: string;
}

export interface CommunityReply {
  id: string;
  postId: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  authorSchool?: string;
  createdAt: string;
}

export interface RoleInvite {
  id: string;
  email: string;
  role: UserRole;
  institutionId?: string;
  status: 'pending' | 'accepted';
  createdBy: string;
  createdByName: string;
  createdAt?: string;
}

// ------------------------------------------------------------
// PHASE 2: LEARNING ACADEMY, QUIZZES, CERTIFICATES & EDU TOKEN
// ------------------------------------------------------------

export interface CourseLesson {
  id: string;
  title: string;
  durationMinutes: number;
  summary: string;
  contentParagraphs: string[];
  keyTakeaways: string[];
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LearningCourse {
  id: string;
  title: string;
  track: 'UTME & Secondary' | 'Undergraduate GST' | 'Tech & Engineering' | 'Scholarships & Research' | 'Civic & Digital Economy';
  level: string;
  estimatedHours: string;
  rewardEdu: number;
  passScorePercent: number;
  instructorOrBody: string;
  description: string;
  lessons: CourseLesson[];
  quiz: QuizQuestion[];
}

export interface PracticeQuiz {
  id: string;
  title: string;
  subject: string;
  level: string;
  durationMinutes: number;
  rewardEdu: number;
  passScorePercent: number;
  description: string;
  questions: QuizQuestion[];
}

export interface CourseEnrollment {
  id: string;
  uid: string;
  courseId: string;
  completedLessonIds: string[];
  completed: boolean;
  bestScorePercent: number;
  certificateId?: string;
  updatedAt: string;
}

export interface CourseCertificate {
  id: string;
  verificationCode: string;
  uid: string;
  recipientName: string;
  schoolName?: string;
  courseId: string;
  courseTitle: string;
  track: string;
  scorePercent: number;
  issuedBy: string;
  issuedAt: string;
}

export interface QuizAttemptRecord {
  id: string;
  uid: string;
  quizId: string;
  quizTitle: string;
  scorePercent: number;
  passed: boolean;
  rewardEduAwarded: number;
  completedAt: string;
}

export interface EduWallet {
  uid: string;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  lastTxId?: string;
  updatedAt: string;
}

export type EduLedgerSourceType =
  | 'course_certificate'
  | 'quiz_completion'
  | 'resource_contribution'
  | 'question_bounty_lock'
  | 'question_bounty_payout'
  | 'resource_bounty_lock'
  | 'resource_bounty_payout'
  | 'reward_redemption';

export interface EduLedgerTransaction {
  id: string;
  uid: string;
  direction: 'credit' | 'debit';
  amount: number;
  sourceType: EduLedgerSourceType;
  sourceRefId: string;
  description: string;
  createdAt: string;
}

export interface RewardCatalogItem {
  id: string;
  title: string;
  category: 'Study Pack' | 'AI Pass' | 'Community Badge' | 'Academic Export';
  costEdu: number;
  description: string;
  deliverableSummary: string;
}

export interface RewardRedemption {
  id: string;
  uid: string;
  rewardId: string;
  rewardTitle: string;
  costEdu: number;
  redemptionCode: string;
  redeemedAt: string;
}

export interface ResourceBountyRequest {
  id: string;
  title: string;
  subject: string;
  educationLevel: string;
  institutionId?: string;
  institutionName?: string;
  courseDepartment?: string;
  details: string;
  bountyAmount: number;
  requesterUid: string;
  requesterName: string;
  status: 'open' | 'submitted' | 'fulfilled';
  fulfillerUid?: string;
  fulfillerName?: string;
  fulfilledResourceId?: string;
  fulfilledResourceTitle?: string;
  fulfilledNotes?: string;
  fulfilledUrl?: string;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------------------------
// AUTOMATED EDUCATION INTELLIGENCE CENTRE TYPES
// ------------------------------------------------------------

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
  failed_sources?: number;
  failed_syncs_count: number;
  last_sync_at: string | null;
  last_sync_status?: 'completed' | 'partial' | 'failed' | null;
  next_sync_at: string | null;
  sync_interval_minutes: number;
  is_syncing: boolean;
  gnews_configured: boolean;
  mediastack_configured: boolean;
  gemini_classifier_configured: boolean;
  storage_mode?: 'local_json' | 'temp_fallback' | 'memory_only';
  storage_healthy?: boolean;
  storage_path?: string;
  storage_error?: string | null;
  storage_last_saved_at?: string | null;
  firestore_server_iam_note: string;
}

export interface AdminSession {
  token: string;
  uid: string;
  email: string;
  role: UserRole;
  expiresAt: number;
}

// ------------------------------------------------------------
// META EARTH (ME) PASS, ME ID & ME NETWORK INTEGRATION TYPES
// ------------------------------------------------------------

export type MeWalletConnectionType = 'cosmos' | 'evm' | 'mepass_bridge';

export type MeIdLookupStatus =
  | 'not_checked'
  | 'me_id_not_found'
  | 'me_id_found_inactive'
  | 'me_id_found_active'
  | 'lookup_failed';

export type MeVerificationWorkflowState =
  | 'wallet_not_connected'
  | 'verification_pending'
  | 'wallet_connected'
  | 'verification_successful'
  | 'verification_failed';

export interface MeIdRecord {
  did: string;
  address: string;
  status: string;
  isActive: boolean;
  kycLevel: string;
  regionId: string;
  subAccount: string;
  lookupSource: 'address' | 'did' | 'sub_account' | 'converted_me_address';
}

export interface MePublicBalanceSummary {
  address: string;
  umecAmount: string;
  mecFormatted: string;
  exponent: number;
  rawBalances: Array<{ denom: string; amount: string }>;
}

export interface MeNetworkStatus {
  ok: boolean;
  healthy: boolean;
  environment: 'testnet';
  chainId: string;
  expectedChainId: string;
  evmChainId: number;
  appName: string | null;
  version: string | null;
  rpcStatus: 'online' | 'degraded' | 'offline';
  restStatus: 'online' | 'degraded' | 'offline';
  latestBlockHeight: string | null;
  latestBlockTime: string | null;
  catchingUp: boolean | null;
  denom: {
    base: string;
    display: string;
    exponent: number;
  };
  explorerUrl?: string;
  endpoints?: {
    restUrl: string;
    rpcUrl: string;
  };
  mePassOAuth: {
    configured: boolean;
    portalUrl: string;
    note: string;
  };
  sdkReference: {
    packageName: string;
    documentedVersion: string;
    repositoryUrl: string;
    npmPublished: boolean;
    notes: string;
  };
  checkedAt: string;
}

export interface MeWalletSessionState {
  ok?: boolean;
  connected: boolean;
  uid?: string;
  email?: string;
  walletType?: MeWalletConnectionType;
  walletAddress?: string;
  derivedMeAddress?: string;
  derivedEvmAddress?: string;
  ownershipVerified?: boolean;
  connectedAt?: string;
  lastCheckedAt?: string;
  meIdStatus?: MeIdLookupStatus;
  meId?: MeIdRecord | null;
  meIdError?: string;
  balances?: MePublicBalanceSummary | null;
  network?: {
    environment: 'testnet';
    chainId: string;
    healthy: boolean;
    latestBlockHeight: string | null;
  };
  mePassOAuth?: {
    configured: boolean;
    portalUrl: string;
    note: string;
  };
  persistence?: {
    persistedToFirestore: false;
    mode: 'session_verified';
    reason: string;
  };
}

export interface MeIdReadOnlyLookupResponse {
  ok: boolean;
  found: boolean;
  status: MeIdLookupStatus;
  queryType: 'address' | 'did' | 'sub_account';
  normalizedQuery: string;
  convertedMeAddress?: string | null;
  record: MeIdRecord | null;
  balances: MePublicBalanceSummary | null;
  readOnly: true;
  ownershipVerified: false;
  error?: string;
  checkedAt: string;
}

export type MeNetworkTransactionStatus = 'successful' | 'failed' | 'pending';

export type MeTxVerificationStatus =
  | 'successful'
  | 'failed'
  | 'pending'
  | 'not_found'
  | 'network_unavailable'
  | 'invalid_hash';

export interface MeNetworkTransaction {
  hash: string;
  messageType: string;
  sender: string | null;
  recipient: string | null;
  direction?: 'sent' | 'received' | 'self' | 'activity';
  amount: {
    umecAmount: string | null;
    mecFormatted: string | null;
    displayDenom: string;
    raw: string;
  } | null;
  fee: {
    umecAmount: string | null;
    mecFormatted: string | null;
    raw: string;
  } | null;
  blockHeight: string | null;
  status: MeNetworkTransactionStatus;
  code: number;
  codespace: string | null;
  errorLog: string | null;
  gasUsed: string | null;
  gasWanted: string | null;
  timestamp: string | null;
  explorerUrl: string;
}

export interface MeWalletTransactionsResponse {
  ok: boolean;
  connected: boolean;
  walletAddress?: string;
  derivedMeAddress?: string;
  walletType?: MeWalletConnectionType;
  explorerAddressUrl?: string;
  transactions: MeNetworkTransaction[];
  error?: string;
  checkedAt: string;
}

export interface MeTransactionVerificationResponse {
  ok: boolean;
  status: MeTxVerificationStatus;
  confirmed: boolean;
  queryHash: string;
  normalizedHash: string | null;
  message: string;
  transaction: MeNetworkTransaction | null;
  error?: string;
  checkedAt: string;
}

export interface MeNetworkErrorEntry {
  id: string;
  operation: string;
  endpoint: string;
  statusCode: number | null;
  message: string;
  occurredAt: string;
}

export interface MeAdminNetworkOverview {
  ok: boolean;
  networkStatus: MeNetworkStatus;
  sessionStats: {
    activeWalletSessions: number;
    activeWalletLocks: number;
    pendingChallenges: number;
    persistenceMode: 'session_verified';
    persistentFirestoreEnabled: false;
    note: string;
  };
  recentNetworkErrors: MeNetworkErrorEntry[];
  checkedAt: string;
}

export type RewardActivityKind =
  | 'course_completion'
  | 'quiz_completion'
  | 'verified_learning_contribution'
  | 'educational_resource_contribution'
  | 'community_participation'
  | 'academic_achievement';

export interface MeRewardRegistryStatus {
  ok: boolean;
  contractName: string;
  compiled: boolean;
  compilerVersion: string;
  evmVersion: string;
  deployed: boolean;
  contractAddress: string | null;
  explorerContractUrl: string | null;
  targetNetwork: {
    cosmosChainId: string;
    evmChainId: number;
    evmRpcConfigured: boolean;
  };
  tokenDesign: {
    isErc20Token: boolean;
    nonFinancialRegistryOnly: boolean;
    monetaryValue: boolean;
    transferable: boolean;
    cashRedemption: boolean;
    offChainEduLedgerPreserved: boolean;
  };
  privacyControls: {
    activeIdentityVersion: string;
    retainedIdentityVersions: string[];
    uidHashingMode: 'hmac_sha256_versioned_secret_salt' | 'ephemeral_preview_salt_only';
    uidPrivacySaltConfigured: boolean;
    piiStoredOnChain: boolean;
    opaqueActivityIdsRequired: boolean;
  };
  issuerArchitecture: {
    issuerSignerConfigured: boolean;
    persistentWalletBindingEnabled: boolean;
    claimLockPersistenceMode: 'firestore_atomic_transactions' | 'in_memory_process_only';
    supportsMultiInstanceLocking: boolean;
    learningProofAuthority: 'server_attested_only';
    liveIssuanceEnabled: boolean;
    blockingReasons: string[];
  };
  supportedCategories: RewardActivityKind[];
  checkedAt: string;
}

export interface MeRewardClaimPreview {
  claimId: string;
  identityVersion: string;
  studentUidHash: string;
  recipientEvmAddress: string | null;
  walletSessionConnected: boolean;
  walletPersistenceMode: 'session_verified' | 'not_connected';
  claimLockPersistenceMode: 'firestore_atomic_transactions' | 'in_memory_process_only';
  canonicalActivityId: string;
  activityTitle: string;
  categoryCode: number;
  serverAuthoritativeRewardUnits: number;
  unitLabel: string;
  activityCompleted: boolean;
  proofTrustLevel: 'server_attested' | 'legacy_unattested_client_record' | 'none';
  attestationSummary: {
    attestationId: string;
    scorePercent: number;
    verifiedAt: string;
    durablePersisted: boolean;
  } | null;
  activityVerificationNote: string;
}

export interface MeRewardClaimPreviewResponse {
  ok: boolean;
  status: number;
  issuanceExecuted: false;
  liveIssuanceAllowed: boolean;
  blockingReasons: string[];
  claimPreview?: MeRewardClaimPreview;
  error?: string;
}

export type MeRewardClaimVerificationStatus =
  | 'invalid_claim_id'
  | 'contract_not_deployed'
  | 'artifact_missing'
  | 'not_found'
  | 'verified'
  | 'network_unavailable';

export interface MeRewardClaimVerifyResponse {
  ok: boolean;
  deployed: boolean;
  verified: boolean;
  status: MeRewardClaimVerificationStatus;
  claimId?: string;
  contractAddress?: string | null;
  claim?: {
    claimId: string;
    recipient: string;
    studentUidHash: string;
    activityId: string;
    category: number;
    rewardUnits: number;
    issuer: string;
    claimedAt: string;
  };
  message?: string;
  error?: string;
  checkedAt: string;
}

