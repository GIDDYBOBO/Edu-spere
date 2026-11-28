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

export interface Scholarship {
  id: string;
  title: string;
  providerName: string;
  providerType: 'Federal Government' | 'State Government' | 'Corporate Foundation' | 'International Agency' | 'Alumni';
  educationLevels: string[];
  coverage: string;
  amountDescription?: string;
  eligibilityCriteria: string[];
  targetStates?: string[];
  deadline: string;
  applicationUrl: string;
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


